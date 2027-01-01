"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { Lesson } from "@/loom/agent";
import type { Rules } from "@/server/chats";
import { call, get, Refused } from "./api";
import { date } from "./format";
import { useCanEdit, useMe } from "./shell";
import { Bones, Button, Dialog, Field, Panel, Trouble, useToast } from "./ui";

type Line = { canConnect: boolean; address: string; line: { phone: string; phoneId: string; verify: string; error: string | null; connectedAt: string; lastInAt: string | null } | null };
type Agent = { rules: Rules; lessons: Lesson[]; whatsapp: Line };
const fieldsOf = (error: Error | null) => (error instanceof Refused ? error.fields : {}), values = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>; };
const General = ({ error }: { error: Error | null }) => (error && Object.keys(fieldsOf(error)).length === 0 ? <p role="alert" className="text-sm text-red">{error.message}</p> : null);
function useSave<T>(run: (input: T) => Promise<unknown>, done: string, then?: () => void) { const client = useQueryClient(), toast = useToast(); return useMutation({ mutationFn: run, onSuccess: () => { void client.invalidateQueries({ queryKey: ["agent"] }); toast(done); then?.(); } }); }

function RulesPanel({ rules }: { rules: Rules }) {
  const canEdit = useCanEdit(), save = useSave((input: object) => call("PATCH", "agent", input), "Saved. The next answer follows it."), fields = fieldsOf(save.error);
  return <Panel title="Rules"><form noValidate className="grid gap-4 p-5" onSubmit={(event) => { const all = values(event); save.mutate({ isOn: all.isOn === "on", soldOut: all.soldOut, most: all.most, days: all.days }); }}>
    <label className="flex items-start gap-3"><input type="checkbox" name="isOn" defaultChecked={rules.isOn} disabled={!canEdit} className="mt-1 size-5 accent-teal" /><span><b className="font-semibold">The agent answers by itself</b><span className="block text-sm text-soft">When it is off, every message waits for a person.</span></span></label>
    <Field label="When something is sold out">{(props) => <select {...props} name="soldOut" defaultValue={rules.soldOut} disabled={!canEdit} className="field"><option value="TELL">Offer another colour, or write when it is back</option><option value="SEW">Take the order and sew it</option></select>}</Field>
    <Field label="More pieces than this are for a person" error={fields.most}>{(props) => <input {...props} name="most" inputMode="numeric" defaultValue={rules.most} disabled={!canEdit} className="field num max-w-28" />}</Field>
    <Field label="Working days until a parcel arrives" error={fields.days} hint="For example 1–3. If it is empty, the agent says that it doesn’t know and asks you.">{(props) => <input {...props} name="days" defaultValue={rules.days} disabled={!canEdit} className="field max-w-40" />}</Field>
    <General error={save.error} />{canEdit && <Button type="submit" look="main" busy={save.isPending} className="justify-self-start">Save</Button>}
  </form></Panel>;
}
function LessonDialog({ lesson, onClose }: { lesson: Lesson | null; onClose: () => void }) {
  const save = useSave((input: object) => call(lesson ? "PATCH" : "POST", `agent/lessons${lesson ? `/${lesson.id}` : ""}`, input), "The agent knows it now.", onClose), fields = fieldsOf(save.error);
  return <Dialog title={lesson ? "Change this answer" : "Teach an answer"} onClose={onClose}><form noValidate className="grid gap-4" onSubmit={(event) => { const all = values(event); save.mutate({ asks: all.asks!.split("\n").map((one) => one.trim()).filter(Boolean), says: { sq: all.sq, en: all.en, de: all.de } }); }}>
    <Field label="When somebody writes" error={fields.asks ?? fields["asks.0"]} hint="One way to ask per line. Two or three important words are enough, in any order.">{(props) => <textarea {...props} name="asks" rows={4} defaultValue={lesson?.asks.join("\n")} placeholder={"a keni dyqan\nwhere is your shop"} className="field" />}</Field>
    {([["sq", "Answer in Albanian"], ["en", "Answer in English"], ["de", "Answer in German"]] as const).map(([key, title]) => <Field key={key} label={title} error={key === "sq" ? fields.says : undefined}>{(props) => <textarea {...props} name={key} rows={2} defaultValue={lesson?.says[key]} className="field" />}</Field>)}
    <General error={save.error} /><div className="flex justify-end gap-3"><Button onClick={onClose}>Cancel</Button><Button type="submit" look="main" busy={save.isPending}>Save</Button></div></form></Dialog>;
}
function Lessons({ lessons }: { lessons: Lesson[] }) {
  const canEdit = useCanEdit(), [open, setOpen] = useState<Lesson | "NEW" | null>(null), drop = useSave((id: string) => call("DELETE", `agent/lessons/${id}`), "Forgotten.");
  return <Panel title="Answers you taught it" action={canEdit && <Button small onClick={() => setOpen("NEW")}><Plus size={16} aria-hidden />Teach one</Button>}>
    <p className="px-5 pt-1 text-soft">Opening hours, gifts, other countries: what it can’t know from the shelf.</p>
    {lessons.length === 0 ? <p className="p-5">Nothing yet. What it doesn’t know goes to a person.</p> : <ul className="mt-3 divide-y divide-line border-t border-line">{lessons.map((one) => <li key={one.id} className="flex items-start gap-3 px-5 py-3"><div className="min-w-0 flex-1"><b className="font-semibold">{one.asks.join(", ")}</b><p className="text-soft">{one.says.sq || one.says.en || one.says.de}</p></div>{canEdit && <span className="flex"><Button small look="quiet" aria-label={`Change ${one.asks[0]}`} onClick={() => setOpen(one)}><Pencil size={16} aria-hidden /></Button><Button small look="quiet" aria-label={`Delete ${one.asks[0]}`} onClick={() => drop.mutate(one.id)}><Trash2 size={16} aria-hidden /></Button></span>}</li>)}</ul>}
    {open && <LessonDialog lesson={open === "NEW" ? null : open} onClose={() => setOpen(null)} />}
  </Panel>;
}
const Copied = ({ label, text }: { label: string; text: string }) => { const toast = useToast(); return <div><span className="text-sm font-semibold">{label}</span><div className="mt-1 flex items-center gap-2"><code className="num min-w-0 flex-1 rounded-md bg-ground px-3 py-2 text-sm break-all">{text}</code><Button small aria-label={`Copy: ${label}`} onClick={() => { navigator.clipboard.writeText(text).then(() => toast("Copied."), () => toast("Please mark the text and copy it by hand.", true)); }}><Copy size={16} aria-hidden /></Button></div></div>; };
function WhatsApp({ whatsapp: { canConnect, address, line } }: { whatsapp: Line }) {
  const me = useMe(), isAdmin = me.role === "ADMIN", save = useSave((input: object) => call("POST", "agent/whatsapp", input), "Meta knows this number. Two steps are left."), cut = useSave(() => call("DELETE", "agent/whatsapp"), "Disconnected. The keys are deleted."), fields = fieldsOf(save.error);
  return <Panel title="WhatsApp"><div className="grid gap-4 p-5">
    {line ? <><p><b className="font-semibold">{line.phone || line.phoneId}</b> is connected since {date(line.connectedAt)}. {line.lastInAt ? `The last message came on ${date(line.lastInAt)}.` : "No message has arrived yet."}</p>{line.error && <p role="alert" className="rounded-md bg-red-pale px-3 py-2 text-red">{line.error}</p>}{isAdmin && <><p className="text-soft">In your Meta app, open WhatsApp, then Configuration. Enter these two and subscribe to “messages”.</p><Copied label="Callback URL" text={address} /><Copied label="Verify token" text={line.verify} /><Button look="danger" small className="justify-self-start" busy={cut.isPending} onClick={() => cut.mutate(undefined)}>Disconnect</Button></>}</>
    : <><p className="text-soft">You need a Meta business account with the WhatsApp Cloud API. LoomStock talks to Meta directly, without a company in between. What Meta charges for messages is between you and Meta.</p>{me.isDemo ? <p className="rounded-md bg-ground px-3 py-2">A demo can’t be connected to a real number. Use “Try it as a customer”.</p> : !canConnect ? <p className="rounded-md bg-straw-pale px-3 py-2">This server has no ENCRYPTION_KEY yet. Without it, the keys of Meta are not stored.</p> : isAdmin && <form noValidate className="grid gap-4" onSubmit={(event) => save.mutate(values(event))}><Field label="Phone number ID" error={fields.phoneId} hint="In the Meta app under WhatsApp, API Setup.">{(props) => <input {...props} name="phoneId" inputMode="numeric" autoComplete="off" className="field num" />}</Field><Field label="Access token" error={fields.token} hint="Take the one of a system user. The one for trying ends after a day.">{(props) => <input {...props} name="token" type="password" autoComplete="off" className="field" />}</Field><Field label="App secret" error={fields.secret} hint="It proves that a message really comes from Meta.">{(props) => <input {...props} name="secret" type="password" autoComplete="off" className="field" />}</Field><General error={save.error} /><Button type="submit" look="main" busy={save.isPending} className="justify-self-start">Connect</Button></form>}</>}
  </div></Panel>;
}
export function AgentRules() {
  const query = useQuery({ queryKey: ["agent"], queryFn: () => get<Agent>("agent") }); if (query.isPending) return <Bones rows={8} />; if (query.isError) return <Trouble error={query.error} retry={() => void query.refetch()} />; const { rules, lessons, whatsapp } = query.data;
  return <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2"><div className="grid gap-5"><RulesPanel key={JSON.stringify(rules)} rules={rules} /><WhatsApp whatsapp={whatsapp} /></div><Lessons lessons={lessons} /></div>;
}
