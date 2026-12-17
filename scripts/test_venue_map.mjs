/**
 * Fail if a real venue page in sitemap.xml has no /winery-map pin.
 * Style guides (/wineries/riesling, /wineries/sparkling) are excluded.
 *
 * Usage: node scripts/test_venue_map.mjs
 */
import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import vm from "vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const STYLE_GUIDES = new Set(["riesling", "sparkling"]);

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

function sitemapVenuePaths() {
  const xml = readFileSync(join(root, "sitemap.xml"), "utf8");
  const paths = new Set();
  const re =
    /https:\/\/traversecitywinetour\.com\/(wineries|cideries|breweries)\/([a-z0-9-]+)/g;
  let m;
  const kindMap = {
    wineries: "winery",
    cideries: "cidery",
    breweries: "brewery",
  };
  while ((m = re.exec(xml))) {
    const kind = kindMap[m[1]];
    const slug = m[2];
    if (!kind) continue;
    if (kind === "winery" && STYLE_GUIDES.has(slug)) continue;
    paths.add(`${kind}:${slug}`);
  }
  return paths;
}

function assertPageExists(kind, slug) {
  const folder =
    kind === "winery" ? "wineries" : kind === "cidery" ? "cideries" : "breweries";
  const path = join(root, folder, `${slug}.html`);
  if (!existsSync(path)) {
    throw new Error(`sitemap lists /${folder}/${slug} but page file is missing`);
  }
}

function assertCoords(v) {
  const lat = v.lat;
  const lng = v.lng;
  if (typeof lat !== "number" || typeof lng !== "number" || Number.isNaN(lat) || Number.isNaN(lng)) {
    throw new Error(`${v.slug}: missing lat/lng`);
  }
  // Broad Traverse City wine-country envelope (Bellaire → Lake Ann → Northport).
  // Pin-on-land checks are visual (Leaflet basemap); this only catches nonsense coords.
  if (lat < 44.55 || lat > 45.25 || lng < -86.05 || lng > -85.05) {
    throw new Error(
      `${v.slug}: coordinates (${lat}, ${lng}) outside expected Traverse City region`
    );
  }
}

const venues = loadMapVenues();
const byKey = new Map(
  venues.map((v) => [`${v.kind}:${v.slug}`, v])
);
const required = sitemapVenuePaths();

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
  console.error("Map missing sitemap venues:\n  " + missing.join("\n  "));
}
if (extras.length) {
  failed = true;
  console.error("Map has venues not in sitemap:\n  " + extras.join("\n  "));
}
if (coordErrors.length) {
  failed = true;
  console.error("Bad coordinates:\n  " + coordErrors.join("\n  "));
}

console.log(
  `venue-map check: ${counts.winery} wineries, ${counts.cidery} cideries, ${counts.brewery} breweries (${venues.length} total)`
);

if (failed) process.exit(1);
console.log("OK — every sitemap venue page has a map pin");
