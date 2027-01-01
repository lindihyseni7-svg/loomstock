import { about as topicOf, after, check, fill, isTrue, recipes, secondsOf, startOf, textIn, type Event, type Facts, type Graph, type Kind, type Node } from "../loom/flows";
import { colorIn } from "../loom/reply";
import type { State } from "../loom/agent";
import type { Me } from "./auth";
import { callPerson, openChat, put, wake } from "./chats";
import { json, sql, type Tx } from "./db";
import { notFound, Problem } from "./errors";
import { post } from "./hook";
import { actorOf, note, rule } from "./log";
import { changeStatus } from "./orders";
import type { About } from "./signals";

/** The hours of a workflow are the hours of Prishtina and Berlin. */
const zone = "Europe/Berlin";
type Run = { id: string; workspace_id: string; flow_id: string; chat_id: string | null; order_id: string | null; facts: Facts; graph: Graph; status: string; node: string; tries: number };
const step = (tx: Tx | typeof sql, run: string, node: string, result: string, detail = "") => tx`insert into steps (run_id, node, result, detail) values (${run}, ${node}, ${result}, ${detail.slice(0, 600)})`;

/** What is known about an order, as words for the texts and the questions. */
async function orderFacts(tx: Tx | typeof sql, id: string): Promise<{ facts: Facts; phone: string; name: string } | null> {
  const [row] = await tx<{ number: number; total: string; payment: string; channel: string; status: string; tracking: string | null; name: string; phone: string; city: string; shop: string; items: string; pieces: number; earlier: number; refused: number }[]>`
    select o.number, o.total, o.payment, o.channel, o.status, o.tracking, c.name, c.phone, c.city, w.name as shop, i.items, i.pieces, e.earlier, e.refused from orders o join customers c on c.id = o.customer_id join workspaces w on w.id = o.workspace_id
    cross join lateral (select string_agg(case when quantity > 1 then quantity || ' × ' else '' end || name || ', ' || size, ' + ' order by position) as items, sum(quantity)::int as pieces from order_items where order_id = o.id) i
    cross join lateral (select count(*)::int as earlier, count(*) filter (where b.status = 'RETURNED' and exists (select 1 from order_items where order_id = b.id and return_reason = 'REFUSED'))::int as refused from orders b where b.customer_id = o.customer_id and b.id <> o.id) e where o.id = ${id}`;
  if (!row) return null;
  return { name: row.name, phone: row.phone, facts: { name: row.name.split(" ")[0]!, order: String(row.number), items: row.items, total: row.total, pieces: String(row.pieces), payment: row.payment, city: row.city, channel: row.channel, status: row.status, tracking: row.tracking ?? "", shop: row.shop, earlier: String(row.earlier), refused: String(row.refused) } };
}
async function begin(tx: Tx, flow: { id: string; workspace_id: string; graph: Graph }, signal: string | null, chatId: string | null, orderId: string | null, facts: Facts) {
  const start = startOf(flow.graph), first = start && after(flow.graph, start.id, "next"); if (!start || !first) return;
  const [run] = await tx<{ id: string }[]>`insert into runs (workspace_id, flow_id, signal_id, chat_id, order_id, facts, graph, node, due_at) values (${flow.workspace_id}, ${flow.id}, ${signal}, ${chatId}, ${orderId}, ${json(facts)}, ${json(flow.graph)}, ${first}, now()) on conflict (flow_id, signal_id, chat_id) where signal_id is not null do nothing returning id`;
  if (run) await step(tx, run.id, start.id, "DONE");
}
/** Turns what happened into runs. The news is deleted in the same transaction, so each one starts a workflow once. */
export async function hearSignals() {
  return sql.begin(async (tx) => {
    const news = await tx<{ id: string; workspace_id: string; event: Event; about: About }[]>`delete from signals where id in (select id from signals order by id limit 30 for update skip locked) returning id, workspace_id, event, about`;
    for (const one of [...news].sort((a, b) => Number(a.id) - Number(b.id))) {
      const flows = await tx<{ id: string; workspace_id: string; graph: Graph }[]>`select id, workspace_id, graph from flows where workspace_id = ${one.workspace_id} and is_on and event = ${one.event} order by created_at, id`; if (flows.length === 0) continue;
      const [workspace] = await tx<{ name: string }[]>`select name from workspaces where id = ${one.workspace_id}`, shop = workspace!.name, { orderId, chatId, variantId, fabricId } = one.about;
      if (orderId) { const found = await orderFacts(tx, orderId); if (!found) continue; const [chat] = await tx<{ id: string }[]>`select id from chats where workspace_id = ${one.workspace_id} and contact = ${found.phone}`; for (const flow of flows) await begin(tx, flow, one.id, chat?.id ?? null, orderId, found.facts); }
      if (chatId) {
        const [chat] = await tx<{ name: string; state: State; reason: string | null }[]>`select name, state, reason from chats where id = ${chatId}`; if (!chat) continue; const first = chat.state.items.find(({ product }) => product), [product] = first ? await tx<{ name: string }[]>`select name from products where id = ${first.product}` : [];
        for (const flow of flows) { if (one.event === "CHAT_LEFT") await stopRuns(tx, sql`flow_id = ${flow.id} and chat_id = ${chatId}`, "It began again, because the chat went on"); await begin(tx, flow, one.id, chatId, null, { shop, name: (chat.state.name ?? chat.name).split(" ")[0] ?? "", product: [product?.name, first?.size].filter(Boolean).join(", "), reason: one.about.reason ?? chat.reason ?? "" }); }
      }
      if (variantId) {
        // Only as many people as there are pieces hear about it, the oldest wish first.
        const [thing] = await tx<{ name: string; product_id: string; color: string; size: string; free: number }[]>`select p.name, v.product_id, v.color, v.size, v.on_hand - v.reserved as free from variants v join products p on p.id = v.product_id where v.id = ${variantId}`; if (!thing || thing.free <= 0) continue;
        for (const wish of await tx<{ chat_id: string; name: string; state: State }[]>`select w.chat_id, c.name, c.state from wishes w join chats c on c.id = w.chat_id where w.variant_id = ${variantId} and w.told_at is null order by w.at limit ${thing.free} for update of w`) {
          await tx`update wishes set told_at = now() where chat_id = ${wish.chat_id} and variant_id = ${variantId}`;
          // So that a simple "yes" is enough to buy it.
          const state: State = { ...wish.state, items: [{ product: thing.product_id, color: thing.color, size: thing.size, quantity: 1 }], asked: "WANT", about: thing.product_id, wish: null }; await tx`update chats set state = ${json(state)} where id = ${wish.chat_id}`;
          for (const flow of flows) await begin(tx, flow, one.id, wish.chat_id, null, { shop, name: (wish.state.name ?? wish.name).split(" ")[0] ?? "", product: [thing.name, colorIn(wish.state.language ?? "sq", thing.color), thing.size].join(", ") });
        }
      }
      if (fabricId) { const [cloth] = await tx<{ name: string; color: string; cm: number }[]>`select f.name, f.color, coalesce((select sum(left_cm) from rolls where fabric_id = f.id), 0)::int as cm from fabrics f where f.id = ${fabricId}`; if (cloth) for (const flow of flows) await begin(tx, flow, one.id, null, null, { shop, fabric: `${cloth.name}, ${cloth.color}`, meters: String(cloth.cm / 100) }); }
    }
    return news.length;
  });
}
export async function stopRuns(tx: Tx | typeof sql, which: ReturnType<typeof sql>, why: string) { for (const run of await tx<{ id: string; node: string }[]>`update runs set status = 'STOPPED', due_at = null, ended_at = now() where status in ('RUNNING', 'WAITING') and ${which} returning id, node`) await step(tx, run.id, run.node, "STOPPED", why); }
/** Workflows that start at an hour of the day. Each one starts once a day, also when the server slept at that hour. */
export async function startDaily() {
  const due = await sql<{ id: string }[]>`select id from flows where is_on and event = 'EVERY_DAY' and last_day is distinct from (now() at time zone ${zone})::date and extract(hour from now() at time zone ${zone}) >= (select (n -> 'set' ->> 'hour')::int from jsonb_array_elements(graph -> 'nodes') n where n ->> 'kind' = 'START' limit 1)`;
  for (const { id } of due) await sql.begin(async (tx) => {
    const [flow] = await tx<{ id: string; workspace_id: string; graph: Graph; shop: string; drafts: number; late: number }[]>`update flows f set last_day = (now() at time zone ${zone})::date from workspaces w where f.id = ${id} and w.id = f.workspace_id and last_day is distinct from (now() at time zone ${zone})::date returning f.id, f.workspace_id, f.graph, w.name as shop, (select count(*)::int from orders where workspace_id = w.id and status = 'DRAFT') as drafts, (select count(*)::int from orders where workspace_id = w.id and status in ('SENT', 'DELIVERED') and payment = 'COD' and settled_at is null and sent_at < now() - interval '14 days') as late`;
    if (flow) await begin(tx, flow, null, null, null, { shop: flow.shop, drafts: String(flow.drafts), late: String(flow.late) });
  });
  return due.length;
}

