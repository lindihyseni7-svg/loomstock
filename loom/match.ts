import { advise, type Advice, type Fit } from "./fit";
import type { Measures } from "./patterns";
import type { Reading } from "./read";
import { sum } from "./money";

export type Variant = { id: string; color: string; size: string; free: number };
export type Offered = { id: string; name: string; price: string; variants: Variant[]; measures: Record<string, Measures>; fit: Fit };
export type Problem = "PRODUCT" | "COLOR" | "SIZE" | "NO_COLOR" | "NO_SIZE" | "SHORT";
export type Line = { productId: string | null; variantId: string | null; name: string | null; color: string | null; size: string | null; quantity: number; price: string; free: number; problem: Problem | null; /** Product ids, colours or sizes that would work instead. */ instead: string[]; advice: Advice | null };
export type Draft = { lines: Line[]; missing: ("NAME" | "PHONE" | "CITY" | "STREET")[]; total: string; isReady: boolean };

/** People say "blue" for navy and "red" for burgundy. When the shop has only one of them, that is the one. */
const families = [["blue", "navy", "sky"], ["red", "burgundy", "rust"], ["beige", "cream", "brown"], ["green", "olive"], ["pink", "lilac"], ["white", "cream"]];
const nearColor = (wanted: string, has: string[]) => { if (has.includes(wanted)) return wanted; const near = has.filter((one) => families.some((family) => family.includes(wanted) && family.includes(one))); return near.length === 1 ? near[0]! : null; };

/** Compares what was understood with what is on the shelf right now. */
export function match(reading: Pick<Reading, "items" | "body" | "name" | "phone" | "city" | "street">, products: Offered[], shipping: string): Draft {
  const taken = new Map<string, number>();
  const lines = reading.items.map((item): Line => {
    const product = products.find(({ id }) => id === item.product), base = { productId: product?.id ?? null, variantId: null, name: product?.name ?? null, color: item.color, size: item.size, quantity: item.quantity, price: product?.price ?? "0.00", free: 0, advice: null, instead: [] as string[] };
    if (!product) return { ...base, problem: "PRODUCT", instead: item.others ?? products.filter(({ variants }) => variants.some((one) => (!item.color || one.color === item.color) && (!item.size || one.size === item.size) && one.free > 0)).slice(0, 4).map(({ id }) => id) };
    const colors = [...new Set(product.variants.map(({ color }) => color))], sizes = [...new Set(product.variants.map(({ size }) => size))], color = item.color ? nearColor(item.color, colors) : colors.length === 1 ? colors[0]! : null, advice = item.size ? null : advise(reading.body, product.measures, sizes, product.fit), size = item.size ?? advice?.size ?? (sizes.length === 1 ? sizes[0]! : null), line = { ...base, color: color ?? item.color, size, advice };
    const free = (fits: (one: Variant) => boolean) => product.variants.filter((one) => one.free - (taken.get(one.id) ?? 0) >= item.quantity && fits(one));
    if (!color) return { ...line, problem: item.color ? "NO_COLOR" : "COLOR", instead: [...new Set(free((one) => !size || one.size === size).map((one) => one.color))] };
    if (!size) return { ...line, problem: "SIZE", instead: [...new Set(free((one) => one.color === color).map((one) => one.size))] };
    const variant = product.variants.find((one) => one.color === color && one.size === size);
    if (!variant) return { ...line, problem: "NO_SIZE", instead: [...new Set(free((one) => one.color === color).map((one) => one.size))] };
    const left = variant.free - (taken.get(variant.id) ?? 0); taken.set(variant.id, (taken.get(variant.id) ?? 0) + item.quantity);
    return { ...line, variantId: variant.id, free: Math.max(0, left), problem: left < item.quantity ? "SHORT" : null, instead: left < item.quantity ? [...new Set(free((one) => one.size === size && one.color !== color).map((one) => one.color))] : [] };
  });
  const missing = ([["NAME", reading.name], ["PHONE", reading.phone], ["CITY", reading.city], ["STREET", reading.street]] as const).flatMap(([key, value]) => (value ? [] : [key])), good = lines.filter(({ variantId }) => variantId);
  return { lines, missing, total: sum([...good, ...(good.length > 0 ? [{ quantity: 1, price: shipping }] : [])]), isReady: lines.length > 0 && lines.every(({ problem }) => !problem) && missing.length === 0 };
}
