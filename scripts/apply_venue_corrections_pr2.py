#!/usr/bin/env python3
"""PR2 venue corrections: archive closed venues, add Dune Bird, fix addresses.

Idempotent-ish source-data updates. HTML archival / page creation is handled
in companion steps within this script. Does not touch lead-digest or fonts.
"""
from __future__ import annotations

import json
import re
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Official coords:
# - Aurora: Nominatim POI at 7788 E Horn Rd (matches prior JSON-LD)
# - Boathouse: official Google Maps embed @44.9814605,-85.7134689
# - Dune Bird: official Squarespace location on /visit
AURORA_ADDR = "7788 E Horn Rd, Lake Leelanau, MI 49653"
AURORA_LAT, AURORA_LNG = 45.0150714, -85.6975990
BOATHOUSE_ADDR = "115 S St Mary's St, Lake Leelanau, MI 49653"
BOATHOUSE_PHONE = "(231) 256-7115"
BOATHOUSE_LAT, BOATHOUSE_LNG = 44.9814605, -85.7134689
DUNE_ADDR = "5620 N Manitou Trail, Northport, MI 49670"
DUNE_PHONE = "(231) 613-4100"
DUNE_WEBSITE = "https://dunebirdwinery.com"
DUNE_HOURS_SOURCE = "https://dunebirdwinery.com/visit"
DUNE_LAT, DUNE_LNG = 45.059624, -85.6954617

def archive_banner(message: str) -> str:
    return (
        '\n<aside class="archive-notice" style="max-width:1340px;margin:0 auto 24px;padding:16px 40px;">\n'
        '  <div style="background:rgba(74,14,27,0.06);border:1px solid rgba(74,14,27,0.15);border-radius:6px;padding:18px 22px;">\n'
        '    <p style="margin:0;font-size:0.72rem;letter-spacing:0.2em;text-transform:uppercase;color:var(--gold);font-weight:600;">Historical listing</p>\n'
        f'    <p style="margin:8px 0 0;font-size:0.95rem;line-height:1.6;color:var(--text);">{message}</p>\n'
        "  </div>\n"
        "</aside>\n"
    )


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def dump_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def is_archived(v: dict) -> bool:
    return (v.get("listingStatus") or "active").lower() == "archived"


def update_wineries_json() -> None:
    path = ROOT / "data-wineries.json"
    data = load_json(path)
    wineries = data["wineries"]
    by_slug = {w["slug"]: w for w in wineries}

    # Archive Gill's Pier + Longview
    for slug, note in {
        "gills-pier": "Closed; tasting room at this address is now Dune Bird Winery.",
        "longview-winery": "Closed; Longview Cedar tasting room is no longer operating.",
    }.items():
        w = by_slug[slug]
        w["listingStatus"] = "archived"
        w["hoursStatus"] = "closed-season"
        w["hours"] = ""
        w["hoursSchedules"] = []
        w["hoursNote"] = note
        w["hoursCheckedAt"] = "2026-12-17"
        w["hoursSource"] = None

    # Aurora address + land coords
    aurora = by_slug["aurora-cellars"]
    aurora["address"] = AURORA_ADDR
    aurora["lat"] = AURORA_LAT
    aurora["lng"] = AURORA_LNG

    # Boathouse address + phone + land coords
    boat = by_slug["boathouse-vineyards"]
    boat["address"] = BOATHOUSE_ADDR
    boat["phone"] = BOATHOUSE_PHONE
    boat["lat"] = BOATHOUSE_LAT
    boat["lng"] = BOATHOUSE_LNG
    boat["hoursSource"] = "https://www.boathousevineyards.com/visit/"

    # Add Dune Bird if missing
    if "dune-bird-winery" not in by_slug:
        dune = {
            "name": "Dune Bird Winery",
            "slug": "dune-bird-winery",
            "peninsula": "Leelanau",
            "type": "Winery & Tasting Room",
            "featured": False,
            "listingStatus": "active",
            "address": DUNE_ADDR,
            "phone": DUNE_PHONE,
            "website": DUNE_WEBSITE,
            "hours": "Fri–Sun 12–7pm",
            "description": "Dune Bird Winery's tasting room on N Manitou Trail in Northport serves locally crafted wines with espresso, live music, and a welcoming M-22 stop on the northern Leelanau Peninsula.",
            "long_description": "Dune Bird Winery operates the tasting room at 5620 N Manitou Trail in Northport — the former Gill's Pier address — with locally crafted wines, craft espresso, and a relaxed northern Leelanau atmosphere.\n\nWinter hours (confirm on their visit page) are typically Friday–Sunday 12–7pm, with holiday exceptions. The stop sits on M-22 / N Manitou Trail, making it a natural north-end Leelanau tasting-room destination.\n\nPlan it with other Leelanau stops in Plan Your Day, and confirm current hours before you drive north.",
            "known_for": [
                "Locally Crafted Wines",
                "Tasting Room",
                "Espresso",
                "Live Music",
                "Northport / M-22",
            ],
            "amenities": [
                "Tasting Room",
                "Espresso",
                "Events",
            ],
            "photo_filter": "brightness(1.0) saturate(0.95)",
            "lat": DUNE_LAT,
            "lng": DUNE_LNG,
            "hoursStatus": "verified",
            "hoursCheckedAt": "2026-12-17",
            "hoursSource": DUNE_HOURS_SOURCE,
            "hoursNote": "Winter: Fri–Sun 12–7pm; Mon–Thu closed. Holiday hours vary — confirm on official visit page.",
            "hoursSchedules": [
                {
                    "id": "winter",
                    "label": "Winter",
                    "validFrom": "11-01",
                    "validThrough": "04-30",
                    "hours": "Fri–Sun 12–7pm",
                },
                {
                    "id": "default",
                    "label": "Current",
                    "validFrom": "01-01",
                    "validThrough": "12-31",
                    "hours": "Fri–Sun 12–7pm",
                },
            ],
            "holidayClosures": [],
            "holidayRanges": [
                {
                    "id": "dec-21-25-2025",
                    "label": "Dec 21–25 closed",
                    "start": "2025-12-21",
                    "end": "2025-12-25",
                    "closed": True,
                }
            ],
        }
        # Insert after gills-pier for readability
        idx = next(i for i, w in enumerate(wineries) if w["slug"] == "gills-pier")
        wineries.insert(idx + 1, dune)

    dump_json(path, data)
    print(f"✓ {path.relative_to(ROOT)}")


