/**
 * /api/admin/partners
 * Admin-auth protected Preferred Lead Partner management + delivery summary.
 *
 * GET  ?year=&month=&sql=1  — monthly delivery summary (existing shape)
 * POST JSON body            — create partner (defaults active=0 / paused)
 * PATCH JSON body           — update name, email, tier, lead_types, active
 *
 * Log privacy (PR #59): never console.log partner emails or other PII.
 */
import { authorizeAdmin } from "../../_shared/admin-auth.js";
import { parsePartnerCreate, parsePartnerUpdate } from "../../_shared/admin-partners.js";
import { isAllowedOrigin, jsonResponse } from "../../_shared/leads.js";
import {
  createPartner,
  ensurePartnerSchema,
  partnerDeliverySummary,
  updatePartner,
} from "../../_shared/partner-routing.js";

const MONTHLY_SQL = `-- Monthly per-partner lead delivery counts
SELECT
  p.slug,
  p.name,
  p.tier,
  p.active,
  SUM(CASE WHEN d.status = 'sent' THEN 1 ELSE 0 END) AS sent,
  SUM(CASE WHEN d.status = 'failed' THEN 1 ELSE 0 END) AS failed,
  COUNT(d.id) AS attempts
FROM partners p
LEFT JOIN lead_deliveries d
  ON d.partner_id = p.id
 AND d.created_at >= date('now', 'start of month')
 AND d.created_at <  date('now', 'start of month', '+1 month')
GROUP BY p.id
ORDER BY sent DESC, p.name COLLATE NOCASE;`;

export async function onRequestOptions(context) {
  if (!isAllowedOrigin(context.request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  return new Response(null, {
    status: 204,
    headers: corsHeaders(context.request),
  });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!isAllowedOrigin(request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  if (!authorizeAdmin(request, env)) {
    return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders(request));
  }
  if (!env.DB) {
    return jsonResponse({ error: "Lead storage is not configured" }, 503, corsHeaders(request));
  }

  try {
    await ensurePartnerSchema(env.DB);
    const url = new URL(request.url);
    const year = Number(url.searchParams.get("year") || "") || undefined;
    const month = Number(url.searchParams.get("month") || "") || undefined;
    const summary = await partnerDeliverySummary(env.DB, { year, month });
    const includeSql =
      url.searchParams.get("sql") === "1" || url.searchParams.get("sql") === "true";

    return jsonResponse(
      {
        ok: true,
        ...summary,
        ...(includeSql ? { sql_snippet: MONTHLY_SQL } : {}),
      },
      200,
      corsHeaders(request)
    );
  } catch (err) {
    console.error("admin partners summary failed", err);
    return jsonResponse({ error: "Could not load partner summary" }, 500, corsHeaders(request));
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!isAllowedOrigin(request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  if (!authorizeAdmin(request, env)) {
    return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders(request));
  }
  if (!env.DB) {
    return jsonResponse({ error: "Lead storage is not configured" }, 503, corsHeaders(request));
  }

  let raw;
  try {
    raw = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400, corsHeaders(request));
  }

  const parsed = parsePartnerCreate(raw);
  if (parsed.error) {
    return jsonResponse({ error: parsed.error }, parsed.status || 400, corsHeaders(request));
  }

  try {
    await ensurePartnerSchema(env.DB);
    const result = await createPartner(env.DB, parsed.partner);
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status || 500, corsHeaders(request));
    }
    return jsonResponse({ ok: true, partner: result.partner }, 201, corsHeaders(request));
  } catch (err) {
    console.error("admin partners create failed", err);
    return jsonResponse({ error: "Could not create partner" }, 500, corsHeaders(request));
  }
}

export async function onRequestPatch(context) {
  const { request, env } = context;
  if (!isAllowedOrigin(request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  if (!authorizeAdmin(request, env)) {
    return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders(request));
  }
  if (!env.DB) {
    return jsonResponse({ error: "Lead storage is not configured" }, 503, corsHeaders(request));
  }

  let raw;
  try {
    raw = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400, corsHeaders(request));
  }

  const parsed = parsePartnerUpdate(raw);
  if (parsed.error) {
    return jsonResponse({ error: parsed.error }, parsed.status || 400, corsHeaders(request));
  }

  try {
    await ensurePartnerSchema(env.DB);
    const result = await updatePartner(env.DB, parsed.patch);
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status || 500, corsHeaders(request));
    }
    return jsonResponse({ ok: true, partner: result.partner }, 200, corsHeaders(request));
  } catch (err) {
    console.error("admin partners update failed", err);
    return jsonResponse({ error: "Could not update partner" }, 500, corsHeaders(request));
  }
}

export async function onRequest(context) {
  const method = context.request.method;
  if (method === "GET") return onRequestGet(context);
  if (method === "POST") return onRequestPost(context);
  if (method === "PATCH") return onRequestPatch(context);
  if (method === "OPTIONS") return onRequestOptions(context);
  return jsonResponse({ error: "Method not allowed" }, 405, corsHeaders(context.request));
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = {
    "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
    "access-control-allow-headers": "content-type, authorization",
    vary: "Origin",
  };
  if (origin && isAllowedOrigin(request)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
}
