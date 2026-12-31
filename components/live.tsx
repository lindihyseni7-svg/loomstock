"use client";

import { Loader2, Minus, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { fitOf } from "@/loom/fit";
import { goods } from "@/loom/goods";
import { piecesOf } from "@/loom/job";
import { match, type Offered } from "@/loom/match";
import { known } from "@/loom/messages";
import { sizeTable } from "@/loom/patterns";
import { read } from "@/loom/read";
import { reply } from "@/loom/reply";
import { colorOf } from "@/loom/words";
import { amount, colorName, meters } from "./format";
import { Garment } from "./garment";
import { Marker, shades } from "./marker";
import { cx } from "./ui";
import { Understood } from "./understood";
import { useNest } from "./use-nest";

/** The same reader as in the app, with the goods of the made-up shop. The red Luna dress in M is sold out, so the answer has something to say. */
const shelf: Offered[] = goods.map((one) => ({ id: one.id, name: one.name, price: one.price, measures: sizeTable, fit: one.id === "vera" ? fitOf({ kept: 24, small: 9, large: 0 }) : "TRUE", variants: one.colors.flatMap((color) => one.sizes.map((size) => ({ id: `${one.id}-${color}-${size}`, color, size, free: one.id === "luna" && color === "red" && size === "M" ? 0 : 3 }))) }));
const samples: [string, string][] = [["Sold out", known[0]!.text], ["Which size?", "Hej, e dua fustanin vera teget. Gjoksin e kam 94 dhe belin 76, cila madhesi me shkon?"], ["German, complete", known[10]!.text], ["Two at once", "kemishen mira te bardhe XL dhe 2 jasteka ndryshk 45, Dren Demo, 049 111 222, Ferizaj rr. Test 7"]];
export function LiveMessage() {
  const [text, setText] = useState(samples[0]![1]), reading = useMemo(() => read(text, goods), [text]), draft = match(reading, shelf, "2.50"), answer = draft.lines.length > 0 ? reply(draft, reading.language, { name: reading.name, shipping: "2.50", signature: "Example Atelier", nameOf: (id) => goods.find((one) => one.id === id)!.name }) : "";
  return <div className="grid gap-4 text-ink">
    <div className="rounded-lg bg-paper p-5 md:p-6"><label htmlFor="try" className="text-sm font-semibold">Write like a customer: Albanian, English or German</label><textarea id="try" value={text} maxLength={600} rows={3} onChange={(event) => setText(event.target.value)} className="field mt-2 rounded-lg px-4 py-3" /><div className="mt-2.5 flex flex-wrap gap-2">{samples.map(([title, sample]) => <button key={title} type="button" aria-pressed={text === sample} onClick={() => setText(sample)} className={cx("rounded-full border-[1.5px] px-3.5 py-1 text-sm", text === sample ? "border-ink bg-ink text-white" : "border-edge hover:border-ink")}>{title}</button>)}</div></div>
    <div className="grid overflow-hidden rounded-lg bg-paper md:grid-cols-2"><div className="p-5 md:p-6"><h2 className="head mb-2">What it understands</h2><Understood text={text} marks={reading.marks} />
      <ul className="mt-4 grid gap-3">{draft.lines.map((line, index) => { const good = goods.find(({ id }) => id === line.productId); return <li key={index} className="flex items-center gap-3"><Garment pattern={good?.pattern ?? "DRESS"} hex={line.color ? (colorOf(line.color)?.hex ?? null) : null} className="w-11 shrink-0" /><span><b className="font-semibold">{line.quantity} × {line.name ?? "Which one?"}</b><span className="block text-sm text-soft">{[line.color ? colorName(line.color) : "Colour?", line.size ? `size ${line.size}` : "size?"].join(", ")}{line.problem === "SHORT" ? ", sold out" : line.variantId ? `, ${amount(line.price)}` : ""}</span></span></li>; })}{draft.lines.length === 0 && <li className="text-soft">Nothing is ordered here.</li>}</ul></div>
      <div className="border-line bg-rose-pale p-5 max-md:border-t md:p-6"><h2 className="head mb-2">The answer it writes</h2><p aria-live="polite" className="text-[15px] whitespace-pre-line">{answer || "It leaves this one to you."}</p></div></div>
  </div>;
}
const dress = ["S", "M", "L", "XL"] as const;
export function LiveCut() {
  const [many, setMany] = useState<Record<string, number>>({ S: 2, M: 3, L: 2, XL: 1 }), jobs = dress.filter((size) => many[size]! > 0).map((size) => ({ name: "Luna dress", pattern: "DRESS" as const, size, quantity: many[size]! })), { found, isSearching } = useNest(jobs, 145), shown = found ? (JSON.parse(found.key) as [number, typeof jobs])[1] : [], pieces = piecesOf(shown), layout = found?.layout;
  return <div className="rounded-lg bg-paper p-5 text-ink md:p-7"><div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">{dress.map((size) => <div key={size} className="flex items-center gap-1.5"><b className="w-7 text-lg">{size}</b><button type="button" aria-label={`One ${size} less`} disabled={many[size] === 0} onClick={() => setMany({ ...many, [size]: many[size]! - 1 })} className="grid size-9 place-items-center rounded-full border-[1.5px] border-ink hover:bg-rose-pale disabled:opacity-35"><Minus size={15} aria-hidden /></button><span className="big num w-7 text-center text-xl">{many[size]}</span><button type="button" aria-label={`One ${size} more`} disabled={many[size]! >= 6} onClick={() => setMany({ ...many, [size]: many[size]! + 1 })} className="grid size-9 place-items-center rounded-full border-[1.5px] border-ink hover:bg-rose-pale disabled:opacity-35"><Plus size={15} aria-hidden /></button></div>)}</div>
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Layout"><div className="min-h-40 min-w-[600px]">{layout && jobs.length > 0 ? <Marker pieces={pieces} placed={layout.placed} width={145} length={layout.length} labels={dress.map((size) => `Luna dress ${size}`)} className="w-full" /> : <p className="grid h-40 place-items-center text-soft">{jobs.length === 0 ? "Choose at least one dress." : "Calculating…"}</p>}</div></div>
    <div role="status" className="num mt-4 flex flex-wrap items-end gap-x-9 gap-y-3">{layout && jobs.length > 0 && <><span><b className="big block text-[34px]">{meters(layout.length)}</b><span className="text-sm text-soft">of fabric, 145 cm wide</span></span><span><b className="big block text-xl">{meters(found.rows)}</b><span className="text-sm text-soft">part after part in rows</span></span><span><b className="big block text-xl text-teal">{meters(Math.max(0, found.rows - layout.length))}</b><span className="text-sm text-soft">saved</span></span></>}{isSearching && <span className="flex items-center gap-2 text-sm text-soft"><Loader2 size={15} className="animate-spin" aria-hidden />Still searching</span>}</div>
    <p className="mt-3 flex flex-wrap gap-4 text-sm">{dress.map((size, index) => <span key={size} className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px]" style={{ background: shades[index] }} />Size {size}</span>)}</p></div>;
}
