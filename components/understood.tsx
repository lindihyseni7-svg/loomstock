import type { CSSProperties, ReactNode } from "react";
import type { Mark } from "@/loom/read";
import { threads } from "./editor";

const kinds: Record<Mark["kind"], string> = { PRODUCT: "Product", COLOR: "Colour", SIZE: "Size", QUANTITY: "How many", PHONE: "Phone", CITY: "City", STREET: "Street", NAME: "Name", BODY: "Body measure" };
/** The message with everything that was understood sewn under. Words of one order line have the same thread. */
export function Understood({ text, marks }: { text: string; marks: Mark[] }) {
  const parts: ReactNode[] = []; let at = 0;
  for (const mark of [...marks].sort((a, b) => a.from - b.from)) { if (mark.from < at) continue; parts.push(text.slice(at, mark.from)); parts.push(<mark key={mark.from} title={`${kinds[mark.kind]}: ${mark.value}`} className="sewn animate-[sew_.5s] bg-transparent text-inherit" style={{ "--thread": mark.item === null || mark.item === undefined ? "#17181a" : threads[mark.item % threads.length] } as CSSProperties}>{text.slice(mark.from, mark.to)}</mark>); at = mark.to; }
  return <p className="text-[19px] leading-[1.65] break-words whitespace-pre-wrap">{parts}{text.slice(at)}</p>;
}
