import type { Status } from "./flow";
import type { Language } from "./words";

/** The workflows: small programs that a person draws. This file knows the blocks, checks a drawing and says where it goes next. It does nothing itself. */
export const events = {
  ORDER_NEW: "An order was written", ORDER_READY: "Everything of an order is reserved", ORDER_SENT: "A parcel went to the courier", ORDER_DELIVERED: "A parcel was delivered", ORDER_RETURNED: "A parcel came back", ORDER_CANCELLED: "An order was cancelled",
  CHAT_LEFT: "A customer didn’t finish an order", CHAT_PERSON: "The agent needs a person", STOCK_BACK: "Something they asked for is back", FABRIC_LOW: "A fabric was cut", EVERY_DAY: "Every day at a certain time",
} as const;
export type Event = keyof typeof events;
/** What each event knows, so a block can't ask for the customer of a fabric. */
export const about: Record<Event, "ORDER" | "CHAT" | "FABRIC" | "DAY"> = { ORDER_NEW: "ORDER", ORDER_READY: "ORDER", ORDER_SENT: "ORDER", ORDER_DELIVERED: "ORDER", ORDER_RETURNED: "ORDER", ORDER_CANCELLED: "ORDER", CHAT_LEFT: "CHAT", CHAT_PERSON: "CHAT", STOCK_BACK: "CHAT", FABRIC_LOW: "FABRIC", EVERY_DAY: "DAY" };
export type Kind = "START" | "IF" | "WAIT" | "ASK" | "SAY" | "PERSON" | "CANCEL" | "NOTE" | "HOOK";
export const outs: Record<Kind, readonly string[]> = { START: ["next"], IF: ["yes", "no"], WAIT: ["next"], ASK: ["yes", "no", "late"], SAY: ["next"], PERSON: ["next"], CANCEL: ["next"], NOTE: ["next"], HOOK: ["next"] };
export const kinds: Record<Kind, { title: string; what: string }> = {
  START: { title: "When", what: "What starts this workflow" }, IF: { title: "If", what: "Goes one way or the other" }, WAIT: { title: "Wait", what: "Minutes, hours or days" }, ASK: { title: "Ask yes or no", what: "Sends a question and waits for the answer" }, SAY: { title: "Send a message", what: "Writes to the customer" },
  PERSON: { title: "Call a person", what: "The agent stops and somebody takes over" }, CANCEL: { title: "Cancel the order", what: "Only before it was sent. The clothes are free again" }, NOTE: { title: "Write a note", what: "Into the history" }, HOOK: { title: "Tell another program", what: "n8n, Make or your own server" },
};
export const fields = {
  total: { title: "Total of the order in €", of: "ORDER", type: "NUMBER" }, pieces: { title: "Pieces in the order", of: "ORDER", type: "NUMBER" }, payment: { title: "Payment", of: "ORDER", type: "PICK", picks: { COD: "At the door", PAID: "Paid already" } }, city: { title: "City", of: "ORDER", type: "TEXT" }, channel: { title: "Where it came from", of: "ORDER", type: "PICK", picks: { WHATSAPP: "WhatsApp", INSTAGRAM: "Instagram", VIBER: "Viber", FACEBOOK: "Facebook", OTHER: "Something else" } },
  status: { title: "Where the order is now", of: "ORDER", type: "PICK", picks: { DRAFT: "Waits", CONFIRMED: "Reserved", PACKED: "Packed", SENT: "On the way", DELIVERED: "Delivered", CANCELLED: "Cancelled", RETURNED: "Came back" } satisfies Record<Status, string> },
  earlier: { title: "Earlier orders of this customer", of: "ORDER", type: "NUMBER" }, refused: { title: "Parcels they didn’t take before", of: "ORDER", type: "NUMBER" }, meters: { title: "Metres left of the fabric", of: "FABRIC", type: "NUMBER" }, drafts: { title: "Orders that wait for sewing", of: "DAY", type: "NUMBER" }, late: { title: "Parcels not paid after two weeks", of: "DAY", type: "NUMBER" },
} as const satisfies Record<string, { title: string; of: string; type: "NUMBER" | "TEXT" | "PICK"; picks?: Record<string, string> }>;
export type Field = keyof typeof fields;
export const compares = { IS: "is", NOT: "is not", MORE: "is more than", LESS: "is less than" } as const;
export type Compare = keyof typeof compares;
export const units = { MINUTES: 60, HOURS: 3600, DAYS: 86_400 } as const;
export type Texts = Partial<Record<Language, string>>;
export type Settings = { event?: Event | undefined; hour?: number | undefined; field?: Field | undefined; compare?: Compare | undefined; value?: string | undefined; amount?: number | undefined; unit?: keyof typeof units | undefined; /** Stops when the customer writes in the meantime. */ stops?: boolean | undefined; text?: Texts | undefined; /** Name of a message that Meta approved. Needed when the customer was silent for a day. */ template?: string | undefined; note?: string | undefined; url?: string | undefined };
export type Node = { id: string; kind: Kind; x: number; y: number; set: Settings };
export type Wire = { from: string; out: string; to: string };
export type Graph = { nodes: Node[]; wires: Wire[] };
export type Facts = Partial<Record<Field | "name" | "order" | "items" | "tracking" | "shop" | "product" | "fabric" | "reason", string>>;
/** The words in curly brackets that a text may use. */
export const slots: Record<"ORDER" | "CHAT" | "FABRIC" | "DAY", string[]> = { ORDER: ["name", "order", "items", "total", "city", "tracking", "shop"], CHAT: ["name", "product", "reason", "shop"], FABRIC: ["fabric", "meters", "shop"], DAY: ["drafts", "late", "shop"] };
const slot = /\{(\w+)\}/g;
export const fill = (text: string, facts: Facts) => text.replace(slot, (whole, name: string) => facts[name as keyof Facts] ?? (name in fields || Object.values(slots).some((list) => list.includes(name)) ? "" : whole)).replace(/[ \t]+([,.!?])/g, "$1").replace(/[ \t]{2,}/g, " ").trim();
export const textIn = (text: Texts | undefined, language: string | null) => text?.[(language ?? "sq") as Language] || text?.sq || text?.en || text?.de || "";
export const startOf = (graph: Graph) => graph.nodes.find(({ kind }) => kind === "START") ?? null;
export const after = (graph: Graph, id: string, out: string) => graph.wires.find((wire) => wire.from === id && wire.out === out)?.to ?? null;
export function isTrue(set: Settings, facts: Facts) {
  const has = facts[set.field!] ?? "", wanted = set.value ?? "", isNumber = fields[set.field!].type === "NUMBER", a = Number(has), b = Number(wanted.replace(",", ".")), same = isNumber ? a === b : has.trim().toLowerCase() === wanted.trim().toLowerCase();
  return set.compare === "IS" ? same : set.compare === "NOT" ? !same : set.compare === "MORE" ? a > b : a < b;
}
export const secondsOf = (set: Settings) => Math.round((set.amount ?? 1) * units[set.unit ?? "HOURS"]);

