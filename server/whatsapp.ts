import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { newToken, type Me } from "./auth";
import { receive } from "./chats";
import { sql } from "./db";
import { notFound, Problem } from "./errors";
import { log } from "./log";
import { siteUrl } from "./mail";
import { canSeal, open, seal } from "./seal";

/** The Cloud API of Meta. The address can be changed, so the tests talk to a small server of their own. */
const graph = () => process.env.WHATSAPP_API ?? "https://graph.facebook.com/v24.0";
type Line = { phone_id: string; token: string; secret: string; verify: string };
export type Outgoing = { to: string; text: string; photo?: { type: string; bytes: Buffer } | null; template?: { name: string; language: string; values: string[] } | null };
async function ask(token: string, path: string, init: RequestInit = {}) {
  let response: Response; try { response = await fetch(`${graph()}/${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers }, signal: AbortSignal.timeout(12_000) }); } catch { throw new Problem(502, "WhatsApp didn’t answer."); }
  const body = (await response.json().catch(() => ({}))) as { error?: { message?: string; code?: number } } & Record<string, unknown>;
  if (!response.ok) throw new Problem(502, `WhatsApp said: ${body.error?.message ?? response.status}`);
  return body;
}
/** Only the digits, as WhatsApp wants them. */
const digits = (phone: string) => phone.replace(/\D/g, "");
export async function deliver(workspaceId: string, message: Outgoing): Promise<string> {
  const [line] = await sql<Line[]>`select phone_id, token, secret, verify from lines where workspace_id = ${workspaceId}`; if (!line) throw new Problem(409, "WhatsApp isn’t connected.");
  const token = open(line.token), to = digits(message.to); let content: object;
  if (message.template) content = { type: "template", template: { name: message.template.name, language: { code: message.template.language }, ...(message.template.values.length > 0 && { components: [{ type: "body", parameters: message.template.values.map((text) => ({ type: "text", text: text || "–" })) }] }) } };
  else if (message.photo) { const form = new FormData(); form.set("messaging_product", "whatsapp"); form.set("file", new Blob([new Uint8Array(message.photo.bytes)], { type: message.photo.type }), "photo"); const { id } = await ask(token, `${line.phone_id}/media`, { method: "POST", body: form }); content = { type: "image", image: { id, caption: message.text } }; }
  else content = { type: "text", text: { body: message.text.slice(0, 4096), preview_url: false } };
  const answer = await ask(token, `${line.phone_id}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, ...content }) }) as { messages?: { id: string }[] };
  return answer.messages?.[0]?.id ?? "";
}
export async function lineOf(me: Me) {
  const [line] = await sql<{ phone: string; phoneId: string; verify: string; error: string | null; connectedAt: string; lastInAt: string | null }[]>`select phone, phone_id as "phoneId", verify, error, connected_at as "connectedAt", last_in_at as "lastInAt" from lines where workspace_id = ${me.workspaceId}`;
  return { canConnect: canSeal() && !me.isDemo, address: `${siteUrl}/api/whatsapp/${me.workspaceId}`, line: line ? { ...line, verify: me.role === "ADMIN" ? line.verify : "" } : null };
}
/** Asks Meta for the number first, so a wrong key is found now and not when the first customer writes. */
export async function connect(me: Me, input: { phoneId: string; token: string; secret: string }) {
  if (me.isDemo) throw new Problem(403, "A demo can’t be connected. Create your own shop for that.");
  const token = seal(input.token), secret = seal(input.secret), about = await ask(input.token, `${input.phoneId}?fields=display_phone_number`) as { display_phone_number?: string };
  await sql.begin(async (tx) => {
    await tx`insert into lines (workspace_id, phone_id, phone, token, secret, verify) values (${me.workspaceId}, ${input.phoneId}, ${about.display_phone_number ?? ""}, ${token}, ${secret}, ${newToken().slice(0, 24)}) on conflict (workspace_id) do update set phone_id = excluded.phone_id, phone = excluded.phone, token = excluded.token, secret = excluded.secret, error = null, connected_at = now()`.catch((error: { code?: string }) => { if (error.code === "23505") throw new Problem(409, "Please check the form.", { phoneId: "Another shop uses this number." }); throw error; });
    await log(tx, { workspaceId: me.workspaceId, userId: me.id, actor: me.name, kind: "SETTINGS", message: `connected WhatsApp ${about.display_phone_number ?? ""}`.trim() });
  });
  return lineOf(me);
}
export async function disconnect(me: Me) { const rows = await sql`delete from lines where workspace_id = ${me.workspaceId} returning phone_id`; if (rows.length === 0) throw notFound(); await log(sql, { workspaceId: me.workspaceId, userId: me.id, actor: me.name, kind: "SETTINGS", message: "disconnected WhatsApp" }); }