def update_breweries_json() -> None:
    path = ROOT / "data-breweries.json"
    breweries = load_json(path)
    for b in breweries:
        if b["slug"] == "brewery-ferment":
            b["listingStatus"] = "archived"
            b["hoursStatus"] = "closed-season"
            b["hours"] = ""
            b["hoursSchedules"] = []
            b["hoursNote"] = "Closed; Brewery Ferment listing preserved as historical."
            b["hoursCheckedAt"] = "2026-12-17"
            b["hoursSource"] = None
    dump_json(path, breweries)
    print(f"✓ {path.relative_to(ROOT)}")


def strip_active_ctas(html: str) -> str:
    """Remove Add to My Day / tour quote bands and hours blocks from archived pages."""
    # Remove venue-plan-actions blocks
    html = re.sub(
        r'<div class="venue-plan-actions">.*?</div>\s*',
        "",
        html,
        flags=re.S,
    )
    # Remove winery-tour-cta-band sections
    html = re.sub(
        r'<section class="winery-tour-cta-band"[^>]*>.*?</section>\s*',
        "",
        html,
        flags=re.S,
    )
    # Remove standalone my-day / quote buttons
    html = re.sub(
        r'\s*<button type="button" class="my-day-add"[^>]*>.*?</button>\s*',
        "\n",
        html,
        flags=re.S,
    )
    html = re.sub(
        r'\s*<button type="button" class="winery-tour-quote"[^>]*>.*?</button>\s*',
        "\n",
        html,
        flags=re.S,
    )
    html = re.sub(
        r'\s*<a href="/wine-tours" class="winery-tour-secondary"[^>]*>.*?</a>\s*',
        "\n",
        html,
        flags=re.S,
    )
    # Remove hours sidebar rows (data-hours-block)
    html = re.sub(
        r'\s*<div class="sidebar-detail" data-hours-block[^>]*>.*?</div>\s*',
        "\n",
        html,
        flags=re.S,
    )
    # Brewery info-card hours row (emoji clock)
    html = re.sub(
        r'\s*<div class="info-row"><span class="info-icon">🕐</span><span class="info-text">[^<]*</span></div>\s*',
        "\n",
        html,
    )
    # Directions-style Google Maps CTAs if present
    html = re.sub(
        r'\s*<a[^>]*>(?:Get\s+)?Directions</a>\s*',
        "\n",
        html,
        flags=re.I,
    )
    # Soften claim CTA copy on archived pages
    html = re.sub(
        r'(Claim or feature your listing →)',
        r"Update this historical listing →",
        html,
    )
    return html


