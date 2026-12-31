import type { Care } from "../loom/texts";
import type { Measures, Pattern } from "../loom/patterns";
import type { Language } from "../loom/words";
import type { Me } from "./auth";
import { json, sql, type Tx } from "./db";
import { notFound, Problem } from "./errors";
import { actorOf, note } from "./log";
import { fillDrafts } from "./orders";
import { hold, move } from "./stock";

export type ProductInput = { name: string; pattern: Pattern; price: string; sizes: string[]; colors: { color: string; fabricId: string | null }[]; words: string[]; notes: Partial<Record<Language, string>>; care: Care[]; measures: Record<string, Partial<Measures>>; photoId: string | null; minimum: number };
const codeOf = (name: string, color: string, size: string) => [name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9]/g, "").slice(0, 6) || "X", color.slice(0, 4), size].join("-").toUpperCase();
async function putVariants(tx: Tx, me: Me, id: string, input: ProductInput) {
  // Colours and sizes that are gone stay in the database, because old orders point to them.
  await tx`update variants set is_active = false where product_id = ${id}`;
  for (const { color, fabricId } of input.colors) for (const size of input.sizes) {
    const [old] = await tx`update variants set is_active = true, fabric_id = ${fabricId}, minimum = ${input.minimum} where product_id = ${id} and color = ${color} and size = ${size} returning id`; if (old) continue;
    for (let count = 0; ; count++) { const sku = `${codeOf(input.name, color, size)}${count ? `-${count + 1}` : ""}`, [made] = await tx`insert into variants (workspace_id, product_id, fabric_id, color, size, sku, minimum) values (${me.workspaceId}, ${id}, ${fabricId}, ${color}, ${size}, ${sku}, ${input.minimum}) on conflict (workspace_id, sku) do nothing returning id`; if (made) break; if (count > 50) throw new Problem(422, "Please choose another name."); }
  }
  const [stuck] = await tx<{ color: string; size: string }[]>`select color, size from variants where product_id = ${id} and not is_active and on_hand > 0 limit 1`;
  if (stuck) throw new Problem(422, `There are still pieces in ${stuck.color}, ${stuck.size}. Count them to 0 before you take it away.`);
}
export const saveProduct = (me: Me, input: ProductInput, id?: string) => sql.begin(async (tx) => {
  const fabrics = [...new Set(input.colors.flatMap(({ fabricId }) => (fabricId ? [fabricId] : [])))];
  if ((await tx`select 1 from fabrics where workspace_id = ${me.workspaceId} and id = any(${fabrics})`).length !== fabrics.length || (input.photoId && (await tx`select 1 from photos where id = ${input.photoId} and workspace_id = ${me.workspaceId}`).length === 0)) throw notFound();
  const row = { name: input.name, pattern: input.pattern, price: input.price, sizes: input.sizes, words: input.words, notes: json(input.notes), care: input.care, measures: json(input.measures), photo_id: input.photoId };
  const [saved] = id ? await tx<{ id: string }[]>`update products set ${tx(row)} where id = ${id} and workspace_id = ${me.workspaceId} returning id` : await tx<{ id: string }[]>`insert into products ${tx({ ...row, workspace_id: me.workspaceId })} returning id`;
  if (!saved) throw notFound(); await putVariants(tx, me, saved.id, input); await tx`delete from photos p where p.workspace_id = ${me.workspaceId} and p.created_at < now() - interval '1 day' and not exists (select 1 from products where photo_id = p.id)`;
  await note(tx, actorOf(me), "PRODUCT", `${id ? "changed" : "added"} ${input.name}`, { productId: saved.id }); return saved;
});
export const archive = (me: Me, id: string, isGone: boolean) => sql.begin(async (tx) => {
  if (isGone && (await tx`select 1 from variants v where v.product_id = ${id} and v.workspace_id = ${me.workspaceId} and v.reserved > 0`).length > 0) throw new Problem(409, "Some pieces are promised to orders. Send these first.");
  const [product] = await tx<{ name: string }[]>`update products set archived_at = ${isGone ? tx`now()` : null} where id = ${id} and workspace_id = ${me.workspaceId} returning name`; if (!product) throw notFound();
  await note(tx, actorOf(me), "PRODUCT", isGone ? `doesn’t sell ${product.name} any more` : `sells ${product.name} again`, { productId: id });
});
/** What was counted becomes the stock, and the difference becomes a line in the history. */
export async function count(me: Me, id: string, items: { variantId: string; counted: number }[], reason: string | null) {
  const changed = await sql.begin(async (tx) => {
    if ((await tx`select 1 from products where id = ${id} and workspace_id = ${me.workspaceId}`).length === 0) throw notFound();
    const stock = await hold(tx, me.workspaceId, items.map((one) => one.variantId)), other = items.filter((one) => stock.get(one.variantId)!.onHand !== one.counted);
    for (const one of other) { const has = stock.get(one.variantId)!; if (one.counted < has.reserved) throw new Problem(409, `${has.name}: ${has.reserved} are promised to orders, so it can’t be less.`); }
    await move(tx, actorOf(me), other.map((one) => ({ variantId: one.variantId, kind: "COUNTED" as const, onHand: one.counted - stock.get(one.variantId)!.onHand, reserved: 0, reason })));
    if (other.length > 0) await note(tx, actorOf(me), "STOCK", `counted: ${other.map((one) => `${stock.get(one.variantId)!.name} is ${one.counted}, not ${stock.get(one.variantId)!.onHand}`).join("; ").slice(0, 400)}${reason ? ` (${reason})` : ""}`, { productId: id });
    return other.length;
  });
  return { changed, filled: changed ? await fillDrafts(me.workspaceId) : 0 };
}
/** The first bytes of a file say what it is; its name could say anything. */
export async function savePhoto(me: Me, file: File) {
  if (file.size > 3_000_000) throw new Problem(413, "This picture is larger than 3 MB.");
  const bytes = Buffer.from(await file.arrayBuffer()), type = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "image/jpeg" : bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png" : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;
  if (!type) throw new Problem(415, "Only JPG, PNG and WebP pictures.");
  const [row] = await sql<{ id: string }[]>`insert into photos (workspace_id, type, bytes) values (${me.workspaceId}, ${type}, ${bytes}) returning id`; return row!;
}
