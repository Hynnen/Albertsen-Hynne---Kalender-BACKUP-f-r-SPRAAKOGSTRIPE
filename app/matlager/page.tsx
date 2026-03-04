// app/matlager/page.tsx
"use client";
import dynamic from "next/dynamic";

const MatlagerClient = dynamic(() => import("./MatlagerClient"), { ssr: false });

export default function MatlagerPage() {
  return <MatlagerClient />;
}
