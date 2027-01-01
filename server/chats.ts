import { randomInt } from "node:crypto";
import { afterOrder, answer, fresh, speak, yesOrNo, type Earlier, type Lesson, type Shop, type State } from "../loom/agent";
import { care as cares, type Care } from "../loom/texts";

import type { Texts } from "../loom/flows";
import type { Me } from "./auth";
import { json, sql, type Tx } from "./db";
import { notFound, Problem } from "./errors";
import { actorOf, note, rule } from "./log";
import { changeStatus, createOrder } from "./orders";
import { shop as shelf } from "./shop";
import { emit } from "./signals";
import { deliver } from "./whatsapp";

/** People write "hi", "do you have", "the red one?" as three messages. The agent waits this long for the rest. */
const patience = () => Number(process.env.AGENT_WAIT ?? 2500);
type Chat = { id: string; workspace_id: string; contact: string; name: string; is_test: boolean; mode: "AGENT" | "PERSON"; state: State; last_in_at: Date | null };
export type Rules = { isOn: boolean; soldOut: "TELL" | "SEW"; most: number; days: string };
export async function rulesOf(workspaceId: string): Promise<Rules> { const [row] = await sql<Rules[]>`select is_on as "isOn", sold_out as "soldOut", most, days from agents where workspace_id = ${workspaceId}`; return row ?? { isOn: true, soldOut: "TELL", most: 5, days: "" }; }
export async function saveRules(me: Me, input: Rules) { await sql`insert into agents (workspace_id, is_on, sold_out, most, days) values (${me.workspaceId}, ${input.isOn}, ${input.soldOut}, ${input.most}, ${input.days}) on conflict (workspace_id) do update set is_on = excluded.is_on, sold_out = excluded.sold_out, most = excluded.most, days = excluded.days`; await note(sql, actorOf(me), "SETTINGS", input.isOn ? "changed the rules of the agent" : "switched the agent off"); }
export const listLessons = (workspaceId: string) => sql<Lesson[]>`select id, asks, says from lessons where workspace_id = ${workspaceId} order by created_at, id`;
export async function saveLesson(me: Me, input: Omit<Lesson, "id">, id?: string) {
  if (!id && (await sql`select 1 from lessons where workspace_id = ${me.workspaceId}`).length >= 100) throw new Problem(409, "A hundred answers are enough.");
  const [row] = id ? await sql<{ id: string }[]>`update lessons set asks = ${input.asks}, says = ${json(input.says)} where id = ${id} and workspace_id = ${me.workspaceId} returning id` : await sql<{ id: string }[]>`insert into lessons (workspace_id, asks, says) values (${me.workspaceId}, ${input.asks}, ${json(input.says)}) returning id`;
  if (!row) throw notFound(); await note(sql, actorOf(me), "SETTINGS", `taught the agent to answer “${input.asks[0]}”`); return row;
}
export async function dropLesson(me: Me, id: string) { const rows = await sql`delete from lessons where id = ${id} and workspace_id = ${me.workspaceId} returning id`; if (rows.length === 0) throw notFound(); }

