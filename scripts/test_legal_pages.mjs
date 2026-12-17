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
assert.match(leadsJs, /Preferred local tour operators/);

const footerSample = read("index.html");
assert.match(footerSample, /href="\/terms"/);

console.log("legal pages + preferred partner disclosure tests passed");
