# ExamTithi Operations Runbook

## 1. When a Scraper Breaks
**Symptoms:** Owner receives a Telegram health alert (`source_consecutive_failures`), `/admin` shows `failed` or `parse_errors > 0`, or GitHub Actions `Scheduled Scrape, Extract & Health Check` exits non-zero.

1. **Inspect the failure:**
   - Open `/admin` -> **Scraper Health** or check the GitHub Actions run log for the failing `source_key`.
   - Test locally without writing to the database:
     ```powershell
     pipeline\.venv\Scripts\python.exe -m examtithi.run --source <source_key> --dry-run
     ```
2. **Common causes & fixes:**
   - **HTML layout / CSS selector changed:** Update the parser in `pipeline/src/examtithi/sources/<source_key>.py`, add a saved HTML fixture test under `pipeline/tests/`, verify with `pytest`, and push.
   - **Temporary portal downtime / 403 / timeout:** If the official site is down for maintenance, leave it as-is; the next 6-hour run will recover automatically.
   - **Site added `robots.txt` disallow or `ai-train=no`:** Respect immediately. Update `fetch_mode = 'skip'` (or `ai_train=no` deterministic-only mode) and document in `docs/SOURCES.md`.

---

## 2. When a Free-Tier Limit Is Hit
- **Gemini Free Tier (`500 RPD` / `15 RPM`):**
  - `extract_pipeline.py` enforces `MAX_LLM_EXTRACTIONS_PER_DAY = 50` and falls back to deterministic regex/heuristic extraction (`llm_quota_deferred` -> `review_queue`) automatically. No crash occurs; review deferred items in `/admin`.
- **Supabase Free (`500 MB` database size, `7-day` pause rule):**
  - Run the retention cleanup job to prune >90-day operational logs and archive >365-day notices:
    ```powershell
    pipeline\.venv\Scripts\python.exe -m examtithi.retention --dry-run
    pipeline\.venv\Scripts\python.exe -m examtithi.retention
    ```
  - Ensure **UptimeRobot** pings `https://examtithi.vercel.app/api/health` every 5 minutes so the database never sits idle for 7 days.
- **GitHub Actions (60-day inactivity rule):**
  - Public repo scheduled workflows auto-disable after 60 days without commits. Re-enable under **Actions -> Workflows** if paused, or make a small docs/test commit every 45–55 days.
- **Vercel Hobby:**
  - Keep non-commercial (no ads, no paid tiers).

---

## 3. When a Secret Leaks
If any credential (`DATABASE_URL`, `AUTH_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_SECRET`, `VAPID_PRIVATE_KEY`, `SENTRY_DSN`) is exposed:

1. **Rotate immediately** in the provider dashboard:
   - **Supabase:** Reset DB password -> update `DATABASE_URL` in GitHub Secrets, Vercel Env Vars, and local `.env`.
   - **Telegram:** `@BotFather` -> `/revoke` -> update `TELEGRAM_BOT_TOKEN` + re-run `setWebhook` with a new `TELEGRAM_WEBHOOK_SECRET`.
   - **Google OAuth / Gemini:** Revoke/rotate in Google Cloud Console / Google AI Studio -> update Vercel & GitHub Secrets.
   - **Auth / VAPID:** Generate new `AUTH_SECRET` (invalidates existing sessions) or new VAPID keypair (`py_vapid`) and update Vercel + GitHub Secrets.
2. **Purge from Git history** if committed:
   - Use `git filter-repo` or BFG Repo-Cleaner and force-push; never rely on a follow-up delete commit alone.
3. **Audit access:** Check `/admin` -> **Audit Log** and Supabase logs for unexpected activity.

---

## 4. Backups & Restore (Supabase Free Plan)
- **Public-table weekly backup:** `.github/workflows/backup-public.yml` exports **only** non-personal public tables (`sources`, `exams`, `raw_documents`, `events`) to GitHub Actions artifacts (30-day retention).
- **Full database backup (manual, private only):** Never store `users` / `subscriptions` / `notification_outbox` in public repos or public artifacts. Run `pg_dump` locally into an encrypted/private location:
  ```powershell
  pg_dump "$env:DATABASE_URL" --format=custom --file=private-examtithi-backup.dump
  ```
