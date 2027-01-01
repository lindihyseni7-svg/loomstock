import { randomBytes } from "node:crypto";
import type { Me } from "./auth";
import { json, sql } from "./db";
import { notFound, Problem } from "./errors";
import { invoicePdf } from "./invoice";
import { changeStatus } from "./orders";
import { addressOfPartner, callPartner, names, type Partner } from "./partners";

export type Station = "LOOMSTOCK" | Partner;
export type JourneyStep = { at: string; station: Station; state: "OK" | "AGAIN" | "FAILED" | "SKIPPED"; text: string; ms?: number; /** What was really sent and what came back. */ call?: string; answer?: unknown };
type Span = { id: string; name: string; partner: Partner | null; start: number; end: number; status?: number; error?: string };
export type TraceStep = { name: string; at: number; ms: number; isError: boolean };
export type Journey = { id: string; orderId: string; status: "READY" | "RUNNING" | "STUCK" | "DONE"; unplugged: Partner | null; steps: JourneyStep[]; hasInvoice: boolean; read: { title: string; wanted: string; found: string }[]; trace: { id: string; steps: TraceStep[] } | null };
type Kept = { remote?: { id: string; number: number }; isSent?: boolean; tracking?: string; document?: string; read?: Journey["read"]; isRead?: boolean; /** How many calls TracePulse knows already. */ told?: number; trace?: TraceStep[] };
type Row = { id: string; workspace_id: string; order_id: string; status: Journey["status"]; unplugged: Partner | null; trace: string; steps: JourneyStep[]; spans: Span[]; kept: Kept; has_invoice: boolean };
const columns = sql`id, workspace_id, order_id, status, unplugged, trace, steps, spans, kept, invoice is not null as has_invoice`;
const view = (row: Row): Journey => ({ id: row.id, orderId: row.order_id, status: row.status, unplugged: row.unplugged, steps: row.steps, hasInvoice: row.has_invoice, read: row.kept.read ?? [], trace: row.kept.trace ? { id: row.trace, steps: row.kept.trace } : null });
export const stations = () => (["ORDERFLOW", "INVOICEFLOW", "TRACEPULSE"] as const).map((id) => ({ id, name: names[id], address: addressOfPartner(id) }));

export async function getJourney(me: Me, orderId: string) { const [row] = await sql<Row[]>`select ${columns} from journeys where order_id = ${orderId} and workspace_id = ${me.workspaceId}`; if (!row) throw notFound(); return view(row); }
export const invoiceOf = async (me: Me, id: string) => { const [row] = await sql<{ invoice: Buffer | null }[]>`select invoice from journeys where id = ${id} and workspace_id = ${me.workspaceId}`; if (!row?.invoice) throw notFound(); return row.invoice; };
/** Starts the way of an order, or goes on where it stopped. */
export async function sendOn(me: Me, orderId: string, unplugged: Partner | null) {
  if (!me.isDemo) throw new Problem(403, "This only works in the made-up shop, because the other programs get the order too.");
  const [order] = await sql`select 1 from orders where id = ${orderId} and workspace_id = ${me.workspaceId}`; if (!order) throw notFound();
  await sql`insert into journeys (workspace_id, order_id, trace) values (${me.workspaceId}, ${orderId}, ${randomBytes(16).toString("hex")}) on conflict (order_id) do nothing`;
  // A way that stands still for two minutes was interrupted, for example by a restart.
  const [row] = await sql<Row[]>`update journeys set status = 'RUNNING', unplugged = ${unplugged}, changed_at = now() where order_id = ${orderId} and (status in ('READY', 'STUCK') or (status = 'RUNNING' and changed_at < now() - interval '2 minutes')) returning ${columns}`;
  if (row) void travel(me, row).catch((error: unknown) => console.error("A journey failed:", error instanceof Error ? error.message : error)); return getJourney(me, orderId);
}
class Stuck extends Error {}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms)), cents = (text: string) => Math.round(Number(text) * 100);
const short = (value: unknown): unknown => { const text = JSON.stringify(value) ?? ""; return text.length > 1500 ? `${text.slice(0, 1500)}…` : value; };

