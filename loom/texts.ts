import { colorIn } from "./reply";
import type { Language } from "./words";

export const care = { WASH_30: { sq: "Lahet në 30 °C", en: "Wash at 30 °C", de: "Bei 30 °C waschen", short: "30°" }, WASH_40: { sq: "Lahet në 40 °C", en: "Wash at 40 °C", de: "Bei 40 °C waschen", short: "40°" }, HAND: { sq: "Lahet me dorë", en: "Wash by hand", de: "Handwäsche", short: "Hand" }, NO_BLEACH: { sq: "Pa zbardhues", en: "Do not bleach", de: "Nicht bleichen", short: "No bleach" }, NO_DRYER: { sq: "Jo në tharëse", en: "Do not tumble dry", de: "Nicht in den Trockner", short: "No dryer" }, IRON_LOW: { sq: "Hekuroset në temperaturë të ulët", en: "Iron on low heat", de: "Nicht heiß bügeln", short: "Low iron" }, IRON: { sq: "Hekuroset", en: "Iron", de: "Bügeln", short: "Iron" } } as const;
export type Care = keyof typeof care;
export type Texts = { name: string; notes: Record<Language, string>; composition: string; care: Care[]; colors: string[]; sizes: string[]; price: string };
const head = { sq: { fabric: "Materiali", colors: "Ngjyrat", sizes: "Madhësitë", care: "Mirëmbajtja", price: "Çmimi", order: "Për porosi na shkruani modelin, ngjyrën dhe madhësinë." }, en: { fabric: "Fabric", colors: "Colours", sizes: "Sizes", care: "Care", price: "Price", order: "To order, write us the model, the colour and the size." }, de: { fabric: "Material", colors: "Farben", sizes: "Größen", care: "Pflege", price: "Preis", order: "Zum Bestellen schreiben Sie uns Modell, Farbe und Größe." } };
/** The text for a post or a shop, put together from what is known about the product. Nothing is invented. */
export function describe(one: Texts, language: Language) {
  const say = head[language], colors = one.colors.map((id) => colorIn(language, id));
  return [one.name, one.notes[language], [one.composition && `${say.fabric}: ${one.composition}`, `${say.colors}: ${colors.join(", ")}`, `${say.sizes}: ${one.sizes.join(", ")}`, one.care.length > 0 && `${say.care}: ${one.care.map((key) => care[key][language]).join(", ")}`, `${say.price}: ${one.price} €`].filter(Boolean).join("\n"), say.order].filter(Boolean).join("\n\n");
}
const safe = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export type ShopProduct = Texts & { kind: string; vendor: string; variants: { color: string; size: string; sku: string; free: number }[] };
/** The columns that Shopify wants in a product file: one row for each colour and size, and the texts only in the first. */
export function shopifyRows(products: ShopProduct[], language: Language): string[][] {
  const rows = [["Handle", "Title", "Body (HTML)", "Vendor", "Type", "Tags", "Published", "Option1 Name", "Option1 Value", "Option2 Name", "Option2 Value", "Variant SKU", "Variant Inventory Tracker", "Variant Inventory Qty", "Variant Inventory Policy", "Variant Fulfillment Service", "Variant Price", "Variant Requires Shipping", "Variant Taxable", "Status"]], option = { sq: ["Ngjyra", "Madhësia"], en: ["Color", "Size"], de: ["Farbe", "Größe"] }[language];
  for (const one of products) {
    const handle = one.name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), body = describe(one, language).split("\n\n").slice(1, -1).map((part) => `<p>${safe(part).replace(/\n/g, "<br>")}</p>`).join("");
    one.variants.forEach((variant, index) => rows.push([handle, ...(index === 0 ? [one.name, body, one.vendor, one.kind, [one.kind, ...one.colors.map((id) => colorIn(language, id))].join(", "), "false"] : ["", "", "", "", "", ""]), option[0]!, colorIn(language, variant.color), option[1]!, variant.size, variant.sku, "shopify", String(variant.free), "deny", "manual", one.price, "true", "true", index === 0 ? "draft" : ""]));
  }
  return rows;
}
