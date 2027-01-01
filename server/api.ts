import { z } from "zod";
import { reasons, type Reason } from "../loom/fit";
import { statuses } from "../loom/flow";
import { patternNames } from "../loom/patterns";
import { care } from "../loom/texts";
import { colors } from "../loom/words";
import { changePassword, endSession, forgot, hashOf, invitation, invite, join, login, newToken, register, reset, resetFor, sendLink, verify, whoIs, type Me, type Role } from "./auth";
import { dropLesson, getChat, listChats, listLessons, markRead, rulesOf, saveLesson, saveRules, say, sayTo, setMode, startTest, writeAsCustomer } from "./chats";
import { sql } from "./db";
import { startDemo } from "./demo";
import { notFound, Problem } from "./errors";
import { addRoll, changeCut, measureRoll, planCut, saveFabric } from "./fabric";
import { exampleList, takeOut } from "./files";
import { addFlow, dropFlow, getFlow, listFlows, saveFlow, skipWait } from "./flows";
import { addressOf, limit } from "./limit";
import { activity, getCut, getOrder, getProduct, listCustomers, listCuts, listFabrics, listNeeds, listOrders, listProducts, report, today } from "./lists";
import { log } from "./log";
import { canMail, siteUrl } from "./mail";
import { openParcels, settle } from "./money";
import { changeMany, changeOrder, changeStatus, createOrder } from "./orders";
import { archive, count, savePhoto, saveProduct } from "./products";
import { addMessage, getMessage, listMessages, setMessage, shop } from "./shop";
import { getJourney, invoiceOf, sendOn, stations } from "./journey";
import { wake } from "./partners";
import { search } from "./search";
import { proof } from "./stock";
import { connect, disconnect, greet, hear, lineOf } from "./whatsapp";
import { compares, events, fields, kinds, units, type Graph } from "../loom/flows";

type Input<S> = S extends z.ZodType ? z.infer<S> : undefined;
type Context<S> = { request: Request; id: string; me: Me; query: URLSearchParams; input: Input<S> };
type Route = { method: string; path: RegExp; role: Role | null; body?: z.ZodType; run: (context: Context<z.ZodType>) => Promise<unknown> };
const routes: Route[] = [];
/** The least role that may do it. An admin may do what the staff may, and everybody may look. */
const rank: Record<Role, number> = { VIEWER: 0, STAFF: 1, ADMIN: 2 };
function on<S extends z.ZodType | undefined>(method: string, path: string, role: Role | null, body: S, run: (context: Context<S>) => Promise<unknown>) {
  routes.push({ method, path: new RegExp(`^${path.replace(":id", "([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})")}$`), role, ...(body && { body }), run: run as Route["run"] });
}
const form = z.object;
const text = (most: number, message = "Please fill this in.") => z.string().trim().min(1, message).max(most, `At most ${most} letters.`);
const email = z.string().trim().toLowerCase().max(200).pipe(z.email("This is not an e-mail address."));
const password = z.string().min(10, "Please use at least 10 letters.").max(200);
const token = z.string().min(20).max(100);
const none = undefined, optional = (most: number) => z.string().trim().max(most, `At most ${most} letters.`).nullish().transform((value) => value || null);
const id = z.uuid();

on("GET", "health", null, none, async () => { await sql`select 1`; return { ok: true }; });
on("GET", "me", null, none, async ({ me }) => ({ me: me ?? null, canMail }));
on("POST", "register", null, form({ name: text(80), company: text(80), email, password }), async ({ request, input }) => { limit(`register:${addressOf(request)}`, 10, 3_600_000); await register(input); });
on("POST", "login", null, form({ email: text(200), password: z.string().min(1, "Please fill this in.").max(200) }), async ({ request, input }) => { limit(`login-from:${addressOf(request)}`, 40, 15 * 60_000); await login(input.email, input.password); });
on("POST", "logout", null, none, endSession);
on("POST", "demo", null, none, async ({ request }) => { limit(`demo:${addressOf(request)}`, 12, 3_600_000); await startDemo(); });
on("POST", "forgot", null, form({ email }), async ({ request, input }) => { limit(`forgot:${addressOf(request)}`, 6, 3_600_000); await forgot(input.email); });
on("POST", "reset", null, form({ token, password }), ({ input }) => reset(input.token, input.password));
on("POST", "verify", null, form({ token }), ({ input }) => verify(input.token));
on("GET", "invitation", null, none, ({ query }) => invitation(query.get("token") ?? ""));
on("POST", "join", null, form({ token, name: text(80), password }), ({ input }) => join(input.token, input.name, input.password));

