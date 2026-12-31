"use client";

import { useEffect, useState } from "react";
import type { Garment } from "@/loom/job";
import type { Layout } from "@/loom/nest";

export type Found = { key: string; layout: Layout | null; rows: number; isLast: boolean };
/** The best layout for these garments. While a new one is calculated, the old one is still there. */
export function useNest(garments: Garment[], width: number) {
  const [found, setFound] = useState<Found | null>(null), key = JSON.stringify([width, garments]);
  useEffect(() => {
    const [wide, list] = JSON.parse(key) as [number, Garment[]]; if (list.length === 0) return;
    const worker = new Worker(new URL("./nest.worker.ts", import.meta.url)); worker.onmessage = ({ data }: MessageEvent<Found>) => setFound(data);
    const start = setTimeout(() => worker.postMessage({ key, garments: list, width: wide }), 120);
    return () => { clearTimeout(start); worker.terminate(); };
  }, [key]);
  const isFresh = found?.key === key;
  return { found: garments.length === 0 ? null : found, isFresh, isSearching: garments.length > 0 && (!isFresh || !found.isLast) };
}
