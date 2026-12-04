# ExamTithi Services & Free-Tier Limits

- **Project Name:** ExamTithi
- **License (for Step 1):** Apache-2.0

> **Rule (Zero Cost & Verification):** Never enter a credit card, enable pay-as-you-go, or start a trial that converts to a paid plan. Before relying on any service, open its official pricing/limits page yourself, confirm the current limits and terms, and record the **Date Checked** and **Confirmed Limits** below.

---

## 1. Accounts & Services Checklist (Step 0)

| Service | Purpose | Official Signup / Entry Link | Official Pricing / Limits Link | Date Checked | Credit Card Required? | Confirmed Free Limits (fill from official page) | Notes / Caveats |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **GitHub** | Public Git repo + GitHub Actions scheduler & CI | https://github.com/signup | https://github.com/pricing *(verified in owner Billing -> Actions)* | `2026-12-03` | `[x] No` | `GitHub Pro (Student, $0/mo); Public repo standard Actions covered by 100% discount ($0 billable); $18.00/mo included Actions compute + 2 GB Actions storage; scheduled workflows auto-disable after 60 days without commits/pushes.` | Must stay a public repo; keep Budgets & alerts at $0; 60-day inactivity rule handled in Step 8. |
| **Supabase** | PostgreSQL database (+ optional Auth/Storage/REST API) | https://supabase.com/dashboard | https://supabase.com/pricing | `2026-12-03` | `[x] No` | `Active projects, DB size (MB), egress (GB/mo), Auth MAUs, 7-day pause rule:` | Free projects pause after 7 days of inactivity; Unlimited API requests; 50,000 monthly active users; 500 MB database size; Shared CPU; 500 MB RAM; 5 GB egress; 5 GB cached egress; 1 GB file storage; Community support |
| **Vercel (Hobby)** | Next.js website & Telegram webhook hosting | https://vercel.com/signup *(sign in with GitHub)* | https://vercel.com/pricing | `YYYY-MM-DD` | `[ ] No` | `Hobby non-commercial terms, bandwidth/Fast Data Transfer, serverless invocations & CPU/duration, builds/day:` | Hobby plan is strictly non-commercial (no ads/paid features). |
| **Telegram Bot API** | Bot alerts & public channel posting (`@BotFather`) | https://t.me/BotFather | https://core.telegram.org/bots/api *(verified limits & webhook header)* | `2026-12-04` | `[x] No` | `Free ($0): ~30 msgs/sec global broadcast; 20 msgs/min to same group/channel; ~1 msg/sec per individual chat; webhook verified via X-Telegram-Bot-Api-Secret-Token.` | Created in Telegram via `/newbot`; keep bot token & webhook secret private. |
| **Google Gemini API (Selected)** | Structured extraction from notices (with no-LLM fallback) | https://aistudio.google.com/ | https://ai.google.dev/pricing *(verified in AI Studio Rate Limit)* | `2026-12-04` | `[x] No` | `Free tier: Gemini 3.5 Flash Lite (15 RPM, 250K TPM, 500 RPD); Gemini 3.6 Flash (5 RPM, 250K TPM, 20 RPD); Gemini Embedding 1 (100 RPM, 30K TPM, 1K RPD).` | Confirm whether free-tier inputs may be reviewed/used for model improvement; send only public official notice text. |
| **Sentry** | Error tracking (Step 15) | https://sentry.io/signup | https://sentry.io/pricing | `2026-12-04` | `[x] No` | `Developer Free ($0): 5,000 errors/month, 1 user, lightweight envelope reporting via SENTRY_DSN.` | Do not start any paid trial requiring a card; strip PII before sending events. |
| **UptimeRobot** | Uptime monitoring (Step 15) | https://uptimerobot.com *(click Sign Up)* | https://uptimerobot.com/pricing | `2026-12-04` | `[x] No` | `Free ($0): 50 monitors, 5-minute check interval against /api/health.` | Ping `/api/health` every 5 min; also keeps Supabase Free active (<7-day pause rule). |

---

## 2. Local Development Tools (Observed & Owner-Verified)

Record your confirmed versions from Step 0 terminal checks:

| Tool | Required | Official Download Page | Verified Command | Confirmed Version |
| --- | --- | --- | --- | --- |
| **Git** | Yes | https://git-scm.com/download/win | `git --version` | `git version 2.55.0.windows.3` |
| **Python 3** | Yes | https://www.python.org/downloads/ | `python --version` *(or full path / `py` if WindowsApps alias shadows PATH)* | `Python 3.14.6` |
| **Node.js (LTS)** | Yes | https://nodejs.org/en/download | `node --version` & `npm --version` | `v22.22.0 & 10.9.4` |
| **VS Code** | Yes | https://code.visualstudio.com/ | `code --version` | `1.148.0 (x64)` |

---

## 3. Later-Step Service Decisions (Leave Blank Until Reached)

- **Step 11 — Login Provider (`Auth.js + Google` vs `Telegram-first`):** `Direct Email+Password (scrypt + HMAC httpOnly session) + Google OAuth 2.0 ($0 free, verified 2026-12-04: Supabase built-in email SMTP is limited to 2 emails/hr & team-members-only without custom SMTP, whereas direct Email+Password in Postgres + Google Cloud OAuth 2.0 has $0 cost, no credit card, and no email-sending blocker)`
- **Step 12 — Email Sending Without Custom Domain:** `SKIPPED (verified 2026-12-04): Resend Free requires a verified custom DNS domain to send to arbitrary external recipients (without a domain, limited to the owner's own Resend account email). Brevo Free (300/day) allows a single-sender email without DNS, but emails from free @gmail addresses suffer spam/deliverability issues without SPF/DKIM/DMARC. Per zero-cost/no-domain rule, Email is skipped; Telegram (channel + DM), Web Push, and .ics calendar export are ExamTithi's primary channels.`
- **Step 15 — Supabase Free Plan Backup/Restore Options:** `Verified 2026-12-04: Supabase Free Plan includes NO automated daily backups and NO Point-in-Time Recovery (PITR requires Pro). Restore relies on manual logical pg_dump / Supabase CLI exports for full DB plus ExamTithi's weekly GitHub Actions snapshot of non-personal public tables only (sources, exams, raw_documents, events).`
