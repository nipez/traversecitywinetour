import { LEAD_TYPES } from "./leads.js";

/** Pipeline statuses editable from /admin/leads. */
export const LEAD_STATUSES = new Set([
  "new",
  "contacted",
  "quoted",
  "won",
  "lost",
  "spam",
]);

export const LEAD_TYPE_LABELS = {
  newsletter: "Newsletter",
  lodging: "Lodging",
  bach_kit: "Bach kit",
  advertise: "Advertise",
  contact: "Contact",
  tour: "Tour",
  itinerary: "Itinerary",
  event_submission: "Event submission",
  gift_inquiry: "Gift inquiry",
  operator_listing: "Operator listing",
};

export const LEAD_STATUS_LABELS = {
  new: "New",
  contacted: "Contacted",
  quoted: "Quoted",
  won: "Won",
  lost: "Lost",
  spam: "Spam",
};

const MAX_NOTES = 2_000;
const MAX_SEARCH = 120;

/**
 * Parse list/filter query params for the admin leads API.
 * @param {URLSearchParams} params
 */
export function parseAdminLeadFilters(params) {
  const type = (params.get("type") || "").trim();
  const status = (params.get("status") || "").trim();
  const q = (params.get("q") || "").trim().slice(0, MAX_SEARCH);
  const from = normalizeDateBound(params.get("from"), false);
  const to = normalizeDateBound(params.get("to"), true);
  const limit = clampInt(params.get("limit"), 50, 1, 500);
  const offset = clampInt(params.get("offset"), 0, 0, 50_000);
  const id = (params.get("id") || "").trim();
  const format = (params.get("format") || "").trim().toLowerCase();

  const errors = [];
  if (type && !LEAD_TYPES.has(type)) errors.push("Unknown lead type");
  if (status && !LEAD_STATUSES.has(status)) errors.push("Unknown status");
  if (params.get("from") && !from) errors.push("Invalid from date");
  if (params.get("to") && !to) errors.push("Invalid to date");
  if (from && to && from > to) errors.push("from must be on or before to");

  return {
    filters: { type, status, q, from, to, limit, offset, id, format },
    error: errors[0] || null,
  };
}

/**
 * Build WHERE clause + binds for filtered lead queries.
 * @param {{ type?: string, status?: string, q?: string, from?: string|null, to?: string|null, id?: string }} filters
 */
export function buildLeadWhere(filters) {
  const conditions = [];
  const binds = [];

  if (filters.id) {
    conditions.push("id = ?");
    binds.push(filters.id);
  }
  if (filters.type && LEAD_TYPES.has(filters.type)) {
    conditions.push("type = ?");
    binds.push(filters.type);
  }
  if (filters.status && LEAD_STATUSES.has(filters.status)) {
    conditions.push("status = ?");
    binds.push(filters.status);
  }
  if (filters.from) {
    conditions.push("created_at >= ?");
    binds.push(filters.from);
  }
  if (filters.to) {
    conditions.push("created_at <= ?");
    binds.push(filters.to);
  }
  if (filters.q) {
    // Strip LIKE wildcards from user input so %/_ can't broaden the match.
    const term = filters.q.replace(/[%_]/g, "").trim();
    if (term) {
      conditions.push("(email LIKE ? OR IFNULL(name, '') LIKE ?)");
      const like = `%${term}%`;
      binds.push(like, like);
    }
  }

  return {
    where: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
    binds,
  };
}

/**
 * Validate PATCH body for status / private notes updates.
 * @param {unknown} raw
 */
export function parseLeadUpdate(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Invalid JSON", status: 400 };
  }

  const id = String(raw.id || "").trim();
  if (!id) {
    return { error: "Lead id is required", status: 400 };
  }

  const hasStatus = Object.prototype.hasOwnProperty.call(raw, "status");
  const hasNotes = Object.prototype.hasOwnProperty.call(raw, "notes");
  if (!hasStatus && !hasNotes) {
    return { error: "Provide status and/or notes", status: 400 };
  }

  const patch = { id };
  if (hasStatus) {
    const status = String(raw.status || "").trim();
    if (!LEAD_STATUSES.has(status)) {
      return { error: "Unknown status", status: 400 };
    }
    patch.status = status;
  }
  if (hasNotes) {
    if (raw.notes != null && typeof raw.notes !== "string") {
      return { error: "Notes must be a string", status: 400 };
    }
    const notes = String(raw.notes ?? "")
      .replace(/\r\n/g, "\n")
      .trim()
      .slice(0, MAX_NOTES);
    patch.notes = notes || null;
  }

  return { patch };
}

/**
 * Flatten a lead row (with parsed payload) into CSV-friendly columns.
 * @param {object} lead
 */
