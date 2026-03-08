import Link from "next/link";

export const metadata = {
  title: "Salgsbetingelser – Familio",
  robots: "noindex, nofollow",
};

export default function SalgsbetingelserPage() {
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

  const h2Style: React.CSSProperties = {
    fontSize: 20,
    fontWeight: 700,
    margin: "0 0 10px",
    color: "#e6edf3",
  };

  const pStyle: React.CSSProperties = {
    color: "#9ea89f",
    lineHeight: 1.75,
    margin: "0 0 14px",
    fontSize: 15,
  };

  const ulStyle: React.CSSProperties = {
    margin: "0 0 16px",
    paddingLeft: 20,
    color: "#9ea89f",
    lineHeight: 1.8,
    fontSize: 15,
  };

  const sectionStyle: React.CSSProperties = {
    background: "#161b22",
    border: "1px solid #30363d",
    borderRadius: 12,
    padding: "24px 24px 8px",
    marginBottom: 16,
  };

  const numBadge: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 26,
    height: 26,
    borderRadius: 999,
    background: "rgba(82,179,117,0.15)",
    border: "1px solid rgba(82,179,117,0.3)",
    color: "#52b375",
    fontWeight: 700,
    fontSize: 13,
    flexShrink: 0,
    marginRight: 10,
  };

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
        padding: "52px 24px 36px", textAlign: "center",
      }}>
        <div style={{
          display: "inline-block", background: "rgba(82,179,117,0.1)", color: "#52b375",
          padding: "4px 14px", borderRadius: 999, fontSize: 13, fontWeight: 600,
          border: "1px solid rgba(82,179,117,0.22)", marginBottom: 20,
        }}>
          Sist oppdatert: Mars 2026
        </div>
        <h1 style={{
          fontSize: "clamp(28px, 5vw, 42px)", fontWeight: 800,
          margin: "0 0 16px", letterSpacing: "-0.4px", lineHeight: 1.15,
        }}>
          Salgsbetingelser
        </h1>
        <p style={{ fontSize: 16, color: "#9ea89f", lineHeight: 1.7, maxWidth: 560, margin: "0 auto" }}>
          Disse betingelsene gjelder for kjøp av abonnement på Familio og regulerer
          forholdet mellom selger og kjøper.
        </p>
      </section>

      {/* ── Innhold ── */}
      <section style={{ maxWidth: 800, margin: "0 auto", padding: "0 24px 72px" }}>

        {/* 1. Parter */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>1</span>Parter
          </h2>
          <p style={pStyle}>Selger er:</p>
          <div style={{
            background: "#0d1117", border: "1px solid #30363d",
            borderRadius: 8, padding: "14px 16px", marginBottom: 16,
            fontSize: 14, color: "#9ea89f", lineHeight: 1.9,
          }}>
            Hynnen.com Alexander Hynne<br />
            Organisasjonsnummer: 999000130<br />
            E-post: hei@hynnen.com<br />
            Nettside: https://familio.no
          </div>
          <p style={pStyle}>
            Heretter omtalt som &quot;Selger&quot; eller &quot;Familio&quot;.
          </p>
          <p style={pStyle}>
            Kjøper er den personen som registrerer seg og betaler for abonnement på tjenesten,
            heretter omtalt som &quot;Kjøper&quot; eller &quot;Bruker&quot;.
          </p>
        </div>

        {/* 2. Om tjenesten */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>2</span>Om tjenesten
          </h2>
          <p style={pStyle}>
            Familio er en digital familietjeneste levert via nettleser og som Progressive Web App (PWA).
          </p>
          <p style={{ ...pStyle, marginBottom: 8 }}>Tjenesten inkluderer blant annet:</p>
          <ul style={ulStyle}>
            <li>Delt familiekalender</li>
            <li>Oppgaver og ukepenger for barn</li>
            <li>Handleliste</li>
            <li>Middagsplanlegging og oppskrifter</li>
            <li>Matlager med utløpsvarsler</li>
            <li>Familiekontoer og invitasjoner</li>
            <li>Push-varsler og synkronisering mellom enheter</li>
          </ul>
          <p style={pStyle}>
            Tjenesten leveres digitalt og krever internettforbindelse for full funksjonalitet.
          </p>
        </div>

        {/* 3. Betaling */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>3</span>Betaling
          </h2>
          <p style={pStyle}>
            Betaling for abonnement skjer via Vipps eller andre tilgjengelige betalingsmetoder
            som tilbys i tjenesten.
          </p>
          <p style={pStyle}>
            Pris for abonnement oppgis tydelig før kjøp gjennomføres.
          </p>
          <p style={{ ...pStyle, marginBottom: 8 }}>Ved abonnement:</p>
          <ul style={ulStyle}>
            <li>Betaling skjer forskuddsvis for hver abonnementsperiode.</li>
            <li>Beløpet trekkes automatisk ved starten av hver nye periode.</li>
            <li>Abonnementet løper til det blir sagt opp eller satt på pause av brukeren.</li>
            <li>Kvittering sendes elektronisk.</li>
          </ul>
          <p style={pStyle}>
            Selger forbeholder seg retten til å justere prisene.
            Prisendringer varsles minst 30 dager før de trer i kraft.
          </p>
        </div>

        {/* 4. Levering */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>4</span>Levering
          </h2>
          <p style={pStyle}>Familio leveres som en digital tjeneste.</p>
          <p style={pStyle}>
            Tilgang til tjenesten gis umiddelbart etter at betaling er registrert.
          </p>
          <p style={pStyle}>
            Leveringen anses som gjennomført når brukeren har fått tilgang til kontoen
            og funksjonene i tjenesten.
          </p>
        </div>

        {/* 5. Abonnement */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>5</span>Abonnement
          </h2>
          <p style={pStyle}>Familio tilbys som et løpende abonnement.</p>

          <p style={{ color: "#e6edf3", fontWeight: 600, fontSize: 14, margin: "0 0 6px" }}>Bindingstid</p>
          <p style={pStyle}>Det er ingen bindingstid.</p>

          <p style={{ color: "#e6edf3", fontWeight: 600, fontSize: 14, margin: "0 0 6px" }}>Oppsigelse</p>
          <p style={pStyle}>Abonnementet kan sies opp når som helst via brukerens kontoinnstillinger.</p>
          <p style={{ ...pStyle, marginBottom: 8 }}>Ved oppsigelse:</p>
          <ul style={ulStyle}>
            <li>Abonnementet fortsetter frem til slutten av den allerede betalte perioden.</li>
            <li>Det vil ikke bli gjort nye trekk etter dette.</li>
          </ul>

          <p style={{ color: "#e6edf3", fontWeight: 600, fontSize: 14, margin: "0 0 6px" }}>Pause</p>
          <p style={pStyle}>
            Brukeren kan velge å pause abonnementet dersom denne funksjonen tilbys i tjenesten.
          </p>

          <p style={{ color: "#e6edf3", fontWeight: 600, fontSize: 14, margin: "0 0 6px" }}>Endringer</p>
          <p style={pStyle}>
            Selger kan gjøre endringer i abonnementet, funksjoner eller prisstruktur.
            Vesentlige endringer varsles i rimelig tid før de trer i kraft.
          </p>
        </div>

        {/* 6. Angrerett */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>6</span>Angrerett
          </h2>
          <p style={pStyle}>
            I henhold til angrerettloven har forbrukeren normalt 14 dagers angrerett
            ved kjøp på nett.
          </p>
          <p style={pStyle}>
            Ved kjøp av digital tjeneste som leveres umiddelbart, samtykker brukeren til
            at leveringen starter før angrefristen utløper.
          </p>
          <p style={pStyle}>
            Dette innebærer at angreretten kan falle bort når tjenesten er tatt i bruk.
          </p>
          <p style={pStyle}>
            Hvis angreretten fortsatt gjelder og ønskes brukt, må melding sendes til selger
            innen 14 dager etter kjøpet.
          </p>
        </div>

        {/* 7. Retur */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>7</span>Retur
          </h2>
          <p style={pStyle}>
            Familio leverer digitale tjenester. Det finnes derfor ingen fysisk vare som kan returneres.
          </p>
          <p style={pStyle}>
            Eventuelle refusjoner vurderes individuelt dersom feil eller tekniske problemer gjør
            at tjenesten ikke fungerer som forventet.
          </p>
        </div>

        {/* 8. Reklamasjon og feil */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>8</span>Reklamasjon og feil i tjenesten
          </h2>
          <p style={pStyle}>
            Hvis det oppstår feil eller mangler ved tjenesten, skal brukeren kontakte selger
            innen rimelig tid etter at feilen ble oppdaget.
          </p>
          <p style={{ ...pStyle, marginBottom: 8 }}>Reklamasjon sendes til:</p>
          <div style={{
            background: "#0d1117", border: "1px solid #30363d",
            borderRadius: 8, padding: "12px 16px", marginBottom: 16,
            fontSize: 14, color: "#9ea89f",
          }}>
            E-post: alex@hynnen.com
          </div>
          <p style={pStyle}>Selger vil forsøke å rette feilen innen rimelig tid.</p>
          <p style={{ ...pStyle, marginBottom: 8 }}>
            Dersom tjenesten har en vesentlig mangel som ikke rettes, kan brukeren ha rett til:
          </p>
          <ul style={ulStyle}>
            <li>Prisavslag</li>
            <li>Refusjon for gjeldende periode</li>
            <li>Oppsigelse av abonnement</li>
          </ul>
        </div>

        {/* 9. Brukeransvar */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>9</span>Brukeransvar
          </h2>
          <p style={{ ...pStyle, marginBottom: 8 }}>Brukeren er ansvarlig for:</p>
          <ul style={ulStyle}>
            <li>Å holde innloggingsinformasjon sikker</li>
            <li>Bruk av kontoen</li>
            <li>Informasjon som legges inn i tjenesten</li>
          </ul>
          <p style={pStyle}>
            Familio lagrer og behandler brukerdata i henhold til gjeldende personvernlovgivning.
          </p>
        </div>

        {/* 10. Endringer i tjenesten */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>10</span>Endringer i tjenesten
          </h2>
          <p style={pStyle}>Familio kan videreutvikles og endres over tid.</p>
          <p style={{ ...pStyle, marginBottom: 8 }}>Selger forbeholder seg retten til å:</p>
          <ul style={ulStyle}>
            <li>Legge til nye funksjoner</li>
            <li>Endre eksisterende funksjoner</li>
            <li>Forbedre eller fjerne funksjonalitet</li>
          </ul>
          <p style={pStyle}>
            Endringer gjøres for å forbedre tjenesten og brukeropplevelsen.
          </p>
        </div>

        {/* 11. Personvern */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>11</span>Personvern
          </h2>
          <p style={pStyle}>
            Behandling av personopplysninger reguleres av Familios personvernerklæring,
            som er tilgjengelig på nettstedet.
          </p>
        </div>

        {/* 12. Konfliktløsning */}
        <div style={sectionStyle}>
          <h2 style={{ ...h2Style, display: "flex", alignItems: "center" }}>
            <span style={numBadge}>12</span>Konfliktløsning
          </h2>
          <p style={pStyle}>
            Eventuelle tvister mellom partene skal først forsøkes løst i minnelighet.
          </p>
          <p style={{ ...pStyle, marginBottom: 8 }}>Hvis dette ikke fører frem, kan saken bringes inn for:</p>
          <div style={{
            background: "#0d1117", border: "1px solid #30363d",
            borderRadius: 8, padding: "14px 16px", marginBottom: 16,
            fontSize: 14, color: "#9ea89f", lineHeight: 2,
          }}>
            Forbrukertilsynet<br />
            <a href="https://www.forbrukertilsynet.no" target="_blank" rel="noopener noreferrer"
              style={{ color: "#52b375", textDecoration: "none" }}>
              www.forbrukertilsynet.no
            </a>
            <br /><br />
            eller<br /><br />
            Forbrukerklageutvalget
          </div>
          <p style={pStyle}>Tvister skal løses i henhold til norsk lov.</p>
        </div>

      </section>

      {/* ── Footer ── */}
      <footer style={{
        borderTop: "1px solid #21262d",
        padding: "20px 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexWrap: "wrap", gap: 12,
        maxWidth: 800, margin: "0 auto",
      }}>
        <span style={{ fontSize: 13, color: "#374151", fontWeight: 600 }}>
          © {new Date().getFullYear()} Familio
        </span>
        <div style={{ display: "flex", gap: 20 }}>
          <Link href="/landing" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Forside</Link>
          <Link href="/login" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Logg inn</Link>
          <Link href="/signup" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Opprett konto</Link>
        </div>
      </footer>
    </div>
  );
}
