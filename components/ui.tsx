"use client";

import { AlertTriangle, Check, ChevronLeft, ChevronRight, CircleX, Loader2, X } from "lucide-react";
import Link from "next/link";
import { createContext, use, useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { Status } from "@/loom/flow";
import { statusTitle } from "./format";

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
const looks = { main: "bg-ink text-white hover:bg-teal", good: "bg-teal text-white hover:bg-teal-deep", straw: "bg-straw text-ink hover:bg-[#ffce6b]", plain: "bg-paper border-[1.5px] border-ink text-ink hover:bg-ground", quiet: "text-ink hover:bg-ink/8", danger: "bg-red text-white hover:bg-[#8a150f]", glass: "border-[1.5px] border-white/80 text-white hover:bg-white/15" };
type Look = { look?: keyof typeof looks; small?: boolean; busy?: boolean };
const buttonClass = ({ look = "plain", small }: Look, more?: string) => cx("inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap select-none disabled:opacity-50", small ? "min-h-8.5 px-3.5 text-sm" : "min-h-11 px-5.5", looks[look], more);
export function Button({ look, small, busy, className, children, ...rest }: ComponentProps<"button"> & Look) { return <button type="button" {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined} className={buttonClass({ ...(look && { look }), ...(small && { small }) }, className)}>{busy && <Loader2 size={16} className="animate-spin" aria-hidden />}{children}</button>; }
export function ButtonLink({ look, small, className, ...rest }: ComponentProps<typeof Link> & Look) { return <Link {...rest} className={buttonClass({ ...(look && { look }), ...(small && { small }) }, className as string)} />; }

export function Field({ label, error, hint, children, className }: { label: string; error?: string | undefined; hint?: ReactNode; className?: string; children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId(), note = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return <div className={cx("grid min-w-0 content-start gap-1", className)}><label htmlFor={id} className="text-sm font-semibold">{label}</label>{children({ id, ...(error && { "aria-invalid": true as const }), ...(note && { "aria-describedby": note }) })}{error ? <p id={note} className="flex items-start gap-1.5 text-sm text-red"><CircleX size={15} className="mt-0.5 shrink-0" aria-hidden />{error}</p> : hint ? <p id={note} className="text-sm text-soft">{hint}</p> : null}</div>;
}

const tones: Record<Status, string> = { DRAFT: "bg-straw text-ink", CONFIRMED: "bg-teal-pale text-teal-deep", PACKED: "bg-teal text-white", SENT: "bg-ink text-white", DELIVERED: "bg-ground text-ink", CANCELLED: "bg-ground text-soft", RETURNED: "bg-red-pale text-red" };
/** Looks like a small label that is sewn on. */
export const StatusTag = ({ status, title }: { status: Status; title?: string }) => <span className={cx("inline-flex rounded-[5px] px-1 py-0.5 text-[13px] leading-4.5 font-semibold whitespace-nowrap", tones[status])}><span className="rounded-[3px] border border-dashed border-current/45 px-1.5">{title ?? statusTitle[status]}</span></span>;

export const Panel = ({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) => <section className={cx("min-w-0 rounded-lg border border-line bg-paper", className)}>{title && <header className="flex min-h-13 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pt-4 pb-1"><h2 className="head text-lg">{title}</h2>{action}</header>}{children}</section>;
export const Bones = ({ rows = 5 }: { rows?: number }) => <div role="status" aria-label="Loading" className="grid gap-3 p-5">{Array.from({ length: rows }, (_, index) => <div key={index} className="h-9 animate-[pulse-soft_1.4s_infinite] rounded-md bg-ground" style={{ width: `${100 - (index % 3) * 12}%` }} />)}</div>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="grid justify-items-center gap-2 px-6 py-14 text-center"><p className="head text-lg">{title}</p>{children && <div className="max-w-md text-soft">{children}</div>}</div>;
export const Trouble = ({ error, retry }: { error: Error; retry?: () => void }) => <div role="alert" className="m-4 flex flex-wrap items-center gap-3 rounded-md bg-red-pale px-4 py-3 text-red"><AlertTriangle size={18} aria-hidden /><span className="min-w-0 flex-1">{error.message}</span>{retry && <Button small onClick={retry}>Try again</Button>}</div>;

/** The dialog of the browser: it keeps the focus inside, closes with Escape and gives the focus back. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const element = dialog.current; if (element && !element.open) element.showModal(); }, []);
  return <dialog ref={dialog} aria-labelledby={id} onClose={onClose} onMouseDown={(event) => { if (event.target === dialog.current) dialog.current?.close(); }} className={cx("w-[calc(100%-24px)] rounded-lg bg-paper p-0 shadow-high", wide ? "max-w-3xl" : "max-w-md")}><div className="grid grid-cols-1 gap-5 p-6"><header className="flex items-start justify-between gap-4"><h2 id={id} className="head text-xl">{title}</h2><button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="-m-2 rounded-full p-2 hover:bg-ground"><X size={18} aria-hidden /></button></header>{children}</div></dialog>;
}

type Toast = { id: number; text: string; isBad: boolean };
const Toasts = createContext<(text: string, isBad?: boolean) => void>(() => undefined);
export const useToast = () => use(Toasts);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]), next = useRef(0);
  const add = useCallback((text: string, isBad = false) => { const id = ++next.current; setList((all) => [...all.slice(-2), { id, text, isBad }]); setTimeout(() => setList((all) => all.filter((one) => one.id !== id)), isBad ? 9000 : 5000); }, []);
  return <Toasts value={add}>{children}<div aria-live="polite" className="no-print pointer-events-none fixed inset-x-3 bottom-20 z-50 grid justify-items-end gap-2 lg:right-6 lg:bottom-6">{list.map(({ id, text, isBad }) => <div key={id} className={cx("pointer-events-auto flex max-w-lg animate-[rise_.2s] items-start gap-2.5 rounded-[22px] bg-ink px-5 py-3 text-white shadow-high", isBad && "bg-red")}>{isBad ? <CircleX size={18} className="mt-0.5 shrink-0" aria-hidden /> : <Check size={18} className="mt-0.5 shrink-0" aria-hidden />}<span>{text}</span></div>)}</div></Toasts>;
}
export function Pager({ page, size, count, onPage }: { page: number; size: number; count: number; onPage: (page: number) => void }) {
  const last = Math.max(1, Math.ceil(count / size));
  if (last === 1) return null;
  return <nav aria-label="Pages of the list" className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="num text-soft">{(page - 1) * size + 1}–{Math.min(count, page * size)} of {count.toLocaleString("en-GB")}</span><span className="flex gap-2"><Button small disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={16} aria-hidden />Before</Button><Button small disabled={page >= last} onClick={() => onPage(page + 1)}>Next<ChevronRight size={16} aria-hidden /></Button></span></nav>;
}
export const Tabs = <T extends string>({ label, tabs, value, onChange }: { label: string; tabs: readonly (readonly [T, string, number?])[]; value: T; onChange: (value: T) => void }) => <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto">{tabs.map(([key, name, number]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={cx("min-h-9 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap", value === key ? "bg-ink text-white" : "hover:bg-ink/8")}>{name}{number !== undefined && <span className={cx("num ml-1.5 font-medium", value === key ? "text-white/80" : "text-soft")}>{number.toLocaleString("en-GB")}</span>}</button>)}</div>;
/** Three threads over three: a piece of cloth on the loom, and one thread is ours. */
export const Mark = ({ size = 30, className }: { size?: number; className?: string }) => <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden><rect width="32" height="32" rx="7" fill="#17181a" /><g fill="#fff"><path d="M6 3h5v26H6z" opacity=".45" /><path d="M13.500 3h5v26h-5z" opacity=".45" /><path d="M21 3h5v26h-5z" opacity=".45" /></g><g fill="#fff"><path d="M3 6h2.500v5H3zM11.500 6h9v5h-9zM26.500 6H29v5h-2.500zM3 21h2.500v5H3zM11.500 21h9v5h-9zM26.500 21H29v5h-2.500z" /></g><path d="M3 13.500h10v5H3zM19 13.500h10v5H19z" fill="#00a693" /></svg>;
export const Logo = ({ light }: { light?: boolean }) => <span className={cx("big inline-flex items-center gap-2.5 text-[22px]", light ? "text-white" : "text-ink")}><Mark />LoomStock</span>;
