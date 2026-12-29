/**
 * Sanity checks for directory hub finders (/wineries/, /breweries/, /cideries/).
 * Usage: node scripts/test_venue_hub_finder.mjs
 */
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import assert from "assert";
import vm from "vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

function isActive(v) {
  return String(v.listingStatus || "active").toLowerCase() === "active";
}

function loadHtml(rel) {
  return readFileSync(join(root, rel), "utf8");
}

function assertHub(rel, kind, expectedCount) {
  const html = loadHtml(rel);
  assert.ok(html.includes(`data-hub-kind="${kind}"`), `${rel}: missing data-hub-kind`);
  assert.ok(html.includes('id="hubFinderMap"'), `${rel}: missing map`);
  assert.ok(html.includes("/js/venue-hub-finder.js"), `${rel}: missing hub finder script`);
  assert.ok(html.includes("/js/venue-map-data.js"), `${rel}: missing map data`);
  assert.ok(html.includes('"@type": "ItemList"'), `${rel}: missing ItemList`);
  assert.ok(html.includes('"@type": "BreadcrumbList"'), `${rel}: missing BreadcrumbList`);
  const cards = [
    ...html.matchAll(
      /<div class="venue-card(?:\s[^"]*)?"[^>]*data-hours-slug="([^"]+)"[^>]*>/g
    ),
  ];
  const slugs = cards.map((m) => m[1]);
  assert.equal(
    slugs.length,
    expectedCount,
    `${rel}: expected ${expectedCount} cards, got ${slugs.length}`
  );
  assert.equal(new Set(slugs).size, expectedCount, `${rel}: duplicate card slugs`);
  return { html, slugs };
}

const wineries = require(join(root, "data-wineries.json")).wineries.filter(
  (w) => isActive(w) && !["riesling", "sparkling"].includes(w.slug)
);
const cideries = require(join(root, "data-cideries.json")).filter(isActive);
const breweries = require(join(root, "data-breweries.json")).filter(isActive);

const wineryHub = assertHub("wineries/index.html", "winery", wineries.length);
assert.ok(wineryHub.html.includes("Traverse City Wineries Map"), "winery SERP title");
assert.ok(wineryHub.html.includes('"@type": "FAQPage"'), "winery FAQ JSON-LD");
assert.ok(
  wineryHub.html.includes('link rel="canonical" href="https://traversecitywinetour.com/wineries/"'),
  "winery canonical trailing slash"
);
assert.match(wineryHub.html, /numberOfItems":\s*33/, "ItemList count 33");
assert.ok(wineryHub.html.includes('data-hub-attr="lodging"'), "lodging filter");
assert.ok(wineryHub.html.includes('data-hub-attr="lake-view"'), "lake-view filter");
assert.ok(wineryHub.html.includes('data-hub-attr="sparkling"'), "sparkling filter");
assert.ok(wineryHub.html.includes('data-hub-area="old-mission"'), "old-mission filter");
assert.ok(wineryHub.html.includes('data-hub-area="leelanau"'), "leelanau filter");
assert.ok(wineryHub.html.includes("data-tour-quote"), "tour quote CTA");

const lodging = require(join(root, "data-lodging.json"));
const lodgingSlugs = new Set(
  (lodging.properties || [])
    .filter((p) => p.on_site_winery && p.winery_slug)
    .map((p) => p.winery_slug)
);
for (const slug of lodgingSlugs) {
  const cardOpen = wineryHub.html.match(
    new RegExp(
      `<div class="venue-card(?:\\s[^"]*)?"[^>]*data-hours-slug="${slug}"[^>]*>`,
      "i"
    )
  );
  assert.ok(cardOpen, `missing card for lodging winery ${slug}`);
  assert.ok(
    cardOpen[0].includes("lodging"),
    `lodging attr missing on ${slug}: ${cardOpen[0]}`
  );
}

assertHub("breweries/index.html", "brewery", breweries.length);
assertHub("cideries/index.html", "cidery", cideries.length);

// Hub finder JS supports winery kind + URL params.
const finder = readFileSync(join(root, "js/venue-hub-finder.js"), "utf8");
assert.ok(finder.includes('kind === "winery"'), "finder winery noun");
assert.ok(finder.includes("data-hub-attr"), "finder attr filters");
assert.ok(finder.includes('params.get("area")'), "finder area URL param");
assert.ok(finder.includes('style === "sparkling"'), "finder style=sparkling alias");

// Map data covers every hub winery card.
const code = readFileSync(join(root, "js/venue-map-data.js"), "utf8");
const sandbox = { window: {}, globalThis: {} };
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.runInNewContext(code, sandbox);
const mapWineries = new Set(
  (sandbox.TCWT_MAP_VENUES || [])
    .filter((v) => v.kind === "winery")
    .map((v) => v.slug)
);
for (const slug of wineryHub.slugs) {
  assert.ok(mapWineries.has(slug), `map pin missing for hub card ${slug}`);
}

// Peninsula pages deep-link into filtered hub views.
const lee = loadHtml("leelanau-peninsula.html");
const omp = loadHtml("old-mission-peninsula.html");
assert.ok(lee.includes("/wineries/?area=leelanau"), "leelanau → hub filter link");
assert.ok(omp.includes("/wineries/?area=old-mission"), "omp → hub filter link");

// Riesling .html consolidates to extensionless canonical.
const redirects = loadHtml("_redirects");
assert.ok(
  redirects.includes(
    "/journal/michigan-riesling-moment.html /journal/michigan-riesling-moment 301"
  ),
  "riesling .html → canonical 301"
);

console.log(
  `venue hub finder ok: ${wineries.length} wineries, ${cideries.length} cideries, ${breweries.length} breweries`
);
