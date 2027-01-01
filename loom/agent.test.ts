import { expect, test } from "vitest";
import { afterOrder, answer, fresh, yesOrNo, type Shop, type State } from "./agent";
import { check, fill, isTrue, recipes, sampleFacts, tryOut } from "./flows";
import { goods } from "./goods";
import { sizeTable } from "./patterns";

/** The shelf of the made-up shop. The red Luna dress in M is sold out. */
const shop = (more: Partial<Shop> = {}): Shop => ({ goods: goods.map((one) => ({ id: one.id, name: one.name, price: one.price, words: one.words, sizes: one.sizes, colors: one.colors, measures: sizeTable, fit: one.id === "vera" ? "SMALL" : "TRUE", photoId: one.id === "luna" ? "photo" : null, about: one.notes, made: { sq: "100% viskozë", en: "100% viscose", de: "100% Viskose" }, variants: one.colors.flatMap((color) => one.sizes.map((size) => ({ id: `${one.id}-${color}-${size}`, color, size, free: one.id === "luna" && color === "red" && size === "M" ? 0 : 3 }))) })), lessons: [{ id: "1", asks: ["orari", "opening hours"], says: { sq: "9–18.", en: "9 to 18." } }], shipping: "2.50", name: "Example Atelier", soldOut: "TELL", most: 10, days: "1–3", canTell: true, orders: [], ...more });
const order = { id: "o1", number: 480, total: "47.50", tracking: "EX9", things: "Luna dress, M" };
/** Lets a customer talk and returns the last turn, the orders and everything that was said. */
function talk(messages: string[], more: Partial<Shop> = {}, phone: string | null = "+38344111222") {
  let state: State = fresh(phone); const placed: string[] = [], all: string[] = []; let turn!: ReturnType<typeof answer>;
  for (const text of messages) { turn = answer(state, text, shop(more)); if (turn.action?.kind === "ORDER") { placed.push(...turn.action.items.map(({ variantId, quantity }) => `${quantity} ${variantId}`), Object.values(turn.action.customer).join(", ")); const kept = turn.action; turn = { ...afterOrder(turn, { number: 502, isConfirmed: true }), action: kept }; } state = turn.state; all.push(...turn.says.map((one) => one.text)); }
  return { turn, placed, all, last: all.at(-1)! };
}
test.each<[string, string[], string[]]>([
  ["step by step", ["tung", "a keni fustan te zi", "luna", "M", "arta testi, prizren, rruga test 5", "po"], ["1 luna-black-M", "Arta Testi, +38344111222, Prizren, rruga test 5"]],
  ["size from the body, then another one", ["dua fustanin vera teget, gjoksin 94 belin 76", "Dren Testi Peja rr Test 4", "e di qka, me mir XL", "po ok e konfirmoj"], ["1 vera-navy-XL", "Dren Testi, +38344111222, Peja, rr Test 4"]],
  ["a question first", ["Hi, do you have the Mira shirt in white?", "yes, L please", "John Sample, Prishtina, Test street 5", "yes"], ["1 mira-white-L", "John Sample, +38344111222, Prishtina, Test street 5"]],
  ["two things, one after the other", ["Hallo, ich möchte 2 Teo Hosen in beige Größe 40", "und noch eine Nora Bluse in creme S", "Anna Muster, Wien, Musterstraße 5", "ja"], ["2 teo-beige-40", "1 nora-cream-S", "Anna Muster, +38344111222, Vienna, Musterstraße 5"]],
  ["one is taken out", ["dua luna te zeze M dhe nora roze S", "hiqe noren", "Arta Testi, Gjilan, rruga A 3", "po"], ["1 luna-black-M", "Arta Testi, +38344111222, Gjilan, rruga A 3"]],
  ["questions in between", ["a keni foto te luna", "prej cfare materiali eshte", "ok e dua te zeze S", "sa kushton posta?", "Ana Testi, Peja, rruga Test 1", "po"], ["1 luna-black-S", "Ana Testi, +38344111222, Peja, rruga Test 1"]],
  ["small letters, one fact each", ["a e keni Luna te zeze XL?", "po", "besa krasniqi", "ferizaj, te shkolla e vjeter", "po"], ["1 luna-black-XL", "Besa Krasniqi, +38344111222, Ferizaj, te shkolla e vjeter"]],
  ["in English, the colour later", ["how much is the vera dress", "do you have it in rust M?", "great, order it", "Tom Test", "Vienna, Teststreet 4", "yes please"], ["1 vera-rust-M", "Tom Test, +38344111222, Vienna, Teststreet 4"]],
  ["dialect", ["qkemi a munesh me ma nis ni luna t'zeze L", "Driton Prova 045 222 111 Mitrovice, rr e Shembullit 9", "ani"], ["1 luna-black-L", "Driton Prova, +38345222111, Mitrovica, rr e Shembullit 9"]],
  ["another number", ["dua 2 jasteka ndryshk 45", "jo, bone 3", "Ana Testi Lipjan rruga Test 3", "po"], ["3 fole-rust-45", "Ana Testi, +38344111222, Lipjan, rruga Test 3"]],
  ["one more at the very end", ["sa kushton fundi lea", "e zeze M e dua", "Ana Testi, Peja, rruga Test 1", "prit", "e di qka ma bon me qit edhe ni nora krem M", "po"], ["1 lea-black-M", "1 nora-cream-M", "Ana Testi, +38344111222, Peja, rruga Test 1"]],
])("places the order: %s", (_, messages, wanted) => expect(talk(messages).placed).toEqual(wanted));

