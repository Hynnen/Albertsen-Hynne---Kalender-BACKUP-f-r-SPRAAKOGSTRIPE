// lib/freemiumEvent.ts
// Brukes av UI-komponenter for å vise oppgrader-modal når API returnerer freemium: true.

export const FREEMIUM_EVENT = "familio:freemium";

export interface FreemiumDetail {
  message?: string;
}

/** Trigger den globale freemium-oppgrader-modalen. */
export function showFreemiumModal(message?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<FreemiumDetail>(FREEMIUM_EVENT, { detail: { message } })
  );
}

/**
 * Sjekk om en fetch-respons er en freemium-blokkering.
 * Kaller showFreemiumModal automatisk og returnerer true hvis blokkert.
 * Eksempel:
 *   const data = await res.json();
 *   if (await checkFreemium(res, data)) return;
 */
export function checkFreemium(res: Response, data: Record<string, unknown>): boolean {
  if (res.status === 403 && data.freemium === true) {
    showFreemiumModal(typeof data.error === "string" ? data.error : undefined);
    return true;
  }
  return false;
}
