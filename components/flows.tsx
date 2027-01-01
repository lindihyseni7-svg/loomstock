"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { events, recipes, startOf } from "@/loom/flows";
import type { FlowLine } from "@/server/flows";
import { call, get } from "./api";
import { Small } from "./flow-drawing";
import { ago, count } from "./format";
import { Page, useCanEdit } from "./shell";
import { Bones, Button, cx, Trouble, useToast } from "./ui";

export function Switch({ isOn, label, disabled, onChange }: { isOn: boolean; label: string; disabled?: boolean; onChange: (isOn: boolean) => void }) { return <button type="button" role="switch" aria-checked={isOn} aria-label={label} disabled={disabled} onClick={() => onChange(!isOn)} className={cx("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50", isOn ? "bg-teal" : "bg-edge")}><span className={cx("absolute top-1 left-1 size-5 rounded-full bg-white transition-transform", isOn && "translate-x-5")} /></button>; }
export function Flows() {
  const canEdit = useCanEdit(), client = useQueryClient(), router = useRouter(), toast = useToast(), query = useQuery({ queryKey: ["flows"], queryFn: () => get<FlowLine[]>("flows"), refetchInterval: 10_000 });
  const add = useMutation({ mutationFn: (body: object) => call<{ id: string }>("POST", "flows", body), onSuccess: ({ id }) => { void client.invalidateQueries({ queryKey: ["flows"] }); router.push(`/app/flows/${id}`); }, onError: (error) => toast(error.message, true) });
  const turn = useMutation({ mutationFn: ({ id, isOn }: { id: string; isOn: boolean }) => call("PATCH", `flows/${id}`, { isOn }), onSuccess: (_, { isOn }) => { toast(isOn ? "It is on. The next time it happens, this workflow starts." : "It is off. What was waiting has stopped."); void client.invalidateQueries({ queryKey: ["flows"] }); }, onError: (error) => toast(error.message, true) });
  const has = new Set(query.data?.map(({ name }) => name)), left = recipes.filter(({ name }) => !has.has(name));
  return <Page title="Workflows" sub="Small jobs that run by themselves. Draw them with the mouse, no code needed." actions={canEdit && <Button look="main" busy={add.isPending} onClick={() => add.mutate({})}><Plus size={18} aria-hidden />Empty workflow</Button>}>
    {query.isPending ? <Bones /> : query.isError ? <Trouble error={query.error} retry={() => void query.refetch()} /> : <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{query.data.map((one) => <li key={one.id} className="relative flex flex-col gap-3 rounded-lg border border-line p-5 transition-colors hover:border-ink"><div className="flex items-start justify-between gap-4"><div className="min-w-0"><h2 className="head text-lg"><Link href={`/app/flows/${one.id}`} className="after:absolute after:inset-0">{one.name}</Link></h2><p className="text-soft">{one.event ? events[one.event] : "Nothing starts it yet"}</p></div><span className="relative z-10"><Switch isOn={one.isOn} label={`${one.name}: on or off`} disabled={!canEdit || turn.isPending} onChange={(isOn) => turn.mutate({ id: one.id, isOn })} /></span></div><p className="num mt-auto flex flex-wrap gap-x-4 text-sm text-soft"><span>{count(one.runs, "run")}</span>{one.waiting > 0 && <span>{one.waiting} waiting</span>}{one.failed > 0 && <span className="font-semibold text-red">{one.failed} failed</span>}{one.lastAt && <span>last {ago(one.lastAt)}{ago(one.lastAt) !== "now" && " ago"}</span>}</p></li>)}</ul>}
    {canEdit && left.length > 0 && query.data && <section className="mt-10"><h2 className="big mb-4 text-2xl">Begin with a ready one</h2><ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{left.map((one) => <li key={one.key} className="flex flex-col gap-3 rounded-lg border-2 border-dashed border-line p-5"><Small graph={one.graph} /><h3 className="head text-lg">{one.name}</h3><p className="text-soft">{one.why}</p><p className="text-sm">Starts when: {events[startOf(one.graph)!.set.event!].toLowerCase()}</p><Button small className="mt-auto justify-self-start self-start" disabled={add.isPending} onClick={() => add.mutate({ recipe: one.key })}>Use this one</Button></li>)}</ul></section>}
  </Page>;
}
