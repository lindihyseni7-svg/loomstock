import { expect, test } from "vitest";
import { piecesOf } from "./job";
import { cells, chooseRoll, inRows, nest, turned, type Layout, type Piece } from "./nest";
import { partsOf, type Pattern } from "./patterns";

/** Draws every part again, in a simple way, and counts the cells that are covered twice or lie beside the fabric. */
function mistakes(pieces: Piece[], { placed, length }: Layout, fabric: number) {
  const seen = new Uint8Array(fabric * length); let wrong = 0;
  for (const { piece, x, y, isTurned } of placed) { const { width, height, grid } = cells(isTurned ? turned(pieces[piece]!.points) : pieces[piece]!.points); for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) if (grid[row * width + column]) { if (x + column >= fabric || y + row >= length || seen[(y + row) * fabric + x + column]) wrong++; else seen[(y + row) * fabric + x + column] = 1; } }
  return wrong;
}
test("parts have the size of the body", () => {
  for (const pattern of ["DRESS", "SHIRT", "BLOUSE", "SKIRT", "TROUSERS", "JACKET", "CUSHION"] as Pattern[]) for (const { points, name } of partsOf(pattern, pattern === "CUSHION" ? "45" : "M")) { expect(Math.min(...points.flat()), `${pattern} ${name}`).toBeGreaterThanOrEqual(-0.01); expect(Math.max(...points.map(([x]) => x))).toBeLessThan(80); }
  const width = (size: string) => Math.max(...partsOf("SHIRT", size)[0]!.points.map(([x]) => x)); expect(width("L") - width("M")).toBeCloseTo(3, 0); expect(2 * width("M")).toBeGreaterThan(94);
});
test("nothing overlaps, everything is there, and it needs less than rows", () => {
  const jobs: [Parameters<typeof piecesOf>[0], number][] = [[[{ name: "Luna", pattern: "DRESS", size: "M", quantity: 3 }, { name: "Luna", pattern: "DRESS", size: "L", quantity: 2 }], 150], [[{ name: "Mira", pattern: "SHIRT", size: "S", quantity: 4 }, { name: "Mira", pattern: "SHIRT", size: "XL", quantity: 2 }], 140], [[{ name: "Teo", pattern: "TROUSERS", size: "40", quantity: 5 }], 150], [[{ name: "Fole", pattern: "CUSHION", size: "45", quantity: 9 }, { name: "Lea", pattern: "SKIRT", size: "M", quantity: 2 }], 145]];
  const saved = jobs.map(([garments, fabric]) => { const pieces = piecesOf(garments), start = performance.now(), layout = nest(pieces, fabric)!, rows = inRows(pieces, fabric); expect(mistakes(pieces, layout, fabric)).toBe(0); expect(new Set(layout.placed.map(({ piece }) => piece)).size).toBe(pieces.length); expect(layout.length).toBeLessThan(rows); return `${pieces.length} parts: ${layout.length} cm instead of ${rows}, ${Math.round(layout.used * 100)}% used, ${Math.round(performance.now() - start)} ms`; });
  process.stderr.write(`${saved.join("\n")}\n`);
});
test("the same job always gives the same layout", () => { const pieces = piecesOf([{ name: "Nora", pattern: "BLOUSE", size: "M", quantity: 3 }]); expect(nest(pieces, 150)).toEqual(nest(pieces, 150)); expect(nest(pieces, 40)).toBeNull(); });
test("takes the roll with the best rest", () => {
  const rolls = [{ id: "long", left: 3000 }, { id: "bad", left: 560 }, { id: "good", left: 505 }, { id: "short", left: 300 }];
  expect(chooseRoll(rolls, 500)!.id).toBe("good"); expect(chooseRoll(rolls, 540)!.id).toBe("long"); expect(chooseRoll(rolls, 540, 10)!.id).toBe("bad"); expect(chooseRoll(rolls, 4000)).toBeNull();
});
