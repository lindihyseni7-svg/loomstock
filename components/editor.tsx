"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import type { Draft, Line } from "@/loom/match";
import type { Pattern } from "@/loom/patterns";
import type { Body, Item, Reading } from "@/loom/read";
import type { ShopItem } from "@/server/shop";
import { amount, colorName } from "./format";
import { Garment, Swatch } from "./garment";
import { cx, Field } from "./ui";

/** What somebody is ordering, while it is still being written. */
export type Work = { items: Item[]; name: string; phone: string; city: string; street: string; body: Body };
export const emptyWork: Work = { items: [], name: "", phone: "", city: "", street: "", body: {} };
export const workOf = (one: Reading): Work => ({ items: one.items, name: one.name ?? "", phone: one.phone ?? "", city: one.city ?? "", street: one.street ?? "", body: one.body });
/** The threads that connect a word in the message with its line in the order. */
export const threads = ["#d6195e", "#00857b", "#e08a00", "#7a4a86", "#39457e", "#b8622b"];
const problems: Record<NonNullable<Line["problem"]>, (line: Line) => string> = { PRODUCT: () => "Which one do they mean?", COLOR: () => "The colour is missing.", SIZE: () => "The size is missing.", NO_COLOR: (line) => `There is no ${line.name} in ${colorName(line.color).toLowerCase()}.`, NO_SIZE: (line) => `There is no size ${line.size}.`, SHORT: (line) => (line.free > 0 ? `Only ${line.free} left. The order will wait until more is sewn.` : "Sold out. The order will wait until it is sewn.") };

