-- Track whether the submitter received a confirmation email after lead insert.
-- Additive only: safe on existing production rows (applied via wrangler d1 execute --file).

ALTER TABLE leads ADD COLUMN confirmed_at TEXT;
ALTER TABLE leads ADD COLUMN confirm_status TEXT;
