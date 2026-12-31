import type { Reason } from "../loom/fit";
import type { Status } from "../loom/flow";
import { piecesOf } from "../loom/job";
import { inRows, nest, type Layout } from "../loom/nest";
import type { Pattern } from "../loom/patterns";
import type { Care } from "../loom/texts";
import { colorIn } from "../loom/reply";
import { colorOf, type Language } from "../loom/words";
import { catalogue } from "../loom/catalogue";

/** Ninety made-up days of a small textile shop. Everything happens in the right order, so the stock always adds up. */
type Good = { pattern: Pattern; price: string; material: string; often: number; notes: Record<Language, string>; care: Care[] };
const more: Record<string, Good> = {
  luna: { pattern: "DRESS", price: "45.00", material: "Viscose crepe", often: 9, care: ["WASH_30", "NO_DRYER", "IRON_LOW"], notes: { sq: "Fustan midi me mëngë të shkurta dhe qafë të rrumbullakët. Bie lehtë dhe nuk rrudhoset shumë.", en: "A midi dress with short sleeves and a round neck. It falls softly and hardly creases.", de: "Ein Midikleid mit kurzen Ärmeln und rundem Ausschnitt. Es fällt weich und knittert kaum." } },
  vera: { pattern: "DRESS", price: "52.00", material: "Viscose crepe", often: 6, care: ["WASH_30", "NO_DRYER", "IRON_LOW"], notes: { sq: "Fustan me mbështjellje dhe rrip në bel.", en: "A wrap dress with a belt at the waist.", de: "Ein Wickelkleid mit Gürtel in der Taille." } },
  mira: { pattern: "SHIRT", price: "34.00", material: "Cotton poplin", often: 6, care: ["WASH_40", "IRON"], notes: { sq: "Këmishë klasike nga pambuku, me jakë dhe kopsa.", en: "A classic cotton shirt with a collar and buttons.", de: "Ein klassisches Baumwollhemd mit Kragen und Knöpfen." } },
  nora: { pattern: "BLOUSE", price: "29.50", material: "Viscose crepe", often: 7, care: ["WASH_30", "NO_DRYER", "IRON_LOW"], notes: { sq: "Bluzë e lehtë me mëngë të gjata tre të katërtat.", en: "A light blouse with three-quarter sleeves.", de: "Eine leichte Bluse mit Dreiviertelärmeln." } },
  lea: { pattern: "SKIRT", price: "27.00", material: "Linen blend", often: 4, care: ["WASH_30", "IRON"], notes: { sq: "Fund midi në formë A nga përzierje liri.", en: "An A-line midi skirt from a linen blend.", de: "Ein ausgestellter Midirock aus einer Leinenmischung." } },
  teo: { pattern: "TROUSERS", price: "39.00", material: "Linen blend", often: 5, care: ["WASH_30", "IRON"], notes: { sq: "Pantallona të drejta me bel të lartë.", en: "Straight trousers with a high waist.", de: "Gerade Hose mit hoher Taille." } },
  dita: { pattern: "JACKET", price: "68.00", material: "Cotton twill", often: 3, care: ["WASH_30", "NO_BLEACH", "IRON"], notes: { sq: "Xhaketë e shkurtër për ditë me erë.", en: "A short jacket for windy days.", de: "Eine kurze Jacke für windige Tage." } },
  fole: { pattern: "CUSHION", price: "14.00", material: "Cotton twill", often: 4, care: ["WASH_40", "IRON"], notes: { sq: "Këllëf jastëku me hapje në pjesën e pasme.", en: "A cushion cover that opens at the back.", de: "Ein Kissenbezug mit Hotelverschluss." } },
};
export const goods = catalogue.map((one) => ({ ...one, ...more[one.id]! }));
const cloth: Record<string, { width: number; composition: string; price: string }> = { "Viscose crepe": { width: 145, composition: "100% viscose", price: "6.40" }, "Cotton poplin": { width: 150, composition: "97% cotton, 3% elastane", price: "5.20" }, "Linen blend": { width: 140, composition: "55% linen, 45% cotton", price: "8.90" }, "Cotton twill": { width: 150, composition: "100% cotton", price: "7.60" } };
export const fabrics = [...new Set(goods.flatMap((one) => one.colors.map((color) => `${one.material}|${color}`)))].map((key) => { const [name, color] = key.split("|") as [string, string]; return { name, color, hex: colorOf(color)!.hex, ...cloth[name]! }; });
export const variants = goods.flatMap((one, product) => one.colors.flatMap((color) => one.sizes.map((size) => ({ product, color, size, fabric: fabrics.findIndex((cloth) => cloth.name === one.material && cloth.color === color), sku: `${one.id}-${color.slice(0, 4)}-${size}`.toUpperCase() }))));

