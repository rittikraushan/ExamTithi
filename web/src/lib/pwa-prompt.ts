export const PWA_VISIT_COUNT_KEY = "examtithi_visit_count";
export const PWA_VISIT_SESSION_KEY = "examtithi_visit_counted";
export const PWA_INSTALLED_KEY = "examtithi_pwa_installed";
export const PWA_DISMISSED_SESSION_KEY = "examtithi_pwa_dismissed";

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function incrementVisitCount(
  local: SimpleStorage,
  session: SimpleStorage,
): number {
  const raw = Number(local.getItem(PWA_VISIT_COUNT_KEY) ?? "0");
  const current = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;

  if (session.getItem(PWA_VISIT_SESSION_KEY) === "1") {
    return current > 0 ? current : 1;
  }

  const next = current + 1;
  local.setItem(PWA_VISIT_COUNT_KEY, String(next));
  session.setItem(PWA_VISIT_SESSION_KEY, "1");
  return next;
}

export function shouldShowPwaPrompt(params: {
  visitCount: number;
  isInstalled: boolean;
  dismissedThisSession: boolean;
}): boolean {
  if (params.isInstalled || params.dismissedThisSession) {
    return false;
  }
  return params.visitCount >= 2 && params.visitCount % 2 === 0;
}
