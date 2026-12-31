import { cents, money, readMoney } from "./money";
import { plain } from "./words";

/** The list that a courier sends with the money: which parcels were paid at the door, and how much. */
export type StatementRow = { row: number; tracking: string; amount: string | null; isReturned: boolean };
export type Sent = { id: string; number: number; tracking: string | null; total: string; customer: string; status: string; settledAt: string | null };
export type Verdict = "RIGHT" | "WRONG_AMOUNT" | "RETURNED" | "UNKNOWN" | "TWICE" | "SETTLED";
export type Checked = StatementRow & { verdict: Verdict; order: Sent | null; difference: string };
const columns = { tracking: /^(tracking( number| no)?|parcel|barcode|kodi|kodi i (pakos|postes)|nr (i )?(pakos|postes|gjurmimit)|sendungsnummer|paketnummer|shipment)$/, amount: /^(amount|cod|cod amount|cash|paid|shuma|vlera|cmimi|pagesa|betrag|nachnahme)$/, status: /^(status|state|gjendja|statusi)$/ };
export function readStatement(cells: string[][]): { rows: StatementRow[]; troubles: { row: number; message: string }[] } {
  const head = (cells[0] ?? []).map((text) => plain(text).replace(/[^a-z0-9]+/g, " ").trim()), at = (pattern: RegExp) => head.findIndex((text) => pattern.test(text)), tracking = at(columns.tracking), amount = at(columns.amount), status = at(columns.status), rows: StatementRow[] = [], troubles: { row: number; message: string }[] = [];
  if (tracking < 0 || amount < 0) return { rows, troubles: [{ row: 1, message: "The first row needs a column “Tracking” and a column “Amount”." }] };
  cells.slice(1).forEach((cell, index) => {
    const row = index + 2, code = (cell[tracking] ?? "").trim(), text = (cell[amount] ?? "").trim(); if (cell.every((one) => !one)) return;
    // The last row is often the sum.
    if (!code) { if (index < cells.length - 2) troubles.push({ row, message: "The tracking number is missing." }); return; }
    const isReturned = status >= 0 && /ret|kthy|refus|zuruck|abgelehnt/.test(plain(cell[status] ?? "")), value = text ? readMoney(text) : null;
    if (!value && !isReturned) { troubles.push({ row, message: `“${text}” is not an amount.` }); return; }
    rows.push({ row, tracking: code, amount: value, isReturned });
  });
  return { rows, troubles };
}
/** Compares the list with the parcels that were sent, and finds the money that is missing. */
export function compare(rows: StatementRow[], sent: Sent[]) {
  const orders = new Map(sent.filter((one) => one.tracking).map((one) => [one.tracking!.toUpperCase(), one])), seen = new Set<string>();
  const checked = rows.map((row): Checked => {
    const key = row.tracking.toUpperCase(), order = orders.get(key) ?? null, base = { ...row, order, difference: "0.00" };
    if (!order) return { ...base, verdict: "UNKNOWN" }; if (seen.has(key)) return { ...base, verdict: "TWICE" }; seen.add(key);
    if (order.settledAt) return { ...base, verdict: "SETTLED" }; if (row.isReturned) return { ...base, verdict: "RETURNED" };
    const difference = cents(row.amount!) - cents(order.total); return { ...base, verdict: difference === 0n ? "RIGHT" : "WRONG_AMOUNT", difference: money(difference) };
  });
  const paid = checked.filter(({ verdict }) => verdict === "RIGHT" || verdict === "WRONG_AMOUNT"), total = (list: string[]) => money(list.reduce((all, one) => all + cents(one), 0n));
  return { checked, paid: total(paid.map(({ amount }) => amount!)), expected: total(paid.map(({ order }) => order!.total)), missing: total(paid.map(({ difference }) => (difference.startsWith("-") ? difference.slice(1) : "0.00"))) };
}