def inject_archive_banner(html: str, message: str) -> str:
    banner = archive_banner(message)
    if "archive-notice" in html:
        return html
    if re.search(r'class="breadcrumbs"', html):
        html = re.sub(
            r'(<div class="breadcrumbs">.*?</div>)',
            r"\1\n" + banner,
            html,
            count=1,
            flags=re.S,
        )
        return html
    if re.search(r'class="back-link"', html):
        html = re.sub(
            r'(<a href="[^"]*" class="back-link">.*?</a>)',
            r"\1\n" + banner,
            html,
            count=1,
            flags=re.S,
        )
        return html
    return re.sub(r"(</nav>)", r"\1\n" + banner, html, count=1)


def update_title_to_historical(html: str, name: str) -> str:
    html = re.sub(
        r"<title>.*?</title>",
        f"<title>{name} (Historical) | Traverse City Wine Tour</title>",
        html,
        count=1,
    )
    html = re.sub(
        r'(<meta name="description" content=")[^"]*(")',
        rf'\1Historical listing for {name}. This venue is no longer an active tasting stop on our map or planner.\2',
        html,
        count=1,
    )
    html = re.sub(
        r'(<meta property="og:title" content=")[^"]*(")',
        rf'\1{name} (Historical) | Traverse City Wine Tour\2',
        html,
        count=1,
    )
    html = re.sub(
        r'(<meta name="twitter:title" content=")[^"]*(")',
        rf'\1{name} (Historical) | Traverse City Wine Tour\2',
        html,
        count=1,
    )
    # robots: keep index for historical URLs but mark clearly
    return html


def archive_winery_page(slug: str, name: str, message: str) -> None:
    path = ROOT / "wineries" / f"{slug}.html"
    html = path.read_text(encoding="utf-8")
    html = update_title_to_historical(html, name)
    html = strip_active_ctas(html)
    html = inject_archive_banner(html, message)
    # Remove JSON-LD openingHours / make status clear in description if present
    html = re.sub(r'\s*"openingHours"\s*:\s*"[^"]*"\s*,?', "", html)
    path.write_text(html, encoding="utf-8")
    print(f"✓ archived {path.relative_to(ROOT)}")


def archive_brewery_page(slug: str, name: str, message: str) -> None:
    path = ROOT / "breweries" / f"{slug}.html"
    html = path.read_text(encoding="utf-8")
    html = update_title_to_historical(html, name)
    html = strip_active_ctas(html)
    html = inject_archive_banner(html, message)
    html = re.sub(r'\s*"openingHours"\s*:\s*"[^"]*"\s*,?', "", html)
    # Remove Visit Info hours-looking CTA framing for directions
    html = re.sub(
        r'(<a href="https://www\.breweryferment\.com"[^>]* class="cta-btn">)Visit Website(</a>)',
        r"\1Official site (may be offline)\2",
        html,
    )
    path.write_text(html, encoding="utf-8")
    print(f"✓ archived {path.relative_to(ROOT)}")


def patch_address_in_html(path: Path, replacements: list[tuple[str, str]]) -> None:
    html = path.read_text(encoding="utf-8")
    for old, new in replacements:
        if old not in html:
            print(f"  WARN: missing '{old}' in {path.name}")
            continue
        html = html.replace(old, new)
    path.write_text(html, encoding="utf-8")
    print(f"✓ patched {path.relative_to(ROOT)}")


