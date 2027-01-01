/**
 * Sanity checks for peninsula wine-trail planners.
 * Usage: node scripts/test_peninsula_trail_planner.mjs
 */
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import assert from "assert";
import { createRequire } from "module";
import vm from "vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

function load(rel) {
  return readFileSync(join(root, rel), "utf8");
}

function isActive(v) {
  return String(v.listingStatus || "active").toLowerCase() === "active";
}

function trailKey(peninsula) {
  const p = String(peninsula || "").toLowerCase();
  if (p.includes("old mission")) return "old-mission";
  if (p.includes("leelanau")) return "leelanau";
  return "other";
}

const wineries = require(join(root, "data-wineries.json")).wineries.filter(
  (w) => isActive(w) && !["riesling", "sparkling"].includes(w.slug)
);
const cideries = require(join(root, "data-cideries.json")).filter(
  (c) => isActive(c) && String(c.area || "").toLowerCase().includes("leelanau")
);

const ompExpected = wineries.filter((w) => trailKey(w.peninsula) === "old-mission");
const leeExpected = wineries.filter((w) => trailKey(w.peninsula) === "leelanau");

function assertPeninsulaPage(rel, pen, expectedWineries, expectedCideries) {
  const html = load(rel);
  assert.ok(html.includes(`data-peninsula-trail="${pen}"`), `${rel}: missing trail root`);
  assert.ok(html.includes('id="ptpMap"'), `${rel}: missing map`);
  assert.ok(html.includes("/js/peninsula-trail-planner.js"), `${rel}: missing planner JS`);
  assert.ok(html.includes("/js/venue-map-data.js"), `${rel}: missing venue map data`);
  assert.ok(html.includes("/js/map-basemap.js"), `${rel}: missing basemap`);
  assert.ok(html.includes("/js/hours.js"), `${rel}: missing hours`);
  assert.ok(html.includes("/js/my-day.js"), `${rel}: missing my-day`);
  assert.ok(html.includes('id="ptpOpenToday"'), `${rel}: missing open today`);
  assert.ok(html.includes("data-add-route"), `${rel}: missing route add buttons`);
  assert.ok(html.includes("data-tour-quote"), `${rel}: missing tour quote CTA`);
  assert.ok(html.includes('"@type": "ItemList"'), `${rel}: missing ItemList`);
  assert.ok(html.includes('"@type": "FAQPage"'), `${rel}: missing FAQPage`);
  assert.ok(html.includes('"@type": "BreadcrumbList"'), `${rel}: missing BreadcrumbList`);
  assert.ok(!html.includes("Peninsula Peninsula"), `${rel}: duplicate Peninsula crumb`);
  assert.ok(html.includes("Wine Trail Map &amp; Planner"), `${rel}: missing trail SERP title`);

  const cards = [
    ...html.matchAll(
      /<article class="ptp-card venue-card"[^>]*data-hours-slug="([^"]+)"[^>]*data-ptp-kind="([^"]+)"/g
    ),
  ];
  // attribute order may vary — also try reverse
  let rows = cards.map((m) => ({ slug: m[1], kind: m[2] }));
  if (!rows.length) {
    const alt = [
      ...html.matchAll(
        /<article class="ptp-card venue-card"[^>]*data-ptp-kind="([^"]+)"[^>]*data-hours-slug="([^"]+)"/g
      ),
    ];
    rows = alt.map((m) => ({ kind: m[1], slug: m[2] }));
  }
  // Fallback: slug-only
  if (!rows.length) {
    const slugs = [
      ...html.matchAll(/<article class="ptp-card venue-card"[^>]*data-hours-slug="([^"]+)"/g),
    ].map((m) => m[1]);
    rows = slugs.map((slug) => ({
      slug,
      kind: html.includes(`data-hours-slug="${slug}" data-ptp-kind="cidery"`) ||
        html.includes(`data-ptp-kind="cidery" data-hours-slug="${slug}"`)
        ? "cidery"
        : "winery",
    }));
  }

  const winerySlugs = rows.filter((r) => r.kind !== "cidery").map((r) => r.slug);
  const ciderySlugs = rows.filter((r) => r.kind === "cidery").map((r) => r.slug);
  assert.equal(
    winerySlugs.length,
    expectedWineries.length,
    `${rel}: expected ${expectedWineries.length} winery cards, got ${winerySlugs.length}`
  );
  assert.equal(
    ciderySlugs.length,
    expectedCideries.length,
    `${rel}: expected ${expectedCideries.length} cidery cards, got ${ciderySlugs.length}`
  );
  assert.equal(new Set(winerySlugs).size, winerySlugs.length, `${rel}: duplicate winery cards`);
  for (const w of expectedWineries) {
    assert.ok(winerySlugs.includes(w.slug), `${rel}: missing winery ${w.slug}`);
  }
  for (const c of expectedCideries) {
    assert.ok(ciderySlugs.includes(c.slug), `${rel}: missing cidery ${c.slug}`);
  }
  assert.ok(!winerySlugs.includes("gills-pier"), `${rel}: archived Gill's Pier should be absent`);
  assert.ok(!winerySlugs.includes("longview-winery"), `${rel}: archived Longview should be absent`);

  const itemListMatch = html.match(/"numberOfItems":\s*(\d+)/);
  assert.ok(itemListMatch, `${rel}: ItemList numberOfItems missing`);
  assert.equal(
    Number(itemListMatch[1]),
    expectedWineries.length + expectedCideries.length,
    `${rel}: ItemList count mismatch`
  );

  return html;
}

