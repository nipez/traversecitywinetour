/**
 * Playwright verification for winter SEO pages at desktop + mobile.
 * Run: node scripts/verify_winter_seo_pages.mjs
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";

const BASE = process.env.VERIFY_BASE || "http://127.0.0.1:4173";
const ART = "/opt/cursor/artifacts";
mkdirSync(ART, { recursive: true });

const PAGES = [
  "/",
  "/wineries-open-in-winter",
  "/journal/winter-wine-trail",
  "/winery-map",
  "/bachelorette",
];

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function checkPage(browser, path, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  const url = BASE + path;
  const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  await sleep(path.includes("winery-map") ? 2500 : 800);

  const metrics = await page.evaluate(() => {
    const docEl = document.documentElement;
    const body = document.body;
    const scrollWidth = Math.max(docEl.scrollWidth, body?.scrollWidth || 0);
    const innerWidth = window.innerWidth;
    const nav = document.querySelector("nav");
    const h1 = document.querySelector("h1");
    const hero = document.querySelector(".page-hero, .bach-hero, .hero");
    let heroClipped = false;
    let navBottom = 0;
    let h1Top = null;
    if (nav && h1) {
      const nr = nav.getBoundingClientRect();
      const hr = h1.getBoundingClientRect();
      const heroTop = hero ? hero.getBoundingClientRect().top : hr.top;
      // Visible H1 top (overflow:hidden heroes clip content to the hero box)
      const visibleTop = Math.max(hr.top, heroTop);
      navBottom = nr.bottom;
      h1Top = visibleTop;
      heroClipped = visibleTop < nr.bottom - 2 && hr.bottom > nr.top;
    }
    const markers = document.querySelectorAll(
      ".leaflet-marker-icon, .leaflet-marker-pane img, .leaflet-marker-pane *"
    );
    const leafletPane = document.querySelector(".leaflet-marker-pane");
    const pinCount = leafletPane
      ? leafletPane.querySelectorAll("img, .leaflet-marker-icon").length
      : 0;
    return {
      scrollWidth,
      innerWidth,
      overflow: scrollWidth > innerWidth + 1,
      heroClipped,
      navBottom,
      h1Top,
      pinCount,
      title: document.title,
      h1Text: h1 ? h1.textContent.trim().slice(0, 80) : null,
    };
  });

  const shot = join(
    ART,
    `winter-seo-${viewport.name}${path === "/" ? "-home" : path.replace(/\//g, "-")}.png`
  );
  await page.screenshot({ path: shot, fullPage: false });

  await context.close();
  return {
    path,
    viewport: viewport.name,
    status: resp?.status() || 0,
    consoleErrors,
    pageErrors,
    shot,
    ...metrics,
  };
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME || "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const results = [];
let failed = 0;
for (const vp of VIEWPORTS) {
  for (const path of PAGES) {
    const r = await checkPage(browser, path, vp);
    results.push(r);
    const issues = [];
    if (r.status >= 400) issues.push(`HTTP ${r.status}`);
    if (r.overflow) issues.push(`horizontal overflow ${r.scrollWidth}>${r.innerWidth}`);
    if (r.heroClipped) issues.push(`hero clipped under nav (h1Top=${r.h1Top}, navBottom=${r.navBottom})`);
    if (r.pageErrors.length) issues.push(`page errors: ${r.pageErrors.join(" | ")}`);
    // Filter noisy console (favicon / analytics) but flag real errors
    const realConsole = r.consoleErrors.filter(
      (t) =>
        !/favicon|gtag|googletagmanager|Failed to load resource.*404/i.test(t) &&
        !/net::ERR_/i.test(t)
    );
    if (realConsole.length) issues.push(`console: ${realConsole.join(" | ")}`);
    if (path === "/winery-map" && r.pinCount < 30) {
      issues.push(`map pins too few (${r.pinCount})`);
    }
    if (issues.length) {
      failed++;
      console.error(`FAIL ${vp.name} ${path}:`, issues.join("; "));
    } else {
      console.log(
        `OK ${vp.name} ${path} status=${r.status} pins=${r.pinCount} scroll=${r.scrollWidth}/${r.innerWidth}`
      );
    }
  }
}

await browser.close();
writeFileSync(join(ART, "winter-seo-playwright.json"), JSON.stringify(results, null, 2));
console.log(failed ? `\n${failed} check(s) failed` : "\nAll Playwright checks passed");
process.exit(failed ? 1 : 0);
