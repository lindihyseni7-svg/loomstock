import type { Metadata } from "next";
import { ProductEdit } from "@/components/product";

export const metadata: Metadata = { title: "Change" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <ProductEdit key={id} id={id} />; }
