import type { Point } from "./patterns";

/** Lays parts of clothes onto fabric so that little is left over. The fabric is a grid of centimetres, and a part may be turned by 180° but never by less, because the threads have to run the same way. */
export type Piece = { id: string; /** Equal shapes have the same name, which saves a lot of searching. */ shape: string; label: string; points: Point[]; /** Belongs to this garment. */ garment: number };
export type Placed = { piece: number; x: number; y: number; isTurned: boolean };
export type Layout = { placed: Placed[]; length: number; /** The part of the fabric that becomes clothes, 0 to 1. */ used: number; tries: number };

type Shape = { width: number; height: number; /** For each of the 32 places inside of a word: the rows, `words` numbers each. */ shifts: Uint32Array[]; words: number };
export const areaOf = (points: Point[]) => Math.abs(points.reduce((sum, [x, y], index) => { const [nextX, nextY] = points[(index + 1) % points.length]!; return sum + x * nextY - nextX * y; }, 0)) / 2;
export const sizeOf = (points: Point[]) => ({ width: Math.max(...points.map(([x]) => x)), height: Math.max(...points.map(([, y]) => y)) });
export const turned = (points: Point[]): Point[] => { const { width, height } = sizeOf(points); return points.map(([x, y]) => [width - x, height - y]); };

/** Every cell that the part touches, also with a corner, counts as covered. So nothing can overlap. */
export function cells(points: Point[]) {
  const size = sizeOf(points), width = Math.ceil(size.width - 1e-6), height = Math.ceil(size.height - 1e-6), grid = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const cuts: number[] = []; points.forEach(([ax, ay], index) => { const [bx, by] = points[(index + 1) % points.length]!; if (ay <= y + 0.5 !== by <= y + 0.5) cuts.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax)); });
    cuts.sort((a, b) => a - b); for (let index = 0; index + 1 < cuts.length; index += 2) for (let x = Math.max(0, Math.floor(cuts[index]!)); x < Math.min(width, Math.ceil(cuts[index + 1]!)); x++) grid[y * width + x] = 1;
  }
  points.forEach(([ax, ay], index) => { const [bx, by] = points[(index + 1) % points.length]!, steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 5) || 1; for (let step = 0; step <= steps; step++) { const x = ax + ((bx - ax) * step) / steps, y = ay + ((by - ay) * step) / steps; grid[Math.min(height - 1, Math.floor(y)) * width + Math.min(width - 1, Math.floor(x))] = 1; } });
  return { width, height, grid };
}
function shapeOf(points: Point[]): Shape {
  const { width, height, grid } = cells(points), words = Math.ceil((width + 31) / 32), shifts: Uint32Array[] = [];
  for (let shift = 0; shift < 32; shift++) { const rows = new Uint32Array(words * height); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (grid[y * width + x]) { const at = x + shift; rows[y * words + (at >> 5)]! |= 1 << (at & 31); } shifts.push(rows); }
  return { width, height, shifts, words };
}
function pack(order: number[], pieces: Piece[], shapes: Map<string, [Shape, Shape]>, fabric: number, limit: number): { placed: Placed[]; length: number } | null {
  const across = Math.ceil(fabric / 32) + 1, most = Math.max(limit, 1) + 300, sheet = new Uint32Array(across * most), from = new Map<string, number>(), placed: Placed[] = []; let length = 0;
  for (const index of order) {
    const { shape: name } = pieces[index]!, both = shapes.get(name)!; let best: { x: number; y: number; turn: number } | null = null;
    for (const [turn, shape] of both.entries()) {
      if (turn === 1 && shape === both[0]) continue;
      let stuck = 0;
      // What didn't fit higher up a moment ago doesn't fit there now either.
      search: for (let y = from.get(`${name}${turn}`) ?? 0; !best || y + shape.height < best.y + both[best.turn]!.height; y++) {
        if (y + shape.height > limit) break;
        for (let x = 0; x + shape.width <= fabric; x++) {
          const rows = shape.shifts[x & 31]!, start = x >> 5; let isFree = true;
          // What was in the way one centimetre before is most likely still in the way.
          { const at = (y + stuck) * across + start, own = stuck * shape.words; let isStuck = false; for (let word = 0; word < shape.words; word++) if (sheet[at + word]! & rows[own + word]!) { isStuck = true; break; } if (isStuck) continue; }
          for (let row = shape.height - 1; row >= 0 && isFree; row--) { const at = (y + row) * across + start, own = row * shape.words; for (let word = 0; word < shape.words; word++) if (sheet[at + word]! & rows[own + word]!) { isFree = false; stuck = row; break; } }
          if (isFree) { from.set(`${name}${turn}`, y); best = { x, y, turn }; break search; }
        }
      }
    }
    if (!best) return null;
    const shape = both[best.turn]!, rows = shape.shifts[best.x & 31]!, start = best.x >> 5;
    for (let row = 0; row < shape.height; row++) for (let word = 0; word < shape.words; word++) sheet[(best.y + row) * across + start + word]! |= rows[row * shape.words + word]!;
    placed.push({ piece: index, x: best.x, y: best.y, isTurned: best.turn === 1 }); length = Math.max(length, best.y + shape.height);
  }
  return { placed, length };
}

