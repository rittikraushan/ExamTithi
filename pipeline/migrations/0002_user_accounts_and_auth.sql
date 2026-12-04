-- ExamTithi User Accounts & Auth Migration (Migration 0002)
-- Adds full_name, password_hash (for Email+Password), and google_sub (for Google OAuth)
-- while keeping minimum personal data and existing RLS boundaries.

BEGIN;

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS users_auth_provider_check;

ALTER TABLE users
    ADD CONSTRAINT users_auth_provider_check
    CHECK (auth_provider IN ('telegram', 'google', 'email'));

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS full_name TEXT,
    ADD COLUMN IF NOT EXISTS password_hash TEXT,
    ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_users_telegram_link_code_hash
    ON users (telegram_link_code_hash)
    WHERE telegram_link_code_hash IS NOT NULL;

COMMIT;