const go = (tx: Tx, run: Run, node: Node, out: string) => { const next = after(run.graph, node.id, out); return next ? tx`update runs set node = ${next}, status = 'RUNNING', due_at = now(), claimed_until = null, tries = 0 where id = ${run.id} and status <> 'STOPPED'` : tx`update runs set status = 'DONE', due_at = null, claimed_until = null, ended_at = now() where id = ${run.id} and status <> 'STOPPED'`; };
const end = (tx: Tx | typeof sql, run: Run, status: "STOPPED" | "FAILED") => tx`update runs set status = ${status}, due_at = null, claimed_until = null, ended_at = now() where id = ${run.id}`;
/** The answer of a customer to a question of a workflow. */
export async function reply(tx: Tx, runId: string, out: string) {
  const [run] = await tx<Run[]>`select id, workspace_id, flow_id, chat_id, order_id, facts, graph, status, node, tries from runs where id = ${runId} and status = 'WAITING' for update`; if (!run) return false;
  const node = run.graph.nodes.find(({ id }) => id === run.node)!; await step(tx, run.id, node.id, out.toUpperCase(), out === "late" ? "Nobody answered" : `The customer said ${out}`); await go(tx, run, node, out); return true;
}
/** The chat of a run. An order that was written by hand gets one when the first message has to go out. */
async function chatOf(tx: Tx, run: Run) {
  if (run.chat_id) { const [chat] = await tx<{ id: string; workspace_id: string; state: State; mode: string }[]>`select id, workspace_id, state, mode from chats where id = ${run.chat_id} for update`; return chat!; }
  const found = await orderFacts(tx, run.order_id!), [workspace] = await tx<{ is_demo: boolean }[]>`select is_demo from workspaces where id = ${run.workspace_id}`; if (!found) throw new Problem(404, "The order is gone.");
  const id = await openChat(tx, run.workspace_id, found.phone, found.name, workspace!.is_demo); await tx`update runs set chat_id = ${id} where id = ${run.id}`; run.chat_id = id;
  const [chat] = await tx<{ id: string; workspace_id: string; state: State; mode: string }[]>`select id, workspace_id, state, mode from chats where id = ${id} for update`; return chat!;
}
const isFresh = (kind: Kind) => kind === "SAY" || kind === "ASK" || kind === "IF" || kind === "HOOK";
async function perform(run: Run) {
  const node = run.graph.nodes.find(({ id }) => id === run.node), event = startOf(run.graph)?.set.event; if (!node) { await end(sql, run, "FAILED"); return; }
  const { kind, set } = node;
  if (run.status === "WAITING") {
    // The time is over. Something may have happened meanwhile that makes the rest pointless.
    await sql.begin(async (tx) => {
      const [order] = run.order_id ? await tx<{ status: string }[]>`select status from orders where id = ${run.order_id}` : []; if (order?.status === "CANCELLED" && event !== "ORDER_CANCELLED") { await step(tx, run.id, node.id, "STOPPED", "The order was cancelled meanwhile"); await end(tx, run, "STOPPED"); return; }
      if (event === "CHAT_LEFT" && run.chat_id && (await tx`select 1 from chats where id = ${run.chat_id} and (mode = 'PERSON' or jsonb_array_length(state -> 'items') = 0)`).length > 0) { await step(tx, run.id, node.id, "STOPPED", "A person took over, or nothing is open any more"); await end(tx, run, "STOPPED"); return; }
      if (kind === "ASK") await reply(tx, run.id, "late"); else { await step(tx, run.id, node.id, "DONE", "The time is over"); await go(tx, run, node, "next"); }
    }); return;
  }
  // Facts are read again before they are used: a tracking number is often written later.
  if (run.order_id && isFresh(kind)) { const now = await orderFacts(sql, run.order_id); if (now) { run.facts = { ...run.facts, ...now.facts }; await sql`update runs set facts = ${json(run.facts)} where id = ${run.id}`; } }
  if (kind === "CANCEL") {
    const [workspace] = await sql<{ name: string; shipping: string; signature: string }[]>`select name, shipping, signature from workspaces where id = ${run.workspace_id}`, me: Me = { id: null as unknown as string, name: "Workflow", email: "", role: "STAFF", isVerified: true, workspaceId: run.workspace_id, workspace: workspace!.name, isDemo: false, expiresAt: null, shipping: workspace!.shipping, signature: workspace!.signature };
    let said = "Cancelled, and the clothes are free again", result = "DONE"; const [order] = await sql<{ status: string }[]>`select status from orders where id = ${run.order_id!}`;
    if (order?.status === "CANCELLED") said = "It was cancelled already"; else try { await changeStatus(me, run.order_id!, { to: "CANCELLED", reason: "A workflow cancelled it" }); } catch (error) { if (!(error instanceof Problem)) throw error; said = error.message; result = "SKIPPED"; }
    await sql.begin(async (tx) => { await step(tx, run.id, node.id, result, said); await go(tx, run, node, "next"); }); return;
  }
  if (kind === "HOOK") {
    const [flow] = await sql<{ secret: string; is_demo: boolean; name: string; phone: string | null }[]>`select f.secret, f.name, w.is_demo, coalesce((select contact from chats where id = ${run.chat_id}), (select c.phone from orders o join customers c on c.id = o.customer_id where o.id = ${run.order_id})) as phone from flows f join workspaces w on w.id = f.workspace_id where f.id = ${run.flow_id}`; let said = `Told ${new URL(set.url!).hostname}`, result = "DONE";
    if (flow!.is_demo) { said = "A demo doesn’t send anything to other servers"; result = "SKIPPED"; }
    else try { await post(set.url!, flow!.secret, `${run.id}:${node.id}`, { event, workflow: flow!.name, run: run.id, orderId: run.order_id, chatId: run.chat_id, phone: flow!.phone, facts: run.facts, at: new Date().toISOString() }); }
    catch (error) { const text = error instanceof Problem ? error.message : "It couldn’t be sent."; if (run.tries < 3 && !(error instanceof Problem && error.status === 422)) { await sql`update runs set tries = tries + 1, claimed_until = null, due_at = now() + ${`${10 * 6 ** run.tries} seconds`}::interval where id = ${run.id}`; await step(sql, run.id, node.id, "AGAIN", text); return; } said = text; result = "FAILED"; }
    await sql.begin(async (tx) => { await step(tx, run.id, node.id, result, said); await go(tx, run, node, "next"); }); return;
  }
  await sql.begin(async (tx) => {
    const [still] = await tx`select 1 from runs where id = ${run.id} and status = 'RUNNING' and node = ${run.node} for update`; if (!still) return;
    if (kind === "IF") { const out = isTrue(set, run.facts) ? "yes" : "no"; await step(tx, run.id, node.id, out.toUpperCase(), `It is ${run.facts[set.field!] || "empty"}`); await go(tx, run, node, out); return; }
    if (kind === "WAIT") { await step(tx, run.id, node.id, "WAITING"); await tx`update runs set status = 'WAITING', claimed_until = null, due_at = now() + ${`${secondsOf(set)} seconds`}::interval where id = ${run.id}`; return; }
    if (kind === "NOTE") { const text = fill(set.note ?? "", run.facts); await note(tx, rule(run.workspace_id), run.order_id ? "ORDER" : topicOf[event!] === "FABRIC" ? "FABRIC" : "MESSAGE", `noted: ${text}`, run.order_id ? { orderId: run.order_id } : {}); await step(tx, run.id, node.id, "DONE", text); await go(tx, run, node, "next"); return; }
    const chat = await chatOf(tx, run);
    if (kind === "PERSON") { const [flow] = await tx<{ name: string }[]>`select name from flows where id = ${run.flow_id}`; await callPerson(tx, chat, run.facts.order ? `${flow!.name}: order ${run.facts.order}` : flow!.name); await step(tx, run.id, node.id, "DONE", "Somebody was called"); await go(tx, run, node, "next"); return; }
    const language = chat.state.language ?? "sq", text = fill(textIn(set.text, language), run.facts), names = [...textIn(set.text, language).matchAll(/\{(\w+)\}/g)].map(([, name]) => run.facts[name as keyof Facts] ?? "");
    await put(tx, chat, "FLOW", text, { why: [`From a workflow`], template: set.template ? { name: set.template, language, values: names } : null });
    if (kind === "SAY") { await step(tx, run.id, node.id, "DONE", text); await go(tx, run, node, "next"); return; }
    // The newest question is the one that a "yes" belongs to.
    await tx`update chats set state = state || '{"asked": null}' where id = ${chat.id}`; await step(tx, run.id, node.id, "WAITING", text); await tx`update runs set status = 'WAITING', claimed_until = null, due_at = now() + ${`${secondsOf(set)} seconds`}::interval where id = ${run.id}`;
  });
}
export async function runFlows() {
  const runs = await sql<Run[]>`update runs set claimed_until = now() + interval '60 seconds' where id in (select id from runs where status in ('RUNNING', 'WAITING') and due_at <= now() and (claimed_until is null or claimed_until < now()) order by due_at limit 10 for update skip locked) returning id, workspace_id, flow_id, chat_id, order_id, facts, graph, status, node, tries`;
  await Promise.all(runs.map((run) => perform(run).catch(async (error: unknown) => { const text = error instanceof Problem ? error.message : "Something went wrong on our side."; if (!(error instanceof Problem)) console.error("A workflow failed:", error); await step(sql, run.id, run.node, "FAILED", text); await end(sql, run, "FAILED"); })));
  return runs.length;
}

