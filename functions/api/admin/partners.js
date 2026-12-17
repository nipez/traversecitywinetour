/**
 * GET /api/admin/partners
 * Admin-auth protected partner delivery summary.
 *
 * Query:
 *   ?year=2026&month=3  — calendar month (UTC) for delivery counts
 *   ?sql=1              — also return a ready-to-run SQL snippet for Nick
 */
import { authorizeAdmin } from "../../_shared/admin-auth.js";
import { isAllowedOrigin, jsonResponse } from "../../_shared/leads.js";
import {
  ensurePartnerSchema,
  partnerDeliverySummary,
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

export async function onRequest(context) {
  if (context.request.method === "GET") return onRequestGet(context);
  if (context.request.method === "OPTIONS") return onRequestOptions(context);
  return jsonResponse({ error: "Method not allowed" }, 405, corsHeaders(context.request));
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = {
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "content-type, authorization",
    vary: "Origin",
  };
  if (origin && isAllowedOrigin(request)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
}