def create_dune_bird_page() -> None:
    src = ROOT / "wineries" / "blustone-vineyards.html"
    dst = ROOT / "wineries" / "dune-bird-winery.html"
    if dst.exists():
        print(f"· {dst.relative_to(ROOT)} already exists — refreshing key fields")
    html = src.read_text(encoding="utf-8")

    # Bulk renames from blustone → dune bird
    pairs = [
        ("Blustone Vineyards", "Dune Bird Winery"),
        ("blustone-vineyards", "dune-bird-winery"),
        ("Blustone", "Dune Bird"),
    ]
    for old, new in pairs:
        html = html.replace(old, new)

    # Address / phone / website / coords from a typical Leelanau page structure
    # Blustone JSON-LD — replace with Dune Bird values via regex
    html = re.sub(
        r'"streetAddress"\s*:\s*"[^"]*"',
        '"streetAddress": "5620 N Manitou Trail"',
        html,
        count=1,
    )
    html = re.sub(
        r'"addressLocality"\s*:\s*"[^"]*"',
        '"addressLocality": "Northport"',
        html,
        count=1,
    )
    html = re.sub(
        r'"postalCode"\s*:\s*"[^"]*"',
        '"postalCode": "49670"',
        html,
        count=1,
    )
    html = re.sub(
        r'"telephone"\s*:\s*"[^"]*"',
        f'"telephone": "{DUNE_PHONE}"',
        html,
        count=1,
    )
    html = re.sub(
        r'"latitude"\s*:\s*[0-9.+-]+',
        f'"latitude": {DUNE_LAT}',
        html,
        count=1,
    )
    html = re.sub(
        r'"longitude"\s*:\s*[0-9.+-]+',
        f'"longitude": {DUNE_LNG}',
        html,
        count=1,
    )
    # Sidebar visible address / phone / hours / website — best-effort
    html = re.sub(
        r'(<div class="sidebar-detail">.*?path d="M12 2C8\.13.*?</svg>\s*<div>)[^<]+(</div></div>)',
        rf"\g<1>{DUNE_ADDR}\2",
        html,
        count=1,
        flags=re.S,
    )
    # Simpler: replace any leftover blustone address strings if present
    # Hours block
    html = re.sub(
        r'data-hours="[^"]*"',
        'data-hours="Fri–Sun 12–7pm"',
        html,
    )
    html = re.sub(
        r'data-hours-status="[^"]*"',
        'data-hours-status="verified"',
        html,
    )
    html = re.sub(
        r'data-hours-checked="[^"]*"',
        'data-hours-checked="2026-12-17"',
        html,
    )
    html = re.sub(
        r'<div class="hours-raw">[^<]*</div>',
        '<div class="hours-raw">Fri–Sun 12–7pm</div>',
        html,
    )

    # Website links
    html = re.sub(
        r'https://www\.blustonevineyards\.com[^"\']*',
        DUNE_WEBSITE,
        html,
    )
    html = re.sub(r"blustonevineyards\.com", "dunebirdwinery.com", html)

    # About copy
    about = (
        "<p>Dune Bird Winery's tasting room at 5620 N Manitou Trail in Northport "
        "is a northern Leelanau stop for locally crafted wines, craft espresso, and "
        "a welcoming M-22 atmosphere with live music and events.</p>"
        "<p>This is the active tasting room at the former Gill's Pier address. "
        "Confirm current hours on the official visit page before you go — winter "
        "schedules are typically Friday–Sunday 12–7pm with holiday exceptions.</p>"
        "<p>Pair it with other Leelanau peninsula stops in "
        '<a href="/plan-your-day">Plan Your Day</a>, or browse the full '
        '<a href="/wineries/">winery directory</a>.</p>'
    )
    html = re.sub(
        r'(<h2>About Dune Bird Winery</h2>)\s*<p>.*?(?=<h2|</div>)',
        rf"\1{about}",
        html,
        count=1,
        flags=re.S,
    )

    # Meta description
    html = re.sub(
        r'(<meta name="description" content=")[^"]*(")',
        r'\1Visit Dune Bird Winery at 5620 N Manitou Trail, Northport — hours, map pin, and how to add it to a private wine tour.\2',
        html,
        count=1,
    )
    html = re.sub(
        r"(<title>)[^<]*(</title>)",
        r"\1Dune Bird Winery | Hours, Map &amp; Wine-Tour Stop\2",
        html,
        count=1,
    )

    # Phone visible text
    html = re.sub(r"\(231\)\s*\d{3}-\d{4}", DUNE_PHONE, html)

    dst.write_text(html, encoding="utf-8")
    print(f"✓ wrote {dst.relative_to(ROOT)}")


def patch_aurora_boathouse_pages() -> None:
    aurora = ROOT / "wineries" / "aurora-cellars.html"
    patch_address_in_html(
        aurora,
        [
            ("5062 N. West Bay Shore Dr, Lake Leelanau, MI 49653", AURORA_ADDR),
            ("5062 N. West Bay Shore Dr", "7788 E Horn Rd"),
            # Keep JSON-LD lat/lng already correct; still normalize if needed
        ],
    )
    # Ensure geo matches official Horn Rd pin
    html = aurora.read_text(encoding="utf-8")
    html = re.sub(
        r'("latitude"\s*:\s*)[0-9.+-]+',
        rf"\g<1>{AURORA_LAT}",
        html,
        count=1,
    )
    html = re.sub(
        r'("longitude"\s*:\s*)[0-9.+-]+',
        rf"\g<1>{AURORA_LNG}",
        html,
        count=1,
    )
    aurora.write_text(html, encoding="utf-8")

    boat = ROOT / "wineries" / "boathouse-vineyards.html"
    patch_address_in_html(
        boat,
        [
            ("3808 S. Lake Leelanau Dr, Lake Leelanau, MI 49653", BOATHOUSE_ADDR),
            ("3808 S. Lake Leelanau Dr", "115 S St Mary's St"),
            ("(231) 271-6222", BOATHOUSE_PHONE),
        ],
    )
    html = boat.read_text(encoding="utf-8")
    html = re.sub(
        r'("latitude"\s*:\s*)[0-9.+-]+',
        rf"\g<1>{BOATHOUSE_LAT}",
        html,
        count=1,
    )
    html = re.sub(
        r'("longitude"\s*:\s*)[0-9.+-]+',
        rf"\g<1>{BOATHOUSE_LNG}",
        html,
        count=1,
    )
    boat.write_text(html, encoding="utf-8")


