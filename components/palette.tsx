"use client";

import { useQuery } from "@tanstack/react-query";
import { Bot, ClipboardList, Compass, Plus, Search, Shirt, User, Workflow, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import type { Found } from "@/server/search";
import { get } from "./api";
import { statusTitle } from "./format";
import { pages, useCanEdit, useMe } from "./shell";
import { cx } from "./ui";

type Line = { key: string; title: string; note?: string; Icon: LucideIcon; go: () => void };
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** One field that finds everything: pages, orders, people, clothes, chats and workflows. Ctrl+K opens it. */
export function Palette() {
  const [isOpen, setOpen] = useState(false);
  useEffect(() => { const show = () => setOpen(true), key = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setOpen((now) => !now); } }; addEventListener("open-search", show); addEventListener("keydown", key); return () => { removeEventListener("open-search", show); removeEventListener("keydown", key); }; }, []);
  return isOpen ? <Sheet onClose={() => setOpen(false)} /> : null;
}
function Sheet({ onClose }: { onClose: () => void }) {
  const router = useRouter(), canEdit = useCanEdit(), { isDemo } = useMe(), dialog = useRef<HTMLDialogElement>(null), [text, setText] = useState(""), [at, setAt] = useState(0), q = useDeferredValue(text.trim()), found = useQuery({ queryKey: ["search", q], queryFn: () => get<Found>(`search?${new URLSearchParams({ q })}`), enabled: q.length > 1, placeholderData: (old) => old }).data;
  useEffect(() => { const element = dialog.current; if (element && !element.open) element.showModal(); }, []);
  const to = (href: string) => () => { onClose(); router.push(href); }, has = (title: string) => plain(title).includes(plain(text.trim()));
  const lines: Line[] = [
    ...(q.length > 1 && found ? [...found.orders.map((one): Line => ({ key: one.id, title: `Order ${one.number}, ${one.name}`, note: statusTitle[one.status], Icon: ClipboardList, go: to(`/app/orders/${one.id}`) })), ...found.products.map((one): Line => ({ key: one.id, title: one.name, note: `${one.free} free`, Icon: Shirt, go: to(`/app/products/${one.id}`) })), ...found.chats.map((one): Line => ({ key: one.id, title: one.name || one.contact, note: "Chat", Icon: Bot, go: to(`/app/chats?chat=${one.id}`) })), ...found.customers.map((one): Line => ({ key: one.id, title: one.name, note: one.city || "Customer", Icon: User, go: to(`/app/customers?q=${encodeURIComponent(one.name)}`) })), ...found.flows.map((one): Line => ({ key: one.id, title: one.name, note: "Workflow", Icon: Workflow, go: to(`/app/flows/${one.id}`) }))] : []),
    ...pages.filter(([, name]) => has(name)).map(([href, name, Icon]): Line => ({ key: href, title: name, note: "Page", Icon, go: to(href) })),
    ...(canEdit ? ([["Write an order by hand", "/app/orders/new"], ["Add a piece of clothing", "/app/products/new"], ["Try the agent as a customer", "/app/chats?try"], ...(isDemo ? [["Follow one order through four programs", "/app/live"]] as const : [])] as const).filter(([title]) => has(title)).map(([title, href]): Line => ({ key: href, title, note: "Do it", Icon: Plus, go: to(href) })) : []),
    ...(has("Show me around") ? [{ key: "guide", title: "Show me around", note: "Guide", Icon: Compass, go: () => { onClose(); dispatchEvent(new Event("guide")); } }] : []),
  ], now = Math.min(at, lines.length - 1);
  return <dialog ref={dialog} aria-label="Search everything" onClose={onClose} onMouseDown={(event) => { if (event.target === dialog.current) dialog.current?.close(); }} className="mt-[12dvh] w-[calc(100%-24px)] max-w-xl rounded-lg bg-paper p-0 shadow-high">
    <label className="relative block border-b border-line"><span className="sr-only">Search everything</span><Search size={19} className="absolute top-5 left-5 text-soft" aria-hidden /><input autoFocus role="combobox" aria-expanded aria-controls="found" aria-activedescendant={lines[now] ? `found-${now}` : undefined} value={text} onChange={(event) => { setText(event.target.value); setAt(0); }} placeholder="An order, a name, a dress or a page" className="w-full bg-transparent py-4.5 pr-5 pl-13 text-lg outline-none placeholder:text-soft" onKeyDown={(event) => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setAt((now + (event.key === "ArrowDown" ? 1 : -1) + lines.length) % Math.max(1, lines.length)); } if (event.key === "Enter") { event.preventDefault(); lines[now]?.go(); } }} /></label>
    <ul id="found" role="listbox" aria-label="Found" className="max-h-[52dvh] overflow-y-auto p-2">{lines.map(({ key, title, note, Icon, go }, index) => <li key={key} id={`found-${index}`} role="option" aria-selected={index === now} ref={(element) => { if (index === now) element?.scrollIntoView({ block: "nearest" }); }} onPointerMove={() => setAt(index)} onClick={go} className={cx("flex cursor-pointer items-center gap-3 rounded-md px-3.5 py-2.5", index === now && "bg-ground")}><Icon size={18} aria-hidden /><span className="min-w-0 flex-1 truncate font-semibold">{title}</span><span className="text-sm text-soft">{note}</span></li>)}</ul>
    {lines.length === 0 && <p className="px-5 pb-6 text-soft">Nothing was found for “{q}”.</p>}
  </dialog>;
}
