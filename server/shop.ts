import { fitOf } from "../loom/fit";
import { match, type Offered } from "../loom/match";
import { sizeTable } from "../loom/patterns";
import { read, type Known } from "../loom/read";
import type { Me } from "./auth";
import { sql } from "./db";
import { notFound } from "./errors";
import { actorOf, note } from "./log";

export type ShopItem = Offered & Known & { photoId: string | null; pattern: string; hexes: Record<string, string> };
/** Everything the reader has to know about the shop: names, words, stock, sizes, and how each product fits. */
export async function shop(workspaceId: string): Promise<ShopItem[]> {
  const rows = await sql<{ id: string; name: string; pattern: string; price: string; sizes: string[]; words: string[]; measures: Record<string, object>; photo_id: string | null; variants: { id: string; color: string; size: string; free: number; hex: string | null }[]; kept: number; small: number; large: number }[]>`select p.id, p.name, p.pattern, p.price, p.sizes, p.words, p.measures, p.photo_id,
    (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'color', v.color, 'size', v.size, 'free', v.on_hand - v.reserved, 'hex', f.hex) order by v.created_at, v.color, array_position(p.sizes, v.size)), '[]') from variants v left join fabrics f on f.id = v.fabric_id where v.product_id = p.id and v.is_active) as variants, e.*
    from products p left join lateral (select coalesce(sum(i.quantity) filter (where o.status = 'DELIVERED'), 0)::int as kept, coalesce(sum(i.returned) filter (where i.return_reason = 'SMALL'), 0)::int as small, coalesce(sum(i.returned) filter (where i.return_reason = 'LARGE'), 0)::int as large from order_items i join orders o on o.id = i.order_id join variants v on v.id = i.variant_id where v.product_id = p.id) e on true
    where p.workspace_id = ${workspaceId} and p.archived_at is null order by p.name`;
  return rows.map((row) => ({ id: row.id, name: row.name, pattern: row.pattern, price: row.price, sizes: row.sizes, words: row.words, photoId: row.photo_id, colors: [...new Set(row.variants.map(({ color }) => color))], hexes: Object.fromEntries(row.variants.map(({ color, hex }) => [color, hex ?? ""])), variants: row.variants.map(({ id, color, size, free }) => ({ id, color, size, free })), measures: Object.fromEntries(row.sizes.filter((size) => sizeTable[size]).map((size) => [size, { ...sizeTable[size]!, ...row.measures[size] }])), fit: fitOf(row) }));
}
export type Message = { id: string; channel: string; sender: string; text: string; status: "OPEN" | "ANSWERED" | "ORDERED" | "CLOSED"; at: string; orderId: string | null; order: number | null };
export type MessageLine = Message & { state: "READY" | "ASK" | "OTHER"; pieces: number };
const columns = sql`m.id, m.channel, m.sender, m.text, m.status, m.at, m.order_id as "orderId", o.number as order from messages m left join orders o on o.id = m.order_id`;
export async function listMessages(me: Me, query: URLSearchParams) {
  const status = query.get("status") ?? "OPEN", q = `%${(query.get("q") ?? "").trim().replace(/[\\%_]/g, "\\$&")}%`, rows = await sql<Message[]>`select ${columns} where m.workspace_id = ${me.workspaceId} ${status === "ALL" ? sql`` : sql`and m.status = ${status}`} and (m.text ilike ${q} or m.sender ilike ${q}) order by m.at desc limit 100`, goods = await shop(me.workspaceId);
  const counts = await sql<{ status: string; count: number }[]>`select status, count(*)::int as count from messages where workspace_id = ${me.workspaceId} group by status`;
  return { rows: rows.map((one): MessageLine => { const reading = read(one.text, goods), draft = match(reading, goods, me.shipping); return { ...one, state: reading.wants === "OTHER" ? "OTHER" : draft.isReady ? "READY" : "ASK", pieces: reading.items.reduce((sum, { quantity }) => sum + quantity, 0) }; }), counts: Object.fromEntries(counts.map((one) => [one.status, one.count])) as Record<string, number> };
}
export async function getMessage(me: Me, id: string) { const [message] = await sql<Message[]>`select ${columns} where m.id = ${id} and m.workspace_id = ${me.workspaceId}`; if (!message) throw notFound(); return message; }
export async function addMessage(me: Me, input: { channel: string; sender: string; text: string; externalId?: string | null }) {
  const [made] = await sql<{ id: string }[]>`insert into messages (workspace_id, channel, sender, text, external_id) values (${me.workspaceId}, ${input.channel}, ${input.sender}, ${input.text}, ${input.externalId ?? null}) on conflict (workspace_id, external_id) do nothing returning id`;
  if (made) return { id: made.id, isNew: true };
  const [old] = await sql<{ id: string }[]>`select id from messages where workspace_id = ${me.workspaceId} and external_id = ${input.externalId!}`; return { id: old!.id, isNew: false };
}
export async function setMessage(me: Me, id: string, status: "OPEN" | "ANSWERED" | "CLOSED") {
  const [row] = await sql<{ sender: string }[]>`update messages set status = ${status} where id = ${id} and workspace_id = ${me.workspaceId} and status <> 'ORDERED' returning sender`; if (!row) throw notFound();
  if (status !== "OPEN") await note(sql, actorOf(me), "MESSAGE", status === "ANSWERED" ? `answered ${row.sender}` : `closed the message of ${row.sender}`);
}
