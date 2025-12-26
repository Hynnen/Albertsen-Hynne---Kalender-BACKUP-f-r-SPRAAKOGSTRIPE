# Familiens kalenderapp (Next.js + Supabase)

En enkel familiens kalender med flere kalendere per familie, invitasjoner, admin-panel og støtte for repeterende hendelser (inkl. overrides/exdates).

## ✨ Funksjoner

- Innlogging via Supabase Auth (email/magic link eller email/passord – avhengig av oppsett)
- Familier og roller (admin/member)
- Flere kalendere i samme familie (sortering via `sort_order`)
- Hendelser med repetering (V2), DST-sikker ekspandering ved visning
- Edit/delete scope: enkeltforekomst / fremtid / hele serie
- Overrides / exdates (f.eks. flytting av én forekomst)
- Adminpanel:
  - invitere medlemmer
  - endre roller
  - opprette/redigere/slette kalendere
  - endre familienavn

## 🧱 Teknologi

- Next.js (App Router)
- Supabase (Auth + Postgres + RLS)
- TypeScript

## 📁 Struktur (kort)

- `app/` – Next.js routes (UI + API routes)
- `lib/` – felles logikk (inkl. recurrence/normalisering)
- `supabase/` – (hvis du har) SQL/migrations/policies eller dokumentasjon

> Merk: Strukturen kan avvike litt fra dette, men README-en er skrevet for et “typisk” Next.js/Supabase-oppsett.

---

## ✅ Kom i gang lokalt

### 1) Klon repoet
```bash
git clone <repo-url>
cd <repo-mappe>
