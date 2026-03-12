import Link from "next/link";

export default function OmPage() {
  const CalIcon = () => (
    <svg viewBox="0 0 512 512" style={{ width: 26, height: 26, flexShrink: 0 }}>
      <rect width="512" height="512" rx="96" fill="#0d1117" />
      <rect x="72" y="120" width="368" height="320" rx="28" fill="#1a1f2b" />
      <rect x="72" y="120" width="368" height="100" rx="28" fill="#52b375" />
      <rect x="72" y="180" width="368" height="40" fill="#52b375" />
      <rect x="168" y="80" width="28" height="80" rx="14" fill="#e6edf3" />
      <rect x="316" y="80" width="28" height="80" rx="14" fill="#e6edf3" />
      <circle cx="164" cy="300" r="20" fill="#e6edf3" />
      <circle cx="256" cy="300" r="20" fill="#e6edf3" />
      <circle cx="348" cy="300" r="20" fill="#e6edf3" />
      <circle cx="164" cy="372" r="20" fill="#52b375" />
      <circle cx="256" cy="372" r="20" fill="#e6edf3" />
      <circle cx="348" cy="372" r="20" fill="#e6edf3" />
    </svg>
  );

  const features: { icon: string; title: string; short: string }[] = [
    { icon: "📅", title: "Familiekalender", short: "Felles kalender med hendelser for hele familien" },
    { icon: "✅", title: "Oppgaver & ukepenger", short: "Oppgaveliste koblet til ukentlig utbetaling til barna" },
    { icon: "🛒", title: "Handleliste", short: "Delt handleliste med kategorier og avhuking i sanntid" },
    { icon: "🍽️", title: "Middagsplanlegging", short: "Ukeplan for middag med oppskriftsdatabase og kalenderintegrasjon" },
    { icon: "👶", title: "Barn-kontoer", short: "Enkle brukerprofiler for barn uten e-post" },
    { icon: "📲", title: "PWA & push-varsler", short: "Fungerer som native app på mobil med push-varsler" },
    { icon: "🔐", title: "Sikker innlogging", short: "E-post, brukernavn eller magic link – flere innloggingsmåter" },
    { icon: "🥫", title: "Matlager", short: "Hold oversikt over matvarer hjemme med utløpsdato og strekkodeskanning" },
    { icon: "⚙️", title: "Adminpanel", short: "Administrer familiemedlemmer, kalendere og invitasjoner" },
  ];

  const divider = (
    <div style={{ height: 1, background: "#21262d", margin: "0 0 48px" }} />
  );

  const sectionTitle = (text: string) => (
    <h3 style={{
      fontSize: 20, fontWeight: 700, margin: "0 0 12px",
      color: "#e6edf3", display: "flex", alignItems: "center", gap: 10,
    }}>
      {text}
    </h3>
  );

  const p = (text: string) => (
    <p style={{ color: "#9ea89f", lineHeight: 1.75, margin: "0 0 16px", fontSize: 15 }}>{text}</p>
  );

  const ul = (items: string[]) => (
    <ul style={{ margin: "0 0 20px", paddingLeft: 20, color: "#9ea89f", lineHeight: 1.8, fontSize: 15 }}>
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ul>
  );

  return (
    <div style={{ background: "#0d1117", color: "#e6edf3", minHeight: "100vh", fontFamily: "system-ui,-apple-system,sans-serif" }}>

      {/* ── Navbar ── */}
      <nav style={{
        position: "sticky", top: 0, zIndex: 100,
        background: "rgba(13,17,23,0.88)", backdropFilter: "blur(14px)",
        borderBottom: "1px solid #21262d",
        padding: "0 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        height: 58,
      }}>
        <Link href="/landing" style={{
          display: "flex", alignItems: "center", gap: 10,
          textDecoration: "none", color: "#e6edf3",
        }}>
          <CalIcon />
          <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.2px" }}>Familio</span>
        </Link>
        <div style={{ display: "flex", gap: 8 }}>
          <Link href="/landing" style={{ color: "#9ea89f", textDecoration: "none", fontSize: 14, padding: "6px 12px" }}>
            ← Forside
          </Link>
          <Link href="/login" style={{
            background: "#52b375", color: "#fff",
            textDecoration: "none", fontSize: 14,
            padding: "7px 18px", borderRadius: 8, fontWeight: 600,
          }}>
            Logg inn
          </Link>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section style={{
        maxWidth: 800, margin: "0 auto",
        padding: "60px 24px 48px", textAlign: "center",
      }}>
        <div style={{
          display: "inline-block", background: "rgba(82,179,117,0.1)", color: "#52b375",
          padding: "4px 14px", borderRadius: 999, fontSize: 13, fontWeight: 600,
          border: "1px solid rgba(82,179,117,0.22)", marginBottom: 20,
        }}>
          Fullstendig oversikt
        </div>
        <h1 style={{
          fontSize: "clamp(30px, 5vw, 46px)", fontWeight: 800,
          margin: "0 0 20px", letterSpacing: "-0.4px", lineHeight: 1.15,
        }}>
          Om Familio
        </h1>
        <p style={{ fontSize: 18, color: "#9ea89f", lineHeight: 1.7, maxWidth: 580, margin: "0 auto" }}>
          Familio er en norsk familieapp som samler alt dere trenger for å organisere
          hverdagen – i én enkel og oversiktlig løsning.
        </p>
      </section>

      {/* ─────────────────────────────────────── */}
      {/* SEKSJON 1: Forenklet oversikt          */}
      {/* ─────────────────────────────────────── */}
      <section style={{ maxWidth: 1000, margin: "0 auto", padding: "0 24px 72px" }}>
        <div style={{
          background: "#161b22", border: "1px solid #30363d",
          borderRadius: 16, padding: "36px 28px", marginBottom: 48,
        }}>
          <h2 style={{ fontSize: 22, fontWeight: 700, margin: "0 0 6px" }}>Hva gjør Familio?</h2>
          <p style={{ color: "#9ea89f", fontSize: 15, margin: "0 0 28px", lineHeight: 1.6 }}>
            Familio gir hele familien én felles plattform for kalender, oppgaver, handlelisteer og
            mye mer. Barna har egne kontoer og kan bidra aktivt – foreldre beholder full kontroll.
          </p>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
            gap: 12,
          }}>
            {features.map((f) => (
              <div key={f.title} style={{
                background: "#0d1117", border: "1px solid #30363d",
                borderRadius: 10, padding: "14px 16px",
                display: "flex", gap: 12, alignItems: "flex-start",
              }}>
                <span style={{ fontSize: 22, flexShrink: 0, lineHeight: 1.2 }}>{f.icon}</span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 3 }}>{f.title}</div>
                  <div style={{ color: "#9ea89f", fontSize: 13, lineHeight: 1.45 }}>{f.short}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ─────────────────────────────────────── */}
        {/* SEKSJON 2: Full beskrivelse            */}
        {/* ─────────────────────────────────────── */}
        <div style={{
          background: "rgba(82,179,117,0.04)", border: "1px solid rgba(82,179,117,0.15)",
          borderRadius: 8, padding: "12px 18px", marginBottom: 40,
        }}>
          <p style={{ margin: 0, fontSize: 14, color: "#9ea89f" }}>
            <span style={{ color: "#52b375", fontWeight: 600 }}>Nedenfor</span> finner du en fullstendig
            og konkret beskrivelse av alle funksjoner i Familio.
          </p>
        </div>

        <h2 style={{ fontSize: 26, fontWeight: 800, margin: "0 0 36px", letterSpacing: "-0.3px" }}>
          Fullstendig beskrivelse
        </h2>

        {/* ── 1. Familiekalender ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("📅 Familiekalender")}
          {p("Hjertet i Familio er den delte familiekalenderen. Alle familiemedlemmer ser hendelser i en felles oversikt, slik at ingen glemmer viktige avtaler.")}
          {ul([
            "Legg til, rediger og slett hendelser – med tittel, tidspunkt, sted og beskrivelse",
            "Støtte for gjentakende hendelser (ukentlig, månedlig osv.)",
            "Fargekoding per kalender – enkel visuell oversikt over hvem som har hva",
            "Hendelser vises i dag-, uke- og månedsvisning",
            "Middagsplaner kan synkroniseres direkte inn i kalenderen",
          ])}
          {divider}
        </div>

        {/* ── 2. Oppgaver & ukepenger ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("✅ Oppgaver & ukepenger")}
          {p("Ukepenger-systemet i Familio er koblet direkte til oppgaver. Barna tjener det de jobber for, og foreldre har full kontroll over godkjenning og utbetaling.")}
          <div style={{ fontWeight: 600, color: "#e6edf3", fontSize: 14, marginBottom: 8 }}>For foreldre:</div>
          {ul([
            "Opprett oppgaver med tittel, beskrivelse og pengebeløp",
            "Sett oppgaver til å gjenta seg automatisk hver uke",
            "Godkjenn eller avvis fullførte oppgaver fra barna",
            "Betal ut ukepenger via Vipps (med lenke) eller marker som manuelt betalt",
            "Full historikk over utbetalinger",
          ])}
          <div style={{ fontWeight: 600, color: "#e6edf3", fontSize: 14, marginBottom: 8 }}>For barn:</div>
          {ul([
            "Se egne oppgaver og hak av dem som fullført",
            "Foreslå nye oppgaver til foreldrene for godkjenning",
            "Se opptjente ukepenger og utbetalingshistorikk",
          ])}
          {divider}
        </div>

        {/* ── 3. Handleliste ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("🛒 Handleliste")}
          {p("Den delte handlelisten gjør det enkelt å koordinere innkjøp. Hvem som helst i familien kan legge til varer, og alle ser oppdateringene umiddelbart.")}
          {ul([
            "Legg til varer enkelt og raskt",
            "Organiser varer i kategorier (frukt, meieri, frys osv.)",
            "Hak av varer under handleturen – listen oppdateres for alle",
            "Tøm fullførte varer med ett trykk",
            "Opprett og slett egne kategorier",
          ])}
          {divider}
        </div>

        {/* ── 4. Middagsplanlegging ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("🍽️ Middagsplanlegging")}
          {p("Slipp å lure på \"hva er det til middag?\" igjen. Familio lar dere planlegge ukens middager og lagre favorittoppskriftene på ett sted.")}
          {ul([
            "Planlegg middag for hver dag i uken",
            "Lagre oppskrifter med navn, ingredienser og fremgangsmåte",
            "Koble middagsplaner til familiekalenderen automatisk",
            "Søk i oppskriftsdatabasen for inspirasjon",
          ])}
          {divider}
        </div>

        {/* ── 5. Barn-kontoer ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("👶 Barn-kontoer")}
          {p("Barna trenger ikke e-postadresse for å bruke Familio. Foreldre (eller admin) oppretter enkle kontoer med brukernavn og passord.")}
          {ul([
            "Admin oppretter barnets konto fra adminpanelet",
            "Barna logger inn med brukernavn + passord – ingen e-post nødvendig",
            "Foreldre kan sette nytt passord for barn når det trengs",
            "Barn kan foreslå oppgaver, men foreldre godkjenner alt",
            "Barnets profil viser opptjente ukepenger og oppgavehistorikk",
          ])}
          {divider}
        </div>

        {/* ── 6. Familieinvitasjoner & adminpanel ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("⚙️ Familieinvitasjoner & adminpanel")}
          {p("En admin (typisk en forelder) administrerer hele familiens oppsett. Nye voksne familiemedlemmer inviteres med en unik lenke.")}
          {ul([
            "Generer invitasjonslenke med angitt rolle (forelder eller barn)",
            "Se alle aktive og brukte invitasjoner",
            "Administrer familiemedlemmer – endre rolle, tilganger og profil",
            "Administrer hvilke kalendere som er tilknyttet familien",
            "Sett prioritetsrekkefølge for kalenderne",
            "Full oversikt i adminpanelet",
          ])}
          {divider}
        </div>

        {/* ── 7. Innlogging & sikkerhet ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("🔐 Innlogging & sikkerhet")}
          {p("Familio støtter tre innloggingsmåter, tilpasset ulike brukeres behov.")}
          {ul([
            "E-post + passord – standard innlogging for voksne",
            "Brukernavn + passord – for barn og brukere uten e-post",
            "Magic link – logg inn med ett klikk via e-postlenke",
            "Glemt passord – tilbakestilling via e-post",
            "Sikker håndtering via Supabase Auth",
          ])}
          {divider}
        </div>

        {/* ── 8. Matlager ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("🥫 Matlager")}
          {p("Familio lar deg holde oversikt over hva dere faktisk har hjemme av matvarer – fordelt på ulike lagersteder som hjemme, hytta eller beredskapslager.")}
          <div style={{ fontWeight: 600, color: "#e6edf3", fontSize: 14, marginBottom: 8 }}>Funksjoner:</div>
          {ul([
            "Legg til varer manuelt eller ved å scanne strekkode med kameraet",
            "Registrer utløpsdato og få push-varsel før varer går ut på dato",
            "Organiser varer i kategorier (samme som handlelisten)",
            "Flere lagersteder – f.eks. Hjemme, Hytta og Beredskapslager",
            "Bruk en vare og legg den automatisk til på handlelisten",
            "Strekkodeskanning via OpenFoodFacts (internasjonal database)",
          ])}
          {divider}
        </div>

        {/* ── 9. PWA & push-varsler ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("📲 PWA & push-varsler")}
          {p("Familio er en Progressive Web App (PWA) – det betyr at den fungerer som en ekte app på mobil og nettbrett, uten App Store eller Google Play.")}
          {ul([
            "Installer direkte fra nettleseren på iPhone (iOS 16.4+) og Android",
            "Fungerer offline – kalender og handleliste er tilgjengelig uten nett",
            "Aktiver push-varsler for å motta viktige meldinger fra familien",
            "Fungerer på alle enheter og nettlesere uten installasjon",
            "Mørkt tema tilpasset moderne skjermer",
          ])}
        </div>

        {/* CTA */}
        <div style={{
          background: "rgba(82,179,117,0.06)", border: "1px solid rgba(82,179,117,0.2)",
          borderRadius: 16, padding: "32px 28px", textAlign: "center",
        }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 22, fontWeight: 700 }}>Klar til å prøve Familio?</h3>
          <p style={{ color: "#9ea89f", margin: "0 0 24px", fontSize: 15 }}>
            Opprett en gratis konto og få din familie i gang på noen minutter.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/signup" style={{
              background: "#52b375", color: "#fff",
              textDecoration: "none", fontWeight: 600,
              padding: "11px 28px", borderRadius: 8, fontSize: 15,
            }}>
              Kom i gang
            </Link>
            <Link href="/priser" style={{
              background: "transparent", color: "#e6edf3",
              textDecoration: "none", fontWeight: 500,
              padding: "11px 28px", borderRadius: 8, fontSize: 15,
              border: "1px solid #30363d",
            }}>
              Se priser
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{
        borderTop: "1px solid #21262d",
        padding: "20px 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexWrap: "wrap", gap: 12,
        maxWidth: 1000, margin: "0 auto",
      }}>
        <span style={{ fontSize: 13, color: "#374151", fontWeight: 600 }}>
          © {new Date().getFullYear()} Familio
        </span>
        <div style={{ display: "flex", gap: 20 }}>
          <Link href="/landing" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Forside</Link>
          <Link href="/priser" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Priser</Link>
          <Link href="/login" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Logg inn</Link>
          <Link href="/signup" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Opprett konto</Link>
        </div>
      </footer>
    </div>
  );
}
