# ExamTithi

ExamTithi watches official public pages of Indian exam bodies (school boards, NTA, banking, counselling, universities, and scholarships), extracts key dates and PDFs, displays verified notices on a calm, fast web portal, and delivers alerts via Telegram, Web Push, and `.ics` calendar exports at **₹0 recurring cost**.

> **Disclaimer:** ExamTithi is an **unofficial** public notice aggregator. Always verify dates, fees, and eligibility on the linked official government or university portal before applying.

---

## Architecture & Repository Layout

- `pipeline/` — Python 3.14 package `examtithi` (scrapers, PDF/Gemini extractor, matcher, Telegram & Web Push sender, health checks, retention cleanup, public-only backup, `pytest` suite)
- `web/` — Next.js 16 + TypeScript web app deployed on Vercel Hobby (notice board, exam timelines, `.ics` calendar export, Email+Password & Google OAuth accounts, Telegram one-time linking, Web Push service worker, owner-only `/admin` review queue, `/api/health`, legal pages)
- `docs/` — Service limits ([`SERVICES.md`](docs/SERVICES.md)), operations runbook ([`RUNBOOK.md`](docs/RUNBOOK.md)), scheduling & design notes
- `.github/workflows/` — CI (`ci.yml`), 6-hourly pipeline (`scrape-and-extract.yml`), weekly public backup (`backup-public.yml`)

---

## Prerequisites

- **Python 3.14+**
- **Node.js 22 LTS** & `npm`
- **PostgreSQL database** (Supabase Free Tier — Session Mode pooler port `5432`)

---

## Quick Start (Local Development)

### 1. Environment Variables
Copy `.env.example` to `.env` (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

Fill in at minimum:
- `DATABASE_URL` — Supabase PostgreSQL connection string
- `AUTH_SECRET` — 32+ char random hex secret (required for web signup/login cookies)
- Optional: `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_PUBLIC_CHANNEL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAIL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `SENTRY_DSN`

### 2. Python Pipeline Setup & Migrations

```powershell
python -m venv pipeline\.venv
pipeline\.venv\Scripts\Activate.ps1
pip install -r pipeline\requirements-dev.txt
pip install --no-deps -e pipeline

# Verify connectivity and apply SQL migrations
python -m examtithi db check
python -m examtithi db migrate

# Run scrapers, extraction, notifications, health check
python -m examtithi.run --all --dry-run
python -m examtithi.extract_pipeline --limit 20 --dry-run
python -m examtithi.notify --enqueue --send --dry-run
python -m examtithi.health --dry-run
```

Run Python tests & lint:

```powershell
ruff check pipeline
pytest pipeline
```

### 3. Next.js Web App Setup

```powershell
cd web
npm ci
npm run dev
```

Open `http://localhost:3000`.

Run web tests, typecheck, lint, build, and Playwright smoke tests:

```powershell
cd web
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

---

## Deployment & Observability Checklist

1. **Vercel (Web):** Connect GitHub repo (`Root Directory: web`) and set `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, and optional `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `SENTRY_DSN`.
2. **GitHub Actions (Pipeline & Backups):** Add `DATABASE_URL`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALERT_CHAT_ID`, `VAPID_PRIVATE_KEY` to Repository Secrets, and `TELEGRAM_PUBLIC_CHANNEL`, `VAPID_CLAIMS_SUB`, `NEXT_PUBLIC_SITE_URL` to Repository Variables.
3. **UptimeRobot:** Monitor `https://examtithi.vercel.app/api/health` every 5 minutes (also prevents Supabase Free 7-day inactivity pause).
4. **Sentry (optional):** Add `SENTRY_DSN` to capture unhandled errors without PII.

---

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