export function flattenLeadForCsv(lead) {
  const payload = lead.payload && typeof lead.payload === "object" ? lead.payload : {};
  const payloadPairs = Object.entries(payload)
    .filter(([, v]) => v != null && String(v).trim() !== "")
    .map(([k, v]) => `${k}: ${v}`)
    .join(" | ");

  return {
    id: lead.id || "",
    created_at: lead.created_at || "",
    type: lead.type || "",
    status: lead.status || "",
    email: lead.email || "",
    name: lead.name || "",
    source_page: lead.source_page || "",
    utm_source: lead.utm_source || "",
    utm_medium: lead.utm_medium || "",
    utm_campaign: lead.utm_campaign || "",
    notes: lead.notes || "",
    notified_at: lead.notified_at || "",
    notify_status: lead.notify_status || "",
    confirmed_at: lead.confirmed_at || "",
    confirm_status: lead.confirm_status || "",
    updated_at: lead.updated_at || "",
    payload: payloadPairs,
  };
}

const CSV_COLUMNS = [
  "id",
  "created_at",
  "type",
  "status",
  "email",
  "name",
  "source_page",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "notes",
  "notified_at",
  "notify_status",
  "confirmed_at",
  "confirm_status",
  "updated_at",
  "payload",
];

/**
 * @param {object[]} leads
 * @returns {string}
 */
export function leadsToCsv(leads) {
  const lines = [CSV_COLUMNS.join(",")];
  for (const lead of leads) {
    const row = flattenLeadForCsv(lead);
    lines.push(CSV_COLUMNS.map((col) => csvEscape(row[col])).join(","));
  }
  return lines.join("\n") + "\n";
}

/**
 * Human-readable field labels for the detail panel.
 */
export const PAYLOAD_FIELD_LABELS = {
  topic: "Topic",
  message: "Message",
  business_name: "Business name",
  website: "Website",
  subject: "Subject",
  operator: "Operator",
  interest: "Interest",
  winery: "Winery",
  winery_slug: "Winery slug",
  venue: "Venue",
  venue_slug: "Venue slug",
  venue_type: "Venue type",
  event_title: "Event title",
  event_start: "Event start",
  event_end: "Event end",
  event_url: "Event URL",
  price: "Price",
  event_details: "Event details",
  recipient_name: "Recipient",
  party_size: "Party size",
  preferred_area: "Preferred area",
  timing_window: "Timing",
  notes: "Form notes",
  preferred_date: "Preferred date",
  phone: "Phone",
  start_time: "Start time",
  itinerary: "Itinerary",
  itinerary_stops: "Stop slugs",
  planner_url: "Plan link",
  newsletter_opt_in: "Newsletter opt-in",
  transport_type: "Transport",
  duration_hours: "Duration (hours)",
  winery_stops: "Winery stops",
  area: "Area",
  estimate_total: "Estimate total",
  estimate_per_person: "Estimate / person",
  estimate_breakdown: "Estimate breakdown",
  property_name: "Property name",
  property_type: "Property type",
  location: "Location",
  intent: "Intent",
  lead_source: "Lead source",
  tier: "Tier",
  bride_name: "Bride name",
  weekend: "Weekend",
  group_size: "Group size",
  vibe: "Vibe",
  company: "Company",
  company_slug: "Company slug",
  request_type: "Request type",
  budget: "Budget",
};

const PREFERRED_PAYLOAD_ORDER = [
  "topic",
  "message",
  "business_name",
  "website",
  "subject",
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
  "party_size",
  "preferred_area",
  "timing_window",
  "notes",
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
  "intent",
  "lead_source",
  "property_name",
  "property_type",
  "location",
  "tier",
  "bride_name",
  "weekend",
  "group_size",
  "vibe",
  "company",
  "company_slug",
  "request_type",
  "budget",
];

/**
 * Ordered key/label/value rows for the detail view.
 * @param {object} payload
 * @returns {{ key: string, label: string, value: string }[]}
 */
export function formatPayloadFields(payload) {
  if (!payload || typeof payload !== "object") return [];
  const seen = new Set();
  const rows = [];
  for (const key of PREFERRED_PAYLOAD_ORDER) {
    if (payload[key] == null || String(payload[key]).trim() === "") continue;
    rows.push({
      key,
      label: PAYLOAD_FIELD_LABELS[key] || key,
      value: String(payload[key]),
    });
    seen.add(key);
  }
  for (const [key, value] of Object.entries(payload)) {
    if (seen.has(key) || value == null || String(value).trim() === "") continue;
    rows.push({
      key,
      label: PAYLOAD_FIELD_LABELS[key] || key,
      value: String(value),
    });
  }
  return rows;
}

/**
 * Roll type/status counts into a stable summary object.
 * @param {{ type: string, status: string, count: number }[]} rows
 */
export function summarizeCounts(rows) {
  const byType = {};
  const byStatus = {};
  let total = 0;
  for (const row of rows || []) {
    const n = Number(row.count) || 0;
    total += n;
    if (row.type) byType[row.type] = (byType[row.type] || 0) + n;
    if (row.status) byStatus[row.status] = (byStatus[row.status] || 0) + n;
  }
  return { total, byType, byStatus };
}

function normalizeDateBound(value, endOfDay) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  // Accept YYYY-MM-DD or full ISO.
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return endOfDay ? `${raw}T23:59:59.999Z` : `${raw}T00:00:00.000Z`;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function csvEscape(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
