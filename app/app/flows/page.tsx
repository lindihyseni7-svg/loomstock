import type { Metadata } from "next";
import { Flows } from "@/components/flows";

export const metadata: Metadata = { title: "Workflows" };
export default function Page() { return <Flows />; }
