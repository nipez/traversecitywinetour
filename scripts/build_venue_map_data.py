#!/usr/bin/env python3
"""Build js/venue-map-data.js for /winery-map (and consistency checks).

Coordinates come from each venue page's Winery/LocalBusiness/Brewery JSON-LD
GeoCoordinates — the same values the detail pages publish. Do NOT fall back to
data-wineries.json lat/lng (those place Old Mission / Leelanau pins in the bay).

Also rewrites the ItemList block inside winery-map.html so schema matches pins.

Usage:
  python3 scripts/build_venue_map_data.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "js" / "venue-map-data.js"
MAP_HTML = ROOT / "winery-map.html"

# Short ids used by /plan-your-day drive tables and homepage map.
WINERY_SHORT_IDS = {
    "chateau-grand-traverse": "cgt",
    "chateau-chantal": "cc",
    "peninsula-cellars": "pc",
    "brys-estate": "be",
    "2-lads-winery": "2l",
    "bowers-harbor-vineyards": "bh",
    "hawthorne-vineyards": "hv",
    "left-foot-charley": "lfc",
    "mari-vineyards": "mv",
    "bonobo-winery": "bn",
    "black-star-farms": "bsf",
    "forty-five-north": "45n",
    "l-mawby": "lm",
    "ciccone-vineyard": "cic",
    "gills-pier": "gp",
    "dune-bird-winery": "db",
    "leelanau-cellars": "lc",
    "bel-lago": "bl",
    "shady-lane-cellars": "sl",
    "verterra-winery": "vt",
    "brengman-brothers": "bb",
    "raftshol-vineyards": "rv",
    "willow-vineyard": "wv",
    "good-harbor-vineyards": "gh",
}

# Style guides — not venues; never pin.
WINERY_EXCLUDE = {"riesling", "sparkling"}

def is_active(venue: dict) -> bool:
    return (venue.get("listingStatus") or "active").lower() == "active"



def load_json(name: str):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def normalize_peninsula(raw: str | None, kind: str, area: str | None = None) -> str:
    src = (raw or area or "").strip().lower()
    if "old mission" in src:
        return "old-mission"
    if any(
        x in src
        for x in (
            "leelanau",
            "suttons bay",
            "lake leelanau",
            "northport",
            "leland",
            "cedar",
            "omena",
        )
    ):
        return "leelanau"
    if any(
        x in src
        for x in (
            "downtown",
            "traverse city",
            "in-town",
            "two locations",
        )
    ):
        return "in-town"
    if kind in ("cidery", "brewery"):
        if any(
            x in src
            for x in (
                "bellaire",
                "elk rapids",
                "lake ann",
                "nearby",
                "acme",
                "williamsburg",
            )
        ):
            return "nearby"
        return "in-town"
    return "old-mission"


def extract_jsonld_blocks(html: str) -> list:
    blocks = []
    for m in re.finditer(
        r'<script type="application/ld\+json">\s*(.*?)\s*</script>',
        html,
        re.S | re.I,
    ):
        raw = m.group(1).strip()
        try:
            blocks.append(json.loads(raw))
        except json.JSONDecodeError:
            continue
    return blocks


def walk(obj):
    if isinstance(obj, dict):
        yield obj
        for v in obj.values():
            yield from walk(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from walk(v)


def is_venue_schema(node: dict) -> bool:
    t = node.get("@type")
    types = t if isinstance(t, list) else [t]
    types = {str(x) for x in types if x}
    return bool(
        types
        & {
            "Winery",
            "Brewery",
            "Distillery",
            "LocalBusiness",
            "FoodEstablishment",
            "Restaurant",
            "BarOrPub",
        }
    )


def pick_venue_node(blocks: list) -> dict | None:
    for block in blocks:
        for node in walk(block):
            if not isinstance(node, dict):
                continue
            if not is_venue_schema(node):
                continue
            geo = node.get("geo") or {}
            if geo.get("latitude") is not None and geo.get("longitude") is not None:
                return node
    return None


def format_address(addr) -> str:
    if isinstance(addr, str):
        return addr.strip()
    if not isinstance(addr, dict):
        return ""
    parts = [
        addr.get("streetAddress") or "",
        addr.get("addressLocality") or "",
    ]
    region = addr.get("addressRegion") or ""
    postal = addr.get("postalCode") or ""
    tail = " ".join(p for p in (region, postal) if p).strip()
    if tail:
        parts.append(tail)
    return ", ".join(p for p in parts if p)


def page_geo(kind: str, slug: str) -> dict | None:
    path = ROOT / f"{kind}s" / f"{slug}.html"
    if kind == "winery":
        path = ROOT / "wineries" / f"{slug}.html"
    elif kind == "cidery":
        path = ROOT / "cideries" / f"{slug}.html"
    elif kind == "brewery":
        path = ROOT / "breweries" / f"{slug}.html"
    if not path.exists():
        return None
    node = pick_venue_node(extract_jsonld_blocks(path.read_text(encoding="utf-8")))
    if not node:
        return None
    geo = node.get("geo") or {}
    try:
        lat = float(geo["latitude"])
        lng = float(geo["longitude"])
    except (KeyError, TypeError, ValueError):
        return None
    return {
        "lat": lat,
        "lng": lng,
        "name": node.get("name") or "",
        "phone": node.get("telephone") or "",
        "hours": node.get("openingHours") or "",
        "address": format_address(node.get("address")),
    }


def build_venues() -> tuple[list[dict], list[str]]:
    warnings: list[str] = []
    venues: list[dict] = []

    wineries = load_json("data-wineries.json")["wineries"]
    cideries = load_json("data-cideries.json")
    breweries = load_json("data-breweries.json")

    for w in wineries:
        slug = w["slug"]
        if slug in WINERY_EXCLUDE or not is_active(w):
            continue
        geo = page_geo("winery", slug)
        if not geo:
            warnings.append(f"winery/{slug}: no JSON-LD GeoCoordinates")
            continue
        wines = w.get("known_for") or []
        if not isinstance(wines, list):
            wines = []
        venues.append(
            {
                "id": WINERY_SHORT_IDS.get(slug, slug),
                "slug": slug,
                "kind": "winery",
                "name": w.get("name") or geo["name"] or slug,
                "type": w.get("type") or "Winery",
                "peninsula": normalize_peninsula(w.get("peninsula"), "winery"),
                "lat": geo["lat"],
                "lng": geo["lng"],
                "address": geo["address"] or w.get("address") or "",
                "phone": geo["phone"] or w.get("phone") or "",
                "hours": geo["hours"] or w.get("hours") or "",
                "hoursStatus": w.get("hoursStatus") or "",
                "hoursCheckedAt": w.get("hoursCheckedAt") or "",
                "wines": wines,
                # Sponsored map pin — default false until a venue pays for Featured.
                # Do not mirror data-wineries.json directory "featured" badges.
                "featured": bool(w.get("map_featured")),
                "link": f"/wineries/{slug}",
            }
        )

    for c in cideries:
        if not is_active(c):
            continue
        slug = c["slug"]
        geo = page_geo("cidery", slug)
        if not geo:
            warnings.append(f"cidery/{slug}: no JSON-LD GeoCoordinates")
            continue
        known = c.get("known_for") or []
        venues.append(
            {
                "id": slug,
                "slug": slug,
                "kind": "cidery",
                "name": c.get("name") or geo["name"] or slug,
                "type": c.get("type") or "Cidery",
                "peninsula": normalize_peninsula(None, "cidery", c.get("area")),
                "lat": geo["lat"],
                "lng": geo["lng"],
                "address": geo["address"] or c.get("address") or "",
                "phone": geo["phone"] or c.get("phone") or "",
                "hours": geo["hours"] or c.get("hours") or "",
                "hoursStatus": c.get("hoursStatus") or "",
                "hoursCheckedAt": c.get("hoursCheckedAt") or "",
                "wines": known if isinstance(known, list) else [],
                "featured": bool(c.get("map_featured")),
                "link": f"/cideries/{slug}",
            }
        )

    for b in breweries:
        if not is_active(b):
            continue
        slug = b["slug"]
        geo = page_geo("brewery", slug)
        if not geo:
            warnings.append(f"brewery/{slug}: no JSON-LD GeoCoordinates")
            continue
        known = b.get("known_for") or []
        venues.append(
            {
                "id": slug,
                "slug": slug,
                "kind": "brewery",
                "name": b.get("name") or geo["name"] or slug,
                "type": b.get("type") or "Brewery",
                "peninsula": normalize_peninsula(None, "brewery", b.get("area")),
                "lat": geo["lat"],
                "lng": geo["lng"],
                "address": geo["address"] or b.get("address") or "",
                "phone": geo["phone"] or b.get("phone") or "",
                "hours": geo["hours"] or b.get("hours") or "",
                "hoursStatus": b.get("hoursStatus") or "",
                "hoursCheckedAt": b.get("hoursCheckedAt") or "",
                "wines": known if isinstance(known, list) else [],
                "featured": bool(b.get("map_featured")),
                "link": f"/breweries/{slug}",
            }
        )

    kind_order = {"winery": 0, "cidery": 1, "brewery": 2}
    venues.sort(
        key=lambda v: (
            kind_order.get(v["kind"], 9),
            0 if v["peninsula"] == "old-mission" else 1 if v["peninsula"] == "leelanau" else 2,
            v["name"].lower(),
        )
    )
    return venues, warnings


def render_js(venues: list[dict]) -> str:
    payload = json.dumps(venues, indent=2, ensure_ascii=False)
    return f"""/**
 * Venue pins for /winery-map.
 * Auto-generated by scripts/build_venue_map_data.py — do not edit by hand.
 *
 * Coordinates are taken from each venue page's JSON-LD GeoCoordinates
 * (same source as the detail pages). data-*.json lat/lng are NOT used.
 */
