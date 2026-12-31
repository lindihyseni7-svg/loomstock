import { sql, type Tx } from "./db";
import { Problem } from "./errors";
import type { Actor } from "./log";
import { emit } from "./signals";

export type Step = { variantId: string; kind: "SEWN" | "RESERVED" | "RELEASED" | "SOLD" | "RETURNED" | "COUNTED"; onHand: number; reserved: number; orderId?: string; cutId?: string; reason?: string | null };
export type Held = { id: string; onHand: number; reserved: number; name: string };
/** Locks the clothes, always in the same order, so two orders for the same things wait for each other instead of blocking each other. */
export async function hold(tx: Tx, workspaceId: string, ids: string[]) {
  const rows = await tx<Held[]>`select v.id, v.on_hand as "onHand", v.reserved, p.name || ', ' || v.color || ', ' || v.size as name from variants v join products p on p.id = v.product_id where v.workspace_id = ${workspaceId} and v.id = any(${[...new Set(ids)]}) order by v.id for update of v`;
  if (rows.length !== new Set(ids).size) throw new Problem(422, "One of the things doesn’t exist any more.");
  return new Map(rows.map((row) => [row.id, row]));
}
export async function move(tx: Tx, actor: Actor, steps: Step[]) {
  for (const one of steps) { const [after] = await tx<{ free: number }[]>`insert into moves (workspace_id, variant_id, kind, on_hand, reserved, on_hand_after, reserved_after, order_id, cut_id, actor, reason) values (${actor.workspaceId}, ${one.variantId}, ${one.kind}, ${one.onHand}, ${one.reserved}, 0, 0, ${one.orderId ?? null}, ${one.cutId ?? null}, ${actor.name}, ${one.reason ?? null}) returning on_hand_after - reserved_after as free`; if (after!.free > 0 && after!.free - (one.onHand - one.reserved) <= 0) await emit(tx, actor.workspaceId, "STOCK_BACK", { variantId: one.variantId }); }
}
/** Adds up all history again and compares it with the stock: clothes, reservations and centimetres of fabric. */
export async function proof(workspaceId: string) {
  const [row] = await sql<{ variants: number; moves: number; rolls: number; wrong: number }[]>`with a as (select v.id, v.on_hand, v.reserved, coalesce(sum(m.on_hand), 0) as sum_hand, coalesce(sum(m.reserved), 0) as sum_reserved, count(m.id) as moves, (select coalesce(sum(i.quantity), 0) from order_items i join orders o on o.id = i.order_id where i.variant_id = v.id and o.status in ('CONFIRMED', 'PACKED')) as promised from variants v left join moves m on m.variant_id = v.id where v.workspace_id = ${workspaceId} group by v.id),
    b as (select r.id, r.left_cm, coalesce(sum(m.cm), 0) as sum_cm from rolls r left join roll_moves m on m.roll_id = r.id where r.workspace_id = ${workspaceId} group by r.id)
    select (select count(*) from a)::int as variants, (select coalesce(sum(moves), 0) from a)::int as moves, (select count(*) from b)::int as rolls, ((select count(*) from a where on_hand <> sum_hand or reserved <> sum_reserved or reserved <> promised) + (select count(*) from b where left_cm <> sum_cm))::int as wrong`;
  return row!;
}
