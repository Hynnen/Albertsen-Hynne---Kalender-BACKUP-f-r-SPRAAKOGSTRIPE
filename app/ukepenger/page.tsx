// app/ukepenger/page.tsx
import dynamic from "next/dynamic";

const UkepengerClient = dynamic(() => import("./UkepengerClient"), { ssr: false });

export default function UkepengerPage() {
  return <UkepengerClient />;
}
