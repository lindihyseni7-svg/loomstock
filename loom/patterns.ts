/** Simple sewing patterns in centimetres, one centimetre of seam included. Every part is symmetric and lies along the grain of the fabric. */
export type Point = [x: number, y: number];
export type Part = { name: string; points: Point[]; count: number };
export type Pattern = "DRESS" | "SHIRT" | "BLOUSE" | "SKIRT" | "TROUSERS" | "JACKET" | "CUSHION";
export type Measures = { chest: number; waist: number; hip: number };
export const patternNames: Record<Pattern, string> = { DRESS: "Dress", SHIRT: "Shirt", BLOUSE: "Blouse", SKIRT: "Skirt", TROUSERS: "Trousers", JACKET: "Jacket", CUSHION: "Cushion cover" };
/** Body measures of the sizes. Shops can change them for each product. */
export const sizeTable: Record<string, Measures> = {
  XS: { chest: 82, waist: 64, hip: 90 }, S: { chest: 88, waist: 70, hip: 96 }, M: { chest: 94, waist: 76, hip: 102 }, L: { chest: 100, waist: 82, hip: 108 }, XL: { chest: 108, waist: 90, hip: 116 }, XXL: { chest: 116, waist: 98, hip: 124 },
  "34": { chest: 80, waist: 62, hip: 88 }, "36": { chest: 84, waist: 66, hip: 92 }, "38": { chest: 88, waist: 70, hip: 96 }, "40": { chest: 92, waist: 74, hip: 100 }, "42": { chest: 96, waist: 78, hip: 104 }, "44": { chest: 100, waist: 82, hip: 108 }, "46": { chest: 106, waist: 88, hip: 114 },
};
const curve = (from: Point, over: Point, to: Point): Point[] => [0.2, 0.4, 0.6, 0.8, 1].map((t) => [(1 - t) ** 2 * from[0] + 2 * t * (1 - t) * over[0] + t * t * to[0], (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * over[1] + t * t * to[1]]);
/** Draws the right half and mirrors it. The first point lies in the middle, the last one too. */
const mirror = (half: Point[], middle: number): Point[] => { const points: Point[] = [...half.map(([x, y]): Point => [middle + x, y]), ...half.slice().reverse().filter(([x]) => x > 0.01).map(([x, y]): Point => [middle - x, y])]; const least = Math.min(...points.map(([x]) => x)); return points.map(([x, y]) => [Math.round((x - least) * 100) / 100, Math.round(y * 100) / 100]); };

function body(chest: number, length: number, neck: number, hem: number): Point[] {
  const half = chest / 4 + 1, shoulder = half * 0.8, armhole = chest / 4 - 1;
  const at: Point = [shoulder, 4], under: Point = [half, armhole];
  return mirror([[0, neck], ...curve([0, neck], [7.5, neck], [8, 0]), at, ...curve(at, [shoulder - 2, armhole - 1], under), [hem / 2 + 1, length], [0, length]], hem / 2 + 1);
}
const sleeve = (chest: number, length: number): Point[] => { const half = chest * 0.18 + 2; return mirror([[0, 0], ...curve([0, 0], [half * 0.55, 0], [half * 0.7, 7]), ...curve([half * 0.7, 7], [half * 0.8, 12], [half, 13]), [half * 0.72, length], [0, length]], half); };
const box = (width: number, height: number): Point[] => [[0, 0], [width, 0], [width, height], [0, height]];

export function partsOf(pattern: Pattern, size: string, own?: Partial<Measures>): Part[] {
  if (pattern === "CUSHION") { const side = Math.min(120, Math.max(20, Number(size) || 45)); return [{ name: "Front", points: box(side + 2, side + 2), count: 1 }, { name: "Back", points: box(side + 2, Math.round(side * 0.62)), count: 2 }]; }
  const { chest, waist, hip } = { ...(sizeTable[size] ?? sizeTable.M!), ...own };
  if (pattern === "SKIRT") return [{ name: "Panel", points: mirror([[0, 1], ...curve([0, 1], [waist / 4, 1], [waist / 4 + 1.5, 0]), [hip / 4 + 7, 66], ...curve([hip / 4 + 7, 66], [hip / 8, 68], [0, 68])], hip / 4 + 7), count: 2 }, { name: "Waistband", points: box(8, waist + 5), count: 1 }];
  if (pattern === "TROUSERS") return [{ name: "Leg, front", points: leg(waist, hip, 104, 0), count: 2 }, { name: "Leg, back", points: leg(waist, hip, 104, 4), count: 2 }, { name: "Waistband", points: box(8, waist + 5), count: 1 }];
  if (pattern === "DRESS") return [{ name: "Front", points: body(chest + 8, 104, 9, hip / 2 + 14), count: 1 }, { name: "Back", points: body(chest + 8, 104, 3, hip / 2 + 14), count: 1 }, { name: "Sleeve", points: sleeve(chest, 34), count: 2 }];
  if (pattern === "BLOUSE") return [{ name: "Front", points: body(chest + 10, 62, 10, chest / 2 + 7), count: 1 }, { name: "Back", points: body(chest + 10, 62, 3, chest / 2 + 7), count: 1 }, { name: "Sleeve", points: sleeve(chest, 42), count: 2 }];
  const isJacket = pattern === "JACKET", ease = isJacket ? 18 : 14;
  return [{ name: "Back", points: body(chest + ease, isJacket ? 70 : 76, 3, chest / 2 + ease / 2 + 2), count: 1 }, { name: "Front", points: front(chest + ease, isJacket ? 70 : 76), count: 2 }, { name: "Sleeve", points: sleeve(chest + 6, 60), count: 2 }, { name: "Collar", points: box(9, 44), count: 2 }];
}
/** Half of a front that opens in the middle. */
function front(chest: number, length: number): Point[] { const half = chest / 4 + 1, armhole = chest / 4 - 1, shoulder = half * 0.8; return [[0, 9], ...curve([0, 9], [8, 9], [9.5, 0]), [shoulder + 2, 4], ...curve([shoulder + 2, 4], [shoulder, armhole - 1], [half + 2, armhole]), [half + 2, length], [0, length]]; }
function leg(waist: number, hip: number, length: number, more: number): Point[] { const top = waist / 4 + 4 + more / 2, wide = hip / 4 + 7 + more; return [[3, 0], [3 + top, 0], [wide - 3, 18], ...curve([wide - 3, 18], [wide - 2, 24], [wide + 2, 26]), [wide - 5, length], [5, length], [0, 26]]; }
