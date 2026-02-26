"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type LoginMode = "password" | "username" | "magic";

const FEATURES = [
  {
    icon: "📅",
    title: "Familiekalender",
    desc: "Felles oversikt over alt som skjer. Legg til hendelser, se hverandres aktiviteter og hold hele familien oppdatert.",
  },
  {
    icon: "✅",
    title: "Oppgaver & ukepenger",
    desc: "Barna fullfører oppgaver og tjener ukepenger. Foreldre godkjenner og betaler ut via Vipps eller manuelt.",
  },
  {
    icon: "🛒",
    title: "Handleliste",
    desc: "Delt handleliste med kategorier. Hak av varer i butikken – alle i familien ser oppdateringen i sanntid.",
  },
  {
    icon: "🍽️",
    title: "Middagsplanlegging",
    desc: "Planlegg ukens middager og lagre favorittoppskrifter. Synkroniser middagsplaner direkte med familiekalenderen.",
  },
  {
    icon: "👶",
    title: "Barn-kontoer",
    desc: "Egne kontoer for barna med enkelt brukernavn og passord. Ingen e-postadresse nødvendig for barna.",
  },
  {
    icon: "📲",
    title: "App på alle enheter",
    desc: "Installer Familio som app på mobil og nettbrett. Fungerer offline og sender push-varsler til hele familien.",
  },
];