async function travel(me: Me, row: Row) {
  const { kept, spans } = row, root = row.trace.slice(0, 16), begun = Date.now();
  const step = async (station: Station, state: JourneyStep["state"], text: string, more: Partial<JourneyStep> = {}) => { await sql`update journeys set steps = steps || ${json([{ at: new Date().toISOString(), station, state, text, ...more }])}, kept = ${json(kept)}, spans = ${json(spans)}, changed_at = now() where id = ${row.id}`; };
  /** One call to another program, tried three times when nobody answers. The same order sent twice stays one order there. */
  const ask = async <T>(partner: Partner, method: string, path: string, body?: object | FormData, isFine: (status: number) => boolean = (status) => status < 300) => {
    for (let times = 1; ; times++) {
      const span: Span = { id: randomBytes(8).toString("hex"), name: `${method} ${path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id").split("?")[0]}`, partner, start: Date.now(), end: 0 }; let problem: string;
      try { const answer = await callPartner(partner, method, path, body, { trace: `00-${row.trace}-${span.id}-01`, isCut: row.unplugged === partner }); span.end = Date.now(); span.status = answer.status; if (isFine(answer.status)) { spans.push(span); return { body: answer.body as T, status: answer.status, ms: span.end - span.start, call: `${method} ${path}` }; } problem = (answer.body as { message?: string } | null)?.message ?? `It answered with ${answer.status}.`; }
      catch (error) { problem = error instanceof Error && error.name === "TimeoutError" ? "It didn’t answer in time." : "Nobody answers."; }
      span.end = Date.now(); span.error = problem; spans.push(span); const canRetry = (span.status ?? 500) >= 500 || span.status === 429;
      if (!canRetry || times === 3) { await step(partner, "FAILED", canRetry ? `${problem} After three tries the order waits here. Nothing is lost.` : problem, { ms: span.end - span.start, call: `${method} ${path}` }); throw new Stuck(problem); }
      await step(partner, "AGAIN", `${problem} Next try in ${times * 2} seconds.`, { ms: span.end - span.start, call: `${method} ${path}` }); await pause(times * 2000);
    }
  };
  const [order] = await sql<{ number: number; status: string; total: string; shipping: string; name: string; phone: string; street: string; city: string; shop: string }[]>`select o.number, o.status, o.total, o.shipping, c.name, c.phone, c.street, c.city, w.signature as shop from orders o join customers c on c.id = o.customer_id join workspaces w on w.id = o.workspace_id where o.id = ${row.order_id}`;
  const items = await sql<{ name: string; color: string; size: string; quantity: number; price: string }[]>`select p.name, v.color, v.size, i.quantity, i.price from order_items i join variants v on v.id = i.variant_id join products p on p.id = v.product_id where i.order_id = ${row.order_id} order by p.name, v.color, v.size`;
  try {
    if (row.steps.length === 0) { spans.push({ id: randomBytes(8).toString("hex"), name: "order from the chat", partner: null, start: begun, end: Date.now() }); await step("LOOMSTOCK", "OK", `Order ${order!.number} was written in the chat and everything is reserved.`); }
    await orderFlow(); await sendParcel(); await invoiceFlow(); await tracePulse(); await sql`update journeys set status = 'DONE', changed_at = now() where id = ${row.id}`;
  } catch (error) {
    if (!(error instanceof Stuck)) await step("LOOMSTOCK", "FAILED", error instanceof Problem ? error.message : "Something went wrong here."); await tracePulse().catch(() => undefined);
    await sql`update journeys set status = 'STUCK', changed_at = now() where id = ${row.id}`; if (!(error instanceof Stuck) && !(error instanceof Problem)) throw error;
  }

  /** The warehouse: it gets the clothes as products, then the order, packs it by scanning and sends it. */
  async function orderFlow() {
    if (kept.tracking) return; if (!addressOfPartner("ORDERFLOW")) { await step("ORDERFLOW", "SKIPPED", "It isn’t connected to this server. LoomStock packs the parcel itself."); return; }
    const skuOf = (one: (typeof items)[number]) => `LS-${one.name.split(" ")[0]}-${one.color}-${one.size}`.toUpperCase().replace(/[^A-Z0-9-]/g, "");
    if (!kept.remote) {
      let added = 0, ms = 0; for (const one of items) { const made = await ask("ORDERFLOW", "POST", "/api/products", { sku: skuOf(one), barcode: null, name: `${one.name}, ${one.color}, ${one.size}`, category: "LoomStock", minimum: 0, purchasePrice: "0", salePrice: one.price, supplierId: null, quantity: 1000 }, (status) => status < 300 || status === 409 || status === 422); ms += made.ms; if (made.status < 300) added++; }
      if (added > 0) await step("ORDERFLOW", "OK", `${added === 1 ? "The product was" : `${added} products were`} new there and got a place.`, { ms });
      const body = { externalId: row.id, customer: { name: order!.name, phone: order!.phone, street: order!.street, city: order!.city }, items: items.map((one) => ({ sku: skuOf(one), quantity: one.quantity, price: one.price })) }, sent = await ask<{ id: string; number: number; status: string; shortages: unknown[] }>("ORDERFLOW", "POST", "/api/orders", body);
      kept.remote = { id: sent.body.id, number: sent.body.number }; await step("ORDERFLOW", "OK", `It took the order as number ${sent.body.number} and reserved the goods.`, { ms: sent.ms, call: sent.call, answer: short(sent.body) });
    }
    type There = { status: string; version: number; tracking: string | null; items: { productId: string; quantity: number }[] }; const at = `/api/orders/${kept.remote.id}`; let there = (await ask<There>("ORDERFLOW", "GET", at)).body;
    if (there.status === "CONFIRMED") { await ask("ORDERFLOW", "POST", `${at}/status`, { to: "PROCESSING", version: there.version }); there = (await ask<There>("ORDERFLOW", "GET", at)).body; }
    if (there.status === "PROCESSING") { const packed = await ask<There>("ORDERFLOW", "POST", `${at}/pack`, { version: there.version, scanned: Object.fromEntries(there.items.map((one) => [one.productId, one.quantity])) }); there = packed.body; await step("ORDERFLOW", "OK", "Every piece was scanned into the parcel, and the server compared them with the order.", { ms: packed.ms, call: `POST ${at}/pack`, answer: short({ status: there.status, version: there.version, items: there.items }) }); }
    const tracking = `OF-${kept.remote.number}-${row.id.slice(0, 4).toUpperCase()}`; if (there.status === "READY") { const gone = await ask("ORDERFLOW", "POST", `${at}/status`, { to: "SHIPPED", version: there.version, tracking }); await step("ORDERFLOW", "OK", `The parcel is on the way with the number ${tracking}.`, { ms: gone.ms, call: `POST ${at}/status` }); } kept.tracking = tracking;
  }
  /** Back at home: the order is sent here too, and the own workflow tells the customer. */
  async function sendParcel() {
    if (kept.isSent) return; let { status } = (await sql<{ status: string }[]>`select status from orders where id = ${row.order_id}`)[0]!;
    if (status === "CONFIRMED") { await changeStatus(me, row.order_id, { to: "PACKED" }); status = "PACKED"; } if (status === "PACKED") await changeStatus(me, row.order_id, { to: "SENT", tracking: kept.tracking ?? null });
    kept.isSent = true; await step("LOOMSTOCK", "OK", "The order is sent here too. A workflow writes to the customer now: look at the phone.");
  }
  /** The bookkeeping: it gets a PDF and nothing else. What it reads is compared with the order. */
  async function invoiceFlow() {
    if (kept.isRead) return; if (!addressOfPartner("INVOICEFLOW")) { await step("INVOICEFLOW", "SKIPPED", "It isn’t connected to this server."); return; }
    const today = new Date(), day = (date: Date) => date.toISOString().slice(0, 10), number = `LS-${order!.number}-${row.id.slice(0, 4).toUpperCase()}`, due = day(new Date(today.getTime() + 14 * 86_400_000)), iban = "XK051212012345678906", total = cents(order!.total);
    const pdf = invoicePdf({ number, date: day(today), due, seller: { name: "Example Atelier", street: "Rruga Shembull 1", city: "10000 Prishtina", iban }, buyer: { name: order!.name, street: order!.street, city: order!.city }, lines: [...items.map((one) => ({ text: `${one.name}, ${one.color}, ${one.size}`, quantity: one.quantity, price: cents(one.price), amount: cents(one.price) * one.quantity })), { text: "Shipping", quantity: 1, price: cents(order!.shipping), amount: cents(order!.shipping) }], total });
    if (!kept.document) {
      await sql`update journeys set invoice = ${pdf} where id = ${row.id}`; const form = new FormData(); form.set("file", new File([new Uint8Array(pdf)], `${number}.pdf`, { type: "application/pdf" }));
      const sent = await ask<{ id: string }>("INVOICEFLOW", "POST", "/api/documents", form); kept.document = sent.body.id; await step("INVOICEFLOW", "OK", `LoomStock made the invoice ${number} as a PDF and sent only the file.`, { ms: sent.ms, call: sent.call, answer: sent.body });
    }
    type Paper = { status: string; version: number; readMs: number | null; fields: Record<string, { value: string } | undefined>; lines: unknown[]; checks: { level: string; message: string }[] }; let paper = (await ask<Paper>("INVOICEFLOW", "GET", `/api/documents/${kept.document}`)).body;
    for (let times = 0; times < 40 && ["UPLOADED", "QUEUED", "READING", "PROCESSING"].includes(paper.status); times++) { await pause(700); paper = (await ask<Paper>("INVOICEFLOW", "GET", `/api/documents/${kept.document}`)).body; }
    const found = (key: string) => paper.fields[key]?.value ?? "nothing"; kept.read = [["Invoice number", number, found("number")], ["Date", day(today), found("issued")], ["Due", due, found("due")], ["Total in €", order!.total, found("gross")], ["IBAN", iban, found("iban")], ["Lines", String(items.length + 1), String(paper.lines.length)]].map(([title, wanted, read]) => ({ title: title!, wanted: wanted!, found: read! }));
    const right = kept.read.filter(({ wanted, found: read }) => wanted === read).length, isSame = right === kept.read.length; await step("INVOICEFLOW", isSame ? "OK" : "FAILED", `It read the PDF${paper.readMs === null ? "" : ` in ${paper.readMs} ms`}: ${right} of ${kept.read.length} values are the same as in the order.`, { call: `GET /api/documents/${kept.document}`, answer: short({ status: paper.status, fields: Object.fromEntries(Object.entries(paper.fields).map(([key, field]) => [key, field?.value])), checks: paper.checks }) });
    if (isSame && paper.status === "NEEDS_REVIEW") { const asked = paper.checks.filter(({ level }) => level !== "OK").map(({ message }) => message)[0], done = await ask("INVOICEFLOW", "POST", `/api/documents/${kept.document}/decide`, { version: paper.version, decision: "APPROVE" }, (status) => status < 300 || status === 409 || status === 422); await step("INVOICEFLOW", done.status < 300 ? "OK" : "FAILED", done.status < 300 ? `It wanted somebody to look first${asked ? `: “${asked}”` : ""} The values are right, so the invoice was approved.` : "It wasn’t approved, a person has to look at it.", { ms: done.ms, call: done.call }); }
    kept.isRead = true;
  }
  /** What happened is told to TracePulse in the format of OpenTelemetry, and then asked back from there. */
  async function tracePulse() {
    if (!addressOfPartner("TRACEPULSE")) { await step("TRACEPULSE", "SKIPPED", "It isn’t connected to this server."); return; }
    if (kept.isRead && kept.told === spans.length) return; const time = (ms: number) => `${ms}000000`, value = (key: string, text: string | number) => ({ key, value: typeof text === "number" ? { intValue: String(text) } : { stringValue: text } }), told = spans.slice(kept.told ?? 0), start = Math.min(...spans.map((one) => one.start)), end = Math.max(...spans.map((one) => one.end)), rest = spans.length; kept.told = rest;
    const message = { resourceSpans: [{ resource: { attributes: [value("service.name", "loomstock")] }, scopeSpans: [{ scope: { name: "journey" }, spans: [...(kept.isRead ? [{ traceId: row.trace, spanId: root, name: `order ${order!.number} on its way`, kind: 2, startTimeUnixNano: time(start), endTimeUnixNano: time(end), status: { code: 1 } }] : []), ...told.map((one) => ({ traceId: row.trace, spanId: one.id, parentSpanId: root, name: one.partner ? `${names[one.partner]} ${one.name}` : one.name, kind: one.partner ? 3 : 1, startTimeUnixNano: time(one.start), endTimeUnixNano: time(Math.max(one.end, one.start + 1)), attributes: [...(one.partner ? [value("peer.service", names[one.partner].toLowerCase())] : []), ...(one.status ? [value("http.response.status_code", one.status)] : [])], status: one.error ? { code: 2, message: one.error } : { code: 1 } }))] }] }] };
    const sent = await ask("TRACEPULSE", "POST", "/v1/traces", message), back = await ask<{ steps: { name: string; startedAt: string; durationMs: number; isError: boolean; parentId: string | null }[] }>("TRACEPULSE", "GET", `/api/traces/${row.trace}`), first = Math.min(...back.body.steps.map(({ startedAt }) => Date.parse(startedAt)));
    kept.trace = back.body.steps.filter(({ parentId }) => parentId).map((one) => ({ name: one.name, at: Date.parse(one.startedAt) - first, ms: one.durationMs, isError: one.isError })).sort((a, b) => a.at - b.at); const errors = kept.trace.filter(({ isError }) => isError).length;
    await step("TRACEPULSE", "OK", !kept.isRead ? `It saw ${kept.trace.length} calls until here, and ${errors} of them failed.` : errors > 0 ? `It has the whole way: ${kept.trace.length} calls, ${errors} of them failed.` : `It has the whole way: ${kept.trace.length} calls, and none failed.`, { ms: sent.ms, call: `GET /api/traces/${row.trace}` });
  }
}
