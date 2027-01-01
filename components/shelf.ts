import { fitOf } from "@/loom/fit";
import { goods } from "@/loom/goods";
import type { Offered } from "@/loom/match";
import { sizeTable } from "@/loom/patterns";

/** The goods of the made-up shop, for trying things on the start page. The red Luna dress in M is sold out, so the answer has something to say. */
export const shelf: Offered[] = goods.map((one) => ({ id: one.id, name: one.name, price: one.price, measures: sizeTable, fit: one.id === "vera" ? fitOf({ kept: 24, small: 9, large: 0 }) : "TRUE", variants: one.colors.flatMap((color) => one.sizes.map((size) => ({ id: `${one.id}-${color}-${size}`, color, size, free: one.id === "luna" && color === "red" && size === "M" ? 0 : 3 }))) }));
