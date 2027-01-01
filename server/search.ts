import type { Status } from "../loom/flow";
import type { Me } from "./auth";
import { sql } from "./db";

export type Found = { orders: { id: string; number: number; name: string; status: Status }[]; products: { id: string; name: string; free: number }[]; customers: { id: string; name: string; city: string }[]; chats: { id: string; name: string; contact: string }[]; flows: { id: string; name: string }[] };
/** A few of each kind, the newest first. */
export async function search(me: Me, text: string): Promise<Found> {
  const q = `%${text.trim().slice(0, 80).replace(/[\\%_]/g, "\\$&")}%`, number = /^#?\d{1,8}$/.test(text.trim()) ? Number(text.trim().replace("#", "")) : -1, id = me.workspaceId;
  const [orders, products, customers, chats, flows] = await Promise.all([
    sql<Found["orders"]>`select o.id, o.number, c.name, o.status from orders o join customers c on c.id = o.customer_id where o.workspace_id = ${id} and (o.number = ${number} or c.name ilike ${q} or c.phone ilike ${q} or o.tracking ilike ${q}) order by (o.number = ${number}) desc, o.created_at desc limit 5`,
    sql<Found["products"]>`select p.id, p.name, coalesce(sum(v.on_hand - v.reserved), 0)::int as free from products p left join variants v on v.product_id = p.id and v.is_active where p.workspace_id = ${id} and p.archived_at is null and (p.name ilike ${q} or array_to_string(p.words, ' ') ilike ${q}) group by p.id order by p.name limit 4`,
    sql<Found["customers"]>`select id, name, city from customers where workspace_id = ${id} and (name ilike ${q} or phone ilike ${q}) order by created_at desc, name limit 4`,
    sql<Found["chats"]>`select id, name, contact from chats where workspace_id = ${id} and (name ilike ${q} or contact ilike ${q}) order by last_at desc limit 4`, sql<Found["flows"]>`select id, name from flows where workspace_id = ${id} and name ilike ${q} order by created_at limit 3`,
  ]); return { orders: [...orders], products: [...products], customers: [...customers], chats: [...chats], flows: [...flows] };
}
