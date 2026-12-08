/**
 * Flag venues whose hoursCheckedAt is older than ~6 months.
 * Included in `npm test` so stale winter/summer hours stay visible to maintainers.
 *
 * Usage:
 *   node scripts/check_stale_hours.mjs
 *   node scripts/check_stale_hours.mjs --months=6
 *   node scripts/check_stale_hours.mjs --as-of=2026-12-08
 */
import { createRequire } from "module";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const require = createRequire(import.meta.url);

function argValue(name, fallback) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const months = Number(argValue("months", "6"));
const asOfRaw = argValue("as-of", null);
const asOf = asOfRaw ? new Date(`${asOfRaw}T12:00:00Z`) : new Date();
if (Number.isNaN(asOf.getTime())) {
  console.error("Invalid --as-of date:", asOfRaw);
  process.exit(2);
}

const cutoff = new Date(asOf);
cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
const cutoffIso = cutoff.toISOString().slice(0, 10);

const sets = [
  ["wineries", require(join(root, "data-wineries.json")).wineries],
  ["cideries", require(join(root, "data-cideries.json"))],
  ["breweries", require(join(root, "data-breweries.json"))],
];

const stale = [];
const missing = [];
let total = 0;

for (const [label, items] of sets) {
  for (const v of items) {
    total += 1;
    const checked = v.hoursCheckedAt;
    if (!checked) {
      missing.push({ label, slug: v.slug, name: v.name });
      continue;
    }
    if (checked < cutoffIso) {
      stale.push({
        label,
        slug: v.slug,
        name: v.name,
        hoursCheckedAt: checked,
        hoursStatus: v.hoursStatus || "unknown",
        hoursSource: v.hoursSource || null,
      });
    }
  }
}

stale.sort((a, b) => a.hoursCheckedAt.localeCompare(b.hoursCheckedAt) || a.slug.localeCompare(b.slug));

console.log(
  `Hours freshness check: ${total} venues · cutoff ${cutoffIso} (${months} months before ${asOf.toISOString().slice(0, 10)})`
);

if (missing.length) {
  console.log(`\nMissing hoursCheckedAt (${missing.length}):`);
  for (const m of missing) console.log(` - [${m.label}] ${m.name} (${m.slug})`);
}

if (stale.length) {
  console.log(`\nStale hours (>${months} months) (${stale.length}):`);
  for (const s of stale) {
    console.log(
      ` - [${s.label}] ${s.name} (${s.slug}) · checked ${s.hoursCheckedAt} · ${s.hoursStatus}` +
        (s.hoursSource ? ` · ${s.hoursSource}` : "")
    );
  }
}

if (!stale.length && !missing.length) {
  console.log("All venue hours look fresh.");
  process.exit(0);
}

console.error(
  `\n${stale.length + missing.length} venue(s) need a hours re-check. Update scripts/hours_research_*.json and re-run scripts/apply_winter_hours.py.`
);
process.exit(1);
