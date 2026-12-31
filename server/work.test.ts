import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { piecesOf } from "../loom/job";
import { nest, type Placed } from "../loom/nest";
import { match } from "../loom/match";
import { read } from "../loom/read";
import type { Status } from "../loom/flow";
import { readCsv } from "./csv";
import type { ProductInput } from "./products";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined), set: (name: string, value: string) => jar.set(name, value), delete: (name: string) => jar.delete(name) }) }));
const { sql } = await import("./db"), { migrate } = await import("./migrate"), auth = await import("./auth"), orders = await import("./orders"), stock = await import("./stock"), lists = await import("./lists"), goods = await import("./products"), cloth = await import("./fabric"), inbox = await import("./shop"), bank = await import("./money"), { exampleList, takeOut, writeCsv } = await import("./files"), { startDemo, sweep, keepDemosReady } = await import("./demo"), { handle } = await import("./api");
let me: import("./auth").Me, people = 0;

beforeAll(async () => { const admin = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => undefined }); await admin.unsafe("drop schema public cascade; create schema public"); await admin.end(); await migrate(); await migrate(); });
afterAll(async () => { await keepDemosReady(); await sql.end(); });
beforeEach(async () => { jar.clear(); await auth.register({ name: "Ana", company: "Test Atelier", email: `ana${++people}@example.com`, password: "a good password" }); me = (await auth.whoIs())!; });

const fails = (action: Promise<unknown>, status: number, message?: RegExp) => expect(action).rejects.toMatchObject({ status, ...(message && { message: expect.stringMatching(message) }) });
/** A dress in red, sizes M and L, on 10 m of fabric. */
const dress = async (counts: Record<string, number> = {}, more: Partial<ProductInput> = {}) => {
  const fabric = (await cloth.saveFabric(me, { name: "Crepe", color: "red", hex: "#C0202F", width: 145, composition: "100% viscose", price: "6.40" })).id, roll = (await cloth.addRoll(me, fabric, { code: "R1", lot: "7", place: "A1", cm: 1000 })).id;
  const { id } = await goods.saveProduct(me, { name: "Luna dress", pattern: "DRESS", price: "45.00", sizes: ["M", "L"], colors: [{ color: "red", fabricId: fabric }], words: ["fustan"], notes: {}, care: [], measures: {}, photoId: null, minimum: 0, ...more }), variants = Object.fromEntries((await lists.getProduct(me, id)).variants.map((one) => [`${one.color}-${one.size}`, one.id])) as Record<string, string>;
  if (Object.keys(counts).length > 0) await goods.count(me, id, Object.entries(counts).map(([key, counted]) => ({ variantId: variants[key]!, counted })), "First count");
  return { id, fabric, roll, M: variants["red-M"]!, L: variants["red-L"]!, variants };
};
let phone = 100_000; const buy = (items: Record<string, number>, more: Partial<import("./orders").NewOrder> = {}) => orders.createOrder(me, { customer: { name: "Ben Sample", phone: `+38344${++phone}`, city: "Peja", street: "Test 1" }, items: Object.entries(items).map(([variantId, quantity]) => ({ variantId, quantity })), channel: "INSTAGRAM", payment: "COD", note: null, ...more });
const at = async (product: string, variant: string) => { const one = (await lists.getProduct(me, product)).variants.find(({ id }) => id === variant)!; return [one.onHand, one.reserved]; };
const go = async (id: string, ...path: Status[]) => { for (const to of path) await orders.changeStatus(me, id, { to }); };
const right = async () => expect((await stock.proof(me.workspaceId)).wrong).toBe(0);
const statusOf = async (id: string) => (await lists.getOrder(me, id)).status;