const real = (me: Me) => { if (me.isDemo) throw new Problem(403, "This is only possible in your own workspace, not in a demo."); };
on("POST", "me/password", "VIEWER", form({ now: z.string().max(200), password }), async ({ me, input }) => { real(me); await changePassword(me, input.now, input.password); });
on("PATCH", "me", "VIEWER", form({ name: text(80) }), async ({ me, input }) => { await sql`update users set name = ${input.name} where id = ${me.id}`; });
on("POST", "me/verify", "VIEWER", none, async ({ me }) => { real(me); if (!canMail) throw new Problem(503, "This server can’t send e-mails."); limit(`verify:${me.id}`, 3, 3_600_000); await sendLink("VERIFY", me.id, me.email); });


const amount = z.string().trim().transform((value) => value.replace(",", ".")).pipe(z.string().regex(/^\d{1,6}(\.\d{1,2})?$/, "Please write an amount like 12.50."));
const whole = (most: number) => z.coerce.number("Please write a whole number.").int("Please write a whole number.").min(0, "This can’t be less than zero.").max(most, `At most ${most}.`), some = whole(1000).min(1, "At least one."), color = z.string().refine((value) => colors.some((one) => one.id === value), "This colour isn’t known."), keysOf = <T extends string>(from: Record<T, unknown>) => z.enum(Object.keys(from) as [T, ...T[]]);
/** People write numbers in many ways. One way makes the same person the same customer. */
const phone = z.string().trim().transform((value) => { const bare = value.replace(/[^\d+]/g, "").replace(/^00/, "+"); return /^04[3-9]\d{6}$/.test(bare) ? `+383${bare.slice(1)}` : bare; }).pipe(z.string().regex(/^\+?\d{6,16}$/, "This is not a phone number."));
const channel = z.enum(["INSTAGRAM", "WHATSAPP", "VIBER", "FACEBOOK", "OTHER"]);
const once = <T>(list: T[], key: (one: T) => string) => new Set(list.map(key)).size === list.length;

on("GET", "today", "VIEWER", none, ({ me }) => today(me));
on("GET", "search", "VIEWER", none, ({ me, query }) => search(me, query.get("q") ?? ""));
on("GET", "report", "VIEWER", none, ({ me }) => report(me));
on("GET", "proof", "VIEWER", none, ({ me }) => proof(me.workspaceId));
on("GET", "shop", "VIEWER", none, ({ me }) => shop(me.workspaceId));
on("GET", "messages", "VIEWER", none, ({ me, query }) => listMessages(me, query));
on("GET", "messages/:id", "VIEWER", none, ({ me, id }) => getMessage(me, id));
on("POST", "messages", "STAFF", form({ channel, sender: text(80), text: text(4000), externalId: optional(100) }), ({ me, input }) => { limit(`messages:${me.workspaceId}`, 2000, 3_600_000); return addMessage(me, input); });
on("PATCH", "messages/:id", "STAFF", form({ status: z.enum(["OPEN", "ANSWERED", "CLOSED"]) }), ({ me, id, input }) => setMessage(me, id, input.status));

