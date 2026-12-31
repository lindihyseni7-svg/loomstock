import type { Piece } from "./nest";
import { partsOf, type Measures, type Pattern } from "./patterns";

export type Garment = { name: string; pattern: Pattern; size: string; measures?: Partial<Measures>; quantity: number };
/** All parts of all garments, one by one. */
export function piecesOf(garments: Garment[]): Piece[] {
  let garment = 0; const pieces: Piece[] = [];
  for (const one of garments) { const parts = partsOf(one.pattern, one.size, one.measures), key = `${one.pattern}-${one.size}-${JSON.stringify(one.measures ?? {})}`; for (let count = 0; count < one.quantity; count++, garment++) for (const part of parts) for (let index = 0; index < part.count; index++) pieces.push({ id: `${garment}-${part.name}-${index}`, shape: `${key}-${part.name}`, label: `${one.name} ${one.size}`, points: part.points, garment }); }
  return pieces;
}
