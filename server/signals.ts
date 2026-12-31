import type { Event } from "../loom/flows";
import { json, sql, type Tx } from "./db";

export type About = { orderId?: string; chatId?: string; variantId?: string; fabricId?: string; flowId?: string; reason?: string };
/** Says that something happened, in the same transaction as the thing itself. The workflows listen to it. */
export const emit = (tx: Tx | typeof sql, workspaceId: string, event: Event, about: About) => tx`insert into signals (workspace_id, event, about) values (${workspaceId}, ${event}, ${json(about)})`;
