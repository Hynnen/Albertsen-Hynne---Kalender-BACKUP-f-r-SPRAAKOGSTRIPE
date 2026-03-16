"use client";
// app/matlager/MatlagerClient.tsx

import React, { CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";

// -------- TYPER --------
type Category = { id: string; name: string; sort_order: number };
type Location = { id: string; name: string; is_default: boolean; sort_order: number; check_on_shopping: boolean };
type PantryItem = {
  id: string;
  name: string;
  quantity: string | null;
  expiry_date: string | null;
  added_date: string;
  notes: string | null;
  barcode: string | null;
  product_image_url: string | null;
  category_id: string | null;
  location_id: string;
  shopping_categories: { name: string } | null;
};

// -------- COLOURS --------
const BG = "#010409";
const BG2 = "#0d1117";
const BG3 = "#161b22";
const BORDER = "#30363d";
const TEXT = "#e6edf3";
const MUTED = "#8b949e";
const ACCENT = "#52b375";

const btn: CSSProperties = {
  padding: "7px 14px",
  borderRadius: 999,
  border: `1px solid #4b5563`,
  background: "#1a1f2b",
  color: TEXT,
  cursor: "pointer",
  fontSize: 14,
};
const btnAccent: CSSProperties = { ...btn, background: ACCENT, border: `1px solid ${ACCENT}`, color: "#fff", fontWeight: 600 };
const btnDanger: CSSProperties = { ...btn, border: "1px solid #b91c1c", color: "#fee2e2" };
const btnSm: CSSProperties = { ...btn, padding: "4px 10px", fontSize: 13 };
const input: CSSProperties = {
  width: "100%",
  background: BG2,
  color: TEXT,
  border: `1px solid ${BORDER}`,
  padding: "8px 10px",
  borderRadius: 8,
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box",
};
const select: CSSProperties = { ...input };
const label: CSSProperties = { fontSize: 13, color: MUTED, marginBottom: 3, display: "block" };

// -------- UTLØPSFARGE --------
function expiryColor(expiry: string | null): string {
  if (!expiry) return MUTED;
  const today = new Date().toISOString().slice(0, 10);
  if (expiry < today) return "#ef4444";
  const diff = (new Date(expiry).getTime() - new Date(today).getTime()) / 86400000;
  if (diff <= 3) return "#f59e0b";
  return ACCENT;
}

function formatDate(d: string | null) {
  if (!d) return null;
  const [y, m, day] = d.split("-");
  return `${day}.${m}.${y}`;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// -------- ITEM-FORM (brukt for både add og edit) --------
type ItemFormValues = {
  name: string;
  quantity: string;
  expiry_date: string;
  notes: string;
  category_id: string;
};

function emptyForm(): ItemFormValues {
  return { name: "", quantity: "", expiry_date: "", notes: "", category_id: "" };
}

// -------- SCAN MODAL --------
type ScanSource = "kassal" | "openfoodfacts";

interface ScanModalProps {
  onClose: () => void;
  onResult: (values: Partial<ItemFormValues> & { product_image_url?: string }) => void;
  showKassal: boolean;
}

function ScanModal({ onClose, onResult, showKassal }: ScanModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<ScanSource>(showKassal ? "kassal" : "openfoodfacts");
  const [scanning, setScanning] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | undefined>(undefined);

  // Enumerate cameras on mount
  useEffect(() => {
    async function listCameras() {
      try {
        // Request permission first so labels are populated
        await navigator.mediaDevices.getUserMedia({ video: true }).then((s) => s.getTracks().forEach((t) => t.stop()));
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter((d) => d.kind === "videoinput");
        setCameras(videoDevices);
        // Default: prefer device labelled with "back" / "bak" / "environment", not "ultra" / "wide"
        const preferred = videoDevices.find((d) => {
          const l = d.label.toLowerCase();
          return (l.includes("back") || l.includes("bak") || l.includes("rear")) && !l.includes("ultra") && !l.includes("wide");
        }) ?? videoDevices.find((d) => {
          const l = d.label.toLowerCase();
          return l.includes("back") || l.includes("bak") || l.includes("rear") || l.includes("environment");
        });
        setSelectedCameraId(preferred?.deviceId);
      } catch {
        // Ignore — will use default
      }
    }
    listCameras();
  }, []);

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;

    async function start() {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();

        if (!videoRef.current || cancelled) return;

        const controls = await reader.decodeFromVideoDevice(selectedCameraId ?? undefined, videoRef.current, async (result, err) => {
          if (cancelled || !result) return;
          controlsRef.current?.stop();
          setScanning(false);
          setLoading(true);
          setError(null);

          try {
            const res = await fetch("/api/pantry/barcode", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ code: result.getText(), source }),
            });
            const data = await res.json();

            if (!res.ok) {
              setError(data.error ?? "Feil ved oppslag");
              setLoading(false);
              return;
            }

            if (!data.found) {
              setError("Ingen treff for denne strekkoden");
              setLoading(false);
              return;
            }

            onResult({
              name: data.name ?? "",
              product_image_url: data.image_url ?? undefined,
            });
          } catch {
            setError("Nettverksfeil");
            setLoading(false);
          }
        });
        controlsRef.current = controls;
      } catch (e: unknown) {
        if (!cancelled) setError("Kunne ikke starte kamera");
      }
    }

    start();

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, scanning, selectedCameraId]);

  function shortLabel(cam: MediaDeviceInfo, idx: number) {
    const l = cam.label.trim();
    return l || `Kamera ${idx + 1}`;
  }

  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 200,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{ background: BG3, borderRadius: 12, padding: 20, width: "100%", maxWidth: 420, border: `1px solid ${BORDER}` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontWeight: 600, fontSize: 16 }}>Scan strekkode</span>
          <button style={btn} onClick={onClose}>✕</button>
        </div>

        {/* Source selector */}
        {showKassal && (
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            {(["kassal", "openfoodfacts"] as ScanSource[]).map((s) => (
              <button
                key={s}
                style={source === s ? btnAccent : btn}
                onClick={() => { setSource(s); setScanning(true); setError(null); }}
              >
                {s === "kassal" ? "Kassal.app" : "OpenFoodFacts"}
              </button>
            ))}
          </div>
        )}

        {/* Camera selector */}
        {cameras.length > 1 && (
          <div style={{ marginBottom: 10 }}>
            <select
              style={{ ...select, fontSize: 13 }}
              value={selectedCameraId ?? ""}
              onChange={(e) => {
                controlsRef.current?.stop();
                setSelectedCameraId(e.target.value || undefined);
                setScanning(true);
                setError(null);
              }}
            >
              {cameras.map((cam, idx) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {shortLabel(cam, idx)}
                </option>
              ))}
            </select>
          </div>
        )}

        {scanning && (
          <video
            ref={videoRef}
            style={{ width: "100%", borderRadius: 8, background: "#000", maxHeight: 280 }}
            muted
            playsInline
          />
        )}

        {loading && (
          <div style={{ textAlign: "center", padding: 24, color: MUTED }}>Søker opp produkt…</div>
        )}

        {error && (
          <div style={{ marginTop: 12 }}>
            <div style={{ color: "#ef4444", marginBottom: 12 }}>{error}</div>
            <button style={btnAccent} onClick={() => { setScanning(true); setError(null); }}>
              Prøv igjen
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// -------- ITEM FORM MODAL --------
interface ItemFormModalProps {
  title: string;
  initial: ItemFormValues & { product_image_url?: string };
  categories: Category[];
  saving: boolean;
  onSave: (v: ItemFormValues) => void;
  onClose: () => void;
}

function ItemFormModal({ title, initial, categories, saving, onSave, onClose }: ItemFormModalProps) {
  const [v, setV] = useState<ItemFormValues>({
    name: initial.name,
    quantity: initial.quantity,
    expiry_date: initial.expiry_date,
    notes: initial.notes,
    category_id: initial.category_id,
  });

  const field = (key: keyof ItemFormValues, val: string) => setV((p) => ({ ...p, [key]: val }));

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 100, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 90 }}
      onClick={onClose}
    >
      <div
        style={{ background: BG3, borderRadius: 12, padding: 20, width: "100%", maxWidth: 480, border: `1px solid ${BORDER}`, paddingBottom: 24, maxHeight: "80vh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <span style={{ fontWeight: 600, fontSize: 16 }}>{title}</span>
          <button style={btn} onClick={onClose}>✕</button>
        </div>

        {initial.product_image_url && (
          <img src={initial.product_image_url} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, marginBottom: 12 }} />
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div>
            <span style={label}>Navn *</span>
            <input style={input} value={v.name} onChange={(e) => field("name", e.target.value)} placeholder="Produktnavn" autoFocus />
          </div>
          <div>
            <span style={label}>Mengde</span>
            <input style={input} value={v.quantity} onChange={(e) => field("quantity", e.target.value)} placeholder="f.eks. 1 liter" />
          </div>
          <div>
            <span style={label}>Utløpsdato</span>
            <input style={input} type="date" value={v.expiry_date} onChange={(e) => field("expiry_date", e.target.value)} />
          </div>
          <div>
            <span style={label}>Kategori</span>
            <select style={select} value={v.category_id} onChange={(e) => field("category_id", e.target.value)}>
              <option value="">Ingen kategori</option>
              {categories.filter(Boolean).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <span style={label}>Notater</span>
            <textarea
              style={{ ...input, minHeight: 60, resize: "vertical" }}
              value={v.notes}
              onChange={(e) => field("notes", e.target.value)}
              placeholder="Valgfrie notater"
            />
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <button style={btn} onClick={onClose}>Avbryt</button>
          <button
            style={{ ...btnAccent, opacity: saving || !v.name.trim() ? 0.6 : 1 }}
            disabled={saving || !v.name.trim()}
            onClick={() => onSave(v)}
          >
            {saving ? "Lagrer…" : "Lagre"}
          </button>
        </div>
      </div>
    </div>
  );
}

// -------- USE CONFIRM DIALOG --------
interface UseDialogProps {
  item: PantryItem;
  onPartialUse: (newQuantity: string) => void;
  onFullUse: (addToShopping: boolean) => void;
  onClose: () => void;
}

function UseDialog({ item, onPartialUse, onFullUse, onClose }: UseDialogProps) {
  const [remaining, setRemaining] = useState(item.quantity ?? "");
  const [step, setStep] = useState<"quantity" | "shopping">(
    item.quantity ? "quantity" : "shopping"
  );

  const overlay: React.CSSProperties = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 };
  const panel: React.CSSProperties = { background: BG3, borderRadius: 12, padding: 20, maxWidth: 360, width: "100%", border: `1px solid ${BORDER}` };

  if (step === "quantity") {
    return (
      <div style={overlay} onClick={onClose}>
        <div style={panel} onClick={(e) => e.stopPropagation()}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>Bruk: {item.name}</div>
          <div style={{ color: MUTED, fontSize: 13, marginBottom: 16 }}>Nåværende mengde: <strong style={{ color: TEXT }}>{item.quantity}</strong></div>
          <label style={{ display: "block", marginBottom: 16 }}>
            <div style={{ fontSize: 13, color: MUTED, marginBottom: 6 }}>Gjenstående mengde etter bruk:</div>
            <input
              type="text"
              value={remaining}
              onChange={(e) => setRemaining(e.target.value)}
              placeholder="f.eks. 1, 0.5, tom = brukte alt"
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: `1px solid ${BORDER}`, background: BG2, color: TEXT, fontSize: 14 }}
              autoFocus
            />
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {remaining.trim() ? (
              <button style={btnAccent} onClick={() => onPartialUse(remaining.trim())}>
                Oppdater mengde
              </button>
            ) : null}
            <button style={btn} onClick={() => setStep("shopping")}>
              Brukte alt
            </button>
            <button style={btnSm} onClick={onClose}>Avbryt</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div style={panel} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Bruk vare</div>
        <div style={{ color: MUTED, marginBottom: 16, fontSize: 14 }}>"{item.name}" fjernes fra lageret.</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button style={btnAccent} onClick={() => onFullUse(false)}>Bruk (fjern fra lager)</button>
          <button style={btn} onClick={() => onFullUse(true)}>Bruk + legg til handleliste</button>
          {item.quantity && (
            <button style={btnSm} onClick={() => setStep("quantity")}>← Tilbake</button>
          )}
          <button style={btnSm} onClick={onClose}>Avbryt</button>
        </div>
      </div>
    </div>
  );
}

