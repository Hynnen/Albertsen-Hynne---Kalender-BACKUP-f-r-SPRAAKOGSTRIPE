// scripts/register-vipps-webhook.mjs
// Kjør én gang: node scripts/register-vipps-webhook.mjs
// Kopier "secret" fra svaret og legg det i .env.local som VIPPS_WEBHOOK_SECRET

import { readFileSync } from "fs";
import { resolve } from "path";

// Les .env.local manuelt
const envPath = resolve(process.cwd(), ".env.local");
const env = Object.fromEntries(
  readFileSync(envPath, "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    })
);

const TEST_MODE = env.VIPPS_TEST_MODE === "true";
const BASE_URL = TEST_MODE ? "https://apitest.vipps.no" : "https://api.vipps.no";
const APP_URL = env.NEXT_PUBLIC_APP_URL;

if (!APP_URL) {
  console.error("❌ Mangler NEXT_PUBLIC_APP_URL i .env.local");
  process.exit(1);
}

// 1. Hent access token
const tokenRes = await fetch(`${BASE_URL}/accesstoken/get`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "client_id": env.VIPPS_CLIENT_ID,
    "client_secret": env.VIPPS_CLIENT_SECRET,
    "Ocp-Apim-Subscription-Key": env.VIPPS_SUBSCRIPTION_KEY,
  },
});

if (!tokenRes.ok) {
  console.error("❌ Klarte ikke hente token:", await tokenRes.text());
  process.exit(1);
}

const { access_token } = await tokenRes.json();
console.log("✅ Token hentet");

// 2. Registrer webhook
const webhookRes = await fetch(`${BASE_URL}/webhooks/v1/webhooks`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${access_token}`,
    "Ocp-Apim-Subscription-Key": env.VIPPS_SUBSCRIPTION_KEY,
    "Merchant-Serial-Number": env.VIPPS_MSN,
  },
  body: JSON.stringify({
    url: `${APP_URL}/api/billing/webhook`,
    events: [
      "recurring.agreement-activated.v1",
      "recurring.agreement-stopped.v1",
      "recurring.agreement-expired.v1",
      "recurring.charge-reserved.v1",
      "recurring.charge-captured.v1",
      "recurring.charge-failed.v1",
      "recurring.charge-canceled.v1",
    ],
  }),
});

const data = await webhookRes.json();

if (!webhookRes.ok) {
  console.error("❌ Registrering feilet:", JSON.stringify(data, null, 2));
  process.exit(1);
}

console.log("\n✅ Webhook registrert!\n");
console.log("ID:     ", data.id);
console.log("URL:    ", data.url);
console.log("\n🔑 Legg dette i .env.local:");
console.log(`VIPPS_WEBHOOK_SECRET=${data.secret}`);
