export const LEAD_TYPES = new Set([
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

export const OPERATOR_LISTING_REQUEST_TYPES = new Set([
  "Claim this listing",
  "Correct listing info",
  "Featured placement",
  "Preferred Lead Partner",
]);

/** Obvious directory-catalog spam markers (domains / fake phones). */
export const DIRECTORY_SPAM_MARKERS = [
  "tourist-network.com",
  "touristsun.com",
  "touristsector.com",
];

/** Digit-normalized fake phones used by directory-catalog spam. */
export const DIRECTORY_SPAM_PHONES = new Set([
  "1000000000",
  "0000000000",
]);

function normalizePhoneDigits(value) {
  return String(value || "").replace(/\D+/g, "");
}

export function isDirectorySpamPhone(value) {
  const digits = normalizePhoneDigits(value);
  if (!digits) return false;
  if (DIRECTORY_SPAM_PHONES.has(digits)) return true;
  // US-style leading country code: 1-000-000-0000 → 10000000000 → 0000000000
  if (
    digits.length === 11 &&
    digits.startsWith("1") &&
    DIRECTORY_SPAM_PHONES.has(digits.slice(1))
  ) {
    return true;
  }
  return false;
}

export function looksLikeDirectorySpam(raw) {
  if (!raw || typeof raw !== "object") return false;
  const chunks = [];
  const push = (value) => {
    if (value == null) return;
    chunks.push(String(value));
  };
  push(raw.email);
  push(raw.name);
  push(raw.hp);
  push(raw.company_url);
  const payload =
    raw.payload && typeof raw.payload === "object" && !Array.isArray(raw.payload)
      ? raw.payload
      : raw;
  for (const key of [
    "message",
    "notes",
    "company",
    "website",
    "business_name",
    "property_name",
  ]) {
    push(payload[key]);
    push(raw[key]);
  }
  const haystack = chunks.join(" ").toLowerCase();
  if (DIRECTORY_SPAM_MARKERS.some((marker) => haystack.includes(marker))) {
    return true;
  }
  if (isDirectorySpamPhone(payload.phone ?? raw.phone)) return true;
  return false;
}

export const PAYLOAD_FIELDS = {
  newsletter: [],
  // intent=wine_weekend is the visitor "Plan a wine weekend" CTA on
  // /where-to-stay; listing requests omit intent (or use listing).
  lodging: [
    "property_name",
    "website",
    "property_type",
    "location",
    "tier",
    "notes",
    "intent",
    // stay_finder tags wine-weekend leads from /where-to-stay finder CTA
    "lead_source",
    "preferred_date",
    "party_size",
    "itinerary",
    "itinerary_stops",
    "planner_url",
  ],
  bach_kit: ["bride_name", "weekend", "group_size", "vibe"],
  // Bachelorette weekend quotes — transport, tastings, lodging.
  bach_quote: [
    "bride_name",
    "weekend",
    "preferred_date",
    "group_size",
    "phone",
    "pickup_area",
    "need_transport",
    "need_tastings",
    "need_lodging",
    "quote_needs",
    "notes",
    "message",
  ],
  // Wedding shuttle / rehearsal / corporate charter quotes.
  wedding_corporate: [
    "event_type",
    "preferred_date",
    "party_size",
    "phone",
    "pickup_area",
    "vehicle_preference",
    "company",
    "notes",
    "message",
  ],
  advertise: ["company", "budget", "message", "venue_slug"],
  // topic + message required; business_name/website for listing requests;
  // subject kept for backward compatibility with older clients.
  contact: ["topic", "subject", "message", "business_name", "website"],
  // Tour-company profile claim / correction / featured placement.
  operator_listing: ["company", "company_slug", "phone", "request_type", "message"],
  // itinerary / start_time / planner_url / phone are used by the
  // plan-your-day "Get a driver" quote form; winery / winery_slug are
  // used by winery-page tour quote CTAs; venue / venue_slug /
  // venue_type cover brewery & cidery pages; interest pre-fills
  // wine-tour-guides context; operator/message remain wine-tours fields.
  tour: [
    "operator",
    "party_size",
    "preferred_date",
    "phone",
    "start_time",
    "itinerary",
    "itinerary_stops",
    "planner_url",
    "winery",
    "winery_slug",
    "venue",
    "venue_slug",
    "venue_type",
    "interest",
    "message",
    // Cost estimator (js/tour-cost-estimator.js) → quote lead details
    "transport_type",
    "duration_hours",
    "winery_stops",
    "area",
    "estimate_total",
    "estimate_per_person",
    "estimate_breakdown",
  ],
  // plan-your-day "Email me this plan" — shareable URL + optional
  // group size/date. newsletter_opt_in is opt-in only (never default).
  itinerary: [
    "party_size",
    "preferred_date",
    "start_time",
    "itinerary",
    "itinerary_stops",
    "planner_url",
    "newsletter_opt_in",
  ],
  // /events "Submit your event" — Nick reviews; never auto-published.
  event_submission: [
    "venue",
    "venue_type",
    "event_title",
    "event_start",
    "event_end",
    "event_url",
    "price",
    "event_details",
  ],
  // /gift-a-wine-tour "Get a gift quote" — holiday gift planning inquiry.
  gift_inquiry: [
    "recipient_name",
    "party_size",
    "preferred_area",
    "timing_window",
    "notes",
  ],
};

export const CONTACT_TOPICS = new Set([
  "General question",
  "Winery / brewery / cidery listing",
  "Advertising / partnership",
  "Site correction / feedback",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BODY = 12_288;
const MAX_EMAIL = 254;
const MAX_NAME = 120;
const MAX_FIELD = 500;
const MAX_NOTES = 2_000;
const MAX_SOURCE = 500;

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  const len = Math.max(left.length, right.length);
  let diff = left.length === right.length ? 0 : 1;
  for (let i = 0; i < len; i += 1) {
    diff |= (left[i] || 0) ^ (right[i] || 0);
  }
  return diff === 0;
}

export function isAllowedOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  const { origin: requestOrigin } = new URL(request.url);
  if (origin === requestOrigin) return true;
  try {
    const parsed = new URL(origin);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function clientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("True-Client-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function hashIp(ip) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function cleanText(value, max, { preserveNewlines = false } = {}) {
  if (value == null) return "";
  const raw = String(value);
  const normalized = preserveNewlines
    ? raw
        .replace(/\r\n/g, "\n")
        .replace(/[^\S\n]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : raw.replace(/\s+/g, " ").trim();
  return normalized.slice(0, max);
}

export function parseLeadBody(text) {
  if (text.length > MAX_BODY) {
    return { error: "Payload too large", status: 413 };
  }

  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "Invalid JSON", status: 400 };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Invalid JSON", status: 400 };
  }

  // Honeypot: treat as success without storing. Do not use "website" —
  // the lodging form collects a real booking URL under that name.
  if (cleanText(raw.hp, 80) || cleanText(raw.company_url, 80)) {
    return { honeypot: true };
  }

  // Silent-drop obvious directory-catalog spam (same UX as honeypot).
  if (looksLikeDirectorySpam(raw)) {
    return { honeypot: true };
  }

  const type = cleanText(raw.type, 40);
  if (!LEAD_TYPES.has(type)) {
    return { error: "Unknown lead type", status: 400 };
  }

  const email = cleanText(raw.email, MAX_EMAIL).toLowerCase();
  if (!email || !EMAIL_RE.test(email)) {
    return { error: "A valid email is required", status: 400 };
  }

  if (raw.consent !== true && raw.consent !== "true" && raw.consent !== "on") {
    return { error: "Consent is required", status: 400 };
  }

  const name = cleanText(raw.name, MAX_NAME);
  if (
    (type === "lodging" ||
      type === "bach_kit" ||
      type === "bach_quote" ||
      type === "advertise" ||
      type === "contact" ||
      type === "tour" ||
      type === "event_submission" ||
      type === "gift_inquiry" ||
      type === "operator_listing" ||
      type === "wedding_corporate") &&
    !name
  ) {
    return { error: "Name is required", status: 400 };
  }

  const payloadIn = raw.payload && typeof raw.payload === "object" && !Array.isArray(raw.payload)
    ? raw.payload
    : raw;
  const payload = {};
  for (const field of PAYLOAD_FIELDS[type] || []) {
    const max =
      field === "notes" ||
      field === "message" ||
      field === "estimate_breakdown" ||
      field === "itinerary" ||
      field === "event_details"
        ? MAX_NOTES
        : MAX_FIELD;
    const value = cleanText(payloadIn[field] ?? raw[field], max, {
      preserveNewlines: field === "itinerary",
    });
    if (value) payload[field] = value;
  }

  if (type === "lodging" && !payload.property_name) {
    return { error: "Property name is required", status: 400 };
  }

  if (type === "contact") {
    if (!payload.topic || !CONTACT_TOPICS.has(payload.topic)) {
      return { error: "Please choose a topic", status: 400 };
    }
    if (!payload.message) {
      return { error: "A message is required", status: 400 };
    }
  }

  if (type === "itinerary") {
    if (!payload.planner_url && !payload.itinerary) {
      return { error: "A plan link or itinerary is required", status: 400 };
    }
  }

  if (type === "event_submission") {
    if (!payload.venue) {
      return { error: "Venue is required", status: 400 };
    }
    if (!payload.event_title) {
      return { error: "Event title is required", status: 400 };
    }
    if (!payload.event_start) {
      return { error: "Event start date is required", status: 400 };
    }
    if (!payload.event_details) {
      return { error: "Event details are required", status: 400 };
    }
  }

  if (type === "gift_inquiry") {
    if (!payload.recipient_name) {
      return { error: "Recipient name is required", status: 400 };
    }
    if (!payload.party_size) {
      return { error: "Group size is required", status: 400 };
    }
  }

  if (type === "bach_quote") {
    if (!payload.group_size) {
      return { error: "Group size is required", status: 400 };
    }
    if (!payload.weekend && !payload.preferred_date) {
      return { error: "Target weekend or dates are required", status: 400 };
    }
    // Normalize checkbox flags into a readable quote_needs list.
    const needs = [];
    if (isTruthyFlag(payload.need_transport)) needs.push("transport");
    if (isTruthyFlag(payload.need_tastings)) needs.push("tastings");
    if (isTruthyFlag(payload.need_lodging)) needs.push("lodging");
    if (needs.length && !payload.quote_needs) {
      payload.quote_needs = needs.join(", ");
    }
  }

  if (type === "wedding_corporate") {
    if (!payload.event_type) {
      return { error: "Event type is required", status: 400 };
    }
    if (!payload.party_size) {
      return { error: "Group size is required", status: 400 };
    }
  }

  if (type === "operator_listing") {
    if (!payload.company) {
      return { error: "Company is required", status: 400 };
    }
    if (!payload.request_type || !OPERATOR_LISTING_REQUEST_TYPES.has(payload.request_type)) {
      return { error: "Please choose a request type", status: 400 };
    }
    if (!payload.message) {
      return { error: "A message is required", status: 400 };
    }
  }

  return {
    lead: {
      type,
      email,
      name: name || null,
      payload,
      source_page: cleanText(raw.source_page, MAX_SOURCE) || null,
      utm_source: cleanText(raw.utm_source, 80) || null,
      utm_medium: cleanText(raw.utm_medium, 80) || null,
      utm_campaign: cleanText(raw.utm_campaign, 80) || null,
    },
  };
}

function isTruthyFlag(value) {
  const v = String(value || "")
    .trim()
    .toLowerCase();
  return v === "true" || v === "1" || v === "on" || v === "yes";
}

export async function enforceRateLimit(db, ipHash, type) {
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await db
    .prepare("SELECT COUNT(*) AS count FROM leads WHERE ip_hash = ? AND created_at >= ?")
    .bind(ipHash, hourAgo)
    .first();

  const limit = type === "newsletter" ? 8 : 12;
  if ((count || 0) >= limit) {
    return { error: "Too many submissions. Please try again later.", status: 429 };
  }
  return { ok: true };
}
