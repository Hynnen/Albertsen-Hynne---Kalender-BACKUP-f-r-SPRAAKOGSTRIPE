// lib/plans.ts
// Eneste kilde til sannhet for abonnementspriser.
// Brukes av lib/vipps.ts, /priser-siden og BillingClient.
// Sett NEXT_PUBLIC_EARLYBIRD_ENDS_AT i .env.local (YYYY-MM-DD).

export type PlanId = "monthly" | "biannual" | "annual";

export type PlanDef = {
  id: PlanId;
  label: string;
  period: string;
  interval: { unit: string; count: number };
  earlybird: { amountOere: number; price: string };
  regular:   { amountOere: number; price: string };
  savings?: string;
};

export const PLAN_DEFINITIONS: PlanDef[] = [
  {
    id: "monthly",
    label: "Månedlig",
    period: "per måned",
    interval: { unit: "MONTH", count: 1 },
    earlybird: { amountOere: 3900,  price: "39"  },
    regular:   { amountOere: 4900,  price: "49"  },
  },
  {
    id: "biannual",
    label: "Halvårlig",
    period: "per halvår",
    interval: { unit: "MONTH", count: 6 },
    earlybird: { amountOere: 19900, price: "199" },
    regular:   { amountOere: 24900, price: "249" },
    savings: "Spar 15%",
  },
  {
    id: "annual",
    label: "Årlig",
    period: "per år",
    interval: { unit: "YEAR", count: 1 },
    earlybird: { amountOere: 29900, price: "299" },
    regular:   { amountOere: 39900, price: "399" },
    savings: "Beste pris",
  },
];

/** Dato earlybird-priser slutter. Sett via NEXT_PUBLIC_EARLYBIRD_ENDS_AT. */
export const EARLYBIRD_ENDS_AT: string =
  process.env.NEXT_PUBLIC_EARLYBIRD_ENDS_AT ?? "2027-04-01";

export function isEarlybird(): boolean {
  return new Date() < new Date(EARLYBIRD_ENDS_AT);
}

export type ActivePlan = PlanDef & {
  amountOere: number;
  price: string;
  isEarlybird: boolean;
};

/** Returnerer gjeldende priser basert på dagens dato. */
export function getActivePlans(): ActivePlan[] {
  const eb = isEarlybird();
  return PLAN_DEFINITIONS.map((p) => ({
    ...p,
    amountOere: eb ? p.earlybird.amountOere : p.regular.amountOere,
    price:      eb ? p.earlybird.price      : p.regular.price,
    isEarlybird: eb,
  }));
}

/** Hent én plan. */
export function getActivePlan(id: PlanId): ActivePlan {
  const plans = getActivePlans();
  return plans.find((p) => p.id === id)!;
}
