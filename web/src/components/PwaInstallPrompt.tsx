"use client";

import { useEffect, useState } from "react";

import {
  PWA_DISMISSED_SESSION_KEY,
  PWA_INSTALLED_KEY,
  incrementVisitCount,
  shouldShowPwaPrompt,
} from "@/lib/pwa-prompt";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function isIosBrowser(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function PwaInstallPrompt() {
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [manualHint, setManualHint] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Service worker registration is best-effort
      });
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      try {
        window.localStorage.setItem(PWA_INSTALLED_KEY, "1");
      } catch {
        // Ignore storage restrictions
      }
      setDeferredPrompt(null);
      setVisible(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    let timer: number | undefined;
    try {
      const installed =
        isStandaloneMode() ||
        window.localStorage.getItem(PWA_INSTALLED_KEY) === "1";
      const dismissed =
        window.sessionStorage.getItem(PWA_DISMISSED_SESSION_KEY) === "1";
      const visitCount = incrementVisitCount(
        window.localStorage,
        window.sessionStorage,
      );
      if (
        shouldShowPwaPrompt({
          visitCount,
          isInstalled: installed,
          dismissedThisSession: dismissed,
        })
      ) {
        timer = window.setTimeout(() => {
          setIosHint(isIosBrowser());
          setVisible(true);
        }, 400);
      }
    } catch {
      // Ignore storage restrictions
    }

    return () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!visible) {
    return null;
  }

  function handleDismiss() {
    try {
      window.sessionStorage.setItem(PWA_DISMISSED_SESSION_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    setVisible(false);
  }

  async function handleInstallClick() {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          try {
            window.localStorage.setItem(PWA_INSTALLED_KEY, "1");
          } catch {
            // Ignore
          }
          setVisible(false);
        } else {
          handleDismiss();
        }
      } finally {
        setInstalling(false);
        setDeferredPrompt(null);
      }
      return;
    }

    setManualHint(true);
  }

  return (
    <aside
      className="pwa-banner"
      role="dialog"
      aria-label="Install ExamTithi App"
    >
      <div className="pwa-banner-head">
        <div className="pwa-banner-title-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon-192.png"
            alt=""
            width={34}
            height={34}
            className="pwa-banner-icon"
          />
          <div>
            <strong className="pwa-banner-title">Install ExamTithi App</strong>
            <p className="pwa-banner-sub">
              Quick access &amp; deadline alerts from your home screen.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="pwa-close-btn"
          aria-label="Dismiss install prompt"
          onClick={handleDismiss}
        >
          &times;
        </button>
      </div>

      {manualHint || iosHint ? (
        <p className="pwa-banner-hint">
          {iosHint
            ? "On Safari, tap Share and choose Add to Home Screen."
            : "Open your browser menu (⋮) and tap Install ExamTithi / Add to Home Screen."}
        </p>
      ) : null}

      <div className="pwa-banner-actions">
        {!iosHint ? (
          <button
            type="button"
            className="btn-primary pwa-install-btn"
            disabled={installing}
            onClick={handleInstallClick}
          >
            {installing ? "Installing..." : "Install App"}
          </button>
        ) : null}
        <button
          type="button"
          className="btn-secondary pwa-later-btn"
          onClick={handleDismiss}
        >
          Not now
        </button>
      </div>
    </aside>
  );
}
