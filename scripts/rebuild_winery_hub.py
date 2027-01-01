#!/usr/bin/env python3
"""Rebuild /wineries/ as a filterable directory finder with map + ItemList + FAQ."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STYLE_GUIDES = {"riesling", "sparkling"}
LAKE_VIEW_RE = re.compile(
    r"(lake|bay|water).{0,12}views?|views?.{0,12}(lake|bay|water)",
    re.I,
)


def load_json(name: str):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def esc(s: str) -> str:
    return (
        (s or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def is_active(v: dict) -> bool:
    return (v.get("listingStatus") or "active").lower() == "active"


def trail_filter_key(peninsula: str) -> str:
    p = (peninsula or "").strip().lower()
    if "old mission" in p:
        return "old-mission"
    if "leelanau" in p:
        return "leelanau"
    return "other"


def trail_label(peninsula: str) -> str:
    key = trail_filter_key(peninsula)
    if key == "old-mission":
        return "Old Mission"
    if key == "leelanau":
        return "Leelanau"
    return peninsula or "Other"


def blurb(v: dict, n: int = 140) -> str:
    d = (v.get("description") or "").strip()
    if len(d) <= n:
        return d
    return d[: n - 1].rsplit(" ", 1)[0] + "…"


def lodging_slugs() -> set[str]:
    data = load_json("data-lodging.json")
    out = set()
    for prop in data.get("properties") or []:
        if not prop.get("on_site_winery"):
            continue
        slug = (prop.get("winery_slug") or "").strip()
        if slug:
            out.add(slug)
    return out


def has_lake_view(v: dict) -> bool:
    """Only explicit lake/bay/water view tags from verified venue fields."""
    for tag in list(v.get("amenities") or []) + list(v.get("known_for") or []):
        if LAKE_VIEW_RE.search(tag or ""):
            return True
    return False


def has_sparkling(v: dict) -> bool:
    styles = v.get("wineStyles") or []
    return "sparkling" in styles


def hub_attrs(v: dict, lodging: set[str]) -> list[str]:
    attrs = []
    if v["slug"] in lodging:
        attrs.append("lodging")
    if has_lake_view(v):
        attrs.append("lake-view")
    if has_sparkling(v):
        attrs.append("sparkling")
    return attrs


def card_html(v: dict, lodging: set[str]) -> str:
    hours = v.get("hours") or ""
    status = v.get("hoursStatus") or "call-ahead"
    checked = v.get("hoursCheckedAt") or ""
    trail = trail_filter_key(v.get("peninsula") or "")
    area = trail_label(v.get("peninsula") or "")
    attrs = hub_attrs(v, lodging)
    attr_str = " ".join(attrs)
    tags = []
    for t in (v.get("known_for") or [])[:3]:
        tags.append(f'<span class="venue-tag">{esc(t)}</span>')
    for a in attrs:
        label = {"lodging": "Lodging", "lake-view": "Lake views", "sparkling": "Sparkling"}[a]
        tags.append(f'<span class="venue-tag venue-tag-attr">{label}</span>')
    tags_html = "".join(tags)
    return f'''    <div class="venue-card" data-hours="{esc(hours)}" data-hours-status="{esc(status)}" data-hours-checked="{esc(checked)}" data-hours-slug="{esc(v["slug"])}" data-area="{esc(area.lower())}" data-area-filter="{esc(trail)}" data-hub-attrs="{esc(attr_str)}">
      <div class="venue-card-img wine">🍷</div>
      <div class="venue-card-body">
        <div class="venue-area">{esc(area)}</div>
        <h3>{esc(v["name"])}</h3>
        <p>{esc(blurb(v))}</p>
        <div class="venue-tags">{tags_html}</div>
        <a href="/wineries/{esc(v["slug"])}" class="venue-link">View Details →</a>
      </div>
    </div>
'''


def item_list(venues: list) -> dict:
    elements = []
    for i, v in enumerate(venues, start=1):
        url = f"https://traversecitywinetour.com/wineries/{v['slug']}"
        elements.append(
            {
                "@type": "ListItem",
                "position": i,
                "url": url,
                "name": v["name"],
                "item": url,
            }
        )
    return {
        "@type": "ItemList",
        "name": "Traverse City Wineries",
        "numberOfItems": len(venues),
        "itemListElement": elements,
    }


EXTRA_HUB_CSS = """
.type-tabs{display:flex;gap:0;justify-content:center;background:var(--white);border-bottom:2px solid rgba(74,14,27,0.08);padding:0 40px;}
.type-tab{padding:14px 28px;font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;border:none;background:none;cursor:pointer;color:var(--text-light);border-bottom:3px solid transparent;margin-bottom:-2px;transition:all 0.2s;white-space:nowrap;}
.type-tab.active{color:var(--burgundy);border-bottom-color:var(--burgundy);}
.type-tab-link{text-decoration:none;}
.cards-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;}
.venue-card{background:var(--white);border:1px solid rgba(74,14,27,0.08);border-radius:12px;overflow:hidden;transition:box-shadow 0.3s,transform 0.3s;}
.venue-card:hover{box-shadow:0 8px 32px rgba(74,14,27,0.12);transform:translateY(-3px);}
.venue-card-img{height:140px;background:linear-gradient(135deg,#4A0E1B,#722F37,#C9A96E);display:flex;align-items:center;justify-content:center;font-size:2.5rem;}
.venue-card-img.wine{background:linear-gradient(135deg,#2a0a10,#4A0E1B,#8B3A3A);}
.venue-card-body{padding:20px 22px;}
.venue-area{font-size:0.68rem;letter-spacing:0.18em;text-transform:uppercase;color:var(--gold);margin-bottom:5px;}
.venue-card h3{font-family:'Inter',system-ui,sans-serif;font-size:1.05rem;color:var(--burgundy);margin-bottom:8px;line-height:1.3;}
.venue-card p{font-size:0.84rem;line-height:1.6;color:var(--text-light);margin-bottom:14px;}
.venue-tags{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:14px;}
.venue-tag{font-size:0.63rem;padding:3px 9px;background:var(--cream);border-radius:12px;color:var(--text-light);}
.venue-tag-attr{background:rgba(74,14,27,0.08);color:var(--burgundy);font-weight:600;}
.venue-link{display:inline-flex;align-items:center;gap:5px;font-size:0.72rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;color:var(--burgundy);}
.results-count{font-size:0.82rem;color:var(--text-light);margin-bottom:28px;}
.dir-section{max-width:1340px;margin:0 auto;padding:40px 40px 80px;}
.dir-section h2{font-family:'Inter',system-ui,sans-serif;font-size:1.5rem;color:var(--burgundy);margin-bottom:12px;}
.dir-section p{font-size:1rem;line-height:1.75;color:var(--text);max-width:760px;}
.body-link{color:var(--burgundy);font-weight:600;text-decoration:none;border-bottom:1px solid var(--gold);}
.hub-finder-wrap{max-width:1340px;margin:0 auto;padding:28px 40px 0;}
.hub-filter-bar{display:flex;flex-direction:column;gap:12px;margin-bottom:18px;}
.hub-filter-row{display:flex;flex-wrap:nowrap;gap:8px;align-items:center;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;}
.hub-filter-label{font-size:0.72rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--text-light);margin-right:6px;flex:0 0 auto;}
.hub-filter-bar .filter-btn{padding:10px 16px;font-size:0.72rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--text-light);background:var(--white);border:1px solid rgba(74,14,27,0.12);border-radius:4px;cursor:pointer;flex:0 0 auto;white-space:nowrap;}
.hub-filter-bar .filter-btn.active,.hub-filter-bar .filter-btn:hover{color:var(--cream);background:var(--burgundy);border-color:var(--burgundy);}
.hub-open-today{display:inline-flex;align-items:center;gap:8px;font-size:0.82rem;color:var(--text);cursor:pointer;user-select:none;white-space:nowrap;}
.hub-open-today input{accent-color:var(--burgundy);}
.hub-finder-layout{display:grid;grid-template-columns:1.2fr 0.8fr;gap:24px;align-items:start;margin-bottom:12px;min-width:0;max-width:100%;}
#hubFinderMap{height:420px;width:100%;max-width:100%;border:1px solid rgba(74,14,27,0.08);border-radius:8px;overflow:hidden!important;background:var(--cream-dark);}
.hub-finder-empty{font-size:0.92rem;color:var(--text-light);padding:12px 0 24px;}
.venue-map-pin{width:22px;height:22px;display:flex;align-items:center;justify-content:center;}
.venue-map-dot{width:12px;height:12px;border-radius:50%;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,0.25);}
.venue-map-dot.pin-square{border-radius:2px;}
.venue-map-dot.pin-diamond{border-radius:2px;transform:rotate(45deg);width:10px;height:10px;}
.venue-map-dot.pin-circle{border-radius:50%;}
.leaflet-popup-content-wrapper{border-radius:10px;box-shadow:0 8px 40px rgba(74,14,27,0.15);}
.leaflet-container{overflow:hidden!important;max-width:100%;}
.map-leaflet-popup .map-tooltip-name{font-family:'Inter',system-ui,sans-serif;font-size:1rem;font-weight:600;color:var(--burgundy);}
.map-leaflet-popup .map-tooltip-name a{color:inherit;text-decoration:none;}
.map-leaflet-popup .map-tooltip-detail{font-size:0.78rem;color:var(--text-light);margin-top:6px;line-height:1.45;}
.hub-intro{max-width:860px;margin:0 auto;padding:36px 40px 8px;}
.hub-intro p{font-size:1rem;line-height:1.8;color:var(--text);margin-bottom:14px;}
.hub-intro .jump-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;}
.hub-intro .jump-links a{display:inline-flex;align-items:center;padding:8px 14px;border:1px solid rgba(74,14,27,0.15);border-radius:4px;color:var(--burgundy);text-decoration:none;font-size:0.72rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;}
.faq-block{padding:64px 40px 80px;background:var(--cream);}
.faq-block .faq-inner{max-width:860px;margin:0 auto;}
.faq-item{border-bottom:1px solid rgba(74,14,27,0.1);padding:20px 0;}
.faq-item h3{font-family:'Inter',system-ui,sans-serif;font-size:1.15rem;color:var(--burgundy);margin:0 0 10px;}
.faq-item p{margin:0;line-height:1.75;color:var(--text);}
html,body{max-width:100%;overflow-x:clip;}
.type-tabs,.dir-tabs,.filter-bar,.hub-filter-row{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;justify-content:flex-start;}
@media(max-width:1024px){.cards-grid{grid-template-columns:1fr 1fr;}}
@media(max-width:900px){.hub-finder-layout{grid-template-columns:1fr;}#hubFinderMap{height:300px;}.hub-finder-wrap{padding:20px 16px 0;}}
@media(max-width:768px){.nav-links{display:none;}.cards-grid{grid-template-columns:1fr;}.hub-intro,.faq-block,.dir-section{padding-left:16px;padding-right:16px;}.footer-grid{grid-template-columns:1fr!important;gap:28px;}.footer-bottom{flex-direction:column;gap:12px;align-items:flex-start;}.nav-inner,.type-tabs{padding-left:16px;padding-right:16px;}.top-bar{padding:8px 12px;font-size:0.68rem;line-height:1.4;}}
"""


def base_style() -> str:
    """Reuse :root + nav/footer chrome from the current winery hub when present."""
    src = (ROOT / "wineries/index.html").read_text(encoding="utf-8")
    style_m = re.search(r"<style>(.*?)</style>", src, re.S)
    if not style_m:
        return f"<style>\n{EXTRA_HUB_CSS}\n</style>"
    body = style_m.group(1)
    # On regenerate, strip previously injected finder CSS (marker: .type-tabs directory chrome).
    marker = "\n.type-tabs{"
    if ".hub-finder-wrap{" in body and marker in body:
        body = body.split(marker, 1)[0]
    if ".hub-finder-wrap{" not in body:
        body = body.rstrip() + "\n" + EXTRA_HUB_CSS
    return f"<style>\n{body}\n</style>"


def winery_hub(venues: list, cider_n: int, brew_n: int, lodging: set[str]) -> str:
    n = len(venues)
    om = sum(1 for v in venues if trail_filter_key(v.get("peninsula") or "") == "old-mission")
    lee = sum(1 for v in venues if trail_filter_key(v.get("peninsula") or "") == "leelanau")
    other = n - om - lee
    lodging_n = sum(1 for v in venues if v["slug"] in lodging)
    lake_n = sum(1 for v in venues if has_lake_view(v))
    spark_n = sum(1 for v in venues if has_sparkling(v))

    title = "Traverse City Wineries Map & Hours | Directory"
    meta = (
        f"Traverse City wineries directory — {n} tasting rooms on Old Mission and Leelanau. "
        "Filter by trail or open today, browse the map, then open each winery page."
    )
    cards = "\n".join(card_html(v, lodging) for v in venues)
    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": "https://traversecitywinetour.com/wineries/",
                "url": "https://traversecitywinetour.com/wineries/",
                "name": title,
                "description": meta,
                "isPartOf": {"@id": "https://traversecitywinetour.com/#website"},
            },
            item_list(venues),
            {
                "@type": "BreadcrumbList",
                "@id": "https://traversecitywinetour.com/wineries/#breadcrumbs",
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": 1,
                        "name": "Home",
                        "item": "https://traversecitywinetour.com/",
                    },
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": "Wineries",
                        "item": "https://traversecitywinetour.com/wineries/",
                    },
                ],
            },
            {
                "@type": "FAQPage",
                "@id": "https://traversecitywinetour.com/wineries/#faq",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": "How many wineries are in Traverse City?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": (
                                f"This directory lists {n} active tasting rooms across Old Mission "
                                f"({om}) and Leelanau ({lee}). Counts shift as rooms open or pause "
                                "seasonally — filter the map for open today with verified hours."
                            ),
                        },
                    },
                    {
                        "@type": "Question",
                        "name": "Which peninsula is best for first-timers?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": (
                                "Old Mission is the easiest first day: fewer miles between stops and "
                                "a straight Center Road corridor. Leelanau rewards a second day or "
                                "visitors who want sparkling wine and more countryside variety."
                            ),
                        },
                    },
                    {
                        "@type": "Question",
                        "name": "Are Traverse City wineries open in winter?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": (
                                "Many stay open year-round with shorter hours; some lean on "
                                "appointments. Use Open today on this directory or the Wineries open "
                                "in winter planner. Always call ahead after a storm."
                            ),
                        },
                    },
                    {
                        "@type": "Question",
                        "name": "Do I need reservations for wine tasting?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": (
                                "Walk-ins are common on quieter weekdays, but weekends, harvest, and "
                                "holidays fill fast — especially for larger groups or seated "
                                "experiences. Check each winery page and book when a room lists "
                                "appointments."
                            ),
                        },
                    },
                    {
                        "@type": "Question",
                        "name": "How do I get between wineries?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": (
                                "Self-drive works if you designate a sober driver. Rideshares are "
                                "unreliable on the peninsulas. Most visitors hire a private driver "
                                "or group shuttle through a local wine tour operator."
                            ),
                        },
                    },
                    {
                        "@type": "Question",
                        "name": "How many wineries can I visit in one day?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": (
                                "Plan on three to four tastings with travel and a meal. Five-plus "
                                "stops rush the experience and raise alcohol and timing risk."
                            ),
                        },
                    },
                ],
            },
        ],
    }
    style = base_style()
    other_btn = ""
    if other > 0:
        other_btn = (
            f'\n      <button type="button" class="filter-btn" data-hub-area="other" '
            f'aria-pressed="false">Other ({other})</button>'
        )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-374F6WS33Y"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('js', new Date());
  gtag('config', 'G-374F6WS33Y');
</script>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(title)}</title>
<meta name="description" content="{esc(meta)}">
<link rel="canonical" href="https://traversecitywinetour.com/wineries/">
<meta name="robots" content="index, follow">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Traverse City Wine Tour">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(meta)}">
<meta property="og:url" content="https://traversecitywinetour.com/wineries/">
<meta property="og:image" content="https://traversecitywinetour.com/vineyard.jpg">
<meta property="og:image:alt" content="Vineyards in Traverse City wine country, Michigan">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(meta)}">
<meta name="twitter:image" content="https://traversecitywinetour.com/vineyard.jpg">
<link rel="stylesheet" href="/css/fonts.css">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script src="/js/map-basemap.js"></script>
{style}
</head>
<body>
<script type="application/ld+json">
{json.dumps(schema, indent=2, ensure_ascii=False)}
</script>

<div class="top-bar">Michigan's #1 Wine Destination &nbsp;·&nbsp; {n} Wineries &nbsp;·&nbsp; Cideries &nbsp;·&nbsp; Breweries</div>
<nav id="mainNav">
  <div class="nav-inner">
    <a href="/" class="logo"><img src="/logo.svg" alt="Traverse City Wine Guide" height="44" style="display:block;"></a>
    <ul class="nav-links">
      <li><a href="/wineries/">Wineries</a></li>
      <li><a href="/cideries/">Cideries</a></li>
      <li><a href="/breweries/">Breweries</a></li>
      <li><a href="/journal/">Journal</a></li>
      <li><a href="/plan-your-day">Plan Your Day</a></li>
      <li><a href="/wine-tours" class="nav-cta">Book a Tour</a></li>
    </ul>
  </div>
</nav>
<section class="page-hero">
  <div class="page-hero-bg"></div>
  <div class="page-hero-content">
    <div class="page-hero-tag">Winery Directory + Map</div>
    <h1>Traverse City <em>Wineries</em></h1>
    <p class="page-hero-desc">Filter {n} tasting rooms by trail or open today, pin them on the map, then open each winery page for hours and a driver quote.</p>
  </div>
</section>
<div class="breadcrumbs"><a href="/">Home</a><span>›</span><span class="current">All Wineries</span></div>
<div class="type-tabs">
  <button class="type-tab active">Wineries ({n})</button>
  <a href="/cideries/" class="type-tab-link"><button class="type-tab">Cideries ({cider_n})</button></a>
  <a href="/breweries/" class="type-tab-link"><button class="type-tab">Breweries ({brew_n})</button></a>
</div>
<div id="openThisWeek" data-otw-scope="directory"></div>

<section class="hub-intro" aria-label="How to use this directory">
  <p>Old Mission ({om}) is the compact Center Road loop; Leelanau ({lee}) spreads west through Suttons Bay, Lake Leelanau, and Northport. Use trail filters and <strong>Open today</strong> (verified hours only) to shape a realistic list, then deepen the day on <a class="body-link" href="/plan-your-day">Plan Your Day</a> or the full <a class="body-link" href="/winery-map">winery map</a>.</p>
  <div class="jump-links">
    <a href="/wineries/?area=old-mission">Old Mission filter</a>
    <a href="/wineries/?area=leelanau">Leelanau filter</a>
    <a href="/old-mission-peninsula">Old Mission trail planner</a>
    <a href="/leelanau-peninsula">Leelanau trail planner</a>
    <a href="/wineries/?attr=sparkling">Sparkling rooms</a>
    <a href="/wineries/?attr=lodging">Winery lodging</a>
    <a href="/journal/best-lake-view-wineries-traverse-city">Lake &amp; bay views</a>
    <a href="/wineries/riesling">Michigan Riesling guide</a>
    <a href="/wineries/sparkling">Sparkling wine guide</a>
    <a href="/wineries-open-in-winter">Open in winter</a>
    <a href="#winery-faq">FAQ</a>
  </div>
</section>

<div class="hub-finder-wrap" data-venue-hub data-hub-kind="winery">
  <div class="hub-filter-bar">
    <div class="hub-filter-row" role="group" aria-label="Filter by trail">
      <span class="hub-filter-label">Trail</span>
      <button type="button" class="filter-btn active" data-hub-area="all" aria-pressed="true">All ({n})</button>
      <button type="button" class="filter-btn" data-hub-area="old-mission" aria-pressed="false">Old Mission ({om})</button>
      <button type="button" class="filter-btn" data-hub-area="leelanau" aria-pressed="false">Leelanau ({lee})</button>{other_btn}
    </div>
    <div class="hub-filter-row" role="group" aria-label="Filter by verified attributes">
      <span class="hub-filter-label">Attrs</span>
      <button type="button" class="filter-btn" data-hub-attr="lodging" aria-pressed="false">Lodging ({lodging_n})</button>
      <button type="button" class="filter-btn" data-hub-attr="lake-view" aria-pressed="false">Lake views ({lake_n})</button>
      <button type="button" class="filter-btn" data-hub-attr="sparkling" aria-pressed="false">Sparkling ({spark_n})</button>
    </div>
    <div class="hub-filter-row">
      <label class="hub-open-today"><input type="checkbox" id="hubOpenToday"> Open today (verified hours)</label>
    </div>
  </div>
  <p class="results-count" id="hubFinderCount">{n} wineries — Old Mission and Leelanau</p>
  <div class="hub-finder-layout">
    <div class="cards-grid" id="hubFinderGrid">
{cards}    </div>
    <div id="hubFinderMap" role="img" aria-label="Map of Traverse City wineries"></div>
  </div>
  <p class="hub-finder-empty" id="hubFinderEmpty" hidden>No wineries match those filters. Try another trail or clear Open today / attributes.</p>
</div>

<section class="dir-section hub-extra" style="padding-top:12px;">
  <h2>Plan a tasting day</h2>
  <p>Three to four stops is a full day with travel and a meal. Sequence Old Mission or Leelanau in <a class="body-link" href="/plan-your-day">Plan Your Day</a>, compare operators on <a class="body-link" href="/wine-tours">wine tours</a>, or sleep on-site via the <a class="body-link" href="/where-to-stay">winery lodging finder</a>.</p>
</section>

<section class="winery-tour-cta-band" aria-label="Request a guided tour">
  <div class="winery-tour-cta-band-inner">
    <div class="winery-tour-cta-copy">
      <h2>Want a driver for the wine trail?</h2>
      <p>Tell us your date and group size for a private-tour quote, or browse sample routes on wine tours.</p>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
      <a href="/wine-tours" class="winery-tour-cta" style="text-decoration:none;">Browse wine tours</a>
      <button type="button" class="winery-tour-cta" data-tour-quote data-tour-interest="Wine tour" data-operator="Wine tour quote" data-tour-label="Traverse City wine tour">Get a wine tour quote</button>
    </div>
  </div>
</section>

<section id="winery-faq" class="faq-block">
  <div class="faq-inner">
    <div class="section-tag" style="margin-bottom:12px;">FAQ</div>
    <h2 style="font-family:'Inter',system-ui,sans-serif;font-size:clamp(1.6rem,3vw,2.2rem);font-weight:500;color:var(--burgundy);line-height:1.2;margin-bottom:28px;">Traverse City wineries — common questions</h2>
    <div class="faq-item">
      <h3>How many wineries are in Traverse City?</h3>
      <p>This directory lists {n} active tasting rooms across Old Mission ({om}) and Leelanau ({lee}). Counts shift as rooms open or pause seasonally — use Open today for verified hours.</p>
    </div>
    <div class="faq-item">
      <h3>Which peninsula is best for first-timers?</h3>
      <p>Old Mission is the easiest first day: fewer miles between stops and a straight Center Road corridor. Leelanau rewards a second day or visitors who want sparkling wine and more countryside variety. Compare both in our <a class="body-link" href="/journal/old-mission-vs-leelanau">Old Mission vs Leelanau guide</a>.</p>
    </div>
    <div class="faq-item">
      <h3>Are Traverse City wineries open in winter?</h3>
      <p>Many stay open year-round with shorter hours; some lean on appointments. Pick a date on our <a class="body-link" href="/wineries-open-in-winter">wineries open in winter</a> planner, or read the <a class="body-link" href="/journal/winter-wine-trail">winter wine trail guide</a>. Always call ahead after a storm.</p>
    </div>
    <div class="faq-item">
      <h3>Do I need reservations for wine tasting?</h3>
      <p>Walk-ins are common on quieter weekdays, but weekends, harvest, and holidays fill fast — especially for larger groups or seated experiences. Check each winery page and book when a room lists appointments.</p>
    </div>
    <div class="faq-item">
      <h3>How do I get between wineries?</h3>
      <p>Self-drive works if you designate a sober driver. Rideshares are unreliable on the peninsulas. Most visitors hire a private driver or group shuttle — start with <a class="body-link" href="/wine-tours">Traverse City wine tours</a>.</p>
    </div>
    <div class="faq-item">
      <h3>How many wineries can I visit in one day?</h3>
      <p>Plan on three to four tastings with travel and a meal. Five-plus stops rush the experience and raise alcohol and timing risk. Use <a class="body-link" href="/plan-your-day">Plan Your Day</a> to check drive times before you lock the order.</p>
    </div>
  </div>
</section>

<footer>
  <div class="footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <a href="/"><img src="/logo.svg" alt="Traverse City Wine Guide" height="44" style="display:block;"></a>
        <p>Practical guides to Traverse City wine country: wineries, tours, lodging, and day planning for Old Mission and Leelanau.</p>
      </div>
      <div class="footer-col"><h4>Explore</h4><ul>
        <li><a href="/wineries/">All Wineries</a></li>
        <li><a href="/cideries/">Cideries</a></li>
        <li><a href="/breweries/">Breweries</a></li>
        <li><a href="/old-mission-peninsula">Old Mission Peninsula</a></li>
        <li><a href="/leelanau-peninsula">Leelanau Peninsula</a></li>
      </ul></div>
      <div class="footer-col"><h4>Plan Your Trip</h4><ul>
        <li><a href="/wine-tours">Wine Tours</a></li>
        <li><a href="/where-to-stay">Hotels &amp; Lodging</a></li>
        <li><a href="/plan-your-visit">Visitor Guide</a></li>
        <li><a href="/plan-your-day">Plan Your Day</a></li>
        <li><a href="/winery-map">Winery Map</a></li>
      </ul></div>
      <div class="footer-col"><h4>Resources</h4><ul>
        <li><a href="/journal/">Wine Country Journal</a></li>
        <li><a href="/advertise">Advertise With Us</a></li>
        <li><a href="/contact">Contact</a></li>
      </ul></div>
    </div>
    <div class="footer-bottom">
      <span>&copy; 2026 TraverseCityWineTour.com &middot; All Rights Reserved &middot; Built by <a href="https://solutionstud.io/" target="_blank" rel="noopener">Solution Studio</a></span>
      <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/sitemap">Sitemap</a>
    </div>
  </div>
</footer>
<script>
const nav=document.getElementById('mainNav');
window.addEventListener('scroll',()=>{{nav.classList.toggle('scrolled',window.scrollY>10);}});
</script>
<script src="/js/my-day.js" defer></script>
<script src="/js/leads.js" defer></script>
<script src="/js/venue-hours-data.js" defer></script>
<script src="/js/hours.js" defer></script>
<script src="/js/open-this-week.js" defer></script>
<script src="/js/venue-map-data.js" defer></script>
<script src="/js/venue-hub-finder.js" defer></script>
</body>
</html>
"""


def main() -> None:
    lodging = lodging_slugs()
    wineries = [
        w
        for w in load_json("data-wineries.json")["wineries"]
        if is_active(w) and w.get("slug") not in STYLE_GUIDES
    ]
    cideries = [v for v in load_json("data-cideries.json") if is_active(v)]
    breweries = [v for v in load_json("data-breweries.json") if is_active(v)]
    wineries.sort(key=lambda v: v["name"].lower())
    html = winery_hub(wineries, len(cideries), len(breweries), lodging)
    (ROOT / "wineries/index.html").write_text(html, encoding="utf-8")
    lake = [w["slug"] for w in wineries if has_lake_view(w)]
    spark = [w["slug"] for w in wineries if has_sparkling(w)]
    lodge = sorted(s for s in lodging if any(w["slug"] == s for w in wineries))
    print(
        f"winery hub rebuilt: {len(wineries)} wineries "
        f"(OM={sum(1 for w in wineries if trail_filter_key(w.get('peninsula') or '') == 'old-mission')}, "
        f"Lee={sum(1 for w in wineries if trail_filter_key(w.get('peninsula') or '') == 'leelanau')}); "
        f"lodging={len(lodge)} {lodge}; lake-view={len(lake)} {lake}; sparkling={len(spark)} {spark}"
    )


if __name__ == "__main__":
    main()
