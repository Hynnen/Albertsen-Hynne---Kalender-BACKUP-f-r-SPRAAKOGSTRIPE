import Link from "next/link";
import { PLAN_DEFINITIONS, isEarlybird, EARLYBIRD_ENDS_AT } from "@/lib/plans";

export const metadata = {
  title: "Priser – Familio",
  description: "Se priser og pakker for Familio – familieappen som samler kalender, handleliste, middagsplan og ukepenger i én løsning.",
};

export default function PriserPage() {
  const earlybird = isEarlybird();
  const earlybirdEnds = new Date(EARLYBIRD_ENDS_AT).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" });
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

  const CheckIcon = () => (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, marginTop: 2 }}>
      <circle cx="8" cy="8" r="8" fill="rgba(82,179,117,0.15)" />
      <path d="M4.5 8.5l2.5 2.5 4.5-5" stroke="#52b375" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  const features = [
    "Delt familiekalender med dag-, uke- og månedsvisning",
    "Middagsplanlegging med oppskriftsdatabase",
    "Delt handleliste med kategorier",
    "Ukepenger og oppgaver til barna",
    "Matlager med strekkodeskanning og utløpsvarsler",
    "Barnekontoer uten e-postadresse",
    "Push-varsler og synkronisering mellom enheter",
    "Fungerer som app på iOS og Android (PWA)",
    "Ubegrenset antall familiemedlemmer",
    "Ubegrenset antall hendelser og oppgaver",
  ];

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
        maxWidth: 760, margin: "0 auto",
        padding: "60px 24px 48px", textAlign: "center",
      }}>
        <div style={{
          display: "inline-block", background: "rgba(82,179,117,0.1)", color: "#52b375",
          padding: "4px 14px", borderRadius: 999, fontSize: 13, fontWeight: 600,
          border: "1px solid rgba(82,179,117,0.22)", marginBottom: 20,
        }}>
          Enkel og transparent prising
        </div>
        <h1 style={{
          fontSize: "clamp(30px, 5vw, 46px)", fontWeight: 800,
          margin: "0 0 20px", letterSpacing: "-0.4px", lineHeight: 1.15,
        }}>
          Priser og tjenester
        </h1>
        <p style={{ fontSize: 17, color: "#9ea89f", lineHeight: 1.7, maxWidth: 540, margin: "0 auto" }}>
          Én pakke med alt familien trenger – til en fast pris. Velg den perioden som passer deg best.
        </p>
      </section>

      {/* ── Innhold ── */}
      <section style={{ maxWidth: 760, margin: "0 auto", padding: "0 24px 80px" }}>

        {/* ── Priskort ── */}
        <div style={{
          background: "#161b22",
          border: "2px solid rgba(82,179,117,0.4)",
          borderRadius: 16,
          padding: "32px 28px",
          marginBottom: 24,
          position: "relative",
          overflow: "hidden",
        }}>
          {/* Popular badge */}
          <div style={{
            position: "absolute", top: 0, right: 0,
            background: "#52b375", color: "#fff",
            fontSize: 12, fontWeight: 700,
            padding: "5px 16px",
            borderBottomLeftRadius: 10,
          }}>
            FULL PAKKE
          </div>

          <h2 style={{ fontSize: 24, fontWeight: 800, margin: "0 0 6px" }}>Familio Full pakke</h2>
          <p style={{ color: "#9ea89f", fontSize: 15, margin: "0 0 16px", lineHeight: 1.6 }}>
            Alle funksjoner for hele familien – ingenting holdes tilbake.
          </p>

          {/* Earlybird banner */}
          {earlybird && (
            <div style={{
              background: "rgba(251,191,36,0.1)", border: "1px solid rgba(251,191,36,0.3)",
              borderRadius: 10, padding: "10px 14px", marginBottom: 24,
              display: "flex", alignItems: "center", gap: 10,
            }}>
              <span style={{ fontSize: 18 }}>🐦</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#fbbf24" }}>Earlybird-pris!</div>
                <div style={{ fontSize: 12, color: "#9ea89f" }}>
                  Rabatterte priser til {earlybirdEnds}. Deretter gjelder ordinære priser.
                </div>
              </div>
            </div>
          )}

          {/* Prisvalg */}
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
            marginBottom: 32,
          }}>
            {PLAN_DEFINITIONS.map((plan) => {
              const hasSavings = !!plan.savings;
              const currentPrice = earlybird ? plan.earlybird.price : plan.regular.price;
              const otherPrice = earlybird ? plan.regular.price : null;
              return (
                <div key={plan.id} style={{
                  background: "#0d1117",
                  border: `1px solid ${hasSavings ? "rgba(82,179,117,0.35)" : "#30363d"}`,
                  borderRadius: 12,
                  padding: "18px 16px",
                  textAlign: "center",
                  position: "relative",
                }}>
                  {plan.savings && (
                    <div style={{
                      position: "absolute", top: -10, left: "50%", transform: "translateX(-50%)",
                      background: "rgba(82,179,117,0.15)", color: "#52b375",
                      border: "1px solid rgba(82,179,117,0.3)",
                      fontSize: 11, fontWeight: 700,
                      padding: "2px 10px", borderRadius: 999,
                      whiteSpace: "nowrap",
                    }}>
                      {plan.savings}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: "#9ea89f", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>{plan.label}</div>
                  <div style={{ fontSize: 32, fontWeight: 800, color: hasSavings ? "#52b375" : "#e6edf3", lineHeight: 1 }}>
                    {currentPrice}<span style={{ fontSize: 16, fontWeight: 500, color: "#9ea89f" }}>,-</span>
                  </div>
                  <div style={{ fontSize: 13, color: "#9ea89f", marginTop: 4 }}>{plan.period}</div>
                  {earlybird && otherPrice && (
                    <div style={{ fontSize: 11, color: "#6b7280", marginTop: 6 }}>
                      Ordinær: {otherPrice},-
                    </div>
                  )}
                  {earlybird && (
                    <div style={{ fontSize: 11, color: "#fbbf24", fontWeight: 600, marginTop: 3 }}>Earlybird</div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Hva er inkludert */}
          <div style={{ marginBottom: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#e6edf3", marginBottom: 14 }}>Inkludert i Full pakke:</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
              {features.map((f, i) => (
                <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                  <CheckIcon />
                  <span style={{ fontSize: 14, color: "#9ea89f", lineHeight: 1.45 }}>{f}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Kommende pakker ── */}
        <div style={{
          background: "#161b22",
          border: "1px solid #30363d",
          borderRadius: 12,
          padding: "20px 22px",
          marginBottom: 32,
          display: "flex", gap: 14, alignItems: "flex-start",
        }}>
          <span style={{ fontSize: 22, flexShrink: 0 }}>🔜</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 5 }}>Mindre pakker kommer</div>
            <p style={{ color: "#9ea89f", fontSize: 14, margin: 0, lineHeight: 1.6 }}>
              Vi jobber med muligheten til å abonnere på enkeltfunksjoner eller mindre pakker –
              for eksempel kun kalender eller kun ukepenger. Dette lanseres på et senere tidspunkt.
            </p>
          </div>
        </div>

        {/* ── Abonnementsvilkår ── */}
        <div style={{
          background: "#161b22",
          border: "1px solid #30363d",
          borderRadius: 12,
          padding: "24px 24px 20px",
          marginBottom: 32,
        }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 18px", color: "#e6edf3" }}>
            Abonnement og betaling
          </h2>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

            <div style={{ display: "flex", gap: 14 }}>
              <span style={{
                fontSize: 18, width: 32, height: 32, flexShrink: 0,
                background: "rgba(82,179,117,0.1)", border: "1px solid rgba(82,179,117,0.2)",
                borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
              }}>🔒</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, color: "#e6edf3", marginBottom: 3 }}>Ingen bindingstid</div>
                <p style={{ color: "#9ea89f", fontSize: 14, margin: 0, lineHeight: 1.6 }}>
                  Det er ingen bindingstid på noen av abonnementene. Du betaler for den perioden du velger
                  (månedlig, halvårlig eller årlig), og kan avslutte når som helst.
                </p>
              </div>
            </div>

            <div style={{ height: 1, background: "#21262d" }} />

            <div style={{ display: "flex", gap: 14 }}>
              <span style={{
                fontSize: 18, width: 32, height: 32, flexShrink: 0,
                background: "rgba(82,179,117,0.1)", border: "1px solid rgba(82,179,117,0.2)",
                borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
              }}>🚪</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, color: "#e6edf3", marginBottom: 3 }}>Oppsigelse når som helst</div>
                <p style={{ color: "#9ea89f", fontSize: 14, margin: 0, lineHeight: 1.6 }}>
                  Du kan si opp abonnementet ditt når som helst via kontoinnstillingene.
                  Tilgangen din varer ut den allerede betalte perioden – ingen ekstra kostnader.
                </p>
              </div>
            </div>

            <div style={{ height: 1, background: "#21262d" }} />

            <div style={{ display: "flex", gap: 14 }}>
              <span style={{
                fontSize: 18, width: 32, height: 32, flexShrink: 0,
                background: "rgba(82,179,117,0.1)", border: "1px solid rgba(82,179,117,0.2)",
                borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
              }}>🔄</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, color: "#e6edf3", marginBottom: 3 }}>Endre abonnement</div>
                <p style={{ color: "#9ea89f", fontSize: 14, margin: 0, lineHeight: 1.6 }}>
                  Du kan bytte mellom månedlig, halvårlig og årlig abonnement når som helst.
                  Endringen trer i kraft ved neste fornyelse.
                </p>
              </div>
            </div>

            <div style={{ height: 1, background: "#21262d" }} />

            <div style={{ display: "flex", gap: 14 }}>
              <span style={{
                fontSize: 18, width: 32, height: 32, flexShrink: 0,
                background: "rgba(82,179,117,0.1)", border: "1px solid rgba(82,179,117,0.2)",
                borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
              }}>💳</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, color: "#e6edf3", marginBottom: 3 }}>Betaling</div>
                <p style={{ color: "#9ea89f", fontSize: 14, margin: 0, lineHeight: 1.6 }}>
                  Betaling skjer via Vipps. Abonnementet fornyes automatisk ved slutten av perioden
                  med samme beløp, med mindre det er sagt opp.
                </p>
              </div>
            </div>

          </div>
        </div>

        {/* ── FAQ ── */}
        <div style={{
          background: "#161b22",
          border: "1px solid #30363d",
          borderRadius: 12,
          padding: "24px 24px 20px",
          marginBottom: 40,
        }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 18px", color: "#e6edf3" }}>
            Vanlige spørsmål
          </h2>

          {[
            {
              q: "Gjelder prisen per person eller per familie?",
              a: "Prisen gjelder per familie. Alle familiemedlemmer – foreldre og barn – er inkludert i ett abonnement.",
            },
            {
              q: "Hva skjer med dataene mine hvis jeg avslutter?",
              a: "Du beholder tilgang til familiens data ut den betalte perioden. Etter det vil kontoen bli deaktivert, men dataene kan på forespørsel eksporteres eller slettes.",
            },
            {
              q: "Er det gratis prøveperiode?",
              a: "Vi tilbyr et gratis prøveabonnement ved oppstart. Se forsiden for gjeldende tilbud.",
            },
            {
              q: "Kan jeg bruke Familio uten abonnement?",
              a: "Grunnleggende funksjonalitet kan prøves gratis. Fullt abonnement kreves for å bruke alle funksjoner.",
            },
          ].map((item, i) => (
            <div key={i} style={{ marginBottom: i < 3 ? 16 : 0 }}>
              {i > 0 && <div style={{ height: 1, background: "#21262d", marginBottom: 16 }} />}
              <div style={{ fontWeight: 600, fontSize: 14, color: "#e6edf3", marginBottom: 5 }}>{item.q}</div>
              <p style={{ color: "#9ea89f", fontSize: 14, margin: 0, lineHeight: 1.65 }}>{item.a}</p>
            </div>
          ))}
        </div>

        {/* ── CTA ── */}
        <div style={{
          background: "rgba(82,179,117,0.06)", border: "1px solid rgba(82,179,117,0.2)",
          borderRadius: 16, padding: "32px 28px", textAlign: "center",
        }}>
          <h3 style={{ margin: "0 0 10px", fontSize: 22, fontWeight: 700 }}>Klar til å prøve Familio?</h3>
          <p style={{ color: "#9ea89f", margin: "0 0 24px", fontSize: 15, lineHeight: 1.6 }}>
            Opprett en konto og inviter familien din i dag.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/signup" style={{
              background: "#52b375", color: "#fff",
              textDecoration: "none", fontWeight: 600,
              padding: "11px 28px", borderRadius: 8, fontSize: 15,
            }}>
              Kom i gang gratis
            </Link>
            <Link href="/om" style={{
              background: "transparent", color: "#e6edf3",
              textDecoration: "none", fontWeight: 500,
              padding: "11px 28px", borderRadius: 8, fontSize: 15,
              border: "1px solid #30363d",
            }}>
              Les mer om appen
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
        maxWidth: 760, margin: "0 auto",
      }}>
        <span style={{ fontSize: 13, color: "#374151", fontWeight: 600 }}>
          © {new Date().getFullYear()} Familio
        </span>
        <div style={{ display: "flex", gap: 20 }}>
          <Link href="/landing" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Forside</Link>
          <Link href="/om" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Om appen</Link>
          <Link href="/salgsbetingelser" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Salgsbetingelser</Link>
          <Link href="/login" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Logg inn</Link>
        </div>
      </footer>
    </div>
  );
}
