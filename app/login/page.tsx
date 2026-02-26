// app/login/page.tsx
"use client";
import dynamic from "next/dynamic";

const LoginForm = dynamic(() => import("./LoginForm"), { ssr: false });

function safeRedirect(input?: string) {
  if (!input) return "/";
  if (input.startsWith("/") && !input.startsWith("//")) return input;
  return "/";
}

export default function LoginPage({
  searchParams,
}: {
  searchParams?: { redirect?: string };
}) {
  const redirectTo = safeRedirect(searchParams?.redirect);

  // Client-only: unngår hydration mismatch
  return <LoginForm redirectTo={redirectTo} />;
}