// -------- LOCATION MANAGER --------
interface LocationManagerProps {
  locations: Location[];
  onToggleCheck: (id: string, checked: boolean) => Promise<void>;
  onAdd: (name: string) => Promise<void>;
  onSetDefault: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

function LocationManager({ locations, onToggleCheck, onAdd, onSetDefault, onDelete, onClose }: LocationManagerProps) {
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAdd() {
    const name = newName.trim();
    if (!name) return;
    setSaving(true);
    await onAdd(name);
    setNewName("");
    setSaving(false);
  }

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 100, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 90 }}
      onClick={onClose}
    >
      <div
        style={{ background: BG3, borderRadius: 12, padding: 20, width: "100%", maxWidth: 480, border: `1px solid ${BORDER}`, paddingBottom: 24, maxHeight: "80vh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <span style={{ fontWeight: 600, fontSize: 16 }}>Administrer lagersteder</span>
          <button style={btn} onClick={onClose}>✕</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
          {locations.map((loc) => (
            <div key={loc.id} style={{ background: BG2, borderRadius: 8, padding: "8px 12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ flex: 1 }}>{loc.name}</span>
                {loc.is_default && <span style={{ fontSize: 12, color: ACCENT }}>★ Standard</span>}
                {!loc.is_default && (
                  <button style={btnSm} onClick={() => onSetDefault(loc.id)}>Sett standard</button>
                )}
                <button style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }} title="Slett lagersted" onClick={() => onDelete(loc.id)}>×</button>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, cursor: "pointer", fontSize: 13, color: loc.check_on_shopping ? TEXT : "#6b7280" }}>
                <input
                  type="checkbox"
                  checked={loc.check_on_shopping}
                  onChange={(e) => onToggleCheck(loc.id, e.target.checked)}
                  style={{ accentColor: ACCENT, width: 15, height: 15 }}
                />
                Sjekk mot handleliste
              </label>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <input
            style={{ ...input }}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nytt lagersted"
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          />
          <button style={{ ...btnAccent, whiteSpace: "nowrap" }} onClick={handleAdd} disabled={saving || !newName.trim()}>
            {saving ? "…" : "Legg til"}
          </button>
        </div>
      </div>
    </div>
  );
}

// -------- LOCATION TABS WITH OVERFLOW DROPDOWN --------
function LocationTabs({
  locations,
  activeLocId,
  onSelect,
  onManage,
}: {
  locations: Location[];
  activeLocId: string | null;
  onSelect: (id: string) => void;
  onManage: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const phantomRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [cutoff, setCutoff] = useState(locations.length);
  const [dropOpen, setDropOpen] = useState(false);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const phantom = phantomRef.current;
    if (!wrap || !phantom) return;

    const compute = () => {
      const spans = phantom.querySelectorAll<HTMLElement>("[data-ph]");
      if (!spans.length) return;
      const GEAR = 44;
      const MORE = 76;
      const widths = Array.from(spans).map((s) => s.offsetWidth);
      const total = widths.reduce((a, b) => a + b, 0);

      // All fit without needing a "Mer" button
      if (total <= wrap.clientWidth - GEAR) {
        setCutoff(spans.length);
        return;
      }

      // Find cutoff reserving space for "Mer" button
      const available = wrap.clientWidth - GEAR - MORE;
      let sum = 0;
      let cut = 0;
      for (const w of widths) {
        if (sum + w > available) break;
        sum += w;
        cut++;
      }
      setCutoff(Math.max(1, cut));
    };

    const ro = new ResizeObserver(compute);
    ro.observe(wrap);
    compute();
    return () => ro.disconnect();
  }, [locations]);

  useEffect(() => {
    if (!dropOpen) return;
    const handler = (e: MouseEvent) => {
      if (!dropRef.current?.contains(e.target as Node)) setDropOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [dropOpen]);

  const visibleLocs = locations.slice(0, cutoff);
  const hiddenLocs = locations.slice(cutoff);
  const activeIsHidden = hiddenLocs.some((l) => l.id === activeLocId);
  const activeName = locations.find((l) => l.id === activeLocId)?.name;

  return (
    <div ref={wrapRef} style={{ position: "relative", borderBottom: `1px solid ${BORDER}`, background: BG2 }}>
      {/* Phantom row — invisible, used only for width measurement */}
      <div
        ref={phantomRef}
        aria-hidden
        style={{ position: "absolute", top: 0, left: 0, right: 0, visibility: "hidden", height: 0, display: "flex", pointerEvents: "none", overflow: "hidden" }}
      >
        {locations.map((loc) => (
          <span
            key={loc.id}
            data-ph
            style={{ padding: "10px 16px", fontSize: 14, whiteSpace: "nowrap", flexShrink: 0, fontWeight: 600 }}
          >
            {loc.name}{loc.is_default ? " ★" : ""}
          </span>
        ))}
      </div>

      {/* Display row */}
      <div style={{ display: "flex" }}>
        {visibleLocs.map((loc) => (
          <button
            key={loc.id}
            style={{
              padding: "10px 16px",
              background: "transparent",
              border: "none",
              borderBottom: activeLocId === loc.id ? `2px solid ${ACCENT}` : "2px solid transparent",
              color: activeLocId === loc.id ? TEXT : MUTED,
              cursor: "pointer",
              fontSize: 14,
              whiteSpace: "nowrap",
              fontWeight: activeLocId === loc.id ? 600 : 400,
            }}
            onClick={() => onSelect(loc.id)}
          >
            {loc.name}{loc.is_default ? " ★" : ""}
          </button>
        ))}

        <div style={{ flex: 1 }} />

        {/* "Mer ▾" dropdown for overflow locations */}
        {hiddenLocs.length > 0 && (
          <div ref={dropRef} style={{ position: "relative", flexShrink: 0 }}>
            <button
              style={{
                padding: "10px 14px",
                background: "transparent",
                border: "none",
                borderBottom: activeIsHidden ? `2px solid ${ACCENT}` : "2px solid transparent",
                color: activeIsHidden ? TEXT : MUTED,
                cursor: "pointer",
                fontSize: 14,
                whiteSpace: "nowrap",
                fontWeight: activeIsHidden ? 600 : 400,
              }}
              onClick={() => setDropOpen((v) => !v)}
            >
              {activeIsHidden ? `${activeName ?? "Mer"} ▾` : "Mer ▾"}
            </button>
            {dropOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  right: 0,
                  background: BG2,
                  border: `1px solid ${BORDER}`,
                  borderRadius: 8,
                  zIndex: 100,
                  minWidth: 160,
                  boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
                  overflow: "hidden",
                }}
              >
                {hiddenLocs.map((loc, i) => (
                  <button
                    key={loc.id}
                    style={{
                      display: "block",
                      width: "100%",
                      padding: "11px 16px",
                      background: activeLocId === loc.id ? BG3 : "transparent",
                      border: "none",
                      borderBottom: i < hiddenLocs.length - 1 ? `1px solid ${BORDER}` : "none",
                      color: activeLocId === loc.id ? ACCENT : TEXT,
                      cursor: "pointer",
                      fontSize: 14,
                      textAlign: "left",
                      fontWeight: activeLocId === loc.id ? 600 : 400,
                    }}
                    onClick={() => { onSelect(loc.id); setDropOpen(false); }}
                  >
                    {loc.name}{loc.is_default ? " ★" : ""}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Gear button */}
        <button
          style={{ padding: "10px 14px", background: "transparent", border: "none", color: MUTED, cursor: "pointer", fontSize: 18, flexShrink: 0 }}
          onClick={onManage}
          title="Administrer lagersteder"
        >
          ⚙
        </button>
      </div>
    </div>
  );
}

// -------- MAIN COMPONENT --------
export default function MatlagerClient() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [activeLocId, setActiveLocId] = useState<string | null>(null);
  const [items, setItems] = useState<PantryItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSuperadminFamily, setIsSuperadminFamily] = useState(false);
  const [isFreemium, setIsFreemium] = useState(false);

  async function handleToggleLocCheck(id: string, checked: boolean) {
    // Optimistisk oppdatering
    setLocations((prev) => prev.map((l) => l.id === id ? { ...l, check_on_shopping: checked } : l));
    await fetch("/api/pantry/locations/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, check_on_shopping: checked }),
    });
  }

  // UI state
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showLocManager, setShowLocManager] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showScan, setShowScan] = useState(false);
  const [showItemForm, setShowItemForm] = useState(false);
  const [editItem, setEditItem] = useState<PantryItem | null>(null);
  const [useItem, setUseItem] = useState<PantryItem | null>(null);
  const [formInitial, setFormInitial] = useState<ItemFormValues & { product_image_url?: string }>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [checkingExpiry, setCheckingExpiry] = useState(false);
  const [expiryMsg, setExpiryMsg] = useState<string | null>(null);

  // Load locations + categories
  useEffect(() => {
    async function load() {
      const [locRes, catRes, prefRes] = await Promise.all([
        fetch("/api/pantry/locations"),
        fetch("/api/shopping/categories"),
        fetch("/api/me/notification-prefs"),
      ]);

      if (locRes.status === 403) {
        const locData = await locRes.json().catch(() => ({}));
        if (locData.freemium) { setIsFreemium(true); setLoading(false); return; }
      }
      const locs: Location[] = locRes.ok ? await locRes.json() : [];
      const cats: Category[] = catRes.ok ? await catRes.json() : [];
      const prefData = prefRes.ok ? await prefRes.json() : {};

      setLocations(locs);
      setCategories(cats);
      setIsSuperadminFamily(!!prefData.isSuperadmin);

      if (locs.length > 0) {
        const def = locs.find((l) => l.is_default) ?? locs[0];
        setActiveLocId(def.id);
      }
      setLoading(false);
    }
    load();
  }, []);

  // Load items when active location changes
  const loadItems = useCallback(async (locId: string) => {
    const res = await fetch(`/api/pantry/items?location_id=${locId}`);
    if (res.ok) setItems(await res.json());
  }, []);

  useEffect(() => {
    if (activeLocId) loadItems(activeLocId);
  }, [activeLocId, loadItems]);

  // ---- Location actions ----
  async function addLocation(name: string) {
    const res = await fetch("/api/pantry/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const { location } = await res.json();
      setLocations((prev) => [...prev, location]);
      if (!activeLocId) setActiveLocId(location.id);
    }
  }

  async function setDefaultLocation(id: string) {
    await fetch("/api/pantry/locations/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_default: true }),
    });
    setLocations((prev) => prev.map((l) => ({ ...l, is_default: l.id === id })));
  }

  async function deleteLocation(id: string) {
    if (!confirm("Slette dette lagerstedet og alle varene der?")) return;
    const res = await fetch("/api/pantry/locations/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      const next = locations.filter((l) => l.id !== id);
      setLocations(next);
      if (activeLocId === id) setActiveLocId(next[0]?.id ?? null);
    }
  }

  // ---- Item actions ----
  function openAddManual() {
    setFormInitial(emptyForm());
    setEditItem(null);
    setShowAddMenu(false);
    setShowItemForm(true);
  }

  function openEdit(item: PantryItem) {
    setFormInitial({
      name: item.name,
      quantity: item.quantity ?? "",
      expiry_date: item.expiry_date ?? "",
      notes: item.notes ?? "",
      category_id: item.category_id ?? "",
      product_image_url: item.product_image_url ?? undefined,
    });
    setEditItem(item);
    setShowItemForm(true);
  }

  async function saveItem(v: ItemFormValues) {
    if (!activeLocId) return;
    setSaving(true);

    if (editItem) {
      const res = await fetch("/api/pantry/items/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editItem.id,
          name: v.name.trim(),
          quantity: v.quantity.trim() || null,
          expiry_date: v.expiry_date || null,
          notes: v.notes.trim() || null,
          category_id: v.category_id || null,
        }),
      });
      if (res.ok) {
        const updated: PantryItem = {
          ...editItem!,
          name: v.name.trim(),
          quantity: v.quantity.trim() || null,
          expiry_date: v.expiry_date || null,
          notes: v.notes.trim() || null,
          category_id: v.category_id || null,
        };
        setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
        setShowItemForm(false);
        setEditItem(null);
      }
    } else {
      const res = await fetch("/api/pantry/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location_id: activeLocId,
          name: v.name.trim(),
          quantity: v.quantity.trim() || null,
          expiry_date: v.expiry_date || null,
          notes: v.notes.trim() || null,
          category_id: v.category_id || null,
          product_image_url: formInitial.product_image_url ?? null,
        }),
      });
      if (res.ok) {
        const { item } = await res.json();
        setItems((prev) => [...prev, item]);
        setShowItemForm(false);
      }
    }
    setSaving(false);
  }

  async function handlePartialUse(item: PantryItem, newQuantity: string) {
    setUseItem(null);
    const res = await fetch("/api/pantry/items/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, quantity: newQuantity }),
    });
    if (res.ok) setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, quantity: newQuantity } : i));
  }

  async function handleFullUse(item: PantryItem, addToShopping: boolean) {
    setUseItem(null);
    const res = await fetch("/api/pantry/items/use", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, add_to_shopping: addToShopping }),
    });
    if (res.ok) setItems((prev) => prev.filter((i) => i.id !== item.id));
  }

  async function deleteItem(id: string) {
    const res = await fetch("/api/pantry/items/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function checkExpiry() {
    setCheckingExpiry(true);
    setExpiryMsg(null);
    const res = await fetch("/api/pantry/check-expiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ days: 3 }),
    });
    const data = await res.json();
    if (res.ok) {
      setExpiryMsg(
        data.items === 0
          ? "Ingen varer utløper snart"
          : `Sendte varsel for ${data.items} vare${data.items !== 1 ? "r" : ""}`
      );
    } else {
      setExpiryMsg(data.error ?? "Feil ved utløpssjekk");
    }
    setCheckingExpiry(false);
    setTimeout(() => setExpiryMsg(null), 4000);
  }

  // ---- Group items by category ----
  const grouped = (() => {
    const map = new Map<string, { label: string; items: PantryItem[] }>();
    map.set("__none", { label: "Ukategorisert", items: [] });
    for (const cat of categories) { if (!cat) continue; map.set(cat.id, { label: cat.name, items: [] }); }
    for (const item of items) {
      const key = item.category_id ?? "__none";
      if (!map.has(key)) map.set(key, { label: "Ukategorisert", items: [] });
      map.get(key)!.items.push(item);
    }
    // Only show groups with items
    return [...map.entries()]
      .filter(([, g]) => g.items.length > 0)
      .sort(([a], [b]) => {
        if (a === "__none") return 1;
        if (b === "__none") return -1;
        const ia = categories.findIndex((c) => c?.id === a);
        const ib = categories.findIndex((c) => c?.id === b);
        return ia - ib;
      });
  })();

  if (loading) {
    return (
      <div style={{ background: BG, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", color: MUTED }}>
        Laster matlager…
      </div>
    );
  }

  if (isFreemium) {
    return (
      <div style={{ background: BG, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "system-ui, sans-serif" }}>
        <div style={{ textAlign: "center", maxWidth: 340 }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🥫</div>
          <h2 style={{ margin: "0 0 10px", fontSize: 20, fontWeight: 800, color: TEXT }}>Matlager er en premium-funksjon</h2>
          <p style={{ margin: "0 0 24px", fontSize: 14, color: MUTED, lineHeight: 1.65 }}>
            Oppgrader abonnementet for å få tilgang til matlager med strekkodeskanning og utløpsvarsler.
          </p>
          <Link href="/billing" style={{
            display: "inline-block", background: "#52b375", color: "#fff",
            textDecoration: "none", fontWeight: 700,
            padding: "11px 28px", borderRadius: 8, fontSize: 15,
          }}>
            Se abonnementer
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: BG, minHeight: "100dvh", color: TEXT, fontFamily: "system-ui, sans-serif", paddingBottom: 80 }}>
      {/* Header */}
      <div style={{ background: BG2, borderBottom: `1px solid ${BORDER}`, padding: "12px 16px", display: "flex", alignItems: "center", gap: 12 }}>
        <Link href="/shopping" style={{ color: MUTED, textDecoration: "none", fontSize: 20 }}>←</Link>
        <span style={{ fontWeight: 700, fontSize: 18, flex: 1 }}>Matlager</span>
        <button style={btnSm} onClick={checkExpiry} disabled={checkingExpiry}>
          {checkingExpiry ? "…" : "Sjekk utløp"}
        </button>
      </div>

      {expiryMsg && (
        <div style={{ background: BG3, borderBottom: `1px solid ${BORDER}`, padding: "8px 16px", fontSize: 14, color: ACCENT, textAlign: "center" }}>
          {expiryMsg}
        </div>
      )}

      {/* Location tabs with overflow dropdown */}
      <LocationTabs
        locations={locations}
        activeLocId={activeLocId}
        onSelect={setActiveLocId}
        onManage={() => setShowLocManager(true)}
      />

      {/* Item list */}
      <div style={{ padding: "12px 16px", maxWidth: 600, margin: "0 auto" }}>
        {!activeLocId ? (
          <div style={{ color: MUTED, textAlign: "center", paddingTop: 40 }}>
            <div style={{ marginBottom: 12 }}>Ingen lagersteder opprettet</div>
            <button style={btnAccent} onClick={() => setShowLocManager(true)}>Opprett lagersted</button>
          </div>
        ) : items.length === 0 ? (
          <div style={{ color: MUTED, textAlign: "center", paddingTop: 40 }}>Ingen varer på dette lagerstedet</div>
        ) : (
          grouped.map(([key, group]) => (
            <div key={key} style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: MUTED, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>
                {group.label}
              </div>
              {group.items.map((item) => {
                const ec = expiryColor(item.expiry_date);
                const expanded = expandedId === item.id;
                return (
                  <div key={item.id} style={{ background: BG3, borderRadius: 10, marginBottom: 6, border: `1px solid ${BORDER}`, overflow: "hidden" }}>
                    {/* Main row */}
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", cursor: "pointer" }}
                      onClick={() => setExpandedId(expanded ? null : item.id)}
                    >
                      {item.product_image_url && (
                        <img src={item.product_image_url} alt="" style={{ width: 36, height: 36, objectFit: "cover", borderRadius: 6, flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: 13, color: MUTED }}>
                          {item.quantity && <span>{item.quantity}</span>}
                          {item.expiry_date && (
                            <span style={{ color: ec, marginLeft: item.quantity ? 8 : 0 }}>
                              Utløper {formatDate(item.expiry_date)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          style={btnSm}
                          onClick={(e) => { e.stopPropagation(); setUseItem(item); }}
                        >
                          Bruk
                        </button>
                        <button
                          style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 15, padding: "2px 4px", lineHeight: 1 }}
                          title="Rediger"
                          onClick={(e) => { e.stopPropagation(); openEdit(item); }}
                        >
                          ✎
                        </button>
                      </div>
                    </div>

                    {/* Expanded details */}
                    {expanded && (
                      <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${BORDER}`, paddingTop: 10 }}>
                        {item.notes && <div style={{ color: MUTED, fontSize: 14, marginBottom: 6 }}>{item.notes}</div>}
                        <div style={{ fontSize: 12, color: MUTED }}>
                          Lagt til: {formatDate(item.added_date)}
                          {item.barcode && <span style={{ marginLeft: 12 }}>EAN: {item.barcode}</span>}
                        </div>
                        <button
                          style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1, marginTop: 8 }}
                          title="Slett"
                          onClick={() => { if (confirm("Slette varen?")) deleteItem(item.id); }}
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Add button */}
      {activeLocId && (
        <div style={{ position: "fixed", bottom: 80, right: 20, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
          {showAddMenu && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
              <button style={btnAccent} onClick={openAddManual}>Manuelt</button>
              <button style={btn} onClick={() => { setShowAddMenu(false); setShowScan(true); }}>
                Scan ▼
              </button>
            </div>
          )}
          <button
            style={{ ...btnAccent, width: 40, height: 40, borderRadius: "50%", fontSize: 20, padding: 0, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 16px rgba(0,0,0,0.5)" }}
            onClick={() => setShowAddMenu((p) => !p)}
          >
            {showAddMenu ? "✕" : "+"}
          </button>
        </div>
      )}

      {/* Modals */}
      {showLocManager && (
        <LocationManager
          locations={locations}
          onToggleCheck={handleToggleLocCheck}
          onAdd={addLocation}
          onSetDefault={setDefaultLocation}
          onDelete={deleteLocation}
          onClose={() => setShowLocManager(false)}
        />
      )}

      {showScan && (
        <ScanModal
          onClose={() => setShowScan(false)}
          showKassal={isSuperadminFamily}
          onResult={(vals) => {
            setShowScan(false);
            setFormInitial({ ...emptyForm(), ...vals });
            setEditItem(null);
            setShowItemForm(true);
          }}
        />
      )}

      {showItemForm && (
        <ItemFormModal
          title={editItem ? "Rediger vare" : "Legg til vare"}
          initial={formInitial}
          categories={categories}
          saving={saving}
          onSave={saveItem}
          onClose={() => { setShowItemForm(false); setEditItem(null); }}
        />
      )}

      {useItem && (
        <UseDialog
          item={useItem}
          onPartialUse={(newQty) => handlePartialUse(useItem, newQty)}
          onFullUse={(addToShopping) => handleFullUse(useItem, addToShopping)}
          onClose={() => setUseItem(null)}
        />
      )}
    </div>
  );
}
