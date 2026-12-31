import type { Status } from "../loom/flow";
import { cents, money } from "../loom/money";
import { shopifyRows, type Care } from "../loom/texts";
import { patternNames, type Pattern } from "../loom/patterns";
import type { Language } from "../loom/words";
import { colorIn } from "../loom/reply";
import type { Me } from "./auth";
import { sql } from "./db";
import { orderFilter } from "./lists";
import { writeSheet, type Cell } from "./sheet";

/** A cell that begins like a formula gets a sign in front, so a spreadsheet shows it as text and doesn't run it. Numbers and phone numbers stay as they are. */
const cell = (value: Cell) => { const text = String(value ?? ""), safe = /^[=@\t]/.test(text) || (/^[+-]/.test(text) && !/^[+-][\d.]+$/.test(text)) ? `'${text}` : text; return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export const writeCsv = (rows: Cell[][]) => `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
export type What = "orders" | "parcels" | "stock" | "shopify";
async function rowsOf(me: Me, what: What, language: Language, query: URLSearchParams): Promise<Cell[][]> {
  if (what === "shopify") {
    const products = await sql<{ name: string; pattern: Pattern; price: string; sizes: string[]; notes: Partial<Record<Language, string>>; care: Care[]; composition: string | null; variants: { color: string; size: string; sku: string; free: number }[] }[]>`select p.name, p.pattern, p.price, p.sizes, p.notes, p.care, (select f.composition from variants v join fabrics f on f.id = v.fabric_id where v.product_id = p.id and v.is_active limit 1) as composition, (select jsonb_agg(jsonb_build_object('color', v.color, 'size', v.size, 'sku', v.sku, 'free', v.on_hand - v.reserved) order by v.created_at, v.color, array_position(p.sizes, v.size)) from variants v where v.product_id = p.id and v.is_active) as variants from products p where p.workspace_id = ${me.workspaceId} and p.archived_at is null order by p.name`;
    return shopifyRows(products.map((one) => ({ ...one, notes: { sq: one.notes.sq ?? "", en: one.notes.en ?? "", de: one.notes.de ?? "" }, composition: one.composition ?? "", kind: patternNames[one.pattern], vendor: me.workspace, colors: [...new Set(one.variants.map(({ color }) => color))] })), language);
  }
  if (what === "stock") { const rows = await sql<{ name: string; color: string; size: string; sku: string; on_hand: number; reserved: number; minimum: number; price: string }[]>`select p.name, v.color, v.size, v.sku, v.on_hand, v.reserved, v.minimum, p.price from variants v join products p on p.id = v.product_id where v.workspace_id = ${me.workspaceId} and v.is_active and p.archived_at is null order by p.name, v.color, array_position(p.sizes, v.size)`; return [["Product", "Colour", "Size", "SKU", "On the shelf", "Promised", "Free", "Minimum", "Price"], ...rows.map((one) => [one.name, colorIn("en", one.color), one.size, one.sku, one.on_hand, one.reserved, one.on_hand - one.reserved, one.minimum, one.price])]; }
  const isParcels = what === "parcels", rows = await sql<{ number: number; status: Status; created_at: Date; channel: string; name: string; phone: string; street: string; city: string; items: string; total: string; payment: string; tracking: string | null; note: string | null }[]>`select o.number, o.status, o.created_at, o.channel, c.name, c.phone, c.street, c.city, (select string_agg(i.quantity || ' x ' || i.name || ', ' || i.color || ', ' || i.size, '; ' order by i.position) from order_items i where i.order_id = o.id) as items, o.total, o.payment, o.tracking, o.note from orders o join customers c on c.id = o.customer_id where ${isParcels ? sql`o.workspace_id = ${me.workspaceId} and o.status = 'PACKED'` : orderFilter(me, query)} order by o.number desc limit 10000`;
  if (isParcels) return [["Reference", "Name", "Phone", "Street", "City", "Cash on delivery", "Contents", "Tracking"], ...rows.map((one) => [String(one.number), one.name, one.phone, one.street, one.city, one.payment === "COD" ? one.total : "0.00", one.items, one.tracking])];
  return [["Order", "Date", "Status", "Channel", "Customer", "Phone", "Street", "City", "Things", "Total", "Payment", "Tracking", "Note"], ...rows.map((one) => [String(one.number), one.created_at.toISOString().slice(0, 10), one.status, one.channel, one.name, one.phone, one.street, one.city, one.items, one.total, one.payment, one.tracking, one.note])];
}
export async function takeOut(me: Me, what: What, format: "csv" | "xlsx", language: Language, query: URLSearchParams) {
  const rows = await rowsOf(me, what, language, query), name = `loomstock-${what}-${new Date().toISOString().slice(0, 10)}`;
  // Shopify reads CSV, so there is nothing else to choose.
  return format === "xlsx" && what !== "shopify" ? { body: writeSheet([{ name: what, rows }]), type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: `${name}.xlsx` } : { body: writeCsv(rows), type: "text/csv; charset=utf-8", name: `${name}.csv` };
}
/** A courier list for trying out, made from the parcels that are open right now. It has the mistakes that real lists have. */
export async function exampleList(me: Me) {
  const open = await sql<{ tracking: string; total: string }[]>`select tracking, total from orders where workspace_id = ${me.workspaceId} and payment = 'COD' and settled_at is null and tracking is not null and status in ('SENT', 'DELIVERED') order by sent_at limit 12`;
  const rows = open.map(({ tracking, total }, index) => [tracking, index === 2 ? money(cents(total) - 500n) : index === 5 ? "" : total, index === 5 ? "Returned" : "Delivered"]);
  return writeCsv([["Tracking", "Amount", "Status"], ...rows, ["EX99999", "31.50", "Delivered"], ...(rows[0] ? [rows[0]] : [])]);
}
