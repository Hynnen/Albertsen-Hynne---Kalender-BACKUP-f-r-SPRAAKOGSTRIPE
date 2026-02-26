// app/ukepenger/page.tsx
"use client";
import dynamic from "next/dynamic";

const UkepengerClient = dynamic(() => import("./UkepengerClient"), { ssr: false });

export default function UkepengerPage() {
  return <UkepengerClient />;
}