export type Trouble = { node: string | null; text: string };
/** Everything that has to be repaired before a workflow may be switched on. */
export function check(graph: Graph): Trouble[] {
  const wrong: Trouble[] = [], add = (node: string | null, text: string) => wrong.push({ node, text }), ids = new Set(graph.nodes.map(({ id }) => id)), starts = graph.nodes.filter(({ kind }) => kind === "START"), event = starts[0]?.set.event;
  if (ids.size !== graph.nodes.length) add(null, "Two blocks have the same name.");
  if (starts.length !== 1) { add(null, starts.length ? "Only one block can start it." : "It needs a block that starts it."); return wrong; }
  if (!event) { add(starts[0]!.id, "Choose what starts it."); return wrong; }
  if (event === "EVERY_DAY" && !(Number.isInteger(starts[0]!.set.hour) && starts[0]!.set.hour! >= 0 && starts[0]!.set.hour! < 24)) add(starts[0]!.id, "Choose the hour.");
  if (!after(graph, starts[0]!.id, "next")) add(starts[0]!.id, "Nothing happens after the start.");
  for (const wire of graph.wires) { const from = graph.nodes.find(({ id }) => id === wire.from); if (!from || !ids.has(wire.to) || !outs[from.kind].includes(wire.out)) add(null, "A line leads nowhere."); if (graph.nodes.find(({ id }) => id === wire.to)?.kind === "START") add(wire.to, "Nothing can lead back to the start."); }
  if (new Set(graph.wires.map(({ from, out }) => `${from} ${out}`)).size !== graph.wires.length) add(null, "Two lines leave the same point.");
  // A circle would write to a customer for ever.
  const state = new Map<string, "OPEN" | "DONE">(), walk = (id: string): boolean => { if (state.get(id) === "DONE") return false; if (state.get(id) === "OPEN") return true; state.set(id, "OPEN"); const round = graph.wires.filter((wire) => wire.from === id).some((wire) => walk(wire.to)); state.set(id, "DONE"); return round; };
  if (walk(starts[0]!.id)) add(null, "It goes round in a circle and would never end."); const reached = new Set(state.keys()), topic = about[event];
  for (const { id, kind, set } of graph.nodes) {
    if (!reached.has(id)) { if (kind !== "START") add(id, "No line leads to this block."); continue; }
    if (kind === "IF") { if (!set.field || !set.compare || !(set.value ?? "").trim()) add(id, "Choose what to compare."); else if (fields[set.field].of !== topic) add(id, `“${fields[set.field].title}” isn’t known here.`); else if (fields[set.field].type === "NUMBER" && !Number.isFinite(Number(set.value!.replace(",", ".")))) add(id, "Write a number to compare with."); else if (fields[set.field].type !== "NUMBER" && (set.compare === "MORE" || set.compare === "LESS")) add(id, "Only numbers can be more or less."); }
    if (kind === "WAIT" || kind === "ASK") { const seconds = secondsOf(set); if (!(set.amount! > 0) || seconds > 30 * units.DAYS) add(id, "Wait between one minute and 30 days."); }
    if (kind === "SAY" || kind === "ASK") { const all = Object.values(set.text ?? {}).join(" ").trim(); if (!all) add(id, "Write the message."); for (const [, name] of all.matchAll(slot)) if (!slots[topic].includes(name!)) add(id, `{${name}} isn’t known here.`); if (topic === "FABRIC" || topic === "DAY") add(id, "There is no customer to write to here."); }
    if (kind === "PERSON" && topic !== "ORDER" && topic !== "CHAT") add(id, "There is no chat here."); if (kind === "CANCEL" && topic !== "ORDER") add(id, "There is no order here.");
    if (kind === "NOTE" && !(set.note ?? "").trim()) add(id, "Write the note.");
    if (kind === "HOOK" && !/^https:\/\/[^\s/]+\.[^\s/]+/.test(set.url ?? "")) add(id, "Write an address that begins with https://.");
  }
  return wrong;
}

