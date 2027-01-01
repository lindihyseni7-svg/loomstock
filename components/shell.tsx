"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { BarChart3, Banknote, Bot, ClipboardList, History, LogOut, MessageCircle, MoreHorizontal, Scissors, Search, Settings, Shirt, Users, Workflow } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import type { Today } from "@/server/lists";
import { call, get, Refused, type Me } from "./api";
import { Guide } from "./guide";
import { Palette } from "./palette";
import { cx, Logo, Mark, ToastProvider } from "./ui";

const Person = createContext<Me | null>(null);
export const useMe = () => use(Person)!;
export const useCanEdit = () => useMe().role !== "VIEWER";
/** Every page has its own piece of cloth. */
export const pages = [
  ["/app", "Inbox", MessageCircle, "#17181a", "#fff"], ["/app/chats", "Chats", Bot, "#006d65", "#fff"], ["/app/orders", "Orders", ClipboardList, "#ffc145", "#17181a"], ["/app/products", "Clothes", Shirt, "#ffffff", "#17181a"], ["/app/cutting", "Cutting", Scissors, "#c0202f", "#fff"], ["/app/flows", "Workflows", Workflow, "#2c5f8a", "#fff"],
  ["/app/money", "Courier", Banknote, "#dfe3e1", "#17181a"], ["/app/customers", "Customers", Users, "#3d4a3f", "#fff"], ["/app/reports", "Reports", BarChart3, "#e9dcc3", "#17181a"], ["/app/activity", "History", History, "#ffffff", "#17181a"], ["/app/settings", "Settings", Settings, "#17181a", "#fff"],
] as const;
export const useToday = () => useQuery({ queryKey: ["today"], queryFn: () => get<Today>("today"), refetchInterval: 30_000 });

