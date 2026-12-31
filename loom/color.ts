import { colors } from "./words";

export type Lab = [light: number, a: number, b: number];
const line = (value: number) => { const part = value / 255; return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4; }, root = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116);
export function labOf(r: number, g: number, b: number): Lab { const [red, green, blue] = [line(r), line(g), line(b)], x = root((0.4124 * red + 0.3576 * green + 0.1805 * blue) / 0.95047), y = root(0.2126 * red + 0.7152 * green + 0.0722 * blue), z = root((0.0193 * red + 0.1192 * green + 0.9505 * blue) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
export const rgbOf = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
const hexOf = (rgb: number[]) => `#${rgb.map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0")).join("")}`;
export const far = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The name that is nearest to a colour, as the eye sees it. Light and shadow in a photo count less than the hue. */
export function nameOf(hex: string) { const lab = labOf(...rgbOf(hex)), value = (one: Lab) => Math.hypot((lab[0] - one[0]) * 0.7, lab[1] - one[1], lab[2] - one[2]); return colors.map((one) => ({ one, far: value(labOf(...rgbOf(one.hex))) })).sort((a, b) => a.far - b.far)[0]!.one; }

export type Found = { hex: string; share: number; id: string };
/** The main colours of a small picture. What lies at the edge is taken for the background and left out. */
export function mainColors(pixels: Uint8ClampedArray, width: number, height: number, count = 3): Found[] {
  const points: { lab: Lab; rgb: number[]; isEdge: boolean }[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const at = (y * width + x) * 4; if (pixels[at + 3]! < 128) continue; const rgb = [pixels[at]!, pixels[at + 1]!, pixels[at + 2]!]; points.push({ lab: labOf(rgb[0]!, rgb[1]!, rgb[2]!), rgb, isEdge: x < 2 || y < 2 || x >= width - 2 || y >= height - 2 }); }
  if (points.length === 0) return [];
  // Groups: begin with points that lie far from each other, then move each centre into the middle of its group.
  const many = count + 3; let centres: Lab[] = [points[Math.floor(points.length / 2)]!.lab];
  while (centres.length < many) { let best = points[0]!, most = -1; for (let index = 0; index < points.length; index += 3) { const near = Math.min(...centres.map((centre) => far(points[index]!.lab, centre))); if (near > most) { most = near; best = points[index]!; } } if (most < 4) break; centres.push(best.lab); }
  let group = new Int8Array(points.length);
  for (let round = 0; round < 12; round++) {
    group = Int8Array.from(points, ({ lab }) => { let best = 0, least = Infinity; centres.forEach((centre, index) => { const value = far(lab, centre); if (value < least) { least = value; best = index; } }); return best; });
    centres = centres.map((centre, index) => { const sum = [0, 0, 0]; let size = 0; points.forEach(({ lab }, at) => { if (group[at] === index) { size++; sum[0]! += lab[0]; sum[1]! += lab[1]; sum[2]! += lab[2]; } }); return size ? [sum[0]! / size, sum[1]! / size, sum[2]! / size] : centre; });
  }
  const edges = points.filter(({ isEdge }) => isEdge).length || 1;
  const groups = centres.map((_, index) => { const rgb = [0, 0, 0]; let size = 0, edge = 0; points.forEach((point, at) => { if (group[at] !== index) return; size++; if (point.isEdge) edge++; point.rgb.forEach((value, part) => { rgb[part]! += value; }); }); return { rgb: rgb.map((value) => value / (size || 1)), size, edge: edge / edges }; }).filter(({ size }) => size > 0);
  const front = groups.filter(({ edge }) => edge < 0.3), chosen = front.length > 0 ? front : groups, named = new Map<string, Found>(), all = chosen.reduce((sum, { size }) => sum + size, 0);
  // The lit and the shaded side of one fabric have the same name and are put together. The larger part gives the value.
  for (const { rgb, size } of chosen.sort((a, b) => b.size - a.size)) { const hex = hexOf(rgb), id = nameOf(hex).id, old = named.get(id); if (old) old.share += size / all; else named.set(id, { hex, id, share: size / all }); }
  return [...named.values()].filter(({ share }) => share > 0.06).sort((a, b) => b.share - a.share).slice(0, count);
}
