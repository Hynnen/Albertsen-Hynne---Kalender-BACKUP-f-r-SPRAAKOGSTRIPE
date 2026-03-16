"use client";
// app/shopping/ShoppingClient.tsx

import React, { CSSProperties, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { checkFreemium } from "@/lib/freemiumEvent";

// -------- TYPER --------
type Category = { id: string; name: string; sort_order: number };
type ShoppingItem = { id: string; name: string; quantity: string | null; done: boolean; category_id: string | null; created_at: string };
type DinnerPlan = { id: string; date: string; title: string; notes: string | null; recipe_id: string | null; added_to_calendar: boolean; calendar_event_id: string | null };
type Ingredient = { name: string; quantity: string; category_id?: string | null };
type Recipe = { id: string; title: string; notes: string | null; ingredients: Ingredient[]; created_at: string };
type Tab = "shopping" | "dinner" | "recipes";
type SingleConflict = { existingItem: ShoppingItem; newName: string; newQty: string | null; newCatId: string | null };
type BatchConflict = { duplicates: { existing: ShoppingItem; newQty: string | null }[]; nonDuplicates: { name: string; quantity: string | null; category_id: string | null }[] };

// Slår sammen mengder; prøver numerisk addisjon om enhetene er like
function mergeQuantity(existing: string | null, addition: string | null): string | null {
  if (!addition) return existing;
  if (!existing) return addition;
  const numA = parseFloat(existing);
  const numB = parseFloat(addition);
  const unitA = existing.replace(/^[\d.,]+/, "").trim();
  const unitB = addition.replace(/^[\d.,]+/, "").trim();
  if (!isNaN(numA) && !isNaN(numB) && unitA.toLowerCase() === unitB.toLowerCase()) {
    return `${numA + numB}${unitA ? " " + unitA : ""}`.trim();
  }
  return `${existing} + ${addition}`;
}

// -------- UKEBEREGNING --------
function startOfWeek(d: Date) {
  const n = new Date(d);
  const dow = (n.getDay() + 6) % 7;
  n.setHours(0, 0, 0, 0);
  n.setDate(n.getDate() - dow);
  return n;
}

function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

function toDateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getWeekNumber(date: Date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d as any) - (yearStart as any)) / 86400000 + 1) / 7);
}

const WEEKDAYS_NO = ["Man", "Tir", "Ons", "Tor", "Fre", "Lør", "Søn"];
const WEEKDAYS_LONG_NO = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag", "Søndag"];

// -------- STYLING --------
const BG = "#010409";
const BG2 = "#0d1117";
const BG3 = "#161b22";
const BORDER = "#30363d";
const TEXT = "#e6edf3";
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

const btnAccent: CSSProperties = {
  ...btn,
  background: ACCENT,
  border: `1px solid ${ACCENT}`,
  color: "#fff",
  fontWeight: 600,
};

const btnDanger: CSSProperties = {
  ...btn,
  border: "1px solid #b91c1c",
  color: "#fee2e2",
};

const btnIcon: CSSProperties = {
  width: 34,
  height: 34,
  borderRadius: 8,
  border: `1px solid #4b5563`,
  background: "#1a1f2b",
  color: TEXT,
  cursor: "pointer",
  fontSize: 16,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
  flexShrink: 0,
};

