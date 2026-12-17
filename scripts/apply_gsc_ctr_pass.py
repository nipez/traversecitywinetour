#!/usr/bin/env python3
"""GSC page-2 CTR pass: tighten titles, meta, OG/Twitter, and light H1/intro edits.

Targets high-impression URLs sitting roughly in positions 6–17.
Idempotent-ish: set_meta_bundle always writes the intended copy.
"""
from __future__ import annotations

import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def esc_attr(s: str) -> str:
    return (
        s.replace("&", "&amp;")
        .replace('"', "&quot;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def unescape(s: str) -> str:
    return html.unescape(s)


def set_meta_bundle(text: str, new_title: str, new_desc: str) -> str:
    m = re.search(r"<title>(.*?)</title>", text, re.S)
    if m:
        text = text[: m.start(1)] + esc_attr(new_title) + text[m.end(1) :]
    for prop in ('property="og:title"', 'name="twitter:title"'):
        pat = rf'(<meta {prop} content=")(.*?)(">)'
        m = re.search(pat, text)
        if m:
            text = text[: m.start(2)] + esc_attr(new_title) + text[m.end(2) :]
    for prop in (
        'name="description"',
        'property="og:description"',
        'name="twitter:description"',
    ):
        pat = rf'(<meta {prop} content=")(.*?)(">)'
        m = re.search(pat, text)
        if m:
            text = text[: m.start(2)] + esc_attr(new_desc) + text[m.end(2) :]
    return text


def replace_once(text: str, old: str, new: str) -> str:
    if old not in text:
        print(f"  skip replace (not found): {old[:80]!r}")
        return text
    return text.replace(old, new, 1)


PAGES: list[dict] = [
    {
        "path": "wineries/chateau-grand-traverse.html",
        "title": "Chateau Grand Traverse Winery | Hours & Visit Tips",
        "desc": (
            "Visit Chateau Grand Traverse on Old Mission Peninsula: tasting room hours, "
            "estate wines, what to try, and how to add it to a Traverse City wine day."
        ),
        "intro_old": None,
        "intro_new": None,
    },
    {
        "path": "journal/winter-wine-trail.html",
        "title": "Wineries Open in Winter | Traverse City Wine Trail",
        "desc": (
            "See which Traverse City wineries are open in winter: month-by-month counts, "
            "a date picker for Old Mission and Leelanau, and a short tasting-day plan."
        ),
        "h1_old": "Wineries open <em>this winter</em>",
        "h1_new": "Traverse City wineries open <em>in winter</em>",
    },
    {
        "path": "breweries/index.html",
        "title": "Best Breweries in Traverse City | Beer Gardens & More",
        "desc": (
            "Find the best breweries in Traverse City — downtown taprooms, beer gardens, "
            "and brewpubs across TC, Leelanau, and nearby, with hours and tasting tips."
        ),
        "h1_old": "Traverse City Breweries",
        "h1_new": "Best Breweries in Traverse City",
    },
    {
        "path": "wineries/black-star-farms.html",
        "title": "Black Star Farms Winery | Hours, Flights & Tours",
        "desc": (
            "Plan a visit to Black Star Farms in Suttons Bay: tasting room hours, wine "
            "and spirit flights, inn lodging, and nearby Leelanau wine-tour stops."
        ),
    },
    {
        "path": "winery-map.html",
        "title": "Traverse City Winery Map | Old Mission & Leelanau",
        "desc": (
            "Interactive map of Traverse City wineries on Old Mission and Leelanau — "
            "plus cideries and breweries. Zoom, filter by hours, and plan tasting stops."
        ),
        "h1_old": "Traverse City Wineries <em>Map</em>: 34 Old Mission &amp; Leelanau Stops",
        "h1_new": "Traverse City <em>Winery Map</em>: Old Mission &amp; Leelanau",
    },
    {
        "path": "cideries/index.html",
        "title": "Hard Cider Traverse City | Best Local Cideries",
        "desc": (
            "Hard cider near Traverse City: tasting rooms from Tandem Ciders on Leelanau "
            "to downtown Taproot and Left Foot Charley — hours, styles, and visit tips."
        ),
        "h1_old": "Traverse City Cideries",
        "h1_new": "Hard Cider &amp; Cideries Near Traverse City",
    },
    {
        "path": "journal/harvest-season-traverse-city.html",
        "title": "Traverse City Harvest Season | Fall Winery Guide",
        "desc": (
            "Plan a Traverse City harvest-season wine trip: the best fall wineries, "
            "when grapes come in, what to expect in tasting rooms, and how to book a day."
        ),
    },
    {
        "path": "journal/l-mawby-michigan-sparkling-wine.html",
        "title": "L. Mawby Sparkling Wine | Michigan's Bubbly Icon",
        "desc": (
            "Why L. Mawby leads Michigan sparkling wine — what to taste in Suttons Bay, "
            "how the Methode Cap Classique differs, and tips for your Leelanau wine stop."
        ),
    },
    {
        "path": "cideries/tandem-ciders.html",
        "title": "Tandem Ciders | Suttons Bay Hard Cider Tasting",
        "desc": (
            "Visit Tandem Ciders in Suttons Bay for small-batch hard cider from Leelanau "
            "and Old Mission apples — hours, what to taste, and how to add it to your day."
        ),
    },
    {
        "path": "wineries/l-mawby.html",
        "title": "L. Mawby Winery | Sparkling Wine Hours & Flights",
        "desc": (
            "Visit L. Mawby in Suttons Bay for Michigan sparkling wine flights, tasting "
            "room hours, reservation tips, and nearby Leelanau Peninsula wine stops."
        ),
    },
    {
        "path": "where-to-stay.html",
        "title": "Where to Stay in Traverse City Wine Country",
        "desc": (
            "Where to stay for a Traverse City wine trip — winery inns on Old Mission "
            "and Leelanau, hotels near the trails, and lodging that pairs with tasting days."
        ),
        "h1_old": "Stay at a <em>Traverse City</em> Winery",
        "h1_new": "Where to Stay in <em>Traverse City</em> Wine Country",
    },
    {
        "path": "breweries/north-peak-brewing.html",
        "title": "North Peak Brewing | Downtown Traverse City Beer",
        "desc": (
            "North Peak Brewing Company in downtown Traverse City — a candy-factory "
            "brewpub with local favorites, food, hours, and tips for pairing with wine day."
        ),
    },
    {
        "path": "index.html",
        "title": "Traverse City Wine Tours | Private Drivers & Shuttles",
        "desc": (
            "Book Traverse City wine tours with private drivers or group shuttles on "
            "Old Mission and Leelanau. Custom itineraries across 34+ wineries — get a quote."
        ),
    },
]


def apply_h1(text: str, old: str | None, new: str | None) -> str:
    if not old or not new:
        return text
    return replace_once(text, f"<h1>{old}</h1>", f"<h1>{new}</h1>")


def main() -> None:
    for page in PAGES:
        path = ROOT / page["path"]
        text = path.read_text(encoding="utf-8")
        title = page["title"]
        desc = page["desc"]
        assert len(title) <= 62, f"{page['path']} title too long ({len(title)}): {title}"
        if not (140 <= len(desc) <= 170):
            print(f"  warn: {page['path']} desc length {len(desc)} (target ~145–155)")
        text = set_meta_bundle(text, title, desc)
        text = apply_h1(text, page.get("h1_old"), page.get("h1_new"))
        if page.get("intro_old") and page.get("intro_new"):
            text = replace_once(text, page["intro_old"], page["intro_new"])

        if page["path"] == "winery-map.html":
            text = replace_once(
                text,
                '<p class="page-hero-desc">Discover tasting rooms, cideries, and breweries across both peninsulas. Zoom, filter, and plan your next stop.</p>',
                '<p class="page-hero-desc">Map of Traverse City wineries on Old Mission and Leelanau — plus cideries and breweries. Zoom, filter by hours, and plan tasting stops.</p>',
            )
            # Keep JSON-LD description in sync with meta
            text = text.replace(
                '"description": "Interactive map of 34 Traverse City wineries on Old Mission and Leelanau Peninsulas. Zoom, filter by style or hours, and plan tasting stops."',
                f'"description": "{desc}"',
            )
        if page["path"] == "where-to-stay.html":
            text = replace_once(
                text,
                '<p class="page-hero-desc">On-site inns and B&amp;Bs on Old Mission and Leelanau, plus a few hotels near the wine trails.</p>',
                '<p class="page-hero-desc">Winery inns, trail-side hotels, and stays that pair with Old Mission and Leelanau tasting days.</p>',
            )
        if page["path"] == "index.html":
            text = text.replace(
                "Book a private or group wine tour on Old Mission or Leelanau. Local drivers, custom itineraries, and 40+ wineries. Get a quote today.",
                desc,
            )

        path.write_text(text, encoding="utf-8")
        print(f"updated {page['path']} ({len(title)}c title, {len(desc)}c desc)")


if __name__ == "__main__":
    main()
