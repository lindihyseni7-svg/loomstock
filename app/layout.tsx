import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { siteUrl } from "@/server/mail";

export const metadata: Metadata = { metadataBase: new URL(siteUrl), title: { default: "LoomStock – from a message to the cut fabric and the parcel", template: "%s – LoomStock" }, description: "For textile shops that sell in the chat. It reads what customers write, answers with what is on the shelf, and says what to cut from which roll.", openGraph: { type: "website", siteName: "LoomStock" } };
export const viewport: Viewport = { themeColor: "#d6195e", width: "device-width", initialScale: 1 };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