def update_planner_and_homepage_map() -> None:
    # Homepage / plan-your-day curated map: replace Gill's Pier with Dune Bird
    path = ROOT / "js" / "winery-map-data.js"
    text = path.read_text(encoding="utf-8")
    text = text.replace(
        '{ id: "gp", slug: "gills-pier", n: "Gill\'s Pier Winery", p: "leelanau", lat: 45.118, lng: -85.62, hrs: "12–5pm", close: 17, open: 12 },',
        f'{{ id: "db", slug: "dune-bird-winery", n: "Dune Bird Winery", p: "leelanau", lat: {DUNE_LAT}, lng: {DUNE_LNG}, hrs: "Fri–Sun 12–7pm", close: 19, open: 12 }},',
    )
    path.write_text(text, encoding="utf-8")
    print(f"✓ {path.relative_to(ROOT)}")

    # Planner extras: remove archived; fix aurora/boathouse; add dune if needed
    path = ROOT / "js" / "planner-extra-stops.js"
    text = path.read_text(encoding="utf-8")
    text = re.sub(
        r'\s*\{ id: "longview-winery".*?\},\n',
        "\n",
        text,
    )
    text = re.sub(
        r'\s*\{ id: "brewery-ferment".*?\},\n',
        "\n",
        text,
    )
    text = re.sub(
        r'\{ id: "aurora-cellars"[^}]+\}',
        f'{{ id: "aurora-cellars", slug: "aurora-cellars", n: "Aurora Cellars", p: "leelanau", kind: "winery", lat: {AURORA_LAT}, lng: {AURORA_LNG}, hrs: "Mon, Thu, Fri 12–5pm · Sat–Sun 12–6pm", close: 18, open: 12 }}',
        text,
    )
    text = re.sub(
        r'\{ id: "boathouse-vineyards"[^}]+\}',
        f'{{ id: "boathouse-vineyards", slug: "boathouse-vineyards", n: "Boathouse Vineyards", p: "leelanau", kind: "winery", lat: {BOATHOUSE_LAT}, lng: {BOATHOUSE_LNG}, hrs: "Sun–Thu 12–5pm · Fri–Sat 12–6pm", close: 18, open: 12 }}',
        text,
    )
    path.write_text(text, encoding="utf-8")
    print(f"✓ {path.relative_to(ROOT)}")


def update_build_venue_map_data() -> None:
    path = ROOT / "scripts" / "build_venue_map_data.py"
    text = path.read_text(encoding="utf-8")
    if "listingStatus" not in text:
        text = text.replace(
            'WINERY_EXCLUDE = {"riesling", "sparkling"}',
            'WINERY_EXCLUDE = {"riesling", "sparkling"}\n\n'
            "def is_active(venue: dict) -> bool:\n"
            '    return (venue.get("listingStatus") or "active").lower() == "active"\n',
        )
        text = text.replace(
            '        slug = w["slug"]\n        if slug in WINERY_EXCLUDE:\n            continue\n',
            '        slug = w["slug"]\n        if slug in WINERY_EXCLUDE or not is_active(w):\n            continue\n',
        )
        text = text.replace(
            '    for c in cideries:\n        slug = c["slug"]\n        geo = page_geo("cidery", slug)\n',
            '    for c in cideries:\n        if not is_active(c):\n            continue\n        slug = c["slug"]\n        geo = page_geo("cidery", slug)\n',
        )
        text = text.replace(
            '    for b in breweries:\n        slug = b["slug"]\n        geo = page_geo("brewery", slug)\n',
            '    for b in breweries:\n        if not is_active(b):\n            continue\n        slug = b["slug"]\n        geo = page_geo("brewery", slug)\n',
        )
        # short id for dune bird
        text = text.replace(
            '"gills-pier": "gp",',
            '"gills-pier": "gp",\n    "dune-bird-winery": "db",',
        )
        path.write_text(text, encoding="utf-8")
        print(f"✓ {path.relative_to(ROOT)}")
    else:
        print(f"· {path.relative_to(ROOT)} already patched")


