// app/set-password/page.tsx
import { Suspense } from "react";
import SetPasswordClient from "./SetPasswordClient";

export default function Page() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>Laster…</div>}>
      <SetPasswordClient />
    </Suspense>
  );
}
