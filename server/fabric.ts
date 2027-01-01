import { piecesOf } from "../loom/job";
import { areaOf, cells, inRows, turned, type Placed } from "../loom/nest";
import type { Measures, Pattern } from "../loom/patterns";
import type { Me } from "./auth";
import { json, sql, type Tx } from "./db";
import { notFound, Problem } from "./errors";
import { emit } from "./signals";
import { actorOf, note } from "./log";
import { fillDrafts } from "./orders";
import { move } from "./stock";

export type FabricInput = { name: string; color: string; hex: string; width: number; composition: string; price: string };
export const saveFabric = (me: Me, input: FabricInput, id?: string) => sql.begin(async (tx) => {
  const row = { name: input.name, color: input.color, hex: input.hex.toLowerCase(), width: input.width, composition: input.composition, price: input.price };
  const [saved] = id ? await tx<{ id: string }[]>`update fabrics set ${tx(row)} where id = ${id} and workspace_id = ${me.workspaceId} returning id` : await tx<{ id: string }[]>`insert into fabrics ${tx({ ...row, workspace_id: me.workspaceId })} returning id`;
  if (!saved) throw notFound(); await note(tx, actorOf(me), "FABRIC", `${id ? "changed" : "added"} the fabric ${input.name}, ${input.color}`); return saved;
});
export const addRoll = (me: Me, fabricId: string, input: { code: string; lot: string; place: string; cm: number }) => sql.begin(async (tx) => {
  const [fabric] = await tx<{ name: string; color: string }[]>`select name, color from fabrics where id = ${fabricId} and workspace_id = ${me.workspaceId}`; if (!fabric) throw notFound();
  const [roll] = await tx<{ id: string }[]>`insert into rolls (workspace_id, fabric_id, code, lot, place) values (${me.workspaceId}, ${fabricId}, ${input.code}, ${input.lot}, ${input.place}) on conflict do nothing returning id`; if (!roll) throw new Problem(422, "Please check the form.", { code: "Another roll has this number." });
  await tx`insert into roll_moves (workspace_id, roll_id, kind, cm, left_after, actor) values (${me.workspaceId}, ${roll.id}, 'RECEIVED', ${input.cm}, 0, ${me.name})`;
  await note(tx, actorOf(me), "FABRIC", `received roll ${input.code}, ${input.cm / 100} m of ${fabric.name}, ${fabric.color}`); return roll;
});
export const measureRoll = (me: Me, id: string, cm: number, reason: string | null) => sql.begin(async (tx) => {
  const [roll] = await tx<{ code: string; left_cm: number }[]>`select code, left_cm from rolls where id = ${id} and workspace_id = ${me.workspaceId} for update`; if (!roll) throw notFound(); if (cm === roll.left_cm) return;
  await tx`insert into roll_moves (workspace_id, roll_id, kind, cm, left_after, actor, reason) values (${me.workspaceId}, ${id}, 'MEASURED', ${cm - roll.left_cm}, 0, ${me.name}, ${reason})`;
  await note(tx, actorOf(me), "FABRIC", `measured roll ${roll.code}: ${cm / 100} m instead of ${roll.left_cm / 100} m${reason ? ` (${reason})` : ""}`);
});