def update_winter_open_builder() -> None:
    path = ROOT / "scripts" / "build_winter_open.mjs"
    text = path.read_text(encoding="utf-8")
    if "listingStatus" not in text:
        text = text.replace(
            "function loadVenues() {",
            "function isActive(v) {\n"
            '  return String(v.listingStatus || "active").toLowerCase() === "active";\n'
            "}\n\n"
            "function loadVenues() {",
        )
        text = text.replace(
            "  for (const v of wineries) {\n    out.push({",
            "  for (const v of wineries) {\n    if (!isActive(v)) continue;\n    out.push({",
        )
        text = text.replace(
            "  for (const v of cideries) {\n    out.push({",
            "  for (const v of cideries) {\n    if (!isActive(v)) continue;\n    out.push({",
        )
        text = text.replace(
            "  for (const v of breweries) {\n    out.push({",
            "  for (const v of breweries) {\n    if (!isActive(v)) continue;\n    out.push({",
        )
        path.write_text(text, encoding="utf-8")
        print(f"✓ {path.relative_to(ROOT)}")
    else:
        print(f"· {path.relative_to(ROOT)} already patched")


def update_test_venue_map() -> None:
    path = ROOT / "scripts" / "test_venue_map.mjs"
    path.write_text(
        '''/**
 * Fail if an active venue (data-*.json listingStatus !== archived) has no
 * /winery-map pin. Historical/archived pages may remain in sitemap.xml without
 * a pin. Style guides (/wineries/riesling, /wineries/sparkling) are excluded.
 *
 * Usage: node scripts/test_venue_map.mjs
 */
import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import vm from "vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const STYLE_GUIDES = new Set(["riesling", "sparkling"]);

function isActive(v) {
  return String(v.listingStatus || "active").toLowerCase() === "active";
}

function loadMapVenues() {
  const code = readFileSync(join(root, "js/venue-map-data.js"), "utf8");
  const sandbox = { window: {}, globalThis: {} };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox);
  const venues = sandbox.window.TCWT_MAP_VENUES || sandbox.TCWT_MAP_VENUES;
  if (!Array.isArray(venues) || !venues.length) {
    throw new Error("TCWT_MAP_VENUES missing or empty");
  }
  return venues;
}

function activeVenueKeys() {
  const keys = new Set();
  const wineries = require(join(root, "data-wineries.json")).wineries;
  const cideries = require(join(root, "data-cideries.json"));
  const breweries = require(join(root, "data-breweries.json"));
  for (const v of wineries) {
    if (!isActive(v)) continue;
    if (STYLE_GUIDES.has(v.slug)) continue;
    keys.add(`winery:${v.slug}`);
  }
  for (const v of cideries) {
    if (!isActive(v)) continue;
    keys.add(`cidery:${v.slug}`);
  }
  for (const v of breweries) {
    if (!isActive(v)) continue;
    keys.add(`brewery:${v.slug}`);
  }
  return keys;
}

function assertPageExists(kind, slug) {
  const folder =
    kind === "winery" ? "wineries" : kind === "cidery" ? "cideries" : "breweries";
  const path = join(root, folder, `${slug}.html`);
  if (!existsSync(path)) {
    throw new Error(`active ${kind} ${slug} is missing page file ${folder}/${slug}.html`);
  }
}

function assertCoords(v) {
  const lat = v.lat;
  const lng = v.lng;
  if (typeof lat !== "number" || typeof lng !== "number" || Number.isNaN(lat) || Number.isNaN(lng)) {
    throw new Error(`${v.slug}: missing lat/lng`);
  }
  if (lat < 44.55 || lat > 45.25 || lng < -86.05 || lng > -85.05) {
    throw new Error(
      `${v.slug}: coordinates (${lat}, ${lng}) outside expected Traverse City region`
    );
  }
}

const venues = loadMapVenues();
const byKey = new Map(venues.map((v) => [`${v.kind}:${v.slug}`, v]));
const required = activeVenueKeys();

const missing = [];
for (const key of required) {
  const [kind, slug] = key.split(":");
  assertPageExists(kind, slug);
  if (!byKey.has(key)) missing.push(key);
}

const extras = [];
for (const key of byKey.keys()) {
  if (!required.has(key)) extras.push(key);
}

const coordErrors = [];
for (const v of venues) {
  try {
    assertCoords(v);
  } catch (err) {
    coordErrors.push(err.message);
  }
}

const counts = { winery: 0, cidery: 0, brewery: 0 };
venues.forEach((v) => {
  counts[v.kind] = (counts[v.kind] || 0) + 1;
});

let failed = false;
if (missing.length) {
  failed = true;
  console.error("Map missing active venues:\\n  " + missing.join("\\n  "));
}
if (extras.length) {
  failed = true;
  console.error("Map has venues not in active data:\\n  " + extras.join("\\n  "));
}
if (coordErrors.length) {
  failed = true;
  console.error("Bad coordinates:\\n  " + coordErrors.join("\\n  "));
}

console.log(
  `venue-map check: ${counts.winery} wineries, ${counts.cidery} cideries, ${counts.brewery} breweries (${venues.length} total active pins)`
);

if (failed) process.exit(1);
console.log("OK — every active venue has a map pin");
''',
        encoding="utf-8",
    )
    print(f"✓ {path.relative_to(ROOT)}")


