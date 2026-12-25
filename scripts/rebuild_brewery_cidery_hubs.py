#!/usr/bin/env python3
"""Rebuild /breweries/ and /cideries/ hubs as filterable finders with map + ItemList."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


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


def area_filter_key(area: str) -> str:
    a = (area or "").lower()
    if "old mission" in a:
        return "old-mission"
    if any(x in a for x in ("leelanau", "suttons bay", "cedar", "lake leelanau")):
        return "leelanau"
    if any(
        x in a
        for x in ("bellaire", "elk rapids", "lake ann", "nearby", "acme", "williamsburg")
    ):
        return "nearby"
    return "in-town"


def blurb(v: dict, n: int = 140) -> str:
    d = (v.get("description") or "").strip()
    if len(d) <= n:
        return d
    return d[: n - 1].rsplit(" ", 1)[0] + "…"


def card_html(v: dict, kind: str, emoji: str) -> str:
    folder = "breweries" if kind == "brewery" else "cideries"
    area = v.get("area") or ""
    hours = v.get("hours") or ""
    status = v.get("hoursStatus") or "call-ahead"
    checked = v.get("hoursCheckedAt") or ""
    tags = "".join(
        f'<span class="venue-tag">{esc(t)}</span>' for t in (v.get("known_for") or [])[:3]
    )
    img_class = "beer" if kind == "brewery" else "cider"
    card_class = "venue-card" if kind == "brewery" else f"venue-card {img_class}"
    return f'''    <div class="{card_class}" data-hours="{esc(hours)}" data-hours-status="{esc(status)}" data-hours-checked="{esc(checked)}" data-hours-slug="{esc(v["slug"])}" data-area="{esc(area.lower())}" data-area-filter="{area_filter_key(area)}">
      <div class="venue-card-img{" " + img_class if kind == "cidery" else ""}">{emoji}</div>
      <div class="venue-card-body">
        <div class="venue-area">{esc(area)}</div>
        <h3>{esc(v["name"])}</h3>
        <p>{esc(blurb(v))}</p>
        <div class="venue-tags">{tags}</div>
        <a href="/{folder}/{esc(v["slug"])}" class="venue-link">View Details →</a>
      </div>
    </div>
'''


def item_list(venues: list, kind: str, name: str) -> dict:
    folder = "breweries" if kind == "brewery" else "cideries"
    elements = []
    for i, v in enumerate(venues, start=1):
        url = f"https://traversecitywinetour.com/{folder}/{v['slug']}"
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
        "name": name,
        "numberOfItems": len(venues),
        "itemListElement": elements,
    }


EXTRA_HUB_CSS = """
.hub-finder-wrap{max-width:1340px;margin:0 auto;padding:28px 40px 0;}
.hub-filter-bar{display:flex;flex-direction:column;gap:12px;margin-bottom:18px;}
.hub-filter-row{display:flex;flex-wrap:nowrap;gap:8px;align-items:center;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;}
.hub-filter-label{font-size:0.72rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--text-light);margin-right:6px;flex:0 0 auto;}
.hub-filter-bar .filter-btn{padding:10px 16px;font-size:0.72rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--text-light);background:var(--white);border:1px solid rgba(74,14,27,0.12);border-radius:4px;cursor:pointer;flex:0 0 auto;white-space:nowrap;}
.hub-filter-bar .filter-btn.active,.hub-filter-bar .filter-btn:hover{color:var(--cream);background:var(--burgundy);border-color:var(--burgundy);}
.hub-open-today{display:inline-flex;align-items:center;gap:8px;font-size:0.82rem;color:var(--text);cursor:pointer;user-select:none;}
.hub-open-today input{accent-color:var(--burgundy);}
.hub-finder-layout{display:grid;grid-template-columns:1.2fr 0.8fr;gap:24px;align-items:start;margin-bottom:12px;min-width:0;max-width:100%;}
#hubFinderMap{height:420px;width:100%;max-width:100%;border:1px solid rgba(74,14,27,0.08);border-radius:8px;overflow:hidden!important;background:var(--cream-dark);}
.hub-finder-empty{font-size:0.92rem;color:var(--text-light);padding:12px 0 24px;}
.venue-map-pin{width:22px;height:22px;display:flex;align-items:center;justify-content:center;}
.venue-map-dot{width:12px;height:12px;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,0.25);}
.venue-map-dot.pin-square{border-radius:2px;}
.venue-map-dot.pin-diamond{border-radius:2px;transform:rotate(45deg);width:10px;height:10px;}
.leaflet-popup-content-wrapper{border-radius:10px;box-shadow:0 8px 40px rgba(74,14,27,0.15);}
.leaflet-container{overflow:hidden!important;max-width:100%;}
.map-leaflet-popup .map-tooltip-name{font-family:'Inter',system-ui,sans-serif;font-size:1rem;font-weight:600;color:var(--burgundy);}
.map-leaflet-popup .map-tooltip-name a{color:inherit;text-decoration:none;}
.map-leaflet-popup .map-tooltip-detail{font-size:0.78rem;color:var(--text-light);margin-top:6px;line-height:1.45;}
html,body{max-width:100%;overflow-x:clip;}
.type-tabs,.dir-tabs,.filter-bar{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;justify-content:flex-start;}
@media(max-width:900px){.hub-finder-layout{grid-template-columns:1fr;}#hubFinderMap{height:300px;}.hub-finder-wrap{padding:20px 16px 0;}}
@media(max-width:768px){.footer-grid{grid-template-columns:1fr!important;gap:28px;}.footer-bottom{flex-direction:column;gap:12px;align-items:flex-start;}.nav-inner,.type-tabs,.dir-tabs,.filter-bar{padding-left:16px;padding-right:16px;}.top-bar{padding:8px 12px;font-size:0.68rem;line-height:1.4;}}
"""


def brewery_hub(venues: list, winery_n: int, cider_n: int) -> str:
    n = len(venues)
    title = "Traverse City Breweries Map & Hours | Craft Beer Directory"
    meta = (
        f"Traverse City breweries map and hours — {n} taprooms across downtown, "
        "Leelanau, Old Mission, and nearby. Filter by area or open today, then open each brewery page."
    )
    cards = "\n".join(card_html(v, "brewery", "🍺") for v in venues)
    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": "https://traversecitywinetour.com/breweries/",
                "url": "https://traversecitywinetour.com/breweries/",
                "name": title,
                "description": meta,
                "isPartOf": {"@id": "https://traversecitywinetour.com/#website"},
            },
            item_list(venues, "brewery", "Traverse City Breweries"),
            {
                "@type": "BreadcrumbList",
                "@id": "https://traversecitywinetour.com/breweries/#breadcrumbs",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://traversecitywinetour.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Breweries", "item": "https://traversecitywinetour.com/breweries/"},
                ],
            },
        ],
    }
    style_src = (ROOT / "breweries/index.html").read_text(encoding="utf-8")
    # After first rebuild, keep regenerating from current file's style block
    style_m = re.search(r"<style>.*?</style>", style_src, re.S)
    style = style_m.group(0) if style_m else "<style></style>"
    if ".hub-finder-wrap" not in style:
        style = style.replace("</style>", EXTRA_HUB_CSS + "</style>")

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
<link rel="canonical" href="https://traversecitywinetour.com/breweries/">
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
<meta property="og:url" content="https://traversecitywinetour.com/breweries/">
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

<div class="top-bar">Michigan's #1 Wine Destination &nbsp;·&nbsp; 40+ Wineries &nbsp;·&nbsp; Cideries &nbsp;·&nbsp; Breweries</div>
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
<div class="page-hero">
  <div class="hero-tag">Traverse City Craft Beer</div>
  <h1>Traverse City Breweries Map &amp; Hours</h1>
  <p>Find taprooms downtown, on the peninsulas, and nearby — filter by area or open today, then open each brewery page for address, verified hours, and a driver quote.</p>
</div>
<div class="type-tabs">
  <a href="/wineries/" class="type-tab-link"><button class="type-tab">Wineries ({winery_n})</button></a>
  <a href="/cideries/" class="type-tab-link"><button class="type-tab">Cideries ({cider_n})</button></a>
  <button class="type-tab active">Breweries ({n})</button>
</div>
<div id="openThisWeek" data-otw-scope="directory"></div>
<div class="hub-finder-wrap" data-venue-hub data-hub-kind="brewery">
  <div class="hub-filter-bar">
    <div class="hub-filter-row" role="group" aria-label="Filter by area">
      <span class="hub-filter-label">Area</span>
      <button type="button" class="filter-btn active" data-hub-area="all" aria-pressed="true">All</button>
      <button type="button" class="filter-btn" data-hub-area="in-town" aria-pressed="false">In town</button>
      <button type="button" class="filter-btn" data-hub-area="old-mission" aria-pressed="false">Old Mission</button>
      <button type="button" class="filter-btn" data-hub-area="leelanau" aria-pressed="false">Leelanau</button>
      <button type="button" class="filter-btn" data-hub-area="nearby" aria-pressed="false">Nearby</button>
    </div>
    <div class="hub-filter-row">
      <label class="hub-open-today"><input type="checkbox" id="hubOpenToday"> Open today (verified hours)</label>
    </div>
  </div>
  <p class="results-count" id="hubFinderCount">{n} breweries — downtown TC, Leelanau, Old Mission, and nearby</p>
  <div class="hub-finder-layout">
    <div class="cards-grid" id="hubFinderGrid">
{cards}    </div>
    <div id="hubFinderMap" role="img" aria-label="Map of Traverse City breweries"></div>
  </div>
  <p class="hub-finder-empty" id="hubFinderEmpty" hidden>No breweries match those filters. Try another area or clear Open today.</p>
</div>

<section class="dir-section hub-extra" style="padding-top:12px;">
  <h2>Plan a brewery day</h2>
  <p>Compare brew-capable operators and sample routes on <a class="body-link" href="/brewery-tours">brewery tours</a>, plot mixed wine-and-beer stops on the <a class="body-link" href="/winery-map">winery map</a>, or request a quote with your date and group size.</p>
</section>

<section class="winery-tour-cta-band" aria-label="Request a guided tour">
  <div class="winery-tour-cta-band-inner">
    <div class="winery-tour-cta-copy">
      <h2>Planning a day that includes breweries?</h2>
      <p>Compare brew-capable operators and sample routes on <a href="/brewery-tours" style="color:inherit;text-decoration:underline;">brewery tours</a>, or tell us your date and group size for a quote.</p>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
      <a href="/brewery-tours" class="winery-tour-cta" style="text-decoration:none;">Plan brewery tours</a>
      <button type="button" class="winery-tour-cta" data-tour-quote data-tour-interest="Brewery tour" data-operator="Brewery tour quote" data-tour-label="Traverse City brewery tour">Get a brewery tour quote</button>
    </div>
  </div>
</section>
<footer>
  <div class="footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <a href="/"><img src="/logo.svg" alt="Traverse City Wine Guide" height="44" style="display:block;"></a>
        <p>Your complete guide to wine, cider, and craft beer in Michigan's premier northern destination.</p>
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
        <li><a href="/brewery-tours">Brewery Tours</a></li>
        <li><a href="/where-to-stay">Hotels &amp; Lodging</a></li>
        <li><a href="/plan-your-visit">Visitor Guide</a></li>
        <li><a href="/plan-your-day">Plan Your Day</a></li>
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


def cidery_hub(venues: list, winery_n: int, brew_n: int) -> str:
    n = len(venues)
    title = "Traverse City Cideries | Hard Cider Map & Hours"
    meta = (
        f"Traverse City cideries directory — {n} hard-cider tasting rooms from downtown "
        "Taproot to Leelanau orchard cideries. Filter by area or open today, with map pins and hours."
    )
    cards = "\n".join(card_html(v, "cidery", "🍎") for v in venues)
    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": "https://traversecitywinetour.com/cideries/",
                "url": "https://traversecitywinetour.com/cideries/",
                "name": title,
                "description": meta,
                "isPartOf": {"@id": "https://traversecitywinetour.com/#website"},
            },
            item_list(venues, "cidery", "Traverse City Cideries"),
            {
                "@type": "BreadcrumbList",
                "@id": "https://traversecitywinetour.com/cideries/#breadcrumbs",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://traversecitywinetour.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Cideries", "item": "https://traversecitywinetour.com/cideries/"},
                ],
            },
        ],
    }
    style_src = (ROOT / "cideries/index.html").read_text(encoding="utf-8")
    style_m = re.search(r"<style>.*?</style>", style_src, re.S)
    style = style_m.group(0) if style_m else "<style></style>"
    if ".hub-finder-wrap" not in style:
        style = style.replace("</style>", EXTRA_HUB_CSS + "</style>")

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
<link rel="canonical" href="https://traversecitywinetour.com/cideries/">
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
<meta property="og:url" content="https://traversecitywinetour.com/cideries/">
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

<div class="top-bar">Michigan's #1 Wine Destination &nbsp;·&nbsp; 40+ Wineries &nbsp;·&nbsp; Cideries &nbsp;·&nbsp; Breweries</div>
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
<div class="page-hero cider">
  <div class="hero-tag">Traverse City Hard Cider</div>
  <h1>Traverse City Cideries</h1>
  <p>Hard-cider tasting rooms from downtown Taproot to Leelanau orchard cideries — filter by area or open today, then open each cidery page for address, hours, and a driver quote.</p>
</div>
<div class="type-tabs" style="display:flex;gap:0;justify-content:center;background:var(--white);border-bottom:2px solid rgba(74,14,27,0.08);padding:0 40px;">
  <a href="/wineries/" class="type-tab-link" style="text-decoration:none;"><button class="type-tab" style="padding:14px 28px;font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;border:none;background:none;cursor:pointer;color:var(--text-light);">Wineries ({winery_n})</button></a>
  <button class="type-tab active" style="padding:14px 28px;font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;border:none;background:none;color:var(--burgundy);border-bottom:3px solid var(--burgundy);">Cideries ({n})</button>
  <a href="/breweries/" class="type-tab-link" style="text-decoration:none;"><button class="type-tab" style="padding:14px 28px;font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;border:none;background:none;cursor:pointer;color:var(--text-light);">Breweries ({brew_n})</button></a>
</div>
<div id="openThisWeek" data-otw-scope="directory"></div>
<div class="hub-finder-wrap" data-venue-hub data-hub-kind="cidery">
  <div class="hub-filter-bar">
    <div class="hub-filter-row" role="group" aria-label="Filter by area">
      <span class="hub-filter-label">Area</span>
      <button type="button" class="filter-btn active" data-hub-area="all" aria-pressed="true">All</button>
      <button type="button" class="filter-btn" data-hub-area="in-town" aria-pressed="false">In town</button>
      <button type="button" class="filter-btn" data-hub-area="leelanau" aria-pressed="false">Leelanau</button>
    </div>
    <div class="hub-filter-row">
      <label class="hub-open-today"><input type="checkbox" id="hubOpenToday"> Open today (verified hours)</label>
    </div>
  </div>
  <p class="results-count" id="hubFinderCount">{n} cideries — downtown TC and Leelanau Peninsula</p>
  <div class="hub-finder-layout">
    <div class="cards-grid" id="hubFinderGrid">
{cards}    </div>
    <div id="hubFinderMap" role="img" aria-label="Map of Traverse City cideries"></div>
  </div>
  <p class="hub-finder-empty" id="hubFinderEmpty" hidden>No cideries match those filters. Try another area or clear Open today.</p>
</div>

<section class="dir-section hub-extra" style="padding-top:12px;">
  <h2>Mix cider with wine and beer</h2>
  <p>Plot cider stops next to wineries on the <a class="body-link" href="/winery-map">winery map</a>, sequence a Leelanau loop in <a class="body-link" href="/plan-your-day">Plan Your Day</a>, or request a tour quote if you want a driver for tasting-room hops.</p>
</section>

<section class="winery-tour-cta-band" aria-label="Request a guided tour">
  <div class="winery-tour-cta-band-inner">
    <div class="winery-tour-cta-copy">
      <h2>Planning a day that includes cideries?</h2>
      <p>Tell us your date and group size for a driver quote, or browse <a href="/wine-tours" style="color:inherit;text-decoration:underline;">wine tours</a> that can add cider stops.</p>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
      <a href="/wine-tours" class="winery-tour-cta" style="text-decoration:none;">Browse wine tours</a>
      <button type="button" class="winery-tour-cta" data-tour-quote data-tour-interest="Wine tour with cidery stops" data-operator="Cidery tour quote" data-tour-label="Traverse City cidery tour">Get a tour quote</button>
    </div>
  </div>
</section>
<footer>
  <div class="footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <a href="/"><img src="/logo.svg" alt="Traverse City Wine Guide" height="44" style="display:block;"></a>
        <p>Your complete guide to wine, cider, and craft beer in Michigan's premier northern destination.</p>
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
        <li><a href="/brewery-tours">Brewery Tours</a></li>
        <li><a href="/where-to-stay">Hotels &amp; Lodging</a></li>
        <li><a href="/plan-your-visit">Visitor Guide</a></li>
        <li><a href="/plan-your-day">Plan Your Day</a></li>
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
    breweries = [v for v in load_json("data-breweries.json") if is_active(v)]
    cideries = [v for v in load_json("data-cideries.json") if is_active(v)]
    wineries = [
        w
        for w in load_json("data-wineries.json")["wineries"]
        if is_active(w) and w.get("slug") not in {"riesling", "sparkling"}
    ]
    breweries.sort(key=lambda v: v["name"].lower())
    cideries.sort(key=lambda v: v["name"].lower())
    (ROOT / "breweries/index.html").write_text(
        brewery_hub(breweries, len(wineries), len(cideries)), encoding="utf-8"
    )
    (ROOT / "cideries/index.html").write_text(
        cidery_hub(cideries, len(wineries), len(breweries)), encoding="utf-8"
    )
    print(f"hubs rebuilt: {len(breweries)} breweries, {len(cideries)} cideries, {len(wineries)} wineries")


if __name__ == "__main__":
    main()