const earlier = (workspaceId: string, phone: string) => sql<Earlier[]>`select o.id, o.number, o.status, o.total, o.tracking, (select string_agg(i.name || ', ' || i.size, ' + ' order by i.position) from order_items i where i.order_id = o.id) as things from orders o join customers c on c.id = o.customer_id where o.workspace_id = ${workspaceId} and c.phone = ${phone} order by o.created_at desc limit 10`;
/** Everything the agent may know. Orders are found by the number that writes, never by a number that somebody types. */
async function worldOf(chat: Chat): Promise<{ world: Shop; me: Me; rules: Rules }> {
  const [workspace] = await sql<{ name: string; shipping: string; signature: string; is_demo: boolean }[]>`select name, shipping, signature, is_demo from workspaces where id = ${chat.workspace_id}`, me = { id: null as unknown as string, name: "Agent", email: "", role: "STAFF", isVerified: true, workspaceId: chat.workspace_id, workspace: workspace!.name, isDemo: workspace!.is_demo, expiresAt: null, shipping: workspace!.shipping, signature: workspace!.signature } satisfies Me;
  const [goods, rules, lessons, orders, pages, [back]] = await Promise.all([shelf(chat.workspace_id), rulesOf(chat.workspace_id), listLessons(chat.workspace_id), earlier(chat.workspace_id, chat.contact), sql<{ id: string; notes: Texts; care: Care[]; composition: string | null }[]>`select p.id, p.notes, p.care, (select f.composition from variants v join fabrics f on f.id = v.fabric_id where v.product_id = p.id and f.composition <> '' limit 1) as composition from products p where p.workspace_id = ${chat.workspace_id} and p.archived_at is null`, sql<{ has: boolean }[]>`select exists (select 1 from flows where workspace_id = ${chat.workspace_id} and is_on and event = 'STOCK_BACK') as has`]);
  const made = (page: (typeof pages)[number], language: "sq" | "en" | "de") => [page.composition, ...page.care.map((key) => cares[key][language])].filter(Boolean).join(". ");
  return { me, rules, world: { goods: goods.map((one) => { const page = pages.find(({ id }) => id === one.id)!; return { ...one, about: page.notes, made: { sq: made(page, "sq"), en: made(page, "en"), de: made(page, "de") } }; }), lessons: [...lessons], shipping: workspace!.shipping, name: workspace!.name, soldOut: rules.soldOut, most: rules.most, days: rules.days || null, orders: [...orders], canTell: back!.has } };
}
/** A chat begins with what is known from earlier orders, so nobody has to write the address twice. */
export async function openChat(tx: Tx | typeof sql, workspaceId: string, contact: string, name: string, isTest: boolean) {
  const [known] = await tx<{ name: string; city: string; street: string }[]>`select name, city, street from customers where workspace_id = ${workspaceId} and phone = ${contact}`, state: State = { ...fresh(contact), name: known?.name ?? null, city: known?.city || null, street: known?.street || null };
  const [chat] = await tx<{ id: string }[]>`insert into chats (workspace_id, contact, name, is_test, state) values (${workspaceId}, ${contact}, ${name.slice(0, 120) || known?.name || ""}, ${isTest}, ${json(state)}) on conflict (workspace_id, contact) do update set name = case when excluded.name = '' then chats.name else excluded.name end returning id`; return chat!.id;
}
export type Heard = { workspaceId: string; contact: string; name: string; text: string; media?: string; externalId?: string | null; isTest?: boolean };
/** A message of a customer. The same one twice, as webhooks do, is still one. */
export async function receive(input: Heard) {
  const text = input.text.trim().slice(0, 4000), shown = input.media ? `[${input.media}]${text ? ` ${text}` : ""}` : text; if (!shown) return null;
  const id = await sql.begin(async (tx) => {
    const id = await openChat(tx, input.workspaceId, input.contact, input.name, input.isTest ?? false); await tx`select 1 from chats where id = ${id} for update`;
    const [made] = await tx<{ id: string }[]>`insert into said (workspace_id, chat_id, by, text, state, external_id, intent) values (${input.workspaceId}, ${id}, 'CUSTOMER', ${shown}, 'DELIVERED', ${input.externalId ?? null}, ${input.media ? "MEDIA" : null}) on conflict (workspace_id, external_id) where external_id is not null do nothing returning id`; if (!made) return id;
    await tx`update chats set last_in_at = now(), last_at = now(), is_unread = true, reply_at = now() + ${`${patience()} milliseconds`}::interval where id = ${id}`;
    // A reminder isn't needed any more when the customer writes by themselves.
    for (const run of await tx<{ id: string; node: string }[]>`update runs r set status = 'STOPPED', due_at = null, ended_at = now() where chat_id = ${id} and status = 'WAITING' and exists (select 1 from jsonb_array_elements(r.graph -> 'nodes') n where n ->> 'id' = r.node and (n -> 'set' ->> 'stops')::boolean) returning id, node`) await tx`insert into steps (run_id, node, result, detail) values (${run.id}, ${run.node}, 'STOPPED', 'The customer wrote by themselves')`;
    return id;
  });
  wake(patience() + 20); return id;
}
type More = { who?: string; photoId?: string | null; intent?: string | null; why?: string[]; template?: object | null };
export async function put(tx: Tx | typeof sql, chat: { id: string; workspace_id: string }, by: "AGENT" | "PERSON" | "FLOW", text: string, more: More = {}) { await tx`insert into said (workspace_id, chat_id, by, who, text, photo_id, intent, why, template) values (${chat.workspace_id}, ${chat.id}, ${by}, ${more.who ?? ""}, ${text}, ${more.photoId ?? null}, ${more.intent ?? null}, ${more.why ?? []}, ${more.template ? json(more.template) : null})`; await tx`update chats set last_at = now() where id = ${chat.id}`; }
export async function callPerson(tx: Tx | typeof sql, chat: { id: string; workspace_id: string }, reason: string) {
  // Somebody who was called already isn't called again. Otherwise a workflow could call itself for ever.
  const [before] = await tx<{ mode: string }[]>`select mode from chats where id = ${chat.id} for update`; await tx`update chats set mode = 'PERSON', reason = ${reason.slice(0, 200)}, is_unread = true where id = ${chat.id}`; if (before?.mode === "AGENT") await emit(tx, chat.workspace_id, "CHAT_PERSON", { chatId: chat.id, reason: reason.slice(0, 200) });
}