def update_sitemap() -> None:
    path = ROOT / "sitemap.xml"
    xml = path.read_text(encoding="utf-8")
    dune_block = (
        "  <url>\n"
        "    <loc>https://traversecitywinetour.com/wineries/dune-bird-winery</loc>\n"
        "    <lastmod>2026-12-17</lastmod>\n"
        "    <changefreq>monthly</changefreq>\n"
        "    <priority>0.7</priority>\n"
        "  </url>\n"
    )
    if "dune-bird-winery" not in xml:
        needle = "  <url>\n    <loc>https://traversecitywinetour.com/wineries/gills-pier</loc>"
        if needle not in xml:
            raise SystemExit("sitemap: could not find gills-pier block to insert dune-bird")
        xml = xml.replace(needle, dune_block + needle, 1)

    def soften(slug_path: str) -> None:
        nonlocal xml
        xml = re.sub(
            rf"(<loc>https://traversecitywinetour\.com/{re.escape(slug_path)}</loc>\s*"
            r"<lastmod>)[^<]+(</lastmod>\s*<changefreq>)[^<]+(</changefreq>\s*<priority>)[^<]+",
            r"\g<1>2026-12-17\2yearly\g<3>0.3",
            xml,
            count=1,
        )

    soften("wineries/gills-pier")
    soften("wineries/longview-winery")
    soften("breweries/brewery-ferment")
    path.write_text(xml, encoding="utf-8")
    print(f"✓ {path.relative_to(ROOT)}")