const day = 86_400_000, hour = 3_600_000;
const first = ["Arta", "Blerim", "Dafina", "Erion", "Fjolla", "Gent", "Hana", "Ilir", "Jeta", "Kaltrina", "Liri", "Mentor", "Nora", "Orges", "Petrit", "Rina", "Shpend", "Teuta", "Uran", "Vesa", "Zana", "Anna", "Jonas", "Clara"], last = ["Shembull", "Demo", "Provë", "Testi"];
const towns = ["Prishtina", "Prishtina", "Prishtina", "Prizren", "Prizren", "Peja", "Gjakova", "Ferizaj", "Gjilan", "Mitrovica", "Tirana", "Vushtrri", "Podujeva"];
export const people = Array.from({ length: 96 }, (_, index) => ({ name: `${first[index % first.length]!} ${last[Math.floor(index / first.length)]!}`, phone: `+38344000${String(100 + index)}`, city: towns[(index * 7) % towns.length]!, street: `rruga Shembull ${1 + ((index * 13) % 80)}` }));
const plural: Record<string, string> = { luna: "fustanin Luna", vera: "fustanin Vera", mira: "këmishën Mira", nora: "bluzën Nora", lea: "fundin Lea", teo: "pantallonat Teo", dita: "xhaketën Dita", fole: "këllëfin Fole" };