test.each(["dua te flas me nje person", "a mund te flas me dike", "Ich möchte eine Person sprechen", "can I talk to a real person?", "jeni njerez apo robot, dua person"])("calls a person: %s", (text) => expect(talk([text]).turn.action?.kind).toBe("PERSON"));
test("a photo and an order in one message", () => {
  const { turn, all } = talk(["Dua fustanin Luna te zi, gjoksin 94, belin 76, a keni foto?"]);
  expect(turn.says[0]!.photoId).toBe("photo"); expect(turn.state.items).toMatchObject([{ product: "luna", color: "black", size: "M" }]); expect(all.at(-1)).toContain("adres");
  expect(talk(["dua nje foto te Luna te zeze"]).turn.state.items).toEqual([]);
});
test("says what is true, and nothing else", () => {
  expect(talk(["Hej, sa kushton Luna?"]).last).toContain("45.00 €"); expect(talk(["Hej, sa kushton Luna?"]).last).not.toMatch(/kuqe: XS, S, M/);
  const sold = talk(["dua luna te kuqe M", "po"]); expect(sold.all[0]).toContain("shitur e gjitha"); expect(sold.turn.action).toEqual({ kind: "TELL", variantId: "luna-red-M" }); expect(talk(["dua luna te kuqe M"], { canTell: false }).last).not.toContain("t’ju shkruajmë");
  expect(talk(["dua luna te kuqe M", "Ana Testi, Peja, rruga Test 1", "po"], { soldOut: "SEW" }).placed[0]).toBe("1 luna-red-M"); expect(talk(["sa ditë zgjat dërgesa?"]).last).toContain("1–3"); expect(talk(["sa ditë zgjat dërgesa?"], { days: null }).turn.action).toMatchObject({ kind: "PERSON" });
  expect(talk(["sa jeni hapur? orari?"]).last).toContain("9–18."); expect(talk(["a keni foto te luna"]).turn.says[0]!.photoId).toBe("photo"); expect(talk(["a keni foto te vera"]).turn.action).toMatchObject({ kind: "PERSON" });
});
test("gives to a person what isn’t for a machine", () => {
  for (const text of ["pako ka ardhur e demtuar", "I got the wrong dress", "dua te flas me nje njeri", "can I talk to a real person", "a me jep zbritje", "dua 40 fustana luna te zeza M", "das Kleid ist kaputt", "A bani dergesa ne Shqiperi?", "hello do you do wholesale? 200 pieces"]) expect(talk([text]).turn.action, text).toMatchObject({ kind: "PERSON" });
  expect(talk(["asdf qwer"]).turn.action).toBeNull(); expect(talk(["asdf qwer", "zzz trr"]).turn.action).toMatchObject({ kind: "PERSON" }); expect(talk(["John Sample, Prishtina, Test street 5"]).turn.intent).not.toBe("ANGRY");
});
test("knows the parcel, cancels and takes back", () => {
  expect(talk(["ku eshte porosia ime"], { orders: [{ ...order, status: "SENT" }] }).last).toContain("EX9"); expect(talk(["where is my order"]).turn.action).toMatchObject({ kind: "PERSON" });
  expect(talk(["dua ta anuloj porosine", "po"], { orders: [{ ...order, status: "CONFIRMED" }] }).turn.action).toEqual({ kind: "CANCEL", orderId: "o1" }); expect(talk(["dua ta anuloj porosine", "jo"], { orders: [{ ...order, status: "CONFIRMED" }] }).turn.action).toBeNull(); expect(talk(["cancel my order"], { orders: [{ ...order, status: "SENT" }] }).turn.action).toMatchObject({ kind: "PERSON" });
  expect(talk(["a mund ta kthej fustanin", "me doli i vogel"], { orders: [{ ...order, status: "DELIVERED" }] }).turn.action).toEqual({ kind: "RETURN", orderId: "o1", number: 480 });
});
test("understands the same question in many words", () => {
  for (const text of ["porosia qka ka bo", "a u nis pakoja?", "where is my order", "wo ist mein Paket"]) expect(talk([text], { orders: [{ ...order, status: "SENT" }] }).turn.intent, text).toBe("WHERE"); expect(talk(["I'd like to send the dress back, too small"], { orders: [{ ...order, status: "DELIVERED" }] }).turn.intent).toBe("RETURN");
  expect(talk(["a jeni robot"]).last).toContain("asistent automatik"); expect(talk(["cilen madhesi me rekomandoni per vera? jam 92 gjoks 74 bel"]).last).toContain("rekomandojmë M"); expect(talk(["Teo 38 të zeza i keni?", "nuk i du hiq"]).turn.state.items).toEqual([]); expect(talk(["dua mira te bardhe S", "sa vjen krejt me poste?"]).last).toContain("36.50 €");
});
test("an order is never placed without a yes", () => {
  for (const text of ["sa ben gjithsej?", "a vjen neser", "hmm", "M", "ok por ne L", "jo"]) expect(talk(["dua luna te zeze M, Ana Testi, Peja, rruga Test 1", text]).placed, text).toEqual([]);
  expect([yesOrNo("po"), yesOrNo("Jo, faleminderit"), yesOrNo("👍"), yesOrNo("po sa kushton kjo tjetra qe e keni ne foto"), yesOrNo("nesër")]).toEqual(["YES", "NO", "YES", null, null]);
});
test("workflows are checked and can be tried", () => {
  for (const { graph, key } of recipes) expect(check(graph), key).toEqual([]); const sure = recipes.find(({ key }) => key === "sure")!.graph;
  expect(tryOut(sure, sampleFacts, "sq").asks).toBe("c"); expect(tryOut(sure, sampleFacts, "sq", { c: "no" }).steps.at(-1)).toMatchObject({ kind: "CANCEL" }); expect(tryOut(sure, { ...sampleFacts, refused: "0" }, "sq").steps).toHaveLength(2); expect(tryOut(sure, sampleFacts, "de").steps.at(-1)!.text).toContain("Bestellung 502");
  const wrong = (graph: Parameters<typeof check>[0]) => check(graph).map(({ text }) => text).join(" "); expect(wrong({ nodes: [], wires: [] })).toContain("starts"); expect(wrong({ ...sure, wires: [...sure.wires, { from: "d", out: "next", to: "b" }] })).toContain("circle"); expect(wrong({ nodes: [{ id: "a", kind: "START", x: 0, y: 0, set: { event: "FABRIC_LOW" } }, { id: "b", kind: "SAY", x: 0, y: 0, set: { text: { sq: "{order}" } } }], wires: [{ from: "a", out: "next", to: "b" }] })).toMatch(/isn’t known here.*no customer/);
  expect(fill("{name} , {city}!", { name: "Ana" })).toBe("Ana,!"); expect(isTrue({ field: "total", compare: "MORE", value: "47,40" }, sampleFacts)).toBe(true); expect(isTrue({ field: "city", compare: "IS", value: "prizren" }, sampleFacts)).toBe(true);
});