const input: CSSProperties = {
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
export default function ShoppingClient() {
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "dinner" || t === "shopping" || t === "recipes") return t as Tab;
    }
    return "shopping";
  });
  const [authed, setAuthed] = useState<boolean | null>(null);

  // --- Shopping state ---
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [shoppingLoading, setShoppingLoading] = useState(false);
  const [newItemName, setNewItemName] = useState("");
  const [newItemQty, setNewItemQty] = useState("");
  const [newItemCatId, setNewItemCatId] = useState<string>("");
  const [newCatName, setNewCatName] = useState("");
  const [showCatForm, setShowCatForm] = useState(false);
  const itemInputRef = useRef<HTMLInputElement>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemName, setEditItemName] = useState("");
  const [editItemQty, setEditItemQty] = useState("");
  const [editItemCatId, setEditItemCatId] = useState<string>("");
  const [sortDoneToBottom, setSortDoneToBottom] = useState(true);
  const [showDefaultCatModal, setShowDefaultCatModal] = useState(false);

  // --- Dinner state ---
  const [weekNow, setWeekNow] = useState(new Date());
  const [dinnerPlans, setDinnerPlans] = useState<DinnerPlan[]>([]);
  const [dinnerLoading, setDinnerLoading] = useState(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [calBusy, setCalBusy] = useState<string | null>(null); // planId som lastes
  const [editDinnerRecipeId, setEditDinnerRecipeId] = useState<string | null>(null);

  // --- Recipe state ---
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [newRecipeTitle, setNewRecipeTitle] = useState("");
  const [newRecipeNotes, setNewRecipeNotes] = useState("");
  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [editRecipeTitle, setEditRecipeTitle] = useState("");
  const [editRecipeNotes, setEditRecipeNotes] = useState("");
  const [pendingRecipe, setPendingRecipe] = useState<Recipe | null>(null);
  const [pickWeek, setPickWeek] = useState(new Date());

  // --- Ingrediens-state (oppretting) ---
  const [newRecipeIngredients, setNewRecipeIngredients] = useState<Ingredient[]>([]);
  const [newIngName, setNewIngName] = useState("");
  const [newIngQty, setNewIngQty] = useState("");

  // --- Ingrediens-state (redigering) ---
  const [editRecipeIngredients, setEditRecipeIngredients] = useState<Ingredient[]>([]);
  const [editIngName, setEditIngName] = useState("");
  const [editIngQty, setEditIngQty] = useState("");

  // --- Ingrediens-kategori ---
  const [newIngCatId, setNewIngCatId] = useState<string>("");
  const [editIngCatId, setEditIngCatId] = useState<string>("");

  // --- Inline-redigering av eksisterende ingrediens ---
  const [editingIngIdx, setEditingIngIdx] = useState<number | null>(null);
  const [editingIngName, setEditingIngName] = useState("");
  const [editingIngQty, setEditingIngQty] = useState("");
  const [editingIngCatId, setEditingIngCatId] = useState<string>("");

  // --- "Legg til i handleliste fra oppskrift"-modal ---
  const [ingredientPickRecipe, setIngredientPickRecipe] = useState<Recipe | null>(null);
  const [ingredientChecked, setIngredientChecked] = useState<boolean[]>([]);
  const [addIngBusy, setAddIngBusy] = useState(false);
  const [pantryLookup, setPantryLookup] = useState<Map<string, string>>(new Map());
  const [checkPantry, setCheckPantry] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("shoppingCheckPantry") !== "0" : true
  );
  const [pantryConflict, setPantryConflict] = useState<{ name: string; qty: string | null; catId: string | null; locationName: string } | null>(null);

  const [autoAddCal, setAutoAddCal] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("dinnerAutoAddCal") === "1";
  });

  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [silentRefreshing, setSilentRefreshing] = useState(false);
  const [editItemBusy, setEditItemBusy] = useState(false);
  const [dinnerBusy, setDinnerBusy] = useState(false);
  const [addRecipeBusy, setAddRecipeBusy] = useState(false);
  const [updateRecipeBusy, setUpdateRecipeBusy] = useState(false);

  // --- Duplikat-konflikt state ---
  const [singleConflict, setSingleConflict] = useState<SingleConflict | null>(null);
  const [batchConflict, setBatchConflict] = useState<BatchConflict | null>(null);
  const [conflictQtyInput, setConflictQtyInput] = useState("");

  // --- Toggle-debounce refs ---
  const pendingTogglesRef = useRef<Map<string, boolean>>(new Map());
  const toggleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Auth-sjekk ---
  useEffect(() => {
    fetch("/api/family")
      .then((r) => setAuthed(r.ok))
      .catch(() => setAuthed(false));
  }, []);

  // --- Stille oppdatering av handleliste (brukes av realtime og visibilitychange) ---
  async function silentRefreshShopping() {
    setSilentRefreshing(true);
    const [catRes, itemRes] = await Promise.all([
      fetch("/api/shopping/categories"),
      fetch("/api/shopping/items"),
    ]);
    if (catRes.ok) setCategories(await catRes.json());
    if (itemRes.ok) setItems(await itemRes.json());
    setSilentRefreshing(false);
  }

  // --- Supabase Realtime: lytter på endringer i handlelisten ---
  useEffect(() => {
    if (!authed) return;

    const channel = supabaseBrowser
      .channel("shopping-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "shopping_items" }, silentRefreshShopping)
      .on("postgres_changes", { event: "*", schema: "public", table: "shopping_categories" }, silentRefreshShopping)
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabaseBrowser.removeChannel(channel);
      setRealtimeConnected(false);
    };
  }, [authed]);

  // --- Oppdater handleliste når appen kommer tilbake i fokus (låseskjerm, bytte app) ---
  useEffect(() => {
    if (!authed) return;
    function handleVisibility() {
      if (document.visibilityState === "visible") silentRefreshShopping();
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [authed]);

  // --- Last sortDoneToBottom-preferanse fra localStorage ---
  useEffect(() => {
    const stored = localStorage.getItem("sortDoneToBottom");
    if (stored !== null) setSortDoneToBottom(stored === "true");
  }, []);

  // --- Last pantry-lookup (respekterer check_on_shopping per lager og global innstilling) ---
  async function loadPantryLookup() {
    if (!checkPantry) { setPantryLookup(new Map()); return; }
    const [itemsRes, locRes] = await Promise.all([
      fetch("/api/pantry/items"),
      fetch("/api/pantry/locations"),
    ]);
    if (!itemsRes.ok || !locRes.ok) return;
    const pantryItems: { name: string; location_id: string }[] = await itemsRes.json();
    const locations: { id: string; name: string; check_on_shopping: boolean }[] = await locRes.json();
    const locMap = new Map(locations.map((l) => [l.id, { name: l.name, check: l.check_on_shopping }]));
    const lookup = new Map<string, string>();
    for (const item of pantryItems) {
      const loc = locMap.get(item.location_id);
      if (loc?.check) lookup.set(item.name.toLowerCase(), loc.name);
    }
    setPantryLookup(lookup);
  }

  useEffect(() => {
    if (authed) loadPantryLookup();
  }, [authed, checkPantry]);

  // --- Last shopping-data ---
  async function loadShopping() {
    setShoppingLoading(true);
    const [catRes, itemRes] = await Promise.all([
      fetch("/api/shopping/categories"),
      fetch("/api/shopping/items"),
    ]);
    if (catRes.ok) {
      const cats = await catRes.json();
      setCategories(cats);
      if (cats.length === 0 && !localStorage.getItem("defaultCatsAsked")) {
        setShowDefaultCatModal(true);
      }
    }
    if (itemRes.ok) setItems(await itemRes.json());
    setShoppingLoading(false);
  }

  // --- Last middagsplan ---
  async function loadDinner(baseDate: Date) {
    setDinnerLoading(true);
    const s = startOfWeek(baseDate);
    const e = addDays(s, 6);
    const res = await fetch(`/api/dinner/plans?from=${toDateStr(s)}&to=${toDateStr(e)}`);
    if (res.ok) setDinnerPlans(await res.json());
    setDinnerLoading(false);
  }

  // --- Last oppskrifter ---
  async function loadRecipes() {
    setRecipesLoading(true);
    const res = await fetch("/api/dinner/recipes");
    if (res.ok) setRecipes(await res.json());
    setRecipesLoading(false);
  }

  useEffect(() => {
    if (authed) {
      loadShopping();
      loadDinner(weekNow);
      loadRecipes();
    }
  }, [authed]);

  useEffect(() => {
    if (authed) loadDinner(weekNow);
  }, [weekNow]);

  // ======== SHOPPING ACTIONS ========
  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name) return;
    const qty = newItemQty.trim() || null;
    const catId = newItemCatId || null;
    const existing = items.find((i) => !i.done && i.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      setConflictQtyInput("");
      setSingleConflict({ existingItem: existing, newName: name, newQty: qty, newCatId: catId });
      return;
    }
    const pantryLocation = checkPantry ? pantryLookup.get(name.toLowerCase()) : undefined;
    if (pantryLocation) {
      setPantryConflict({ name, qty, catId, locationName: pantryLocation });
      return;
    }
    await doAddItem(name, qty, catId);
  }

  async function doAddItem(name: string, qty: string | null, catId: string | null) {
    const res = await fetch("/api/shopping/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, quantity: qty, category_id: catId }),
    });
    if (res.ok) {
      const j = await res.json();
      setItems((prev) => [...prev, j.item]);
      setNewItemName("");
      setNewItemQty("");
      itemInputRef.current?.focus();
    }
  }

  async function resolveIncreaseQty(conflict: SingleConflict, overrideQty?: string) {
    const qtyToAdd = overrideQty ?? conflict.newQty;
    const merged = mergeQuantity(conflict.existingItem.quantity, qtyToAdd);
    await fetch("/api/shopping/items/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: conflict.existingItem.id, name: conflict.existingItem.name, quantity: merged, category_id: conflict.existingItem.category_id }),
    });
    setItems((prev) => prev.map((i) => i.id === conflict.existingItem.id ? { ...i, quantity: merged } : i));
    setNewItemName("");
    setNewItemQty("");
    setConflictQtyInput("");
    setSingleConflict(null);
    itemInputRef.current?.focus();
  }

  function toggleItem(id: string, done: boolean) {
    // Optimistisk UI-oppdatering
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, done } : i)));

    // Legg til i ventende-map og reset timer (debounce 1.5 sek)
    pendingTogglesRef.current.set(id, done);
    if (toggleTimerRef.current) clearTimeout(toggleTimerRef.current);
    toggleTimerRef.current = setTimeout(async () => {
      const toSave = new Map(pendingTogglesRef.current);
      pendingTogglesRef.current.clear();
      await Promise.all(
        Array.from(toSave.entries()).map(([itemId, isDone]) =>
          fetch("/api/shopping/items/toggle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: itemId, done: isDone }),
          })
        )
      );
    }, 1500);
  }

  async function deleteItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    await fetch("/api/shopping/items/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  async function clearDone() {
    if (!window.confirm("Fjerne alle ferdig-kryssede varer?")) return;
    setItems((prev) => prev.filter((i) => !i.done));
    await fetch("/api/shopping/clear-done", { method: "POST" });
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    const name = newCatName.trim();
    if (!name) return;
    const res = await fetch("/api/shopping/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { checkFreemium(res, j); return; }
    setCategories((prev) => [...prev, j.category]);
    setNewCatName("");
  }

  const DEFAULT_CATEGORIES = [
    "Brød & bakevarer",
    "Drikke",
    "Frysevarer",
    "Frukt & grønt",
    "Husholdning",
    "Kjøtt / kylling / fisk",
    "Meieri",
    "Tørrvarer / kolonial",
  ];

  async function addDefaultCategories() {
    localStorage.setItem("defaultCatsAsked", "1");
    setShowDefaultCatModal(false);
    // Test one request first to check freemium status
    const testRes = await fetch("/api/shopping/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: DEFAULT_CATEGORIES[0], sort_order: 0 }),
    });
    const testJ = await testRes.json().catch(() => ({}));
    if (!testRes.ok) { checkFreemium(testRes, testJ); return; }
    const remaining = await Promise.all(
      DEFAULT_CATEGORIES.slice(1).map((name, i) =>
        fetch("/api/shopping/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, sort_order: i + 1 }),
        }).then((r) => (r.ok ? r.json() : null))
      )
    );
    const newCats = [testJ, ...remaining.filter(Boolean)].map((r: any) => r.category);
    setCategories(newCats);
  }

  function dismissDefaultCatModal() {
    localStorage.setItem("defaultCatsAsked", "1");
    setShowDefaultCatModal(false);
  }

  async function deleteCategory(id: string) {
    if (!window.confirm("Slette kategorien? Varer uten kategori beholdes.")) return;
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setItems((prev) => prev.map((i) => (i.category_id === id ? { ...i, category_id: null } : i)));
    await fetch("/api/shopping/categories/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  async function saveEditItem(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItemId || !editItemName.trim()) return;
    const catId = editItemCatId || null;
    setEditItemBusy(true);
    const res = await fetch("/api/shopping/items/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editingItemId, name: editItemName.trim(), quantity: editItemQty.trim() || null, category_id: catId }),
    });
    if (res.ok) {
      setItems((prev) =>
        prev.map((i) =>
          i.id === editingItemId ? { ...i, name: editItemName.trim(), quantity: editItemQty.trim() || null, category_id: catId } : i
        )
      );
      setEditingItemId(null);
    }
    setEditItemBusy(false);
  }

  function toggleSortDoneToBottom() {
    setSortDoneToBottom((prev) => {
      const next = !prev;
      localStorage.setItem("sortDoneToBottom", String(next));
      return next;
    });
  }

  // ======== DINNER ACTIONS ========
  function openDinnerEdit(date: string, existing?: DinnerPlan) {
    setEditingDate(date);
    setEditTitle(existing?.title ?? "");
    setEditNotes(existing?.notes ?? "");
    setEditDinnerRecipeId(existing?.recipe_id ?? null);
  }

  async function saveDinner(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDate || !editTitle.trim()) return;
    setDinnerBusy(true);
    const res = await fetch("/api/dinner/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: editingDate, title: editTitle.trim(), notes: editNotes.trim() || null, recipe_id: editDinnerRecipeId }),
    });
    const j = await res.json().catch(() => ({}));
    if (checkFreemium(res, j)) { setDinnerBusy(false); return; }
    if (res.ok) {
      setDinnerPlans((prev) => {
        const filtered = prev.filter((p) => p.date !== editingDate);
        return [...filtered, j.plan].sort((a, b) => a.date.localeCompare(b.date));
      });
      setEditingDate(null);
      if (autoAddCal && !j.plan.added_to_calendar) {
        addToCalendar(j.plan);
      }
    }
    setDinnerBusy(false);
  }

  async function deleteDinner(id: string, date: string) {
    if (!window.confirm("Slette middagsplan for denne dagen?")) return;
    setDinnerPlans((prev) => prev.filter((p) => p.id !== id));
    if (editingDate === date) setEditingDate(null);
    await fetch("/api/dinner/plans/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  async function addToCalendar(plan: DinnerPlan) {
    setCalBusy(plan.id);
    const res = await fetch("/api/dinner/to-calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId: plan.id }),
    });
    if (res.ok) {
      setDinnerPlans((prev) =>
        prev.map((p) => (p.id === plan.id ? { ...p, added_to_calendar: true } : p))
      );
    } else {
      const j = await res.json().catch(() => ({}));
      alert("Kunne ikke legge til i kalender: " + (j?.error ?? "ukjent feil"));
    }
    setCalBusy(null);
  }

  // ======== RECIPE ACTIONS ========
  async function addRecipe(e: React.FormEvent) {
    e.preventDefault();
    const title = newRecipeTitle.trim();
    if (!title) return;
    setAddRecipeBusy(true);
    const res = await fetch("/api/dinner/recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, notes: newRecipeNotes.trim() || null, ingredients: newRecipeIngredients }),
    });
    const j = await res.json().catch(() => ({}));
    if (checkFreemium(res, j)) { setAddRecipeBusy(false); return; }
    if (res.ok) {
      setRecipes((prev) => [...prev, j.recipe].sort((a, b) => a.title.localeCompare(b.title, "nb")));
      setNewRecipeTitle("");
      setNewRecipeNotes("");
      setNewRecipeIngredients([]);
      setNewIngName("");
      setNewIngQty("");
      setNewIngCatId("");
      setShowRecipeForm(false);
    }
    setAddRecipeBusy(false);
  }

  async function deleteRecipe(id: string) {
    if (!window.confirm("Slette dette middagstipset?")) return;
    setRecipes((prev) => prev.filter((r) => r.id !== id));
    if (editingRecipeId === id) setEditingRecipeId(null);
    await fetch("/api/dinner/recipes/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  async function updateRecipe(e: React.FormEvent) {
    e.preventDefault();
    const title = editRecipeTitle.trim();
    if (!title || !editingRecipeId) return;
    setUpdateRecipeBusy(true);
    const res = await fetch("/api/dinner/recipes/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editingRecipeId, title, notes: editRecipeNotes.trim() || null, ingredients: editRecipeIngredients }),
    });
    if (res.ok) {
      const j = await res.json();
      setRecipes((prev) =>
        prev
          .map((r) => (r.id === editingRecipeId ? j.recipe : r))
          .sort((a, b) => a.title.localeCompare(b.title, "nb"))
      );
      setEditingRecipeId(null);
      setEditingIngIdx(null);
    }
    setUpdateRecipeBusy(false);
  }

  function openIngredientPick(recipe: Recipe) {
    setIngredientPickRecipe(recipe);
    // Pre-uncheck ingredienser som finnes i aktiverte matlager
    setIngredientChecked(recipe.ingredients.map((ing) => !pantryLookup.has(ing.name.toLowerCase())));
  }

  async function addIngredientsToShoppingList() {
    if (!ingredientPickRecipe) return;
    const toAdd = ingredientPickRecipe.ingredients.filter((_, i) => ingredientChecked[i]);
    if (toAdd.length === 0) return;

    const mapped = toAdd.map((ing) => ({ name: ing.name, quantity: ing.quantity || null, category_id: ing.category_id ?? null }));
    const duplicates: BatchConflict["duplicates"] = [];
    const nonDuplicates: BatchConflict["nonDuplicates"] = [];
    for (const item of mapped) {
      const existing = items.find((i) => !i.done && i.name.toLowerCase() === item.name.toLowerCase());
      if (existing) duplicates.push({ existing, newQty: item.quantity });
      else nonDuplicates.push(item);
    }

    if (duplicates.length > 0) {
      setBatchConflict({ duplicates, nonDuplicates });
      return;
    }
    await doBatchAdd(mapped);
  }

  async function doBatchAdd(itemsToAdd: { name: string; quantity: string | null; category_id: string | null }[]) {
    if (itemsToAdd.length === 0) {
      setIngredientPickRecipe(null);
      setBatchConflict(null);
      setTab("shopping");
      return;
    }
    setAddIngBusy(true);
    const res = await fetch("/api/shopping/items/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: itemsToAdd }),
    });
    setAddIngBusy(false);
    if (res.ok) {
      const j = await res.json();
      setItems((prev) => [...prev, ...j.items]);
      setIngredientPickRecipe(null);
      setBatchConflict(null);
      setTab("shopping");
    }
  }

  async function resolveBatchIncreaseQty(conflict: BatchConflict) {
    await Promise.all(
      conflict.duplicates.map(({ existing, newQty }) => {
        const merged = mergeQuantity(existing.quantity, newQty);
        setItems((prev) => prev.map((i) => i.id === existing.id ? { ...i, quantity: merged } : i));
        return fetch("/api/shopping/items/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: existing.id, name: existing.name, quantity: merged, category_id: existing.category_id }),
        });
      })
    );
    await doBatchAdd(conflict.nonDuplicates);
  }

  function useRecipe(recipe: Recipe) {
    setPickWeek(weekNow);
    setPendingRecipe(recipe);
  }

  function applyRecipeToDate(dateStr: string) {
    const [y, m, d] = dateStr.split("-").map(Number);
    setWeekNow(new Date(y, m - 1, d, 12, 0, 0));
    setTab("dinner");
    setEditingDate(dateStr);
    setEditTitle(pendingRecipe!.title);
    setEditNotes(pendingRecipe?.notes ?? "");
    setEditDinnerRecipeId(pendingRecipe!.id);
    setPendingRecipe(null);
  }

  function getPickWeekDays() {
    const s = startOfWeek(pickWeek);
    return Array.from({ length: 7 }, (_, i) => toDateStr(addDays(s, i)));
  }

  function getWeekDays() {
    const s = startOfWeek(weekNow);
    return Array.from({ length: 7 }, (_, i) => toDateStr(addDays(s, i)));
  }

  // ======== RENDER ========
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

  const weekDays = getWeekDays();
  const hasDone = items.some((i) => i.done);
  const weekNum = getWeekNumber(startOfWeek(weekNow));

  // Grupper varer etter kategori
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const grouped: { cat: Category | null; items: ShoppingItem[] }[] = [];
  const catIds = new Set<string | null>();

  for (const item of items) {
    const cid = item.category_id ?? null;
    if (!catIds.has(cid)) {
      catIds.add(cid);
      grouped.push({ cat: cid ? (catMap.get(cid) ?? null) : null, items: [] });
    }
    grouped.find((g) => g.cat?.id === cid || (g.cat === null && cid === null))!.items.push(item);
  }
  // Sorter: kategorier i sort_order, "Uten kategori" sist; alle-ferdig-kategorier til bunn når sortDoneToBottom er på
  grouped.sort((a, b) => {
    if (sortDoneToBottom) {
      const aDone = a.items.length > 0 && a.items.every((i) => i.done);
      const bDone = b.items.length > 0 && b.items.every((i) => i.done);
      if (aDone && !bDone) return 1;
      if (!aDone && bDone) return -1;
    }
    if (!a.cat && !b.cat) return 0;
    if (!a.cat) return 1;
    if (!b.cat) return -1;
    return (a.cat.sort_order ?? 0) - (b.cat.sort_order ?? 0);
  });

  return (
    <div style={{ fontFamily: "system-ui", background: BG, color: TEXT, minHeight: "100vh", padding: 12, maxWidth: 700, margin: "0 auto", boxSizing: "border-box" }}>

      {/* ======== MODAL: enkelt duplikat ======== */}
      {singleConflict && (() => {
        const effectiveQty = singleConflict.newQty ?? (conflictQtyInput.trim() || null);
        const merged = mergeQuantity(singleConflict.existingItem.quantity, effectiveQty);
        const hasQtyToAdd = !!singleConflict.newQty || !!conflictQtyInput.trim();
        return (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
            <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 380, width: "100%" }}>
              <p style={{ margin: "0 0 6px", fontWeight: 600, fontSize: 15 }}>Varen finnes allerede</p>
              <p style={{ margin: "0 0 12px", fontSize: 14, color: "#8b949e" }}>
                <strong style={{ color: TEXT }}>{singleConflict.existingItem.name}</strong> er allerede i listen
                {singleConflict.existingItem.quantity ? ` med mengde ${singleConflict.existingItem.quantity}` : " uten mengde"}.
                {hasQtyToAdd && merged !== singleConflict.existingItem.quantity
                  ? <> Ny mengde blir <strong style={{ color: TEXT }}>{merged}</strong>.</>
                  : null}
              </p>
              {/* Mengde-input: vis alltid når newQty ikke er satt fra skjema */}
              {!singleConflict.newQty && (
                <input
                  autoFocus
                  value={conflictQtyInput}
                  onChange={(e) => setConflictQtyInput(e.target.value)}
                  placeholder="Legg til mengde (valgfritt)…"
                  style={{ ...input, marginBottom: 10 }}
                />
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button
                  style={btnAccent}
                  disabled={!hasQtyToAdd}
                  onClick={() => resolveIncreaseQty(singleConflict, conflictQtyInput.trim() || undefined)}
                >
                  {merged ? `Oppdater mengde til ${merged}` : "Oppdater mengde"}
                </button>
                <button
                  style={btn}
                  onClick={async () => { setConflictQtyInput(""); setSingleConflict(null); await doAddItem(singleConflict.newName, singleConflict.newQty, singleConflict.newCatId); }}
                >
                  Legg til som separat vare
                </button>
                <button style={{ ...btn, color: "#8b949e" }} onClick={() => { setConflictQtyInput(""); setSingleConflict(null); }}>
                  Avbryt
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======== MODAL: finnes i matlager ======== */}
      {pantryConflict && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 380, width: "100%" }}>
            <p style={{ margin: "0 0 6px", fontWeight: 600, fontSize: 15 }}>Finnes i matlager</p>
            <p style={{ margin: "0 0 16px", fontSize: 14, color: "#8b949e" }}>
              <strong style={{ color: TEXT }}>{pantryConflict.name}</strong> finnes allerede i <strong style={{ color: TEXT }}>{pantryConflict.locationName}</strong>.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button style={btnAccent} onClick={async () => { const c = pantryConflict; setPantryConflict(null); await doAddItem(c.name, c.qty, c.catId); }}>
                Legg til likevel
              </button>
              <button style={{ ...btn, color: "#8b949e" }} onClick={() => setPantryConflict(null)}>
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======== MODAL: batch-duplikater ======== */}
      {batchConflict && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 400, width: "100%" }}>
            <p style={{ margin: "0 0 6px", fontWeight: 600, fontSize: 15 }}>Noen varer finnes allerede</p>
            <p style={{ margin: "0 0 10px", fontSize: 13, color: "#8b949e" }}>
              {batchConflict.duplicates.length === 1 ? "Denne varen" : `Disse ${batchConflict.duplicates.length} varene`} er allerede i listen:
            </p>
            <ul style={{ margin: "0 0 16px", paddingLeft: 18, fontSize: 13 }}>
              {batchConflict.duplicates.map(({ existing, newQty }) => (
                <li key={existing.id} style={{ marginBottom: 4 }}>
                  <strong>{existing.name}</strong>
                  {existing.quantity && <span style={{ color: "#8b949e" }}> (har: {existing.quantity})</span>}
                  {newQty && <span style={{ color: ACCENT }}> + {newQty}</span>}
                </li>
              ))}
            </ul>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button style={btnAccent} disabled={addIngBusy} onClick={() => resolveBatchIncreaseQty(batchConflict)}>
                {addIngBusy ? "Lagrer…" : "Øk mengder og legg til resten"}
              </button>
              <button style={btn} disabled={addIngBusy} onClick={() => doBatchAdd(batchConflict.nonDuplicates)}>
                Hopp over duplikater
              </button>
              <button style={{ ...btn, color: "#8b949e" }} disabled={addIngBusy} onClick={() => setBatchConflict(null)}>
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOPP */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16, borderBottom: `1px solid ${BORDER}`, paddingBottom: 12, flexWrap: "wrap" }}>
        <Link href="/" style={{ color: TEXT, textDecoration: "none", fontSize: 20, fontWeight: 700 }}>←</Link>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, flexGrow: 1 }}>Handleliste & Middag</h1>
        <span
          title={realtimeConnected ? "Live-oppdatering aktiv" : "Kobler til…"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            fontSize: 12,
            opacity: realtimeConnected ? 1 : 0.45,
            color: realtimeConnected ? "#4ade80" : TEXT,
            userSelect: "none",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: realtimeConnected ? "#4ade80" : "#6b7280",
              display: "inline-block",
              ...(realtimeConnected ? { boxShadow: "0 0 6px #4ade80" } : {}),
            }}
          />
          Live
        </span>
        <Link href="/matlager" style={{ color: TEXT, textDecoration: "none", fontSize: 13, padding: "4px 10px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", whiteSpace: "nowrap" }}>
          🥫 Matlager
        </Link>
      </div>

      {/* FANER */}
      <div style={{ display: "flex", borderBottom: `1px solid ${BORDER}`, marginBottom: 20, overflowX: "auto", scrollbarWidth: "none" }}>
        {(["shopping", "dinner", "recipes"] as Tab[]).map((t) => (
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
            {t === "shopping" ? "🛒 Handleliste" : t === "dinner" ? "🍽️ Middagsplan" : "💡 Middagstips"}
          </button>
        ))}
      </div>

      {/* ======== HANDLELISTE ======== */}
      {tab === "shopping" && (
        <div>
          {/* Legg til vare */}
          <form onSubmit={addItem} style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            <input
              ref={itemInputRef}
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              placeholder="Legg til vare…"
              style={{ ...input, flex: "1 1 160px" }}
              required
            />
            <input
              value={newItemQty}
              onChange={(e) => setNewItemQty(e.target.value)}
              placeholder="Mengde"
              style={{ ...input, width: 90, flex: "0 0 90px" }}
            />
            <select
              value={newItemCatId}
              onChange={(e) => setNewItemCatId(e.target.value)}
              style={{ ...input, flex: "1 1 120px" }}
            >
              <option value="">Ingen kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button type="submit" style={btnAccent}>Legg til</button>
          </form>

          {/* Sjekk matlager-toggle */}
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, cursor: "pointer", fontSize: 13, color: checkPantry ? TEXT : "#6b7280", userSelect: "none" }}>
            <input
              type="checkbox"
              checked={checkPantry}
              onChange={(e) => {
                const v = e.target.checked;
                setCheckPantry(v);
                localStorage.setItem("shoppingCheckPantry", v ? "1" : "0");
              }}
              style={{ accentColor: ACCENT, width: 15, height: 15 }}
            />
            Sjekk matlager ved utfylling
          </label>

          {/* Sorteringsvalg */}
          <div style={{ marginBottom: 12 }}>
            <button
              onClick={toggleSortDoneToBottom}
              title="Flytt ferdig-kryssede varer og kategorier til bunnen av listen"
              style={{
                ...btn,
                fontSize: 12,
                padding: "5px 12px",
                background: sortDoneToBottom ? ACCENT : "#1a1f2b",
                border: `1px solid ${sortDoneToBottom ? ACCENT : "#4b5563"}`,
                color: sortDoneToBottom ? "#fff" : TEXT,
              }}
            >
              ↓ Ferdig til bunn
            </button>
          </div>

          {/* Handleliste (gruppert) */}
          {shoppingLoading ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.7 }}><div style={spinner} /> Henter…</div>
          ) : items.length === 0 ? (
            <p style={{ opacity: 0.6 }}>Handlelisten er tom. Legg til det første!</p>
          ) : (
            <div style={{ display: "grid", gap: 16, pointerEvents: silentRefreshing ? "none" : "auto", animation: silentRefreshing ? "famPulse 1.2s ease-in-out infinite" : "none" }}>
              {grouped.map((group, gi) => (
                <div key={gi}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, color: ACCENT, marginBottom: 6 }}>
                    {group.cat?.name ?? "Uten kategori"}
                  </div>
                  <div style={{ ...card, padding: 0, overflow: "hidden" }}>
                    {(sortDoneToBottom
                      ? [...group.items].sort((a, b) => Number(a.done) - Number(b.done))
                      : group.items
                    ).map((item, idx, arr) => (
                      <div
                        key={item.id}
                        style={{ borderBottom: idx < arr.length - 1 ? `1px solid ${BORDER}` : "none" }}
                      >
                        {editingItemId === item.id ? (
                          <form
                            onSubmit={saveEditItem}
                            style={{ display: "flex", gap: 8, padding: "8px 14px", alignItems: "center", flexWrap: "wrap" }}
                          >
                            <input
                              value={editItemName}
                              onChange={(e) => setEditItemName(e.target.value)}
                              style={{ ...input, flex: "1 1 120px", padding: "5px 8px", fontSize: 14 }}
                              autoFocus
                              required
                            />
                            <input
                              value={editItemQty}
                              onChange={(e) => setEditItemQty(e.target.value)}
                              placeholder="Mengde"
                              style={{ ...input, width: 80, flex: "0 0 80px", padding: "5px 8px", fontSize: 14 }}
                            />
                            <select
                              value={editItemCatId}
                              onChange={(e) => setEditItemCatId(e.target.value)}
                              style={{ ...input, flex: "0 0 120px", padding: "5px 8px", fontSize: 13 }}
                            >
                              <option value="">Ingen kategori</option>
                              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <button type="submit" disabled={editItemBusy} style={{ ...btnAccent, fontSize: 13, padding: "5px 10px" }}>{editItemBusy ? "Lagrer…" : "Lagre"}</button>
                            <button type="button" onClick={() => setEditingItemId(null)} disabled={editItemBusy} style={{ ...btn, fontSize: 13, padding: "5px 10px" }}>Avbryt</button>
                          </form>
                        ) : (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              padding: "10px 14px",
                              opacity: item.done ? 0.5 : 1,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={(e) => toggleItem(item.id, e.target.checked)}
                              style={{ width: 18, height: 18, accentColor: ACCENT, flexShrink: 0, cursor: "pointer" }}
                            />
                            <span style={{ flex: 1, textDecoration: item.done ? "line-through" : "none", fontSize: 15 }}>
                              {item.name}
                              {item.quantity && <span style={{ opacity: 0.6, fontSize: 13, marginLeft: 6 }}>{item.quantity}</span>}
                            </span>
                            <button
                              onClick={() => { setEditingItemId(item.id); setEditItemName(item.name); setEditItemQty(item.quantity ?? ""); setEditItemCatId(item.category_id ?? ""); }}
                              style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 15, padding: "2px 4px", lineHeight: 1 }}
                              title="Rediger"
                            >
                              ✎
                            </button>
                            <button
                              onClick={() => deleteItem(item.id)}
                              style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }}
                              title="Slett"
                            >
                              ×
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Handlinger */}
          {hasDone && (
            <div style={{ marginTop: 16 }}>
              <button onClick={clearDone} style={btnDanger}>Fjern alle ferdig-kryssede</button>
            </div>
          )}

          {/* Kategorier */}
          <div style={{ marginTop: 28 }}>
            <button
              onClick={() => setShowCatForm((v) => !v)}
              style={{ ...btn, fontSize: 13, marginBottom: 10 }}
            >
              {showCatForm ? "▾" : "▸"} Administrer kategorier
            </button>

            {showCatForm && (
              <div style={{ ...card }}>
                <form onSubmit={addCategory} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                  <input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Ny kategori…"
                    style={{ ...input }}
                    required
                  />
                  <button type="submit" style={btnAccent}>Legg til</button>
                </form>

                {categories.length === 0 ? (
                  <p style={{ opacity: 0.6, fontSize: 13 }}>Ingen kategorier ennå.</p>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {categories.map((c) => (
                      <div
                        key={c.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "5px 10px",
                          borderRadius: 999,
                          border: `1px solid ${BORDER}`,
                          background: BG3,
                          fontSize: 13,
                        }}
                      >
                        {c.name}
                        <button
                          onClick={() => deleteCategory(c.id)}
                          style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 15, padding: 0, lineHeight: 1 }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======== MIDDAGSPLAN ======== */}
      {tab === "dinner" && (
        <div>
          {/* Uke-navigasjon */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <button onClick={() => setWeekNow((d) => addDays(d, -7))} style={btn}>←</button>
            <span style={{ fontWeight: 700 }}>Uke {weekNum}</span>
            <button onClick={() => setWeekNow((d) => addDays(d, 7))} style={btn}>→</button>
            <button onClick={() => setWeekNow(new Date())} style={{ ...btn, marginLeft: "auto" }}>I dag</button>
          </div>

          {/* Auto-legg-til-kalender toggle */}
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, cursor: "pointer", fontSize: 13, color: "#9ea89f", userSelect: "none" }}>
            <input
              type="checkbox"
              checked={autoAddCal}
              onChange={(e) => {
                setAutoAddCal(e.target.checked);
                localStorage.setItem("dinnerAutoAddCal", e.target.checked ? "1" : "0");
              }}
              style={{ width: 15, height: 15, accentColor: ACCENT, cursor: "pointer" }}
            />
            Legg til automatisk i kalender ved lagring
          </label>

          {dinnerLoading ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.7 }}><div style={spinner} /> Henter…</div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {weekDays.map((dateStr, i) => {
                const plan = dinnerPlans.find((p) => p.date === dateStr);
                const isToday = dateStr === toDateStr(new Date());
                const isEditing = editingDate === dateStr;

                return (
                  <div
                    key={dateStr}
                    style={{
                      ...card,
                      border: isToday ? `2px solid ${ACCENT}` : `1px solid ${BORDER}`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: isEditing ? 10 : 0 }}>
                      <span style={{ fontWeight: 700, minWidth: 70, fontSize: 14 }}>
                        {WEEKDAYS_LONG_NO[i]}
                        <span style={{ fontWeight: 400, opacity: 0.6, marginLeft: 6, fontSize: 12 }}>
                          {dateStr.slice(8)}.{dateStr.slice(5, 7)}
                        </span>
                      </span>

                      {!isEditing && (
                        <>
                          <span style={{ flex: 1, fontSize: 14, opacity: plan ? 1 : 0.4 }}>
                            {plan ? plan.title : "Ikke planlagt"}
                          </span>

                          {/* Ikonknapper */}
                          <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                            {/* Rediger / Legg til */}
                            <button
                              onClick={() => openDinnerEdit(dateStr, plan)}
                              title={plan ? "Endre middag" : "Legg til middag"}
                              style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }}
                            >
                              {plan ? "✎" : "+"}
                            </button>

                            {plan && (() => {
                              const linkedRecipe = plan.recipe_id ? recipes.find((r) => r.id === plan.recipe_id) : null;
                              const hasIngredients = (linkedRecipe?.ingredients?.length ?? 0) > 0;
                              return hasIngredients ? (
                                <button
                                  onClick={() => openIngredientPick(linkedRecipe!)}
                                  title="Legg ingredienser i handlelisten"
                                  style={btnIcon}
                                >
                                  🛒
                                </button>
                              ) : null;
                            })()}

                            {plan && (
                              <button
                                onClick={() => addToCalendar(plan)}
                                disabled={plan.added_to_calendar || calBusy === plan.id}
                                title={plan.added_to_calendar ? "Allerede i kalender" : "Legg til i Middag-kalender"}
                                style={{
                                  ...btnIcon,
                                  opacity: plan.added_to_calendar ? 0.45 : 1,
                                  fontSize: plan.added_to_calendar ? 14 : 16,
                                }}
                              >
                                {calBusy === plan.id ? "…" : plan.added_to_calendar ? "✅" : "📅"}
                              </button>
                            )}

                            {plan && (
                              <button
                                onClick={() => deleteDinner(plan.id, dateStr)}
                                title="Slett middag"
                                style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {isEditing && (
                      <form onSubmit={saveDinner} style={{ display: "grid", gap: 8 }}>
                        <input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Hva er til middag?"
                          style={input}
                          autoFocus
                          required
                        />
                        <textarea
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notater (valgfritt)…"
                          style={{ ...input, minHeight: 60, resize: "vertical" }}
                        />
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button type="submit" disabled={dinnerBusy} style={btnAccent}>{dinnerBusy ? "Lagrer…" : "Lagre"}</button>
                          <button type="button" onClick={() => setEditingDate(null)} disabled={dinnerBusy} style={btn}>Avbryt</button>
                          {plan && (
                            <button type="button" onClick={() => deleteDinner(plan.id, dateStr)} style={btnDanger}>
                              Slett
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======== MIDDAGSTIPS ======== */}
      {tab === "recipes" && (
        <div>

          {showRecipeForm && (
            <form onSubmit={addRecipe} style={{ ...card, marginBottom: 20, display: "grid", gap: 10 }}>
              <input
                value={newRecipeTitle}
                onChange={(e) => setNewRecipeTitle(e.target.value)}
                placeholder="Navn på middag…"
                style={input}
                required
                autoFocus
              />
              <textarea
                value={newRecipeNotes}
                onChange={(e) => setNewRecipeNotes(e.target.value)}
                placeholder="Notater, oppskrift, tips… (valgfritt)"
                style={{ ...input, minHeight: 60, resize: "vertical" }}
              />

              {/* Ingrediensliste */}
              <div>
                <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 6 }}>Ingredienser</div>
                {newRecipeIngredients.map((ing, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                    <span style={{ flex: 1, fontSize: 14 }}>
                      {ing.name}{ing.quantity ? <span style={{ opacity: 0.6 }}> — {ing.quantity}</span> : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewRecipeIngredients((prev) => prev.filter((_, j) => j !== i))}
                      style={{ ...btn, padding: "2px 8px", fontSize: 13, color: "#fee2e2", border: "1px solid #b91c1c" }}
                    >×</button>
                  </div>
                ))}
                <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                  <input
                    type="text"
                    value={newIngName}
                    onChange={(e) => setNewIngName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const name = newIngName.trim();
                        if (name) { setNewRecipeIngredients((prev) => [...prev, { name, quantity: newIngQty.trim(), category_id: newIngCatId || null }]); setNewIngName(""); setNewIngQty(""); setNewIngCatId(""); }
                      }
                    }}
                    placeholder="Ingrediens…"
                    style={{ ...input, flex: 2, fontSize: 14 }}
                  />
                  <input
                    type="text"
                    value={newIngQty}
                    onChange={(e) => setNewIngQty(e.target.value)}
                    placeholder="Mengde"
                    style={{ ...input, flex: 1, fontSize: 14 }}
                  />
                  <select
                    value={newIngCatId}
                    onChange={(e) => setNewIngCatId(e.target.value)}
                    style={{ ...input, flex: 1, fontSize: 13 }}
                  >
                    <option value="">Ingen kat.</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const name = newIngName.trim();
                      if (name) { setNewRecipeIngredients((prev) => [...prev, { name, quantity: newIngQty.trim(), category_id: newIngCatId || null }]); setNewIngName(""); setNewIngQty(""); setNewIngCatId(""); }
                    }}
                    style={{ ...btn, padding: "6px 12px", flexShrink: 0 }}
                  >+</button>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" disabled={addRecipeBusy} style={btnAccent}>{addRecipeBusy ? "Lagrer…" : "Lagre tips"}</button>
                <button type="button" onClick={() => { setShowRecipeForm(false); setNewRecipeIngredients([]); setNewIngName(""); setNewIngQty(""); }} disabled={addRecipeBusy} style={btn}>Avbryt</button>
              </div>
            </form>
          )}

          {recipesLoading ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.7 }}><div style={spinner} /> Henter…</div>
          ) : recipes.length === 0 ? (
            <p style={{ opacity: 0.6 }}>Ingen middagstips ennå. Legg til familiens favoritter!</p>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {recipes.map((r) => (
                <div key={r.id} style={card}>
                  {editingRecipeId === r.id ? (
                    <form onSubmit={updateRecipe} style={{ display: "grid", gap: 8 }}>
                      <input
                        value={editRecipeTitle}
                        onChange={(e) => setEditRecipeTitle(e.target.value)}
                        placeholder="Navn på middag…"
                        style={input}
                        required
                        autoFocus
                      />
                      <textarea
                        value={editRecipeNotes}
                        onChange={(e) => setEditRecipeNotes(e.target.value)}
                        placeholder="Notater, oppskrift, tips…"
                        style={{ ...input, minHeight: 60, resize: "vertical" }}
                      />

                      {/* Ingrediensliste (redigering) */}
                      <div>
                        <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 6 }}>Ingredienser</div>
                        {editRecipeIngredients.map((ing, i) => (
                          <div key={i} style={{ marginBottom: 4 }}>
                            {editingIngIdx === i ? (
                              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                <input
                                  value={editingIngName}
                                  onChange={(e) => setEditingIngName(e.target.value)}
                                  placeholder="Ingrediens"
                                  style={{ ...input, flex: "2 1 100px", padding: "4px 8px", fontSize: 13 }}
                                  autoFocus
                                />
                                <input
                                  value={editingIngQty}
                                  onChange={(e) => setEditingIngQty(e.target.value)}
                                  placeholder="Mengde"
                                  style={{ ...input, flex: "1 1 70px", padding: "4px 8px", fontSize: 13 }}
                                />
                                <select
                                  value={editingIngCatId}
                                  onChange={(e) => setEditingIngCatId(e.target.value)}
                                  style={{ ...input, flex: "1 1 90px", padding: "4px 8px", fontSize: 12 }}
                                >
                                  <option value="">Ingen kat.</option>
                                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const name = editingIngName.trim();
                                    if (!name) return;
                                    setEditRecipeIngredients((prev) => prev.map((x, j) => j === i ? { name, quantity: editingIngQty.trim(), category_id: editingIngCatId || null } : x));
                                    setEditingIngIdx(null);
                                  }}
                                  style={{ ...btnAccent, padding: "4px 10px", fontSize: 12 }}
                                >OK</button>
                                <button type="button" onClick={() => setEditingIngIdx(null)} style={{ ...btn, padding: "4px 8px", fontSize: 12 }}>Avbryt</button>
                              </div>
                            ) : (
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ flex: 1, fontSize: 14 }}>
                                  {ing.name}{ing.quantity ? <span style={{ opacity: 0.6 }}> — {ing.quantity}</span> : ""}
                                  {ing.category_id && <span style={{ opacity: 0.5, fontSize: 12, marginLeft: 6 }}>({categories.find(c => c.id === ing.category_id)?.name})</span>}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => { setEditingIngIdx(i); setEditingIngName(ing.name); setEditingIngQty(ing.quantity ?? ""); setEditingIngCatId(ing.category_id ?? ""); }}
                                  style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 14, padding: "2px 4px", lineHeight: 1 }}
                                  title="Rediger ingrediens"
                                >✎</button>
                                <button
                                  type="button"
                                  onClick={() => setEditRecipeIngredients((prev) => prev.filter((_, j) => j !== i))}
                                  style={{ ...btn, padding: "2px 8px", fontSize: 13, color: "#fee2e2", border: "1px solid #b91c1c" }}
                                >×</button>
                              </div>
                            )}
                          </div>
                        ))}
                        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                          <input
                            type="text"
                            value={editIngName}
                            onChange={(e) => setEditIngName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                const name = editIngName.trim();
                                if (name) { setEditRecipeIngredients((prev) => [...prev, { name, quantity: editIngQty.trim(), category_id: editIngCatId || null }]); setEditIngName(""); setEditIngQty(""); setEditIngCatId(""); }
                              }
                            }}
                            placeholder="Ingrediens…"
                            style={{ ...input, flex: 2, fontSize: 14 }}
                          />
                          <input
                            type="text"
                            value={editIngQty}
                            onChange={(e) => setEditIngQty(e.target.value)}
                            placeholder="Mengde"
                            style={{ ...input, flex: 1, fontSize: 14 }}
                          />
                          <select
                            value={editIngCatId}
                            onChange={(e) => setEditIngCatId(e.target.value)}
                            style={{ ...input, flex: 1, fontSize: 13 }}
                          >
                            <option value="">Ingen kat.</option>
                            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const name = editIngName.trim();
                              if (name) { setEditRecipeIngredients((prev) => [...prev, { name, quantity: editIngQty.trim(), category_id: editIngCatId || null }]); setEditIngName(""); setEditIngQty(""); setEditIngCatId(""); }
                            }}
                            style={{ ...btn, padding: "6px 12px", flexShrink: 0 }}
                          >+</button>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="submit" disabled={updateRecipeBusy} style={btnAccent}>{updateRecipeBusy ? "Lagrer…" : "Lagre"}</button>
                        <button type="button" onClick={() => { setEditingRecipeId(null); setEditingIngIdx(null); }} disabled={updateRecipeBusy} style={btn}>Avbryt</button>
                      </div>
                    </form>
                  ) : (
                    <div>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 15 }}>{r.title}</div>
                          {r.notes && (
                            <div style={{ opacity: 0.7, fontSize: 13, marginTop: 4, whiteSpace: "pre-wrap" }}>{r.notes}</div>
                          )}
                        </div>
                        <div style={{ display: "flex", gap: 6, flexShrink: 0, flexWrap: "wrap", justifyContent: "flex-end" }}>
                          {(r.ingredients?.length ?? 0) > 0 && (
                            <button
                              onClick={() => openIngredientPick(r)}
                              title="Legg ingredienser til i handlelisten"
                              style={{ ...btn, fontSize: 12, padding: "5px 10px" }}
                            >
                              🛒
                            </button>
                          )}
                          <button
                            onClick={() => useRecipe(r)}
                            title="Bruk i middagsplanen"
                            style={{ ...btnAccent, fontSize: 12, padding: "5px 10px" }}
                          >
                            Bruk
                          </button>
                          <button
                            onClick={() => {
                              setEditingRecipeId(r.id);
                              setEditRecipeTitle(r.title);
                              setEditRecipeNotes(r.notes ?? "");
                              setEditRecipeIngredients(r.ingredients ?? []);
                              setEditIngName("");
                              setEditIngQty("");
                              setEditIngCatId("");
                            }}
                            title="Rediger"
                            style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 15, padding: "2px 4px", lineHeight: 1 }}
                          >
                            ✎
                          </button>
                          <button
                            onClick={() => deleteRecipe(r.id)}
                            title="Slett"
                            style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }}
                          >
                            ×
                          </button>
                        </div>
                      </div>

                      {/* Ingrediensliste (visning) */}
                      {(r.ingredients?.length ?? 0) > 0 && (
                        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${BORDER}` }}>
                          <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 5, textTransform: "uppercase", letterSpacing: 0.5 }}>Ingredienser</div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
                            {r.ingredients.map((ing, i) => (
                              <span key={i} style={{ fontSize: 13 }}>
                                {ing.name}{ing.quantity ? <span style={{ opacity: 0.55 }}> ({ing.quantity})</span> : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* FAB — Nytt middagstips */}
          <div style={{ position: "fixed", bottom: 80, right: 20, zIndex: 100 }}>
            <button
              onClick={() => setShowRecipeForm((v) => !v)}
              style={{
                ...btnAccent,
                width: 40,
                height: 40,
                borderRadius: "50%",
                fontSize: 20,
                padding: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 16px rgba(0,0,0,0.5)",
              }}
              title={showRecipeForm ? "Skjul skjema" : "Nytt middagstips"}
            >
              {showRecipeForm ? "✕" : "+"}
            </button>
          </div>
        </div>
      )}

      {/* ======== DATOVELGER MODAL (Bruk-knapp) ======== */}
      {pendingRecipe && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 200,
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setPendingRecipe(null); }}
        >
          <div
            style={{
              background: BG2,
              border: `1px solid ${BORDER}`,
              borderRadius: 14,
              padding: 20,
              maxWidth: 360,
              width: "90%",
              maxHeight: "80vh",
              overflowY: "auto",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Velg dag</div>
            <div style={{ opacity: 0.7, fontSize: 13, marginBottom: 14 }}>
              Sett &ldquo;{pendingRecipe.title}&rdquo; inn i middagsplanen
            </div>

            {/* Uke-navigasjon */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <button onClick={() => setPickWeek((d) => addDays(d, -7))} style={{ ...btn, padding: "5px 12px" }}>←</button>
              <span style={{ fontWeight: 700, flex: 1, textAlign: "center" }}>
                Uke {getWeekNumber(startOfWeek(pickWeek))}
              </span>
              <button onClick={() => setPickWeek((d) => addDays(d, 7))} style={{ ...btn, padding: "5px 12px" }}>→</button>
            </div>

            {/* Dager */}
            <div style={{ display: "grid", gap: 6 }}>
              {getPickWeekDays().map((dateStr, i) => (
                <button
                  key={dateStr}
                  onClick={() => applyRecipeToDate(dateStr)}
                  style={{
                    ...btn,
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "9px 14px",
                  }}
                >
                  <span style={{ fontWeight: 600, minWidth: 70 }}>{WEEKDAYS_LONG_NO[i]}</span>
                  <span style={{ opacity: 0.6, fontSize: 13 }}>
                    {dateStr.slice(8)}.{dateStr.slice(5, 7)}
                  </span>
                </button>
              ))}
            </div>

            <button onClick={() => setPendingRecipe(null)} style={{ ...btn, marginTop: 14, width: "100%" }}>
              Avbryt
            </button>
          </div>
        </div>
      )}

      {/* ======== STANDARD KATEGORIER MODAL ======== */}
      {showDefaultCatModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 200,
            padding: 16,
          }}
        >
          <div
            style={{
              background: BG2,
              border: `1px solid ${BORDER}`,
              borderRadius: 14,
              padding: 20,
              maxWidth: 380,
              width: "100%",
              boxSizing: "border-box",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>
              Legg til standardkategorier?
            </div>
            <div style={{ opacity: 0.7, fontSize: 13, marginBottom: 16, lineHeight: 1.5 }}>
              Vi kan sette opp noen vanlige kategorier for deg. Du kan endre eller slette dem når som helst.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 20 }}>
              {DEFAULT_CATEGORIES.map((name) => (
                <span
                  key={name}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 999,
                    border: `1px solid ${BORDER}`,
                    background: BG3,
                    fontSize: 13,
                  }}
                >
                  {name}
                </span>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={addDefaultCategories} style={{ ...btnAccent, flex: 1 }}>
                Ja, legg til
              </button>
              <button onClick={dismissDefaultCatModal} style={btn}>
                Nei takk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======== INGREDIENS-UTVALG MODAL ======== */}
      {ingredientPickRecipe && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 200,
            padding: 16,
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setIngredientPickRecipe(null); }}
        >
          <div
            style={{
              background: BG2,
              border: `1px solid ${BORDER}`,
              borderRadius: 14,
              padding: 20,
              maxWidth: 380,
              width: "100%",
              maxHeight: "80vh",
              overflowY: "auto",
              boxSizing: "border-box",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>
              Hva trenger du til {ingredientPickRecipe.title}?
            </div>
            <div style={{ opacity: 0.6, fontSize: 13, marginBottom: 16 }}>
              Fjern huk for det du allerede har hjemme
            </div>

            <div style={{ display: "grid", gap: 6, marginBottom: 20 }}>
              {ingredientPickRecipe.ingredients.map((ing, i) => {
                const inPantry = pantryLookup.get(ing.name.toLowerCase());
                return (
                  <label
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: ingredientChecked[i] ? "rgba(82,179,117,0.08)" : BG3,
                      border: `1px solid ${ingredientChecked[i] ? ACCENT : BORDER}`,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={ingredientChecked[i] ?? true}
                      onChange={(e) => {
                        const next = [...ingredientChecked];
                        next[i] = e.target.checked;
                        setIngredientChecked(next);
                      }}
                      style={{ width: 18, height: 18, accentColor: ACCENT, cursor: "pointer", marginTop: 1, flexShrink: 0 }}
                    />
                    <span style={{ flex: 1, fontSize: 14 }}>
                      <span>
                        {ing.name}
                        {ing.quantity && <span style={{ opacity: 0.6, marginLeft: 6 }}>({ing.quantity})</span>}
                      </span>
                      {inPantry && (
                        <span style={{ display: "block", fontSize: 12, color: ACCENT, marginTop: 2, opacity: 0.85 }}>
                          Finnes i matlager: {inPantry}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={addIngredientsToShoppingList}
                disabled={addIngBusy || !ingredientChecked.some(Boolean)}
                style={{
                  ...btnAccent,
                  flex: 1,
                  opacity: addIngBusy || !ingredientChecked.some(Boolean) ? 0.5 : 1,
                }}
              >
                {addIngBusy ? "Legger til…" : `Legg til i handlelisten`}
              </button>
              <button onClick={() => setIngredientPickRecipe(null)} style={btn}>
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