export type FlowLine = { id: string; name: string; isOn: boolean; event: Event | null; blocks: number; runs: number; waiting: number; failed: number; lastAt: string | null };
export const listFlows = async (me: Me) => [...await sql<FlowLine[]>`select f.id, f.name, f.is_on as "isOn", f.event, jsonb_array_length(f.graph -> 'nodes') as blocks, r.runs, r.waiting, r.failed, r.last as "lastAt" from flows f cross join lateral (select count(*)::int as runs, count(*) filter (where status = 'WAITING')::int as waiting, count(*) filter (where status = 'FAILED')::int as failed, max(created_at) as last from runs where flow_id = f.id) r where f.workspace_id = ${me.workspaceId} order by f.created_at, f.id`];
export type RunLine = { id: string; status: string; node: string; at: string; dueAt: string | null; who: string; chatId: string | null; orderId: string | null; steps: { node: string; result: string; detail: string; at: string }[] };
export type FlowDetail = { id: string; name: string; isOn: boolean; graph: Graph; secret: string; changedAt: string; runs: RunLine[] };
export async function getFlow(me: Me, id: string): Promise<FlowDetail> {
  const [flow] = await sql<Omit<FlowDetail, "runs">[]>`select id, name, is_on as "isOn", graph, secret, changed_at as "changedAt" from flows where id = ${id} and workspace_id = ${me.workspaceId}`; if (!flow) throw notFound();
  const runs = await sql<RunLine[]>`select r.id, r.status, r.node, r.created_at as at, r.due_at as "dueAt", r.chat_id as "chatId", r.order_id as "orderId", coalesce(case when r.facts ? 'order' then 'Order ' || (r.facts ->> 'order') end, nullif(c.name, ''), c.contact, r.facts ->> 'fabric', 'Every day') as who, coalesce((select jsonb_agg(jsonb_build_object('node', s.node, 'result', s.result, 'detail', s.detail, 'at', s.at) order by s.id) from steps s where s.run_id = r.id), '[]') as steps from runs r left join chats c on c.id = r.chat_id where r.flow_id = ${id} order by r.created_at desc limit 30`;
  return { ...flow, secret: me.role === "ADMIN" ? flow.secret : "", runs: [...runs] };
}
export async function addFlow(me: Me, input: { name?: string | undefined; recipe?: string | undefined }) {
  if ((await sql`select 1 from flows where workspace_id = ${me.workspaceId}`).length >= 40) throw new Problem(409, "Forty workflows are enough.");
  const ready = recipes.find(({ key }) => key === input.recipe), name = input.name || ready?.name || "New workflow", graph: Graph = ready?.graph ?? { nodes: [{ id: "a", kind: "START", x: 0, y: 0, set: {} }], wires: [] };
  const [flow] = await sql<{ id: string }[]>`insert into flows (workspace_id, name, event, graph) values (${me.workspaceId}, ${name}, ${startOf(graph)?.set.event ?? null}, ${json(graph)}) returning id`; await note(sql, actorOf(me), "SETTINGS", `made the workflow “${name}”`); return flow!;
}
/** What runs already keeps the drawing it began with. */
export async function saveFlow(me: Me, id: string, input: { name?: string | undefined; graph?: Graph | undefined; isOn?: boolean | undefined }) {
  await sql.begin(async (tx) => {
    const [flow] = await tx<{ name: string; graph: Graph; is_on: boolean }[]>`select name, graph, is_on from flows where id = ${id} and workspace_id = ${me.workspaceId} for update`; if (!flow) throw notFound();
    const graph = input.graph ?? flow.graph, isOn = input.isOn ?? flow.is_on, name = input.name ?? flow.name, wrong = isOn ? check(graph) : [], start = startOf(graph); if (wrong.length > 0) throw new Problem(422, `Switch it off first, or repair this: ${wrong[0]!.text}`);
    // Switched on at noon, a workflow for 9 o'clock begins tomorrow.
    const starts = isOn && !flow.is_on && start?.set.event === "EVERY_DAY"; await tx`update flows set name = ${name}, graph = ${json(graph)}, event = ${start?.set.event ?? null}, is_on = ${isOn}, changed_at = now(), last_day = case when ${starts} and extract(hour from now() at time zone ${zone}) >= ${start?.set.hour ?? 0} then (now() at time zone ${zone})::date else last_day end where id = ${id}`;
    if (isOn !== flow.is_on) { await note(tx, actorOf(me), "SETTINGS", `switched the workflow “${name}” ${isOn ? "on" : "off"}`); if (!isOn) await stopRuns(tx, sql`flow_id = ${id}`, "The workflow was switched off"); }
  }); return getFlow(me, id);
}
export async function dropFlow(me: Me, id: string) { const [flow] = await sql<{ name: string }[]>`delete from flows where id = ${id} and workspace_id = ${me.workspaceId} returning name`; if (!flow) throw notFound(); await note(sql, actorOf(me), "SETTINGS", `deleted the workflow “${flow.name}”`); }
/** So nobody has to wait two days to see whether it works. */
export async function skipWait(me: Me, runId: string) { const [run] = await sql<{ flow_id: string }[]>`update runs set due_at = now() where id = ${runId} and workspace_id = ${me.workspaceId} and status = 'WAITING' returning flow_id`; if (!run) throw new Problem(409, "This one doesn’t wait any more."); wake(); return { ok: true }; }
