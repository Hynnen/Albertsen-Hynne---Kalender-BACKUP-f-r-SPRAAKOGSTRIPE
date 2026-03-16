// lib/freemiumLimits.ts
// Alle grenser for freemium-planen. Endre her – gjelder overalt.

export const FREEMIUM = {
  /** Maks antall kalendere (delt familiekalender teller som 1). */
  MAX_CALENDARS: 1,
  /** Maks antall familiemedlemmer inkl. admin. */
  MAX_MEMBERS: 4,
  /** Maks antall oppskrifter i middagstips. */
  MAX_RECIPES: 5,
  /** Maks antall oppgaver i ukepenger per uke. */
  MAX_CHORE_ASSIGNMENTS: 2,
} as const;

/**
 * Returnerer mandag og fredag (YYYY-MM-DD) for inneværende uke.
 * Freemium-brukere kan kun planlegge middag innenfor dette vinduet.
 */
export function currentWeekMondayFriday(): { monday: string; friday: string } {
  const now = new Date();
  const day = now.getDay(); // 0=sun, 1=mon … 6=sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  return {
    monday: monday.toISOString().slice(0, 10),
    friday: friday.toISOString().slice(0, 10),
  };
}