export type Tried = { node: string; kind: Kind; text: string };
/** Walks through a workflow without doing anything. `replies` are the answers to the questions, "late" when nobody answers. */
export function tryOut(graph: Graph, facts: Facts, language: Language, replies: Record<string, string> = {}): { steps: Tried[]; asks: string | null } {
  const steps: Tried[] = []; let at = startOf(graph)?.id ?? null;
  while (at && steps.length < 60) {
    const node = graph.nodes.find(({ id }) => id === at); if (!node) break; const { kind, set } = node; let out = "next", text = "";
    if (kind === "START") text = set.event ? events[set.event] : ""; if (kind === "IF") { const right = isTrue(set, facts); out = right ? "yes" : "no"; text = `${fields[set.field!].title} is ${facts[set.field!] || "empty"}: ${out}`; }
    if (kind === "WAIT") text = `Waits ${set.amount} ${set.unit?.toLowerCase()}`; if (kind === "SAY" || kind === "ASK") text = fill(textIn(set.text, language), facts); if (kind === "PERSON") text = "Calls a person"; if (kind === "CANCEL") text = "Cancels the order"; if (kind === "NOTE") text = fill(set.note ?? "", facts); if (kind === "HOOK") text = `Tells ${set.url}`;
    steps.push({ node: node.id, kind, text }); if (kind === "ASK") { const reply = replies[node.id]; if (!reply) return { steps, asks: node.id }; out = reply; }
    at = after(graph, node.id, out);
  }
  return { steps, asks: null };
}
/** Something to try it with. */
export const sampleFacts: Facts = { name: "Arta", order: "502", items: "Luna dress, M", total: "47.50", pieces: "1", payment: "COD", city: "Prizren", channel: "WHATSAPP", status: "CONFIRMED", earlier: "2", refused: "1", tracking: "EX40123", product: "Luna dress, M", reason: "Asked for a person", fabric: "Viscose crepe, red", meters: "6.4", drafts: "4", late: "2" };