(function (global) {{
  var VENUES = {payload};

  var bySlug = {{}};
  var byId = {{}};
  VENUES.forEach(function (v) {{
    bySlug[v.slug] = v;
    byId[v.id] = v;
  }});

  global.TCWT_MAP_VENUES = VENUES;
  global.TCWT_MAP_VENUE_BY_SLUG = bySlug;
  global.TCWT_MAP_VENUE_BY_ID = byId;
}})(window);
"""


def item_list_jsonld(venues: list[dict]) -> str:
    items = []
    for i, v in enumerate(venues, 1):
        items.append(
            {
                "@type": "ListItem",
                "position": i,
                "item": {
                    "@type": (
                        "Winery"
                        if v["kind"] == "winery"
                        else "Brewery"
                        if v["kind"] == "brewery"
                        else "LocalBusiness"
                    ),
                    "name": v["name"],
                    "url": f"https://traversecitywinetour.com{v['link']}",
                    "geo": {
                        "@type": "GeoCoordinates",
                        "latitude": v["lat"],
                        "longitude": v["lng"],
                    },
                },
            }
        )
    return json.dumps(
        {
            "@type": "ItemList",
            "@id": "https://traversecitywinetour.com/winery-map#venues",
            "name": "Traverse City wine country map venues",
            "numberOfItems": len(venues),
            "itemListElement": items,
        },
        indent=2,
        ensure_ascii=False,
    )


def active_counts_from_data() -> tuple[int, int, int, int]:
    """Active venue counts from data-*.json (same listingStatus rule as map pins)."""
    wineries = [
        v
        for v in load_json("data-wineries.json")["wineries"]
        if is_active(v) and v.get("slug") not in WINERY_EXCLUDE
    ]
    cideries = [v for v in load_json("data-cideries.json") if is_active(v)]
    breweries = [v for v in load_json("data-breweries.json") if is_active(v)]
    nw, nc, nb = len(wineries), len(cideries), len(breweries)
    return nw, nc, nb, nw + nc + nb


def sync_advertise_counts(venues: list[dict] | None = None) -> None:
    """Keep /advertise top-bar + Venue Listings tile in sync with active data."""
    advertise = ROOT / "advertise.html"
    if not advertise.exists():
        return
    if venues is not None:
        nw = sum(1 for v in venues if v["kind"] == "winery")
        nc = sum(1 for v in venues if v["kind"] == "cidery")
        nb = sum(1 for v in venues if v["kind"] == "brewery")
        total = len(venues)
    else:
        nw, nc, nb, total = active_counts_from_data()

    html = advertise.read_text(encoding="utf-8")
    top = (
        "Michigan's Premier Wine, Cider & Craft Beer Guide &nbsp;·&nbsp; "
        f"{nw} Wineries &nbsp;·&nbsp; {nc} Cideries &nbsp;·&nbsp; "
        f"{nb} Breweries &nbsp;·&nbsp; {total} Venues"
    )
    html2, n1 = re.subn(
        r'(<div class="top-bar">)(.*?)(</div>)',
        lambda m: m.group(1) + top + m.group(3),
        html,
        count=1,
        flags=re.S,
    )
    # Venue Listings stat tile: number + note (match by following Venue Listings label)
    html2, n2 = re.subn(
        r'(<div class="stat-num">)\d+(</div>\s*<div class="stat-label">Venue Listings</div>\s*<div class="stat-note">)[^<]*(</div>)',
        rf"\g<1>{total}\g<2>{nw} wineries · {nc} cideries · {nb} breweries\g<3>",
        html2,
        count=1,
    )
    html2, n3 = re.subn(
        r"The site now covers \d+ breweries and \d+ cideries alongside \d+ wineries\. \d+ tasting rooms total",
        f"The site now covers {nb} breweries and {nc} cideries alongside {nw} wineries. {total} tasting rooms total",
        html2,
        count=1,
    )
    if n1 + n2 + n3 == 0:
        print("WARNING: advertise.html counts not updated (patterns missed)", file=sys.stderr)
        return
    advertise.write_text(html2, encoding="utf-8")
    print(
        f"advertise.html counts → {total} venues "
        f"({nw} wineries · {nc} cideries · {nb} breweries) "
        f"[patches {n1}/{n2}/{n3}]"
    )


def patch_map_jsonld(venues: list[dict]) -> None:
    html = MAP_HTML.read_text(encoding="utf-8")
    m = re.search(
        r'(<script type="application/ld\+json">\s*)(.*?)(\s*</script>)',
        html,
        re.S,
    )
    if not m:
        raise SystemExit("winery-map.html: missing JSON-LD block")
    try:
        data = json.loads(m.group(2))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"winery-map.html: invalid JSON-LD ({exc})") from exc

    graph = data.get("@graph")
    if not isinstance(graph, list):
        raise SystemExit("winery-map.html: JSON-LD missing @graph")

    item_list = json.loads(item_list_jsonld(venues))
    replaced = False
    for i, node in enumerate(graph):
        if isinstance(node, dict) and node.get("@type") == "ItemList":
            graph[i] = item_list
            replaced = True
            break
    if not replaced:
        graph.append(item_list)

    new_block = json.dumps(data, indent=2, ensure_ascii=False)
    html = html[: m.start(2)] + new_block + html[m.end(2) :]
    MAP_HTML.write_text(html, encoding="utf-8")


def main() -> int:
    venues, warnings = build_venues()
    OUT.write_text(render_js(venues), encoding="utf-8")
    if MAP_HTML.exists():
        patch_map_jsonld(venues)
    sync_advertise_counts(venues)

    counts = {"winery": 0, "cidery": 0, "brewery": 0}
    for v in venues:
        counts[v["kind"]] = counts.get(v["kind"], 0) + 1

    print(
        f"Wrote {OUT.relative_to(ROOT)} — "
        f"{counts['winery']} wineries, {counts['cidery']} cideries, "
        f"{counts['brewery']} breweries ({len(venues)} total)"
    )
    for w in warnings:
        print(f"WARNING: {w}", file=sys.stderr)
    return 1 if warnings else 0


if __name__ == "__main__":
    raise SystemExit(main())
