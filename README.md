# Ukeplan (Google Calendar hub)

En enkel ukeplan/nettapp for iPad, med Google-innlogging, les/skriv av avtaler, rediger/slett og farge per deltaker.

## Kom i gang

1. Opprett et Google Cloud-prosjekt. Aktiver **Google Calendar API**.
2. Lag **OAuth Client (Web)**:
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/callback`
3. Lag `.env.local` i prosjektroten:

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
OAUTH_REDIRECT=http://localhost:3000/api/auth/callback
ENCRYPTION_KEY_BASE64=... # 32 bytes base64
SESSION_COOKIE_NAME=ukep_rt
```

4. Installer og kjør:
```
npm install
npm run dev
```

## Produksjon

- Oppdater OAuth-innstillinger med din produksjonsdomene og redirect.
- Sett env-variablene i hosting (Vercel/Fly/Netlify).

## Sikkerhet

- Refresh token lagres kryptert i HttpOnly-cookie (AES-256-GCM).
- Ingen tokens i localStorage.

## Bruk

- Logg inn, velg kalender, se ukevisning.
- Klikk en hendelse for å redigere/slette.
- Opprett nye via skjema. All-day støttes.