/** Tries some good orders first and then many small changes of the best one. The same input always gives the same layout. */
export function nest(pieces: Piece[], fabric: number, tries = 60): Layout | null {
  if (pieces.length === 0) return { placed: [], length: 0, used: 0, tries: 0 };
  const shapes = new Map<string, [Shape, Shape]>();
  for (const { shape, points } of pieces) if (!shapes.has(shape)) { const up = shapeOf(points), down = shapeOf(turned(points)); shapes.set(shape, [up, down.shifts[0]!.every((word, index) => word === up.shifts[0]![index]) ? up : down]); }
  const sizes = pieces.map(({ points }) => ({ ...sizeOf(points), area: areaOf(points) }));
  if (sizes.some(({ width }) => Math.ceil(width) > fabric)) return null;
  const all = pieces.map((_, index) => index), by = (value: (index: number) => number) => [...all].sort((a, b) => value(b) - value(a) || a - b);
  const starts = [by((index) => sizes[index]!.area), by((index) => sizes[index]!.height), by((index) => sizes[index]!.height * 1000 + sizes[index]!.width), by((index) => sizes[index]!.width)];
  let best: { placed: Placed[]; length: number } | null = null, order = starts[0]!, limit = sizes.reduce((sum, { height }) => sum + Math.ceil(height), 0), done = 0;
  for (const start of starts) { const result = pack(start, pieces, shapes, fabric, limit); done++; if (result && (!best || result.length < best.length)) { best = result; order = start; limit = result.length; } }
  let seed = 11; const random = (most: number) => { seed = (seed * 1664525 + 1013904223) % 4294967296; return Math.floor((seed / 4294967296) * most); };
  for (; done < tries && pieces.length > 1; done++) {
    const next = [...order]; if (random(2)) { const a = random(next.length), b = random(next.length); [next[a], next[b]] = [next[b]!, next[a]!]; } else { const [one] = next.splice(random(next.length), 1); next.splice(random(next.length + 1), 0, one!); }
    const result = pack(next, pieces, shapes, fabric, best!.length); if (result) { order = next; if (result.length < best!.length) best = result; }
  }
  const area = sizes.reduce((sum, one) => sum + one.area, 0);
  return { ...best!, used: area / (fabric * best!.length), tries: done };
}
/** For comparison: garment after garment, each part in its own box beside the one before. */
export function inRows(pieces: Piece[], fabric: number) {
  let y = 0, x = 0, row = 0;
  for (const { points } of pieces) { const { width, height } = sizeOf(points); if (x + Math.ceil(width) > fabric) { y += row; x = 0; row = 0; } x += Math.ceil(width); row = Math.max(row, Math.ceil(height)); }
  return y + row;
}

export type Roll = { id: string; left: number };
/** The roll that leaves the shortest rest, but a rest should be long enough to be useful, or almost nothing. */
export function chooseRoll<R extends Roll>(rolls: R[], length: number, useful = 100): R | null {
  const cost = ({ left }: R) => { const rest = left - length; return rest <= 15 ? rest : rest < useful ? 10_000 + rest : 100 + rest; };
  return rolls.filter(({ left }) => left >= length).sort((a, b) => cost(a) - cost(b))[0] ?? null;
}
