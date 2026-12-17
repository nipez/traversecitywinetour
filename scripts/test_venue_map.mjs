/**
 * Fail if an active venue (data-*.json listingStatus !== archived) has no
 * /winery-map pin. Historical/archived pages may remain in sitemap.xml without
 * a pin. Style guides (/wineries/riesling, /wineries/sparkling) are excluded.
 *
 * Usage: node scripts/test_venue_map.mjs
 */
import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import vm from "vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const STYLE_GUIDES = new Set(["riesling", "sparkling"]);

function isActive(v) {
  return String(v.listingStatus || "active").toLowerCase() === "active";
}

function loadMapVenues() {
  const code = readFileSync(join(root, "js/venue-map-data.js"), "utf8");
  const sandbox = { window: {}, globalThis: {} };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox);
  const venues = sandbox.window.TCWT_MAP_VENUES || sandbox.TCWT_MAP_VENUES;
  if (!Array.isArray(venues) || !venues.length) {
    throw new Error("TCWT_MAP_VENUES missing or empty");
  }
  return venues;
}

function activeVenueKeys() {
  const keys = new Set();
  const wineries = require(join(root, "data-wineries.json")).wineries;
  const cideries = require(join(root, "data-cideries.json"));
  const breweries = require(join(root, "data-breweries.json"));
  for (const v of wineries) {
    if (!isActive(v)) continue;
    if (STYLE_GUIDES.has(v.slug)) continue;
    keys.add(`winery:${v.slug}`);
  }
  for (const v of cideries) {
    if (!isActive(v)) continue;
    keys.add(`cidery:${v.slug}`);
  }
  for (const v of breweries) {
    if (!isActive(v)) continue;
    keys.add(`brewery:${v.slug}`);
  }
  return keys;
}

function assertPageExists(kind, slug) {
  const folder =
    kind === "winery" ? "wineries" : kind === "cidery" ? "cideries" : "breweries";
  const path = join(root, folder, `${slug}.html`);
  if (!existsSync(path)) {
    throw new Error(`active ${kind} ${slug} is missing page file ${folder}/${slug}.html`);
  }
}

function assertCoords(v) {
  const lat = v.lat;
  const lng = v.lng;
  if (typeof lat !== "number" || typeof lng !== "number" || Number.isNaN(lat) || Number.isNaN(lng)) {
    throw new Error(`${v.slug}: missing lat/lng`);
  }
  if (lat < 44.55 || lat > 45.25 || lng < -86.05 || lng > -85.05) {
    throw new Error(
      `${v.slug}: coordinates (${lat}, ${lng}) outside expected Traverse City region`
    );
  }
}

const venues = loadMapVenues();
const byKey = new Map(venues.map((v) => [`${v.kind}:${v.slug}`, v]));
const required = activeVenueKeys();

const missing = [];
for (const key of required) {
  const [kind, slug] = key.split(":");
  assertPageExists(kind, slug);
  if (!byKey.has(key)) missing.push(key);
}

const extras = [];
for (const key of byKey.keys()) {
  if (!required.has(key)) extras.push(key);
}

const coordErrors = [];
for (const v of venues) {
  try {
    assertCoords(v);
  } catch (err) {
    coordErrors.push(err.message);
  }
}

const counts = { winery: 0, cidery: 0, brewery: 0 };
venues.forEach((v) => {
  counts[v.kind] = (counts[v.kind] || 0) + 1;
});

let failed = false;
if (missing.length) {
  failed = true;
  console.error("Map missing active venues:\n  " + missing.join("\n  "));
}
if (extras.length) {
  failed = true;
  console.error("Map has venues not in active data:\n  " + extras.join("\n  "));
}
if (coordErrors.length) {
  failed = true;
  console.error("Bad coordinates:\n  " + coordErrors.join("\n  "));
}

console.log(
  `venue-map check: ${counts.winery} wineries, ${counts.cidery} cideries, ${counts.brewery} breweries (${venues.length} total active pins)`
);

if (failed) process.exit(1);
console.log("OK — every active venue has a map pin");
