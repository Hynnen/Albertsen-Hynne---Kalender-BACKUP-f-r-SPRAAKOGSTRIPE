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
    { icon: "📅", title: "Familiekalender", short: "Tre visninger: personoversikt, full ukesvisning og månedsoversikt" },
    { icon: "✅", title: "Oppgaver & ukepenger", short: "Enkeltoppgaver og oppgavelister koblet til ukentlig utbetaling" },
    { icon: "🛒", title: "Handleliste", short: "Delt handleliste med kategorier, integrert med matlager og middagsplan" },
    { icon: "🍽️", title: "Middagsplanlegging", short: "Ukeplan med oppskrifter – send ingredienser rett til handlelisten" },
    { icon: "🥫", title: "Matlager", short: "Strekkodeskanning, utløpsdato og direkte kobling til handlelisten" },
    { icon: "👶", title: "Barn-kontoer", short: "Enkle brukerprofiler for barn uten e-post" },
    { icon: "📲", title: "PWA & push-varsler", short: "Fungerer som native app på mobil med push-varsler" },
    { icon: "🔐", title: "Sikker innlogging", short: "E-post, brukernavn eller magic link – flere innloggingsmåter" },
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

  const subTitle = (text: string) => (
    <div style={{ fontWeight: 600, color: "#e6edf3", fontSize: 14, marginBottom: 8 }}>{text}</div>
  );

  const p = (text: string) => (
    <p style={{ color: "#9ea89f", lineHeight: 1.75, margin: "0 0 16px", fontSize: 15 }}>{text}</p>
  );

  const ul = (items: string[]) => (
    <ul style={{ margin: "0 0 20px", paddingLeft: 20, color: "#9ea89f", lineHeight: 1.8, fontSize: 15 }}>
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ul>
  );

  const integrationBadge = (text: string) => (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      background: "rgba(82,179,117,0.08)", border: "1px solid rgba(82,179,117,0.2)",
      borderRadius: 6, padding: "4px 10px", fontSize: 12, color: "#52b375",
      fontWeight: 600, marginBottom: 14,
    }}>
      🔗 {text}
    </div>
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
          hverdagen – i én enkel og oversiktlig løsning, der delene snakker sammen.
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
            Familio gir hele familien én felles plattform for kalender, oppgaver, handleliste, middagsplan og matlager –
            der alle delene er koblet sammen. Barna har egne kontoer og kan bidra aktivt – foreldre beholder full kontroll.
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

        {/* Integrasjonskort */}
        <div style={{
          background: "rgba(82,179,117,0.04)", border: "1px solid rgba(82,179,117,0.15)",
          borderRadius: 12, padding: "20px 24px", marginBottom: 48,
          display: "grid", gap: 10,
        }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#52b375", marginBottom: 4 }}>
            🔗 Alt snakker sammen
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {[
              "Planlegg middag → ingredienser sendes rett til handlelisten med ett trykk",
              "Bruk en vare fra matlageret → den havner automatisk på handlelisten",
              "Middagsplan vises direkte i familiekalenderen – ingen dobbeltregistrering",
              "Handlelisten sjekker matlageret – unngå å kjøpe noe du allerede har",
            ].map((item, i) => (
              <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", color: "#9ea89f", fontSize: 14, lineHeight: 1.5 }}>
                <span style={{ color: "#52b375", flexShrink: 0, marginTop: 1 }}>✓</span>
                {item}
              </div>
            ))}
          </div>
        </div>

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
          {p("Hjertet i Familio er den delte familiekalenderen. Alle familiemedlemmer ser hendelser i en felles oversikt – med tre ulike visninger tilpasset ulike situasjoner.")}

          {subTitle("Tre kalendervisninger:")}
          {ul([
            "Personvisning – se hva hvert enkelt familiemedlem har i uken. Perfekt for å holde oversikt over hvem som er hvor.",
            "Full ukeoversikt – alle hendelser samlet i én kompakt uke-oversikt. Egnet for storskjerm og planlegging.",
            "Månedsoversikt – se hele måneden på ett blikk med alle hendelser fordelt på dager.",
          ])}

          {subTitle("Kalender-funksjoner:")}
          {ul([
            "Legg til, rediger og slett hendelser – med tittel, tidspunkt, sted og beskrivelse",
            "Støtte for gjentakende hendelser (daglig, ukentlig, månedlig osv.)",
            "Fargekoding per kalender – enkel visuell oversikt over hvem som har hva",
            "Naviger mellom uker ved å sveipe (mobil) eller trykke på piltastene",
            "Middagsplaner synkroniseres direkte inn i kalenderen – ingen dobbeltregistrering",
            "Flere kalendere per familie – én for felles hendelser, én per person, én for fritidsaktiviteter osv.",
          ])}
          {divider}
        </div>

        {/* ── 2. Oppgaver & ukepenger ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("✅ Oppgaver & ukepenger")}
          {p("Ukepenger-systemet i Familio er koblet direkte til oppgaver. Barna tjener det de jobber for, og foreldre har full kontroll over godkjenning og utbetaling.")}

          {subTitle("Enkeltoppgaver:")}
          {ul([
            "Opprett oppgaver med tittel, belønning og antall ganger oppgaven må utføres",
            "Sett oppgaver til å gjenta seg automatisk hver uke",
            "Barn haker av oppgaven – foreldre godkjenner (eller avviser)",
            "Delvis godkjenning: foresatte kan godkjenne selv om oppgaven ikke er helt ferdig, og justere beløpet",
          ])}

          {subTitle("Oppgavelister – flere oppgaver med én felles belønning:")}
          {ul([
            "Grupper flere oppgaver i én liste (f.eks. «Ukentlige plikter»)",
            "Hvert listepunkt kan ha sitt eget antall ganger det må utføres",
            "Hele listen har én felles belønning – barnet tjener den når alt er gjort",
            "Delvis fullføring: foreldre kan godkjenne selv om ikke alt er fullført, og velge redusert belønning",
            "Lister kan gjentas automatisk ukentlig",
          ])}

          {subTitle("Oppgavemaler:")}
          {ul([
            "Lagre enkeltoppgaver som maler – inkludert antall ganger og standard belønning",
            "Lagre hele lister som maler – med alle oppgavepunkter og standardbelønning",
            "Tildel fra mal med ett trykk – alt er forhåndsutfylt, juster om ønskelig",
          ])}

          {subTitle("For barn:")}
          {ul([
            "Se egne oppgaver og hak av dem som fullført",
            "Foreslå nye oppgaver til foreldrene for godkjenning",
            "Se opptjente ukepenger og utbetalingshistorikk",
          ])}

          {subTitle("Utbetaling:")}
          {ul([
            "Betal ut ukepenger via Vipps (med direktelenke) eller marker som manuelt betalt",
            "Full historikk over utbetalinger per barn",
          ])}
          {divider}
        </div>

        {/* ── 3. Handleliste ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("🛒 Handleliste")}
          {integrationBadge("Integrert med matlager og middagsplan")}
          {p("Den delte handlelisten er mer enn en enkel liste – den er koblet til matlageret og middagsplanen slik at du alltid handler det du faktisk trenger.")}

          {subTitle("Grunnfunksjoner:")}
          {ul([
            "Legg til varer enkelt og raskt – alle i familien kan legge til",
            "Organiser varer i kategorier (frukt/grønt, meieri, frys, bakevarer osv.)",
            "Hak av varer under handleturen – listen oppdateres for alle i sanntid",
            "Tøm fullførte varer med ett trykk",
            "Opprett og slett egne kategorier",
          ])}

          {subTitle("Integrert med resten av appen:")}
          {ul([
            "Send ingredienser fra en middagsoppskrift rett til handlelisten – velg hvilken uke du handler for",
            "Bruk en vare i matlageret → legges automatisk til på handlelisten",
            "Unngå å kjøpe det du allerede har – se matlager-status under handlelisten",
          ])}
          {divider}
        </div>

        {/* ── 4. Middagsplanlegging ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("🍽️ Middagsplanlegging")}
          {integrationBadge("Integrert med kalender og handleliste")}
          {p("Slipp å lure på «hva er det til middag?» igjen. Familio lar dere planlegge ukens middager, bygge en oppskriftsdatabase og sende ingredienser rett til handlelisten.")}

          {subTitle("Ukeplan:")}
          {ul([
            "Planlegg middag for hver dag i uken",
            "Velg fra oppskriftsdatabasen eller skriv inn en rask tekst",
            "Middagsplanen vises direkte i familiekalenderen",
            "Naviger mellom uker og planlegg fremover",
          ])}

          {subTitle("Oppskriftsdatabase:")}
          {ul([
            "Lagre oppskrifter med navn, ingredienser (med mengde og enhet) og fremgangsmåte",
            "Søk i oppskriftsdatabasen for inspirasjon",
            "Send alle ingredienser til handlelisten med ett trykk – tilpasset antall porsjoner",
          ])}

          {subTitle("Middagstips:")}
          {ul([
            "Bla gjennom familiens lagrede oppskrifter for inspirasjon",
            "Se hva dere lagde tidligere uker",
          ])}
          {divider}
        </div>

        {/* ── 5. Matlager ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("🥫 Matlager")}
          {integrationBadge("Integrert med handleliste og middagsplan")}
          {p("Familio lar deg holde oversikt over hva dere faktisk har hjemme av matvarer. Matlageret er koblet til handlelisten slik at du alltid handler riktig – og aldri for mye.")}

          {subTitle("Legg inn varer:")}
          {ul([
            "Legg til varer manuelt med navn, kategori, mengde og utløpsdato",
            "Scan strekkode med kameraet – henter produktinfo automatisk via OpenFoodFacts",
            "Organiser varer i kategorier (samme som handlelisten)",
          ])}

          {subTitle("Oversikt og varsler:")}
          {ul([
            "Se alt du har på lager samlet per kategori",
            "Registrer utløpsdato og få push-varsel i god tid før varen går ut",
            "Flere lagersteder – f.eks. Hjemme, Hytta og Beredskapslager",
          ])}

          {subTitle("Integrert med handleliste:")}
          {ul([
            "«Bruk vare»-knapp registrerer forbruk og legger varen på handlelisten automatisk",
            "Se matlager-beholdning direkte fra handlelisten – unngå dobbeltinnkjøp",
          ])}
          {divider}
        </div>

        {/* ── 6. Barn-kontoer ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("👶 Barn-kontoer")}
          {p("Barna trenger ikke e-postadresse for å bruke Familio. Foreldre (eller admin) oppretter enkle kontoer med brukernavn og passord.")}
          {ul([
            "Admin oppretter barnets konto fra adminpanelet",
            "Barna logger inn med brukernavn + passord – ingen e-post nødvendig",
            "Foreldre kan sette nytt passord for barn når det trengs",
            "Barn kan foreslå oppgaver, men foreldre godkjenner alt",
            "Barnets profil viser opptjente ukepenger, oppgavelister og historikk",
          ])}
          {divider}
        </div>

        {/* ── 7. Familieinvitasjoner & adminpanel ── */}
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

        {/* ── 8. Innlogging & sikkerhet ── */}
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

        {/* ── 9. PWA & push-varsler ── */}
        <div style={{ marginBottom: 48 }}>
          {sectionTitle("📲 PWA & push-varsler")}
          {p("Familio er en Progressive Web App (PWA) – det betyr at den fungerer som en ekte app på mobil og nettbrett, uten App Store eller Google Play.")}
          {ul([
            "Installer direkte fra nettleseren på iPhone (iOS 16.4+) og Android",
            "Aktiver push-varsler for å motta viktige meldinger – nye oppgaver, utløpte matvarer og mer",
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
