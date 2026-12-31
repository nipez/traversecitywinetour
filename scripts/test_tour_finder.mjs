/**
 * Sanity checks for /tours/ interactive wine-tour finder + SEO intent split.
 * Usage: node scripts/test_tour_finder.mjs
 */
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import assert from "assert";
import vm from "vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function load(rel) {
  return readFileSync(join(root, rel), "utf8");
}

const html = load("tours/index.html");
assert.ok(html.includes('data-tour-finder'), "missing finder root");
assert.ok(html.includes('id="tfMap"'), "missing map");
assert.ok(html.includes("/js/tour-finder.js"), "missing finder script");
assert.ok(html.includes("/js/tour-finder-data.js"), "missing finder data");
assert.ok(html.includes("/js/map-basemap.js"), "missing basemap");
assert.ok(html.includes("/js/winery-map-data.js"), "missing winery map data");
assert.ok(html.includes("/js/leads.js"), "missing leads/quote modal");
assert.ok(html.includes('data-tf-group="mode"'), "missing mode filter");
assert.ok(html.includes('data-tf-group="vehicle"'), "missing vehicle filter");
assert.ok(html.includes('data-tf-group="peninsula"'), "missing peninsula filter");
assert.ok(html.includes('data-tf-group="price"'), "missing price filter");
assert.ok(html.includes('id="tfGuests"'), "missing group size");
assert.ok(html.includes('id="tfWinter"'), "missing winter toggle");
assert.ok(html.includes('id="tfDate"'), "missing date filter");
assert.ok(html.includes('id="tfEmpty"'), "missing empty state");
assert.ok(html.includes('"@type": "ItemList"'), "missing ItemList");
assert.ok(html.includes('"@type": "FAQPage"'), "missing FAQPage");
assert.ok(
  html.includes("Find Your Traverse City Wine Tour | Filter Join-In"),
  "missing finder title"
);
assert.ok(html.includes("<h1>Find Your <em>Wine Tour</em></h1>"), "missing finder H1");
assert.ok(
  html.includes('href="/wine-tours">Traverse City wine tours</a>'),
  "must support primary head-term page"
);

// TC Brew Bus product pages must remain (do not delete/redirect).
assert.ok(
  load("tours/tc-brew-bus-join-in.html").includes("<!DOCTYPE html>"),
  "tc-brew-bus-join-in must still exist"
);

const home = load("index.html");
assert.ok(
  home.includes("Traverse City Wine Country Guide | Wineries, Trails"),
  "homepage title must leave head term"
);
assert.ok(home.includes("Wine Country</em>"), "homepage H1 must not be Wine Tours");
assert.ok(
  home.includes('href="/wine-tours"'),
  "homepage must link to primary wine-tours page"
);

const wineTours = load("wine-tours.html");
assert.ok(
  wineTours.includes("Traverse City Wine Tours | Compare Operators"),
  "wine-tours keeps head-term title"
);
assert.ok(
  wineTours.includes("primary landing for that query") ||
    wineTours.includes("primary landing"),
  "wine-tours should claim primary intent"
);
assert.ok(wineTours.includes('href="/tours/"'), "wine-tours links to finder");

const sitemap = load("sitemap.xml");
for (const loc of [
  "https://traversecitywinetour.com/",
  "https://traversecitywinetour.com/tours/",
  "https://traversecitywinetour.com/wine-tours",
]) {
  const re = new RegExp(
    `<loc>${loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>\\s*<lastmod>([^<]+)</lastmod>`
  );
  const m = sitemap.match(re);
  assert.ok(m, `sitemap missing ${loc}`);
  assert.equal(m[1], "2026-12-31", `lastmod for ${loc}`);
}

// Load finder data in a sandbox and sanity-check filter fields.
const dataJs = load("js/tour-finder-data.js");
const sandbox = { window: {} };
sandbox.window = sandbox;
vm.runInNewContext(dataJs, sandbox);
const tours = sandbox.TCWT_TOUR_FINDER.tours;
assert.equal(tours.length, 7, "expected 7 bookable tours");
for (const t of tours) {
  assert.ok(t.id && t.href && t.name, `tour missing identity: ${t.id}`);
  assert.ok(["join-in", "private"].includes(t.mode), `bad mode ${t.id}`);
  assert.ok(Array.isArray(t.vehicles) && t.vehicles.length, `vehicles ${t.id}`);
  assert.ok(["yes", "no", "unknown"].includes(t.winter), `winter ${t.id}`);
  if (t.priceFrom == null) {
    assert.ok(
      /call for pricing/i.test(t.priceLabel),
      `${t.id} unknown price must say call for pricing`
    );
  }
}
assert.ok(
  tours.some((t) => t.winter === "yes"),
  "at least one winter-sourced tour"
);
assert.ok(
  tours.some((t) => t.priceFrom == null),
  "at least one call-for-pricing tour"
);

const finderJs = load("js/tour-finder.js");
assert.ok(finderJs.includes("TCWT_MAP.addBasemap"), "must reuse shared basemap");
assert.ok(finderJs.includes("openTourQuoteModal"), "must reuse quote modal");
assert.ok(finderJs.includes("tfEmpty"), "must handle empty state");

// Parse JSON-LD blocks on the three SEO pages.
for (const rel of ["tours/index.html", "index.html", "wine-tours.html"]) {
  const page = load(rel);
  const blocks = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(blocks.length, `no JSON-LD on ${rel}`);
  for (const m of blocks) {
    assert.doesNotThrow(() => JSON.parse(m[1]), `invalid JSON-LD on ${rel}`);
  }
}

console.log("test_tour_finder: ok");
