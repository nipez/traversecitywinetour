import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(root, rel), "utf8");

const terms = read("terms.html");
assert.match(terms, /Last updated December 16, 2026/);
assert.match(terms, /independent local guide, directory, and referral/);
assert.match(terms, /not.*tour operator/i);
assert.match(terms, /Preferred Lead Partners/);
assert.match(terms, /Viator/);
assert.match(terms, /GetYourGuide/);
assert.match(terms, /limitation|not liable|no warranty/i);
assert.match(terms, /application\/ld\+json/);
assert.match(terms, /https:\/\/traversecitywinetour.com\/terms/);
assert.match(terms, /<a href="\/privacy">Privacy Policy<\/a>/);

const privacy = read("privacy.html");
assert.match(privacy, /Last updated December 16, 2026/);
assert.match(privacy, /Preferred Partners/);
assert.match(privacy, /tour quote, itinerary driver quote, bachelorette/);
assert.match(privacy, /Newsletter-only emails are never sold/);
assert.match(privacy, /hello@traversecitywinetour\.com/);
assert.match(privacy, /<a href="\/terms">Terms of Service<\/a>/);

const sitemapXml = read("sitemap.xml");
assert.match(sitemapXml, /<loc>https:\/\/traversecitywinetour\.com\/terms<\/loc>/);

const sitemapHtml = read("sitemap.html");
assert.match(sitemapHtml, /href="\/terms"/);

const advertise = read("advertise.html");
assert.match(advertise, /Preferred Lead Partner/);
assert.match(advertise, /data-interest="Preferred Lead Partner \(\$300\/month\)"/);
assert.match(advertise, />Preferred Lead Partner \(\$300\/month\)</);

const leadsJs = read("js/leads.js");
assert.match(leadsJs, /Terms/);
assert.match(leadsJs, /GUEST_SHARE_TYPES/);
assert.match(
  leadsJs,
  /my request may be shared with vetted or Preferred local tour operators or hospitality partners/
);
assert.match(
  leadsJs,
  /want occasional email updates \(never shared with third parties\)/
);
assert.match(
  leadsJs,
  /Traverse City Wine Tour may contact me about this request/
);
assert.match(leadsJs, /ensureConsent\(form, true, "newsletter"\)/);
assert.match(leadsJs, /ensureConsent\(form, false, type\)/);
assert.match(leadsJs, /isGuestLodgingInquiry/);
assert.match(leadsJs, /wine_weekend/);
// Guest form-notes should not restate the full By submitting consent sentence.
assert.doesNotMatch(leadsJs, /By submitting you agree/);

const bach = read("bachelorette.html");
assert.match(bach, /Free planning help\. No spam/);
assert.doesNotMatch(bach, /By submitting you agree/);

const wineTours = read("wine-tours.html");
assert.match(wineTours, /Exact pricing comes with the operator quote/);
assert.doesNotMatch(wineTours, /By submitting you agree/);

const planDay = read("plan-your-day.html");
assert.match(planDay, /Exact pricing comes with the operator quote/);
assert.doesNotMatch(planDay, /By submitting you agree/);

const gift = read("gift-a-wine-tour.html");
assert.match(gift, /Exact pricing comes with the operator quote/);
assert.doesNotMatch(
  gift,
  /form-note">By submitting you agree/
);

const lodgingFinder = read("js/lodging-finder.js");
assert.match(lodgingFinder, /No payment is collected here/);
assert.doesNotMatch(lodgingFinder, /By submitting you agree/);

const whereToStay = read("where-to-stay.html");
assert.match(whereToStay, /Listing requests stay with our team/);
assert.doesNotMatch(
  whereToStay,
  /form-note[^>]*>By submitting you agree/
);

const footerSample = read("index.html");
assert.match(footerSample, /href="\/terms"/);

console.log("legal pages + preferred partner disclosure tests passed");
