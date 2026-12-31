import type { Metadata } from "next";
import { Money } from "@/components/money";

export const metadata: Metadata = { title: "Courier" };
export default function Page() { return <Money />; }
