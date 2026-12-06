import { expect, test } from "@playwright/test";

test("public pages and health endpoint render without console errors", async ({
  page,
  request,
}) => {
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  const healthRes = await request.get("/api/health");
  expect(healthRes.status()).toBe(200);
  const healthJson = (await healthRes.json()) as { ok: boolean };
  expect(healthJson.ok).toBe(true);

  await page.goto("/");
  await expect(page).toHaveTitle(/ExamTithi/);
  await expect(
    page.getByRole("heading", { level: 1 }),
  ).toContainText(/Never miss an official Indian exam date/i);

  for (const path of ["/exams", "/eligibility", "/about", "/privacy", "/terms", "/contact", "/login", "/signup"]) {
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);
  }

  expect(consoleErrors).toEqual([]);
});

test("mobile viewport shows hamburger menu and opens navigation drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const hamburger = page.getByRole("button", { name: /open menu/i });
  await expect(hamburger).toBeVisible();
  await hamburger.click();

  await expect(
    page.getByRole("dialog", { name: /mobile navigation/i }),
  ).toBeVisible();
});

test("PWA manifest is valid and install popup appears on every 2nd visit", async ({
  page,
  request,
}) => {
  const manifestRes = await request.get("/manifest.webmanifest");
  expect(manifestRes.status()).toBe(200);
  const manifest = (await manifestRes.json()) as {
    short_name: string;
    display: string;
  };
  expect(manifest.short_name).toBe("ExamTithi");
  expect(manifest.display).toBe("standalone");

  // Visit 1: popup must stay hidden once visit count is recorded
  await page.goto("/", { waitUntil: "load" });
  await page.waitForFunction(
    () => window.localStorage.getItem("examtithi_visit_count") === "1",
  );
  await page.waitForTimeout(600);
  await expect(
    page.getByRole("dialog", { name: /install examtithi app/i }),
  ).toHaveCount(0);

  // Visit 2 (new session): popup must appear
  await page.evaluate(() => {
    window.sessionStorage.clear();
  });
  await page.reload({ waitUntil: "load" });
  await expect(
    page.getByRole("dialog", { name: /install examtithi app/i }),
  ).toBeVisible({ timeout: 10_000 });
});
