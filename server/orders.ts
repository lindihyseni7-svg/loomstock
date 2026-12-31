import type { Reason } from "../loom/fit";
import { canGo, holds, type Status } from "../loom/flow";
import { sum } from "../loom/money";
import type { Me } from "./auth";
import { sql, type Tx } from "./db";
import { notFound, Problem } from "./errors";
import { actorOf, note, rule, type Actor } from "./log";
import { emit } from "./signals";
import { hold, move, type Step } from "./stock";

export type NewOrder = { customer: { name: string; phone: string; city: string; street: string }; items: { variantId: string; quantity: number }[]; channel: string; payment: "COD" | "PAID"; note: string | null; messageId?: string | undefined; /** The same key never writes a second order. */ sourceKey?: string; /** Refuse it when something isn’t on the shelf, and don’t write a waiting order. */ onlyThere?: boolean };
type Row = { id: string; number: number; status: Status; version: number; payment: "COD" | "PAID"; settled_at: Date | null; tracking: string | null };
const itemsOf = (tx: Tx, id: string) => tx<{ variant_id: string; quantity: number }[]>`select variant_id, quantity from order_items where order_id = ${id} order by position`;

/** Reserves all or nothing. Says whether it worked; what is missing stays with the draft and shows up at the cutting table. */
async function reserve(tx: Tx, actor: Actor, orderId: string) {
  const items = await itemsOf(tx, orderId), stock = await hold(tx, actor.workspaceId, items.map((one) => one.variant_id));
  if (items.some((one) => { const has = stock.get(one.variant_id)!; return has.onHand - has.reserved < one.quantity; })) return false;
  await move(tx, actor, items.map((one): Step => ({ variantId: one.variant_id, kind: "RESERVED", onHand: 0, reserved: one.quantity, orderId })));
  await tx`update orders set status = 'CONFIRMED', version = version + 1, changed_at = now() where id = ${orderId}`;
  return true;
}
export async function createOrder(me: Me, input: NewOrder) {
  return sql.begin(async (tx) => {
    const actor = actorOf(me), merged = new Map<string, number>(); for (const one of input.items) merged.set(one.variantId, (merged.get(one.variantId) ?? 0) + one.quantity);
    if (input.sourceKey) { const [same] = await tx<{ id: string; number: number; status: Status }[]>`select id, number, status from orders where workspace_id = ${me.workspaceId} and source_key = ${input.sourceKey}`; if (same) return { id: same.id, number: same.number, isConfirmed: same.status !== "DRAFT" }; }
    if (input.messageId) { const [message] = await tx<{ status: string }[]>`select status from messages where id = ${input.messageId} and workspace_id = ${me.workspaceId} for update`; if (!message) throw notFound(); if (message.status === "ORDERED") throw new Problem(409, "There is an order for this message already."); }
    const goods = await tx<{ id: string; name: string; color: string; size: string; price: string }[]>`select v.id, p.name, v.color, v.size, p.price from variants v join products p on p.id = v.product_id where v.workspace_id = ${me.workspaceId} and v.id = any(${[...merged.keys()]}) and v.is_active and p.archived_at is null`;
    if (goods.length !== merged.size) throw new Problem(422, "One of the things isn’t sold any more. Please choose again.");
    const { name, phone, city, street } = input.customer;
    // The phone number is the person: the same number with a new address is the same customer who moved.
    const [customer] = await tx<{ id: string }[]>`insert into customers (workspace_id, name, phone, city, street) values (${me.workspaceId}, ${name}, ${phone}, ${city}, ${street}) on conflict (workspace_id, phone) do update set name = excluded.name, city = case when excluded.city = '' then customers.city else excluded.city end, street = case when excluded.street = '' then customers.street else excluded.street end returning id`;
    const [workspace] = await tx<{ number: number; shipping: string }[]>`update workspaces set next_order = next_order + 1 where id = ${me.workspaceId} returning next_order - 1 as number, shipping`;
    const lines = [...merged].map(([id, quantity], position) => ({ ...goods.find((one) => one.id === id)!, quantity, position })), total = sum([...lines, { quantity: 1, price: workspace!.shipping }]);
    const [order] = await tx<{ id: string }[]>`insert into orders (workspace_id, number, customer_id, channel, payment, shipping, total, note, source_key) values (${me.workspaceId}, ${workspace!.number}, ${customer!.id}, ${input.channel}, ${input.payment}, ${workspace!.shipping}, ${total}, ${input.note}, ${input.sourceKey ?? null}) returning id`, id = order!.id;
    await tx`insert into order_items ${tx(lines.map((one) => ({ order_id: id, position: one.position, variant_id: one.id, name: one.name, color: one.color, size: one.size, quantity: one.quantity, price: one.price })))}`;
    if (input.messageId) await tx`update messages set status = 'ORDERED', order_id = ${id} where id = ${input.messageId}`;
    await note(tx, actor, "ORDER", `wrote order ${workspace!.number}${input.messageId ? " from a message" : input.sourceKey ? " in the chat" : ""}`, { orderId: id });
    const isConfirmed = await reserve(tx, actor, id); if (!isConfirmed && input.onlyThere) throw new Problem(409, "Somebody took the last one a moment ago.");
    await emit(tx, me.workspaceId, "ORDER_NEW", { orderId: id }); if (isConfirmed) await emit(tx, me.workspaceId, "ORDER_READY", { orderId: id });
    await note(tx, rule(me.workspaceId), "ORDER", isConfirmed ? "reserved everything" : "didn’t reserve it: something has to be sewn first", { orderId: id });
    return { id, number: workspace!.number, isConfirmed };
  });
}
/** After clothes were sewn, came back or were freed: the oldest drafts get them first. */
export async function fillDrafts(workspaceId: string) {
  let filled = 0;
  for (const { id } of await sql<{ id: string }[]>`select id from orders where workspace_id = ${workspaceId} and status = 'DRAFT' order by created_at, number`) await sql.begin(async (tx) => {
    const [order] = await tx`select 1 from orders where id = ${id} and status = 'DRAFT' for update`; if (!order) return;
    if (await reserve(tx, rule(workspaceId), id)) { filled++; await emit(tx, workspaceId, "ORDER_READY", { orderId: id }); await note(tx, rule(workspaceId), "ORDER", "reserved everything: the clothes are there now", { orderId: id }); }
  });
  return filled;
}
async function lock(tx: Tx, me: Me, id: string, version?: number) {
  const [order] = await tx<Row[]>`select id, number, status, version, payment, settled_at, tracking from orders where id = ${id} and workspace_id = ${me.workspaceId} for update`;
  if (!order) throw notFound();
  if (version !== undefined && order.version !== version) throw new Problem(409, "Somebody changed this order just now. Look at it again.");
  return order;
}
export type Change = { to: Status; version?: number | undefined; reason?: string | null; tracking?: string | null; returned?: Record<string, { good: number; reason: Reason }> | undefined };
const did: Record<Status, string> = { DRAFT: "", CONFIRMED: "opened the parcel again", PACKED: "packed it", SENT: "gave it to the courier", DELIVERED: "marked it as delivered", CANCELLED: "cancelled it", RETURNED: "took it back" };
async function change(tx: Tx, me: Me, id: string, input: Change) {
  const actor = actorOf(me), order = await lock(tx, me, id, input.version), { to } = input;
  if (!canGo(order.status, to)) throw new Problem(409, `Order ${order.number} is ${order.status.toLowerCase()} and can’t become ${to.toLowerCase()}.`);
  if (order.status === "DRAFT" && to === "CONFIRMED") { if (!(await reserve(tx, actor, id))) throw new Problem(409, "Not everything is there. It has to be sewn first."); await emit(tx, me.workspaceId, "ORDER_READY", { orderId: id }); await note(tx, actor, "ORDER", "confirmed it: everything is reserved", { orderId: id }); return false; }
  const items = await itemsOf(tx, id); await hold(tx, me.workspaceId, items.map((one) => one.variant_id));
  const steps: Step[] = [], add = (kind: Step["kind"], variantId: string, onHand: number, reserved: number, reason?: string | null) => steps.push({ kind, variantId, onHand, reserved, orderId: id, reason: reason ?? null });
  if (to === "SENT") for (const one of items) add("SOLD", one.variant_id, -one.quantity, -one.quantity);
  if (to === "CANCELLED" && holds(order.status)) for (const one of items) add("RELEASED", one.variant_id, 0, -one.quantity, input.reason);
  if (to === "RETURNED") for (const one of items) {
    const back = input.returned?.[one.variant_id] ?? { good: one.quantity, reason: "REFUSED" as Reason };
    if (back.good < 0 || back.good > one.quantity) throw new Problem(422, `At most ${one.quantity} can come back.`);
    await tx`update order_items set returned = ${one.quantity}, return_reason = ${back.reason} where order_id = ${id} and variant_id = ${one.variant_id}`;
    if (back.good > 0) add("RETURNED", one.variant_id, back.good, 0, back.reason);
  }
  await move(tx, actor, steps);
  if (input.tracking && (await tx`select 1 from orders where workspace_id = ${me.workspaceId} and upper(tracking) = upper(${input.tracking}) and id <> ${id}`).length > 0) throw new Problem(422, "Please check the form.", { tracking: "Another parcel has this number." });
  await tx`update orders set status = ${to}, version = version + 1, changed_at = now(), sent_at = ${to === "SENT" ? tx`now()` : tx`sent_at`}, tracking = coalesce(${input.tracking || null}, tracking), reason = ${input.reason ?? null} where id = ${id}`;
  if (to === "SENT" || to === "DELIVERED" || to === "RETURNED" || to === "CANCELLED") await emit(tx, me.workspaceId, `ORDER_${to}`, { orderId: id });
  await note(tx, actor, "ORDER", `${did[to]}${input.reason ? `: ${input.reason}` : ""}`, { orderId: id });
  return to === "CANCELLED" || to === "RETURNED";
}
export async function changeStatus(me: Me, id: string, input: Change) { const isFree = await sql.begin((tx) => change(tx, me, id, input)); if (isFree) await fillDrafts(me.workspaceId); }
/** Each order on its own: one that can't be changed doesn't hold back the others. */
export async function changeMany(me: Me, ids: string[], to: Status) {
  let done = 0; const failed: string[] = [];
  for (const id of ids) try { await sql.begin((tx) => change(tx, me, id, { to })); done++; } catch (error) { if (!(error instanceof Problem)) throw error; failed.push(error.message); }
  if (to === "CANCELLED") await fillDrafts(me.workspaceId);
  return { done, failed };
}
export const changeOrder = (me: Me, id: string, input: { tracking?: string | null | undefined; note?: string | null | undefined; payment?: "COD" | "PAID" | undefined }) => sql.begin(async (tx) => {
  const order = await lock(tx, me, id);
  if (input.payment && input.payment !== order.payment && order.settled_at) throw new Problem(409, "The courier paid for this order already.");
  if (input.tracking && (await tx`select 1 from orders where workspace_id = ${me.workspaceId} and upper(tracking) = upper(${input.tracking}) and id <> ${id}`).length > 0) throw new Problem(422, "Please check the form.", { tracking: "Another parcel has this number." });
  await tx`update orders set tracking = ${input.tracking === undefined ? tx`tracking` : input.tracking || null}, note = ${input.note === undefined ? tx`note` : input.note || null}, payment = ${input.payment ?? order.payment}, version = version + 1, changed_at = now() where id = ${id}`;
  const parts = [input.tracking !== undefined && (input.tracking ?? "") !== (order.tracking ?? "") && "the tracking number", input.payment && input.payment !== order.payment && "the payment"].filter(Boolean);
  await note(tx, actorOf(me), "ORDER", `changed ${parts.length ? parts.join(" and ") : "the note"}`, { orderId: id });
});
