/**
 * Tests for winter open planner: date carriers + Dec/Jan/Mar sample open lists.
 * Run: node scripts/test_winter_open.mjs
 */
import { createRequire } from "module";
import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import vm from "vm";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const require = createRequire(import.meta.url);

function load() {
  const sandbox = { window: {}, globalThis: {} };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  const files = [
    "js/venue-hours-data.js",
    "js/hours.js",
    "js/winter-open-venues.js",
  ];
  for (const f of files) {
    vm.runInNewContext(readFileSync(join(root, f), "utf8"), sandbox);
  }
  return {
    H: sandbox.TCWT_HOURS,
    hours: sandbox.TCWT_VENUE_HOURS,
    venues: sandbox.TCWT_WINTER_OPEN_VENUES,
  };
}

const { H, hours, venues } = load();
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    console.error("FAIL:", msg);
  }
}

function assertEq(a, b, msg) {
  if (a !== b) {
    failed++;
    console.error("FAIL:", msg, "| got", a, "expected", b);
  }
}

assert(H.dateCarrierFromISO, "dateCarrierFromISO exported");
assert(Array.isArray(venues) && venues.length >= 50, "venues metadata loaded");

{
  const c = H.dateCarrierFromISO("2026-12-12");
  assert(c, "dec carrier");
  assertEq(c._y, 2026, "dec year");
  assertEq(c._mo, 11, "dec month idx");
  assertEq(c._d, 12, "dec day");
  assertEq(c._detroitWeekday, 6, "dec 12 2026 is Saturday");
  assertEq(H.isoFromCarrier(c), "2026-12-12", "iso roundtrip");
}

{
  assertEq(H.dateCarrierFromISO("2026-02-30"), null, "reject invalid date");
  assertEq(H.dateCarrierFromYMD(2026, 13, 1), null, "reject bad month");
}

function openNames(iso, kind = "winery") {
  const carrier = H.dateCarrierFromISO(iso);
  const day = carrier._detroitWeekday;
  const names = [];
  for (const v of venues) {
    if (v.kind !== kind) continue;
    const meta = hours[v.slug];
    if (!meta) continue;
    const resolved = H.resolveVenueHours(meta, carrier);
    if (H.dayStatus(resolved, day) === "open") names.push(v.name);
  }
  return names.sort();
}

function statusFor(slug, iso) {
  const carrier = H.dateCarrierFromISO(iso);
  const meta = hours[slug];
  const resolved = H.resolveVenueHours(meta, carrier);
  return H.dayStatus(resolved, carrier._detroitWeekday);
}

// Sample December Saturday — known open year-round / winter rooms
{
  const iso = "2026-12-12";
  assertEq(statusFor("chateau-grand-traverse", iso), "open", "CGT open Dec Sat");
  assertEq(statusFor("chateau-chantal", iso), "open", "Chantal open Dec Sat");
  assertEq(statusFor("peninsula-cellars", iso), "open", "Peninsula Cellars open Dec Sat");
  assertEq(statusFor("black-star-farms", iso), "open", "Black Star open Dec Sat");
  assertEq(statusFor("ciccone-vineyard", iso), "closed", "Ciccone closed-season Dec");
  assertEq(statusFor("willow-vineyard", iso), "closed", "Willow closed-season Dec");
  const opens = openNames(iso);
  assert(opens.length === 27, "Dec Sat winery open count 27 (got " + opens.length + ")");
  assert(opens.includes("Chateau Grand Traverse"), "CGT in Dec list");
}

// January Saturday — Brys Estate note may push call-ahead after New Year's
{
  const iso = "2027-01-16";
  assertEq(statusFor("chateau-grand-traverse", iso), "open", "CGT open Jan Sat");
  assertEq(statusFor("ciccone-vineyard", iso), "closed", "Ciccone closed Jan");
  const opens = openNames(iso);
  assert(opens.length >= 20, "Jan Sat has a solid open set (got " + opens.length + ")");
  // Brys publishes only through Dec 31 — should not count as open in January
  assertEq(statusFor("brys-estate", iso), "unknown", "Brys call-ahead after Dec");
}

// March Saturday
{
  const iso = "2027-03-13";
  assertEq(statusFor("chateau-grand-traverse", iso), "open", "CGT open Mar Sat");
  assertEq(statusFor("peninsula-cellars", iso), "open", "Peninsula Cellars open Mar Sat");
  const opens = openNames(iso);
  assert(opens.length >= 20, "Mar Sat open count (got " + opens.length + ")");
}

// Consistency: venue page hours resolution matches planner for Dec sample
{
  const require = createRequire(import.meta.url);
  const cgt = require(join(root, "data-wineries.json")).wineries.find(
    (w) => w.slug === "chateau-grand-traverse"
  );
  const carrier = H.dateCarrierFromISO("2026-12-12");
  const fromJson = H.resolveVenueHours(cgt, carrier);
  const fromBundle = H.resolveVenueHours(hours["chateau-grand-traverse"], carrier);
  assertEq(
    H.dayHoursLabel(fromJson, 6),
    H.dayHoursLabel(fromBundle, 6),
    "CGT Dec Sat hours match data JSON vs venue-hours-data"
  );
}

