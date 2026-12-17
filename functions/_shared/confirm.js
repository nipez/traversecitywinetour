/**
 * Best-effort confirmation email to the person who submitted a lead.
 * Uses the same Resend setup as operator notify. Never throws to callers.
 */

import { escapeHtml } from "./notify.js";

const DEFAULT_FROM = "Traverse City Wine Tour <leads@elementlongevity.com>";
const DEFAULT_SITE = "https://traversecitywinetour.com";
const DEFAULT_REPLY_TO = "nickperez@gmail.com";

/** Lead types that get a submitter confirmation. */
export const CONFIRM_TYPES = new Set([
  "newsletter",
  "lodging",
  "bach_kit",
  "bach_quote",
  "advertise",
  "contact",
  "tour",
  "itinerary",
  "event_submission",
  "gift_inquiry",
  "operator_listing",
  "wedding_corporate",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {object} env
 * @param {object} lead
 * @param {string} [requestOrigin]
 * @returns {Promise<{ status: 'sent'|'skipped'|'failed', emailed: boolean }>}
 */
export async function sendLeadConfirmation(env, lead, requestOrigin) {
  const built = formatLeadConfirmation(lead, siteOrigin(env, requestOrigin));
  if (!built) {
    return { status: "skipped", emailed: false };
  }

  if (!env.RESEND_API_KEY) {
    console.warn(
      "sendLeadConfirmation: no RESEND_API_KEY configured",
      lead.type,
      lead.id
    );
    return { status: "skipped", emailed: false };
  }

  const from = (env.NOTIFY_FROM_EMAIL || "").trim() || DEFAULT_FROM;
  const replyTo = (env.NOTIFY_EMAIL || "").trim() || DEFAULT_REPLY_TO;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [lead.email],
        reply_to: replyTo,
        subject: built.subject,
        text: built.text,
        html: built.html,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error("Resend confirmation failed", res.status, body);
      return { status: "failed", emailed: false };
    }
    console.log("sendLeadConfirmation", {
      id: lead.id,
      type: lead.type,
      to: lead.email,
      status: "sent",
    });
    return { status: "sent", emailed: true };
  } catch (err) {
    console.error("Resend confirmation error", err);
    return { status: "failed", emailed: false };
  }
}

/**
 * Build subject/text/html for the submitter, or null to skip.
 * @param {object} lead
 * @param {string} origin
 * @returns {{ subject: string, text: string, html: string } | null}
 */
export function formatLeadConfirmation(lead, origin = DEFAULT_SITE) {
  if (!lead || !CONFIRM_TYPES.has(lead.type)) return null;

  const email = String(lead.email || "")
    .trim()
    .toLowerCase();
  if (!email || !EMAIL_RE.test(email) || looksInvalidEmail(email)) {
    return null;
  }

  const site = (origin || DEFAULT_SITE).replace(/\/$/, "");
  const payload = lead.payload && typeof lead.payload === "object" ? lead.payload : {};
  const firstName = greetingName(lead.name);
  const copy = confirmationCopy(lead.type, payload, site, firstName);
  if (!copy) return null;

  const text = [
    copy.greeting,
    "",
    copy.intro,
    "",
    ...(copy.recap.length ? ["What we received:", ...copy.recap.map((l) => `• ${l}`), ""] : []),
    copy.next,
    "",
    copy.ctaLabel ? `${copy.ctaLabel}: ${copy.ctaUrl}` : null,
    "",
    "— Traverse City Wine Tour",
    site,
  ]
    .filter((line) => line != null)
    .join("\n");

  const recapHtml = copy.recap.length
    ? `<p style="margin:0 0 8px;font-size:14px;color:#7A7068;">What we received</p>
<ul style="margin:0 0 20px;padding-left:18px;color:#3A3330;font-size:15px;line-height:1.55;">
${copy.recap.map((l) => `<li style="margin-bottom:4px;">${escapeHtml(l)}</li>`).join("\n")}
</ul>`
    : "";

  const ctaHtml = copy.ctaUrl
    ? `<p style="margin:24px 0 0;">
  <a href="${escapeHtml(copy.ctaUrl)}" style="display:inline-block;background:#4A0E1B;color:#F5F0E8;text-decoration:none;padding:12px 18px;border-radius:4px;font-size:14px;font-weight:600;">
    ${escapeHtml(copy.ctaLabel || "Back to the site")}
  </a>
</p>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(copy.subject)}</title></head>
<body style="margin:0;padding:0;background:#f7f3ec;color:#3A3330;font-family:Georgia,'Times New Roman',serif;">
  <div style="max-width:560px;margin:0 auto;padding:28px 18px 40px;">
    <div style="background:#4A0E1B;color:#F5F0E8;padding:18px 22px;border-radius:8px 8px 0 0;">
      <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#C9A96E;margin-bottom:6px;">Traverse City Wine Tour</div>
      <div style="font-size:20px;line-height:1.3;">${escapeHtml(copy.headline)}</div>
    </div>
    <div style="background:#ffffff;border:1px solid rgba(74,14,27,0.1);border-top:0;padding:22px;border-radius:0 0 8px 8px;">
      <p style="margin:0 0 14px;font-size:16px;line-height:1.55;">${escapeHtml(copy.greeting)}</p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6;">${escapeHtml(copy.intro)}</p>
      ${recapHtml}
      <p style="margin:0;font-size:15px;line-height:1.6;">${escapeHtml(copy.next)}</p>
      ${ctaHtml}
      <p style="margin:28px 0 0;font-size:12px;line-height:1.5;color:#7A7068;">
        Reply to this email if you need to add details. We never share your address.
      </p>
    </div>
  </div>
</body>
</html>`;

  return {
    subject: copy.subject,
    text,
    html,
  };
}

