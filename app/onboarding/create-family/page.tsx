// app/onboarding/create-family/page.tsx
import { Suspense } from "react";
import CreateFamilyClient from "./CreateFamilyClient";

export default function Page() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>Laster…</div>}>
      <CreateFamilyClient />
    </Suspense>
  );
}
