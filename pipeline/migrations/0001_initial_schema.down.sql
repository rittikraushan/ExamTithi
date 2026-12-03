-- Rollback for ExamTithi Migration 0001
-- WARNING: Running this drops all ExamTithi tables and data irreversibly.
-- Always export non-personal data / take a backup before rolling back in production.

BEGIN;

DROP TABLE IF EXISTS audit_log;
DROP TABLE IF EXISTS notification_outbox;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS scraper_runs;
DROP TABLE IF EXISTS review_queue;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS raw_documents;
DROP TABLE IF EXISTS exams;
DROP TABLE IF EXISTS sources;
DROP TABLE IF EXISTS schema_migrations;

COMMIT;