on("GET", "orders", "VIEWER", none, ({ me, query }) => listOrders(me, query));
on("POST", "orders", "STAFF", form({ customer: form({ name: text(120), phone, city: text(80), street: text(160) }), items: z.array(form({ variantId: id, quantity: some })).min(1, "Add at least one thing.").max(50), channel, payment: z.enum(["COD", "PAID"]), note: optional(500), messageId: id.optional() }), ({ me, input }) => createOrder(me, input));
on("POST", "orders/status", "STAFF", form({ ids: z.array(id).min(1).max(200), to: z.enum(statuses) }), ({ me, input }) => changeMany(me, input.ids, input.to));
on("GET", "orders/:id", "VIEWER", none, ({ me, id }) => getOrder(me, id));
on("PATCH", "orders/:id", "STAFF", form({ note: optional(500).optional(), tracking: optional(60).optional(), payment: z.enum(["COD", "PAID"]).optional() }), async ({ me, id, input }) => { await changeOrder(me, id, input); return getOrder(me, id); });
on("POST", "orders/:id/status", "STAFF", form({ version: z.int().optional(), to: z.enum(statuses), reason: optional(300), tracking: optional(60), returned: z.record(id, form({ good: whole(1000), reason: keysOf(reasons) })).optional() }), async ({ me, id, input }) => { await changeStatus(me, id, input as typeof input & { returned?: Record<string, { good: number; reason: Reason }> }); return getOrder(me, id); });

