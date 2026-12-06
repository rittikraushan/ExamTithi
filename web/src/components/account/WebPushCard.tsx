"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface WebPushCardProps {
  initiallyEnabled: boolean;
  vapidPublicKey?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function WebPushCard({
  initiallyEnabled,
  vapidPublicKey,
}: WebPushCardProps) {
  const router = useRouter();
  const [webPushEnabled, setWebPushEnabled] = useState(initiallyEnabled);
  const [webPushBusy, setWebPushBusy] = useState(false);
  const [webPushMessage, setWebPushMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  async function handleEnableWebPush() {
    setWebPushMessage(null);
    if (!vapidPublicKey) {
      setWebPushMessage({
        type: "err",
        text: "Web Push VAPID public key is not configured on the server yet.",
      });
      return;
    }
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setWebPushMessage({
        type: "err",
        text: "Your browser does not support Web Push notifications.",
      });
      return;
    }

    setWebPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setWebPushMessage({
          type: "err",
          text: "Browser notification permission was denied.",
        });
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));
      const res = await fetch("/api/account/web-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setWebPushMessage({
          type: "err",
          text: data.error || "Could not save browser push subscription.",
        });
        return;
      }
      setWebPushEnabled(true);
      setWebPushMessage({
        type: "ok",
        text: "Browser Web Push alerts enabled for your saved exam preferences.",
      });
      router.refresh();
    } catch {
      setWebPushMessage({
        type: "err",
        text: "Could not enable Web Push right now.",
      });
    } finally {
      setWebPushBusy(false);
    }
  }

  async function handleDisableWebPush() {
    setWebPushMessage(null);
    setWebPushBusy(true);
    try {
      if (typeof window !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const existing = await reg?.pushManager.getSubscription();
        if (existing) {
          await existing.unsubscribe();
        }
      }
      await fetch("/api/account/web-push", { method: "DELETE" });
      setWebPushEnabled(false);
      setWebPushMessage({
        type: "ok",
        text: "Browser Web Push alerts disabled.",
      });
      router.refresh();
    } catch {
      setWebPushMessage({
        type: "err",
        text: "Could not disable Web Push right now.",
      });
    } finally {
      setWebPushBusy(false);
    }
  }

  return (
    <section className="account-card" id="web-push">
      <h2>Browser Web Push Alerts</h2>
      <p className="auth-sub">
        Receive instant notices and 7, 3, and 1-day deadline reminders directly in
        your browser — no app install required.
      </p>

      {webPushMessage ? (
        <div
          className={
            webPushMessage.type === "ok" ? "alert-success" : "alert-error"
          }
          role="status"
        >
          {webPushMessage.text}
        </div>
      ) : null}

      {webPushEnabled ? (
        <div>
          <div className="alert-success">
            Browser Web Push is enabled for this account.
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={webPushBusy}
            onClick={handleDisableWebPush}
          >
            {webPushBusy ? "Disabling..." : "Disable Browser Notifications"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn-primary"
          disabled={webPushBusy || !vapidPublicKey}
          onClick={handleEnableWebPush}
        >
          {webPushBusy
            ? "Enabling..."
            : vapidPublicKey
              ? "Enable Browser Notifications"
              : "Web Push unavailable (VAPID key not set)"}
        </button>
      )}
    </section>
  );
}
