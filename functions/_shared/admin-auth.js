import { timingSafeEqual } from "./leads.js";

/**
 * Extract a bearer token from Authorization (Bearer …) or raw header value.
 * @param {Request} request
 */
export function bearerToken(request) {
  const header = request.headers.get("Authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : header;
}

/**
 * Admin UI / leads API auth — requires ADMIN_TOKEN.
 * @param {Request} request
 * @param {object} env
 */
export function authorizeAdmin(request, env) {
  const expected = (env.ADMIN_TOKEN || "").trim();
  if (!expected) return false;
  return timingSafeEqual(bearerToken(request), expected);
}

/**
 * Digest cron auth — DIGEST_TOKEN if set, otherwise ADMIN_TOKEN.
 * Accepts either when both are configured so ops can rotate independently.
 * @param {Request} request
 * @param {object} env
 */
export function authorizeDigest(request, env) {
  const token = bearerToken(request);
  const digest = (env.DIGEST_TOKEN || "").trim();
  const admin = (env.ADMIN_TOKEN || "").trim();
  if (digest && timingSafeEqual(token, digest)) return true;
  if (admin && timingSafeEqual(token, admin)) return true;
  return false;
}
