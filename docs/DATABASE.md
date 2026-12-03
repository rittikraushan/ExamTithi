# ExamTithi Database & Migration Guide

ExamTithi uses **Supabase PostgreSQL** (Free plan) with numbered SQL migrations stored in `pipeline/migrations/`.

---

## 1. Connection Rules (Supabase Supavisor)

- **Migrations & DDL (`db migrate`):** Always use Supabase **Session Mode** on **port `5432`** (`*.pooler.supabase.com:5432`) with TLS (`sslmode=require`).
  - Why: Supabase's direct DB hostname (`db.<ref>.supabase.co`) is IPv6-only on free plans and fails in IPv4-only environments such as GitHub Actions. Meanwhile, Supavisor **Transaction Mode (`6543`)** does not support advisory locks or prepared statements across statements.
  - `python -m examtithi db migrate` refuses port `6543` to prevent broken partial DDL runs.
- **Short Runtime Queries (Pipeline / Web API):** If you use Transaction Mode (`6543`) for high-concurrency serverless queries later, `examtithi.db` automatically sets `prepare_threshold=None` for `psycopg` so prepared statement errors (`prepared statement "s0" does not exist`) do not occur.
- **Idle Auto-Pause (Free Tier):** Supabase pauses free projects after 7 days of inactivity. `examtithi.db` retries transient connection failures with exponential backoff; if all retries fail, open the Supabase Dashboard and click **Restore / Resume** on your project before retrying.
- **Secrets:** Keep `DATABASE_URL` in your gitignored local `.env` (see [.env.example](../.env.example)), GitHub Actions Secrets, or Vercel Environment Variables. Never commit `.env` or paste `DATABASE_URL` in chat.

---

## 2. Applying Migrations

From `f:\ExamTithi` with `pipeline\.venv` active (or calling `pipeline\.venv\Scripts\python.exe`):

1. **Preview local migrations offline (no database needed):**
   ```powershell
   python -m examtithi db migrate --dry-run --offline
   ```
2. **Verify live database connectivity:**
   ```powershell
   python -m examtithi db check
   ```
3. **Preview pending migrations against Supabase (read-only):**
   ```powershell
   python -m examtithi db migrate --dry-run
   ```
4. **Apply pending migrations:**
   ```powershell
   python -m examtithi db migrate
   ```

Each migration runs inside an atomic PostgreSQL transaction under a session advisory lock (`pg_advisory_lock`) and records its SHA-256 checksum in `schema_migrations`.

---

## 3. Rollback Procedure

> **Important:** Once real data exists in production, prefer writing a **new forward-fix migration** (`0002_...sql`) instead of running a destructive `.down.sql` script.

### Option A: Safe Rollback for Empty / Newly Initialized Database (`0001` only)

1. Confirm whether any live rows exist before dropping tables:
   ```powershell
   python -m examtithi db check
   ```
2. If you intentionally want to wipe and reset the initial `0001` schema:
   - Open your Supabase Dashboard -> **SQL Editor** (or connect via `psql "$env:DATABASE_URL"`).
   - Paste and run the contents of `pipeline/migrations/0001_initial_schema.down.sql`.
3. Verify the tables were removed by running `python -m examtithi db check` (expected table count: `0`).

### Option B: Production Incident Recovery

1. **Do not** drop tables that contain live events or user subscriptions.
2. Check Supabase's available backup/restore options on your Free plan (documented in Step 15 in `docs/SERVICES.md`) or export affected non-personal tables first.
3. Author a new forward migration (e.g. `0002_revert_column.sql`) and verify it with `--dry-run` before running `python -m examtithi db migrate`.

---

## 4. Security & Minimal PII Notes

- **Row Level Security (RLS):** `0001_initial_schema.sql` enables `ROW LEVEL SECURITY` on all 11 tables with no permissive `anon` or `authenticated` policies, blocking unauthenticated reads/writes through Supabase's public Data API while allowing server-side `postgres` connections.
- **Minimal personal data:** `users` stores only `role`, `auth_provider`, optional `email`, optional `telegram_chat_id`, hashed Telegram link codes (`telegram_link_code_hash`), alert filter preferences, and optional Web Push JSON. Roll numbers and passwords are never stored.