test("from a message to an order, once", async () => {
  const { id, M } = await dress({ "red-M": 3 }), text = "Pershendetje, dua fustanin luna te kuq M. Arta Shembull, 044 123 456, Prizren, rruga Shembull 12";
  const { id: message } = await inbox.addMessage(me, { channel: "INSTAGRAM", sender: "arta", text, externalId: "ig-1" }); expect(await inbox.addMessage(me, { channel: "INSTAGRAM", sender: "arta", text, externalId: "ig-1" })).toEqual({ id: message, isNew: false });
  expect(await inbox.listMessages(me, new URLSearchParams())).toMatchObject({ rows: [{ state: "READY", pieces: 1 }], counts: { OPEN: 1 } });
  const shelf = await inbox.shop(me.workspaceId), reading = read(text, shelf), draft = match(reading, shelf, me.shipping); expect(draft).toMatchObject({ isReady: true, total: "47.50", lines: [{ variantId: M }] });
  const input = { customer: { name: reading.name!, phone: reading.phone!, city: reading.city!, street: reading.street! }, messageId: message }, order = await buy({ [M]: 1 }, input); expect(order).toMatchObject({ number: 101, isConfirmed: true }); await fails(buy({ [M]: 1 }, input), 409, /already/);
  expect(await at(id, M)).toEqual([3, 1]); expect(await inbox.getMessage(me, message)).toMatchObject({ status: "ORDERED", order: 101 }); await fails(inbox.setMessage(me, message, "CLOSED"), 404);
  await go(order.id, "PACKED"); await orders.changeStatus(me, order.id, { to: "SENT", tracking: "EX1" }); expect(await at(id, M)).toEqual([2, 0]); expect(await lists.getOrder(me, order.id)).toMatchObject({ total: "47.50", tracking: "EX1", city: "Prizren", message: { text }, items: [{ pattern: "DRESS", hex: "#c0202f" }] });
  await fails(go(order.id, "CANCELLED"), 409, /sent and can’t become cancelled/); await right();
  // The same phone number is the same customer.
  await buy({ [M]: 1 }, { customer: { name: "Arta Shembull", phone: "+38344123456", city: "Peja", street: "" } }); expect(await lists.listCustomers(me, new URLSearchParams("q=044123456".replace("044", "44")))).toMatchObject({ count: 1, rows: [{ orders: 2, city: "Peja", street: "rruga Shembull 12" }] });
});
test("what comes back is a size lesson for the next customer", async () => {
  const { id, M } = await dress({ "red-M": 12 }); for (let count = 0; count < 9; count++) { const order = await buy({ [M]: 1 }); await go(order.id, "PACKED", "SENT", "DELIVERED"); if (count < 3) await orders.changeStatus(me, order.id, { to: "RETURNED", returned: { [M]: { good: count === 0 ? 0 : 1, reason: "SMALL" } } }); }
  const detail = await lists.getProduct(me, id); expect(detail).toMatchObject({ fit: "SMALL", back: [{ reason: "SMALL", count: 3 }], experience: { kept: 6, small: 3 } }); expect(await at(id, M)).toEqual([5, 0]);
  const shelf = await inbox.shop(me.workspaceId); expect(match(read("fustan luna i kuq, gjoksi 93", shelf), shelf, "0.00").lines[0]!.advice).toMatchObject({ size: "M", second: "L", fit: "SMALL" }); await right();
});
test("fifty people want the last dress", async () => {
  const { id, M } = await dress({ "red-M": 1 }), all = await Promise.all(Array.from({ length: 50 }, () => buy({ [M]: 1 }))); expect(all.filter((one) => one.isConfirmed)).toHaveLength(1); expect(new Set(all.map((one) => one.number)).size).toBe(50); expect(await at(id, M)).toEqual([1, 1]); await right();
});
test("orders that wait are cut, sewn and filled, the oldest first", async () => {
  const { id, fabric, roll, M, L } = await dress(), first = await buy({ [M]: 2 }), second = await buy({ [M]: 1, [L]: 1 }), third = await buy({ [L]: 5 }); expect(await statusOf(first.id)).toBe("DRAFT"); await fails(go(first.id, "CONFIRMED"), 409, /sewn first/);
  expect((await lists.listNeeds(me)).map(({ size, waiting, wanted }) => [size, waiting, wanted])).toEqual([["M", 3, 3], ["L", 6, 6]]);
  const items = [{ variantId: M, quantity: 3 }, { variantId: L, quantity: 1 }], layout = nest(piecesOf([{ name: "Luna dress", pattern: "DRESS", size: "M", quantity: 3 }, { name: "Luna dress", pattern: "DRESS", size: "L", quantity: 1 }]), 145, 10)!, plan = (placed: Placed[], more = {}) => cloth.planCut(me, { fabricId: fabric, rollId: roll, items, placed, ...more });
  // The server doesn't believe a layout that isn't possible.
  await fails(plan(layout.placed.slice(1)), 422); await fails(plan(layout.placed.map((one) => ({ ...one, x: 0, y: 0 }))), 422); await fails(plan(layout.placed.map((one) => ({ ...one, x: one.x + 100 }))), 422); await fails(plan(layout.placed.map((one, index) => (index ? one : { ...one, piece: layout.placed[1]!.piece }))), 422); await fails(plan(layout.placed, { items: [{ variantId: M, quantity: 5 }] }), 422);
  const cut = await plan(layout.placed); expect(await lists.getCut(me, cut.id)).toMatchObject({ status: "PLANNED", length: layout.length, roll: "R1" }); expect((await lists.listNeeds(me)).map(({ sewing, wanted }) => [sewing, wanted])).toEqual([[3, 0], [1, 5]]);
  await fails(cloth.changeCut(me, cut.id, "SEWN"), 409); await cloth.changeCut(me, cut.id, "CUT"); expect((await lists.listFabrics(me))[0]!.rolls[0]).toMatchObject({ left: 1000 - layout.length, planned: 0 }); await fails(cloth.changeCut(me, cut.id, "CANCELLED"), 409);
  expect(await cloth.changeCut(me, cut.id, "SEWN")).toEqual({ number: 1, filled: 2 }); expect([await statusOf(first.id), await statusOf(second.id), await statusOf(third.id)]).toEqual(["CONFIRMED", "CONFIRMED", "DRAFT"]); expect(await at(id, M)).toEqual([3, 3]); await right();
  // What a cancelled order sets free goes to the next one. A roll can't be used twice.
  await go(second.id, "CANCELLED"); expect(await at(id, L)).toEqual([1, 0]); await cloth.measureRoll(me, roll, layout.length + 10, "Measured"); const next = await plan(layout.placed); await fails(plan(layout.placed), 409, /isn’t planned yet/); await cloth.changeCut(me, next.id, "CANCELLED"); await plan(layout.placed); await right();
});
test("the money of the courier is compared and written down once", async () => {
  const { M } = await dress({ "red-M": 9 }), sent = []; for (const code of ["A1", "A2", "A3"]) { const order = await buy({ [M]: 1 }); await go(order.id, "PACKED"); await orders.changeStatus(me, order.id, { to: "SENT", tracking: code }); sent.push(order.id); }
  const other = await buy({ [M]: 1 }); await go(other.id, "PACKED"); await fails(orders.changeStatus(me, other.id, { to: "SENT", tracking: "a1" }), 422); expect(await statusOf(other.id)).toBe("PACKED");
  const file = (text: string) => ({ name: "list.csv", bytes: new TextEncoder().encode(text) }), list = file("Tracking;Amount\na1;47,50\nA2;40,00\nX;10,00"); expect(await bank.settle(me, list, false)).toMatchObject({ isSaved: false, paid: "87.50", missing: "7.50" }); expect(await statusOf(sent[0]!)).toBe("SENT");
  expect(await bank.settle(me, list, true)).toMatchObject({ isSaved: true }); expect(await lists.getOrder(me, sent[1]!)).toMatchObject({ status: "DELIVERED", settledAmount: "40.00" }); await fails(bank.settle(me, list, true), 422, /nothing new/); expect(await bank.openParcels(me)).toMatchObject({ open: [{ tracking: "A3" }], statements: [{ parcels: 2, missing: "7.50" }] });
  expect(await bank.settle(me, file("Tracking,Amount\nA3,many"), true)).toMatchObject({ isSaved: false, troubles: [{ row: 2 }] }); await fails(bank.settle(me, { name: "x", bytes: new Uint8Array([0x50, 0x4b, 1, 2]) }, false), 422);
});
test("the database itself refuses wrong stock and changed history", async () => {
  const { id, M, roll } = await dress({ "red-M": 1 }), raw = (query: Promise<unknown>, message: RegExp) => expect(query).rejects.toThrow(message);
  await raw(sql`update variants set on_hand = 9 where id = ${M}`, /only through a move/); await raw(sql`update rolls set left_cm = 9 where id = ${roll}`, /only through a move/); await raw(sql`delete from moves where variant_id = ${M}`, /history/); await raw(sql`insert into moves (workspace_id, variant_id, kind, on_hand, reserved, on_hand_after, reserved_after, actor) values (${me.workspaceId}, ${M}, 'RESERVED', 0, 2, 0, 0, 'x')`, /reserved_exists/); await raw(sql`insert into roll_moves (workspace_id, roll_id, kind, cm, left_after, actor) values (${me.workspaceId}, ${roll}, 'CUT', -2000, 0, 'x')`, /left_cm/);
  await buy({ [M]: 1 }); await fails(goods.count(me, id, [{ variantId: M, counted: 0 }], null), 409, /promised/); await fails(goods.archive(me, id, true), 409); await right();
});
test("a colour can leave the shop, but not with clothes on the shelf", async () => {
  const { id, fabric, M, L } = await dress({ "red-L": 2 }), save = (sizes: string[]) => goods.saveProduct(me, { name: "Luna dress", pattern: "DRESS", price: "46.00", sizes, colors: [{ color: "red", fabricId: fabric }], words: [], notes: { en: "Soft" }, care: ["IRON"], measures: { M: { chest: 95 } }, photoId: null, minimum: 1 }, id);
  await fails(save(["M"]), 422, /still pieces/); await goods.count(me, id, [{ variantId: L, counted: 0 }], null); await save(["M", "XL"]); expect((await lists.getProduct(me, id)).variants.map(({ size, sku }) => [size, sku])).toEqual([["M", "LUNADR-RED-M"], ["XL", "LUNADR-RED-XL"]]); expect((await inbox.shop(me.workspaceId))[0]).toMatchObject({ measures: { M: { chest: 95, waist: 76 } }, price: "46.00" }); await fails(buy({ [L]: 1 }), 422); expect(await at(id, M)).toEqual([0, 0]);
  const bad = new File(["<svg onload=alert(1)>"], "photo.png", { type: "image/png" }); await fails(goods.savePhoto(me, bad), 415);
});
test("files hold what is asked for, and no formulas", async () => {
  const { M } = await dress({ "red-M": 3 }), order = await buy({ [M]: 2 }, { customer: { name: "=1+1", phone: "+38344555666", city: "Peja", street: "A, 1" }, note: "-cmd|x" }); await go(order.id, "PACKED"); const file = async (what: "orders" | "parcels" | "stock" | "shopify") => readCsv(String((await takeOut(me, what, "csv", "de", new URLSearchParams())).body));
  expect((await file("parcels"))[1]).toEqual(["101", "'=1+1", "+38344555666", "A, 1", "Peja", "92.50", "2 x Luna dress, red, M", ""]); expect((await file("orders"))[1]!.at(-1)).toBe("'-cmd|x"); expect((await file("stock"))[1]).toEqual(["Luna dress", "red", "M", "LUNADR-RED-M", "3", "2", "1", "0", "45.00"]); expect((await file("shopify"))[1]!.slice(0, 2)).toEqual(["luna-dress", "Luna dress"]); expect((await takeOut(me, "orders", "xlsx", "en", new URLSearchParams())).body).toBeInstanceOf(Uint8Array); expect(writeCsv([["-5", "+x"]])).toBe("\ufeff-5,'+x\r\n");
});
test("the demo is a shop with a history that adds up", async () => {
  await startDemo(); me = (await auth.whoIs())!; expect(me).toMatchObject({ isDemo: true, role: "ADMIN" }); await right(); const proof = await stock.proof(me.workspaceId); expect(proof.moves).toBeGreaterThan(900);
  const now = await lists.today(me); expect(now.messages).toBe(14); expect(now.drafts).toBe(4); expect(now.toPack).toBeGreaterThan(3); expect(Number(now.openMoney)).toBeGreaterThan(300);
  const list = await inbox.listMessages(me, new URLSearchParams());
  const report = await lists.report(me); expect(report.products.find(({ name }) => name.startsWith("Vera"))).toMatchObject({ fit: "SMALL" }); expect(report.fabric.saved).toBeGreaterThan(500); console.log(now, report.fabric, report.products.map((one) => `${one.name} ${one.pieces} ${one.back} ${one.fit}`), report.weeks.map((one) => one.orders).join(" "), report.reasons);
  const wrong = await bank.settle(me, { name: "example.csv", bytes: new TextEncoder().encode(await exampleList(me)) }, false); expect(wrong.troubles).toEqual([]); expect(new Set(wrong.checked.map(({ verdict }) => verdict))).toEqual(new Set(["RIGHT", "WRONG_AMOUNT", "RETURNED", "UNKNOWN", "TWICE"]));
  await sql`update workspaces set expires_at = now() - interval '1 second' where id = ${me.workspaceId}`; await sweep(); expect(await auth.whoIs()).toBeNull();
}, 40_000);
test("workspaces, roles and strangers", async () => {
  const { id, M, roll, fabric } = await dress({ "red-M": 5 }), order = await buy({ [M]: 1 }), call = async (method: string, path: string, body?: unknown, headers = {}) => { const response = await handle(new Request(`http://localhost:5090/api/${path}`, { method, headers: { host: "localhost:5090", ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) })); return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as Record<string, unknown>) }; };
  for (const path of ["today", "report", "shop", "messages", "orders", "products", "fabrics", "needs", "cuts", "money", "customers", "activity", "people", "keys", `orders/${order.id}`, `products/${id}`]) expect((await call("GET", path)).status, path).toBe(200);
  expect(await call("POST", "orders", { items: [], customer: { phone: "12" } })).toMatchObject({ status: 422, body: { fields: { items: "Add at least one thing.", "customer.phone": "This is not a phone number." } } }); expect((await call("POST", `orders/${order.id}/status`, { to: "PACKED" }, { origin: "https://evil.example.com" })).status).toBe(403);
  const key = (await call("POST", "keys", { name: "Shop" })).body!.key as string, token = jar.get("loomstock")!; jar.clear();
  expect((await call("GET", "orders")).status).toBe(401); expect(await call("POST", "messages", { channel: "WHATSAPP", sender: "Ben", text: "Hello", externalId: "1" }, { authorization: `Bearer ${key}` })).toMatchObject({ status: 200, body: { isNew: true } });
  jar.set("loomstock", token); const { url } = await auth.invite(me, `v${people}@example.com`, "VIEWER"); await auth.join(new URL(url).searchParams.get("token")!, "Vi", "another password"); expect((await call("POST", `orders/${order.id}/status`, { to: "PACKED" })).status).toBe(403); expect((await call("GET", "today")).status).toBe(200); expect((await call("GET", "keys")).status).toBe(403);
  await auth.register({ name: "Eve", company: "Other", email: `eve${people}@example.com`, password: "a good password" }); for (const path of [`orders/${order.id}`, `products/${id}`]) expect((await call("GET", path)).status, path).toBe(404);
  for (const [path, body, status] of [[`orders/${order.id}/status`, { to: "CANCELLED" }, 404], [`products/${id}/count`, { items: [{ variantId: M, counted: 1 }] }, 404], [`rolls/${roll}/measure`, { cm: 5 }, 404], [`fabrics/${fabric}/rolls`, { code: "X", lot: "", place: "", cm: 100 }, 404], ["orders", { customer: { name: "X", phone: "044123123", city: "X", street: "X" }, items: [{ variantId: M, quantity: 1 }], channel: "OTHER", payment: "COD" }, 422]] as const) expect((await call("POST", path, body)).status, path).toBe(status);
});
