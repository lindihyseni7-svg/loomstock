import type { Metadata } from "next";
import { ProductEdit } from "@/components/product";

export const metadata: Metadata = { title: "New product" };
export default function Page() { return <ProductEdit />; }
