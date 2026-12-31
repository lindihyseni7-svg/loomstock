import type { Metadata } from "next";
import { NewOrder } from "@/components/orders";

export const metadata: Metadata = { title: "New order" };
export default function Page() { return <NewOrder />; }
