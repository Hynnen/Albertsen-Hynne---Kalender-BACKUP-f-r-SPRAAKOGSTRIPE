"use client";
// app/ukepenger/UkepengerClient.tsx

import React, { CSSProperties, useEffect, useState } from "react";
import Link from "next/link";
import { checkFreemium } from "@/lib/freemiumEvent";

// -------- TYPER --------
type FamilyRole = "admin" | "parent" | "child" | "member";

type ChoreTemplateItem = {
  id: string;
  title: string;
  required_completions: number;
  sort_order: number;
};

type ChoreTemplate = {
  id: string;
  title: string;
  default_value: number;
  required_completions: number;
  type: "single" | "list";
  items: ChoreTemplateItem[];
  created_at: string;
};

type ChoreAssignment = {
  id: string;
  title: string;
  value: number;
  assigned_to: string;
  assigned_by: string;
  week_start: string;
  done_at: string | null;
  verified_at: string | null;
  verified_by: string | null;
  template_id: string | null;
  created_at: string;
  repeat_weekly?: boolean;
  recurring_source_id?: string | null;
  required_completions?: number;
  completion_count?: number;
};

type Child = {
  user_id: string;
  display_name: string;
  vipps_number?: string | null;
  can_propose_chores?: boolean;
};

type ChoreProposal = {
  id: string;
  family_id: string;
  proposed_by: string;
  title: string;
  suggested_value: number;
  required_completions?: number;
  status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  final_value: number | null;
  review_note: string | null;
  created_at: string;
};

type ChoreListItem = {
  id: string;
  list_id: string;
  title: string;
  required_completions: number;
  completion_count: number;
  done_at: string | null;
  sort_order: number;
  created_at: string;
};

type ChoreList = {
  id: string;
  title: string | null;
  value: number;
  assigned_to: string;
  assigned_by: string;
  week_start: string;
  done_at: string | null;
  verified_at: string | null;
  verified_by: string | null;
  created_at: string;
  repeat_weekly?: boolean;
  recurring_source_id?: string | null;
  items: ChoreListItem[];
};

type PartialVerifyTarget = {
  type: "assignment" | "list";
  id: string;
  title: string;
  value: number;
  completion_count: number;
  required_completions: number;
};

type Payment = {
  id: string;
  child_id: string;
  paid_by: string;
  amount: number;
  method: "vipps" | "cash" | "other";
  note: string | null;
  paid_at: string;
};

type Tab = "tasks" | "templates";

// -------- UKE-HJELPER --------
function startOfWeek(d: Date): Date {
  const n = new Date(d);
  const dow = (n.getDay() + 6) % 7;
  n.setHours(0, 0, 0, 0);
  n.setDate(n.getDate() - dow);
  return n;
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d as unknown as number) - (yearStart as unknown as number)) / 86400000 + 1) / 7);
}

function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

// -------- STYLING --------
const BG = "#010409";
const BG2 = "#0d1117";
const BG3 = "#161b22";
const BORDER = "#30363d";
const TEXT = "#e6edf3";
const ACCENT = "#52b375";
const WARN = "#d97706";
const DANGER = "#b91c1c";

const btn: CSSProperties = {
  padding: "7px 14px",
  borderRadius: 999,
  border: `1px solid #4b5563`,
  background: "#1a1f2b",
  color: TEXT,
  cursor: "pointer",
  fontSize: 14,
};

const btnAccent: CSSProperties = {
  ...btn,
  background: ACCENT,
  border: `1px solid ${ACCENT}`,
  color: "#fff",
  fontWeight: 600,
};

const btnDanger: CSSProperties = {
  ...btn,
  border: `1px solid ${DANGER}`,
  color: "#fee2e2",
};

const inputStyle: CSSProperties = {
  width: "100%",
  background: BG2,
  color: TEXT,
  border: `1px solid ${BORDER}`,
  padding: "8px 10px",
  borderRadius: 8,
  fontSize: 15,
  boxSizing: "border-box",
};

const card: CSSProperties = {
  background: BG2,
  border: `1px solid ${BORDER}`,
  borderRadius: 12,
  padding: 14,
};

const spinner: CSSProperties = {
  width: 20,
  height: 20,
  borderRadius: 999,
  border: "3px solid #30363d",
  borderTopColor: TEXT,
  animation: "spin 0.8s linear infinite",
  display: "inline-block",
};

