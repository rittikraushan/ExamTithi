import assert from "node:assert/strict";
import test from "node:test";

import {
  incrementVisitCount,
  shouldShowPwaPrompt,
  type SimpleStorage,
} from "../src/lib/pwa-prompt.ts";

function makeMemoryStorage(): SimpleStorage {
  const map = new Map<string, string>();
  return {
    getItem(k) {
      return map.get(k) ?? null;
    },
    setItem(k, v) {
      map.set(k, v);
    },
  };
}

test("incrementVisitCount increments once per session across navigations", () => {
  const local = makeMemoryStorage();
  const s1 = makeMemoryStorage();
  assert.equal(incrementVisitCount(local, s1), 1);
  // Same session navigation must NOT increment again
  assert.equal(incrementVisitCount(local, s1), 1);

  const s2 = makeMemoryStorage();
  assert.equal(incrementVisitCount(local, s2), 2);
  const s3 = makeMemoryStorage();
  assert.equal(incrementVisitCount(local, s3), 3);
  const s4 = makeMemoryStorage();
  assert.equal(incrementVisitCount(local, s4), 4);
});

test("shouldShowPwaPrompt shows only every 2nd visit when not installed", () => {
  assert.equal(
    shouldShowPwaPrompt({ visitCount: 1, isInstalled: false, dismissedThisSession: false }),
    false,
  );
  assert.equal(
    shouldShowPwaPrompt({ visitCount: 2, isInstalled: false, dismissedThisSession: false }),
    true,
  );
  assert.equal(
    shouldShowPwaPrompt({ visitCount: 3, isInstalled: false, dismissedThisSession: false }),
    false,
  );
  assert.equal(
    shouldShowPwaPrompt({ visitCount: 4, isInstalled: false, dismissedThisSession: false }),
    true,
  );
  assert.equal(
    shouldShowPwaPrompt({ visitCount: 2, isInstalled: true, dismissedThisSession: false }),
    false,
  );
  assert.equal(
    shouldShowPwaPrompt({ visitCount: 4, isInstalled: false, dismissedThisSession: true }),
    false,
  );
});
