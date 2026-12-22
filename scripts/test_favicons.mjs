/**
 * Verify SERP favicon assets, HTML icon links, and homepage JSON-LD logo.
 *
 * Usage: node scripts/test_favicons.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function walkHtml(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === ".wrangler") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkHtml(full, out);
    else if (name.endsWith(".html")) out.push(full);
  }
  return out;
}

function pngSize(buf) {
  assert.equal(buf.subarray(0, 8).toString("binary"), "\x89PNG\r\n\x1a\n", "PNG signature");
  assert.equal(buf.toString("ascii", 12, 16), "IHDR", "PNG IHDR");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function icoSizes(buf) {
  assert.equal(buf.readUInt16LE(0), 0, "ICO reserved");
  assert.equal(buf.readUInt16LE(2), 1, "ICO type");
  const count = buf.readUInt16LE(4);
  assert.ok(count >= 1, "ICO has frames");
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    const w = buf[off];
    const h = buf[off + 1];
    sizes.push({ width: w === 0 ? 256 : w, height: h === 0 ? 256 : h });
  }
  return sizes;
}

// --- Asset files ---
const required = [
  "favicon.ico",
  "favicon-48x48.png",
  "favicon-192x192.png",
  "apple-touch-icon.png",
];
for (const name of required) {
  assert.ok(existsSync(join(root, name)), `missing ${name}`);
}

const png48 = pngSize(readFileSync(join(root, "favicon-48x48.png")));
assert.deepEqual(png48, { width: 48, height: 48 });

const png192 = pngSize(readFileSync(join(root, "favicon-192x192.png")));
assert.deepEqual(png192, { width: 192, height: 192 });

const png180 = pngSize(readFileSync(join(root, "apple-touch-icon.png")));
assert.deepEqual(png180, { width: 180, height: 180 });

const ico = icoSizes(readFileSync(join(root, "favicon.ico")));
assert.ok(
  ico.some((s) => s.width === 48 && s.height === 48),
  `ICO missing 48x48 frame: ${JSON.stringify(ico)}`
);

// --- HTML icon links must not point at wide /logo.svg ---
const htmlFiles = walkHtml(root);
const badIconRef = /<(?:link)[^>]+rel=["'](?:icon|apple-touch-icon)["'][^>]*>/gi;
const logoInTag = /href=["'][^"']*logo\.svg["']/i;

let scanned = 0;
for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  scanned++;
  const tags = html.match(badIconRef) || [];
  for (const tag of tags) {
    assert.ok(
      !logoInTag.test(tag),
      `${relative(root, file)} icon tag still references logo.svg: ${tag}`
    );
  }
}
assert.ok(scanned > 50, `expected many HTML pages, got ${scanned}`);

// --- Homepage JSON-LD logo ---
const index = readFileSync(join(root, "index.html"), "utf8");
const ldBlocks = [...index.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
assert.ok(ldBlocks.length >= 1, "homepage missing JSON-LD");

let foundOrgLogo = false;
for (const m of ldBlocks) {
  let data;
  try {
    data = JSON.parse(m[1]);
  } catch {
    continue;
  }
  const nodes = Array.isArray(data) ? data : data["@graph"] ? data["@graph"] : [data];
  for (const node of nodes) {
    const types = ([]).concat(node["@type"] || []);
    const isOrg =
      types.includes("Organization") || types.includes("TouristInformationCenter");
    if (!isOrg || !node.logo) continue;
    assert.equal(
      node.logo,
      "https://traversecitywinetour.com/favicon-192x192.png",
      "homepage Organization/TouristInformationCenter logo"
    );
    foundOrgLogo = true;
  }
}
assert.ok(foundOrgLogo, "homepage Organization/TouristInformationCenter logo not found");

// Spot-check required link tags on homepage
assert.match(index, /<link rel="icon" href="\/favicon\.ico" sizes="48x48">/);
assert.match(
  index,
  /<link rel="icon" type="image\/png" sizes="48x48" href="\/favicon-48x48\.png">/
);
assert.match(
  index,
  /<link rel="icon" type="image\/png" sizes="192x192" href="\/favicon-192x192\.png">/
);
assert.match(
  index,
  /<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png">/
);

console.log(
  `OK favicons: png 48/192/180, ico has 48px, ${scanned} HTML pages clean, JSON-LD logo updated`
);