const body = form({ chest: whole(250).min(40), waist: whole(250).min(40), hip: whole(250).min(40) }).partial();
const product = form({ name: text(80), pattern: keysOf(patternNames), price: amount, sizes: z.array(text(6)).min(1, "At least one size.").max(12).refine((list) => once(list, String), "A size is there twice."), colors: z.array(form({ color, fabricId: id.nullable() })).min(1, "At least one colour.").max(12).refine((list) => once(list, (one) => one.color), "A colour is there twice."), words: z.array(z.string().trim().toLowerCase().min(2).max(30)).max(20), notes: form({ sq: z.string().trim().max(600), en: z.string().trim().max(600), de: z.string().trim().max(600) }).partial(), care: z.array(keysOf(care)).max(7), measures: z.record(z.string().max(6), body), photoId: id.nullable(), minimum: whole(500) });
type ProductBody = Parameters<typeof saveProduct>[1];
on("GET", "products", "VIEWER", none, ({ me, query }) => listProducts(me, query));
on("POST", "products", "STAFF", product, ({ me, input }) => saveProduct(me, input as ProductBody));
on("GET", "products/:id", "VIEWER", none, ({ me, id }) => getProduct(me, id));
on("PATCH", "products/:id", "STAFF", product, ({ me, id, input }) => saveProduct(me, input as ProductBody, id));
on("POST", "products/:id/archive", "STAFF", form({ isGone: z.boolean() }), ({ me, id, input }) => archive(me, id, input.isGone));
on("POST", "products/:id/count", "STAFF", form({ items: z.array(form({ variantId: id, counted: whole(100_000) })).min(1).max(200).refine((list) => once(list, (one) => one.variantId), "This is in the list twice."), reason: optional(200) }), ({ me, id, input }) => count(me, id, input.items, input.reason));
on("POST", "photos", "STAFF", none, async ({ me, request }) => {
  limit(`photos:${me.workspaceId}`, 60, 3_600_000); if (Number(request.headers.get("content-length") ?? 0) > 3_200_000) throw new Problem(413, "This picture is larger than 3 MB.");
  const file = (await request.formData().catch(() => null))?.get("file"); if (!(file instanceof File)) throw new Problem(422, "Please choose a picture."); return savePhoto(me, file);
});
on("GET", "photos/:id", "VIEWER", none, async ({ me, id }) => { const [photo] = await sql<{ type: string; bytes: Buffer }[]>`select type, bytes from photos where id = ${id} and workspace_id = ${me.workspaceId}`; if (!photo) throw notFound(); return new Response(new Uint8Array(photo.bytes), { headers: { "content-type": photo.type, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, max-age=86400" } }); });

const fabric = form({ name: text(60), color, hex: z.string().regex(/^#[0-9a-f]{6}$/i, "This is not a colour."), width: whole(400).min(40, "At least 40 cm."), composition: z.string().trim().max(120), price: amount });
on("GET", "fabrics", "VIEWER", none, ({ me }) => listFabrics(me));
on("POST", "fabrics", "STAFF", fabric, ({ me, input }) => saveFabric(me, input));
on("PATCH", "fabrics/:id", "STAFF", fabric, ({ me, id, input }) => saveFabric(me, input, id));
on("POST", "fabrics/:id/rolls", "STAFF", form({ code: text(30), lot: z.string().trim().max(30), place: z.string().trim().max(30), cm: whole(100_000).min(10, "At least 10 cm.") }), ({ me, id, input }) => addRoll(me, id, input));
on("POST", "rolls/:id/measure", "STAFF", form({ cm: whole(100_000), reason: optional(200) }), ({ me, id, input }) => measureRoll(me, id, input.cm, input.reason));
on("GET", "needs", "VIEWER", none, ({ me }) => listNeeds(me));
on("GET", "cuts", "VIEWER", none, ({ me }) => listCuts(me));
on("GET", "cuts/:id", "VIEWER", none, ({ me, id }) => getCut(me, id));
on("POST", "cuts", "STAFF", form({ fabricId: id, rollId: id, items: z.array(form({ variantId: id, quantity: some.max(200) })).min(1).max(60).refine((list) => once(list, (one) => one.variantId), "This is in the list twice."), placed: z.array(form({ piece: z.int().min(0), x: z.int(), y: z.int(), isTurned: z.boolean() })).max(400) }), ({ me, input }) => { limit(`cuts:${me.workspaceId}`, 200, 3_600_000); return planCut(me, input); });
on("POST", "cuts/:id/status", "STAFF", form({ to: z.enum(["CUT", "SEWN", "CANCELLED"]) }), ({ me, id, input }) => changeCut(me, id, input.to));

on("GET", "money", "VIEWER", none, ({ me }) => openParcels(me));
on("POST", "money", "STAFF", none, async ({ me, request }) => {
  limit(`money:${me.workspaceId}`, 120, 3_600_000); if (Number(request.headers.get("content-length") ?? 0) > 2_200_000) throw new Problem(413, "This file is larger than 2 MB.");
  const data = await request.formData().catch(() => null), file = data?.get("file"); if (!(file instanceof File)) throw new Problem(422, "Please choose a file.");
  return settle(me, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, data!.get("save") === "yes");
});
const send = (body: Uint8Array | string, type: string, name: string) => new Response(body as BodyInit, { headers: { "content-type": type, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } });
on("GET", "money/example", "VIEWER", none, async ({ me }) => send(await exampleList(me), "text/csv; charset=utf-8", "courier-example.csv"));
on("GET", "export", "VIEWER", none, async ({ me, query }) => { limit(`export:${me.workspaceId}`, 60, 3_600_000); const what = z.enum(["orders", "parcels", "stock", "shopify"]).catch("orders").parse(query.get("what")), format = z.enum(["csv", "xlsx"]).catch("csv").parse(query.get("format")), language = z.enum(["sq", "en", "de"]).catch("en").parse(query.get("language")), file = await takeOut(me, what, format, language, query); return send(file.body, file.type, file.name); });
on("GET", "customers", "VIEWER", none, ({ me, query }) => listCustomers(me, query));
on("PATCH", "customers/:id", "STAFF", form({ name: text(120), phone, city: z.string().trim().max(80), street: z.string().trim().max(160) }), async ({ me, id, input }) => { const rows = await sql`update customers set ${sql(input)} where id = ${id} and workspace_id = ${me.workspaceId} returning id`.catch((error: { code?: string }) => { if (error.code === "23505") throw new Problem(409, "Please check the form.", { phone: "Another customer has this number." }); throw error; }); if (rows.length === 0) throw notFound(); });
const said = z.string().trim().min(1, "Write something.").max(2000, "At most 2000 letters."), spoken = form({ sq: z.string().trim().max(1000), en: z.string().trim().max(1000), de: z.string().trim().max(1000) }).partial();
on("GET", "chats", "VIEWER", none, ({ me, query }) => listChats(me, query));
on("POST", "chats/test", "STAFF", form({ isKnown: z.boolean().default(false) }), ({ me, input }) => startTest(me, input.isKnown));
on("POST", "chats/send", "STAFF", form({ phone, text: said }), ({ me, input }) => { limit(`send:${me.workspaceId}`, 600, 3_600_000); return sayTo(me, input.phone, input.text); });
on("GET", "chats/:id", "VIEWER", none, ({ me, id }) => getChat(me, id));
on("POST", "chats/:id/say", "STAFF", form({ text: said }), ({ me, id, input }) => say(me, id, input.text));
on("POST", "chats/:id/customer", "STAFF", form({ text: said }), ({ me, id, input }) => { limit(`test:${me.workspaceId}`, 400, 3_600_000); return writeAsCustomer(me, id, input.text); });
on("POST", "chats/:id/mode", "STAFF", form({ mode: z.enum(["AGENT", "PERSON"]) }), ({ me, id, input }) => setMode(me, id, input.mode));
on("POST", "chats/:id/read", "STAFF", none, ({ me, id }) => markRead(me, id));
on("GET", "agent", "VIEWER", none, async ({ me }) => ({ rules: await rulesOf(me.workspaceId), lessons: [...await listLessons(me.workspaceId)], whatsapp: await lineOf(me) }));
on("PATCH", "agent", "STAFF", form({ isOn: z.boolean(), soldOut: z.enum(["TELL", "SEW"]), most: whole(100).min(1, "At least one."), days: z.string().trim().max(20) }), ({ me, input }) => saveRules(me, input));
const lesson = form({ asks: z.array(z.string().trim().min(2, "At least two letters.").max(120)).min(1, "Write at least one question.").max(20), says: spoken.refine((all) => Object.values(all).some(Boolean), "Write the answer in at least one language.") });
on("POST", "agent/lessons", "STAFF", lesson, ({ me, input }) => saveLesson(me, input as Parameters<typeof saveLesson>[1]));
on("PATCH", "agent/lessons/:id", "STAFF", lesson, ({ me, id, input }) => saveLesson(me, input as Parameters<typeof saveLesson>[1], id));
on("DELETE", "agent/lessons/:id", "STAFF", none, ({ me, id }) => dropLesson(me, id));
on("POST", "agent/whatsapp", "ADMIN", form({ phoneId: z.string().trim().regex(/^\d{6,20}$/, "This is a long number, not the phone number itself."), token: z.string().trim().min(20, "This is too short.").max(1000), secret: z.string().trim().min(16, "This is too short.").max(200) }), ({ me, input }) => { limit(`connect:${me.workspaceId}`, 20, 3_600_000); return connect(me, input); });
on("DELETE", "agent/whatsapp", "ADMIN", none, ({ me }) => disconnect(me));
on("GET", "whatsapp/:id", null, none, ({ id, query, request }) => { limit(`greet:${addressOf(request)}`, 60, 3_600_000); return greet(id, query); });
on("POST", "whatsapp/:id", null, none, async ({ id, request }) => { await hear(id, request); return { ok: true }; });

const block = form({ id: z.string().regex(/^[\w-]{1,40}$/), kind: keysOf(kinds), x: z.number().min(-20_000).max(20_000), y: z.number().min(-20_000).max(20_000), set: form({ event: keysOf(events), hour: whole(23), field: keysOf(fields), compare: keysOf(compares), value: z.string().trim().max(80), amount: z.number().min(0).max(100_000), unit: keysOf(units), stops: z.boolean(), text: spoken, template: z.string().trim().max(100), note: z.string().trim().max(300), url: z.string().trim().max(500) }).partial() });
const graph = form({ nodes: z.array(block).min(1).max(40), wires: z.array(form({ from: z.string().max(40), out: z.string().max(10), to: z.string().max(40) })).max(80) });
// One order through four programs, only in the made-up shops.
on("GET", "journeys/stations", "VIEWER", none, async ({ me }) => { if (me.isDemo) wake(); return stations(); });
on("GET", "journeys/:id", "VIEWER", none, ({ me, id }) => getJourney(me, id));
on("POST", "journeys/:id", "STAFF", form({ unplugged: z.enum(["ORDERFLOW", "INVOICEFLOW"]).nullable() }), ({ me, id, input }) => { limit(`journey:${me.workspaceId}`, 30, 3_600_000); return sendOn(me, id, input.unplugged); });
on("GET", "journeys/:id/invoice", "VIEWER", none, async ({ me, id }) => send(await invoiceOf(me, id), "application/pdf", "invoice.pdf"));
on("GET", "flows", "VIEWER", none, ({ me }) => listFlows(me));
on("POST", "flows", "STAFF", form({ name: text(80).optional(), recipe: z.string().max(40).optional() }), ({ me, input }) => addFlow(me, input));
on("GET", "flows/:id", "VIEWER", none, ({ me, id }) => getFlow(me, id));
on("PATCH", "flows/:id", "STAFF", form({ name: text(80).optional(), graph: graph.optional(), isOn: z.boolean().optional() }), ({ me, id, input }) => saveFlow(me, id, input as { name?: string; graph?: Graph; isOn?: boolean }));
on("DELETE", "flows/:id", "STAFF", none, ({ me, id }) => dropFlow(me, id));
on("POST", "runs/:id/skip", "STAFF", none, ({ me, id }) => skipWait(me, id));
on("GET", "activity", "VIEWER", none, ({ me, query }) => activity(me, query));
on("PATCH", "workspace", "ADMIN", form({ name: text(80), signature: z.string().trim().max(120), shipping: amount }), async ({ me, input }) => { await sql.begin(async (tx) => { await tx`update workspaces set name = ${input.name}, signature = ${input.signature}, shipping = ${input.shipping} where id = ${me.workspaceId}`; await log(tx, { workspaceId: me.workspaceId, userId: me.id, actor: me.name, kind: "SETTINGS", message: "changed the settings of the shop" }); }); });
on("GET", "people", "VIEWER", none, async ({ me }) => ({ people: [...await sql`select id, name, email, role, created_at as "createdAt" from users where workspace_id = ${me.workspaceId} order by created_at, name`], invited: [...await sql`select email, role, expires_at as "expiresAt" from links where workspace_id = ${me.workspaceId} and kind = 'INVITE' and used_at is null and expires_at > now() order by created_at`] }));
on("POST", "people", "ADMIN", form({ email, role: z.enum(["ADMIN", "STAFF", "VIEWER"]) }), ({ me, input }) => { limit(`invite:${me.workspaceId}`, 20, 3_600_000); return invite(me, input.email, input.role as Role); });
const lastAdmin = "A workspace needs at least one admin.";
on("PATCH", "people/:id", "ADMIN", form({ role: z.enum(["ADMIN", "STAFF", "VIEWER"]) }), ({ me, id, input }) => sql.begin(async (tx) => {
  await tx`select 1 from workspaces where id = ${me.workspaceId} for update`;
  const [user] = await tx<{ name: string }[]>`update users set role = ${input.role} where id = ${id} and workspace_id = ${me.workspaceId} returning name`;
  if (!user) throw notFound();
  if ((await tx`select 1 from users where workspace_id = ${me.workspaceId} and role = 'ADMIN'`).length === 0) throw new Problem(409, lastAdmin);
  await log(tx, { workspaceId: me.workspaceId, userId: me.id, actor: me.name, kind: "PEOPLE", message: `made ${user.name} ${{ ADMIN: "an admin", STAFF: "staff", VIEWER: "a viewer" }[input.role as Role]}` });
}));
on("DELETE", "people/:id", "ADMIN", none, ({ me, id }) => sql.begin(async (tx) => {
  if (id === me.id) throw new Problem(409, "You can’t remove yourself.");
  const [user] = await tx<{ name: string }[]>`delete from users where id = ${id} and workspace_id = ${me.workspaceId} returning name`;
  if (!user) throw notFound();
  await log(tx, { workspaceId: me.workspaceId, userId: me.id, actor: me.name, kind: "PEOPLE", message: `removed ${user.name}` });
}));
on("POST", "people/:id/reset", "ADMIN", none, ({ me, id }) => { real(me); return resetFor(me, id); });
on("GET", "keys", "ADMIN", none, async ({ me }) => [...await sql`select id, name, start, last_used_at as "lastUsedAt", created_at as "createdAt" from api_keys where workspace_id = ${me.workspaceId} order by created_at`]);
on("POST", "keys", "ADMIN", form({ name: text(60) }), async ({ me, input }) => {
  if ((await sql`select 1 from api_keys where workspace_id = ${me.workspaceId}`).length >= 10) throw new Problem(409, "Ten keys are enough. Delete one that nobody uses.");
  const key = `ls_${newToken()}`;
  await sql`insert into api_keys (workspace_id, user_id, name, key_hash, start) values (${me.workspaceId}, ${me.id}, ${input.name}, ${hashOf(key)}, ${key.slice(0, 8)})`;
  await log(sql, { workspaceId: me.workspaceId, userId: me.id, actor: me.name, kind: "SETTINGS", message: `made the API key ${input.name}` });
  return { key };
});
on("DELETE", "keys/:id", "ADMIN", none, async ({ me, id }) => { const [key] = await sql<{ name: string }[]>`delete from api_keys where id = ${id} and workspace_id = ${me.workspaceId} returning name`; if (!key) throw notFound(); await log(sql, { workspaceId: me.workspaceId, userId: me.id, actor: me.name, kind: "SETTINGS", message: `deleted the API key ${key.name}` }); });

const answer = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
export async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url), path = url.pathname.replace(/^\/api\//, "");
  try {
    const fitting = routes.filter((route) => route.path.test(path)), route = fitting.find(({ method }) => method === request.method);
    if (!route) throw fitting.length > 0 ? new Problem(405, "This can’t be done here.") : notFound();
    // Another website can't send changes with the cookie of a visitor.
    const origin = request.headers.get("origin");
    if (request.method !== "GET" && origin && new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host")) && origin !== siteUrl) throw new Problem(403, "This request came from another website.");
    const me = await whoIs(request);
    if (route.role !== null) { if (!me) throw new Problem(401, "Please log in."); if (rank[me.role] < rank[route.role]) throw new Problem(403, route.role === "ADMIN" ? "Only an admin can do this." : "You can look at everything here, but not change it."); }
    let input: unknown;
    if (route.body) {
      if (Number(request.headers.get("content-length") ?? 0) > 300_000) throw new Problem(413, "This is too much.");
      const parsed = route.body.safeParse(await request.json().catch(() => null));
      if (!parsed.success) throw new Problem(422, "Please check the form.", Object.fromEntries(parsed.error.issues.map(({ path: at, message }) => [at.map(String).join("."), message]).reverse()));
      input = parsed.data;
    }
    const result = await route.run({ request, id: route.path.exec(path)![1] ?? "", me: me!, query: url.searchParams, input: input as never });
    return result instanceof Response ? result : result === undefined || result === null ? new Response(null, { status: 204 }) : answer(200, result);
  } catch (error) {
    if (error instanceof Problem) return answer(error.status, { message: error.message, ...(error.fields && { fields: error.fields }) });
    console.error(`${request.method} ${path}`, error);
    return answer(500, { message: "Something went wrong on our side. Please try again." });
  }
}
