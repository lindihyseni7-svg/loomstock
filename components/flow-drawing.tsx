import { Bell, Clock, GitBranch, MessageCircleQuestion, MessageSquareText, NotebookPen, Play, Webhook, XCircle, type LucideIcon } from "lucide-react";
import { compares, events, fields, type Graph, type Kind, type Settings } from "@/loom/flows";

export const faces: Record<Kind, { Icon: LucideIcon; back: string; text: string }> = { START: { Icon: Play, back: "#17181a", text: "#fff" }, IF: { Icon: GitBranch, back: "#ffc145", text: "#17181a" }, WAIT: { Icon: Clock, back: "#e2e4e3", text: "#17181a" }, ASK: { Icon: MessageCircleQuestion, back: "#006d65", text: "#fff" }, SAY: { Icon: MessageSquareText, back: "#006d65", text: "#fff" }, PERSON: { Icon: Bell, back: "#b5452a", text: "#fff" }, CANCEL: { Icon: XCircle, back: "#b0221a", text: "#fff" }, NOTE: { Icon: NotebookPen, back: "#2c5f8a", text: "#fff" }, HOOK: { Icon: Webhook, back: "#2c5f8a", text: "#fff" } };
export const outNames: Record<string, string> = { next: "", yes: "Yes", no: "No", late: "Nobody answers" };
/** What a block does, in one line. */
export function lineOf(kind: Kind, set: Settings): string {
  const text = set.text?.sq || set.text?.en || set.text?.de || "", unit = (set.amount === 1 ? { MINUTES: "minute", HOURS: "hour", DAYS: "day" } : { MINUTES: "minutes", HOURS: "hours", DAYS: "days" })[set.unit ?? "HOURS"];
  if (kind === "START") return set.event ? `${events[set.event]}${set.event === "EVERY_DAY" ? `, ${set.hour ?? "?"}:00` : ""}` : "Choose what starts it";
  if (kind === "IF") { const field = set.field && fields[set.field], picks = field && "picks" in field ? (field.picks as Record<string, string>) : null; return field ? `${field.title} ${compares[set.compare ?? "IS"]} ${picks?.[set.value ?? ""] ?? (set.value || "…")}` : "Choose what to compare"; }
  if (kind === "WAIT") return `${set.amount ?? "?"} ${unit}${set.stops ? ", unless they write" : ""}`;
  if (kind === "SAY" || kind === "ASK") return text || "Write the message"; if (kind === "PERSON") return "The chat goes to a person"; if (kind === "CANCEL") return "The clothes are free again"; if (kind === "NOTE") return set.note || "Write the note"; return set.url ? set.url.replace(/^https:\/\//, "") : "Enter an address";
}
/** A small picture of a workflow. */
export function Small({ graph }: { graph: Graph }) {
  const xs = graph.nodes.map(({ x }) => x), ys = [...new Set(graph.nodes.map(({ y }) => y))].sort((a, b) => a - b), least = Math.min(...xs), wide = Math.max(1, Math.max(...xs) - least), at = new Map(graph.nodes.map(({ id, x, y }) => [id, [wide === 1 ? 75 : 25 + ((x - least) / wide) * 100, 14 + ys.indexOf(y) * 27] as const]));
  return <svg viewBox={`0 0 150 ${ys.length * 27 + 2}`} className="h-28" aria-hidden>{graph.wires.map((wire) => { const a = at.get(wire.from)!, b = at.get(wire.to)!; return <path key={`${wire.from}${wire.out}`} d={`M${a[0]} ${a[1]}C${a[0]} ${a[1] + 16} ${b[0]} ${b[1] - 16} ${b[0]} ${b[1]}`} fill="none" stroke="#8a9193" strokeWidth="1.3" strokeDasharray="3 2" />; })}{graph.nodes.map(({ id, kind }) => { const [x, y] = at.get(id)!; return <rect key={id} x={x - 17} y={y - 8} width="34" height="16" rx="4" fill={faces[kind].back} />; })}</svg>;
}
