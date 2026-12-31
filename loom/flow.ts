export const statuses = ["DRAFT", "CONFIRMED", "PACKED", "SENT", "DELIVERED", "CANCELLED", "RETURNED"] as const;
export type Status = (typeof statuses)[number];
/** An order that was refused at the door comes back too. That is why "sent" can become "returned". */
export const next: Record<Status, Status[]> = { DRAFT: ["CONFIRMED", "CANCELLED"], CONFIRMED: ["PACKED", "CANCELLED"], PACKED: ["SENT", "CONFIRMED", "CANCELLED"], SENT: ["DELIVERED", "RETURNED"], DELIVERED: ["RETURNED"], CANCELLED: [], RETURNED: [] };
export const canGo = (from: Status, to: Status) => next[from].includes(to);
/** In these the goods lie in the shop but belong to an order. */
export const holds = (status: Status) => status === "CONFIRMED" || status === "PACKED";
export const isOpen = (status: Status) => status === "DRAFT" || holds(status);