/** Answers one chat. Two workers can't take the same one, and what was already done isn't done again. */
async function think(chat: Chat) {
  const waiting = await sql<{ id: string; text: string; intent: string | null }[]>`select id, text, intent from said where chat_id = ${chat.id} and by = 'CUSTOMER' and not is_read_by_agent order by id`, last = waiting.at(-1);
  const done = (tx: Tx | typeof sql) => tx`with seen as (update said set is_read_by_agent = true where chat_id = ${chat.id} and by = 'CUSTOMER' and id <= ${last?.id ?? "0"} returning id) update chats set claimed_until = null, reply_at = case when exists (select 1 from said where chat_id = ${chat.id} and by = 'CUSTOMER' and id > ${last?.id ?? "0"}) then now() end where id = ${chat.id}`;
  if (!last) { await done(sql); return; }
  const text = waiting.map((one) => one.text).join("\n");
  // A workflow asked something: a yes or no belongs to it, whoever answers the chat right now.
  const decided = yesOrNo(text), [asking] = decided ? await sql<{ id: string }[]>`select r.id from runs r where chat_id = ${chat.id} and status = 'WAITING' and exists (select 1 from jsonb_array_elements(r.graph -> 'nodes') n where n ->> 'id' = r.node and n ->> 'kind' = 'ASK') order by created_at desc limit 1` : [];
  if (asking && !chat.state.asked) { const { reply } = await import("./flows"); await sql.begin(async (tx) => { await reply(tx, asking.id, decided!.toLowerCase()); await done(tx); await tx`update chats set is_unread = false where id = ${chat.id}`; }); return; }
  const { world, me, rules } = await worldOf(chat); if (chat.mode === "PERSON" || !rules.isOn) { await done(sql); return; }
  if (waiting.some(({ intent }) => intent === "MEDIA")) { await sql.begin(async (tx) => { await put(tx, chat, "AGENT", speak(chat.state.language).person, { intent: "PERSON", why: ["It can’t look at photos or hear voice messages"] }); await callPerson(tx, chat, "Sent something that isn’t text"); await done(tx); }); return; }
  const [busy] = await sql<{ count: number }[]>`select count(*)::int as count from said where chat_id = ${chat.id} and by = 'AGENT' and at > now() - interval '1 hour'`; if (busy!.count >= 60) { await sql.begin(async (tx) => { await callPerson(tx, chat, "Sixty answers in one hour: maybe another machine writes here"); await done(tx); }); return; }
  let turn = answer(chat.state, text, world), wants: string | null = null, orderId: string | null = null; const { action } = turn;
  try {
    if (action?.kind === "ORDER") {
      if (chat.is_test && !me.isDemo) turn = { ...afterOrder(turn, { number: 0, isConfirmed: true }), why: [...turn.why, "A test chat: no real order was written"] };
      else { const made = await createOrder(me, { customer: action.customer, items: action.items, channel: "WHATSAPP", payment: "COD", note: null, sourceKey: `chat:${last.id}`, onlyThere: rules.soldOut === "TELL" }); orderId = made.id; turn = afterOrder(turn, made); turn.why.push(made.isConfirmed ? `Order ${made.number}: everything is reserved` : `Order ${made.number} waits at the cutting table`); }
    }
    if (action?.kind === "CANCEL") { if (!world.orders.some(({ id, status }) => id === action.orderId && status === "CANCELLED")) await changeStatus(me, action.orderId, { to: "CANCELLED", reason: "The customer asked for it in the chat" }); }
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    turn.why.push(error.message); if (action?.kind === "ORDER") turn = afterOrder(turn, null); else { turn = { ...turn, says: [{ text: speak(turn.state.language).person }] }; wants = error.message; }
  }
  if (action?.kind === "PERSON") wants = action.reason; if (action?.kind === "RETURN") wants = `Wants to send back order ${action.number}: ${text.slice(0, 120)}`;
  await sql.begin(async (tx) => {
    for (const one of turn.says) await put(tx, chat, "AGENT", one.text, { photoId: one.photoId ?? null, intent: turn.intent, why: turn.why });
    if (action?.kind === "TELL") await tx`insert into wishes (chat_id, variant_id) values (${chat.id}, ${action.variantId}) on conflict (chat_id, variant_id) do update set at = now(), told_at = null`;
    if (action?.kind === "RETURN") await note(tx, rule(chat.workspace_id), "ORDER", `heard in the chat why it should come back: ${text.slice(0, 160)}`, { orderId: action.orderId });
    await tx`update chats set state = ${json(turn.state)}, is_unread = false where id = ${chat.id}`;
    if (wants) await callPerson(tx, chat, wants); else if (!orderId && turn.state.items.length > 0 && turn.state.asked && turn.state.asked !== "TELL") await emit(tx, chat.workspace_id, "CHAT_LEFT", { chatId: chat.id });
    await done(tx);
  });
}
/** Lets a made-up customer talk to the real agent, for the demo. Nothing of it is written by hand. */
export async function talk(workspaceId: string, contact: string, name: string, messages: string[], minutes: number) {
  let id: string | null = null;
  for (const text of messages) { id = await receive({ workspaceId, contact, name, text, isTest: true }); const [chat] = await sql<Chat[]>`update chats set claimed_until = now() + interval '40 seconds' where id = ${id} returning id, workspace_id, contact, name, is_test, mode, state, last_in_at`; await think(chat!); }
  const ago = `${minutes} minutes`; await sql`update said set at = at - ${ago}::interval, state = 'READ' where chat_id = ${id}`; await sql`update chats set last_at = last_at - ${ago}::interval, last_in_at = last_in_at - ${ago}::interval where id = ${id}`;
}
/** Takes every chat whose time has come. */
export async function answerChats() {
  const chats = await sql<Chat[]>`update chats set claimed_until = now() + interval '40 seconds' where id in (select id from chats where reply_at <= now() and (claimed_until is null or claimed_until < now()) order by reply_at limit 10 for update skip locked) returning id, workspace_id, contact, name, is_test, mode, state, last_in_at`;
  await Promise.all(chats.map((chat) => think(chat).catch((error: unknown) => { console.error("The agent failed:", error); return sql`update chats set claimed_until = now() + interval '30 seconds' where id = ${chat.id}`; })));
  return chats.length;
}
/** Sends what waits, in the order it was written. WhatsApp allows free text only for 24 hours after the last message of the customer. */
export async function sendOut() {
  let sent = 0;
  for (;;) {
    const isMore = await sql.begin(async (tx) => {
      const [one] = await tx<{ id: string; workspace_id: string; chat_id: string; text: string; photo_id: string | null; template: { name: string; language: string; values: string[] } | null; contact: string; is_test: boolean; is_open: boolean }[]>`select s.id, s.workspace_id, s.chat_id, s.text, s.photo_id, s.template, c.contact, c.is_test, coalesce(c.last_in_at > now() - interval '24 hours', false) as is_open from said s join chats c on c.id = s.chat_id where s.state = 'NEW' and s.by <> 'CUSTOMER' order by s.id limit 1 for update of s skip locked`; if (!one) return false;
      if (one.is_test) { await tx`update said set state = 'READ' where id = ${one.id}`; return true; }
      try {
        if (!one.is_open && !one.template?.name) throw new Problem(409, "The customer was silent for more than 24 hours. WhatsApp only allows an approved template now.");
        const [photo] = one.photo_id ? await tx<{ type: string; bytes: Buffer }[]>`select type, bytes from photos where id = ${one.photo_id}` : [];
        const id = await deliver(one.workspace_id, { to: one.contact, text: one.text, photo: photo ?? null, template: one.is_open ? null : one.template }); await tx`update said set state = 'SENT', external_id = ${id || null} where id = ${one.id}`;
      } catch (error) { const text = error instanceof Problem ? error.message : "It couldn’t be sent."; if (!(error instanceof Problem)) console.error("Sending failed:", error); await tx`update said set state = 'FAILED', error = ${text} where id = ${one.id}`; await tx`update chats set is_unread = true where id = ${one.chat_id}`; await tx`update lines set error = ${text} where workspace_id = ${one.workspace_id}`; }
      return true;
    });
    if (!isMore) return sent; sent++;
  }
}
let timer: NodeJS.Timeout | null = null;
/** Doesn't wait for the next round of the worker when something just happened. */
export function wake(after = 0) { if (process.env.NODE_ENV === "test") return; const next = setTimeout(() => void import("./worker").then(({ round }) => round()), after); next.unref(); timer = next; void timer; }

