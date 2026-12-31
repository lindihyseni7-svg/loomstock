import type { Measures } from "./patterns";
import type { Body } from "./read";

/** Why clothes came back. */
export const reasons = { SMALL: "Too small", LARGE: "Too large", COLOR: "The colour looked different", QUALITY: "Damaged or badly sewn", CHANGED: "Changed their mind", REFUSED: "Didn’t take the parcel" } as const;
export type Reason = keyof typeof reasons;
/** Experience with one product: how often it was kept, and how often it was too small or too large. */
export type Experience = { kept: number; small: number; large: number };
export type Fit = "SMALL" | "LARGE" | "TRUE" | "UNKNOWN";
/** A few returns say nothing. It needs three of the same kind, and they have to be a tenth of everything that was sent. */
export function fitOf({ kept, small, large }: Experience): Fit {
  const all = kept + small + large;
  if (all < 8) return "UNKNOWN";
  if (small >= 3 && small / all >= 0.1 && small >= large * 2) return "SMALL";
  if (large >= 3 && large / all >= 0.1 && large >= small * 2) return "LARGE";
  return "TRUE";
}
export type Advice = { size: string; second: string | null; /** Centimetres that are left at the tightest place. Negative is too tight. */ room: number; decidedBy: keyof Measures; fit: Fit };
/** The smallest size that isn't too tight anywhere. The table of the product says for which body each size was made. */
export function advise(body: Body, table: Record<string, Measures>, sizes: string[], fit: Fit = "UNKNOWN"): Advice | null {
  const keys = (["chest", "waist", "hip"] as const).filter((key) => body[key]); if (keys.length === 0) return null;
  // Something that often was too small is treated as if the person were two centimetres larger.
  const more = fit === "SMALL" ? 2 : fit === "LARGE" ? -2 : 0;
  const rooms = sizes.filter((size) => table[size]).map((size) => { const each = keys.map((key) => ({ key, room: table[size]![key] - body[key]! - more })).sort((a, b) => a.room - b.room); return { size, room: each[0]!.room, decidedBy: each[0]!.key }; }).sort((a, b) => a.room - b.room);
  const at = rooms.findIndex(({ room }) => room >= -1); if (at < 0) return null;
  const best = rooms[at]!, second = best.room > 3 ? null : best.room < 1 ? (rooms[at + 1]?.size ?? null) : null;
  return { ...best, second, fit };
}
