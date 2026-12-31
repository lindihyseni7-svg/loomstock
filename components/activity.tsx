"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Search, ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import type { Event } from "@/server/lists";
import { get } from "./api";
import { date, time } from "./format";
import { Page } from "./shell";
import { Bones, Button, Empty, Panel, Trouble } from "./ui";

type Line = Event & { orderId: string | null; order: number | null; productId: string | null; product: string | null; cutId: string | null; cut: number | null };
const kinds = { MESSAGE: "Messages", ORDER: "Orders", CUT: "Cutting", FABRIC: "Fabric", PRODUCT: "Clothes", STOCK: "Counting", MONEY: "Money", PEOPLE: "People", SETTINGS: "Settings" };
/** Adds up everything that ever happened and compares it with the shelf. */
function Proof() {
  const { data, isError } = useQuery({ queryKey: ["proof"], queryFn: () => get<{ variants: number; moves: number; rolls: number; wrong: number }>("proof") }); if (isError || !data) return null;
  return <p className="mb-5 flex items-start gap-3">{data.wrong === 0 ? <ShieldCheck size={22} className="shrink-0 text-teal" aria-hidden /> : <TriangleAlert size={22} className="shrink-0 text-red" aria-hidden />}<span>{data.wrong === 0 ? <>Added up again just now: <span className="num">{data.moves.toLocaleString("en-GB")}</span> moves of {data.variants} colours and sizes and {data.rolls} rolls. All of them agree with the stock.</> : <>{data.wrong} numbers don’t agree with their history. Please write to whoever runs this server.</>}</span></p>;
}
export function Activity() {
  const [kind, setKind] = useState(""), [text, setText] = useState(""), q = useDeferredValue(text.trim()), query = useInfiniteQuery({ queryKey: ["activity", kind, q], queryFn: ({ pageParam }) => get<{ rows: Line[]; next: string | null }>(`activity?${new URLSearchParams({ kind, q, before: pageParam })}`), initialPageParam: "", getNextPageParam: (last) => last.next }), rows = query.data?.pages.flatMap((page) => page.rows), days = rows ? [...Map.groupBy(rows, ({ at }) => new Date(at).toDateString())] : [], link = "font-semibold underline underline-offset-4";
  return <Page title="History" sub="Who did what. Nothing in here can be changed or deleted."><Proof /><div className="mb-4 flex flex-wrap gap-2.5"><label className="relative min-w-60 flex-1"><span className="sr-only">Search for a person, an order or a word</span><Search size={17} className="absolute top-3 left-3.5 text-soft" aria-hidden /><input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Person, order or word" className="field rounded-full pl-10" /></label><select aria-label="Kind" value={kind} onChange={(event) => setKind(event.target.value)} className="field w-auto rounded-full"><option value="">Everything</option>{Object.entries(kinds).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></div>
    <Panel>{query.isError ? <Trouble error={query.error} /> : !rows ? <Bones rows={8} /> : rows.length === 0 ? <Empty title="Nothing found" /> : <>{days.map(([day, list]) => <section key={day}><h2 className="head px-5 pt-5 pb-1.5 text-lg">{date(list[0]!.at)}</h2><ul className="divide-y divide-line">{list.map((one) => <li key={one.id} className="flex flex-wrap items-baseline gap-x-4 px-5 py-2"><span className="num w-12 shrink-0 text-sm text-soft">{time(one.at).split(", ")[1]}</span><span className="min-w-0 flex-1"><b className="font-semibold">{one.actor}</b> {one.message}</span>{one.orderId && <Link href={`/app/orders/${one.orderId}`} className={link}>Order {one.order}</Link>}{one.productId && <Link href={`/app/products/${one.productId}`} className={link}>{one.product}</Link>}{one.cutId && <Link href={`/app/cutting/${one.cutId}`} className={link}>Cut {one.cut}</Link>}</li>)}</ul></section>)}{query.hasNextPage && <div className="flex justify-center p-5"><Button busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Show older</Button></div>}</>}</Panel></Page>;
}
