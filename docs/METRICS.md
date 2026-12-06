# ExamTithi Launch & Real Metrics Log

> **Rule:** Never invent or estimate numbers. Record only values directly measured from Supabase, Vercel, GitHub Actions, UptimeRobot, or manual owner checks.

---

## 1. Day-0 Pre-Launch Baseline (`2026-12-04`)

| Metric | Observed Value | Source |
| --- | --- | --- |
| **Live Web URL** | `https://examtithi.vercel.app` | Vercel Hobby |
| **Health Endpoint (`/api/health`)** | `200 OK` (`healthy`) | Live HTTP check |
| **Active Official Sources Watched** | `10` | `/api/health` & Supabase `sources` |
| **Published Verified Notices** | `17` | `/api/health` & Supabase `events` |
| **GitHub Actions CI Status** | `success` (commit `5183c4e`) | GitHub Actions |
| **Scheduled Scraper Cadence** | Every 6 hours (`17 */6 * * *` UTC) | `.github/workflows/scrape-and-extract.yml` |
| **Weekly Public Backup** | Every Sunday (`17 3 * * 0` UTC) | `.github/workflows/backup-public.yml` |
| **Uptime Monitor** | Active (`5-minute` interval on `/api/health`) | UptimeRobot Free |
| **Error Tracking** | Connected via `SENTRY_DSN` | Sentry Developer Free |
| **Recurring Monthly Cost** | `₹0` (`$0`) | All free tiers |

---

## 2. 7-Day Soft Launch Measurements (`YYYY-MM-DD` to `YYYY-MM-DD`)

Fill these in after running the soft launch with ~10 friends for 7 days:

| Metric | Measured Value | Notes / Query Used |
| --- | --- | --- |
| **Uptime (%)** | `PENDING (7-day window)` | From UptimeRobot dashboard |
| **Total Notices Processed** | `PENDING (7-day window)` | `SELECT COUNT(*) FROM events;` |
| **Detection Latency (median / max)** | `PENDING (7-day window)` | Time from official notice post to `fetched_at` |
| **Extraction Accuracy (owner sample)** | `PENDING (owner check)` | Correct fields / total sampled notices in `/admin` |
| **Active Registered Users / Subscribers** | `PENDING (7-day window)` | `/admin` -> Users & Subscriptions |
| **Telegram & Web Push Delivery Rate (%)** | `PENDING (7-day window)` | `sent / (sent + failed + dead)` from `notification_outbox` |
| **Bugs Found & Fixed During Soft Launch** | `PENDING (7-day window)` | List friend feedback & fixes |
