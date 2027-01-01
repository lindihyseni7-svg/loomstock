import type { Metadata } from "next";
import { Live } from "@/components/journey";

export const metadata: Metadata = { title: "One order, four programs" };
export default function Page() { return <Live />; }
