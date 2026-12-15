import { LEAD_TYPE_LABELS } from "./admin-leads.js";
import { escapeHtml } from "./notify.js";

const DEFAULT_SITE = "https://traversecitywinetour.com";

/**
 * Load every lead still in status `new` (oldest first).
 * @param {object} db D1 database
 * @returns {Promise<object[]>}
 */
export async function listNewLeads(db) {
  const result = await db
    .prepare(
      `SELECT id, type, email, name, payload, created_at, status
       FROM leads
       WHERE status = 'new'
       ORDER BY created_at ASC`
    )
    .all();
  return (result.results || []).map((row) => ({
    ...row,
    payload: safeJson(row.payload),
  }));
}

/**
 * Prefer a human "requested date" from the lead payload.
 * @param {object} payload
 */
export function requestedDateFromPayload(payload) {
  if (!payload || typeof payload !== "object") return "";
  for (const key of [
    "preferred_date",
    "weekend",
    "timing_window",
    "event_start",
    "start_time",
  ]) {
    const value = payload[key];
    if (value != null && String(value).trim()) return String(value).trim();
  }
  return "";
}

/**
 * Build Resend subject/text/html for the daily new-lead digest.
 * @param {object[]} leads
 * @param {string} adminUrl
 */
export function formatNewLeadDigest(leads, adminUrl) {
  const count = leads.length;
  const subject =
    count === 1
      ? "Daily digest: 1 new lead still open"
      : `Daily digest: ${count} new leads still open`;

  const lines = [
    `Traverse City Wine Tour — ${count} lead${count === 1 ? "" : "s"} still marked new.`,
    "",
    `Review: ${adminUrl}`,
    "",
  ];

  for (const lead of leads) {
    const label = LEAD_TYPE_LABELS[lead.type] || lead.type || "Lead";
    const requested = requestedDateFromPayload(lead.payload);
    lines.push("—".repeat(36));
    lines.push(`Name: ${lead.name || "(none)"}`);
    lines.push(`Contact: ${lead.email || "(none)"}`);
    lines.push(`Type: ${label} (${lead.type})`);
    lines.push(`Requested date: ${requested || "(none)"}`);
    lines.push(`Created: ${lead.created_at || "(unknown)"}`);
    lines.push(`ID: ${lead.id}`);
    lines.push("");
  }

  lines.push(`Open the pipeline: ${adminUrl}`);

  const text = lines.join("\n");
  const rowsHtml = leads
    .map((lead) => {
      const label = LEAD_TYPE_LABELS[lead.type] || lead.type || "Lead";
      const requested = requestedDateFromPayload(lead.payload);
      return `<tr>
  <td>${escapeHtml(lead.name || "(none)")}</td>
  <td>${escapeHtml(lead.email || "(none)")}</td>
  <td>${escapeHtml(label)}</td>
  <td>${escapeHtml(requested || "(none)")}</td>
  <td>${escapeHtml(lead.created_at || "")}</td>
</tr>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html><body style="font-family:Georgia,serif;color:#3A3330;line-height:1.45">
  <p><strong>Traverse City Wine Tour</strong> — ${count} lead${
    count === 1 ? "" : "s"
  } still marked <em>new</em>.</p>
  <p><a href="${escapeHtml(adminUrl)}">${escapeHtml(adminUrl)}</a></p>
  <table cellpadding="8" cellspacing="0" border="1" style="border-collapse:collapse;font-size:14px">
    <thead>
      <tr>
        <th align="left">Name</th>
        <th align="left">Contact</th>
        <th align="left">Type</th>
        <th align="left">Requested date</th>
        <th align="left">Created</th>
      </tr>
    </thead>
    <tbody>
${rowsHtml}
    </tbody>
  </table>
</body></html>`;

  return {
    kind: "digest",
    subject,
    text,
    html,
  };
}

/**
 * Canonical site origin for digest admin links.
 * @param {object} env
 * @param {string} [requestOrigin]
 */
export function digestSiteOrigin(env, requestOrigin) {
  const fromEnv = (env.PUBLIC_SITE_URL || "").trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (requestOrigin) return String(requestOrigin).replace(/\/$/, "");
  return DEFAULT_SITE;
}

function safeJson(value) {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}
