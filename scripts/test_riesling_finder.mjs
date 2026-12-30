/**
 * Sanity checks for /wineries/riesling interactive finder.
 * Usage: node scripts/test_riesling_finder.mjs
 */
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import assert from "assert";
import { spawnSync } from "child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function load(rel) {
  return readFileSync(join(root, rel), "utf8");
}

const check = spawnSync(
  "python3",
  ["scripts/build_riesling_finder.py", "--check"],
  { cwd: root, encoding: "utf8" }
);
if (check.stdout) process.stdout.write(check.stdout);
if (check.stderr) process.stderr.write(check.stderr);
assert.equal(check.status, 0, "riesling-finder-data.js out of sync");

const html = load("wineries/riesling.html");
assert.ok(html.includes('data-riesling-finder'), "missing finder root");
assert.ok(html.includes('id="rfMap"'), "missing map");
assert.ok(html.includes("/js/riesling-finder.js"), "missing finder script");
assert.ok(html.includes("/js/riesling-finder-data.js"), "missing finder data");
assert.ok(html.includes("/js/venue-map-data.js"), "missing venue map data");
assert.ok(html.includes("/js/map-basemap.js"), "missing basemap");
assert.ok(html.includes("/js/hours.js"), "missing hours");
assert.ok(html.includes('id="rfOpenToday"'), "missing open today");
assert.ok(html.includes('data-rf-style="dry"'), "missing dry filter");
assert.ok(html.includes('data-rf-style="semi-sweet"'), "missing semi-sweet filter");
assert.ok(html.includes('data-rf-style="sparkling"'), "missing sparkling filter");
assert.ok(html.includes('data-rf-style="ice-wine"'), "missing ice wine filter");
assert.ok(html.includes('data-rf-area="other"'), "missing other area filter");
assert.ok(html.includes('"@type": "ItemList"'), "missing ItemList");
assert.ok(html.includes('"@type": "FAQPage"'), "missing FAQPage");
assert.ok(
  html.includes("Find Your Michigan Riesling | Dry, Semi-Dry"),
  "missing CTR title"
);

const cards = [
  ...html.matchAll(
    /<article class="rf-card venue-card"[^>]*data-hours-slug="([^"]+)"/g
  ),
];
const slugs = cards.map((m) => m[1]);
assert.equal(slugs.length, 11, `expected 11 Riesling cards, got ${slugs.length}`);
assert.ok(slugs.includes("chateau-grand-traverse"));
assert.ok(slugs.includes("left-foot-charley"));
assert.ok(slugs.includes("shady-lane-cellars"));
assert.ok(html.includes('data-area-filter="other"'), "Left Foot should be other/in-town");

const data = load("js/riesling-finder-data.js");
assert.ok(data.includes("TCWT_RIESLING"), "missing TCWT_RIESLING export");
assert.ok(data.includes("Bedazzled Sparkling Riesling"));
assert.ok(data.includes("Simplicissimus Sparkling Riesling"));
assert.ok(data.includes("Riesling Ice Wine"));

const js = load("js/riesling-finder.js");
assert.ok(js.includes("TCWT_MAP.addBasemap"), "finder must reuse shared basemap");
assert.ok(js.includes("TCWT_MAP_VENUES"), "finder must plot venue-map pins");
assert.ok(js.includes("rfOpenToday"), "finder must wire open today");

const journal = load("journal/michigan-riesling-moment.html");
assert.ok(
  journal.includes("Cool-Climate Riesling on Michigan"),
  "journal should be retitled away from pure Riesling SERP overlap"
);
assert.ok(
  journal.includes('href="/wineries/riesling"'),
  "journal must link to canonical Riesling finder"
);
assert.ok(
  journal.includes("Find your Michigan Riesling"),
  "journal CTA needs descriptive anchor text"
);

const best = load("journal/best-rieslings-traverse-city.html");
assert.ok(best.includes('href="/wineries/riesling"'), "best-rieslings must link to finder");

const winter = load("wineries-open-in-winter.html");
assert.ok(
  winter.includes('href="/wineries/riesling"'),
  "winter page should link to Riesling finder"
);

console.log("riesling finder tests passed");
