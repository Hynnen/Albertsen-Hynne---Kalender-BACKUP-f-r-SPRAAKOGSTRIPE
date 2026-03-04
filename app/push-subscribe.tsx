"use client";

import { useEffect, useState } from "react";

type Status = "loading" | "unsupported" | "default" | "granted" | "denied" | "saving";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

export default function PushSubscribe() {
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setStatus("unsupported");
      return;
    }
    const perm = Notification.permission;
    if (perm === "denied") { setStatus("denied"); return; }
    if (perm !== "granted") { setStatus("default"); return; }

    // Permission is granted — also check if there's an actual active subscription
    navigator.serviceWorker.ready.then((reg) =>
      reg.pushManager.getSubscription()
    ).then((sub) => {
      setStatus(sub ? "granted" : "default");
    }).catch(() => {
      setStatus("granted"); // fallback: assume active
    });
  }, []);

  async function subscribe() {
    setStatus("saving");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("denied");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) throw new Error("VAPID-nøkkel mangler");

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });

      if (!res.ok) throw new Error("Kunne ikke lagre abonnement");
      setStatus("granted");
    } catch {
      setStatus("default");
    }
  }

  async function unsubscribe() {
    setStatus("saving");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const endpoint = sub?.endpoint;
      await sub?.unsubscribe();
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
      setStatus("default");
    } catch {
      setStatus("granted");
    }
  }

  if (status === "loading" || status === "unsupported") return null;

  if (status === "denied") {
    return (
      <p style={{ fontSize: 13, color: "#888", margin: 0 }}>
        Push-varsler er blokkert i nettleseren. Endre dette i nettleserinnstillingene.
      </p>
    );
  }

  if (status === "granted") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 13, color: "#52b375" }}>Push-varsler er aktivert</span>
        <button
          onClick={unsubscribe}
          style={{
            background: "none",
            border: "1px solid #444",
            color: "#aaa",
            borderRadius: 6,
            padding: "4px 12px",
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          Deaktiver
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={subscribe}
      disabled={status === "saving"}
      style={{
        background: "#52b375",
        border: "none",
        color: "#fff",
        borderRadius: 8,
        padding: "8px 16px",
        fontSize: 14,
        cursor: "pointer",
        opacity: status === "saving" ? 0.6 : 1,
      }}
    >
      {status === "saving" ? "Aktiverer…" : "Aktiver push-varsler"}
    </button>
  );
}
