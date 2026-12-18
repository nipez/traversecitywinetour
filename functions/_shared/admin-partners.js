/**
 * Validation helpers for /api/admin/partners create + update.
 * Keeps partner PII out of logs — callers must never console.log emails.
 */
import { ROUTABLE_LEAD_TYPES } from "./partner-routing.js";

export const PARTNER_TIERS = new Set(["pilot", "preferred", "exclusive"]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME = 120;
const MAX_EMAIL = 254;
const MAX_SLUG = 80;

/**
 * Normalize a display name or raw slug into a URL-safe unique slug token.
 */
export function normalizePartnerSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, MAX_SLUG);
}

/**
 * Parse lead_types from array or comma/pipe string. Returns sorted unique
 * values limited to ROUTABLE_LEAD_TYPES, or an error.
 */
export function parsePartnerLeadTypes(raw) {
  let parts;
  if (Array.isArray(raw)) {
    parts = raw.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean);
  } else if (raw == null || raw === "") {
    parts = [...ROUTABLE_LEAD_TYPES];
  } else {
    parts = String(raw)
      .split(/[,|]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  }

  if (!parts.length) {
    return { error: "At least one lead type is required", status: 400 };
  }

  const unique = [];
  const seen = new Set();
  for (const type of parts) {
    if (!ROUTABLE_LEAD_TYPES.has(type)) {
      return {
        error: `Unsupported lead type: ${type}`,
        status: 400,
      };
    }
    if (seen.has(type)) continue;
    seen.add(type);
    unique.push(type);
  }

  return { lead_types: unique.join(",") };
}

function cleanText(value, max) {
  return String(value == null ? "" : value)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function parseActive(raw, { required }) {
  if (raw === undefined || raw === null || raw === "") {
    if (required) return { error: "active is required", status: 400 };
    return { active: 0 };
  }
  if (raw === true || raw === 1 || raw === "1") return { active: 1 };
  if (raw === false || raw === 0 || raw === "0") return { active: 0 };
  return { error: "active must be 0 or 1", status: 400 };
}

/**
 * Validate a POST body for creating a partner.
 * Defaults: active=0 (paused), tier=pilot, lead_types=all routable types.
 * Slug is derived from name when omitted.
 */
export function parsePartnerCreate(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Invalid JSON body", status: 400 };
  }

  const name = cleanText(raw.name, MAX_NAME);
  if (!name) {
    return { error: "Partner name is required", status: 400 };
  }

  const slugSource = raw.slug != null && String(raw.slug).trim() !== "" ? raw.slug : name;
  const slug = normalizePartnerSlug(slugSource);
  if (!slug) {
    return { error: "Partner slug is required", status: 400 };
  }

  const email = cleanText(raw.email, MAX_EMAIL).toLowerCase();
  if (!email || !EMAIL_RE.test(email)) {
    return { error: "A valid partner email is required", status: 400 };
  }

  const tier = cleanText(raw.tier || "pilot", 32).toLowerCase();
  if (!PARTNER_TIERS.has(tier)) {
    return { error: "tier must be pilot, preferred, or exclusive", status: 400 };
  }

  const types = parsePartnerLeadTypes(raw.lead_types);
  if (types.error) return types;

  const activeParsed = parseActive(raw.active, { required: false });
  if (activeParsed.error) return activeParsed;

  return {
    partner: {
      name,
      slug,
      email,
      tier,
      lead_types: types.lead_types,
      active: activeParsed.active,
    },
  };
}

/**
 * Validate a PATCH body. Requires id; at least one updatable field.
 * Slug is intentionally not editable (stable routing key).
 */
export function parsePartnerUpdate(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Invalid JSON body", status: 400 };
  }

  const id = cleanText(raw.id, 64);
  if (!id) {
    return { error: "Partner id is required", status: 400 };
  }

  const patch = { id };
  let hasField = false;

  if (Object.prototype.hasOwnProperty.call(raw, "name")) {
    const name = cleanText(raw.name, MAX_NAME);
    if (!name) return { error: "Partner name cannot be empty", status: 400 };
    patch.name = name;
    hasField = true;
  }

  if (Object.prototype.hasOwnProperty.call(raw, "email")) {
    const email = cleanText(raw.email, MAX_EMAIL).toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      return { error: "A valid partner email is required", status: 400 };
    }
    patch.email = email;
    hasField = true;
  }

  if (Object.prototype.hasOwnProperty.call(raw, "tier")) {
    const tier = cleanText(raw.tier, 32).toLowerCase();
    if (!PARTNER_TIERS.has(tier)) {
      return { error: "tier must be pilot, preferred, or exclusive", status: 400 };
    }
    patch.tier = tier;
    hasField = true;
  }

  if (Object.prototype.hasOwnProperty.call(raw, "lead_types")) {
    const types = parsePartnerLeadTypes(raw.lead_types);
    if (types.error) return types;
    patch.lead_types = types.lead_types;
    hasField = true;
  }

  if (Object.prototype.hasOwnProperty.call(raw, "active")) {
    const activeParsed = parseActive(raw.active, { required: true });
    if (activeParsed.error) return activeParsed;
    patch.active = activeParsed.active;
    hasField = true;
  }

  if (!hasField) {
    return { error: "No partner fields to update", status: 400 };
  }

  return { patch };
}
