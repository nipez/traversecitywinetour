-- Pipeline indexes + updated_at for admin lead workflow.
-- status / notes already exist from 0001 (default status = 'new').
-- Safe to apply on existing production rows; does not touch notify columns.

ALTER TABLE leads ADD COLUMN updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_status_created ON leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_type_status ON leads(type, status);
