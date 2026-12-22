/**
 * Partner lead routing for Preferred / pilot operators.
 * Never throws to callers — guest form success must not depend on partner email.
 *
 * Eligible types only (never newsletter or business inquiries):
 *   tour, bach_quote, wedding_corporate, itinerary
 *
 * Modes (env PARTNER_ROUTING_MODE):
 *   broadcast (default) — email every active partner covering the lead type
 *   round_robin — pick the active eligible partner with oldest/NULL last_routed_at
 *
 * Named routing: if the guest picked a tour company matching an active partner's
 * slug or name, route ONLY to that partner (routing_mode = 'named').
 */

import { notifyOperator } from "./notify.js";

export const ROUTABLE_LEAD_TYPES = new Set([
  "tour",
  "bach_quote",
  "wedding_corporate",
  "itinerary",
]);

const SCHEMA_SQL = `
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
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_lead_deliveries_lead ON lead_deliveries (lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_deliveries_partner ON lead_deliveries (partner_id, created_at);
`;

let schemaReady = false;

export async function ensurePartnerSchema(db) {
  if (schemaReady || !db || typeof db.prepare !== "function") return;
  try {
    // Split on semicolons; D1 exec may accept a batch string.
    const statements = SCHEMA_SQL.split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sql of statements) {
      const stmt = db.prepare(sql);
      if (!stmt || typeof stmt.run !== "function") return;
      await stmt.run();
    }
    schemaReady = true;
  } catch (err) {
    console.error("ensurePartnerSchema failed", err);
  }
}