def remove_directory_cards() -> None:
    """Remove archived venue cards from active directories; add Dune Bird card."""
    # Wineries index — remove gills-pier and longview cards
    path = ROOT / "wineries" / "index.html"
    html = path.read_text(encoding="utf-8")
    for slug in ("gills-pier", "longview-winery"):
        html = re.sub(
            rf'<a href="/wineries/{slug}" class="winery-card"[^>]*>.*?</a>\s*',
            "",
            html,
            count=1,
            flags=re.S,
        )
    # Update Leelanau filter count 24 → 23 (remove 2, add 1)
    html = html.replace(
        'onclick="filterPen(\'lee\',this)">Leelanau Peninsula (24)</button>',
        'onclick="filterPen(\'lee\',this)">Leelanau Peninsula (23)</button>',
    )
    # Insert Dune Bird card after Bel Lago or before aurora alphabetically — after gills was near bel-lago
    dune_card = '''      <a href="/wineries/dune-bird-winery" class="winery-card" data-hours="Fri–Sun 12–7pm" data-hours-status="verified" data-hours-checked="2026-12-17" data-hours-slug="dune-bird-winery" data-name="dune bird winery" data-type="winery & tasting room">
        <div class="winery-img">
          <div class="winery-img-inner" style="background-image:url('/grapes.jpg');background-size:cover;background-position:center;"></div>
          <span class="winery-pen-tag">Leelanau</span>
        </div>
        <div class="winery-info">
          <h3 class="winery-name">Dune Bird Winery</h3>
          <div class="winery-type">Winery & Tasting Room</div>
          <p class="winery-desc">Northport tasting room on N Manitou Trail with locally crafted wines, espresso, and a welcoming M-22 stop on northern Leelanau.</p>
          <div class="winery-known">Known for: <strong>Locally Crafted Wines, Tasting Room, Espresso, Live Music</strong></div>
          <div class="winery-hours"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg> Fri–Sun 12–7pm</div>
          <span class="winery-link">View Details <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg></span>
        </div>
      </a>
'''
    if "dune-bird-winery" not in html:
        html = html.replace(
            '<a href="/wineries/bel-lago" class="winery-card"',
            dune_card + '      <a href="/wineries/bel-lago" class="winery-card"',
            1,
        )
    # ItemList JSON-LD: drop archived, add dune — best-effort regex on url entries
    for slug in ("gills-pier", "longview-winery"):
        html = re.sub(
            rf'\s*{{\s*"@type"\s*:\s*"ListItem"[^}}]*?/wineries/{slug}"[^}}]*}}[^}}]*}}\s*,?',
            "\n",
            html,
            count=1,
            flags=re.S,
        )
    path.write_text(html, encoding="utf-8")
    print(f"✓ {path.relative_to(ROOT)}")

    # Breweries index — remove ferment card
    path = ROOT / "breweries" / "index.html"
    html = path.read_text(encoding="utf-8")
    html = re.sub(
        r'<div class="venue-card"[^>]*data-hours-slug="brewery-ferment"[^>]*>.*?</div>\s*</div>\s*',
        "",
        html,
        count=1,
        flags=re.S,
    )
    # Also try simpler card removal if structure differs
    if "brewery-ferment" in html and 'href="/breweries/brewery-ferment"' in html:
        html = re.sub(
            r'<div class="venue-card"[^>]*>.*?href="/breweries/brewery-ferment".*?</div>\s*</div>\s*',
            "",
            html,
            count=1,
            flags=re.S,
        )
    path.write_text(html, encoding="utf-8")
    print(f"✓ {path.relative_to(ROOT)}")

    # Leelanau peninsula page cards
    path = ROOT / "leelanau-peninsula.html"
    html = path.read_text(encoding="utf-8")
    for slug in ("gills-pier", "longview-winery"):
        html = re.sub(
            rf'<a href="/wineries/{slug}" class="winery-card">.*?</a>\s*',
            "",
            html,
            count=1,
            flags=re.S,
        )
    dune_lee = '''<a href="/wineries/dune-bird-winery" class="winery-card">
  <div class="winery-img"><div class="winery-img-inner" style="background-image:url(\'/grapes.jpg\');background-size:cover;background-position:center;"></div></div>
  <div class="winery-info">
    <h3 class="winery-name">Dune Bird Winery</h3>
    <div class="winery-type">Winery & Tasting Room</div>
    <p class="winery-desc">Northport tasting room on N Manitou Trail — locally crafted wines on northern Leelanau / M-22.</p>
  </div>
</a>
'''
    if "dune-bird-winery" not in html:
        # Insert near bel-lago if present
        if 'href="/wineries/bel-lago"' in html:
            html = html.replace(
                '<a href="/wineries/bel-lago" class="winery-card">',
                dune_lee + '<a href="/wineries/bel-lago" class="winery-card">',
                1,
            )
    path.write_text(html, encoding="utf-8")
    print(f"✓ {path.relative_to(ROOT)}")


def update_test_hours_count() -> None:
    path = ROOT / "scripts" / "test_hours.mjs"
    text = path.read_text(encoding="utf-8")
    # 34 wineries + 1 dune bird = 35; cideries 6; breweries 15
    text = text.replace(
        "assert(verified + callAhead + closedSeason === 34 + 6 + 15, \"expected venue counts\");",
        "assert(verified + callAhead + closedSeason === 35 + 6 + 15, \"expected venue counts\");",
    )
    path.write_text(text, encoding="utf-8")
    print(f"✓ {path.relative_to(ROOT)}")


def main() -> None:
    update_wineries_json()
    update_breweries_json()
    update_build_venue_map_data()
    update_winter_open_builder()
    update_test_venue_map()
    update_test_hours_count()
    update_planner_and_homepage_map()
    create_dune_bird_page()
    patch_aurora_boathouse_pages()
    archive_winery_page(
        "gills-pier",
        "Gill's Pier Vineyard & Winery",
        'Gill\'s Pier is no longer an active tasting room. The tasting room at 5620 N Manitou Trail is now '
        '<a href="/wineries/dune-bird-winery" style="color:var(--burgundy);font-weight:600;">Dune Bird Winery</a>. '
        "This page is kept as a historical reference — current hours, directions, and Add to My Day are not offered here.",
    )
    archive_winery_page(
        "longview-winery",
        "Longview Winery",
        "Longview Winery's Cedar tasting room is closed and is no longer shown on the active winery map or Plan Your Day planner. "
        "This page is kept as a historical reference.",
    )
    archive_brewery_page(
        "brewery-ferment",
        "Brewery Ferment",
        "Brewery Ferment is closed and is no longer shown on the active map or Plan Your Day planner. "
        "This page is kept as a historical reference.",
    )
    update_sitemap()
    remove_directory_cards()
    print("Done source + page updates. Next: apply_winter_hours, build_venue_map, build_winter_open.")


if __name__ == "__main__":
    main()
