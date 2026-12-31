import type { Metadata } from "next";
import { ProductPage } from "@/components/product";

export const metadata: Metadata = { title: "Clothes" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <ProductPage key={id} id={id} />; }