const node = (id: string, kind: Kind, x: number, y: number, set: Settings): Node => ({ id, kind, x, y, set }), wire = (from: string, to: string, out = "next"): Wire => ({ from, out, to });
export type Recipe = { key: string; name: string; why: string; graph: Graph };
/** Ready workflows. Every shop can copy one, change it and switch it on. */
export const recipes: Recipe[] = [
  { key: "left", name: "Remind about an open order", why: "Many people stop at the address. One friendly message brings some of them back.", graph: { nodes: [node("a", "START", 0, 0, { event: "CHAT_LEFT" }), node("b", "WAIT", 0, 150, { amount: 3, unit: "HOURS", stops: true }), node("c", "SAY", 0, 300, { text: { sq: "Përshëndetje {name}! Porosia për {product} është ende e hapur. A ta vazhdojmë? Vetëm shkruani këtu.", en: "Hello {name}! Your order for {product} is still open. Shall we go on? Just write here.", de: "Hallo {name}! Ihre Bestellung für {product} ist noch offen. Sollen wir weitermachen? Schreiben Sie einfach hier." } })], wires: [wire("a", "b"), wire("b", "c")] } },
  { key: "sure", name: "Ask again before a risky parcel", why: "A parcel that nobody takes costs the way there and back. People who refused one before are asked first.", graph: { nodes: [node("a", "START", 160, 0, { event: "ORDER_NEW" }), node("b", "IF", 160, 150, { field: "refused", compare: "MORE", value: "0" }), node("c", "ASK", 0, 320, { amount: 24, unit: "HOURS", text: { sq: "Përshëndetje {name}, a mund t’ju dërgojmë porosinë {order} ({items}, {total} €)? Shkruani PO ose JO.", en: "Hello {name}, may we send order {order} ({items}, {total} €)? Please write YES or NO.", de: "Hallo {name}, dürfen wir Bestellung {order} ({items}, {total} €) schicken? Bitte JA oder NEIN schreiben." } }), node("d", "NOTE", -180, 520, { note: "{name} said yes to the parcel" }), node("e", "CANCEL", 60, 520, {}), node("f", "PERSON", 300, 520, {})], wires: [wire("a", "b"), wire("b", "c", "yes"), wire("c", "d", "yes"), wire("c", "e", "no"), wire("c", "f", "late")] } },
  { key: "sent", name: "Say that the parcel is on the way", why: "Nobody has to ask where the parcel is.", graph: { nodes: [node("a", "START", 0, 0, { event: "ORDER_SENT" }), node("b", "SAY", 0, 150, { template: "", text: { sq: "{name}, porosia {order} u nis sot për {city}. Numri i pakos: {tracking}. Bëni gati {total} €, nëse paguani në derë.", en: "{name}, order {order} is on its way to {city}. Tracking number: {tracking}. Please have {total} € ready if you pay at the door.", de: "{name}, Bestellung {order} ist unterwegs nach {city}. Sendungsnummer: {tracking}. Bitte halten Sie {total} € bereit, wenn Sie an der Tür bezahlen." } })], wires: [wire("a", "b")] } },
  { key: "fits", name: "Ask whether it fits", why: "A small problem is solved before it becomes a return, and the size advice gets better.", graph: { nodes: [node("a", "START", 100, 0, { event: "ORDER_DELIVERED" }), node("b", "WAIT", 100, 150, { amount: 2, unit: "DAYS" }), node("c", "ASK", 100, 300, { amount: 3, unit: "DAYS", text: { sq: "Përshëndetje {name}! A ju rri mirë {items}? Shkruani PO ose JO.", en: "Hello {name}! Does the {items} fit well? Please write YES or NO.", de: "Hallo {name}! Passt {items} gut? Bitte JA oder NEIN schreiben." } }), node("d", "SAY", -80, 500, { text: { sq: "Na vjen mirë! Faleminderit dhe mbajeni me shëndet.", en: "That’s great to hear! Thank you, and enjoy it.", de: "Das freut uns! Danke und viel Freude damit." } }), node("e", "PERSON", 220, 500, {})], wires: [wire("a", "b"), wire("b", "c"), wire("c", "d", "yes"), wire("c", "e", "no")] } },
  { key: "back", name: "Write when a size is back", why: "People who asked for a sold-out size hear about it first, the oldest first.", graph: { nodes: [node("a", "START", 0, 0, { event: "STOCK_BACK" }), node("b", "SAY", 0, 150, { text: { sq: "{name}, {product} erdhi përsëri! Nëse e doni, shkruani “po, e dua” dhe e shënoj porosinë.", en: "{name}, {product} is back! If you want it, write “yes, I want it” and I’ll place the order.", de: "{name}, {product} ist wieder da! Wenn Sie es möchten, schreiben Sie „ja, ich möchte es“." } })], wires: [wire("a", "b")] } },
  { key: "fabric", name: "Fabric runs out", why: "After each cut it looks at what is left, and tells your n8n when it is time to order.", graph: { nodes: [node("a", "START", 0, 0, { event: "FABRIC_LOW" }), node("b", "IF", 0, 150, { field: "meters", compare: "LESS", value: "10" }), node("c", "NOTE", 0, 320, { note: "Only {meters} m of {fabric} are left. Time to order." })], wires: [wire("a", "b"), wire("b", "c", "yes")] } },
];
