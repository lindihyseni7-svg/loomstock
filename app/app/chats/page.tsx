import type { Metadata } from "next";
import { Chats } from "@/components/chats";

export const metadata: Metadata = { title: "Chats" };
export default function Page() { return <Chats />; }