export type Order = { person: number; channel: string; payment: "COD" | "PAID"; status: Status; at: number; packedAt: number | null; sentAt: number | null; endAt: number | null; items: { variant: number; quantity: number; reason: Reason | null }[]; settled: number | null; text: string };
export type Cut = { fabric: number; at: number; cutAt: number | null; sewnAt: number | null; items: { variant: number; quantity: number }[]; layout: Layout; rows: number };
export type Move = { variant: number; kind: string; onHand: number; reserved: number; order?: number; cut?: number; at: number; reason?: string };
type Story = { orders: Order[]; cuts: Cut[]; moves: Move[]; statements: number[] };
const pause = () => new Promise((resolve) => setTimeout(resolve, 5));
let story: Promise<Story> | null = null;
/** All times are milliseconds before now. The layouts take a moment, so the story is written once and then kept. */
export const tell = () => (story ??= write().catch((error: unknown) => { story = null; throw error; }));
async function write(): Promise<Story> {
  let seed = 20; const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }, pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!, between = (least: number, most: number) => least + random() * (most - least);
  const orders: Order[] = [], cuts: Cut[] = [], moves: Move[] = [], hand = variants.map(() => 0), held = variants.map(() => 0), sold = variants.map(() => 0);
  const move = (one: Move) => { hand[one.variant]! += one.onHand; held[one.variant]! += one.reserved; if (one.kind === "SOLD") sold[one.variant]!++; moves.push(one); };
  const sizeWeight = (size: string) => ({ XS: 0.5, S: 1, M: 1.6, L: 1.3, XL: 0.7, "36": 0.7, "38": 1.2, "40": 1.5, "42": 1.1, "44": 0.6, "45": 1.3, "60": 0.8 })[size] ?? 1;
  variants.forEach((one, variant) => move({ variant, kind: "COUNTED", onHand: Math.round(3 + goods[one.product]!.often * 0.5 * sizeWeight(one.size) * 1.2), reserved: 0, at: 92 * day, reason: "First count" }));
  let now = 0; const todo: { at: number; run: () => void }[] = [], later = (at: number, run: () => void) => { if (at > 0) todo.push({ at, run }); };
  const wish = (fits: (variant: number) => boolean) => { const list = variants.map((_, index) => index).filter(fits), weight = (index: number) => goods[variants[index]!.product]!.often * sizeWeight(variants[index]!.size), all = list.reduce((sum, index) => sum + weight(index), 0); let at = random() * all; for (const index of list) { at -= weight(index); if (at <= 0) return index; } return list.at(-1)!; };
  const free = (variant: number) => hand[variant]! - held[variant]!;
  const start = (at: number, end?: Status) => {
    const items: Order["items"] = []; for (let count = random() < 0.68 ? 1 : random() < 0.8 ? 2 : 3; count > 0; count--) { const variant = wish((one) => free(one) > 0 && !items.some((item) => item.variant === one)); items.push({ variant, quantity: variants[variant]!.size === "45" || variants[variant]!.size === "60" ? Math.min(free(variant), 2) : 1, reason: null }); }
    const order = orders.length, person = random() < 0.3 && order > 20 ? orders[Math.floor(random() * order)]!.person : order % people.length, one: Order = { person, channel: pick(["INSTAGRAM", "INSTAGRAM", "INSTAGRAM", "WHATSAPP", "WHATSAPP", "VIBER", "FACEBOOK"]), payment: random() < 0.92 ? "COD" : "PAID", status: "CONFIRMED", at, packedAt: null, sentAt: null, endAt: null, items, settled: null, text: "" };
    const who = people[person]!; one.text = `${pick(["Përshëndetje", "Mirëdita", "Tung", "Hej"])}, ${pick(["e dua", "dua ta porosis", "a mund ta porosis"])} ${items.map((item) => { const has = variants[item.variant]!; return `${item.quantity > 1 ? `${item.quantity} copë ` : ""}${plural[goods[has.product]!.id]!} ${colorIn("sq", has.color)} ${has.size}`; }).join(" dhe ")}. ${who.name}, ${who.street}, ${who.city}, ${who.phone.replace("+383", "0")}`;
    orders.push(one); for (const item of items) move({ variant: item.variant, kind: "RESERVED", onHand: 0, reserved: item.quantity, order, at });
    if (end === "CONFIRMED") return;
    if (random() < 0.035) { later(at - between(2, 20) * hour, () => { one.status = "CANCELLED"; one.endAt = now; for (const item of items) move({ variant: item.variant, kind: "RELEASED", onHand: 0, reserved: -item.quantity, order, at: now, reason: "Changed their mind" }); }); return; }
    const packed = at - between(3, 20) * hour, sent = packed - between(1, 9) * hour, done = sent - between(20, 70) * hour;
    later(packed, () => { one.status = "PACKED"; one.packedAt = packed; });
    if (end === "PACKED") return;
    later(sent, () => { one.status = "SENT"; one.sentAt = sent; for (const item of items) move({ variant: item.variant, kind: "SOLD", onHand: -item.quantity, reserved: -item.quantity, order, at: sent }); });
    // The Vera dress is made a little too small, and that shows in what comes back.
    const isVera = items.some((item) => goods[variants[item.variant]!.product]!.id === "vera"), isBack = random() < (isVera ? 0.34 : 0.07);
    later(done, () => { one.status = "DELIVERED"; one.endAt = done; });
    if (isBack) { const isRefused = !isVera && random() < 0.45, back = isRefused ? done - 24 * hour : done - between(40, 120) * hour; later(back, () => { one.status = "RETURNED"; one.endAt = back; for (const item of items) { item.reason = isRefused ? "REFUSED" : isVera ? (random() < 0.85 ? "SMALL" : "CHANGED") : pick<Reason>(["LARGE", "SMALL", "COLOR", "CHANGED", "QUALITY"]); if (item.reason !== "QUALITY") move({ variant: item.variant, kind: "RETURNED", onHand: item.quantity, reserved: 0, order, at: back, reason: item.reason }); } }); }
  };
  // More orders every month, and more in the evening.
  for (let ago = 90; ago > 1; ago--) for (let count = Math.round(2.1 + (90 - ago) / 38 + random() * 2); count > 0; count--) { const at = ago * day - between(9, 23) * hour; if (at > 0) todo.push({ at, run: () => start(at) }); }
  for (const [hours, end] of [[22, "PACKED"], [20, "PACKED"], [17, "PACKED"], [13, "CONFIRMED"], [11, "CONFIRMED"], [7, "CONFIRMED"], [5, "CONFIRMED"], [3, "CONFIRMED"]] as const) todo.push({ at: hours * hour, run: () => start(hours * hour, end) });
  // Every few days the fabric with the emptiest shelf is cut.
  const planned: Omit<Cut, "layout" | "rows">[] = [], cut = (at: number, isOpen: boolean, wanted?: number) => {
    const need = fabrics.map((_, fabric) => ({ fabric, list: variants.map((one, variant) => ({ variant, one })).filter(({ one, variant }) => one.fabric === fabric && free(variant) <= 3).sort((a, b) => free(a.variant) - free(b.variant)) })).sort((a, b) => b.list.length - a.list.length), chosen = wanted === undefined ? need.find(({ fabric }) => !planned.slice(-3).some((one) => one.fabric === fabric)) ?? need[0]! : need.find(({ fabric }) => fabric === wanted)!, items = chosen.list.slice(0, 5).map(({ variant }) => ({ variant, quantity: free(variant) <= 1 ? 3 : 2 }));
    if (items.length === 0) return; const index = planned.length, one = { fabric: chosen.fabric, at, cutAt: at - 4 * hour, sewnAt: isOpen ? null : at - 52 * hour, items }; planned.push(one);
    if (!isOpen) later(one.sewnAt!, () => { for (const item of items) move({ variant: item.variant, kind: "SEWN", onHand: item.quantity, reserved: 0, cut: index, at: one.sewnAt! }); });
  };
  for (let ago = 80; ago > 4; ago -= 5) todo.push({ at: ago * day - 9 * hour, run: () => cut(ago * day - 9 * hour, false) });
  todo.push({ at: 1.2 * day, run: () => cut(1.2 * day, true) });
  while (todo.length > 0) { let next = 0; for (let index = 1; index < todo.length; index++) if (todo[index]!.at > todo[next]!.at) next = index; const [one] = todo.splice(next, 1); now = one!.at; one!.run(); }
  // The red Luna dress was in a post yesterday: M and L are sold out now, and four people wait for them.
  const luna = (color: string, size: string) => variants.findIndex((one) => goods[one.product]!.id === "luna" && one.color === color && one.size === size);
  for (const variant of [luna("red", "M"), luna("red", "L")]) { const many = free(variant); if (many > 0) move({ variant, kind: "COUNTED", onHand: -many, reserved: 0, at: 2.4 * hour, reason: "Sold at the market" }); }
  [["M", 2.2], ["M", 1.9], ["L", 1.5], ["M", 0.8]].forEach(([size, hours], index) => { const variant = luna("red", size as string), who = people[70 + index]!; orders.push({ person: 70 + index, channel: "INSTAGRAM", payment: "COD", status: "DRAFT", at: (hours as number) * hour, packedAt: null, sentAt: null, endAt: null, items: [{ variant, quantity: 1, reason: null }], settled: null, text: `E dua fustanin Luna të kuq ${size as string}! ${who.name}, ${who.street}, ${who.city}, ${who.phone.replace("+383", "0")}` }); });
  // The courier pays once a week for what was delivered until then.
  const statements: number[] = []; for (let ago = 80; ago > 4; ago -= 7) { const index = statements.length; let count = 0; for (const one of orders) if (one.settled === null && one.payment === "COD" && one.status === "DELIVERED" && one.endAt! > (ago + 1) * day) { one.settled = index; count++; } if (count > 0) statements.push(ago * day); }
  for (const one of planned) {
    const pieces = piecesOf(one.items.map((item) => { const has = variants[item.variant]!, good = goods[has.product]!; return { name: good.name, pattern: good.pattern, size: has.size, quantity: item.quantity }; })), width = fabrics[one.fabric]!.width;
    cuts.push({ ...one, layout: nest(pieces, width, 6)!, rows: inRows(pieces, width) }); await pause();
  }
  return { orders, cuts, moves: moves.sort((a, b) => b.at - a.at), statements };
}
