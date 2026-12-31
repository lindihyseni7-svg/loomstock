import type { Metadata } from "next";
import { CutPage } from "@/components/cutting";

export const metadata: Metadata = { title: "Cut" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <CutPage key={id} id={id} />; }