function Strip({ isHere, leave }: { isHere: (href: string) => boolean; leave: () => void }) {
  const me = useMe(), today = useToday().data, counts: Record<string, number | undefined> = { "/app": today?.messages, "/app/chats": today?.people, "/app/orders": today && today.toPack + today.toSend, "/app/cutting": today?.drafts };
  return <div className="no-print fixed inset-y-0 left-0 z-30 hidden w-32 flex-col lg:flex">
    <header className="grid w-26 justify-items-center gap-2 py-3"><Link href="/app" aria-label="LoomStock, inbox"><Mark size={38} /></Link><button type="button" onClick={() => dispatchEvent(new Event("open-search"))} title="Search everything" aria-label="Search everything, Ctrl K" className="flex items-center gap-1.5 rounded-full border border-edge px-2.5 py-1 text-[12.5px] font-semibold hover:bg-ground"><Search size={14} aria-hidden />Ctrl K</button></header>
    <nav aria-label="Pages" className="flex min-h-0 flex-1 flex-col">{pages.map(([href, name, Icon, back, text], index) => <Link key={href} href={href} aria-current={isHere(href) ? "page" : undefined} style={{ backgroundColor: back, color: text, zIndex: 20 - index }} className={cx("pinked-right relative flex min-h-10 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold transition-[width] duration-150 max-h-20", index % 3 === 0 ? "gingham [--check:12px] [--weave:rgb(128_128_128/.12)]" : index % 3 === 1 && "twill", isHere(href) ? "w-32" : "w-26 hover:w-29")}><Icon size={20} aria-hidden /><span>{name}{counts[href] ? <span className="num ml-1 rounded-full bg-paper px-1.5 text-[12px] font-bold text-ink">{counts[href]}</span> : null}</span></Link>)}</nav>
    <button type="button" onClick={leave} title={me.isDemo ? "Leave the demo" : `Log out ${me.name}`} className="flex w-26 items-center justify-center gap-1.5 py-3 text-[13px] font-semibold hover:underline"><LogOut size={16} aria-hidden />{me.isDemo ? "Leave" : "Log out"}</button>
  </div>;
}
/** The menu on a phone: four cloths and the rest behind the last button. */
function Bottom({ isHere, leave }: { isHere: (href: string) => boolean; leave: () => void }) {
  const me = useMe(), [isOpen, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!isOpen) return; const out = (event: Event) => { if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) setOpen(false); }; addEventListener("pointerdown", out); addEventListener("keydown", out); return () => { removeEventListener("pointerdown", out); removeEventListener("keydown", out); }; }, [isOpen]);
  return <nav aria-label="Pages on a phone" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-paper px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
    {pages.slice(0, 4).map(([href, name, Icon, back, text]) => <Link key={href} href={href} aria-current={isHere(href) ? "page" : undefined} className="grid justify-items-center gap-0.5 py-1.5 text-[12px] font-semibold"><span className="grid h-8 w-12 place-items-center rounded-full" style={isHere(href) ? { background: back, color: text } : undefined}><Icon size={20} aria-hidden /></span>{name}</Link>)}
    <div ref={box} className="grid"><button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className="grid justify-items-center gap-0.5 py-1.5 text-[12px] font-semibold"><span className="grid h-8 w-12 place-items-center"><MoreHorizontal size={20} aria-hidden /></span>More</button>
      {isOpen && <div className="absolute right-2 bottom-full mb-2 grid w-60 overflow-hidden rounded-lg bg-paper py-2 shadow-high">{pages.slice(4).map(([href, name, Icon]) => <Link key={href} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 px-5 py-3 font-semibold"><Icon size={19} aria-hidden />{name}</Link>)}<button type="button" onClick={leave} className="flex items-center gap-3 border-t border-line px-5 py-3 font-semibold"><LogOut size={19} aria-hidden />{me.isDemo ? "Leave the demo" : "Log out"}</button></div>}</div>
  </nav>;
}
export function Shell({ me, children }: { me: Me; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, retry: (times, error) => times < 2 && !(error instanceof Refused && error.status >= 400 && error.status < 500) } } }));
  const path = usePathname(), isHere = (href: string) => (href === "/app" ? path === href : path.startsWith(href)), leave = () => void call("POST", "logout").then(() => location.assign("/"));
  return <QueryClientProvider client={client}><Person value={me}><ToastProvider>
    <a href="#main" className="sr-only z-50 bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed">Skip to the content</a>
    <Strip isHere={isHere} leave={leave} />
    <header className="no-print flex items-center justify-between px-4 pt-3 lg:hidden"><Link href="/app" aria-label="LoomStock, start"><Logo /></Link><button type="button" aria-label="Search everything" onClick={() => dispatchEvent(new Event("open-search"))} className="rounded-full p-2.5 hover:bg-ground"><Search size={21} aria-hidden /></button></header>
    <main id="main" tabIndex={-1} className="outline-none max-lg:pb-24 lg:pl-32 print:pl-0">
      {me.isDemo && path === "/app" && <aside aria-label="About this demo" className="no-print mx-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full bg-straw px-5 py-2 text-sm max-sm:rounded-lg lg:mx-8"><span>A made-up shop with made-up people and 90 days behind it. It is yours alone and is deleted after a day.</span><Link href="/register" className="ml-auto font-semibold underline underline-offset-4 max-sm:ml-0">Create your own shop</Link></aside>}
      {children}
    </main>
    <Bottom isHere={isHere} leave={leave} /><Palette /><Guide />
  </ToastProvider></Person></QueryClientProvider>;
}
export function Page({ title, sub, actions, back, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: { href: string; name: string }; children: ReactNode }) {
  return <div className="mx-auto max-w-[1380px] px-4 pb-14 lg:px-8">
    <header className="no-print flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-6 pb-6"><div className="min-w-0">{back && <Link href={back.href} className="mb-1.5 inline-block text-sm font-semibold underline decoration-edge underline-offset-4 hover:decoration-ink">{back.name}</Link>}<h1 className="big text-[34px] md:text-[44px]">{title}</h1>{sub && <div className="mt-2 text-soft">{sub}</div>}</div>{actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}</header>
    {children}
  </div>;
}