if (typeof document !== "undefined") {
  const s = document.createElement("style");
  s.innerHTML = `@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
  document.head.appendChild(s);
}

// -------- HOVED-KOMPONENT --------
export default function UkepengerClient() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [role, setRole] = useState<FamilyRole | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const [weekStart, setWeekStart] = useState<Date>(() => startOfWeek(new Date()));
  const [children, setChildren] = useState<Child[]>([]);
  const [templates, setTemplates] = useState<ChoreTemplate[]>([]);
  const [assignments, setAssignments] = useState<ChoreAssignment[]>([]);
  const [allAssignments, setAllAssignments] = useState<ChoreAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [tab, setTab] = useState<Tab>("tasks");

  // --- Ny mal ---
  const [showTemplateTypeChooser, setShowTemplateTypeChooser] = useState(false);
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState("");
  const [newTemplateValue, setNewTemplateValue] = useState("");
  const [newTemplateRequiredCompletions, setNewTemplateRequiredCompletions] = useState("1");
  // --- Ny listemmal ---
  const [showListTemplateForm, setShowListTemplateForm] = useState(false);
  const [newListTemplateTitle, setNewListTemplateTitle] = useState("");
  const [newListTemplateValue, setNewListTemplateValue] = useState("");
  const [newListTemplateItems, setNewListTemplateItems] = useState<{ title: string; required_completions: string }[]>([{ title: "", required_completions: "1" }]);

  // --- Ny oppgave modal ---
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignTitle, setAssignTitle] = useState("");
  const [assignValue, setAssignValue] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const [assignFromTemplate, setAssignFromTemplate] = useState<string>("");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [requireVerification, setRequireVerification] = useState(true);
  const [rewardType, setRewardType] = useState<"money" | "other">("money");
  const [settingsBusy, setSettingsBusy] = useState(false);

  // --- Utbetaling ---
  const [payments, setPayments] = useState<Payment[]>([]);
  const [payoutChild, setPayoutChild] = useState<Child | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<"vipps" | "cash" | "other">("cash");
  const [payoutNote, setPayoutNote] = useState("");
  const [payoutBusy, setPayoutBusy] = useState(false);
  // Vipps-hint overlay — foreldre bekrefter betalingen her
  const [vippsHint, setVippsHint] = useState<{ childId: string; name: string; number: string; amount: number } | null>(null);
  const [vippsConfirmBusy, setVippsConfirmBusy] = useState(false);

  // --- Antall ganger ---
  const [assignRequiredCompletions, setAssignRequiredCompletions] = useState("1");

  // --- Gjentagelse ---
  const [assignRepeat, setAssignRepeat] = useState(false);
  const [reviewRepeat, setReviewRepeat] = useState(false);

  // --- Uke-valg i modaler ---
  const [assignWeekStart, setAssignWeekStart] = useState<Date>(() => startOfWeek(new Date()));
  const [reviewWeekStart, setReviewWeekStart] = useState<Date>(() => startOfWeek(new Date()));

  // --- Forslag fra barn ---
  const [proposals, setProposals] = useState<ChoreProposal[]>([]);
  const [canPropose, setCanPropose] = useState(false);
  // Barn: opprett forslag
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [proposeTitle, setProposeTitle] = useState("");
  const [proposeValue, setProposeValue] = useState("");
  const [proposeRequiredCompletions, setProposeRequiredCompletions] = useState("1");
  const [proposeBusy, setProposeBusy] = useState(false);
  // Barn: tøm gjennomgåtte forslag
  const [clearProposalsBusy, setClearProposalsBusy] = useState(false);
  // Foreldre: gjennomgå forslag
  const [reviewProposal, setReviewProposal] = useState<ChoreProposal | null>(null);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewValue, setReviewValue] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [templateBusy, setTemplateBusy] = useState(false);

  // --- Lister ---
  const [lists, setLists] = useState<ChoreList[]>([]);
  const [allLists, setAllLists] = useState<ChoreList[]>([]);

  // --- Typevalg (enkeltoppgave / liste) ---
  const [showTypeChooser, setShowTypeChooser] = useState(false);
  const [typeChooserChildId, setTypeChooserChildId] = useState<string>("");

  // --- Opprett liste modal ---
  const [showListModal, setShowListModal] = useState(false);
  const [listTitle, setListTitle] = useState("");
  const [listValue, setListValue] = useState("");
  const [listTo, setListTo] = useState("");
  const [listItems, setListItems] = useState<{ title: string; required_completions: string }[]>([{ title: "", required_completions: "1" }]);
  const [listRepeat, setListRepeat] = useState(false);
  const [listWeekStart, setListWeekStart] = useState<Date>(() => startOfWeek(new Date()));
  const [listBusy, setListBusy] = useState(false);

  // --- Delvis godkjenning ---
  const [partialVerify, setPartialVerify] = useState<PartialVerifyTarget | null>(null);
  const [partialVerifyValue, setPartialVerifyValue] = useState("");
  const [partialVerifyBusy, setPartialVerifyBusy] = useState(false);

  const weekStartStr = toDateStr(weekStart);
  const weekNum = getWeekNumber(weekStart);

  const isParentOrAdmin = role === "admin" || role === "parent";
  const isChild = role === "child";

  // --- Auth-sjekk og rolle ---
  useEffect(() => {
    async function init() {
      const [familyRes, memberRes] = await Promise.all([
        fetch("/api/family"),
        fetch("/api/me/role"),
      ]);
      if (!familyRes.ok) { setAuthed(false); return; }
      setAuthed(true);
      if (memberRes.ok) {
        const j = await memberRes.json();
        setRole(j.role as FamilyRole);
        setUserId(j.user_id);
      }
    }
    init().catch(() => setAuthed(false));
  }, []);

  // --- Last innstillinger ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/settings")
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j) { setRequireVerification(j.require_verification ?? true); setRewardType(j.reward_type ?? "money"); } })
      .catch(() => {});
  }, [authed]);

  // --- Last barn (for foreldre/admin) ---
  useEffect(() => {
    if (!authed || !isParentOrAdmin) return;
    fetch("/api/chores/children")
      .then((r) => r.ok ? r.json() : [])
      .then(setChildren)
      .catch(() => {});
  }, [authed, isParentOrAdmin]);

  // --- Last maler ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/templates")
      .then((r) => r.ok ? r.json() : [])
      .then(setTemplates)
      .catch(() => {});
  }, [authed]);

  // --- Last assignments og lister for uken ---
  useEffect(() => {
    if (!authed) return;
    loadAssignments(weekStartStr);
    loadLists(weekStartStr);
  }, [authed, weekStartStr]);

  // --- Last alle assignments og lister (for totalsaldo) ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/assignments").then((r) => r.ok ? r.json() : []).then(setAllAssignments).catch(() => {});
    fetch("/api/chores/lists").then((r) => r.ok ? r.json() : []).then(setAllLists).catch(() => {});
  }, [authed]);

  // --- Last utbetalinger ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/payments")
      .then((r) => r.ok ? r.json() : [])
      .then(setPayments)
      .catch(() => {});
  }, [authed]);

  // --- Last forslag ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/proposals")
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j) { setProposals(j.proposals ?? []); setCanPropose(j.canPropose ?? false); } })
      .catch(() => {});
  }, [authed]);

  async function loadAssignments(ws: string) {
    setLoading(true);
    const res = await fetch(`/api/chores/assignments?week_start=${ws}`);
    if (res.ok) setAssignments(await res.json());
    setLoading(false);
  }

  async function loadLists(ws: string) {
    const res = await fetch(`/api/chores/lists?week_start=${ws}`);
    if (res.ok) setLists(await res.json());
  }

  async function refreshAll() {
    setRefreshing(true);
    await Promise.all([
      fetch("/api/chores/children").then((r) => r.ok ? r.json() : []).then(setChildren).catch(() => {}),
      fetch("/api/chores/templates").then((r) => r.ok ? r.json() : []).then(setTemplates).catch(() => {}),
      fetch("/api/chores/assignments").then((r) => r.ok ? r.json() : []).then(setAllAssignments).catch(() => {}),
      fetch("/api/chores/lists").then((r) => r.ok ? r.json() : []).then(setAllLists).catch(() => {}),
      fetch("/api/chores/payments").then((r) => r.ok ? r.json() : []).then(setPayments).catch(() => {}),
      fetch("/api/chores/proposals").then((r) => r.ok ? r.json() : null).then((j) => { if (j) { setProposals(j.proposals ?? []); setCanPropose(j.canPropose ?? false); } }).catch(() => {}),
      loadAssignments(weekStartStr),
      loadLists(weekStartStr),
    ]);
    setRefreshing(false);
  }

  // -------- FORELDRE: legg til mal --------
  async function addTemplate(e: React.FormEvent) {
    e.preventDefault();
    const title = newTemplateTitle.trim();
    if (!title) return;
    setTemplateBusy(true);
    const res = await fetch("/api/chores/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, default_value: parseFloat(newTemplateValue) || 0, type: "single", required_completions: Math.max(1, parseInt(newTemplateRequiredCompletions) || 1) }),
    });
    if (res.ok) {
      const j = await res.json();
      setTemplates((prev) => [...prev, j.template].sort((a, b) => a.title.localeCompare(b.title, "nb")));
      setNewTemplateTitle("");
      setNewTemplateValue("");
      setNewTemplateRequiredCompletions("1");
      setShowTemplateForm(false);
    }
    setTemplateBusy(false);
  }

  async function addListTemplate(e: React.FormEvent) {
    e.preventDefault();
    const title = newListTemplateTitle.trim();
    if (!title) return;
    const validItems = newListTemplateItems.filter((i) => i.title.trim().length > 0);
    if (validItems.length === 0) return;
    setTemplateBusy(true);
    const res = await fetch("/api/chores/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        default_value: parseFloat(newListTemplateValue) || 0,
        type: "list",
        items: validItems.map((i) => ({ title: i.title.trim(), required_completions: Math.max(1, parseInt(i.required_completions) || 1) })),
      }),
    });
    if (res.ok) {
      const j = await res.json();
      setTemplates((prev) => [...prev, j.template].sort((a, b) => a.title.localeCompare(b.title, "nb")));
      setNewListTemplateTitle("");
      setNewListTemplateValue("");
      setNewListTemplateItems([{ title: "", required_completions: "1" }]);
      setShowListTemplateForm(false);
    }
    setTemplateBusy(false);
  }

  async function deleteTemplate(id: string) {
    if (!window.confirm("Slette denne malen?")) return;
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    await fetch("/api/chores/templates/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  // -------- FORELDRE: tildel oppgave --------
  function openAssignModal(templateId?: string, childId?: string) {
    const tpl = templates.find((t) => t.id === templateId);
    setAssignTitle(tpl?.title ?? "");
    setAssignValue(tpl ? String(tpl.default_value) : "");
    setAssignTo(childId ?? children[0]?.user_id ?? "");
    setAssignFromTemplate(templateId ?? "");
    setAssignRepeat(false);
    setAssignRequiredCompletions(tpl ? String(tpl.required_completions ?? 1) : "1");
    setAssignWeekStart(weekStart);
    setShowAssignModal(true);
  }

  async function submitAssignment(e: React.FormEvent) {
    e.preventDefault();
    const title = assignTitle.trim();
    if (!title || !assignTo) return;
    const res = await fetch("/api/chores/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        value: parseFloat(assignValue) || 0,
        assigned_to: assignTo,
        week_start: toDateStr(assignWeekStart),
        template_id: assignFromTemplate || null,
        repeat_weekly: assignRepeat,
        required_completions: Math.max(1, parseInt(assignRequiredCompletions) || 1),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (checkFreemium(res, data)) return;
    if (res.ok) {
      setAssignments((prev) => [...prev, data.assignment]);
      setAllAssignments((prev) => [...prev, data.assignment]);
      setShowAssignModal(false);
    }
  }

  // -------- BARN: huk av --------
  async function toggleDone(a: ChoreAssignment) {
    const done = !a.done_at;
    setBusyId(a.id);
    const res = await fetch("/api/chores/assignments/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, done }),
    });
    if (res.ok) {
      const j = await res.json();
      const updated = j.assignment;
      setAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
      setAllAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
    }
    setBusyId(null);
  }

  // -------- FORELDRE/ADMIN: toggle innstillinger --------
  async function saveSettings(patch: { require_verification?: boolean; reward_type?: "money" | "other" }) {
    setSettingsBusy(true);
    const res = await fetch("/api/chores/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ require_verification: requireVerification, reward_type: rewardType, ...patch }),
    });
    if (res.ok) {
      if (patch.require_verification !== undefined) setRequireVerification(patch.require_verification);
      if (patch.reward_type !== undefined) setRewardType(patch.reward_type);
    }
    setSettingsBusy(false);
  }

  function toggleRequireVerification() {
    saveSettings({ require_verification: !requireVerification });
  }

  function toggleRewardType() {
    saveSettings({ reward_type: rewardType === "money" ? "other" : "money" });
  }

  // -------- FORELDRE: avslå / angre ferdigmarkering --------
  async function rejectAssignment(a: ChoreAssignment) {
    setBusyId(a.id);
    const res = await fetch("/api/chores/assignments/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, done: false }),
    });
    if (res.ok) {
      const j = await res.json();
      const updated = j.assignment;
      setAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
      setAllAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
    }
    setBusyId(null);
  }

  // -------- FORELDRE: verifiser --------
  async function verifyAssignment(a: ChoreAssignment) {
    setBusyId(a.id);
    const res = await fetch("/api/chores/assignments/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id }),
    });
    if (res.ok) {
      const j = await res.json();
      const updated = j.assignment;
      setAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, verified_at: updated.verified_at, verified_by: updated.verified_by } : x));
      setAllAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, verified_at: updated.verified_at } : x));
      // Hent fersk data fra server slik at totalEarned alltid er korrekt
      fetch("/api/chores/assignments")
        .then((r) => r.ok ? r.json() : null)
        .then((data) => { if (data) setAllAssignments(data); })
        .catch(() => {});
    }
    setBusyId(null);
  }

  // -------- FORELDRE: slett assignment --------
  async function deleteAssignment(id: string) {
    if (!window.confirm("Slette denne oppgaven?")) return;
    setAssignments((prev) => prev.filter((a) => a.id !== id));
    setAllAssignments((prev) => prev.filter((a) => a.id !== id));
    await fetch("/api/chores/assignments/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  // -------- FORELDRE: slå av/på gjentagelse --------
  async function toggleRepeat(a: ChoreAssignment) {
    const newVal = !a.repeat_weekly;
    setAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, repeat_weekly: newVal } : x));
    setAllAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, repeat_weekly: newVal } : x));
    await fetch("/api/chores/assignments/repeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, repeatWeekly: newVal }),
    });
  }

  // -------- TYPEVALG: åpne type-velger --------
  function openTypeChooser(childId: string) {
    setTypeChooserChildId(childId);
    setShowTypeChooser(true);
  }

  // -------- FORELDRE: opprett liste --------
  function openListModal(childId?: string, fromTemplate?: ChoreTemplate) {
    setListTitle(fromTemplate?.title ?? "");
    setListValue(fromTemplate ? String(fromTemplate.default_value) : "");
    setListTo(childId ?? children[0]?.user_id ?? "");
    setListItems(
      fromTemplate && fromTemplate.items.length > 0
        ? fromTemplate.items.map((i) => ({ title: i.title, required_completions: String(i.required_completions) }))
        : [{ title: "", required_completions: "1" }]
    );
    setListRepeat(false);
    setListWeekStart(weekStart);
    setShowListModal(true);
    setShowTypeChooser(false);
  }

  async function submitList(e: React.FormEvent) {
    e.preventDefault();
    if (!listTo) return;
    const validItems = listItems.filter((i) => i.title.trim().length > 0);
    if (validItems.length === 0) return;
    setListBusy(true);
    const res = await fetch("/api/chores/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: listTitle.trim() || null,
        value: parseFloat(listValue) || 0,
        assigned_to: listTo,
        week_start: toDateStr(listWeekStart),
        repeat_weekly: listRepeat,
        items: validItems.map((i) => ({ title: i.title.trim(), required_completions: Math.max(1, parseInt(i.required_completions) || 1) })),
      }),
    });
    if (res.ok) {
      const j = await res.json();
      setLists((prev) => [...prev, j.list]);
      setAllLists((prev) => [...prev, j.list]);
      setShowListModal(false);
    }
    setListBusy(false);
  }

  // -------- BARN/FORELDRE: huk av liste-item --------
  async function toggleListItemDone(list: ChoreList, item: ChoreListItem, done?: boolean) {
    const nextDone = done !== undefined ? done : !item.done_at;
    setBusyId(item.id);
    const res = await fetch("/api/chores/lists/items/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: item.id, done: nextDone }),
    });
    if (res.ok) {
      const j = await res.json();
      const updatedItem = j.item;
      const updatedList = j.list;
      setLists((prev) => prev.map((l) => {
        if (l.id !== list.id) return l;
        const newItems = l.items.map((it) => it.id === item.id ? { ...it, ...updatedItem } : it);
        return { ...l, ...(updatedList ? { done_at: updatedList.done_at, verified_at: updatedList.verified_at, verified_by: updatedList.verified_by } : {}), items: newItems };
      }));
      setAllLists((prev) => prev.map((l) => {
        if (l.id !== list.id) return l;
        const newItems = l.items.map((it) => it.id === item.id ? { ...it, ...updatedItem } : it);
        return { ...l, ...(updatedList ? { done_at: updatedList.done_at, verified_at: updatedList.verified_at, verified_by: updatedList.verified_by } : {}), items: newItems };
      }));
    }
    setBusyId(null);
  }

  // -------- FORELDRE: verifiser liste (med delvis-sjekk) --------
  function startVerifyList(list: ChoreList) {
    const doneItems = list.items.filter((i) => i.done_at != null).length;
    const totalItems = list.items.length;
    if (doneItems < totalItems) {
      setPartialVerify({ type: "list", id: list.id, title: list.title || "Oppgaveliste", value: list.value, completion_count: doneItems, required_completions: totalItems });
      setPartialVerifyValue(String(list.value));
    } else {
      doVerifyList(list.id);
    }
  }

  async function doVerifyList(id: string, overrideValue?: number) {
    setBusyId(id);
    const body: Record<string, unknown> = { id };
    if (overrideValue !== undefined) body.override_value = overrideValue;
    const res = await fetch("/api/chores/lists/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const j = await res.json();
      const updated = j.list;
      setLists((prev) => prev.map((l) => l.id === id ? { ...l, ...updated } : l));
      setAllLists((prev) => prev.map((l) => l.id === id ? { ...l, ...updated } : l));
    }
    setBusyId(null);
  }

  // -------- FORELDRE: avslå liste --------
  async function rejectList(list: ChoreList) {
    setBusyId(list.id);
    for (const item of list.items) {
      if ((item.completion_count ?? 0) > 0 || item.done_at) {
        await fetch("/api/chores/lists/items/done", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_id: item.id, done: false }),
        });
      }
    }
    setLists((prev) => prev.map((l) => l.id === list.id ? {
      ...l, done_at: null, verified_at: null, verified_by: null,
      items: l.items.map((i) => ({ ...i, completion_count: 0, done_at: null }))
    } : l));
    setAllLists((prev) => prev.map((l) => l.id === list.id ? {
      ...l, done_at: null, verified_at: null, verified_by: null,
      items: l.items.map((i) => ({ ...i, completion_count: 0, done_at: null }))
    } : l));
    setBusyId(null);
  }

  // -------- FORELDRE: slett liste --------
  async function deleteList(id: string) {
    if (!window.confirm("Slette denne listen?")) return;
    setLists((prev) => prev.filter((l) => l.id !== id));
    setAllLists((prev) => prev.filter((l) => l.id !== id));
    await fetch("/api/chores/lists/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  // -------- FORELDRE: slå av/på gjentagelse på liste --------
  async function toggleListRepeat(list: ChoreList) {
    const newVal = !list.repeat_weekly;
    setLists((prev) => prev.map((l) => l.id === list.id ? { ...l, repeat_weekly: newVal } : l));
    setAllLists((prev) => prev.map((l) => l.id === list.id ? { ...l, repeat_weekly: newVal } : l));
    await fetch("/api/chores/lists/repeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: list.id, repeatWeekly: newVal }),
    });
  }

  // -------- FORELDRE: verifiser enkeltoppgave (med delvis-sjekk) --------
  function startVerifyAssignment(a: ChoreAssignment) {
    const reqComp = a.required_completions ?? 1;
    const curCount = a.completion_count ?? 0;
    if (curCount < reqComp) {
      setPartialVerify({ type: "assignment", id: a.id, title: a.title, value: a.value, completion_count: curCount, required_completions: reqComp });
      setPartialVerifyValue(String(a.value));
    } else {
      verifyAssignment(a);
    }
  }

  // -------- DELVIS GODKJENNING: fullfør --------
  async function submitPartialVerify(useFullValue: boolean) {
    if (!partialVerify) return;
    setPartialVerifyBusy(true);
    const overrideValue = useFullValue ? undefined : (parseFloat(partialVerifyValue) || 0);
    if (partialVerify.type === "assignment") {
      setBusyId(partialVerify.id);
      const body: Record<string, unknown> = { id: partialVerify.id };
      if (!useFullValue) body.override_value = overrideValue;
      const res = await fetch("/api/chores/assignments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const j = await res.json();
        const updated = j.assignment;
        setAssignments((prev) => prev.map((x) => x.id === partialVerify.id ? { ...x, ...updated } : x));
        setAllAssignments((prev) => prev.map((x) => x.id === partialVerify.id ? { ...x, ...updated } : x));
        fetch("/api/chores/assignments").then((r) => r.ok ? r.json() : null).then((data) => { if (data) setAllAssignments(data); }).catch(() => {});
      }
      setBusyId(null);
    } else {
      await doVerifyList(partialVerify.id, overrideValue);
    }
    setPartialVerify(null);
    setPartialVerifyBusy(false);
  }

  // -------- SALDO-HJELPER --------
  function earnedThisWeek(childId: string): number {
    const fromAssignments = assignments.filter((a) => a.assigned_to === childId && a.verified_at).reduce((s, a) => s + a.value, 0);
    const fromLists = lists.filter((l) => l.assigned_to === childId && l.verified_at).reduce((s, l) => s + l.value, 0);
    return fromAssignments + fromLists;
  }

  function totalEarned(childId: string): number {
    const fromAssignments = allAssignments.filter((a) => a.assigned_to === childId && a.verified_at).reduce((s, a) => s + a.value, 0);
    const fromLists = allLists.filter((l) => l.assigned_to === childId && l.verified_at).reduce((s, l) => s + l.value, 0);
    return fromAssignments + fromLists;
  }

  function pendingThisWeek(childId: string): number {
    const fromAssignments = assignments.filter((a) => a.assigned_to === childId && a.done_at && !a.verified_at).reduce((s, a) => s + a.value, 0);
    const fromLists = lists.filter((l) => l.assigned_to === childId && l.done_at && !l.verified_at).reduce((s, l) => s + l.value, 0);
    return fromAssignments + fromLists;
  }

  function totalPaid(childId: string): number {
    return payments
      .filter((p) => p.child_id === childId)
      .reduce((s, p) => s + p.amount, 0);
  }

  function remainingBalance(childId: string): number {
    return Math.max(0, totalEarned(childId) - totalPaid(childId));
  }

  // --- Betal via Vipps ---
  async function payViaVipps(child: Child) {
    const amount = Math.round(remainingBalance(child.user_id));
    if (amount <= 0) return;
    if (!child.vipps_number) return;
    // Kopier nummeret til utklippstavlen og vis bekreftelsesmodal
    try { await navigator.clipboard.writeText(child.vipps_number); } catch { /* ignorert */ }
    setVippsHint({ childId: child.user_id, name: child.display_name, number: child.vipps_number, amount });
  }

  async function confirmVippsPayment() {
    if (!vippsHint) return;
    setVippsConfirmBusy(true);
    const res = await fetch("/api/chores/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ child_id: vippsHint.childId, amount: vippsHint.amount, method: "vipps", note: null }),
    });
    if (res.ok) {
      const j = await res.json();
      setPayments((prev) => [j.payment, ...prev]);
      // Hent fersk betalingsliste fra server
      fetch("/api/chores/payments").then((r) => r.ok ? r.json() : null).then((data) => { if (data) setPayments(data); }).catch(() => {});
    }
    setVippsConfirmBusy(false);
    setVippsHint(null);
  }

  // --- Registrer utbetaling ---
  function openPayoutModal(child: Child) {
    const balance = remainingBalance(child.user_id);
    setPayoutChild(child);
    setPayoutAmount(balance > 0 ? String(Math.round(balance)) : "");
    setPayoutMethod("cash");
    setPayoutNote("");
  }

  async function submitPayout(e: React.FormEvent) {
    e.preventDefault();
    if (!payoutChild) return;
    const amount = parseFloat(payoutAmount);
    if (isNaN(amount) || amount <= 0) return;
    setPayoutBusy(true);
    const res = await fetch("/api/chores/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        child_id: payoutChild.user_id,
        amount,
        method: payoutMethod,
        note: payoutNote.trim() || null,
      }),
    });
    if (res.ok) {
      const j = await res.json();
      setPayments((prev) => [j.payment, ...prev]);
      // Hent fersk betalingsliste fra server
      fetch("/api/chores/payments").then((r) => r.ok ? r.json() : null).then((data) => { if (data) setPayments(data); }).catch(() => {});
      setPayoutChild(null);
    }
    setPayoutBusy(false);
  }

  // -------- SLETT BETALING --------
  async function deletePayment(id: string) {
    if (!window.confirm("Slette denne utbetalingen?")) return;
    setPayments((prev) => prev.filter((p) => p.id !== id));
    await fetch("/api/chores/payments/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  // -------- BARN: foreslå oppgave --------
  async function submitPropose(e: React.FormEvent) {
    e.preventDefault();
    const title = proposeTitle.trim();
    if (!title) return;
    const value = parseFloat(proposeValue) || 0;
    const reqComp = Math.max(1, parseInt(proposeRequiredCompletions) || 1);
    setProposeBusy(true);
    const res = await fetch("/api/chores/proposals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, suggested_value: value, required_completions: reqComp }),
    });
    if (res.ok) {
      const j = await res.json();
      setProposals((prev) => [j.proposal, ...prev]);
      setProposeTitle("");
      setProposeValue("");
      setProposeRequiredCompletions("1");
      setShowProposeModal(false);
    }
    setProposeBusy(false);
  }

  // -------- FORELDRE: gjennomgå forslag --------
  async function clearReviewedProposals() {
    setClearProposalsBusy(true);
    try {
      const res = await fetch("/api/chores/proposals", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      if (res.ok) {
        setProposals((prev) => prev.filter((p) => p.proposed_by !== userId || p.status === "pending"));
      }
    } catch {
      // stille feil – bruker kan prøve igjen
    } finally {
      setClearProposalsBusy(false);
    }
  }

  function openReviewModal(p: ChoreProposal) {
    setReviewProposal(p);
    setReviewTitle(p.title);
    setReviewValue(p.suggested_value.toString());
    setReviewNote("");
    setReviewRepeat(false);
    setReviewError(null);
    setReviewWeekStart(weekStart);
  }

  async function submitReview(status: "approved" | "rejected") {
    if (!reviewProposal) return;
    setReviewBusy(true);
    setReviewError(null);
    const finalValue = parseFloat(reviewValue);
    try {
      const res = await fetch("/api/chores/proposals/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: reviewProposal.id,
          status,
          final_value: isNaN(finalValue) ? null : finalValue,
          final_title: reviewTitle.trim() || reviewProposal.title,
          review_note: reviewNote.trim() || null,
          repeat_weekly: reviewRepeat,
          required_completions: reviewProposal.required_completions ?? 1,
          week_start: toDateStr(reviewWeekStart),
        }),
      });
      if (res.ok) {
        const j = await res.json();
        setProposals((prev) => prev.map((p) => p.id === reviewProposal.id
          ? { ...p, status, reviewed_at: new Date().toISOString(), final_value: isNaN(finalValue) ? null : finalValue, review_note: reviewNote.trim() || null }
          : p));
        if (status === "approved" && j.assignment) {
          setAssignments((prev) => [...prev, j.assignment]);
          setAllAssignments((prev) => [...prev, j.assignment]);
        }
        setReviewProposal(null);
      } else {
        const j = await res.json().catch(() => ({}));
        setReviewError(j.error ?? "Noe gikk galt. Prøv igjen.");
      }
    } catch {
      setReviewError("Nettverksfeil. Prøv igjen.");
    } finally {
      setReviewBusy(false);
    }
  }

  // -------- RENDER --------
  if (authed === null) {
    return (
      <div style={{ minHeight: "100vh", background: BG, color: TEXT, display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontFamily: "system-ui" }}>
        <div style={spinner} />
        <span>Laster…</span>
      </div>
    );
  }

  if (!authed) {
    return (
      <div style={{ minHeight: "100vh", background: BG, color: TEXT, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui" }}>
        <div style={{ textAlign: "center" }}>
          <p>Du må være innlogget for å bruke denne siden.</p>
          <Link href="/login" style={{ color: ACCENT }}>Logg inn</Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "system-ui", background: BG, color: TEXT, minHeight: "100vh", padding: 12, maxWidth: 700, margin: "0 auto", boxSizing: "border-box" }}>
      {/* TOPP */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16, borderBottom: `1px solid ${BORDER}`, paddingBottom: 12, flexWrap: "wrap" }}>
        <Link href="/" style={{ color: TEXT, textDecoration: "none", fontSize: 20, fontWeight: 700 }}>←</Link>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, flexGrow: 1 }}>Ukepenger</h1>
        <button
          onClick={refreshAll}
          disabled={refreshing}
          title="Oppdater"
          style={{ ...btn, padding: "6px 10px", fontSize: 16, opacity: refreshing ? 0.5 : 1 }}
        >
          {refreshing ? "…" : "↻"}
        </button>
      </div>

      {/* FANER (kun foreldre/admin) */}
      {isParentOrAdmin && (
        <div style={{ display: "flex", borderBottom: `1px solid ${BORDER}`, marginBottom: 20 }}>
          {(["tasks", "templates"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                padding: "10px 16px",
                background: "transparent",
                border: "none",
                borderBottom: tab === t ? `2px solid ${ACCENT}` : "2px solid transparent",
                color: tab === t ? TEXT : "#8b949e",
                cursor: "pointer",
                fontSize: 14,
                fontWeight: tab === t ? 600 : 400,
                whiteSpace: "nowrap",
              }}
            >
              {t === "tasks" ? (
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  📋 Oppgaver
                  {proposals.filter((p) => p.status === "pending").length > 0 && (
                    <span style={{ background: WARN, color: "#000", borderRadius: 999, fontSize: 11, fontWeight: 700, padding: "1px 6px", lineHeight: 1.4 }}>
                      {proposals.filter((p) => p.status === "pending").length}
                    </span>
                  )}
                </span>
              ) : "📝 Oppgavemaler"}
            </button>
          ))}
        </div>
      )}

      {/* UKE-NAVIGASJON */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button onClick={() => setWeekStart((d) => addDays(d, -7))} style={btn}>←</button>
        <span style={{ fontWeight: 700 }}>Uke {weekNum}</span>
        <button onClick={() => addDays(weekStart, 7) && setWeekStart((d) => addDays(d, 7))} style={btn}>→</button>
        <button onClick={() => setWeekStart(startOfWeek(new Date()))} style={{ ...btn, marginLeft: "auto" }}>I dag</button>
        {isParentOrAdmin && tab === "tasks" && (
          <button onClick={() => openTypeChooser("")} style={btnAccent}>+ Ny oppgave</button>
        )}
      </div>

      {/* INNSTILLING: Krev godkjenning (kun foreldre/admin) */}
      {isParentOrAdmin && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, padding: "8px 12px", borderRadius: 8, background: BG3, border: `1px solid ${BORDER}`, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, flex: 1 }}>Krev foreldregodkjenning</span>
          <button
            onClick={toggleRequireVerification}
            disabled={settingsBusy}
            style={{
              width: 44,
              height: 24,
              borderRadius: 999,
              border: "none",
              background: requireVerification ? ACCENT : "#4b5563",
              cursor: "pointer",
              position: "relative",
              transition: "background 0.2s",
              flexShrink: 0,
            }}
            title={requireVerification ? "Slå av godkjenning" : "Slå på godkjenning"}
          >
            <span style={{
              position: "absolute",
              top: 3,
              left: requireVerification ? 22 : 3,
              width: 18,
              height: 18,
              borderRadius: 999,
              background: "#fff",
              transition: "left 0.2s",
            }} />
          </button>
          <span style={{ fontSize: 12, opacity: 0.6, width: "100%" }}>
            {requireVerification
              ? `Barn merker oppgaven ferdig → foreldre godkjenner → ${rewardType === "money" ? "pengene utbetales" : "belønning gis"}`
              : `Barn merker oppgaven ferdig → ${rewardType === "money" ? "pengene utbetales automatisk" : "belønning gis automatisk"}`}
          </span>
          {/* Belønningstype */}
          <span style={{ fontSize: 13, flex: 1, marginTop: 8 }}>Belønning</span>
          <div style={{ display: "flex", gap: 6, width: "100%", marginTop: 2 }}>
            <button
              onClick={() => rewardType !== "money" && toggleRewardType()}
              disabled={settingsBusy}
              style={{ ...btn, fontSize: 12, padding: "5px 12px", background: rewardType === "money" ? ACCENT : "#1a1f2b", border: `1px solid ${rewardType === "money" ? ACCENT : "#4b5563"}`, fontWeight: rewardType === "money" ? 700 : 400 }}
            >
              💰 Penger
            </button>
            <button
              onClick={() => rewardType !== "other" && toggleRewardType()}
              disabled={settingsBusy}
              style={{ ...btn, fontSize: 12, padding: "5px 12px", background: rewardType === "other" ? ACCENT : "#1a1f2b", border: `1px solid ${rewardType === "other" ? ACCENT : "#4b5563"}`, fontWeight: rewardType === "other" ? 700 : 400 }}
            >
              🎁 Annet
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.7, marginBottom: 16 }}>
          <div style={spinner} /> Henter…
        </div>
      )}

      {/* ======== FORELDRE: VENTENDE FORSLAG ======== */}
      {isParentOrAdmin && tab === "tasks" && proposals.filter((p) => p.status === "pending").length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8, color: WARN }}>
            💡 Forslag til godkjenning ({proposals.filter((p) => p.status === "pending").length})
          </div>
          {proposals.filter((p) => p.status === "pending").map((p) => (
            <div key={p.id} style={{ ...card, display: "flex", alignItems: "center", gap: 10, marginBottom: 8, borderColor: "#3a2e10" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {children.find((c) => c.user_id === p.proposed_by)?.display_name ?? "Ukjent"}
                </div>
                <div style={{ fontSize: 13, opacity: 0.8, marginTop: 2 }}>«{p.title}»</div>
                <div style={{ fontSize: 12, opacity: 0.5, marginTop: 2 }}>Foreslått lønn: {p.suggested_value.toFixed(0)} kr</div>
              </div>
              <button onClick={() => openReviewModal(p)} style={{ ...btnAccent, fontSize: 13, flexShrink: 0 }}>
                Gjennomgå
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ======== FORELDRE: OPPGAVEOVERSIKT ======== */}
      {isParentOrAdmin && tab === "tasks" && (
        <div style={{ display: "grid", gap: 20 }}>
          {children.length === 0 ? (
            <p style={{ opacity: 0.6 }}>Ingen barn registrert i familien ennå. Inviter noen med rolle «Barn» i admin-panelet.</p>
          ) : (
            children.map((child) => {
              const childAssignments = assignments.filter((a) => a.assigned_to === child.user_id);
              const thisWeek = earnedThisWeek(child.user_id);
              const total = totalEarned(child.user_id);
              const pending = pendingThisWeek(child.user_id);

              const paid = totalPaid(child.user_id);
              const remaining = remainingBalance(child.user_id);

              return (
                <div key={child.user_id} style={card}>
                  {/* Rad 1: Navn + Gi oppgave */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <div style={{ fontWeight: 700, fontSize: 16, flex: 1 }}>{child.display_name}</div>
                    <button
                      onClick={() => openTypeChooser(child.user_id)}
                      style={{ ...btn, fontSize: 12, padding: "5px 10px", flexShrink: 0 }}
                    >
                      + Gi oppgave
                    </button>
                  </div>

                  {/* Rad 2: Saldo-stats */}
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 10, fontSize: 13 }}>
                    <span style={{ color: ACCENT }}>Tjent denne uken: {thisWeek.toFixed(0)} kr</span>
                    {pending > 0 && <span style={{ color: WARN }}>Venter: {pending.toFixed(0)} kr</span>}
                    <span style={{ opacity: 0.6 }}>Totalt: {total.toFixed(0)} kr</span>
                    {paid > 0 && <span style={{ opacity: 0.6 }}>Utbetalt: {paid.toFixed(0)} kr</span>}
                    {remaining > 0 && <span style={{ fontWeight: 700, color: WARN }}>Tilgode: {remaining.toFixed(0)} kr</span>}
                  </div>

                  {/* Rad 3: Utbetalingsknapper — vises alltid når det finnes godkjente oppgaver */}
                  {total > 0 && (
                    <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
                      {remaining > 0 && child.vipps_number && (
                        <button
                          onClick={() => payViaVipps(child)}
                          title={`Betal ${remaining.toFixed(0)} kr til ${child.vipps_number} via Vipps`}
                          style={{ ...btnAccent, fontSize: 13 }}
                        >
                          💸 Vipps {remaining.toFixed(0)} kr
                        </button>
                      )}
                      <button
                        onClick={() => openPayoutModal(child)}
                        style={{ ...btn, fontSize: 13 }}
                      >
                        {remaining > 0
                          ? (child.vipps_number ? "💵 Annen måte" : "💵 Registrer utbetaling")
                          : "💵 Registrer utbetaling"}
                      </button>
                      {remaining === 0 && paid > 0 && (
                        <span style={{ fontSize: 12, opacity: 0.5 }}>Alt utbetalt ✓</span>
                      )}
                    </div>
                  )}

                  {/* Betalingshistorikk */}
                  {payments.filter((p) => p.child_id === child.user_id).length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 4, textTransform: "uppercase", letterSpacing: 1 }}>Betalingshistorikk</div>
                      {payments.filter((p) => p.child_id === child.user_id).map((p) => (
                        <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, padding: "3px 0", borderBottom: `1px solid ${BORDER}` }}>
                          <span style={{ opacity: 0.5 }}>{new Date(p.paid_at).toLocaleDateString("nb-NO")}</span>
                          <span style={{ flex: 1 }}>{p.method === "vipps" ? "📱 Vipps" : p.method === "cash" ? "💵 Kontant" : "📌 Annen"}</span>
                          <span style={{ fontWeight: 600 }}>{p.amount.toFixed(0)} kr</span>
                          <button
                            onClick={() => deletePayment(p.id)}
                            style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 14, padding: "0 2px", lineHeight: 1 }}
                            title="Slett betaling"
                          >×</button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Oppgaveliste */}
                  {childAssignments.length === 0 ? (
                    <p style={{ opacity: 0.5, fontSize: 13, margin: 0 }}>Ingen oppgaver denne uken.</p>
                  ) : (
                    <div style={{ display: "grid", gap: 6 }}>
                      {childAssignments.map((a) => {
                        const reqComp = a.required_completions ?? 1;
                        const curCount = a.completion_count ?? 0;
                        return (
                        <div
                          key={a.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 10px",
                            borderRadius: 8,
                            background: a.verified_at ? "#0f2a1a" : a.done_at ? "#1a1f10" : BG3,
                            border: `1px solid ${a.verified_at ? "#1a4731" : a.done_at ? "#2d3016" : BORDER}`,
                            opacity: busyId === a.id ? 0.6 : 1,
                          }}
                        >
                          {/* Status-badge */}
                          <span style={{ fontSize: 16, flexShrink: 0 }}>
                            {a.verified_at ? "✅" : a.done_at ? "⏳" : "⬜"}
                          </span>
                          <div style={{ flex: 1 }}>
                            <span style={{ fontSize: 14, textDecoration: a.verified_at ? "line-through" : "none", opacity: a.verified_at ? 0.6 : 1 }}>
                              {a.title}
                            </span>
                            {reqComp > 1 && (
                              <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>
                                Utført {curCount}/{reqComp} ganger
                              </div>
                            )}
                          </div>
                          <span style={{ fontSize: 13, fontWeight: 600, color: a.verified_at ? ACCENT : TEXT }}>
                            {a.value.toFixed(0)} kr
                          </span>
                          {/* Gjenta-badge */}
                          {a.repeat_weekly && (
                            <span title="Gjentas ukentlig" style={{ fontSize: 13, opacity: 0.7, flexShrink: 0 }}>🔁</span>
                          )}
                          {/* Verifiser-knapp — vises også ved delvis fullføring */}
                          {((a.done_at || (a.completion_count ?? 0) > 0)) && !a.verified_at && (
                            <button
                              onClick={() => startVerifyAssignment(a)}
                              disabled={busyId === a.id}
                              style={{ ...btnAccent, fontSize: 12, padding: "4px 10px" }}
                            >
                              Godkjenn
                            </button>
                          )}
                          {/* Avslå-knapp (kun om barnet har huket av og oppgaven IKKE er godkjent) */}
                          {a.done_at && !a.verified_at && (
                            <button
                              onClick={() => rejectAssignment(a)}
                              disabled={busyId === a.id}
                              style={{ ...btnDanger, fontSize: 12, padding: "4px 10px" }}
                            >
                              Avslå
                            </button>
                          )}
                          {/* Stopp/gjenoppta gjentagelse */}
                          <button
                            onClick={() => toggleRepeat(a)}
                            title={a.repeat_weekly ? "Stopp gjentagelse" : "Gjenta ukentlig"}
                            style={{ background: "none", border: "none", color: a.repeat_weekly ? ACCENT : "#6b7280", cursor: "pointer", fontSize: 15, padding: "2px 4px", lineHeight: 1 }}
                          >
                            🔁
                          </button>
                          <button
                            onClick={() => deleteAssignment(a.id)}
                            style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }}
                            title="Slett"
                          >
                            ×
                          </button>
                        </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Lister */}
                  {(() => {
                    const childLists = lists.filter((l) => l.assigned_to === child.user_id);
                    if (childLists.length === 0) return null;
                    return (
                      <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                        {childLists.map((list) => {
                          const doneItems = list.items.filter((i) => i.done_at != null).length;
                          const totalItems = list.items.length;
                          const anyProgress = doneItems > 0 || list.items.some((i) => (i.completion_count ?? 0) > 0);
                          return (
                            <div
                              key={list.id}
                              style={{
                                padding: "8px 10px",
                                borderRadius: 8,
                                background: list.verified_at ? "#0f2a1a" : list.done_at ? "#1a1f10" : BG3,
                                border: `1px solid ${list.verified_at ? "#1a4731" : list.done_at ? "#2d3016" : BORDER}`,
                                opacity: busyId === list.id ? 0.6 : 1,
                              }}
                            >
                              {/* List header */}
                              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                                <span style={{ fontSize: 14 }}>
                                  {list.verified_at ? "✅" : list.done_at ? "⏳" : "📋"}
                                </span>
                                <span style={{ flex: 1, fontWeight: 600, fontSize: 14, textDecoration: list.verified_at ? "line-through" : "none", opacity: list.verified_at ? 0.6 : 1 }}>
                                  {list.title || "Oppgaveliste"}
                                </span>
                                <span style={{ fontSize: 12, opacity: 0.6 }}>{doneItems}/{totalItems}</span>
                                {list.repeat_weekly && <span title="Gjentas ukentlig" style={{ fontSize: 13, opacity: 0.7 }}>🔁</span>}
                                {(anyProgress || list.done_at) && !list.verified_at && (
                                  <button onClick={() => startVerifyList(list)} disabled={busyId === list.id} style={{ ...btnAccent, fontSize: 12, padding: "4px 10px" }}>Godkjenn</button>
                                )}
                                {list.done_at && !list.verified_at && (
                                  <button onClick={() => rejectList(list)} disabled={busyId === list.id} style={{ ...btnDanger, fontSize: 12, padding: "4px 10px" }}>Avslå</button>
                                )}
                                <button onClick={() => toggleListRepeat(list)} title={list.repeat_weekly ? "Stopp gjentagelse" : "Gjenta ukentlig"} style={{ background: "none", border: "none", color: list.repeat_weekly ? ACCENT : "#6b7280", cursor: "pointer", fontSize: 15, padding: "2px 4px", lineHeight: 1 }}>🔁</button>
                                <button onClick={() => deleteList(list.id)} style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }} title="Slett">×</button>
                              </div>
                              {/* Items */}
                              <div style={{ display: "grid", gap: 3, paddingLeft: 22 }}>
                                {list.items.map((item) => {
                                  const reqComp = item.required_completions ?? 1;
                                  const curCount = item.completion_count ?? 0;
                                  return (
                                    <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                                      <span style={{ opacity: 0.7 }}>{item.done_at ? "✅" : curCount > 0 ? "🔄" : "⬜"}</span>
                                      <span style={{ flex: 1, textDecoration: item.done_at ? "line-through" : "none", opacity: item.done_at ? 0.6 : 1 }}>
                                        {item.title}
                                        {reqComp > 1 && <span style={{ opacity: 0.5, marginLeft: 4 }}>({curCount}/{reqComp})</span>}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              {/* Footer */}
                              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6, paddingTop: 4, borderTop: `1px solid ${BORDER}` }}>
                                <span style={{ fontSize: 13, fontWeight: 600, color: list.verified_at ? ACCENT : TEXT }}>
                                  {list.value.toFixed(0)} kr
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ======== FORELDRE: OPPGAVEMALER ======== */}
      {isParentOrAdmin && tab === "templates" && (
        <div>
          <div style={{ marginBottom: 16, display: "flex", gap: 8 }}>
            <button
              onClick={() => { setShowTemplateTypeChooser(true); setShowTemplateForm(false); setShowListTemplateForm(false); }}
              style={btnAccent}
            >
              + Ny mal
            </button>
          </div>

          {/* Typevalg for ny mal */}
          {showTemplateTypeChooser && (
            <div style={{ ...card, marginBottom: 20, display: "grid", gap: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Velg type mal</div>
              <div style={{ display: "grid", gap: 8 }}>
                <button
                  onClick={() => { setShowTemplateTypeChooser(false); setShowTemplateForm(true); setShowListTemplateForm(false); setNewTemplateTitle(""); setNewTemplateValue(""); setNewTemplateRequiredCompletions("1"); }}
                  style={{ ...btn, padding: "12px 14px", fontSize: 14, textAlign: "left", display: "flex", alignItems: "center", gap: 10 }}
                >
                  <span style={{ fontSize: 20 }}>✅</span>
                  <div>
                    <div style={{ fontWeight: 600 }}>Enkeltoppgave</div>
                    <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>Én oppgave med én belønning</div>
                  </div>
                </button>
                <button
                  onClick={() => { setShowTemplateTypeChooser(false); setShowListTemplateForm(true); setShowTemplateForm(false); setNewListTemplateTitle(""); setNewListTemplateValue(""); setNewListTemplateItems([{ title: "", required_completions: "1" }]); }}
                  style={{ ...btn, padding: "12px 14px", fontSize: 14, textAlign: "left", display: "flex", alignItems: "center", gap: 10 }}
                >
                  <span style={{ fontSize: 20 }}>📋</span>
                  <div>
                    <div style={{ fontWeight: 600 }}>Liste</div>
                    <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>Flere oppgaver med én felles belønning</div>
                  </div>
                </button>
              </div>
              <button onClick={() => setShowTemplateTypeChooser(false)} style={{ ...btn, fontSize: 13, justifySelf: "start" }}>Avbryt</button>
            </div>
          )}

          {/* Ny enkeltoppgave-mal */}
          {showTemplateForm && (
            <form onSubmit={addTemplate} style={{ ...card, marginBottom: 20, display: "grid", gap: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
                <span>✅</span> Ny enkeltoppgave-mal
              </div>
              <input
                value={newTemplateTitle}
                onChange={(e) => setNewTemplateTitle(e.target.value)}
                placeholder="Navn på oppgave (f.eks. Rydde rommet)"
                style={inputStyle}
                required
                autoFocus
              />
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={newTemplateValue}
                  onChange={(e) => setNewTemplateValue(e.target.value)}
                  placeholder="Standardverdi (kr)"
                  style={{ ...inputStyle, width: 160 }}
                />
                <span style={{ opacity: 0.6, fontSize: 13 }}>kr (kan overstyres ved tildeling)</span>
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <label style={{ fontSize: 13, opacity: 0.7 }}>Antall ganger</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={newTemplateRequiredCompletions}
                  onChange={(e) => setNewTemplateRequiredCompletions(e.target.value)}
                  style={{ ...inputStyle, width: 80 }}
                />
                <span style={{ opacity: 0.6, fontSize: 13 }}>gang(er) (kan overstyres ved tildeling)</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" disabled={templateBusy} style={btnAccent}>{templateBusy ? "Lagrer…" : "Lagre mal"}</button>
                <button type="button" onClick={() => setShowTemplateForm(false)} disabled={templateBusy} style={btn}>Avbryt</button>
              </div>
            </form>
          )}

          {/* Ny listemmal */}
          {showListTemplateForm && (
            <form onSubmit={addListTemplate} style={{ ...card, marginBottom: 20, display: "grid", gap: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
                <span>📋</span> Ny listemal
              </div>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Navn på malen</span>
                <input
                  value={newListTemplateTitle}
                  onChange={(e) => setNewListTemplateTitle(e.target.value)}
                  placeholder="f.eks. Ukentlige plikter"
                  style={inputStyle}
                  required
                  autoFocus
                />
              </label>
              <div style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Oppgaver</span>
                {newListTemplateItems.map((item, idx) => (
                  <div key={idx} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input
                      value={item.title}
                      onChange={(e) => setNewListTemplateItems((prev) => prev.map((it, i) => i === idx ? { ...it, title: e.target.value } : it))}
                      placeholder={`Oppgave ${idx + 1}`}
                      style={{ ...inputStyle, flex: 1 }}
                      required={idx === 0}
                    />
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={item.required_completions}
                      onChange={(e) => setNewListTemplateItems((prev) => prev.map((it, i) => i === idx ? { ...it, required_completions: e.target.value } : it))}
                      title="Antall ganger"
                      style={{ ...inputStyle, width: 60, textAlign: "center" }}
                    />
                    {newListTemplateItems.length > 1 && (
                      <button type="button" onClick={() => setNewListTemplateItems((prev) => prev.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 18, padding: "0 4px", flexShrink: 0 }}>×</button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setNewListTemplateItems((prev) => [...prev, { title: "", required_completions: "1" }])}
                  style={{ ...btn, fontSize: 13, padding: "5px 10px", justifySelf: "start" }}
                >
                  + Legg til oppgave
                </button>
                <div style={{ fontSize: 11, opacity: 0.5 }}>Tallet til høyre er antall ganger oppgaven må utføres</div>
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={newListTemplateValue}
                  onChange={(e) => setNewListTemplateValue(e.target.value)}
                  placeholder="Standardbelønning (kr)"
                  style={{ ...inputStyle, width: 180 }}
                />
                <span style={{ opacity: 0.6, fontSize: 13 }}>kr (kan overstyres ved tildeling)</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" disabled={templateBusy} style={btnAccent}>{templateBusy ? "Lagrer…" : "Lagre listemal"}</button>
                <button type="button" onClick={() => setShowListTemplateForm(false)} disabled={templateBusy} style={btn}>Avbryt</button>
              </div>
            </form>
          )}

          {templates.length === 0 ? (
            <p style={{ opacity: 0.6 }}>Ingen maler ennå. Opprett gjenbrukbare oppgaver her.</p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {templates.map((t) => (
                <div key={t.id} style={{ ...card, display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <span style={{ fontSize: 18, marginTop: 2 }}>{t.type === "list" ? "📋" : "✅"}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{t.title}</div>
                    {t.type === "single" && (t.required_completions ?? 1) > 1 && (
                      <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>{t.required_completions} ganger</div>
                    )}
                    {t.type === "list" && t.items.length > 0 && (
                      <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>
                        {t.items.length} oppgave{t.items.length !== 1 ? "r" : ""}
                        {t.items.slice(0, 3).map((it, i) => (
                          <span key={it.id}>{i === 0 ? ": " : ", "}{it.title}{it.required_completions > 1 ? ` ×${it.required_completions}` : ""}</span>
                        ))}
                        {t.items.length > 3 && <span>…</span>}
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: 13, opacity: 0.7, flexShrink: 0 }}>{t.default_value.toFixed(0)} kr</span>
                  <button
                    onClick={() => {
                      if (t.type === "list") {
                        openListModal(undefined, t);
                        setTab("tasks");
                      } else {
                        openAssignModal(t.id);
                        setTab("tasks");
                      }
                    }}
                    style={{ ...btnAccent, fontSize: 12, padding: "5px 10px", flexShrink: 0 }}
                  >
                    Tildel
                  </button>
                  <button
                    onClick={() => deleteTemplate(t.id)}
                    title="Slett mal"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                      border: "1px solid #7f1d1d",
                      background: "#1a1f2b",
                      color: "#fca5a5",
                      cursor: "pointer",
                      fontSize: 16,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 0,
                      flexShrink: 0,
                    }}
                  >
                    🗑️
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======== BARN: MINE OPPGAVER ======== */}
      {isChild && (
        <div>
          {/* Saldo-kort */}
          <div style={{ ...card, marginBottom: 20, background: BG3 }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Min saldo</div>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Tjent denne uken</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: ACCENT }}>
                  {userId ? earnedThisWeek(userId).toFixed(0) : "0"} kr
                </div>
              </div>
              {userId && pendingThisWeek(userId) > 0 && (
                <div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Venter godkjenning</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: WARN }}>
                    {pendingThisWeek(userId).toFixed(0)} kr
                  </div>
                </div>
              )}
              <div>
                <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Totalt tjent</div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>
                  {userId ? totalEarned(userId).toFixed(0) : "0"} kr
                </div>
              </div>
              {userId && totalPaid(userId) > 0 && (
                <div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Utbetalt</div>
                  <div style={{ fontSize: 22, fontWeight: 700, opacity: 0.6 }}>
                    {totalPaid(userId).toFixed(0)} kr
                  </div>
                </div>
              )}
              {userId && remainingBalance(userId) > 0 && (
                <div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Tilgode</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: WARN }}>
                    {remainingBalance(userId).toFixed(0)} kr
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Oppgaveliste */}
          {loading ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.7 }}>
              <div style={spinner} /> Henter…
            </div>
          ) : assignments.filter((a) => a.assigned_to === userId).length === 0 ? (
            <p style={{ opacity: 0.6 }}>Ingen oppgaver denne uken. 🎉</p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {assignments
                .filter((a) => a.assigned_to === userId)
                .map((a) => {
                  const reqComp = a.required_completions ?? 1;
                  const curCount = a.completion_count ?? 0;
                  const isMulti = reqComp > 1;
                  return (
                  <div
                    key={a.id}
                    style={{
                      ...card,
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      background: a.verified_at ? "#0f2a1a" : a.done_at ? "#1a1f10" : BG2,
                      border: `1px solid ${a.verified_at ? "#1a4731" : a.done_at ? "#2d3016" : BORDER}`,
                      opacity: busyId === a.id ? 0.6 : 1,
                    }}
                  >
                    {!isMulti && (
                      <input
                        type="checkbox"
                        checked={!!a.done_at}
                        disabled={!!a.verified_at || busyId === a.id}
                        onChange={() => toggleDone(a)}
                        style={{ width: 20, height: 20, accentColor: ACCENT, flexShrink: 0, cursor: a.verified_at ? "default" : "pointer" }}
                      />
                    )}
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: 15, textDecoration: a.verified_at ? "line-through" : "none", opacity: a.verified_at ? 0.6 : 1 }}>
                        {a.title}
                      </span>
                      {isMulti && (
                        <div style={{ fontSize: 12, marginTop: 4, opacity: 0.7 }}>
                          Utført {curCount}/{reqComp} ganger
                        </div>
                      )}
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                      <div style={{ fontWeight: 700, color: a.verified_at ? ACCENT : TEXT }}>
                        {a.value.toFixed(0)} kr
                      </div>
                      {!isMulti && (
                        <div style={{ fontSize: 11, opacity: 0.6 }}>
                          {a.verified_at ? "✅ Godkjent" : a.done_at ? "⏳ Venter" : "⬜ Ikke gjort"}
                        </div>
                      )}
                      {/* Multi-completion: Utfør-knapp */}
                      {isMulti && !a.verified_at && !a.done_at && (
                        <button
                          onClick={() => toggleDone(a)}
                          disabled={busyId === a.id}
                          style={{ ...btnAccent, fontSize: 13, padding: "5px 12px" }}
                        >
                          {busyId === a.id ? "…" : "Utfør"}
                        </button>
                      )}
                      {isMulti && a.done_at && !a.verified_at && (
                        <div style={{ fontSize: 11, opacity: 0.6 }}>⏳ Venter godkjenning</div>
                      )}
                      {isMulti && a.verified_at && (
                        <div style={{ fontSize: 11, opacity: 0.6 }}>✅ Godkjent</div>
                      )}
                      {/* Angre-knapp: for enkelt-oppgaver via toggleDone, for fler-ganger via rejectAssignment */}
                      {!a.verified_at && (a.done_at || (!isMulti ? false : curCount > 0)) && (
                        <button
                          onClick={() => isMulti ? rejectAssignment(a) : toggleDone(a)}
                          disabled={busyId === a.id}
                          style={{ fontSize: 11, background: "none", border: "none", color: "#9ca3af", cursor: "pointer", padding: "2px 0", textDecoration: "underline" }}
                        >
                          Angre
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
            </div>
          )}

          {/* Lister */}
          {userId && lists.filter((l) => l.assigned_to === userId).length > 0 && (
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              {lists.filter((l) => l.assigned_to === userId).map((list) => {
                const allVerified = !!list.verified_at;
                return (
                  <div
                    key={list.id}
                    style={{
                      ...card,
                      background: allVerified ? "#0f2a1a" : list.done_at ? "#1a1f10" : BG2,
                      border: `1px solid ${allVerified ? "#1a4731" : list.done_at ? "#2d3016" : BORDER}`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <span>{allVerified ? "✅" : list.done_at ? "⏳" : "📋"}</span>
                      <span style={{ flex: 1, fontWeight: 700, fontSize: 15, textDecoration: allVerified ? "line-through" : "none", opacity: allVerified ? 0.6 : 1 }}>
                        {list.title || "Oppgaveliste"}
                      </span>
                      <span style={{ fontWeight: 700, color: allVerified ? ACCENT : TEXT }}>
                        {list.value.toFixed(0)} kr
                      </span>
                    </div>
                    <div style={{ display: "grid", gap: 6 }}>
                      {list.items.map((item) => {
                        const reqComp = item.required_completions ?? 1;
                        const curCount = item.completion_count ?? 0;
                        const isMulti = reqComp > 1;
                        return (
                          <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, background: BG3, border: `1px solid ${BORDER}`, opacity: busyId === item.id ? 0.6 : 1 }}>
                            {!isMulti && (
                              <input
                                type="checkbox"
                                checked={!!item.done_at}
                                disabled={!!allVerified || busyId === item.id}
                                onChange={() => !allVerified && toggleListItemDone(list, item)}
                                style={{ width: 18, height: 18, accentColor: ACCENT, flexShrink: 0, cursor: allVerified ? "default" : "pointer" }}
                              />
                            )}
                            <div style={{ flex: 1 }}>
                              <span style={{ fontSize: 14, textDecoration: item.done_at ? "line-through" : "none", opacity: item.done_at ? 0.6 : 1 }}>
                                {item.title}
                              </span>
                              {isMulti && <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>Utført {curCount}/{reqComp} ganger</div>}
                            </div>
                            {isMulti && !allVerified && !item.done_at && (
                              <button onClick={() => toggleListItemDone(list, item, true)} disabled={busyId === item.id} style={{ ...btnAccent, fontSize: 13, padding: "4px 10px" }}>
                                {busyId === item.id ? "…" : "Utfør"}
                              </button>
                            )}
                            {!allVerified && (item.done_at || (isMulti && curCount > 0)) && (
                              <button onClick={() => toggleListItemDone(list, item, false)} disabled={busyId === item.id} style={{ fontSize: 11, background: "none", border: "none", color: "#9ca3af", cursor: "pointer", padding: "2px 0", textDecoration: "underline" }}>
                                Angre
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {allVerified && <div style={{ fontSize: 12, opacity: 0.5, marginTop: 8, textAlign: "right" }}>✅ Godkjent</div>}
                    {list.done_at && !allVerified && <div style={{ fontSize: 12, opacity: 0.5, marginTop: 8, textAlign: "right" }}>⏳ Venter godkjenning</div>}
                  </div>
                );
              })}
            </div>
          )}

          {/* Foreslå oppgave */}
          {canPropose && (
            <div style={{ marginTop: 20 }}>
              <button onClick={() => { setProposeTitle(""); setProposeValue(""); setShowProposeModal(true); }} style={btnAccent}>
                💡 Foreslå oppgave
              </button>
            </div>
          )}

          {/* Mine forslag */}
          {proposals.filter((p) => p.proposed_by === userId).length > 0 && (
            <div style={{ marginTop: 24 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 14, opacity: 0.8, flex: 1 }}>Mine forslag</div>
                {proposals.some((p) => p.proposed_by === userId && p.status !== "pending") && (
                  <button
                    onClick={clearReviewedProposals}
                    disabled={clearProposalsBusy}
                    style={{ ...btn, fontSize: 12, padding: "4px 10px", opacity: clearProposalsBusy ? 0.5 : 1 }}
                  >
                    {clearProposalsBusy ? "Tømmer…" : "Tøm listen"}
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {proposals.filter((p) => p.proposed_by === userId).map((p) => (
                  <div key={p.id} style={{
                    ...card,
                    display: "flex", alignItems: "center", gap: 10,
                    background: p.status === "approved" ? "#0f2a1a" : p.status === "rejected" ? "#1a0f0f" : BG3,
                    border: `1px solid ${p.status === "approved" ? "#1a4731" : p.status === "rejected" ? "#3a1a1a" : BORDER}`,
                  }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{p.title}</div>
                      <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>
                        Foreslått: {p.suggested_value.toFixed(0)} kr
                        {p.final_value != null && p.final_value !== p.suggested_value && (
                          <span style={{ marginLeft: 6, color: ACCENT }}>→ {p.final_value.toFixed(0)} kr</span>
                        )}
                      </div>
                      {p.review_note && (
                        <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4, fontStyle: "italic" }}>"{p.review_note}"</div>
                      )}
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, flexShrink: 0, color: p.status === "approved" ? ACCENT : p.status === "rejected" ? "#f87171" : WARN }}>
                      {p.status === "approved" ? "✅ Godkjent" : p.status === "rejected" ? "❌ Avslått" : "⏳ Venter"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fallback for member-rolle */}
      {role === "member" && (
        <p style={{ opacity: 0.6 }}>Du har ikke tilgang til ukepenger-funksjonen. Kontakt en admin for å få tildelt rollen «Foreldre» eller «Barn».</p>
      )}

      {/* ======== VIPPS-HINT: Send via Vipps og bekreft betaling ======== */}
      {vippsHint && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={() => setVippsHint(null)}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24, maxWidth: 340, width: "90%", textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>📱</div>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Betal via Vipps</div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16 }}>{vippsHint.amount} kr til {vippsHint.name}</div>
            <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 10, padding: "12px 16px", marginBottom: 8 }}>
              <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 4 }}>Vipps-nummer (kopiert)</div>
              <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: 2, color: ACCENT }}>{vippsHint.number}</div>
            </div>
            <div style={{ fontSize: 12, opacity: 0.5, marginBottom: 16 }}>
              Nummeret er kopiert til utklippstavlen.<br />Åpne Vipps, lim inn nummeret og betal.
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 8 }}>
              <a
                href="vipps://"
                style={{ ...btn, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14 }}
              >
                Åpne Vipps
              </a>
            </div>
            <div style={{ borderTop: `1px solid ${BORDER}`, paddingTop: 16, marginTop: 8 }}>
              <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 10 }}>
                Klikk her når betalingen er gjennomført:
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <button
                  onClick={confirmVippsPayment}
                  disabled={vippsConfirmBusy}
                  style={{ ...btnAccent, fontSize: 14 }}
                >
                  {vippsConfirmBusy ? "Registrerer…" : "✓ Betaling gjennomført"}
                </button>
                <button onClick={() => setVippsHint(null)} style={{ ...btn, fontSize: 13 }}>Avbryt</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======== MODAL: Registrer utbetaling ======== */}
      {payoutChild && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setPayoutChild(null); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 380, width: "90%" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Registrer utbetaling</div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16 }}>til {payoutChild.display_name}</div>
            <form onSubmit={submitPayout} style={{ display: "grid", gap: 12 }}>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Beløp (kr)</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="0"
                  style={inputStyle}
                  required
                  autoFocus
                />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Betalingsmåte</span>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as "vipps" | "cash" | "other")}
                  style={inputStyle}
                >
                  <option value="cash">💵 Kontant</option>
                  <option value="vipps">📱 Vipps</option>
                  <option value="other">📌 Annen måte</option>
                </select>
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Merknad (valgfritt)</span>
                <input
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  placeholder="f.eks. for uke 8"
                  style={inputStyle}
                />
              </label>
              {payoutMethod === "vipps" && payoutChild.vipps_number && (
                <div style={{ fontSize: 12, padding: "8px 10px", borderRadius: 8, background: BG3, border: `1px solid ${BORDER}` }}>
                  Vipps-nummer: <strong>{payoutChild.vipps_number}</strong>
                  <a href="vipps://" style={{ marginLeft: 10, color: ACCENT, fontSize: 12 }}>Åpne Vipps →</a>
                </div>
              )}
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button type="submit" disabled={payoutBusy} style={btnAccent}>
                  {payoutBusy ? "Lagrer…" : "Registrer"}
                </button>
                <button type="button" onClick={() => setPayoutChild(null)} style={btn}>Avbryt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======== MODAL: Tildel oppgave ======== */}
      {showAssignModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowAssignModal(false); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 400, width: "90%", maxHeight: "80vh", overflowY: "auto" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 14 }}>Tildel oppgave</div>
            <form onSubmit={submitAssignment} style={{ display: "grid", gap: 12 }}>

              {/* Velg fra mal ELLER egendefinert */}
              {templates.length > 0 && (
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>Velg fra mal (valgfritt)</span>
                  <select
                    value={assignFromTemplate}
                    onChange={(e) => {
                      const tpl = templates.find((t) => t.id === e.target.value);
                      setAssignFromTemplate(e.target.value);
                      if (tpl) {
                        setAssignTitle(tpl.title);
                        setAssignValue(String(tpl.default_value));
                        setAssignRequiredCompletions(String(tpl.required_completions ?? 1));
                      } else {
                        setAssignTitle("");
                        setAssignValue("");
                        setAssignRequiredCompletions("1");
                      }
                    }}
                    style={{ ...inputStyle }}
                  >
                    <option value="">— Egendefinert oppgave —</option>
                    {templates.filter((t) => t.type === "single").map((t) => (
                      <option key={t.id} value={t.id}>{t.title} ({t.default_value.toFixed(0)} kr)</option>
                    ))}
                  </select>
                </label>
              )}

              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Oppgave</span>
                <input
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  placeholder="Hva skal gjøres?"
                  style={inputStyle}
                  required
                  autoFocus={templates.length === 0}
                />
              </label>

              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Verdi (kr)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={assignValue}
                  onChange={(e) => setAssignValue(e.target.value)}
                  placeholder="0"
                  style={{ ...inputStyle }}
                  required
                />
              </label>

              {children.length > 0 && (
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>Tildel til</span>
                  <select
                    value={assignTo}
                    onChange={(e) => setAssignTo(e.target.value)}
                    style={inputStyle}
                    required
                  >
                    {children.map((c) => (
                      <option key={c.user_id} value={c.user_id}>{c.display_name}</option>
                    ))}
                  </select>
                </label>
              )}

              <div style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Uke</span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => setAssignWeekStart((d) => addDays(d, -7))} style={{ ...btn, padding: "4px 10px" }}>←</button>
                  <span style={{ fontWeight: 600, minWidth: 72, textAlign: "center" }}>Uke {getWeekNumber(assignWeekStart)}</span>
                  <button type="button" onClick={() => setAssignWeekStart((d) => addDays(d, 7))} style={{ ...btn, padding: "4px 10px" }}>→</button>
                  {toDateStr(assignWeekStart) !== weekStartStr && (
                    <button type="button" onClick={() => setAssignWeekStart(weekStart)} style={{ ...btn, fontSize: 12, padding: "4px 8px" }}>Nå</button>
                  )}
                </div>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={assignRepeat}
                  onChange={(e) => setAssignRepeat(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: ACCENT }}
                />
                🔁 Gjenta ukentlig
              </label>

              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Antall ganger som må utføres</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={assignRequiredCompletions}
                  onChange={(e) => setAssignRequiredCompletions(e.target.value)}
                  placeholder="1"
                  style={{ ...inputStyle, width: 100 }}
                />
                {parseInt(assignRequiredCompletions) > 1 && (
                  <span style={{ fontSize: 12, opacity: 0.6 }}>
                    Barnet må trykke «Utfør» {assignRequiredCompletions} ganger for å fullføre oppgaven
                  </span>
                )}
              </label>

              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button type="submit" style={btnAccent}>Tildel</button>
                <button type="button" onClick={() => setShowAssignModal(false)} style={btn}>Avbryt</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ======== MODAL: Gjennomgå forslag (foreldre) ======== */}
      {reviewProposal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setReviewProposal(null); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 400, width: "90%" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Gjennomgå forslag</div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16 }}>
              fra {children.find((c) => c.user_id === reviewProposal.proposed_by)?.display_name ?? "Ukjent"}
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Oppgavetittel</span>
                <input
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Tittel"
                  style={inputStyle}
                  autoFocus
                />
              </label>
              {(reviewProposal.required_completions ?? 1) > 1 && (
                <div style={{ fontSize: 13, opacity: 0.7, padding: "6px 10px", background: BG3, borderRadius: 6, border: `1px solid ${BORDER}` }}>
                  Barnet foreslår at oppgaven skal utføres <strong>{reviewProposal.required_completions} ganger</strong>
                </div>
              )}
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Verdi (kr) — foreslått: {reviewProposal.suggested_value.toFixed(0)} kr</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={reviewValue}
                  onChange={(e) => setReviewValue(e.target.value)}
                  placeholder="0"
                  style={inputStyle}
                />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Merknad til barnet (valgfritt)</span>
                <input
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="f.eks. bra jobbet, men vi satte ned verdien litt"
                  style={inputStyle}
                />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={reviewRepeat}
                  onChange={(e) => setReviewRepeat(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: ACCENT }}
                />
                🔁 Gjenta ukentlig
              </label>

              <div style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Uke</span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => setReviewWeekStart((d) => addDays(d, -7))} style={{ ...btn, padding: "4px 10px" }}>←</button>
                  <span style={{ fontWeight: 600, minWidth: 72, textAlign: "center" }}>Uke {getWeekNumber(reviewWeekStart)}</span>
                  <button type="button" onClick={() => setReviewWeekStart((d) => addDays(d, 7))} style={{ ...btn, padding: "4px 10px" }}>→</button>
                  {toDateStr(reviewWeekStart) !== weekStartStr && (
                    <button type="button" onClick={() => setReviewWeekStart(weekStart)} style={{ ...btn, fontSize: 12, padding: "4px 8px" }}>Nå</button>
                  )}
                </div>
              </div>

              {reviewError && (
                <div style={{ fontSize: 13, color: "#f87171", padding: "6px 10px", background: "#2a1010", borderRadius: 6, border: "1px solid #5a2020" }}>
                  {reviewError}
                </div>
              )}
              <div style={{ display: "flex", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                <button
                  onClick={() => submitReview("approved")}
                  disabled={reviewBusy}
                  style={{ ...btnAccent, fontSize: 14 }}
                >
                  {reviewBusy ? "Lagrer…" : "✓ Godkjenn"}
                </button>
                <button
                  onClick={() => submitReview("rejected")}
                  disabled={reviewBusy}
                  style={{ ...btnDanger, fontSize: 14 }}
                >
                  ✗ Avslå
                </button>
                <button onClick={() => { setReviewProposal(null); setReviewError(null); }} style={{ ...btn, fontSize: 13 }}>Avbryt</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======== MODAL: Foreslå oppgave (barn) ======== */}
      {showProposeModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowProposeModal(false); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 380, width: "90%" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Foreslå oppgave</div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16 }}>Beskriv oppgaven og foreslå hva du synes er rimelig lønn.</div>
            <form onSubmit={submitPropose} style={{ display: "grid", gap: 12 }}>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Oppgave</span>
                <input
                  value={proposeTitle}
                  onChange={(e) => setProposeTitle(e.target.value)}
                  placeholder="Hva vil du gjøre?"
                  style={inputStyle}
                  required
                  autoFocus
                />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Foreslått lønn (kr)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={proposeValue}
                  onChange={(e) => setProposeValue(e.target.value)}
                  placeholder="0"
                  style={inputStyle}
                />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Antall ganger som må utføres</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={proposeRequiredCompletions}
                  onChange={(e) => setProposeRequiredCompletions(e.target.value)}
                  placeholder="1"
                  style={inputStyle}
                />
              </label>
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button type="submit" disabled={proposeBusy} style={btnAccent}>
                  {proposeBusy ? "Sender…" : "Send forslag"}
                </button>
                <button type="button" onClick={() => setShowProposeModal(false)} style={btn}>Avbryt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======== MODAL: Velg type ======== */}
      {showTypeChooser && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowTypeChooser(false); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24, maxWidth: 340, width: "90%", textAlign: "center" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>Hva vil du opprette?</div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 20 }}>Velg type oppgave</div>
            <div style={{ display: "grid", gap: 10 }}>
              <button
                onClick={() => { setShowTypeChooser(false); openAssignModal(undefined, typeChooserChildId || undefined); }}
                style={{ ...btn, padding: "14px 16px", fontSize: 15, textAlign: "left", display: "flex", alignItems: "center", gap: 12 }}
              >
                <span style={{ fontSize: 24 }}>✅</span>
                <div>
                  <div style={{ fontWeight: 600 }}>Enkeltoppgave</div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>Én oppgave med én belønning</div>
                </div>
              </button>
              <button
                onClick={() => openListModal(typeChooserChildId || undefined)}
                style={{ ...btn, padding: "14px 16px", fontSize: 15, textAlign: "left", display: "flex", alignItems: "center", gap: 12 }}
              >
                <span style={{ fontSize: 24 }}>📋</span>
                <div>
                  <div style={{ fontWeight: 600 }}>Liste</div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>Flere oppgaver med én felles belønning</div>
                </div>
              </button>
            </div>
            <button onClick={() => setShowTypeChooser(false)} style={{ ...btn, marginTop: 12, fontSize: 13 }}>Avbryt</button>
          </div>
        </div>
      )}

      {/* ======== MODAL: Opprett liste ======== */}
      {showListModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowListModal(false); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 440, width: "90%", maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 14 }}>📋 Opprett oppgaveliste</div>
            <form onSubmit={submitList} style={{ display: "grid", gap: 12 }}>
              {templates.filter((t) => t.type === "list").length > 0 && (
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>Velg fra listemal (valgfritt)</span>
                  <select
                    style={inputStyle}
                    defaultValue=""
                    onChange={(e) => {
                      const tpl = templates.find((t) => t.id === e.target.value);
                      if (tpl) {
                        setListTitle(tpl.title);
                        setListValue(String(tpl.default_value));
                        setListItems(tpl.items.length > 0 ? tpl.items.map((i) => ({ title: i.title, required_completions: String(i.required_completions) })) : [{ title: "", required_completions: "1" }]);
                      }
                    }}
                  >
                    <option value="">— Velg mal —</option>
                    {templates.filter((t) => t.type === "list").map((t) => (
                      <option key={t.id} value={t.id}>{t.title} ({t.default_value.toFixed(0)} kr)</option>
                    ))}
                  </select>
                </label>
              )}
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Navn på listen (valgfritt)</span>
                <input value={listTitle} onChange={(e) => setListTitle(e.target.value)} placeholder="f.eks. Ukentlige plikter" style={inputStyle} autoFocus />
              </label>

              <div style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Oppgaver</span>
                {listItems.map((item, idx) => (
                  <div key={idx} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input
                      value={item.title}
                      onChange={(e) => setListItems((prev) => prev.map((it, i) => i === idx ? { ...it, title: e.target.value } : it))}
                      placeholder={`Oppgave ${idx + 1}`}
                      style={{ ...inputStyle, flex: 1 }}
                      required={idx === 0}
                    />
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={item.required_completions}
                      onChange={(e) => setListItems((prev) => prev.map((it, i) => i === idx ? { ...it, required_completions: e.target.value } : it))}
                      title="Antall ganger"
                      style={{ ...inputStyle, width: 60, textAlign: "center" }}
                    />
                    {listItems.length > 1 && (
                      <button type="button" onClick={() => setListItems((prev) => prev.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 18, padding: "0 4px", flexShrink: 0 }}>×</button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setListItems((prev) => [...prev, { title: "", required_completions: "1" }])}
                  style={{ ...btn, fontSize: 13, padding: "5px 10px", justifySelf: "start" }}
                >
                  + Legg til oppgave
                </button>
                <div style={{ fontSize: 11, opacity: 0.5 }}>Tallet til høyre er antall ganger oppgaven må utføres</div>
              </div>

              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Belønning for hele listen (kr)</span>
                <input type="number" min="0" step="1" value={listValue} onChange={(e) => setListValue(e.target.value)} placeholder="0" style={{ ...inputStyle }} required />
              </label>

              {children.length > 0 && (
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>Tildel til</span>
                  <select value={listTo} onChange={(e) => setListTo(e.target.value)} style={inputStyle} required>
                    {children.map((c) => <option key={c.user_id} value={c.user_id}>{c.display_name}</option>)}
                  </select>
                </label>
              )}

              <div style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Uke</span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => setListWeekStart((d) => addDays(d, -7))} style={{ ...btn, padding: "4px 10px" }}>←</button>
                  <span style={{ fontWeight: 600, minWidth: 72, textAlign: "center" }}>Uke {getWeekNumber(listWeekStart)}</span>
                  <button type="button" onClick={() => setListWeekStart((d) => addDays(d, 7))} style={{ ...btn, padding: "4px 10px" }}>→</button>
                  {toDateStr(listWeekStart) !== weekStartStr && (
                    <button type="button" onClick={() => setListWeekStart(weekStart)} style={{ ...btn, fontSize: 12, padding: "4px 8px" }}>Nå</button>
                  )}
                </div>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 14 }}>
                <input type="checkbox" checked={listRepeat} onChange={(e) => setListRepeat(e.target.checked)} style={{ width: 16, height: 16, accentColor: ACCENT }} />
                🔁 Gjenta ukentlig
              </label>

              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button type="submit" disabled={listBusy} style={btnAccent}>{listBusy ? "Oppretter…" : "Opprett liste"}</button>
                <button type="button" onClick={() => setShowListModal(false)} style={btn}>Avbryt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======== MODAL: Delvis godkjenning ======== */}
      {partialVerify && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) { setPartialVerify(null); } }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24, maxWidth: 380, width: "90%" }}>
            <div style={{ fontSize: 28, textAlign: "center", marginBottom: 8 }}>⚠️</div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8, textAlign: "center" }}>Ikke fullstendig utført</div>
            <div style={{ fontSize: 14, marginBottom: 6, textAlign: "center", opacity: 0.8 }}>
              «{partialVerify.title}»
            </div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 20, textAlign: "center" }}>
              {partialVerify.type === "list"
                ? `${partialVerify.completion_count} av ${partialVerify.required_completions} oppgaver er fullført`
                : `Utført ${partialVerify.completion_count} av ${partialVerify.required_completions} ganger`}
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Godkjenn med redusert verdi (kr)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={partialVerifyValue}
                  onChange={(e) => setPartialVerifyValue(e.target.value)}
                  style={inputStyle}
                />
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                <button
                  onClick={() => submitPartialVerify(false)}
                  disabled={partialVerifyBusy}
                  style={{ ...btnAccent, justifyContent: "center", textAlign: "center" }}
                >
                  {partialVerifyBusy ? "Godkjenner…" : `✓ Godkjenn (${partialVerifyValue || 0} kr)`}
                </button>
                <button
                  onClick={() => submitPartialVerify(true)}
                  disabled={partialVerifyBusy}
                  style={{ ...btn, justifyContent: "center", textAlign: "center" }}
                >
                  Godkjenn med full verdi ({partialVerify.value.toFixed(0)} kr)
                </button>
                <button onClick={() => setPartialVerify(null)} style={{ ...btn, justifyContent: "center", textAlign: "center", opacity: 0.7 }}>Avbryt</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
