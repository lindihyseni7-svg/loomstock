import type { Status } from "@/loom/flow";
import { colorOf } from "@/loom/words";

export const statusTitle: Record<Status, string> = { DRAFT: "Waits", CONFIRMED: "Reserved", PACKED: "Packed", SENT: "On the way", DELIVERED: "Delivered", CANCELLED: "Cancelled", RETURNED: "Came back" };
/** What a button says that brings an order there. */
export const stepTitle: Record<Status, string> = { DRAFT: "Wait", CONFIRMED: "Reserve it", PACKED: "Packed", SENT: "Give to the courier", DELIVERED: "It arrived", CANCELLED: "Cancel the order", RETURNED: "It came back" };
export const channelTitle: Record<string, string> = { INSTAGRAM: "Instagram", WHATSAPP: "WhatsApp", VIBER: "Viber", FACEBOOK: "Facebook", OTHER: "Other" };
export const colorName = (id: string | null) => { const name = id ? (colorOf(id)?.en ?? id) : ""; return name.charAt(0).toUpperCase() + name.slice(1); };
export const meters = (cm: number) => `${(cm / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0m`;
export const phoneText = (phone: string) => phone.replace(/^\+383(\d{2})(\d{3})(\d{3})$/, "+383 $1 $2 $3");
export const amount = (value: string | number | null | undefined) => (value === null || value === undefined ? "–" : `${(typeof value === "number" ? value.toFixed(2) : value).replace(/\B(?=(\d{3})+(?=\.))/g, ",")}\u00a0€`);
const days = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }), short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const at = (value: string) => new Date(value.length === 10 ? `${value}T12:00:00` : value);
export const date = (value: string | null | undefined) => (value ? days.format(at(value)) : "–");
export const day = (value: string) => short.format(at(value));
export const time = (value: string) => new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const month = (value: string) => new Intl.DateTimeFormat("en-GB", { month: "short" }).format(at(`${value}-15`));
export const ago = (value: string) => { const minutes = Math.max(0, (Date.now() - new Date(value).getTime()) / 60_000); return minutes < 1 ? "now" : minutes < 60 ? `${Math.floor(minutes)} min` : minutes < 1440 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 1440)} d`; };
export const count = (value: number, one: string, many = `${one}s`) => `${value.toLocaleString("en-GB")} ${value === 1 ? one : many}`;
export const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");
