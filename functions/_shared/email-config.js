/**
 * Shared lead-email configuration (Resend From / Reply-To / alert recipient).
 * Non-secret helpers only — never expose RESEND_API_KEY.
 *
 * Preferred env vars:
 *   LEADS_FROM_EMAIL  — Resend From (must be a verified domain)
 *   LEADS_REPLY_TO    — Reply-To on customer confirmations
 *   LEAD_ALERT_TO     — Operator / digest inbox
 *
 * Legacy aliases (still honored):
 *   NOTIFY_FROM_EMAIL → LEADS_FROM_EMAIL
 *   NOTIFY_EMAIL      → LEAD_ALERT_TO (and LEADS_REPLY_TO if LEADS_REPLY_TO unset)
 */

export const DEFAULT_FROM =
  "Traverse City Wine Tour <hello@traversecitywinetour.com>";
export const DEFAULT_REPLY_TO = "nick@solutionstud.io";
export const DEFAULT_ALERT_TO = "nick@solutionstud.io";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidEmail(value) {
  const email = String(value || "")
    .trim()
    .toLowerCase();
  if (!email || !EMAIL_RE.test(email)) return false;
  if (email.includes("..") || email.includes(" ")) return false;
  if (email.startsWith(".") || email.endsWith(".")) return false;
  const domain = email.split("@")[1] || "";
  if (!domain.includes(".") || domain.endsWith(".")) return false;
  const tld = domain.split(".").pop() || "";
  return tld.length >= 2;
}

/**
 * @param {object} env
 * @returns {string}
 */
export function resolveLeadsFrom(env) {
  return (
    firstNonEmpty(env?.LEADS_FROM_EMAIL, env?.NOTIFY_FROM_EMAIL) || DEFAULT_FROM
  );
}

/**
 * Reply-To for customer confirmations (and digests).
 * @param {object} env
 * @returns {string}
 */
export function resolveLeadsReplyTo(env) {
  return (
    firstNonEmpty(env?.LEADS_REPLY_TO, env?.NOTIFY_EMAIL) || DEFAULT_REPLY_TO
  );
}

/**
 * Operator / digest recipient.
 * @param {object} env
 * @returns {string}
 */
export function resolveLeadAlertTo(env) {
  return (
    firstNonEmpty(env?.LEAD_ALERT_TO, env?.NOTIFY_EMAIL) || DEFAULT_ALERT_TO
  );
}

/**
 * Non-secret email setup snapshot for /admin/leads.
 * Never includes API keys or other secrets.
 * @param {object} env
 * @param {{ last_send_error?: string|null }} [extras]
 */
export function emailSetupStatus(env, extras = {}) {
  return {
    resend_configured: Boolean(String(env?.RESEND_API_KEY || "").trim()),
    from: resolveLeadsFrom(env),
    reply_to: resolveLeadsReplyTo(env),
    alert_to: resolveLeadAlertTo(env),
    last_send_error: extras.last_send_error ?? null,
  };
}

/**
 * Best-effort: find a recent delivery failure for the admin indicator.
 * Uses existing notify/confirm status columns only — no secrets.
 * @param {D1Database|undefined|null} db
 * @returns {Promise<string|null>}
 */
export async function latestLeadEmailError(db) {
  if (!db || typeof db.prepare !== "function") return null;
  try {
    const row = await db
      .prepare(
        `SELECT id, notify_status, confirm_status, created_at
         FROM leads
         WHERE notify_status IN ('email_failed', 'error', 'unconfigured', 'webhook_failed')
            OR confirm_status = 'failed'
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .first();
    if (!row) return null;
    const parts = [];
    if (
      row.notify_status &&
      ["email_failed", "error", "unconfigured", "webhook_failed"].includes(
        row.notify_status
      )
    ) {
      parts.push(`notify ${row.notify_status}`);
    }
    if (row.confirm_status === "failed") {
      parts.push("confirm failed");
    }
    if (!parts.length) return null;
    const when = row.created_at ? ` · ${row.created_at}` : "";
    return `${parts.join("; ")} (lead ${String(row.id).slice(0, 8)}…)${when}`;
  } catch (err) {
    console.error("latestLeadEmailError failed", err);
    return null;
  }
}

function firstNonEmpty(...values) {
  for (const value of values) {
    const trimmed = String(value || "").trim();
    if (trimmed) return trimmed;
  }
  return "";
}
