import { compare, readStatement, type Sent } from "../loom/statement";
import type { Me } from "./auth";
import { sql } from "./db";
import { Problem } from "./errors";
import { actorOf, note } from "./log";
import { readSheet } from "./sheet";
import { readCsv } from "./csv";

/** The money that the courier collected at the doors. First it is only compared; with `isFinal` it is written down. */
export async function settle(me: Me, file: { name: string; bytes: Uint8Array }, isFinal: boolean) {
  const isSheet = file.bytes[0] === 0x50 && file.bytes[1] === 0x4b; let cells: string[][];
  try { cells = isSheet ? readSheet(file.bytes) : readCsv(new TextDecoder().decode(file.bytes)); } catch { throw new Problem(422, "This file can’t be read. Please use CSV or Excel (.xlsx)."); }
  if (cells.length > 5001) throw new Problem(413, "At most 5,000 rows.");
  const { rows, troubles } = readStatement(cells);
  if (troubles.length === 0 && rows.length === 0) troubles.push({ row: 1, message: "There are no parcels in this file." });
  return sql.begin(async (tx) => {
    const sent = await tx<Sent[]>`select o.id, o.number, o.tracking, o.total, c.name as customer, o.status, o.settled_at as "settledAt" from orders o join customers c on c.id = o.customer_id where o.workspace_id = ${me.workspaceId} and o.payment = 'COD' and upper(o.tracking) = any(${rows.map((one) => one.tracking.toUpperCase())}) order by o.id for update of o`, result = compare(rows, [...sent]), paid = result.checked.filter(({ verdict }) => verdict === "RIGHT" || verdict === "WRONG_AMOUNT");
    if (isFinal && troubles.length === 0) {
      if (paid.length === 0) throw new Problem(422, "There is nothing new in this list.");
      const [statement] = await tx<{ id: string }[]>`insert into statements (workspace_id, name, parcels, paid, missing) values (${me.workspaceId}, ${file.name.slice(0, 120)}, ${paid.length}, ${result.paid}, ${result.missing}) returning id`;
      for (const one of paid) {
        await tx`update orders set settled_at = now(), settled_amount = ${one.amount}, statement_id = ${statement!.id}, status = case when status = 'SENT' then 'DELIVERED'::order_status else status end, version = version + 1, changed_at = now() where id = ${one.order!.id}`;
        await note(tx, actorOf(me), "MONEY", `wrote down ${one.amount} € from the courier${one.verdict === "WRONG_AMOUNT" ? `, but it should be ${one.order!.total} €` : ""}`, { orderId: one.order!.id });
      }
      await note(tx, actorOf(me), "MONEY", `checked the list ${file.name.slice(0, 80)}: ${paid.length} parcels, ${result.paid} €`);
    }
    return { ...result, troubles, isSaved: isFinal && troubles.length === 0 };
  });
}
export type Open = { id: string; number: number; tracking: string | null; total: string; customer: string; city: string; sentAt: string };
export const openParcels = async (me: Me) => ({ open: [...await sql<Open[]>`select o.id, o.number, o.tracking, o.total, c.name as customer, c.city, o.sent_at as "sentAt" from orders o join customers c on c.id = o.customer_id where o.workspace_id = ${me.workspaceId} and o.payment = 'COD' and o.settled_at is null and o.status in ('SENT', 'DELIVERED') order by o.sent_at limit 500`], statements: [...await sql<{ id: string; name: string; parcels: number; paid: string; missing: string; at: string }[]>`select id, name, parcels, paid, missing, at from statements where workspace_id = ${me.workspaceId} order by at desc limit 30`] });