function LineCard({ line, item, index, shop, disabled, onChange, onRemove }: { line: Line; item: Item; index: number; shop: ShopItem[]; disabled: boolean; onChange: (item: Item) => void; onRemove: () => void }) {
  const product = shop.find(({ id }) => id === line.productId), sizes = product ? [...new Set(product.variants.map(({ size }) => size))] : [], isShort = line.problem === "SHORT", freeOf = (color: string | null, size: string) => product?.variants.find((one) => one.color === color && one.size === size)?.free ?? 0;
  const hex = product && line.color ? product.hexes[line.color] : null, name = `Line ${index + 1}`;
  return <li className="relative grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 gap-y-2 py-4 pl-4"><span aria-hidden className="absolute inset-y-4 left-0 w-1.5 rounded-full" style={{ background: `repeating-linear-gradient(${threads[index % threads.length]} 0 8px, transparent 8px 11px)` }} />
    <Garment pattern={(product?.pattern ?? "DRESS") as Pattern} hex={hex || null} className={cx("w-16", !product && "opacity-40")} />
    <div className="grid min-w-0 content-start gap-2.5">
      <div className="flex items-center gap-2"><select aria-label={`${name}: product`} value={line.productId ?? ""} disabled={disabled} onChange={(event) => onChange({ product: event.target.value, color: item.color, size: item.size, quantity: item.quantity })} className="field min-w-0 flex-1 font-semibold">{!line.productId && <option value="">Choose…</option>}{shop.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select><button type="button" aria-label={`${name}: remove`} disabled={disabled} onClick={onRemove} className="rounded-full p-2 hover:bg-ink/8"><Trash2 size={17} aria-hidden /></button></div>
      {product && <><div role="group" aria-label={`${name}: colour`} className="flex flex-wrap gap-1.5">{product.colors.map((color) => <button key={color} type="button" disabled={disabled} aria-pressed={line.color === color} aria-label={colorName(color)} title={colorName(color)} onClick={() => onChange({ ...item, product: product.id, color })} className={cx("flex min-h-8.5 items-center gap-1.5 rounded-full border-[1.5px] py-0.5 pr-2.5 pl-1.5 text-[13px]", line.color === color ? "border-ink bg-paper font-semibold" : "border-transparent hover:border-edge")}><Swatch hex={product.hexes[color] || "#d8c3cd"} className="size-5" />{colorName(color)}</button>)}</div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2"><div role="group" aria-label={`${name}: size`} className="flex flex-wrap gap-1">{sizes.map((size) => { const free = freeOf(line.color, size); return <button key={size} type="button" disabled={disabled} aria-pressed={line.size === size} onClick={() => onChange({ ...item, product: product.id, color: line.color, size })} className={cx("num grid min-w-9.5 rounded-md border-[1.5px] px-1.5 py-0.5 text-center text-sm leading-4.5 font-semibold", line.size === size ? "border-ink bg-ink text-white" : "border-line hover:border-ink", line.color && free <= 0 && line.size !== size && "text-soft")}>{size}{line.color && <span className="text-[11px] leading-3.5 font-normal">{free}<span className="sr-only"> free</span></span>}</button>; })}</div>
          <span className="flex items-center gap-1"><button type="button" aria-label={`${name}: one less`} disabled={disabled || item.quantity <= 1} onClick={() => onChange({ ...item, quantity: item.quantity - 1 })} className="grid size-8 place-items-center rounded-full border-[1.5px] border-edge disabled:opacity-40"><Minus size={14} aria-hidden /></button><b className="num w-7 text-center" aria-label={`${name}: ${item.quantity} pieces`} role="img">{item.quantity}</b><button type="button" aria-label={`${name}: one more`} disabled={disabled} onClick={() => onChange({ ...item, quantity: item.quantity + 1 })} className="grid size-8 place-items-center rounded-full border-[1.5px] border-edge"><Plus size={14} aria-hidden /></button></span></div></>}
      {line.advice && <p className="text-sm text-teal-deep">From the body measures: <b>{line.advice.size}</b>{line.advice.second && `, or ${line.advice.second} for more room`}. {line.advice.fit === "SMALL" && "Other people often sent it back because it was too small."}</p>}
      {line.problem && <p className={cx("rounded-md px-3 py-1.5 text-sm", isShort ? "bg-straw-pale text-straw-ink" : "bg-rose-pale text-ink")}>{problems[line.problem](line)}{line.problem === "SHORT" && line.instead.length > 0 && ` In ${line.size} there is ${line.instead.map((one) => colorName(one).toLowerCase()).join(", ")}.`}</p>}
      <p className="num text-sm text-soft">{line.quantity} × {amount(line.price)}</p>
    </div>
  </li>;
}
export function Editor({ work, draft, shop, disabled = false, onChange, errors = {}, isNew = false }: { work: Work; draft: Draft; shop: ShopItem[]; disabled?: boolean; onChange: (work: Work) => void; errors?: Record<string, string>; /** Written by hand, so nothing can be missing from a message. */ isNew?: boolean }) {
  const setItem = (index: number, item: Item) => onChange({ ...work, items: work.items.map((one, at) => (at === index ? item : one)) }), set = (key: "name" | "phone" | "city" | "street") => (value: string) => onChange({ ...work, [key]: value });
  const lack = (key: "NAME" | "PHONE" | "CITY" | "STREET") => !isNew && draft.missing.includes(key) && work.items.length > 0;
  return <div className="grid gap-4">
    {draft.lines.length > 0 && <ul className="divide-y divide-dashed divide-edge/60">{draft.lines.map((line, index) => <LineCard key={index} line={line} item={work.items[index]!} index={index} shop={shop} disabled={disabled} onChange={(item) => setItem(index, item)} onRemove={() => onChange({ ...work, items: work.items.filter((_, at) => at !== index) })} />)}</ul>}
    {!disabled && <button type="button" onClick={() => onChange({ ...work, items: [...work.items, { product: null, color: null, size: null, quantity: 1 }] })} className="stitch flex min-h-11 items-center justify-center gap-2 rounded-lg border-edge font-semibold hover:bg-rose-pale"><Plus size={17} aria-hidden />Add something</button>}
    <div className="grid gap-3 sm:grid-cols-2">{([["name", "Name", "NAME", "name"], ["phone", "Phone", "PHONE", "tel"], ["city", "City", "CITY", "address-level2"], ["street", "Street", "STREET", "street-address"]] as const).map(([key, title, missing]) => <Field key={key} label={title} error={errors[`customer.${key}`]}>{(props) => <input {...props} value={work[key]} disabled={disabled} placeholder={lack(missing) ? "Not in the message" : undefined} autoComplete="off" inputMode={key === "phone" ? "tel" : undefined} onChange={(event) => set(key)(event.target.value)} className={cx("field", lack(missing) && "border-straw bg-straw-pale")} />}</Field>)}</div>
  </div>;
}
