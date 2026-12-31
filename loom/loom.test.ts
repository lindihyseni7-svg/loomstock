import { expect, test } from "vitest";
import { catalogue } from "./catalogue";
import { labOf, mainColors, nameOf, rgbOf } from "./color";
import { advise, fitOf } from "./fit";
import { canGo } from "./flow";
import { match, type Offered } from "./match";
import { sizeTable } from "./patterns";
import { read } from "./read";
import { reply } from "./reply";
import { compare, readStatement, type Sent } from "./statement";
import { describe, shopifyRows } from "./texts";
import { colors } from "./words";

const goods: Offered[] = catalogue.map((one) => ({ id: one.id, name: one.name, price: "49.00", measures: sizeTable, fit: one.id === "vera" ? "SMALL" : "TRUE", variants: one.colors.flatMap((color) => one.sizes.map((size) => ({ id: `${one.id}-${color}-${size}`, color, size, free: color === "red" && size === "M" ? 0 : 3 }))) }));
const draft = (text: string) => { const reading = read(text, catalogue), result = match(reading, goods, "2.50"); return { reading, ...result, answer: reply(result, reading.language, { name: reading.name, shipping: "2.50", signature: "Test", nameOf: (id) => goods.find((one) => one.id === id)!.name }) }; };

test("a complete message becomes a complete order", () => {
  const { lines, isReady, total, answer } = draft("2 fustana luna te zinj M\nArta Shembull, rruga Shembull 3, Prizren, 044 123 456");
  expect(lines).toMatchObject([{ variantId: "luna-black-M", quantity: 2, problem: null }]); expect(isReady).toBe(true); expect(total).toBe("100.50"); expect(answer).toContain("Gjithsej: 100.50 €"); expect(answer).toContain("Përshëndetje Arta");
});
test("what is missing or sold out is asked in the language of the customer", () => {
  expect(draft("fustani luna i kuq M").lines[0]).toMatchObject({ problem: "SHORT", instead: ["black", "olive"] });
  expect(draft("Haben Sie das Luna Kleid in rot M?").answer).toContain("ausverkauft, aber wir haben schwarz oder oliv");
  expect(draft("do you have the mira shirt in olive?").lines[0]).toMatchObject({ problem: "NO_COLOR" });
  expect(draft("bluza nora roze").answer).toContain("Cila madhësi për Nora blouse?");
  expect(draft("dua nje fustan te kuq M").lines[0]).toMatchObject({ productId: "luna" });
  expect(draft("dua nje fustan M").answer).toContain("Luna dress ose Vera wrap dress");
  expect(draft("I want the blue shirt M").lines[0]).toMatchObject({ color: "sky", variantId: "mira-sky-M" });
  // Three are there. Two people who want two of them can't both be told yes in one message.
  expect(draft("2 fustana luna te zinj L dhe 2 fustana luna te zinj L").lines.map(({ problem }) => problem)).toEqual([null, "SHORT"]);
});
test("measures become a size, with the experience of other customers", () => {
  expect(advise({ chest: 93, waist: 74 }, sizeTable, ["S", "M", "L"])).toMatchObject({ size: "M", decidedBy: "chest", second: null }); expect(advise({ chest: 93 }, sizeTable, ["S", "M", "L"], "SMALL")).toMatchObject({ size: "M", second: "L" }); expect(advise({ chest: 94, waist: 74 }, sizeTable, ["S", "M", "L"], "SMALL")!.size).toBe("L"); expect(advise({ chest: 140 }, sizeTable, ["S", "M"])).toBeNull(); expect(advise({ height: 170 }, sizeTable, ["S"])).toBeNull();
  expect(draft("vera wrap dress navy, chest 94 cm").lines[0]).toMatchObject({ size: "L", variantId: "vera-navy-L" });
  expect(fitOf({ kept: 40, small: 9, large: 1 })).toBe("SMALL"); expect(fitOf({ kept: 40, small: 2, large: 1 })).toBe("TRUE"); expect(fitOf({ kept: 3, small: 3, large: 0 })).toBe("UNKNOWN");
});
test("colours are named as the eye sees them", () => {
  for (const { id, hex } of colors) expect(nameOf(hex).id).toBe(id); expect(labOf(255, 255, 255)[0]).toBeCloseTo(100, 0); expect(nameOf("#a51c2b").id).toBe("red"); expect(nameOf("#22315a").id).toBe("navy");
  // A red dress with a shadow and a dark belt in front of a gray wall.
  const width = 48, height = 64, pixels = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const isDress = x > 12 && x < 36 && y > 6, [r, g, b] = isDress ? (y > 28 && y < 34 ? rgbOf("#1c2a4a") : x > 28 ? rgbOf("#8f1824") : rgbOf("#c0202f")) : rgbOf("#c9c8c4"); pixels.set([r + (x % 3), g + (y % 3), b, 255], (y * width + x) * 4); }
  const found = mainColors(pixels, width, height); expect(found.map(({ id }) => id)).toEqual(["red", "navy"]); expect(found[0]!.hex).toBe(found[0]!.hex.toLowerCase()); expect(found[0]!.share).toBeGreaterThan(0.8);
});
test("texts say only what is known", () => {
  const one = { name: "Luna dress", notes: { sq: "Fustan me mëngë të shkurta.", en: "", de: "" }, composition: "100% cotton", care: ["WASH_30" as const], colors: ["red"], sizes: ["M"], price: "49.00" };
  expect(describe(one, "sq")).toBe("Luna dress\n\nFustan me mëngë të shkurta.\n\nMateriali: 100% cotton\nNgjyrat: e kuqe\nMadhësitë: M\nMirëmbajtja: Lahet në 30 °C\nÇmimi: 49.00 €\n\nPër porosi na shkruani modelin, ngjyrën dhe madhësinë."); expect(describe(one, "de")).not.toContain("undefined");
  const rows = shopifyRows([{ ...one, kind: "Dress", vendor: "A & B", variants: [{ color: "red", size: "M", sku: "L-R-M", free: 3 }, { color: "red", size: "L", sku: "L-R-L", free: 0 }] }], "en"); expect(rows).toHaveLength(3); expect(rows.every((row) => row.length === rows[0]!.length)).toBe(true); expect(rows[2]!.slice(0, 2)).toEqual(["luna-dress", ""]);
});
test("the list of the courier is compared with the parcels", () => {
  const sent: Sent[] = [["A1", "51.50"], ["A2", "80.00"], ["A3", "20.00"], ["A4", "30.00"]].map(([tracking, total], index) => ({ id: String(index), number: index, tracking: tracking!, total: total!, customer: "", status: "SENT", settledAt: tracking === "A4" ? "2026-01-01" : null }));
  const { rows, troubles } = readStatement([["Kodi i pakos", "Shuma", "Statusi"], ["a1", "51,50", "dorëzuar"], ["A2", "70.00", ""], ["A3", "", "Kthyer"], ["A9", "10", ""], ["A1", "51.50", ""], ["A4", "30", ""], ["A5", "many", ""], ["", "181.50", ""]]);
  expect(troubles).toEqual([{ row: 8, message: "“many” is not an amount." }]); const result = compare(rows, sent); expect(result.checked.map(({ verdict }) => verdict)).toEqual(["RIGHT", "WRONG_AMOUNT", "RETURNED", "UNKNOWN", "TWICE", "SETTLED"]); expect(result).toMatchObject({ paid: "121.50", expected: "131.50", missing: "10.00" });
});
test("orders only go ways that exist", () => { expect(canGo("DRAFT", "SENT")).toBe(false); expect(canGo("SENT", "RETURNED")).toBe(true); expect(canGo("PACKED", "CONFIRMED")).toBe(true); expect(canGo("RETURNED", "CONFIRMED")).toBe(false); });
