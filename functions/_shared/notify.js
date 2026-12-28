/**
 * Best-effort operator alert for new leads.
 * Prefer Resend email; fall back to webhook. Never throws to callers.
 */

import {
  isValidEmail,
  resolveLeadAlertTo,
  resolveLeadsFrom,
} from "./email-config.js";

const TYPE_LABELS = {
  newsletter: "Newsletter signup",
  lodging: "Lodging request",
  bach_kit: "Bachelorette planning kit",
  bach_quote: "Bachelorette weekend quote",
  advertise: "Advertise inquiry",
  contact: "Contact message",
  tour: "Tour inquiry",
  itinerary: "Saved itinerary",
  event_submission: "Event submission",
  gift_inquiry: "Gift wine tour inquiry",
  operator_listing: "Operator listing request",
  wedding_corporate: "Wedding / corporate tour quote",
};

/**
 * @param {object} env
 * @param {{ kind?: string, subject: string, text: string, html?: string, replyTo?: string }} payload
 * @returns {Promise<{ emailed: boolean, webhooked: boolean, status: string }>}
 */
export async function notifyOperator(env, payload) {
  const to = resolveLeadAlertTo(env);
  const from = resolveLeadsFrom(env);
  const kind = payload.kind || "lead";
  // Prefer an explicit replyTo (e.g. the lead's email on owner alerts) so
  // Nick can one-click reply. Fall back to no Reply-To when unset/invalid.
  const replyTo = isValidEmail(payload.replyTo)
    ? String(payload.replyTo).trim().toLowerCase()
    : undefined;

  let emailed = false;
  let webhooked = false;
  let status = "skipped";

  if (env.RESEND_API_KEY) {
    try {
      const body = {
        from,
        to: [to],
        subject: payload.subject,
        text: payload.text,
        html: payload.html ?? `<pre>${escapeHtml(payload.text)}</pre>`,
      };
      if (replyTo) body.reply_to = replyTo;

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = await res.text();
        console.error("Resend notify failed", res.status, errBody);
        status = "email_failed";
      } else {
        emailed = true;
        status = "emailed";
      }
    } catch (err) {
      console.error("Resend notify error", err);
      status = "email_failed";
    }
  }

  if (env.NOTIFY_WEBHOOK_URL) {
    try {
      const res = await fetch(env.NOTIFY_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          subject: payload.subject,
          text: payload.text,
          emailed,
          to,
        }),
      });
      if (!res.ok) {
        console.error("Webhook notify failed", res.status, await res.text());
        if (!emailed) status = "webhook_failed";
      } else {
        webhooked = true;
        if (!emailed) status = "webhooked";
        else status = "emailed";
      }
    } catch (err) {
      console.error("Webhook notify error", err);
      if (!emailed) status = "webhook_failed";
    }
  }

  if (!env.RESEND_API_KEY && !env.NOTIFY_WEBHOOK_URL) {
    console.warn(
      "notifyOperator: no RESEND_API_KEY or NOTIFY_WEBHOOK_URL configured",
      payload.subject
    );
    status = "unconfigured";
  }

  console.log("notifyOperator", {
    kind,
    subject: payload.subject,
    emailed,
    webhooked,
    status,
    hasWebhook: Boolean(env.NOTIFY_WEBHOOK_URL),
  });

  return { emailed, webhooked, status };
}

/**
 * Build subject/text for a newly inserted lead.
 * @param {object} lead
 * @param {string} [adminUrl]
 */
export function formatLeadNotify(lead, adminUrl) {
  const label = TYPE_LABELS[lead.type] || lead.type;
  const payload = lead.payload && typeof lead.payload === "object" ? lead.payload : {};
  // Prefer human-readable order for contact + tour/itinerary leads.
  // Human labels for lodging fields that otherwise look like raw keys.
  const fieldLabels = {
    intent: "Intent",
    lead_source: "Lead source",
    location: "Location",
  };
  const orderedKeys = [
    "intent",
    "lead_source",
    "property_name",
    "property_type",
    "location",
    "tier",
    "topic",
    "message",
    "business_name",
    "website",
    "subject",
    "company",
    "company_slug",
    "request_type",
    "operator",
    "interest",
    "winery",
    "winery_slug",
    "venue",
    "venue_slug",
    "venue_type",
    "event_title",
    "event_start",
    "event_end",
    "event_url",
    "price",
    "event_details",
    "recipient_name",
    "bride_name",
    "weekend",
    "group_size",
    "vibe",
    "party_size",
    "preferred_area",
    "pickup_area",
    "timing_window",
    "event_type",
    "vehicle_preference",
    "quote_needs",
    "need_transport",
    "need_tastings",
    "need_lodging",
    "notes",
    "message",
    "preferred_date",
    "phone",
    "start_time",
    "itinerary",
    "itinerary_stops",
    "planner_url",
    "newsletter_opt_in",
    "transport_type",
    "duration_hours",
    "winery_stops",
    "area",
    "estimate_total",
    "estimate_per_person",
    "estimate_breakdown",
    "venue_slug",
    "budget",
  ];
  const seen = new Set();
  const payloadLines = [];
  for (const key of orderedKeys) {
    if (payload[key] == null || String(payload[key]).trim() === "") continue;
    const label = fieldLabels[key] || key;
    payloadLines.push(`${label}: ${payload[key]}`);
    seen.add(key);
  }
  for (const [k, v] of Object.entries(payload)) {
    if (seen.has(k) || v == null || String(v).trim() === "") continue;
    const label = fieldLabels[k] || k;
    payloadLines.push(`${label}: ${v}`);
  }

  const lines = [
    `New ${label}`,
    "",
    `ID: ${lead.id}`,
    `Type: ${lead.type}`,
    `Email: ${lead.email}`,
    lead.name ? `Name: ${lead.name}` : null,
    lead.source_page ? `Source page: ${lead.source_page}` : null,
    lead.utm_source ? `utm_source: ${lead.utm_source}` : null,
    lead.utm_medium ? `utm_medium: ${lead.utm_medium}` : null,
    lead.utm_campaign ? `utm_campaign: ${lead.utm_campaign}` : null,
    payloadLines.length ? "" : null,
    payloadLines.length ? "Details:" : null,
    ...payloadLines,
    "",
    adminUrl ? `Review: ${adminUrl}` : "Review: /admin/leads",
  ].filter((line) => line != null);

  const topic = payload.topic ? String(payload.topic).trim() : "";
  const requestType = payload.request_type ? String(payload.request_type).trim() : "";
  const company = payload.company ? String(payload.company).trim() : "";
  let subject = `${label}: ${lead.email}`;
  if (lead.type === "contact" && topic) {
    subject = `${label} (${topic}): ${lead.email}`;
  } else if (lead.type === "operator_listing" && (company || requestType)) {
    const detail = [company, requestType].filter(Boolean).join(" · ");
    subject = `${label} (${detail}): ${lead.email}`;
  } else if (lead.type === "lodging" && String(payload.intent || "").trim() === "wine_weekend") {
    const stay = payload.property_name ? String(payload.property_name).trim() : "";
    subject = stay
      ? `Wine weekend plan (${stay}): ${lead.email}`
      : `Wine weekend plan: ${lead.email}`;
  }

  const replyTo = isValidEmail(lead.email)
    ? String(lead.email).trim().toLowerCase()
    : undefined;

  return {
    kind: "lead",
    subject,
    text: lines.join("\n"),
    replyTo,
  };
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
