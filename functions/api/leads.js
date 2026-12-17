import {
  enforceRateLimit,
  hashIp,
  isAllowedOrigin,
  jsonResponse,
  parseLeadBody,
  clientIp,
} from "../_shared/leads.js";
import { sendLeadConfirmation } from "../_shared/confirm.js";
import { formatLeadNotify, notifyOperator } from "../_shared/notify.js";
import { routeLeadToPartnersBestEffort } from "../_shared/partner-routing.js";

export async function onRequestOptions(context) {
  if (!isAllowedOrigin(context.request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  return new Response(null, {
    status: 204,
    headers: corsHeaders(context.request),
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!isAllowedOrigin(request)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  if (!env.DB) {
    return jsonResponse({ error: "Lead storage is not configured" }, 503, corsHeaders(request));
  }

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > 12_288) {
    return jsonResponse({ error: "Payload too large" }, 413, corsHeaders(request));
  }

  const parsed = parseLeadBody(await request.text());
  if (parsed.honeypot) {
    return jsonResponse({ ok: true }, 200, corsHeaders(request));
  }
  if (parsed.error) {
    return jsonResponse({ error: parsed.error }, parsed.status, corsHeaders(request));
  }

  const ipHash = await hashIp(clientIp(request));
  const limited = await enforceRateLimit(env.DB, ipHash, parsed.lead.type);
  if (limited.error) {
    return jsonResponse({ error: limited.error }, limited.status, corsHeaders(request));
  }

  const id = crypto.randomUUID();
  const lead = parsed.lead;

  try {
    await env.DB.prepare(
      `INSERT INTO leads (
        id, type, email, name, payload, source_page,
        utm_source, utm_medium, utm_campaign, ip_hash, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')`
    )
      .bind(
        id,
        lead.type,
        lead.email,
        lead.name,
        JSON.stringify(lead.payload),
        lead.source_page,
        lead.utm_source,
        lead.utm_medium,
        lead.utm_campaign,
        ipHash
      )
      .run();
  } catch (error) {
    const message = String(error?.message || error);
    if (lead.type === "newsletter" && /UNIQUE|constraint/i.test(message)) {
      // Already subscribed — no operator email (intentional short-circuit).
      return jsonResponse({ ok: true, already_subscribed: true }, 200, corsHeaders(request));
    }
    console.error("lead insert failed", message);
    return jsonResponse({ error: "Could not save your request" }, 500, corsHeaders(request));
  }

  // Best-effort operator notify + partner routing + submitter confirmation.
  // Never fail the form caller if email is missing or Resend errors.
  const saved = { id, ...lead };
  await notifyLeadBestEffort(env, request, saved);
  await routePartnersBestEffort(env, request, saved);
  await confirmLeadBestEffort(env, request, saved);

  // Optional newsletter opt-in from itinerary "Email me this plan" only.
  // Never auto-subscribe; only when the visitor ticked the box.
  if (lead.type === "itinerary" && isTruthyOptIn(lead.payload?.newsletter_opt_in)) {
    await insertNewsletterOptInBestEffort(env, lead, ipHash);
  }

  return jsonResponse({ ok: true, id }, 201, corsHeaders(request));
}

function isTruthyOptIn(value) {
  const v = String(value || "")
    .trim()
    .toLowerCase();
  return v === "true" || v === "1" || v === "on" || v === "yes";
}

async function insertNewsletterOptInBestEffort(env, lead, ipHash) {
  try {
    await env.DB.prepare(
      `INSERT INTO leads (
        id, type, email, name, payload, source_page,
        utm_source, utm_medium, utm_campaign, ip_hash, status
      ) VALUES (?, 'newsletter', ?, ?, ?, ?, ?, ?, ?, ?, 'new')`
    )
      .bind(
        crypto.randomUUID(),
        lead.email,
        lead.name,
        JSON.stringify({}),
        lead.source_page,
        lead.utm_source,
        lead.utm_medium,
        lead.utm_campaign,
        ipHash
      )
      .run();
  } catch (error) {
    const message = String(error?.message || error);
    if (/UNIQUE|constraint/i.test(message)) return;
    console.error("itinerary newsletter opt-in insert failed", message);
  }
}

export async function onRequest(context) {
  if (context.request.method === "POST") return onRequestPost(context);
  if (context.request.method === "OPTIONS") return onRequestOptions(context);
  return jsonResponse({ error: "Method not allowed" }, 405, corsHeaders(context.request));
}

function publicOrigin(env, request) {
  const fromEnv = (env.PUBLIC_SITE_URL || "").trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  return new URL(request.url).origin;
}

async function notifyLeadBestEffort(env, request, lead) {
  try {
    // Prefer PUBLIC_SITE_URL so preview/pages.dev origins don't ship broken admin links.
    const adminUrl = `${publicOrigin(env, request)}/admin/leads`;
    const result = await notifyOperator(env, formatLeadNotify(lead, adminUrl));
    const notifiedAt =
      result.emailed || result.webhooked
        ? new Date().toISOString()
        : null;
    try {
      await env.DB.prepare(
        `UPDATE leads SET notified_at = ?, notify_status = ? WHERE id = ?`
      )
        .bind(notifiedAt, result.status, lead.id)
        .run();
    } catch (err) {
      console.error("lead notify status update failed", err);
    }
  } catch (err) {
    console.error("lead notify failed", err);
    try {
      await env.DB.prepare(
        `UPDATE leads SET notify_status = ? WHERE id = ?`
      )
        .bind("error", lead.id)
        .run();
    } catch (updateErr) {
      console.error("lead notify status update failed", updateErr);
    }
  }
}

async function routePartnersBestEffort(env, request, lead) {
  try {
    const adminUrl = `${publicOrigin(env, request)}/admin/leads`;
    await routeLeadToPartnersBestEffort(env, lead, adminUrl);
  } catch (err) {
    console.error("partner routing failed", err);
  }
}

async function confirmLeadBestEffort(env, request, lead) {
  try {
    const origin = new URL(request.url).origin;
    const result = await sendLeadConfirmation(env, lead, origin);
    const confirmedAt = result.status === "sent" ? new Date().toISOString() : null;
    try {
      await env.DB.prepare(
        `UPDATE leads SET confirmed_at = ?, confirm_status = ? WHERE id = ?`
      )
        .bind(confirmedAt, result.status, lead.id)
        .run();
    } catch (err) {
      console.error("lead confirm status update failed", err);
    }
  } catch (err) {
    console.error("lead confirmation failed", err);
    try {
      await env.DB.prepare(
        `UPDATE leads SET confirm_status = ? WHERE id = ?`
      )
        .bind("failed", lead.id)
        .run();
    } catch (updateErr) {
      console.error("lead confirm status update failed", updateErr);
    }
  }
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = {
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    vary: "Origin",
  };
  if (origin && isAllowedOrigin(request)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
}
