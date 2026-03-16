// lib/vipps.ts
// Vipps Recurring Payments API v3 client

import { getActivePlan } from "@/lib/plans";

export type VippsPlan = "monthly" | "biannual" | "annual";

/** For validering av plan-ID. */
export const PLANS: Record<VippsPlan, true> = {
  monthly: true, biannual: true, annual: true,
};

const BASE_URL = process.env.VIPPS_TEST_MODE === "true"
  ? "https://apitest.vipps.no"
  : "https://api.vipps.no";

let _tokenCache: { token: string; expiresAt: number } | null = null;

export async function getVippsToken(): Promise<string> {
  if (_tokenCache && _tokenCache.expiresAt > Date.now() + 30_000) {
    return _tokenCache.token;
  }

  const res = await fetch(`${BASE_URL}/accesstoken/get`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "client_id": process.env.VIPPS_CLIENT_ID!,
      "client_secret": process.env.VIPPS_CLIENT_SECRET!,
      "Ocp-Apim-Subscription-Key": process.env.VIPPS_SUBSCRIPTION_KEY!,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Vipps token error ${res.status}: ${body}`);
  }

  const data = await res.json();
  const expiresIn = Number(data.expires_in ?? 3600);

  _tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + expiresIn * 1000,
  };

  return _tokenCache.token;
}

async function vippsRequest(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<Response> {
  const token = await getVippsToken();
  return fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
      "Ocp-Apim-Subscription-Key": process.env.VIPPS_SUBSCRIPTION_KEY!,
      "Merchant-Serial-Number": process.env.VIPPS_MSN!,
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export type CreateAgreementResult = {
  agreementId: string;
  vippsConfirmationUrl: string;
};

export async function createVippsAgreement(opts: {
  plan: VippsPlan;
  customerPhone?: string;
  returnUrl: string;
  orderId: string;
}): Promise<CreateAgreementResult> {
  const plan = getActivePlan(opts.plan);

  const body = {
    pricing: {
      type: "LEGACY",
      amount: plan.amountOere,
      currency: "NOK",
    },
    interval: plan.interval,
    merchantAgreementUrl: `${process.env.NEXT_PUBLIC_APP_URL}/billing`,
    merchantRedirectUrl: opts.returnUrl,
    productName: `Familio ${plan.label}`,
    productDescription: "Familieapp med kalender, handleliste, middagsplan og mer",
    externalId: opts.orderId,
    // 14-day free trial
    initialCharge: undefined,
    campaign: {
      type: "PERIOD_CAMPAIGN",
      period: { unit: "DAY", count: 14 },
      price: 0,
    },
    ...(opts.customerPhone ? { customerPhoneNumber: opts.customerPhone } : {}),
  };

  const res = await vippsRequest("POST", "/recurring/v3/agreements", body, crypto.randomUUID());

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`createAgreement ${res.status}: ${err}`);
  }

  const data = await res.json();
  return {
    agreementId: data.agreementId,
    vippsConfirmationUrl: data.vippsConfirmationUrl,
  };
}

export type VippsAgreement = {
  id: string;
  status: "PENDING" | "ACTIVE" | "STOPPED" | "EXPIRED";
  start?: string;
  stop?: string;
  campaign?: unknown;
};

export async function getVippsAgreement(agreementId: string): Promise<VippsAgreement> {
  const res = await vippsRequest("GET", `/recurring/v3/agreements/${agreementId}`);
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`getAgreement ${res.status}: ${err}`);
  }
  return res.json();
}

/** Opprett avtale uten gratis prøveperiode — brukes ved planbytte */
export async function createVippsAgreementNoTrial(opts: {
  plan: VippsPlan;
  returnUrl: string;
  orderId: string;
}): Promise<{ agreementId: string; vippsConfirmationUrl: string }> {
  const plan = getActivePlan(opts.plan);
  const res = await vippsRequest("POST", "/recurring/v3/agreements", {
    pricing: { type: "LEGACY", amount: plan.amountOere, currency: "NOK" },
    interval: plan.interval,
    merchantAgreementUrl: `${process.env.NEXT_PUBLIC_APP_URL}/billing`,
    merchantRedirectUrl: opts.returnUrl,
    productName: `Familio ${plan.label}`,
    productDescription: "Familieapp med kalender, handleliste, middagsplan og mer",
    externalId: opts.orderId,
  }, crypto.randomUUID());
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`createAgreementNoTrial ${res.status}: ${err}`);
  }
  return res.json();
}

export async function stopVippsAgreement(agreementId: string): Promise<void> {
  const res = await vippsRequest("PATCH", `/recurring/v3/agreements/${agreementId}`, {
    status: "STOPPED",
  }, crypto.randomUUID());
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`stopAgreement ${res.status}: ${err}`);
  }
}

export type VippsCharge = {
  id: string;
  status: string;       // PENDING | RESERVED | CAPTURED | FAILED | CANCELLED | REFUNDED | PARTIALLY_REFUNDED
  amount: number;       // øre
  description: string;
  due: string;          // YYYY-MM-DD
  transactionId?: string;
};

export async function getAgreementCharges(agreementId: string): Promise<VippsCharge[]> {
  const res = await vippsRequest("GET", `/recurring/v3/agreements/${agreementId}/charges`);
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`getCharges ${res.status}: ${err}`);
  }
  return res.json();
}

export async function refundCharge(
  agreementId: string,
  chargeId: string,
  amountOere: number,
  description: string
): Promise<void> {
  const res = await vippsRequest(
    "POST",
    `/recurring/v3/agreements/${agreementId}/charges/${chargeId}/refund`,
    { amount: amountOere, description }
  );
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`refundCharge ${res.status}: ${err}`);
  }
}