export type ChatLine = { id: string; contact: string; name: string; isTest: boolean; mode: "AGENT" | "PERSON"; reason: string | null; isUnread: boolean; lastAt: string; text: string; by: string };
export async function listChats(me: Me, query: URLSearchParams) {
  const q = `%${(query.get("q") ?? "").trim().replace(/[\\%_]/g, "\\$&")}%`, mode = query.get("mode");
  const [rows, [counts]] = await Promise.all([sql<ChatLine[]>`select c.id, c.contact, c.name, c.is_test as "isTest", c.mode, c.reason, c.is_unread as "isUnread", c.last_at as "lastAt", coalesce(s.text, '') as text, coalesce(s.by, '') as by from chats c left join lateral (select text, by from said where chat_id = c.id order by id desc limit 1) s on true where c.workspace_id = ${me.workspaceId} and (c.name ilike ${q} or c.contact ilike ${q} or s.text ilike ${q}) ${mode === "PERSON" ? sql`and c.mode = 'PERSON'` : sql``} order by c.last_at desc limit 100`, sql<{ all: number; person: number }[]>`select count(*)::int as all, count(*) filter (where mode = 'PERSON')::int as person from chats where workspace_id = ${me.workspaceId}`]);
  return { rows: [...rows], counts: counts! };
}
export type Said = { id: string; by: "CUSTOMER" | "AGENT" | "PERSON" | "FLOW"; who: string; text: string; photoId: string | null; state: string; error: string | null; intent: string | null; why: string[]; at: string };
export type ChatDetail = Omit<ChatLine, "text" | "by"> & { state: State; isThinking: boolean; isOpen: boolean; said: Said[]; orders: Earlier[]; runs: { id: string; flowId: string; name: string; dueAt: string | null }[]; wishes: { name: string; color: string; size: string }[] };
export async function getChat(me: Me, id: string): Promise<ChatDetail> {
  const [chat] = await sql<(Omit<ChatDetail, "said" | "orders" | "runs" | "wishes">)[]>`select id, contact, name, is_test as "isTest", mode, reason, is_unread as "isUnread", last_at as "lastAt", state, reply_at is not null as "isThinking", is_test or coalesce(last_in_at > now() - interval '24 hours', false) as "isOpen" from chats where id = ${id} and workspace_id = ${me.workspaceId}`; if (!chat) throw notFound();
  const [said, orders, runs, wishes] = await Promise.all([sql<Said[]>`select * from (select id, by, who, text, photo_id as "photoId", state, error, intent, why, at from said where chat_id = ${id} order by id desc limit 200) s order by id`, earlier(me.workspaceId, chat.contact), sql<ChatDetail["runs"]>`select r.id, r.flow_id as "flowId", f.name, r.due_at as "dueAt" from runs r join flows f on f.id = r.flow_id where r.chat_id = ${id} and r.status = 'WAITING' order by r.created_at`, sql<ChatDetail["wishes"]>`select p.name, v.color, v.size from wishes w join variants v on v.id = w.variant_id join products p on p.id = v.product_id where w.chat_id = ${id} and w.told_at is null`]);
  return { ...chat, said: [...said], orders: [...orders], runs: [...runs], wishes: [...wishes] };
}
const own = async (me: Me, id: string) => { const [chat] = await sql<Chat[]>`select id, workspace_id, contact, name, is_test, mode, state, last_in_at from chats where id = ${id} and workspace_id = ${me.workspaceId}`; if (!chat) throw notFound(); return chat; };
/** A person answers. From then on the agent is quiet in this chat, until somebody gives it back. */
export async function say(me: Me, id: string, text: string) { const chat = await own(me, id); await sql.begin(async (tx) => { await put(tx, chat, "PERSON", text, { who: me.name }); await tx`update chats set mode = 'PERSON', reason = coalesce(reason, ${`${me.name} took over`}), is_unread = false where id = ${id}`; }); wake(); return getChat(me, id); }
/** For other programs: writes to a phone number, if there is a chat with it. */
export async function sayTo(me: Me, contact: string, text: string) { const [chat] = await sql<{ id: string }[]>`select id from chats where workspace_id = ${me.workspaceId} and contact = ${contact}`; if (!chat) throw new Problem(404, "This number never wrote to the shop, so WhatsApp doesn’t allow to write to it."); await put(sql, { id: chat.id, workspace_id: me.workspaceId }, "FLOW", text, { who: "API" }); wake(); return { chatId: chat.id }; }
export async function setMode(me: Me, id: string, mode: "AGENT" | "PERSON") {
  const chat = await own(me, id); await sql`update chats set mode = ${mode}, reason = ${mode === "PERSON" ? `${me.name} took over` : null}, is_unread = false, state = ${json({ ...chat.state, unsure: 0 })} where id = ${id}`;
  await note(sql, actorOf(me), "MESSAGE", `${mode === "PERSON" ? "took over the chat with" : "gave the agent the chat with"} ${chat.name || chat.contact}`); return getChat(me, id);
}
export async function markRead(me: Me, id: string) { await own(me, id); await sql`update chats set is_unread = false where id = ${id} and mode = 'PERSON'`; }
/** The phone for trying it. It writes to the same agent, but nothing leaves this server. */
export async function startTest(me: Me, isKnown: boolean) {
  const [someone] = isKnown ? await sql<{ phone: string; name: string }[]>`select c.phone, c.name from customers c join orders o on o.customer_id = c.id where c.workspace_id = ${me.workspaceId} and o.status in ('SENT', 'CONFIRMED') and not exists (select 1 from chats where workspace_id = ${me.workspaceId} and contact = c.phone) order by o.created_at desc limit 1` : [];
  const [{ count } = { count: 0 }] = await sql<{ count: number }[]>`select count(*)::int as count from chats where workspace_id = ${me.workspaceId} and is_test`; if (count >= 40) throw new Problem(409, "Forty test chats are enough. Use one of them.");
  // Numbers beginning with +999 belong to no country, so a test can never reach a real person.
  return { id: await openChat(sql, me.workspaceId, me.isDemo && someone ? someone.phone : `+999${randomInt(100_000_000, 1_000_000_000)}`, me.isDemo && someone ? someone.name : `Test phone ${count + 1}`, true) };
}
export async function writeAsCustomer(me: Me, id: string, text: string) { const chat = await own(me, id); if (!chat.is_test) throw new Problem(409, "Only a test chat can be written by the shop itself."); await receive({ workspaceId: me.workspaceId, contact: chat.contact, name: "", text, isTest: true }); return getChat(me, id); }
