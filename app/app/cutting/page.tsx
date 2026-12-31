import type { Metadata } from "next";
import { Cutting } from "@/components/cutting";

export const metadata: Metadata = { title: "Cutting" };
export default function Page() { return <Cutting />; }
