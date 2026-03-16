// lib/email.ts
// Transaksjonell e-post via Resend (https://resend.com)
// Krever RESEND_API_KEY i .env.local

const FROM = "Familio <noreply@familio.no>";

export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("[email] RESEND_API_KEY not set — skipping email");
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
    },
    body: JSON.stringify({ from: FROM, to: opts.to, subject: opts.subject, html: opts.html }),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    console.error("[email] Send failed:", res.status, err);
  }
}