/** Meta asks once whether this address really belongs to the shop. */
export async function greet(workspaceId: string, query: URLSearchParams) {
  const [line] = await sql<Line[]>`select verify from lines where workspace_id = ${workspaceId}`;
  if (!line || query.get("hub.mode") !== "subscribe" || query.get("hub.verify_token") !== line.verify) throw new Problem(403, "This isn’t the right word.");
  return new Response(query.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain", "x-content-type-options": "nosniff" } });
}
const change = z.object({
  metadata: z.object({ phone_number_id: z.string() }), contacts: z.array(z.object({ wa_id: z.string(), profile: z.object({ name: z.string() }).optional() })).optional(),
  messages: z.array(z.object({ id: z.string(), from: z.string(), type: z.string(), text: z.object({ body: z.string() }).optional(), button: z.object({ text: z.string() }).optional(), interactive: z.looseObject({ button_reply: z.object({ title: z.string() }).optional(), list_reply: z.object({ title: z.string() }).optional() }).optional(), image: z.looseObject({ caption: z.string().optional() }).optional() })).optional(),
  statuses: z.array(z.object({ id: z.string(), status: z.string(), errors: z.array(z.looseObject({ title: z.string().optional() })).optional() })).optional(),
});
const envelope = z.object({ entry: z.array(z.object({ changes: z.array(z.object({ field: z.string(), value: z.unknown() })) })) });
const order = ["NEW", "SENT", "DELIVERED", "READ"];
/** A message from WhatsApp. Without the signature of Meta it isn't read at all. */
export async function hear(workspaceId: string, request: Request) {
  const bytes = Buffer.from(await request.arrayBuffer()); if (bytes.length > 1_000_000) throw new Problem(413, "This is too much.");
  const [line] = await sql<Line[]>`select phone_id, secret, token, verify from lines where workspace_id = ${workspaceId}`; if (!line) throw notFound();
  const wanted = Buffer.from(`sha256=${createHmac("sha256", open(line.secret)).update(bytes).digest("hex")}`), has = Buffer.from(request.headers.get("x-hub-signature-256") ?? ""); if (has.length !== wanted.length || !timingSafeEqual(has, wanted)) throw new Problem(401, "The signature isn’t right.");
  let body: unknown; try { body = JSON.parse(bytes.toString("utf8")); } catch { throw new Problem(422, "This isn’t JSON."); }
  const parsed = envelope.safeParse(body); if (!parsed.success) return;
  for (const { value, field } of parsed.data.entry.flatMap(({ changes }) => changes)) {
    // Meta sends many kinds of news. What this doesn't know is left out, and Meta still hears that it arrived.
    const one = field === "messages" ? change.safeParse(value) : null; if (!one?.success || one.data.metadata.phone_number_id !== line.phone_id) continue;
    for (const message of one.data.messages ?? []) {
      const text = message.text?.body ?? message.button?.text ?? message.interactive?.button_reply?.title ?? message.interactive?.list_reply?.title ?? null, name = one.data.contacts?.find(({ wa_id }) => wa_id === message.from)?.profile?.name ?? "";
      await receive({ workspaceId, contact: `+${digits(message.from)}`, name, text: text ?? message.image?.caption ?? "", ...(text === null && { media: message.type }), externalId: message.id });
    }
    for (const { id, status, errors } of one.data.statuses ?? []) {
      const next = status.toUpperCase(); if (next === "FAILED") { await sql`update said set state = 'FAILED', error = ${errors?.[0]?.title ?? "WhatsApp couldn’t deliver it."} where workspace_id = ${workspaceId} and external_id = ${id}`; continue; }
      if (order.includes(next)) await sql`update said set state = ${next} where workspace_id = ${workspaceId} and external_id = ${id} and state = any(${order.slice(0, order.indexOf(next))})`;
    }
  }
  await sql`update lines set last_in_at = now(), error = null where workspace_id = ${workspaceId}`;
}