const CalIcon = () => (
  <svg viewBox="0 0 512 512" style={{ width: 30, height: 30, flexShrink: 0 }}>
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

export default function LandingClient() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Login state
  const [mode, setMode] = useState<LoginMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [usernamePassword, setUsernamePassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginInfo, setLoginInfo] = useState<string | null>(null);

  const emailRedirectTo = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/auth/callback?next=/`;
  }, []);

  useEffect(() => {
    // Kjøres som installert PWA (standalone/fullscreen): hopp over landingssiden
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      (navigator as any).standalone === true; // iOS Safari

    if (isStandalone) {
      router.replace("/");
      return;
    }

    supabaseBrowser.auth.getSession().then(({ data }) => {
      setIsLoggedIn(!!data.session);
      setAuthChecking(false);
    });
  }, []);

  if (authChecking) {
    return (
      <div style={{ minHeight: "100vh", background: "#0d1117", display: "grid", placeItems: "center" }}>
        <div style={{ color: "#52b375", fontSize: 28, fontWeight: 300, letterSpacing: 2 }}>Familio</div>
      </div>
    );
  }

  function resetLogin() { setLoginError(null); setLoginInfo(null); }

  async function onLoginPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); resetLogin();
    const { error } = await supabaseBrowser.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setLoginError("Feil e-post eller passord.");
    router.replace("/");
  }

  async function onLoginUsername(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); resetLogin();
    const clean = username.trim().replace(/^@+/, "").toLowerCase();
    const res = await fetch(`/api/auth/lookup-username?username=${encodeURIComponent(clean)}`);
    if (!res.ok) { setBusy(false); setLoginError("Ukjent brukernavn."); return; }
    const { email: internalEmail } = await res.json();
    const { error } = await supabaseBrowser.auth.signInWithPassword({ email: internalEmail, password: usernamePassword });
    setBusy(false);
    if (error) return setLoginError("Feil brukernavn eller passord.");
    router.replace("/");
  }

  async function onSendMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); resetLogin();
    const normEmail = email.replace(/\s+/g, "").trim().toLowerCase();
    const { error } = await supabaseBrowser.auth.signInWithOtp({
      email: normEmail,
      options: { emailRedirectTo, shouldCreateUser: false },
    });
    setBusy(false);
    if (error) return setLoginError(error.message);
    setLoginInfo("Sjekk e-posten din – vi har sendt en innloggingslenke.");
  }

  async function onForgotPassword() {
    if (!email.trim()) { setLoginError("Skriv inn e-post først."); return; }
    setBusy(true); resetLogin();
    const { error } = await supabaseBrowser.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback`,
    });
    setBusy(false);
    if (error) return setLoginError(error.message);
    setLoginInfo("Vi har sendt en e-post for å tilbakestille passordet ditt.");
  }

  const formSubmit =
    mode === "password" ? onLoginPassword :
    mode === "username" ? onLoginUsername :
    onSendMagicLink;

  const inp: React.CSSProperties = {
    padding: "10px 12px",
    borderRadius: 8,
    border: "1px solid #30363d",
    background: "#0d1117",
    color: "#e6edf3",
    fontSize: 15,
    width: "100%",
    boxSizing: "border-box",
    outline: "none",
  };

  return (
    <div style={{ background: "#0d1117", color: "#e6edf3", minHeight: "100vh", fontFamily: "system-ui,-apple-system,sans-serif" }}>
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .fade-up { animation: fadeUp 0.5s ease-out both; }
        .fade-up-d1 { animation-delay: 0.1s; }
        .fade-up-d2 { animation-delay: 0.2s; }
        .fade-up-d3 { animation-delay: 0.3s; }
        input::placeholder { color: #4b5563; }
        input:focus { border-color: #52b375 !important; }
        .feat-card:hover { border-color: #52b375 !important; transform: translateY(-2px); transition: all 0.2s; }
        a { transition: opacity 0.15s; }
        a:hover { opacity: 0.75; }
      `}</style>

      {/* ── Navbar ── */}
      <nav style={{
        position: "sticky", top: 0, zIndex: 100,
        background: "rgba(13,17,23,0.88)", backdropFilter: "blur(14px)",
        borderBottom: "1px solid #21262d",
        padding: "0 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        height: 58,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <CalIcon />
          <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.3px" }}>Familio</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Link href="/om" style={{
            color: "#9ea89f", textDecoration: "none", fontSize: 14,
            padding: "6px 12px", borderRadius: 8,
          }}>
            Om appen
          </Link>
          {isLoggedIn ? (
            <Link href="/" style={{
              background: "#52b375", color: "#fff",
              textDecoration: "none", fontSize: 14,
              padding: "7px 18px", borderRadius: 8, fontWeight: 600,
            }}>
              Gå til appen
            </Link>
          ) : (
            <a href="#login" style={{
              background: "#52b375", color: "#fff",
              textDecoration: "none", fontSize: 14,
              padding: "7px 18px", borderRadius: 8, fontWeight: 600,
            }}>
              Logg inn
            </a>
          )}
        </div>
      </nav>

      {/* ── Hero + Login ── */}
      <section style={{
        maxWidth: 1100, margin: "0 auto",
        padding: "64px 24px 48px",
        display: "flex", flexWrap: "wrap", gap: 48,
        alignItems: "flex-start",
      }}>
        {/* Hero text */}
        <div className="fade-up" style={{ flex: "1 1 340px", paddingTop: 4 }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 6,
            background: "rgba(82,179,117,0.1)", color: "#52b375",
            padding: "4px 14px", borderRadius: 999, fontSize: 13, fontWeight: 600,
            border: "1px solid rgba(82,179,117,0.22)", marginBottom: 24,
          }}>
            <span>✦</span> Familieapp
          </div>
          <h1 style={{
            fontSize: "clamp(34px, 5vw, 54px)", fontWeight: 800,
            lineHeight: 1.12, margin: "0 0 22px", letterSpacing: "-0.5px",
          }}>
            Din families<br />
            <span style={{ color: "#52b375" }}>digitale knutepunkt</span>
          </h1>
          <p style={{
            fontSize: 17, color: "#9ea89f", lineHeight: 1.7,
            margin: "0 0 32px", maxWidth: 460,
          }}>
            Familio samler familiekalender, oppgaver, ukepenger, handleliste og middagsplanlegging
            – alt på ett sted, for hele familien.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 32 }}>
            {["📅 Kalender", "✅ Ukepenger", "🛒 Handleliste", "🍽️ Middag"].map((t) => (
              <span key={t} style={{
                background: "#1a1f2b", border: "1px solid #30363d",
                borderRadius: 999, padding: "5px 14px", fontSize: 13, color: "#9ea89f",
              }}>{t}</span>
            ))}
          </div>
          <Link href="/om" style={{
            display: "inline-flex", alignItems: "center", gap: 6,
            color: "#52b375", textDecoration: "none", fontSize: 15, fontWeight: 500,
          }}>
            Les mer om Familio <span style={{ fontSize: 18 }}>→</span>
          </Link>
        </div>

        {/* ── Login card / Logged-in card ── */}
        {isLoggedIn ? (
          <div className="fade-up fade-up-d2" style={{
            flex: "1 1 320px", background: "#161b22",
            border: "1px solid #30363d", borderRadius: 16,
            padding: "28px 24px", scrollMarginTop: 72,
            boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
            display: "flex", flexDirection: "column", alignItems: "center",
            textAlign: "center", gap: 16,
          }}>
            <div style={{ fontSize: 44 }}>👋</div>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Velkommen tilbake!</h2>
            <p style={{ color: "#9ea89f", fontSize: 14, margin: 0, lineHeight: 1.6 }}>
              Du er allerede logget inn. Gå tilbake til appen for å se familiekalenderen din.
            </p>
            <Link href="/" style={{
              display: "block", width: "100%", boxSizing: "border-box",
              background: "#52b375", color: "#fff", textDecoration: "none",
              borderRadius: 8, padding: "12px 16px", fontSize: 15,
              fontWeight: 600, textAlign: "center",
            }}>
              Gå til appen →
            </Link>
          </div>
        ) : (
          <div id="login" className="fade-up fade-up-d2" style={{
            flex: "1 1 320px", background: "#161b22",
            border: "1px solid #30363d", borderRadius: 16,
            padding: "28px 24px", scrollMarginTop: 72,
            boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
          }}>
            <h2 style={{ marginTop: 0, marginBottom: 6, fontSize: 22, fontWeight: 700 }}>Logg inn</h2>
            <p style={{ color: "#9ea89f", fontSize: 13, marginTop: 0, marginBottom: 20 }}>
              Logg inn med e-post, brukernavn eller magic link.
            </p>

            {/* Mode tabs */}
            <div style={{ display: "flex", gap: 6, marginBottom: 20, flexWrap: "wrap" }}>
              {(["password", "username", "magic"] as LoginMode[]).map((m) => (
                <button key={m} type="button"
                  onClick={() => { setMode(m); resetLogin(); }}
                  style={{
                    padding: "6px 13px", borderRadius: 8,
                    border: `1px solid ${mode === m ? "#52b375" : "#30363d"}`,
                    background: mode === m ? "rgba(82,179,117,0.12)" : "transparent",
                    color: mode === m ? "#52b375" : "#9ea89f",
                    fontSize: 13, cursor: "pointer", fontWeight: mode === m ? 600 : 400,
                  }}
                >
                  {m === "password" ? "Passord" : m === "username" ? "Brukernavn" : "Magic link"}
                </button>
              ))}
            </div>

            <form onSubmit={formSubmit} style={{ display: "grid", gap: 12 }}>
              {(mode === "password" || mode === "magic") && (
                <label style={{ display: "grid", gap: 5 }}>
                  <span style={{ fontSize: 13, color: "#9ea89f" }}>E-post</span>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                    required autoComplete="email" style={inp} />
                </label>
              )}
              {mode === "password" && (
                <label style={{ display: "grid", gap: 5 }}>
                  <span style={{ fontSize: 13, color: "#9ea89f" }}>Passord</span>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                    required autoComplete="current-password" style={inp} />
                </label>
              )}
              {mode === "username" && (
                <>
                  <label style={{ display: "grid", gap: 5 }}>
                    <span style={{ fontSize: 13, color: "#9ea89f" }}>Brukernavn</span>
                    <input type="text" value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase())}
                      required placeholder="ditt_brukernavn" autoComplete="username" autoCapitalize="none"
                      style={inp} />
                  </label>
                  <label style={{ display: "grid", gap: 5 }}>
                    <span style={{ fontSize: 13, color: "#9ea89f" }}>Passord</span>
                    <input type="password" value={usernamePassword} onChange={(e) => setUsernamePassword(e.target.value)}
                      required autoComplete="current-password" style={inp} />
                  </label>
                </>
              )}

              {loginError && (
                <div style={{
                  padding: "8px 12px", borderRadius: 8, fontSize: 14,
                  background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5",
                }}>{loginError}</div>
              )}
              {loginInfo && (
                <div style={{
                  padding: "8px 12px", borderRadius: 8, fontSize: 14,
                  background: "rgba(82,179,117,0.1)", border: "1px solid rgba(82,179,117,0.3)", color: "#86efac",
                }}>{loginInfo}</div>
              )}

              <button type="submit" disabled={busy} style={{
                background: "#52b375", color: "#fff", border: "none",
                borderRadius: 8, padding: "12px 16px", fontSize: 15,
                fontWeight: 600, cursor: busy ? "wait" : "pointer",
                opacity: busy ? 0.7 : 1, marginTop: 2,
              }}>
                {busy ? "…" : mode === "magic" ? "Send magic link" : "Logg inn"}
              </button>
            </form>

            {(mode === "password" || mode === "magic") && (
              <div style={{ marginTop: 14, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={onForgotPassword} disabled={busy} style={{
                  background: "none", border: "none", color: "#9ea89f",
                  cursor: "pointer", fontSize: 13, padding: 0,
                }}>
                  Glemt passord?
                </button>
                <Link href="/signup" style={{ color: "#9ea89f", textDecoration: "none", fontSize: 13 }}>
                  Opprett konto →
                </Link>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Features grid ── */}
      <section className="fade-up fade-up-d3" style={{
        maxWidth: 1100, margin: "0 auto", padding: "16px 24px 72px",
      }}>
        <div style={{ textAlign: "center", marginBottom: 48 }}>
          <h2 style={{ fontSize: 30, fontWeight: 700, margin: "0 0 10px", letterSpacing: "-0.3px" }}>
            Alt familien trenger
          </h2>
          <p style={{ color: "#9ea89f", fontSize: 16, margin: 0 }}>
            Én app. Full oversikt. For hele familien.
          </p>
        </div>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
          gap: 16,
        }}>
          {FEATURES.map((f) => (
            <div key={f.title} className="feat-card" style={{
              background: "#161b22", border: "1px solid #30363d",
              borderRadius: 12, padding: "20px 20px",
              display: "flex", gap: 14, alignItems: "flex-start",
              transition: "all 0.2s",
            }}>
              <span style={{ fontSize: 30, flexShrink: 0, lineHeight: 1.1 }}>{f.icon}</span>
              <div>
                <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 15 }}>{f.title}</div>
                <div style={{ color: "#9ea89f", fontSize: 14, lineHeight: 1.55 }}>{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Creator / Om skaperne ── */}
      <section style={{
        borderTop: "1px solid #21262d", borderBottom: "1px solid #21262d",
        padding: "56px 24px",
      }}>
        <div style={{ maxWidth: 680, margin: "0 auto", textAlign: "center" }}>
          <h2 style={{ fontSize: 26, fontWeight: 700, marginBottom: 16 }}>Om skaperne</h2>
          <p style={{ color: "#9ea89f", lineHeight: 1.75, fontSize: 16, marginBottom: 28 }}>
            Familio er laget av Alexander Albertsen Hynne. Etter mange år med papirkalender så jeg behovet for å ha ett enkelt og helhetlig verktøy
            for familieorganisering. Appen er under aktiv utvikling og forbedres kontinuerlig
            basert på tilbakemeldinger fra brukerne.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 32, flexWrap: "wrap" }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ color: "#52b375", fontWeight: 600, marginBottom: 4 }}>Kontakt</div>
              <a href="mailto:kontakt@familio.no" style={{
                color: "#9ea89f", textDecoration: "none", fontSize: 15,
              }}>
                kontakt@familio.no
              </a>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ color: "#52b375", fontWeight: 600, marginBottom: 4 }}>Les mer</div>
              <Link href="/om" style={{
                color: "#9ea89f", textDecoration: "none", fontSize: 15,
              }}>
                Om applikasjonen →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{
        padding: "20px 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexWrap: "wrap", gap: 12,
        maxWidth: 1100, margin: "0 auto",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <CalIcon />
          <span style={{ fontSize: 14, color: "#4b5563", fontWeight: 600 }}>Familio</span>
          <span style={{ fontSize: 13, color: "#374151" }}>© {new Date().getFullYear()}</span>
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          <Link href="/om" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Om appen</Link>
          <Link href="/login" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Logg inn</Link>
          <Link href="/signup" style={{ color: "#4b5563", textDecoration: "none", fontSize: 13 }}>Opprett konto</Link>
        </div>
      </footer>
    </div>
  );
}
