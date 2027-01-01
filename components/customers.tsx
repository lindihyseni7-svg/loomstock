"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Customer } from "@/server/lists";
import { call, get, Refused } from "./api";
import { amount, count, date, phoneText } from "./format";
import { Page, useCanEdit } from "./shell";
import { Bones, Button, Dialog, Empty, Field, Pager, Trouble, useToast } from "./ui";

function Edit({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const client = useQueryClient(), toast = useToast(), save = useMutation({ mutationFn: (body: object) => call("PATCH", `customers/${customer.id}`, body), onSuccess: () => { void client.invalidateQueries(); toast("Saved."); onClose(); } }), fields = save.error instanceof Refused ? save.error.fields : {};
  return <Dialog title={customer.name} onClose={onClose}><form className="grid gap-4" noValidate onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); save.mutate(Object.fromEntries(new FormData(event.currentTarget))); }}>{([["name", "Name"], ["phone", "Phone"], ["street", "Street"], ["city", "City"]] as const).map(([key, title]) => <Field key={key} label={title} error={fields[key]}>{(props) => <input {...props} name={key} defaultValue={customer[key]} autoComplete="off" className="field" />}</Field>)}{save.error && Object.keys(fields).length === 0 && <p role="alert" className="text-red">{save.error.message}</p>}<div className="flex justify-end gap-3"><Button onClick={onClose}>Cancel</Button><Button type="submit" look="main" busy={save.isPending}>Save</Button></div></form></Dialog>;
}
export function Customers() {
  const canEdit = useCanEdit(), params = useSearchParams(), [q, setQ] = useState(params.get("q") ?? ""), [page, setPage] = useState(1), [open, setOpen] = useState<Customer | null>(null), query = useQuery({ queryKey: ["customers", q, page], queryFn: () => get<{ rows: Customer[]; count: number; page: number; size: number }>(`customers?${new URLSearchParams({ q, page: String(page) })}`), placeholderData: (old) => old });
  return <Page title="Customers" sub="The phone number is the person. A new address with the same number stays the same customer.">
    <label className="relative mb-4 block max-w-lg"><span className="sr-only">Search for a name, a phone or a city</span><Search size={17} className="absolute top-3 left-3.5 text-soft" aria-hidden /><input type="search" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder="Name, phone, city" className="field rounded-full pl-10" /></label>
    <div className="rounded-lg border border-line bg-paper">{query.isPending ? <Bones rows={8} /> : query.isError ? <Trouble error={query.error} /> : query.data.rows.length === 0 ? <Empty title={q ? "Nobody was found" : "No customers yet"}>{!q && "They are added with their first order."}</Empty> : <><ul className="divide-y divide-line">{query.data.rows.map((one) => <li key={one.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_170px_110px_40px]"><span className="min-w-0"><b className="block truncate font-semibold">{one.name}</b><a href={`tel:${one.phone}`} className="num text-sm text-soft underline underline-offset-4">{phoneText(one.phone)}</a></span><span className="min-w-0 text-sm max-md:order-3 max-md:col-span-2"><span className="truncate">{one.street}</span>, {one.city}</span><span className="text-sm max-md:order-4"><Link href={`/app/orders?q=${encodeURIComponent(one.phone.replace(/^\+/, ""))}`} className="underline underline-offset-4">{count(one.orders, "order")}</Link>{one.back > 0 && <span className="text-red">, {one.back} came back</span>}<span className="block text-soft">{one.last && date(one.last)}</span></span><span className="num text-right font-semibold max-md:order-2">{amount(one.spent)}</span>{canEdit && <button type="button" aria-label={`Change ${one.name}`} onClick={() => setOpen(one)} className="justify-self-end rounded-full p-2 hover:bg-ground max-md:order-5"><Pencil size={16} aria-hidden /></button>}</li>)}</ul><Pager page={query.data.page} size={query.data.size} count={query.data.count} onPage={setPage} /></>}</div>
    {open && <Edit customer={open} onClose={() => setOpen(null)} />}
  </Page>;
}