export type CutInput = { fabricId: string; rollId: string; items: { variantId: string; quantity: number }[]; placed: Placed[] };
/** The browser searches for the best layout, because that takes seconds. The server only believes what it can check: every part is there, inside of the fabric, and no two lie on each other. */
export async function planCut(me: Me, input: CutInput) {
  return sql.begin(async (tx) => {
    const [fabric] = await tx<{ width: number }[]>`select width from fabrics where id = ${input.fabricId} and workspace_id = ${me.workspaceId}`; if (!fabric) throw notFound();
    const goods = await tx<{ id: string; name: string; pattern: Pattern; size: string; measures: Record<string, Partial<Measures>> }[]>`select v.id, p.name, p.pattern, v.size, p.measures from variants v join products p on p.id = v.product_id where v.workspace_id = ${me.workspaceId} and v.fabric_id = ${input.fabricId} and v.id = any(${input.items.map((one) => one.variantId)})`;
    if (goods.length !== input.items.length) throw new Problem(422, "Something in this plan isn’t made of this fabric.");
    const pieces = piecesOf(input.items.map((one) => { const good = goods.find(({ id }) => id === one.variantId)!; return { name: good.name, pattern: good.pattern, size: good.size, ...(good.measures[good.size] && { measures: good.measures[good.size]! }), quantity: one.quantity }; }));
    if (pieces.length > 400) throw new Problem(422, "At most 400 parts in one cut.");
    const length = checkLayout(pieces.map(({ points }) => points), input.placed, fabric.width), used = pieces.reduce((sum, { points }) => sum + areaOf(points), 0) / (length * fabric.width);
    const [roll] = await tx<{ left_cm: number; code: string }[]>`select left_cm, code from rolls where id = ${input.rollId} and fabric_id = ${input.fabricId} and workspace_id = ${me.workspaceId} for update`; if (!roll) throw notFound();
    const [planned] = await tx<{ cm: number }[]>`select coalesce(sum(length), 0)::int as cm from cuts where roll_id = ${input.rollId} and status = 'PLANNED'`;
    if (roll.left_cm - planned!.cm < length) throw new Problem(409, `Roll ${roll.code} has only ${(roll.left_cm - planned!.cm) / 100} m that isn’t planned yet, and this needs ${length / 100} m.`);
    const [workspace] = await tx<{ number: number }[]>`update workspaces set next_cut = next_cut + 1 where id = ${me.workspaceId} returning next_cut - 1 as number`;
    const [cut] = await tx<{ id: string }[]>`insert into cuts (workspace_id, number, fabric_id, roll_id, width, length, rows_length, used, placed) values (${me.workspaceId}, ${workspace!.number}, ${input.fabricId}, ${input.rollId}, ${fabric.width}, ${length}, ${inRows(pieces, fabric.width)}, ${used}, ${json(input.placed)}) returning id`;
    await tx`insert into cut_items ${tx(input.items.map((one, position) => ({ cut_id: cut!.id, position, variant_id: one.variantId, quantity: one.quantity })))}`;
    await note(tx, actorOf(me), "CUT", `planned cut ${workspace!.number}: ${length / 100} m of roll ${roll.code}`, { cutId: cut!.id }); return { id: cut!.id, number: workspace!.number };
  });
}
/** Gives the length, or refuses the layout. */
export function checkLayout(parts: ReturnType<typeof piecesOf>[number]["points"][], placed: Placed[], width: number) {
  const wrong = () => new Problem(422, "This layout doesn’t fit to the clothes. Please calculate it again."); let length = 0;
  if (placed.length !== parts.length || new Set(placed.map(({ piece }) => piece)).size !== parts.length) throw wrong();
  const drawn = placed.map((one) => { const points = parts[one.piece]; if (!points || one.x < 0 || one.y < 0 || one.y > 20_000) throw wrong(); const shape = cells(one.isTurned ? turned(points) : points); if (one.x + shape.width > width) throw wrong(); length = Math.max(length, one.y + shape.height); return { ...one, ...shape }; }), sheet = new Uint8Array(width * length);
  for (const one of drawn) for (let row = 0; row < one.height; row++) for (let column = 0; column < one.width; column++) if (one.grid[row * one.width + column]) { const at = (one.y + row) * width + one.x + column; if (sheet[at]) throw wrong(); sheet[at] = 1; }
  return length;
}
const steps = { CUT: "PLANNED", SEWN: "CUT", CANCELLED: "PLANNED" } as const;
export async function changeCut(me: Me, id: string, to: keyof typeof steps) {
  const number = await sql.begin(async (tx: Tx) => {
    const [cut] = await tx<{ number: number; status: string; fabric_id: string; roll_id: string; length: number }[]>`select number, status, fabric_id, roll_id, length from cuts where id = ${id} and workspace_id = ${me.workspaceId} for update`; if (!cut) throw notFound();
    if (cut.status !== steps[to]) throw new Problem(409, `Cut ${cut.number} is ${cut.status.toLowerCase()} already.`);
    const about = { cutId: id };
    if (to === "CUT") { const [roll] = await tx<{ left_cm: number; code: string }[]>`select left_cm, code from rolls where id = ${cut.roll_id} for update`; if (roll!.left_cm < cut.length) throw new Problem(409, `Only ${roll!.left_cm / 100} m are left on roll ${roll!.code}.`); await tx`insert into roll_moves (workspace_id, roll_id, kind, cm, left_after, cut_id, actor) values (${me.workspaceId}, ${cut.roll_id}, 'CUT', ${-cut.length}, 0, ${id}, ${me.name})`; await emit(tx, me.workspaceId, "FABRIC_LOW", { fabricId: cut.fabric_id }); await note(tx, actorOf(me), "CUT", `cut ${cut.length / 100} m of roll ${roll!.code}`, about); }
    if (to === "SEWN") { const items = await tx<{ variant_id: string; quantity: number }[]>`select variant_id, quantity from cut_items where cut_id = ${id} order by variant_id`; await move(tx, actorOf(me), items.map((one) => ({ variantId: one.variant_id, kind: "SEWN" as const, onHand: one.quantity, reserved: 0, cutId: id }))); await note(tx, actorOf(me), "CUT", `put ${items.reduce((sum, one) => sum + one.quantity, 0)} sewn pieces on the shelf`, about); }
    if (to === "CANCELLED") await note(tx, actorOf(me), "CUT", "threw the plan away", about);
    await tx`update cuts set status = ${to}, cut_at = ${to === "CUT" ? tx`now()` : tx`cut_at`}, sewn_at = ${to === "SEWN" ? tx`now()` : tx`sewn_at`} where id = ${id}`; return cut.number;
  });
  return { number, filled: to === "SEWN" ? await fillDrafts(me.workspaceId) : 0 };
}