// Page + sitemap presence + review copy / FAQ schema
{
  const journalPath = join(root, "journal", "winter-wine-trail.html");
  assert(existsSync(journalPath), "journal winter page exists");
  const page = readFileSync(journalPath, "utf8");
  assert(page.includes("FAQPage"), "FAQPage JSON-LD");
  assert(page.includes("BreadcrumbList"), "BreadcrumbList JSON-LD");
  assert(page.includes("winter-open-counts:start"), "counts markers");
  assert(page.includes("winter-open-table") || page.includes("comparison-table"), "month counts table");
  assert(page.includes("wo-month-cards"), "mobile month snapshot cards");
  assert(/Wineries open[^<]*<\/dt><dd>27<\/dd>/.test(page) || /data-label="Wineries open">27</.test(page), "Dec winery open count baked in");
  assert(!page.includes("min-width:640px"), "no fixed 640px table min-width");
  assert(page.includes("Sun 12pm"), "Mawby Sunday starts at noon");
  assert(!page.includes("Sun 10am"), "no Mawby Sunday 10am");
  assert(page.includes("Article"), "Article JSON-LD");
  assert(page.includes("Why Winter Is Actually"), "editorial why-winter restored");
  assert(!page.includes("verified wineries"), "no verified-wineries process wording");
  assert(!page.includes("for filtering"), "no filtering process wording");
  assert(existsSync(join(root, "wineries-open-in-winter.html")), "winter open tool page exists");
  assert(page.includes('id="winterOpenTool"'), "journal tool mount");
  assert(
    page.includes('aria-label="Vineyard rows in Traverse City wine country"'),
    "hero aria-label updated"
  );
  assert(!page.includes("Counts exclude inventing hours"), "no inventing-hours note");
  assert(!page.includes("No new lead type"), "no lead-type note");
  assert(!page.includes("same tour lead flow"), "no internal lead-flow wording");
  assert(!page.includes("it does not invent schedules"), "no invent-schedules clause");
  assert(!page.includes("generated from that data"), "no generated-from note");
  assert(!page.includes("for trip narrative"), "no trip-narrative note");
  assert(!page.includes("Prefer Old Mission when the forecast looks messy"), "no Old Mission weather tip");
  assert(
    /scroll-margin-top:\s*\d+px/.test(page),
    "scroll-margin for tool jump target"
  );

  const holidayQ = "What about Christmas, New Year’s, and other holidays?";
  const weatherQ = "Do weather and “call ahead” statuses matter?";
  assert(page.includes(`<h3>${holidayQ}</h3>`), "visible holiday FAQ heading");
  assert(page.includes(`<h3>${weatherQ}</h3>`), "visible weather FAQ heading");
  assert(page.includes(`"name": "${holidayQ}"`), "FAQPage holiday question matches visible");
  assert(page.includes(`"name": "${weatherQ}"`), "FAQPage weather question matches visible");

  const toolPage = readFileSync(join(root, "wineries-open-in-winter.html"), "utf8");
  assert(toolPage.includes('id="winterOpenTool"'), "tool page mount");
  assert(toolPage.includes("winter-open-fallback:start"), "tool page SSR fallback markers");
  assert(toolPage.includes("winter-hours-table:start"), "Jan–Feb hours table markers");
  assert(toolPage.includes('id="jan-feb-hours"'), "Jan–Feb hours section id");
  assert(toolPage.includes("wo-hours-table"), "hours table class");
  assert(toolPage.includes("wo-hours-scroll"), "hours overflow-x wrapper");
  assert(toolPage.includes("January &amp; February 2027"), "Jan–Feb 2027 heading");
  assert(toolPage.includes("Closed for season"), "closed-season label");
  assert(toolPage.includes("Call ahead"), "call-ahead label");
  assert(toolPage.includes("Are vineyards open in winter"), "tool FAQ vineyards Q");
  assert(toolPage.includes("Are Traverse City wineries open in February?"), "tool FAQ Feb Q");
  assert(toolPage.includes("/bachelorette"), "tool page links bachelorette");
  assert(toolPage.includes("FAQPage"), "tool page FAQPage JSON-LD");
  assert(toolPage.includes("Are Traverse City wineries open in winter?"), "tool FAQ winter Q");
  assert(toolPage.includes("Are Traverse City wineries open in December?"), "tool FAQ Dec Q");
  assert(toolPage.includes("Are Traverse City wineries open in January?"), "tool FAQ Jan Q");
  assert(toolPage.includes('data-tour-quote'), "tool page keeps tour quote CTA");
  assert(
    toolPage.includes('canonical" href="https://traversecitywinetour.com/wineries-open-in-winter"'),
    "tool page canonical"
  );
  assert(page.includes("winter-hours-summary") || page.includes("jan-feb-hours"), "journal Jan–Feb summary");
  assert(page.includes("Are vineyards open in winter"), "journal FAQ vineyards Q");
  assert(page.includes("/winery-map"), "journal links winery map");
  assert(page.includes("/bachelorette"), "journal links bachelorette");

  const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
  assert(
    sitemap.includes("https://traversecitywinetour.com/journal/winter-wine-trail"),
    "sitemap includes winter journal page"
  );
  assert(
    sitemap.includes("https://traversecitywinetour.com/wineries-open-in-winter"),
    "sitemap includes winter open tool URL"
  );
  assert(
    sitemap.includes("https://traversecitywinetour.com/valentines-wine-tour"),
    "sitemap includes Valentine’s page"
  );
  assert(
    sitemap.includes("https://traversecitywinetour.com/winter-date-night-wine-tour"),
    "sitemap includes date-night page"
  );

  const redirects = readFileSync(join(root, "_redirects"), "utf8");
  assert(
    !redirects.includes("/wineries-open-in-winter /journal/winter-wine-trail 301"),
    "no 301 redirect away from winter open URL"
  );

  const woJs = readFileSync(join(root, "js/winter-open.js"), "utf8");
  assert(
    !woJs.includes('(qsStr ? "?" + qsStr : "") + "#winter-open-tool"') &&
      !woJs.includes("+ \"#winter-open-tool\""),
    "syncUrl does not append #winter-open-tool"
  );
  assert(
    /history\.replaceState\(\s*null,\s*""\s*,\s*window\.location\.pathname \+ \(qsStr \? "\?" \+ qsStr : ""\)\s*\)/.test(
      woJs.replace(/\s+/g, " ")
    ),
    "syncUrl replaceState has no hash"
  );
  assert(woJs.includes("scroll-margin-top:96px"), "JS styles include scroll-margin");
  assert(woJs.includes("Christmas Eve"), "quick pick Christmas Eve");
  assert(woJs.includes("New Year's Day") || woJs.includes("New Year\\'s Day"), "quick pick New Year's");
  assert(woJs.includes("wo-trail-label"), "trail grouping styles");
  assert(woJs.includes("Old Mission Peninsula"), "trail labels");

  const mapPage = readFileSync(join(root, "winery-map.html"), "utf8");
  assert(mapPage.includes('id="mapOpenToday"'), "map Open today toggle");
  const mapJs = readFileSync(join(root, "js/winery-map-page.js"), "utf8");
  assert(mapJs.includes("mapOpenToday"), "map JS wires Open today");
}

