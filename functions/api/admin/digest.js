import { authorizeDigest } from "../../_shared/admin-auth.js";
import {
  digestSiteOrigin,
  formatNewLeadDigest,
  listNewLeads,
} from "../../_shared/digest.js";
import { isAllowedOrigin, jsonResponse } from "../../_shared/leads.js";
import { notifyOperator } from "../../_shared/notify.js";

/**
 * POST /api/admin/digest
 * Token-protected daily digest of leads still in status `new`.
 * ?dry_run=1 returns the would-be email as JSON without sending.
 */
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!isAllowedOrigin(request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  if (!authorizeDigest(request, env)) {
    return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders(request));
  }
  if (!env.DB) {
    return jsonResponse({ error: "Lead storage is not configured" }, 503, corsHeaders(request));
  }

  const url = new URL(request.url);
  const dryRun =
    url.searchParams.get("dry_run") === "1" ||
    url.searchParams.get("dry_run") === "true";

  let leads;
  try {
    leads = await listNewLeads(env.DB);
  } catch (err) {
    console.error("digest list failed", err);
    return jsonResponse({ error: "Could not load leads" }, 500, corsHeaders(request));
  }

  if (!leads.length) {
    return jsonResponse(
      {
        ok: true,
        count: 0,
        sent: false,
        dry_run: dryRun,
        message: "No new leads — nothing to send",
      },
      200,
      corsHeaders(request)
    );
  }

  const adminUrl = `${digestSiteOrigin(env, url.origin)}/admin/leads`;
  const email = formatNewLeadDigest(leads, adminUrl);
  const to = (env.NOTIFY_EMAIL || "").trim() || "nickperez@gmail.com";

  if (dryRun) {
    return jsonResponse(
      {
        ok: true,
        dry_run: true,
        count: leads.length,
        to,
        subject: email.subject,
        text: email.text,
        html: email.html,
        leads: leads.map((lead) => ({
          id: lead.id,
          type: lead.type,
          name: lead.name,
          email: lead.email,
          created_at: lead.created_at,
        })),
        sent: false,
      },
      200,
      corsHeaders(request)
    );
  }

  const result = await notifyOperator(env, email);
  const sent = Boolean(result.emailed || result.webhooked);

  return jsonResponse(
    {
      ok: true,
      dry_run: false,
      count: leads.length,
      to,
      subject: email.subject,
      sent,
      status: result.status,
      emailed: result.emailed,
      webhooked: result.webhooked,
    },
    sent ? 200 : 502,
    corsHeaders(request)
  );
}

export async function onRequestOptions(context) {
  if (!isAllowedOrigin(context.request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  return new Response(null, { status: 204, headers: corsHeaders(context.request) });
}

export async function onRequest(context) {
  if (context.request.method === "POST") return onRequestPost(context);
  if (context.request.method === "OPTIONS") return onRequestOptions(context);
  return jsonResponse({ error: "Method not allowed" }, 405, corsHeaders(context.request));
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = {
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization",
    vary: "Origin",
  };
  if (origin && isAllowedOrigin(request)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
}