/**
 * @param {string} type
 * @param {Record<string, string>} payload
 * @param {string} site
 * @param {string} firstName
 */
function confirmationCopy(type, payload, site, firstName) {
  const hi = firstName ? `Hi ${firstName},` : "Hi there,";

  switch (type) {
    case "newsletter":
      return {
        subject: "You're on the Traverse City Wine Tour list",
        headline: "Welcome aboard",
        greeting: hi,
        intro:
          "Thanks for signing up. We'll send occasional notes on tasting rooms, events, and trip-planning tips for Old Mission and Leelanau — no spam.",
        recap: [],
        next: "You can unsubscribe anytime from any email we send.",
        ctaLabel: "Explore wine country",
        ctaUrl: `${site}/`,
      };

    case "tour": {
      const recap = pickRecap(payload, [
        ["preferred_date", "Preferred date"],
        ["party_size", "Group size"],
        ["start_time", "Start time"],
        ["operator", "Request"],
        ["interest", "Interest"],
        ["winery", "Winery"],
        ["venue", "Venue"],
        ["area", "Area"],
        ["transport_type", "Transport"],
        ["duration_hours", "Duration (hours)"],
        ["winery_stops", "Winery stops"],
        ["estimate_total", "Planning estimate"],
        ["phone", "Phone"],
        ["itinerary", "Itinerary"],
        ["planner_url", "Plan link"],
        ["message", "Notes"],
      ]);
      return {
        subject: "We got your wine tour request",
        headline: "Request received",
        greeting: hi,
        intro:
          "Thanks for reaching out about a Traverse City wine tour. We've got your request and will follow up with options — this message is only a confirmation, not a booking or price quote.",
        recap,
        next: "Expect a reply within 1–2 business days. Availability and final pricing depend on the date, group size, and operator.",
        ctaLabel: "Browse wine tours",
        ctaUrl: `${site}/wine-tours`,
      };
    }

    case "itinerary": {
      const recap = pickRecap(payload, [
        ["preferred_date", "Preferred date"],
        ["party_size", "Group size"],
        ["start_time", "Start time"],
        ["itinerary", "Stops"],
        ["planner_url", "Your plan link"],
      ]);
      return {
        subject: "Your Traverse City wine day plan is saved",
        headline: "Plan emailed",
        greeting: hi,
        intro:
          "Thanks — we've received your itinerary so you (and we) can find it again. This is a copy of what you asked us to email, not a reserved tour.",
        recap,
        next: "If you'd like a driver quote for this route, reply to this email or use Get a driver on the planner. We usually respond within 1–2 business days.",
        ctaLabel: "Open your plan",
        ctaUrl: absoluteUrl(payload.planner_url, site) || `${site}/plan-your-day`,
      };
    }

    case "gift_inquiry": {
      const recap = pickRecap(payload, [
        ["recipient_name", "Recipient"],
        ["party_size", "Group size"],
        ["preferred_area", "Preferred area"],
        ["timing_window", "Timing"],
        ["notes", "Notes"],
      ]);
      return {
        subject: "We got your gift wine tour inquiry",
        headline: "Gift inquiry received",
        greeting: hi,
        intro:
          "Thanks for thinking of a Traverse City wine tour as a gift. We've received your details and will follow up with ideas — not a final package or price yet.",
        recap,
        next: "Expect a reply within 1–2 business days. Options depend on dates, group size, and operator availability.",
        ctaLabel: "Gift a wine tour",
        ctaUrl: `${site}/gift-a-wine-tour`,
      };
    }

    case "event_submission": {
      const recap = pickRecap(payload, [
        ["event_title", "Event"],
        ["venue", "Venue"],
        ["event_start", "Starts"],
        ["event_end", "Ends"],
        ["price", "Price"],
        ["event_url", "Event URL"],
      ]);
      return {
        subject: "We received your event submission",
        headline: "Event under review",
        greeting: hi,
        intro:
          "Thanks for submitting an event. It's in our review queue and is not published yet — we only list dated wine-country events after a quick check.",
        recap,
        next: "If we need a clarification we'll reply to this address. Typical review is within a few business days.",
        ctaLabel: "See the events calendar",
        ctaUrl: `${site}/events`,
      };
    }

    case "bach_kit": {
      const recap = pickRecap(payload, [
        ["bride_name", "Bride / guest of honor"],
        ["weekend", "Weekend"],
        ["group_size", "Group size"],
        ["vibe", "Vibe"],
      ]);
      return {
        subject: "We got your bachelorette planning request",
        headline: "Planning request received",
        greeting: hi,
        intro:
          "Thanks for requesting the bachelorette planning kit. We've got your notes and will follow up with ideas for a Traverse City wine weekend.",
        recap,
        next: "Expect a reply within 1–2 business days. When you're ready, request free quotes for private transport, group tastings, and lodging for your weekend.",
        ctaLabel: "Get weekend quotes",
        ctaUrl: `${site}/bachelorette#bach-quote`,
      };
    }

    case "bach_quote": {
      const recap = pickRecap(payload, [
        ["bride_name", "Bride / guest of honor"],
        ["weekend", "Weekend"],
        ["preferred_date", "Preferred dates"],
        ["group_size", "Group size"],
        ["pickup_area", "Pickup / notes"],
        ["quote_needs", "Quotes requested"],
        ["need_transport", "Transport"],
        ["need_tastings", "Tastings"],
        ["need_lodging", "Lodging"],
        ["phone", "Phone"],
        ["notes", "Notes"],
        ["message", "Message"],
      ]);
      return {
        subject: "We got your bachelorette weekend quote request",
        headline: "Quote request received",
        greeting: hi,
        intro:
          "Thanks for requesting quotes for your Traverse City bachelorette weekend. We've received your details and will follow up with options — this is a confirmation, not a booking.",
        recap,
        next: "Expect a reply within 1–2 business days. Availability depends on your dates, group size, and what you need quoted.",
        ctaLabel: "Bachelorette planning hub",
        ctaUrl: `${site}/bachelorette`,
      };
    }

    case "wedding_corporate": {
      const recap = pickRecap(payload, [
        ["event_type", "Event type"],
        ["preferred_date", "Preferred date"],
        ["party_size", "Group size"],
        ["pickup_area", "Pickup area"],
        ["vehicle_preference", "Vehicle preference"],
        ["company", "Company / party"],
        ["phone", "Phone"],
        ["notes", "Notes"],
        ["message", "Message"],
      ]);
      return {
        subject: "We got your wedding / corporate tour request",
        headline: "Group transport request received",
        greeting: hi,
        intro:
          "Thanks for asking about wedding or corporate wine-tour transport in Traverse City. We've got your request and will follow up with vehicle options — not a final quote yet.",
        recap,
        next: "Expect a reply within 1–2 business days. Charter pricing depends on date, headcount, and route.",
        ctaLabel: "Wedding & corporate tours",
        ctaUrl: `${site}/wedding-corporate-tours`,
      };
    }

    case "lodging": {
      const isWeekend = String(payload.intent || "").trim() === "wine_weekend";
      const myDayLine = String(payload.itinerary || "").trim()
        ? "itinerary"
        : "itinerary_stops";
      const recap = pickRecap(
        payload,
        isWeekend
          ? [
              ["property_name", "Preferred stay"],
              ["location", "Area"],
              ["preferred_date", "Dates"],
              ["party_size", "Group size"],
              [myDayLine, "My Day stops"],
              ["planner_url", "Plan link"],
              ["notes", "Notes"],
            ]
          : [
              ["property_name", "Property"],
              ["property_type", "Type"],
              ["location", "Location"],
              ["tier", "Tier"],
              ["website", "Website"],
              ["notes", "Notes"],
            ]
      );
      if (isWeekend) {
        return {
          subject: "We received your wine weekend request",
          headline: "Wine weekend request received",
          greeting: hi,
          intro:
            "Thanks for asking for help planning a Traverse City wine weekend. We've got your preferred stay and any My Day stops you saved.",
          recap,
          next: "Expect a reply within 1–2 business days with lodging and tasting-day ideas. Book rooms directly on each property's official site.",
          ctaLabel: "Where to stay",
          ctaUrl: `${site}/where-to-stay`,
        };
      }
      return {
        subject: "We received your lodging listing request",
        headline: "Listing request received",
        greeting: hi,
        intro:
          "Thanks for asking to be listed. We've received your property details and will review them — this is not an automatic approval.",
        recap,
        next: "We'll follow up within a few business days if we need more info or when review is complete.",
        ctaLabel: "Where to stay",
        ctaUrl: `${site}/where-to-stay`,
      };
    }

    case "advertise": {
      const recap = pickRecap(payload, [
        ["company", "Company"],
        ["budget", "Budget"],
        ["message", "Message"],
      ]);
      return {
        subject: "We got your advertising inquiry",
        headline: "Inquiry received",
        greeting: hi,
        intro:
          "Thanks for your interest in advertising on Traverse City Wine Tour. We've received your note and will follow up with options.",
        recap,
        next: "Expect a reply within 1–2 business days. Placement and pricing depend on inventory and timing.",
        ctaLabel: "Advertising info",
        ctaUrl: `${site}/advertise`,
      };
    }

    case "contact": {
      const recap = pickRecap(payload, [
        ["topic", "Topic"],
        ["business_name", "Business"],
        ["website", "Website"],
        ["message", "Message"],
      ]);
      return {
        subject: "We got your message",
        headline: "Message received",
        greeting: hi,
        intro:
          "Thanks for contacting Traverse City Wine Tour. We've received your message and will get back to you.",
        recap,
        next: "We usually reply within 1–2 business days.",
        ctaLabel: "Back to the site",
        ctaUrl: `${site}/contact`,
      };
    }

    case "operator_listing": {
      const recap = pickRecap(payload, [
        ["company", "Company"],
        ["request_type", "Request"],
        ["phone", "Phone"],
        ["company_slug", "Listing"],
        ["message", "Message"],
      ]);
      const listingPath = payload.company_slug
        ? `${site}/tour-companies/${String(payload.company_slug).trim()}/`
        : `${site}/tour-companies/`;
      return {
        subject: "We got your tour company listing request",
        headline: "Listing request received",
        greeting: hi,
        intro:
          "Thanks for reaching out about your Traverse City wine tour company listing. We've received your claim, correction, or featured-placement request — nothing auto-publishes.",
        recap,
        next: "We'll review manually and follow up within 1–2 business days.",
        ctaLabel: "View listing directory",
        ctaUrl: listingPath,
      };
    }

    default:
      return null;
  }
}