function normalizeToken(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseLeadTypes(raw) {
  return String(raw || "")
    .split(/[,|]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function partnerCoversType(partner, leadType) {
  const types = parseLeadTypes(partner.lead_types);
  if (!types.length) return true;
  return types.includes(leadType);
}

/**
 * Extract an explicit tour-company pick from the lead payload / source.
 */
export function namedPartnerHint(lead) {
  const payload = lead?.payload && typeof lead.payload === "object" ? lead.payload : {};
  const candidates = [
    payload.operator_slug,
    payload.company_slug,
    payload.partner_slug,
    payload.operator,
    payload.company,
  ];
  for (const c of candidates) {
    const raw = String(c || "").trim();
    if (!raw) continue;
    // Skip generic quote labels that aren't company names.
    if (/quote|driver|guided|homepage|private or group/i.test(raw) && !/-/.test(raw)) {
      continue;
    }
    return raw;
  }
  return "";
}

function matchNamedPartner(partners, hint) {
  if (!hint) return null;
  const slugHint = normalizeToken(hint);
  const nameHint = String(hint).trim().toLowerCase();
  return (
    partners.find((p) => normalizeToken(p.slug) === slugHint) ||
    partners.find((p) => String(p.name || "").trim().toLowerCase() === nameHint) ||
    partners.find((p) => normalizeToken(p.name) === slugHint) ||
    null
  );
}

function routingModeFromEnv(env) {
  const mode = String(env?.PARTNER_ROUTING_MODE || "broadcast")
    .trim()
    .toLowerCase();
  return mode === "round_robin" ? "round_robin" : "broadcast";
}

/**
 * Select partners to receive this lead.
 * @returns {{ partners: object[], routingMode: string }}
 */
export function selectPartnersForLead(allActive, lead, env) {
  const type = lead?.type;
  if (!ROUTABLE_LEAD_TYPES.has(type)) {
    return { partners: [], routingMode: "broadcast" };
  }

  const eligible = (allActive || []).filter(
    (p) => Number(p.active) === 1 && partnerCoversType(p, type)
  );

  const hint = namedPartnerHint(lead);
  // Named pick: route only to that active partner. If the guest named a
  // specific company that is NOT an active partner, skip auto-routing
  // entirely (Nick handles manually) — never fall through to competitors.
  if (hint) {
    const named = matchNamedPartner(eligible, hint);
    if (named) {
      return { partners: [named], routingMode: "named" };
    }
    return { partners: [], routingMode: "named" };
  }

  if (!eligible.length) {
    return { partners: [], routingMode: "broadcast" };
  }

  const mode = routingModeFromEnv(env);
  if (mode === "round_robin") {
    const sorted = [...eligible].sort((a, b) => {
      const aT = a.last_routed_at || "";
      const bT = b.last_routed_at || "";
      if (!aT && bT) return -1;
      if (aT && !bT) return 1;
      return aT < bT ? -1 : aT > bT ? 1 : 0;
    });
    return { partners: sorted.slice(0, 1), routingMode: "round_robin" };
  }

  return { partners: eligible, routingMode: "broadcast" };
}

/**
 * Partner-facing lead alert copy. Never include /admin/leads — that stays
 * on Nick's internal notify email only.
 */
export function formatPartnerLeadEmail(lead, partner, routingMode) {
  const payload = lead.payload && typeof lead.payload === "object" ? lead.payload : {};
  const detailLines = Object.entries(payload)
    .filter(([, v]) => v != null && String(v).trim() !== "")
    .map(([k, v]) => `${k}: ${v}`);

  const typeLabel =
    {
      tour: "Tour quote request",
      bach_quote: "Bachelorette weekend quote",
      wedding_corporate: "Wedding / corporate tour quote",
      itinerary: "Saved itinerary / driver interest",
    }[lead.type] || lead.type;

  const lines = [
    `New partner lead for ${partner.name}`,
    "",
    `Lead type: ${typeLabel}`,
    `Routing: ${routingMode}`,
    `Guest: ${lead.name || "—"} <${lead.email}>`,
    lead.source_page ? `Source: ${lead.source_page}` : null,
    "",
    detailLines.length ? "Details:" : null,
    ...detailLines,
    "",
    "Reply to the guest directly to quote. This lead was shared with consent.",
  ].filter((l) => l != null);

  return {
    kind: "partner_lead",
    subject: `${typeLabel} — ${lead.name || lead.email}`,
    text: lines.join("\n"),
    replyTo: String(lead.email || "").trim() || undefined,
  };
}

async function logDelivery(db, { leadId, partnerId, routingMode, status, error }) {
  try {
    await db
      .prepare(
        `INSERT INTO lead_deliveries (id, lead_id, partner_id, routing_mode, status, error)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        leadId,
        partnerId,
        routingMode,
        status,
        error ? String(error).slice(0, 500) : null
      )
      .run();
  } catch (err) {
    console.error("lead_deliveries insert failed", err);
  }
}

async function sendPartnerEmail(env, partner, emailPayload) {
  if (!env.RESEND_API_KEY) {
    return { ok: false, error: "RESEND_API_KEY missing" };
  }
  const from =
    (env.NOTIFY_FROM_EMAIL || "").trim() ||
    "Traverse City Wine Tour <leads@elementlongevity.com>";
  // Reply goes to the guest so partners can quote them directly.
  const replyTo = String(emailPayload.replyTo || "").trim() || undefined;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [partner.email],
        reply_to: replyTo,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: `<pre style="font-family:Georgia,serif;white-space:pre-wrap;">${escapeBasic(
          emailPayload.text
        )}</pre>`,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, error: `Resend ${res.status}: ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

function escapeBasic(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Best-effort partner routing after a successful lead insert.
 * Requires consent already validated by parseLeadBody.
 */
export async function routeLeadToPartnersBestEffort(env, lead, adminUrl) {
  if (!env?.DB || !lead?.id) return { routed: 0, mode: null };
  if (!ROUTABLE_LEAD_TYPES.has(lead.type)) {
    return { routed: 0, mode: null };
  }

  try {
    await ensurePartnerSchema(env.DB);

    const listStmt = env.DB.prepare(
      `SELECT id, slug, name, email, tier, lead_types, active, last_routed_at
       FROM partners WHERE active = 1`
    );
    if (!listStmt || typeof listStmt.all !== "function") {
      return { routed: 0, mode: null };
    }
    const { results } = await listStmt.all();

    const { partners, routingMode } = selectPartnersForLead(results || [], lead, env);
    if (!partners.length) {
      return { routed: 0, mode: routingMode };
    }

    let sent = 0;
    for (const partner of partners) {
      // adminUrl is intentionally unused here — partner emails must not
      // include /admin/leads (that link stays on Nick's internal notify).
      void adminUrl;
      const emailPayload = formatPartnerLeadEmail(lead, partner, routingMode);
      const result = await sendPartnerEmail(env, partner, emailPayload);
      if (result.ok) {
        sent += 1;
        await logDelivery(env.DB, {
          leadId: lead.id,
          partnerId: partner.id,
          routingMode,
          status: "sent",
          error: null,
        });
        try {
          await env.DB.prepare(
            `UPDATE partners SET last_routed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
          )
            .bind(partner.id)
            .run();
        } catch (err) {
          console.error("partner last_routed_at update failed", err);
        }
      } else {
        await logDelivery(env.DB, {
          leadId: lead.id,
          partnerId: partner.id,
          routingMode,
          status: "failed",
          error: result.error,
        });
        // Log slug + status only — never partner email / guest PII.
        console.error("partner lead email failed", partner.slug);
      }
    }

    // Also keep Nick in the loop via the normal notify path (caller still runs notify).
    // Optional breadcrumb when partners were targeted.
    if (sent > 0 && typeof notifyOperator === "function") {
      /* no-op — operator notify remains separate */
    }

    return { routed: sent, mode: routingMode };
  } catch (err) {
    console.error("routeLeadToPartnersBestEffort failed", err);
    return { routed: 0, mode: null, error: String(err?.message || err) };
  }
}

/**
 * Monthly per-partner delivery counts for admin.
 * @param {D1Database} db
 * @param {{ year?: number, month?: number }} opts 1-based month
 */
export async function partnerDeliverySummary(db, opts = {}) {
  await ensurePartnerSchema(db);
  const now = new Date();
  const year = opts.year || now.getUTCFullYear();
  const month = opts.month || now.getUTCMonth() + 1;
  const start = `${year}-${String(month).padStart(2, "0")}-01T00:00:00.000Z`;
  const endMonth = month === 12 ? 1 : month + 1;
  const endYear = month === 12 ? year + 1 : year;
  const end = `${endYear}-${String(endMonth).padStart(2, "0")}-01T00:00:00.000Z`;

  const { results } = await db
    .prepare(
      `SELECT
         p.id AS partner_id,
         p.slug,
         p.name,
         p.tier,
         p.active,
         p.email,
         p.lead_types,
         COALESCE(SUM(CASE WHEN d.status = 'sent' THEN 1 ELSE 0 END), 0) AS sent,
         COALESCE(SUM(CASE WHEN d.status = 'failed' THEN 1 ELSE 0 END), 0) AS failed,
         COALESCE(SUM(CASE WHEN d.status = 'skipped' THEN 1 ELSE 0 END), 0) AS skipped,
         COUNT(d.id) AS total_attempts
       FROM partners p
       LEFT JOIN lead_deliveries d
         ON d.partner_id = p.id
        AND d.created_at >= ?
        AND d.created_at < ?
       GROUP BY p.id
       ORDER BY p.name COLLATE NOCASE`
    )
    .bind(start, end)
    .all();

  return {
    year,
    month,
    period_start: start,
    period_end: end,
    partners: results || [],
  };
}

/**
 * Insert a new partner. Caller must validate via parsePartnerCreate.
 * Defaults active=0 so nothing auto-forwards until Nick enables them.
 * @returns {{ ok: true, partner: object } | { ok: false, error: string, status: number }}
 */
export async function createPartner(db, partner) {
  await ensurePartnerSchema(db);
  const id = crypto.randomUUID();
  try {
    await db
      .prepare(
        `INSERT INTO partners (id, slug, name, email, tier, lead_types, active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        partner.slug,
        partner.name,
        partner.email,
        partner.tier,
        partner.lead_types,
        partner.active
      )
      .run();
  } catch (err) {
    const message = String(err?.message || err);
    // Unique slug collision — never log the email.
    if (/UNIQUE|unique|constraint/i.test(message)) {
      return { ok: false, error: "A partner with that slug already exists", status: 409 };
    }
    console.error("createPartner failed", err);
    return { ok: false, error: "Could not create partner", status: 500 };
  }

  const row = await db
    .prepare(
      `SELECT id, slug, name, email, tier, lead_types, active, last_routed_at, created_at
       FROM partners WHERE id = ? LIMIT 1`
    )
    .bind(id)
    .first();

  return { ok: true, partner: row };
}

/**
 * Patch an existing partner. Caller must validate via parsePartnerUpdate.
 * Slug is not updatable (stable routing key).
 */
export async function updatePartner(db, patch) {
  await ensurePartnerSchema(db);

  const sets = [];
  const binds = [];
  if (Object.prototype.hasOwnProperty.call(patch, "name")) {
    sets.push("name = ?");
    binds.push(patch.name);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "email")) {
    sets.push("email = ?");
    binds.push(patch.email);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "tier")) {
    sets.push("tier = ?");
    binds.push(patch.tier);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "lead_types")) {
    sets.push("lead_types = ?");
    binds.push(patch.lead_types);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "active")) {
    sets.push("active = ?");
    binds.push(patch.active);
  }

  if (!sets.length) {
    return { ok: false, error: "No partner fields to update", status: 400 };
  }

  binds.push(patch.id);
  let result;
  try {
    result = await db
      .prepare(`UPDATE partners SET ${sets.join(", ")} WHERE id = ?`)
      .bind(...binds)
      .run();
  } catch (err) {
    console.error("updatePartner failed", err);
    return { ok: false, error: "Could not update partner", status: 500 };
  }

  if (!result?.meta?.changes) {
    return { ok: false, error: "Partner not found", status: 404 };
  }

  const row = await db
    .prepare(
      `SELECT id, slug, name, email, tier, lead_types, active, last_routed_at, created_at
       FROM partners WHERE id = ? LIMIT 1`
    )
    .bind(patch.id)
    .first();

  return { ok: true, partner: row };
}

/**
 * Attach delivery history for a list of lead ids.
 * Graceful when partner tables are missing/empty: returns {}.
 * @param {D1Database} db
 * @param {string[]} leadIds
 * @returns {Promise<Record<string, object[]>>}
 */
export async function deliveriesByLeadIds(db, leadIds) {
  const map = {};
  const ids = [...new Set((leadIds || []).filter(Boolean))];
  if (!db || !ids.length) return map;

  try {
    await ensurePartnerSchema(db);
    const placeholders = ids.map(() => "?").join(", ");
    const stmt = db.prepare(
      `SELECT
         d.id,
         d.lead_id,
         d.partner_id,
         d.routing_mode,
         d.status,
         d.error,
         d.created_at,
         p.name AS partner_name,
         p.slug AS partner_slug,
         p.tier AS partner_tier
       FROM lead_deliveries d
       LEFT JOIN partners p ON p.id = d.partner_id
       WHERE d.lead_id IN (${placeholders})
       ORDER BY d.created_at DESC`
    );
    if (!stmt || typeof stmt.all !== "function") return map;

    const { results } = await stmt.bind(...ids).all();
    for (const row of results || []) {
      const leadId = row.lead_id;
      if (!map[leadId]) map[leadId] = [];
      map[leadId].push({
        id: row.id,
        partner_id: row.partner_id,
        partner_name: row.partner_name || null,
        partner_slug: row.partner_slug || null,
        partner_tier: row.partner_tier || null,
        routing_mode: row.routing_mode,
        status: row.status,
        error: row.status === "failed" ? row.error || null : null,
        created_at: row.created_at,
      });
    }
  } catch (err) {
    // Empty/missing tables should not break the leads dashboard.
    console.error("deliveriesByLeadIds failed", err);
  }

  return map;
}
