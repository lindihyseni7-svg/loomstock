import { expect, test } from "vitest";
import { catalogue } from "./catalogue";
import { fresh, known, type Example } from "./messages";
import { alike, distance, read } from "./read";

/** Counts every fact of a message on its own: each item and each part of the address. */
export function score(examples: Example[]) {
  let right = 0, all = 0; const wrong: string[] = [];
  for (const one of examples) {
    const got = read(one.text, catalogue), items = got.items.map((item) => [item.product ?? "-", item.color ?? "-", item.size ?? "-", item.quantity].join(" ")), facts: [string, unknown, unknown][] = [["items", items.join(" | "), one.items.join(" | ")], ...(["name", "phone", "city", "street"] as const).map((key): [string, unknown, unknown] => [key, got[key] ?? undefined, one[key]]), ...(one.language ? [["language", got.language, one.language] as [string, unknown, unknown]] : [])];
    for (const [key, value, wanted] of facts) { if (value === undefined && wanted === undefined) continue; all++; if (value === wanted) right++; else wrong.push(`${key}: ${String(value)} ≠ ${String(wanted)} in “${one.text.slice(0, 60)}”`); }
  }
  return { right, all, wrong };
}
test("words with endings and mistakes", () => {
  expect(distance("fustna", "fustan", 2)).toBe(1); expect(distance("dress", "trousers", 2)).toBe(3);
  for (const word of ["fustanin", "fustani", "fustn", "fustana"]) expect(alike(word, "fustan"), word).toBeGreaterThan(0.7);
  expect(alike("kemishen", "kemishe")).toBeGreaterThan(0.9); expect(alike("fundit", "fustan")).toBe(0);
});
test("reads the messages it was developed with", () => { const { wrong } = score(known); expect(wrong).toEqual([]); });
test("and the ones that came later", () => { const { wrong } = score(fresh); expect(wrong).toEqual([]); });
