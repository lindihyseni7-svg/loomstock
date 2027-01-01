"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, cx } from "./ui";

const stops = [
  ["/app", "A message becomes an order", "Choose a message on the left. The dress, the size and the address are read for you. Look, then write the order with one button."],
  ["/app/chats", "The agent answers alone", "On WhatsApp nobody has to copy anything. Press “Try it as a customer” and write like one. Ask for a sold-out size, or say that a parcel is broken."],
  ["/app/flows", "Small jobs run by themselves", "Remind, ask, wait, cancel: connect the blocks with the mouse. Try one without sending anything."],
  ["/app/cutting", "The table knows what to cut", "Orders that wait for sewing stand here. One button lays them on the fabric and shows the shortest way."],
  ["/app", "Find everything with Ctrl K", "An order number, a name, a dress or a page: write two letters. On a phone it is the magnifying glass at the top."],
] as const, key = "loomstock-guide";
/** A short walk through the app. It comes once, can be closed, and comes back from the search. */
export function Guide() {
  const router = useRouter(), [at, setAt] = useState<number | null>(null), close = () => { setAt(null); localStorage.setItem(key, "seen"); };
  useEffect(() => { const start = () => { router.push("/app"); setAt(0); }, first = setTimeout(() => { if (!localStorage.getItem(key)) setAt(0); }, 900); addEventListener("guide", start); return () => { clearTimeout(first); removeEventListener("guide", start); }; }, [router]);
  if (at === null) return null; const [, title, text] = stops[at]!, go = (next: number) => { const stop = stops[next]; if (!stop) { close(); return; } setAt(next); router.push(stop[0]); };
  return <aside aria-label="Guide" className="no-print fixed inset-x-3 bottom-20 z-40 animate-[rise_.25s] rounded-lg bg-ink p-5 text-white shadow-high sm:left-auto sm:w-96 lg:right-6 lg:bottom-6">
    <div className="flex items-start justify-between gap-3"><h2 className="head text-lg">{title}</h2><button type="button" aria-label="Close the guide" onClick={close} className="-m-1.5 rounded-full p-1.5 hover:bg-white/15"><X size={18} aria-hidden /></button></div><p aria-live="polite" className="mt-1.5 text-white/85">{text}</p>
    <div className="mt-4 flex items-center gap-2"><span aria-label={`Step ${at + 1} of ${stops.length}`} role="img" className="mr-auto flex gap-1.5">{stops.map((_, index) => <span key={index} className={cx("h-1.5 rounded-full", index === at ? "w-5 bg-straw" : "w-1.5 bg-white/40")} />)}</span>{at > 0 && <Button small look="glass" onClick={() => go(at - 1)}>Back</Button>}<Button small look="straw" onClick={() => go(at + 1)}>{at === stops.length - 1 ? "Done" : "Next"}</Button></div>
  </aside>;
}
