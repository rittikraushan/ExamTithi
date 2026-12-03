# ExamTithi Scheduling, Run Logs & Health Monitoring

## 1. UTC Schedule & Concurrency

- **Workflow:** [.github/workflows/scrape-and-extract.yml](file:///f:/ExamTithi/.github/workflows/scrape-and-extract.yml)
- **Cron:** `17 */6 * * *` (all GitHub Actions `cron` expressions are in **UTC**: `00:17`, `06:17`, `12:17`, `18:17` UTC, which is `05:47`, `11:47`, `17:47`, `23:47` IST).
- **Concurrency:** Uses `group: examtithi-pipeline` with `cancel-in-progress: false` so overlapping scheduled/manual runs never corrupt state or race on the same sources.

## 2. Why Schedules Can Be Delayed (and How We Design For It)

GitHub Actions `schedule` triggers run on shared best-effort infrastructure:
- Runs can be delayed by **several minutes to >30 minutes** during peak UTC hours (especially `:00`), and occasionally skipped under severe runner load.
- **How ExamTithi handles delays:**
  1. We trigger at minute `:17` instead of `:00`.
  2. Every fetch uses conditional requests (`ETag` / `Last-Modified`), `content_hash` deduplication, and `ON CONFLICT` upserts — so delayed or back-to-back runs create **zero duplicates**.
  3. The `stale_schedule` health rule uses a **36-hour** threshold (not 6 hours) so normal GitHub runner delays do not cause false-positive alerts.

## 3. GitHub 60-Day Inactivity Rule & Keep-Alive Plan

- **GitHub Rule:** In a **public repository**, GitHub automatically disables scheduled workflows (`on: schedule`) if there has been **no commit/push activity in the repository for 60 days** (recorded in [SERVICES.md](file:///f:/ExamTithi/docs/SERVICES.md)).
- **Keep-Alive Plan:**
  1. Normal feature commits/pushes reset the 60-day timer automatically.
  2. During quiet maintenance periods (>45 days without code changes), push a harmless docs/heartbeat commit or re-enable the workflow in GitHub **Actions -> Scheduled Scrape, Extract & Health Check -> Enable workflow**.
  3. Running every 6 hours also prevents **Supabase's 7-day inactivity pause**.

## 4. Health Rules & Telegram Alerts

Every run is logged in `scraper_runs` (`status`, `items_found`, `items_new`, `items_updated`, `parse_errors`, `http_status`, `duration_ms`). `python -m examtithi.health --notify` checks:

| Rule | Severity | Trigger Condition |
| --- | --- | --- |
| `consecutive_failures` | `critical` | 3 consecutive `failed` runs for an active source |
| `zero_items_streak` | `critical` | 3 consecutive non-304 `success` runs with `0` items when `min_expected_items >= 1` |
| `high_parse_error_rate` | `critical` | Latest run `parse_errors / (items_found + parse_errors) > 25%` |
| `below_min_expected` | `warning` | Latest non-304 `success` run parsed fewer than `min_expected_items` |
| `stale_schedule` | `warning` | No `success` run within `36` hours |

### Required GitHub Repository Secrets (Settings -> Secrets and variables -> Actions)

- `DATABASE_URL` *(required)* — Supabase Supavisor Session Mode pooler URI
- `GEMINI_API_KEY` *(optional)* — Google AI Studio free-tier key (no-LLM fallback runs if omitted)
- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_ALERT_CHAT_ID` *(optional until Step 9)* — enables Telegram health alerts
