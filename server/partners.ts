/** The other programs. Each one works alone, and each one has an open demo, so no secret is needed to connect them. */
export type Partner = "ORDERFLOW" | "INVOICEFLOW" | "TRACEPULSE";
export const names: Record<Partner, string> = { ORDERFLOW: "OrderFlow", INVOICEFLOW: "InvoiceFlow", TRACEPULSE: "TracePulse" };
const settings: Record<Partner, { url: string | undefined; demo: string; keys: string }> = {
  ORDERFLOW: { url: process.env.ORDERFLOW_URL, demo: "/api/demo", keys: "/api/keys" }, INVOICEFLOW: { url: process.env.INVOICEFLOW_URL, demo: "/api/demo", keys: "/api/keys" }, TRACEPULSE: { url: process.env.TRACEPULSE_URL, demo: "/api/auth/demo", keys: "/api/intake/keys" },
};
export const addressOfPartner = (partner: Partner) => settings[partner].url?.replace(/\/+$/, "") || null;
type Access = { key: string; cookie: string; until: number };
const shared = globalThis as { partnerAccess?: Map<Partner, Promise<Access>> }, open = (shared.partnerAccess ??= new Map());
/** A free server sleeps without visitors and needs up to a minute to wake up. */
const patience = 75_000, hours = 3;
async function connect(partner: Partner): Promise<Access> {
  const base = addressOfPartner(partner)!, { demo, keys } = settings[partner], started = await fetch(base + demo, { method: "POST", signal: AbortSignal.timeout(patience) });
  if (!started.ok) throw new Error(`${names[partner]} didn’t open its demo (${started.status}).`);
  const cookie = started.headers.getSetCookie().map((one) => one.split(";")[0]).join("; "), made = await fetch(base + keys, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ name: "LoomStock" }), signal: AbortSignal.timeout(patience) });
  if (!made.ok) throw new Error(`${names[partner]} didn’t give a key (${made.status}).`); return { key: ((await made.json()) as { key: string }).key, cookie, until: Date.now() + hours * 3_600_000 };
}
async function accessTo(partner: Partner) {
  const known = await open.get(partner)?.catch(() => null); if (known && known.until > Date.now()) return known;
  const next = connect(partner); open.set(partner, next); next.catch(() => { if (open.get(partner) === next) open.delete(partner); }); return next;
}
export const forget = (partner: Partner) => open.delete(partner);
/** Opens the connection early, while the visitor still writes in the chat. */
export function wake() { for (const partner of Object.keys(settings) as Partner[]) if (addressOfPartner(partner)) void accessTo(partner).catch(() => undefined); }

export type Answer = { status: number; body: unknown };
/** One call with the key of the program. `isCut` is the cable that the visitor pulled out: the call really goes to an address where nobody answers. */
export async function callPartner(partner: Partner, method: string, path: string, body: object | FormData | undefined, { trace, isCut = false }: { trace: string; isCut?: boolean }): Promise<Answer> {
  for (let isSecond = false; ; isSecond = true) {
    const access = isCut ? { key: "", cookie: "" } : await accessTo(partner), isForm = body instanceof FormData, auth: Record<string, string> = partner === "TRACEPULSE" ? (path.startsWith("/v1/") ? { "x-tracepulse-key": access.key } : { cookie: access.cookie }) : { authorization: `Bearer ${access.key}` };
    const response = await fetch((isCut ? "http://127.0.0.1:9" : addressOfPartner(partner)!) + path, { method, headers: { ...auth, traceparent: trace, ...(body && !isForm && { "content-type": "application/json" }) }, ...(body && { body: isForm ? body : JSON.stringify(body) }), signal: AbortSignal.timeout(patience) });
    // The demo there ends after some hours. Then a new one is opened, once.
    if (response.status === 401 && !isSecond) { forget(partner); continue; }
    const text = await response.text(); let parsed: unknown = text; try { parsed = text ? JSON.parse(text) : null; } catch { /* not JSON, the text is kept */ }
    return { status: response.status, body: parsed };
  }
}
