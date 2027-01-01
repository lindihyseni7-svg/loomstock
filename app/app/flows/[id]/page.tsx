import type { Metadata } from "next";
import { FlowPage } from "@/components/flow";

export const metadata: Metadata = { title: "Workflow" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <FlowPage key={id} id={id} />; }
