// app/shopping/page.tsx
"use client";
import dynamic from "next/dynamic";

const ShoppingClient = dynamic(() => import("./ShoppingClient"), { ssr: false });

export default function ShoppingPage() {
  return <ShoppingClient />;
}