// Season clamp helpers (load winter-open.js without a mount)
{
  const documentStub = {
    readyState: "complete",
    querySelector: () => null,
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
    head: { appendChild() {} },
    addEventListener() {},
  };
  const windowStub = {
    TCWT_HOURS: H,
    TCWT_VENUE_HOURS: hours,
    TCWT_WINTER_OPEN_VENUES: venues,
    document: documentStub,
    location: { pathname: "/journal/winter-wine-trail", search: "", hash: "" },
    history: { replaceState() {} },
    URLSearchParams,
  };
  documentStub.defaultView = windowStub;
  const sandbox = {
    window: windowStub,
    document: documentStub,
    globalThis: windowStub,
  };
  vm.runInNewContext(readFileSync(join(root, "js/winter-open.js"), "utf8"), sandbox);
  const WO = sandbox.window.TCWT_WINTER_OPEN;
  assert(WO && WO.clampIsoToWinterSeason, "winter open helpers exported");

  assertEq(
    WO.clampIsoToWinterSeason("2026-12-12", "2026-12-10"),
    "2026-12-12",
    "in-season date kept"
  );
  assertEq(
    WO.clampIsoToWinterSeason("2026-07-04", "2026-12-10"),
    "2026-12-10",
    "summer date → today when today in season"
  );
  assertEq(
    WO.clampIsoToWinterSeason("2028-01-15", "2026-12-10"),
    "2026-12-10",
    "other-year winter → today when today in season"
  );
  assertEq(
    WO.clampIsoToWinterSeason("2026-07-04", "2026-06-15"),
    "2026-11-01",
    "off-season → nearest Nov 1 boundary"
  );
  assertEq(
    WO.clampIsoToWinterSeason("2026-12-12", "2026-06-15"),
    "2026-12-12",
    "valid winter date kept even when as-of is off-season"
  );

  assert(typeof WO.nextSaturdayISO === "function", "nextSaturdayISO exported");
  assert(typeof WO.holidayIso === "function", "holidayIso exported");
  assertEq(WO.holidayIso("12-24", "2026-12-10"), "2026-12-24", "Christmas Eve 2026");
  assertEq(WO.holidayIso("01-01", "2026-12-10"), "2027-01-01", "New Year's Day 2027");
  assertEq(WO.nextSaturdayISO("2026-12-23"), "2026-12-26", "Sat after Wed Dec 23");
  const picks = WO.quickPickDefs("2026-12-23");
  assert(Array.isArray(picks) && picks.length === 4, "four quick picks");
  assertEq(picks[0].id, "today", "first quick pick is today");
  assertEq(picks[2].iso, "2026-12-24", "Christmas Eve pick");
  assertEq(picks[3].iso, "2027-01-01", "New Year's pick");
}

if (failed) {
  console.error(`\n${failed} assertion(s) failed`);
  process.exit(1);
}
console.log("winter open tests passed");
