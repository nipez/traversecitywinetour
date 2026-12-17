-- Partner lead routing + per-partner delivery tracking.
-- Additive / IF NOT EXISTS only: safe before or after activation of partners.
-- Production starts with zero active partners — nothing auto-forwards until Nick enables one.

CREATE TABLE IF NOT EXISTS partners (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'pilot'
    CHECK (tier IN ('pilot', 'preferred', 'exclusive')),
  lead_types TEXT NOT NULL DEFAULT 'tour,bach_quote,wedding_corporate,itinerary',
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
  last_routed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_partners_active ON partners (active, last_routed_at);
CREATE INDEX IF NOT EXISTS idx_partners_slug ON partners (slug);

CREATE TABLE IF NOT EXISTS lead_deliveries (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  routing_mode TEXT NOT NULL
    CHECK (routing_mode IN ('named', 'broadcast', 'round_robin')),
  status TEXT NOT NULL
    CHECK (status IN ('sent', 'failed', 'skipped')),
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (lead_id) REFERENCES leads(id),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE INDEX IF NOT EXISTS idx_lead_deliveries_lead ON lead_deliveries (lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_deliveries_partner ON lead_deliveries (partner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_lead_deliveries_partner_month ON lead_deliveries (partner_id, status, created_at);