function pickRecap(payload, fields) {
  const lines = [];
  for (const [key, label] of fields) {
    const value = payload[key];
    if (value == null || String(value).trim() === "") continue;
    const trimmed = String(value).trim();
    // Keep recap lines short in email bodies.
    const shown = trimmed.length > 280 ? `${trimmed.slice(0, 277)}…` : trimmed;
    lines.push(`${label}: ${shown}`);
  }
  return lines;
}

function greetingName(name) {
  const raw = String(name || "")
    .trim()
    .split(/\s+/)[0];
  if (!raw || raw.length > 40) return "";
  // Avoid injecting odd characters into "Hi X,"
  if (!/^[A-Za-z][A-Za-z'’.-]*$/.test(raw)) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function absoluteUrl(value, site) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/")) return `${site}${raw}`;
  return "";
}

function siteOrigin(env, requestOrigin) {
  const configured = (env?.PUBLIC_SITE_URL || "").trim();
  if (configured) return configured.replace(/\/$/, "");
  if (requestOrigin) {
    try {
      const { hostname, origin } = new URL(requestOrigin);
      if (hostname === "localhost" || hostname === "127.0.0.1") return origin;
      if (hostname === "traversecitywinetour.com" || hostname.endsWith(".traversecitywinetour.com")) {
        return "https://traversecitywinetour.com";
      }
    } catch {
      /* fall through */
    }
  }
  return DEFAULT_SITE;
}

/** Extra guard beyond the lead parser — never email clearly bogus addresses. */
export function looksInvalidEmail(email) {
  const e = String(email || "")
    .trim()
    .toLowerCase();
  if (!e) return true;
  if (e.includes("..") || e.includes(" ")) return true;
  if (e.startsWith(".") || e.endsWith(".")) return true;
  const domain = e.split("@")[1] || "";
  if (!domain.includes(".") || domain.endsWith(".")) return true;
  const tld = domain.split(".").pop() || "";
  return tld.length < 2;
}
