import { authorizeAdmin } from "../../_shared/admin-auth.js";
import {
  emailSetupStatus,
  latestLeadEmailError,
} from "../../_shared/email-config.js";
import { isAllowedOrigin, jsonResponse } from "../../_shared/leads.js";
import {
  buildLeadWhere,
  leadsToCsv,
  parseAdminLeadFilters,
  parseLeadUpdate,
  summarizeCounts,
} from "../../_shared/admin-leads.js";
import { deliveriesByLeadIds } from "../../_shared/partner-routing.js";

const SELECT_COLS = `id, type, email, name, payload, source_page, utm_source, utm_medium,
              utm_campaign, created_at, status, notes, notified_at, notify_status,
              confirmed_at, confirm_status, updated_at`;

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

  const url = new URL(request.url);
  const { filters, error } = parseAdminLeadFilters(url.searchParams);
  if (error) {
    return jsonResponse({ error }, 400, corsHeaders(request));
  }

  const { where, binds } = buildLeadWhere(filters);

  // Single-lead fetch for the detail panel.
  if (filters.id) {
    const row = await env.DB.prepare(
      `SELECT ${SELECT_COLS} FROM leads ${where} LIMIT 1`
    )
      .bind(...binds)
      .first();
    if (!row) {
      return jsonResponse({ error: "Lead not found" }, 404, corsHeaders(request));
    }
    const lead = mapLead(row);
    const deliveryMap = await deliveriesByLeadIds(env.DB, [lead.id]);
    lead.deliveries = deliveryMap[lead.id] || [];
    return jsonResponse(
      { ok: true, lead },
      200,
      corsHeaders(request)
    );
  }

  // Counts are scoped to the same type/search/date filters, but not status —
  // so the status chips stay useful while drilling into one status.
  const countFilters = { ...filters, status: "" };
  const countWhere = buildLeadWhere(countFilters);

  const exportAll = filters.format === "csv";
  const limit = exportAll ? 5_000 : filters.limit;
  const offset = exportAll ? 0 : filters.offset;

  const [countRow, rows, countBreakdown] = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS total FROM leads ${where}`).bind(...binds),
    env.DB.prepare(
      `SELECT ${SELECT_COLS}
       FROM leads ${where}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`
    ).bind(...binds, limit, offset),
    env.DB.prepare(
      `SELECT type, status, COUNT(*) AS count FROM leads ${countWhere.where}
       GROUP BY type, status`
    ).bind(...countWhere.binds),
  ]);

  const leads = (rows.results || []).map(mapLead);
  const counts = summarizeCounts(countBreakdown.results || []);
  const filteredTotal = countRow.results?.[0]?.total || 0;

  // Attach partner delivery history when tables exist; empty envs stay empty.
  if (!exportAll && leads.length) {
    const deliveryMap = await deliveriesByLeadIds(
      env.DB,
      leads.map((lead) => lead.id)
    );
    for (const lead of leads) {
      lead.deliveries = deliveryMap[lead.id] || [];
    }
  }

  if (exportAll) {
    const csv = leadsToCsv(leads);
    const origin = request.headers.get("Origin");
    const headers = {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="leads-${stamp()}.csv"`,
      "cache-control": "no-store",
      "access-control-allow-methods": "GET, PATCH, OPTIONS",
      "access-control-allow-headers": "content-type, authorization",
      vary: "Origin",
    };
    if (origin && isAllowedOrigin(request)) {
      headers["access-control-allow-origin"] = origin;
    }
    return new Response(csv, { status: 200, headers });
  }

  const lastSendError = await latestLeadEmailError(env.DB);

  return jsonResponse(
    {
      ok: true,
      total: filteredTotal,
      limit,
      offset,
      counts,
      leads,
      email_setup: emailSetupStatus(env, { last_send_error: lastSendError }),
    },
    200,
    corsHeaders(request)
  );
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

  const parsed = parseLeadUpdate(raw);
  if (parsed.error) {
    return jsonResponse({ error: parsed.error }, parsed.status, corsHeaders(request));
  }

  const { patch } = parsed;
  const sets = [];
  const binds = [];
  if (Object.prototype.hasOwnProperty.call(patch, "status")) {
    sets.push("status = ?");
    binds.push(patch.status);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "notes")) {
    sets.push("notes = ?");
    binds.push(patch.notes);
  }
  sets.push("updated_at = ?");
  const updatedAt = new Date().toISOString();
  binds.push(updatedAt);
  binds.push(patch.id);

  const result = await env.DB.prepare(
    `UPDATE leads SET ${sets.join(", ")} WHERE id = ?`
  )
    .bind(...binds)
    .run();

  if (!result.meta?.changes) {
    return jsonResponse({ error: "Lead not found" }, 404, corsHeaders(request));
  }

  const row = await env.DB.prepare(
    `SELECT ${SELECT_COLS} FROM leads WHERE id = ? LIMIT 1`
  )
    .bind(patch.id)
    .first();

  const lead = mapLead(row);
  const deliveryMap = await deliveriesByLeadIds(env.DB, [lead.id]);
  lead.deliveries = deliveryMap[lead.id] || [];

  return jsonResponse(
    { ok: true, lead },
    200,
    corsHeaders(request)
  );
}

export async function onRequestOptions(context) {
  if (!isAllowedOrigin(context.request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  return new Response(null, { status: 204, headers: corsHeaders(context.request) });
}

function mapLead(row) {
  if (!row) return null;
  return {
    ...row,
    payload: safeJson(row.payload),
  };
}

function safeJson(value) {
  if (!value) return {};
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = {
    "access-control-allow-methods": "GET, PATCH, OPTIONS",
    "access-control-allow-headers": "content-type, authorization",
    vary: "Origin",
  };
  if (origin && isAllowedOrigin(request)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
}