const omp = assertPeninsulaPage(
  "old-mission-peninsula.html",
  "old-mission",
  ompExpected,
  []
);
assert.ok(omp.includes('data-tour-interest="Old Mission Peninsula wine trail"'));
assert.ok(omp.includes("Center Road"));
assert.ok(omp.includes('href="/wineries/"'));
assert.ok(omp.includes('href="/journal/best-lake-view-wineries-traverse-city"'));

const lee = assertPeninsulaPage(
  "leelanau-peninsula.html",
  "leelanau",
  leeExpected,
  cideries
);
assert.ok(lee.includes('data-tour-interest="Leelanau Peninsula wine trail"'));
assert.ok(lee.includes("Winter Hours Caveat") || lee.includes("winter"));
assert.ok(lee.includes('data-ptp-attr="lake-view"'), "Leelanau should expose lake-view filter");
assert.ok(lee.includes('data-ptp-attr="sparkling"'), "Leelanau should expose sparkling filter");
assert.ok(lee.includes("tandem-ciders"));
assert.ok(lee.includes("suttons-bay-ciders"));

const js = load("js/peninsula-trail-planner.js");
assert.ok(js.includes("TCWT_MAP.addBasemap"), "planner must reuse shared basemap");
assert.ok(js.includes("TCWT_MAP_VENUES"), "planner must plot venue-map pins");
assert.ok(js.includes("ptpOpenToday"), "planner must wire open today");
assert.ok(js.includes("data-add-route"), "planner must wire route buttons");
assert.ok(js.includes("TCWT_MyDay.setStops"), "routes must hook My day");

// Every peninsula card slug must exist in venue-map-data with numeric coords.
const code = load("js/venue-map-data.js");
const sandbox = { window: {}, globalThis: {} };
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.runInNewContext(code, sandbox);
const venues = sandbox.TCWT_MAP_VENUES || sandbox.window.TCWT_MAP_VENUES;
assert.ok(Array.isArray(venues) && venues.length > 0, "TCWT_MAP_VENUES missing");
const bySlug = Object.fromEntries(venues.map((v) => [v.slug, v]));
for (const page of [omp, lee]) {
  const slugs = [
    ...page.matchAll(/data-hours-slug="([^"]+)"/g),
  ].map((m) => m[1]);
  for (const slug of new Set(slugs)) {
    const v = bySlug[slug];
    assert.ok(v, `map data missing ${slug}`);
    assert.equal(typeof v.lat, "number", `${slug} lat`);
    assert.equal(typeof v.lng, "number", `${slug} lng`);
  }
}

const journal = load("journal/best-lake-view-wineries-traverse-city.html");
assert.ok(
  journal.includes("Wineries With Lake"),
  "lake-view journal should retarget views SERP"
);
assert.ok(journal.includes('href="/wineries/"'), "journal must cede head term to directory");
assert.ok(journal.includes('href="/old-mission-peninsula"'), "journal must link OMP planner");
assert.ok(journal.includes('href="/leelanau-peninsula"'), "journal must link Leelanau planner");

const hub = load("wineries/index.html");
assert.ok(hub.includes('href="/old-mission-peninsula"'), "directory should link OMP planner");
assert.ok(hub.includes('href="/leelanau-peninsula"'), "directory should link Leelanau planner");
assert.ok(
  hub.includes("Traverse City Wineries Map"),
  "directory should keep head-term title"
);

console.log("peninsula trail planner tests passed");
