#!/usr/bin/env python3
"""Rebuild /old-mission-peninsula and /leelanau-peninsula as interactive trail planners.

Data sources (no invented amenities):
  - data-wineries.json (active listingStatus only)
  - data-cideries.json (Leelanau Peninsula area only on the Leelanau hub)
  - data-lodging.json (on_site_winery → lodging tag, display only)
  - Filter tags reuse rebuild_winery_hub rules: lake-view from amenities/known_for,
    sparkling from wineStyles, food from Food Menu / Food Pop-Ups / Food Trucks /
    Cheese Plates / Full Kitchen amenity strings.
  - Map pins come from js/venue-map-data.js (JSON-LD coordinates), not data-*.json lat/lng.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://traversecitywinetour.com"

LAKE_VIEW_RE = re.compile(
    r"(lake|bay|water).{0,12}views?|views?.{0,12}(lake|bay|water)",
    re.I,
)
FOOD_AMENITIES = {
    "food menu",
    "food pop-ups",
    "food trucks (seasonal)",
    "food trucks",
    "cheese plates",
    "full kitchen",
}

STYLE_GUIDES = {"riesling", "sparkling"}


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
    for tag in list(v.get("amenities") or []) + list(v.get("known_for") or []):
        if LAKE_VIEW_RE.search(tag or ""):
            return True
    return False


def has_sparkling(v: dict) -> bool:
    return "sparkling" in (v.get("wineStyles") or [])


def has_food(v: dict) -> bool:
    for tag in v.get("amenities") or []:
        if (tag or "").strip().lower() in FOOD_AMENITIES:
            return True
    return False


def hub_attrs(v: dict, lodging: set[str]) -> list[str]:
    attrs = []
    if v.get("slug") in lodging:
        attrs.append("lodging")
    if has_lake_view(v):
        attrs.append("lake-view")
    if has_sparkling(v):
        attrs.append("sparkling")
    if has_food(v):
        attrs.append("food")
    return attrs


def active_wineries(pen: str) -> list[dict]:
    data = load_json("data-wineries.json")
    out = []
    for v in data.get("wineries") or []:
        if not is_active(v):
            continue
        if v.get("slug") in STYLE_GUIDES:
            continue
        if trail_filter_key(v.get("peninsula") or "") != pen:
            continue
        out.append(v)
    out.sort(key=lambda x: (x.get("name") or "").lower())
    return out


def leelanau_cideries() -> list[dict]:
    raw = load_json("data-cideries.json")
    out = []
    for v in raw:
        if not is_active(v):
            continue
        area = (v.get("area") or "").lower()
        if "leelanau" not in area:
            continue
        out.append(v)
    out.sort(key=lambda x: (x.get("name") or "").lower())
    return out


def card_html(v: dict, lodging: set[str], kind: str = "winery") -> str:
    hours = v.get("hours") or ""
    status = v.get("hoursStatus") or "call-ahead"
    checked = v.get("hoursCheckedAt") or ""
    attrs = hub_attrs(v, lodging)
    # lodging is directory-only; peninsula planner focuses on trail filters
    attrs = [a for a in attrs if a != "lodging"]
    attr_str = " ".join(attrs)
    tags = []
    for t in (v.get("known_for") or [])[:2]:
        tags.append(f'<span class="venue-tag">{esc(t)}</span>')
    label_map = {
        "lake-view": "Lake views",
        "sparkling": "Sparkling",
        "food": "Food on site",
    }
    for a in attrs:
        tags.append(f'<span class="venue-tag venue-tag-attr">{label_map[a]}</span>')
    if kind == "cidery":
        tags.append('<span class="venue-tag venue-tag-attr">Cidery</span>')
    tags_html = "".join(tags)
    href = f"/cideries/{esc(v['slug'])}" if kind == "cidery" else f"/wineries/{esc(v['slug'])}"
    area = "Leelanau" if kind == "cidery" else (
        "Old Mission" if trail_filter_key(v.get("peninsula") or "") == "old-mission" else "Leelanau"
    )
    img_class = "cider" if kind == "cidery" else "wine"
    glyph = "🍎" if kind == "cidery" else "🍷"
    return f'''    <article class="ptp-card venue-card" data-hours="{esc(hours)}" data-hours-status="{esc(status)}" data-hours-checked="{esc(checked)}" data-hours-slug="{esc(v["slug"])}" data-ptp-kind="{esc(kind)}" data-ptp-attrs="{esc(attr_str)}">
      <div class="venue-card-img {img_class}">{glyph}</div>
      <div class="venue-card-body">
        <div class="venue-area">{esc(area)}</div>
        <h3>{esc(v["name"])}</h3>
        <p>{esc(blurb(v))}</p>
        <div class="venue-tags">{tags_html}</div>
        <div class="ptp-card-actions">
          <a href="{href}" class="venue-link">View details →</a>
          <button type="button" class="my-day-add" data-add-to-day="{esc(v["slug"])}" data-add-to-day-name="{esc(v["name"])}" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>
        </div>
      </div>
    </article>
'''


def item_list(name: str, venues: list[tuple[dict, str]]) -> dict:
    elements = []
    for i, (v, kind) in enumerate(venues, start=1):
        path = f"/cideries/{v['slug']}" if kind == "cidery" else f"/wineries/{v['slug']}"
        url = f"{SITE}{path}"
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


ROUTES = {
    "old-mission": [
        {
            "id": "omp-first",
            "name": "First-timer compact day",
            "desc": "Pioneer Riesling, a mid-peninsula estate, and ridge-top sparkling — three stops with short Center Road hops.",
            "stops": ["chateau-grand-traverse", "brys-estate", "chateau-chantal"],
            "label": "3 stops",
        },
        {
            "id": "omp-views",
            "name": "Reds & tip-of-peninsula views",
            "desc": "Mari’s underground cellar, Brys reds, 2 Lads near the tip, then Chateau Chantal. Confirm tip drive time and closings.",
            "stops": ["mari-vineyards", "brys-estate", "2-lads-winery", "chateau-chantal"],
            "label": "4 stops",
        },
        {
            "id": "omp-half",
            "name": "Southern half-day",
            "desc": "Schoolhouse Peninsula Cellars, Bowers Harbor, then Left Foot Charley in the Commons as an in-town coda.",
            "stops": ["peninsula-cellars", "bowers-harbor-vineyards", "left-foot-charley"],
            "label": "3 stops",
        },
    ],
    "leelanau": [
        {
            "id": "lee-loop",
            "name": "Central Leelanau loop",
            "desc": "Black Star Farms, Shady Lane, Forty-Five North, L. Mawby sparkling, and Good Harbor — the classic half-to-full day.",
            "stops": [
                "black-star-farms",
                "shady-lane-cellars",
                "forty-five-north",
                "l-mawby",
                "good-harbor-vineyards",
            ],
            "label": "5 stops",
        },
        {
            "id": "lee-north",
            "name": "North loop (Northport / M-22)",
            "desc": "Leelanau Cellars, Dune Bird in Northport, and Verterra in Leland — longer scenic miles; start earlier.",
            "stops": ["leelanau-cellars", "dune-bird-winery", "verterra-winery"],
            "label": "3 stops",
        },
        {
            "id": "lee-south",
            "name": "Southern half-day + lake views",
            "desc": "Bel Lago above Lake Leelanau, Brengman Brothers, and Suttons Bay Ciders — food and verified water-view tags only.",
            "stops": ["bel-lago", "brengman-brothers", "suttons-bay-ciders"],
            "label": "3 stops",
        },
    ],
}


EXTRA_CSS = """
.page-hero{position:relative;height:42vh;min-height:320px;display:flex;align-items:flex-end;justify-content:flex-start;text-align:left;overflow:hidden;}
.page-hero-bg{position:absolute;inset:0;background-size:cover;background-position:center;}
.page-hero-bg::after{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(74,14,27,0.82) 0%,rgba(44,36,32,0.65) 50%,rgba(74,14,27,0.5) 100%);}
.page-hero-content{position:relative;z-index:2;max-width:760px;padding:0 40px 48px;width:100%;}
.page-hero-tag{display:inline-flex;align-items:center;gap:10px;font-size:0.72rem;letter-spacing:0.3em;text-transform:uppercase;color:var(--gold-light);margin-bottom:20px;}
.page-hero-tag::before{content:'';width:28px;height:1.5px;background:var(--gold);}
.page-hero-content h1{font-family:'Inter',system-ui,sans-serif;font-size:clamp(2.2rem,5vw,3.6rem);font-weight:800;color:var(--white);line-height:1.15;margin-bottom:16px;}
.page-hero-content h1 em{font-style:normal;font-weight:800;color:var(--gold-light);}
.page-hero-desc{font-size:1.05rem;color:rgba(255,255,255,0.82);line-height:1.6;max-width:620px;margin:0;}
.breadcrumbs{max-width:1340px;margin:0 auto;padding:16px 40px;display:flex;gap:8px;align-items:center;font-size:0.78rem;color:var(--text-light);}
.breadcrumbs a{color:var(--text-light);text-decoration:none;}
.breadcrumbs a:hover{color:var(--burgundy);}
.breadcrumbs .current{color:var(--burgundy);font-weight:500;}
.body-link{color:var(--burgundy);font-weight:600;text-decoration:none;border-bottom:1px solid var(--gold);}
.pen-intro{max-width:860px;margin:0 auto;padding:36px 40px 8px;}
.pen-intro p{font-size:1rem;line-height:1.8;color:var(--text);margin-bottom:14px;}
.pen-intro .jump-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;}
.pen-intro .jump-links a{display:inline-flex;align-items:center;padding:8px 14px;border:1px solid rgba(74,14,27,0.15);border-radius:4px;color:var(--burgundy);text-decoration:none;font-size:0.72rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;}
.ptp-wrap{max-width:1340px;margin:0 auto;padding:28px 40px 0;}
.hub-filter-bar{display:flex;flex-direction:column;gap:12px;margin-bottom:18px;}
.hub-filter-row{display:flex;flex-wrap:nowrap;gap:8px;align-items:center;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;}
.hub-filter-label{font-size:0.72rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--text-light);margin-right:6px;flex:0 0 auto;}
.hub-filter-bar .filter-btn{padding:10px 16px;font-size:0.72rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--text-light);background:var(--white);border:1px solid rgba(74,14,27,0.12);border-radius:4px;cursor:pointer;flex:0 0 auto;white-space:nowrap;}
.hub-filter-bar .filter-btn.active,.hub-filter-bar .filter-btn:hover{color:var(--cream);background:var(--burgundy);border-color:var(--burgundy);}
.hub-open-today{display:inline-flex;align-items:center;gap:8px;font-size:0.82rem;color:var(--text);cursor:pointer;user-select:none;white-space:nowrap;}
.hub-open-today input{accent-color:var(--burgundy);}
.results-count{font-size:0.82rem;color:var(--text-light);margin-bottom:16px;}
.hub-finder-layout{display:grid;grid-template-columns:1.15fr 0.85fr;gap:24px;align-items:start;margin-bottom:12px;min-width:0;max-width:100%;}
#ptpMap{height:440px;width:100%;max-width:100%;border:1px solid rgba(74,14,27,0.08);border-radius:8px;overflow:hidden!important;background:var(--cream-dark);}
.hub-finder-empty{font-size:0.92rem;color:var(--text-light);padding:12px 0 24px;}
.cards-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:18px;max-height:440px;overflow:auto;padding-right:4px;}
.venue-card{background:var(--white);border:1px solid rgba(74,14,27,0.08);border-radius:12px;overflow:hidden;}
.venue-card-img{height:96px;background:linear-gradient(135deg,#4A0E1B,#722F37,#C9A96E);display:flex;align-items:center;justify-content:center;font-size:2rem;}
.venue-card-img.wine{background:linear-gradient(135deg,#2a0a10,#4A0E1B,#8B3A3A);}
.venue-card-img.cider{background:linear-gradient(135deg,#5a3418,#B86B2A,#C9A96E);}
.venue-card-body{padding:16px 18px 18px;}
.venue-area{font-size:0.68rem;letter-spacing:0.18em;text-transform:uppercase;color:var(--gold);margin-bottom:5px;}
.venue-card h3{font-family:'Inter',system-ui,sans-serif;font-size:1.02rem;color:var(--burgundy);margin-bottom:8px;line-height:1.3;}
.venue-card p{font-size:0.84rem;line-height:1.55;color:var(--text-light);margin-bottom:12px;}
.venue-tags{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px;}
.venue-tag{font-size:0.63rem;padding:3px 9px;background:var(--cream);border-radius:12px;color:var(--text-light);}
.venue-tag-attr{background:rgba(74,14,27,0.08);color:var(--burgundy);font-weight:600;}
.venue-link{display:inline-flex;align-items:center;gap:5px;font-size:0.72rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;color:var(--burgundy);}
.ptp-card-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;}
.my-day-add{appearance:none;border:1px solid rgba(74,14,27,0.18);background:var(--cream);color:var(--burgundy);font-size:0.7rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;padding:8px 12px;border-radius:4px;cursor:pointer;}
.my-day-add.is-added{background:var(--burgundy);color:var(--cream);border-color:var(--burgundy);}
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
.route-section{max-width:1340px;margin:0 auto;padding:48px 40px 24px;}
.route-section h2{font-family:'Inter',system-ui,sans-serif;font-size:1.6rem;color:var(--burgundy);margin-bottom:10px;}
.route-section > p{font-size:1rem;line-height:1.75;color:var(--text);max-width:760px;margin-bottom:24px;}
.route-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;}
.route-card{border:1px solid rgba(74,14,27,0.1);border-radius:10px;padding:22px 22px 20px;background:var(--white);}
.route-card h3{font-family:'Inter',system-ui,sans-serif;font-size:1.1rem;color:var(--burgundy);margin:0 0 8px;}
.route-meta{font-size:0.68rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--gold);margin-bottom:10px;font-weight:600;}
.route-card p{font-size:0.9rem;line-height:1.65;color:var(--text);margin:0 0 16px;}
.route-actions{display:flex;flex-wrap:wrap;gap:10px;}
.route-actions button,.quote-band .btn-primary{appearance:none;border:none;background:var(--burgundy);color:var(--cream);font-size:0.72rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;padding:11px 16px;border-radius:4px;cursor:pointer;}
.route-actions a{display:inline-flex;align-items:center;font-size:0.72rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:var(--burgundy);text-decoration:none;border-bottom:1px solid var(--gold);}
.pen-guide{max-width:860px;margin:0 auto;padding:40px 40px 24px;}
.pen-guide h2{font-family:'Inter',system-ui,sans-serif;font-size:1.55rem;color:var(--burgundy);margin:36px 0 14px;}
.pen-guide h2:first-child{margin-top:0;}
.pen-guide p,.pen-guide li{font-size:1rem;line-height:1.8;color:var(--text);margin-bottom:14px;}
.pen-guide ul{margin:0 0 18px;padding-left:1.1rem;}
.faq-block{padding:48px 40px 72px;background:var(--cream);}
.faq-block .faq-inner{max-width:860px;margin:0 auto;}
.faq-block h2{font-family:'Inter',system-ui,sans-serif;font-size:1.6rem;color:var(--burgundy);margin:0 0 18px;}
.faq-item{border-bottom:1px solid rgba(74,14,27,0.1);padding:20px 0;}
.faq-item h3{font-family:'Inter',system-ui,sans-serif;font-size:1.12rem;color:var(--burgundy);margin:0 0 10px;}
.faq-item p{margin:0;line-height:1.75;color:var(--text);}
.quote-band{background:linear-gradient(135deg,#2a0a10,#4A0E1B 55%,#2C2420);padding:56px 40px;text-align:center;}
.quote-band h2{font-family:'Inter',system-ui,sans-serif;font-size:1.8rem;color:var(--white);margin:0 0 12px;}
.quote-band p{color:rgba(255,255,255,0.78);max-width:620px;margin:0 auto 22px;line-height:1.7;}
.newsletter{background:var(--burgundy);padding:80px 40px;text-align:center;}
.newsletter-inner{max-width:560px;margin:0 auto;}
.newsletter h2{font-family:'Inter',system-ui,sans-serif;font-size:2rem;color:var(--white);margin-bottom:12px;}
.newsletter p{color:rgba(255,255,255,0.7);margin-bottom:32px;line-height:1.6;}
.newsletter-form{display:flex;gap:12px;max-width:420px;margin:0 auto;}
.newsletter-form input{flex:1;padding:14px 18px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:var(--white);border-radius:4px;font-size:0.9rem;}
.newsletter-form input::placeholder{color:rgba(255,255,255,0.5);}
.newsletter-form button{padding:14px 24px;background:var(--gold);color:var(--burgundy);border:none;border-radius:4px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;font-size:0.8rem;cursor:pointer;white-space:nowrap;}
footer{background:var(--charcoal);color:rgba(255,255,255,0.6);padding:60px 40px 30px;}
.footer-inner{max-width:1340px;margin:0 auto;}
.footer-grid{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:60px;margin-bottom:50px;}
.footer-brand .logo-main{color:var(--white);}
.footer-brand .logo-sub{color:var(--gold);}
.footer-brand p{margin-top:16px;font-size:0.85rem;line-height:1.7;}
.footer-col h4{font-size:0.7rem;letter-spacing:0.2em;text-transform:uppercase;color:var(--gold);margin-bottom:20px;font-weight:600;}
.footer-col ul{list-style:none;display:flex;flex-direction:column;gap:10px;}
.footer-col a{color:rgba(255,255,255,0.6);text-decoration:none;font-size:0.88rem;}
.footer-col a:hover{color:var(--gold);}
.footer-bottom{border-top:1px solid rgba(255,255,255,0.08);padding-top:24px;display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;}
.footer-bottom a{color:rgba(255,255,255,0.4);text-decoration:none;}
html,body{max-width:100%;overflow-x:clip;}
html { font-size: 18px !important; scroll-behavior: smooth; }
@media(max-width:1024px){.route-grid{grid-template-columns:1fr 1fr;}.footer-grid{grid-template-columns:1fr 1fr;gap:40px;}.cards-grid{grid-template-columns:1fr;}}
@media(max-width:900px){.hub-finder-layout{grid-template-columns:1fr;}#ptpMap{height:300px;}.cards-grid{max-height:none;}.ptp-wrap,.pen-intro,.route-section,.pen-guide,.faq-block{padding-left:16px;padding-right:16px;}}
@media(max-width:768px){.nav-links{display:none;}.nav-toggle{display:block;}.route-grid{grid-template-columns:1fr;}.newsletter-form{flex-direction:column;}.footer-grid{grid-template-columns:1fr;gap:32px;}.footer-bottom{flex-direction:column;gap:12px;text-align:center;}.page-hero{height:35vh;min-height:280px;}.page-hero-content{padding:0 16px 36px;}}
"""


def base_style() -> str:
    src = (ROOT / "wineries/index.html").read_text(encoding="utf-8")
    style_m = re.search(r"<style>(.*?)</style>", src, re.S)
    chrome = ""
    if style_m:
        body = style_m.group(1)
        # Keep shared tokens + nav chrome; drop hub-finder extras (we re-add PTP CSS).
        keep_end = body.find(".type-tabs{")
        if keep_end > 0:
            chrome = body[:keep_end]
        else:
            chrome = body
    return f"<style>\n{chrome}\n{EXTRA_CSS}\n</style>"


def stop_names(stops: list[str], by_slug: dict[str, dict]) -> str:
    names = []
    for s in stops:
        v = by_slug.get(s)
        names.append(v["name"] if v else s)
    return ", ".join(names)


def routes_html(pen: str, by_slug: dict[str, dict]) -> str:
    cards = []
    for r in ROUTES[pen]:
        names = stop_names(r["stops"], by_slug)
        stops_attr = ",".join(r["stops"])
        cards.append(
            f'''    <article class="route-card" id="{esc(r["id"])}">
      <div class="route-meta">{esc(r["label"])}</div>
      <h3>{esc(r["name"])}</h3>
      <p>{esc(r["desc"])}</p>
      <p style="font-size:0.82rem;color:var(--text-light);margin-top:-6px;">{esc(names)}</p>
      <div class="route-actions">
        <button type="button" data-add-route data-route-stops="{esc(stops_attr)}">Add to My day</button>
        <a href="/plan-your-day?stops={esc(stops_attr)}">Open in Plan Your Day</a>
      </div>
    </article>'''
        )
    return "\n".join(cards)


def filter_buttons(venues: list[tuple[dict, str]], lodging: set[str]) -> tuple[str, dict[str, int]]:
    counts = {"lake-view": 0, "sparkling": 0, "food": 0}
    for v, _kind in venues:
        attrs = [a for a in hub_attrs(v, lodging) if a != "lodging"]
        for a in attrs:
            if a in counts:
                counts[a] += 1
    bits = []
    labels = {
        "lake-view": "Lake / bay views",
        "sparkling": "Sparkling",
        "food": "Food on site",
    }
    for key, label in labels.items():
        n = counts[key]
        if n <= 0:
            continue
        bits.append(
            f'<button type="button" class="filter-btn" data-ptp-attr="{key}" aria-pressed="false">{label} ({n})</button>'
        )
    return "\n      ".join(bits), counts


def omp_guide_html() -> str:
    return """
  <div class="pen-guide">
    <h2>Why Old Mission Peninsula Anchors Traverse City Wine Country</h2>
    <p>Old Mission Peninsula stretches roughly 18 miles into Grand Traverse Bay along the 45th parallel. Water on both sides moderates the vineyards, which is why Riesling, Pinot Noir, Chardonnay, sparkling wine, and orchard-adjacent specialties thrive here. For many first-time visitors, this peninsula is the clearest one-day introduction to Michigan wine: shorter hops between tasting rooms than <a class="body-link" href="/leelanau-peninsula">Leelanau</a>, and an easy return to downtown lodging.</p>
    <p>Use the filterable map above as the planning spine. Each card links to a winery detail page. For the full two-peninsula directory that owns the head term “Traverse City wineries,” browse <a class="body-link" href="/wineries/?area=old-mission">Traverse City wineries — Old Mission filter</a>. Ridge and bay scenery write-ups live on <a class="body-link" href="/journal/best-lake-view-wineries-traverse-city">wineries with lake and bay views</a> (amenity-verified lake-view tags in our data are still sparse on Old Mission — we only filter what amenities or known-for fields confirm).</p>

    <h2>How to Route Center Road and Peninsula Drive</h2>
    <p>Most Old Mission days run north from Traverse City along Center Road (M-37), with optional dips to Peninsula Drive for bay-side addresses. Start earlier than you think: several rooms open mid-morning on weekdays, while Sunday hours often start at noon. Build two to four confirmed stops rather than racing every door.</p>
    <ul>
      <li><strong>Pioneer and panoramic estates:</strong> <a class="body-link" href="/wineries/chateau-grand-traverse">Chateau Grand Traverse</a> and ridge-top <a class="body-link" href="/wineries/chateau-chantal">Chateau Chantal</a>.</li>
      <li><strong>Modern glass and tip stops:</strong> <a class="body-link" href="/wineries/brys-estate">Brys Estate</a> and <a class="body-link" href="/wineries/2-lads-winery">2 Lads</a>.</li>
      <li><strong>Approachable and creative:</strong> <a class="body-link" href="/wineries/bowers-harbor-vineyards">Bowers Harbor Vineyards</a> and schoolhouse <a class="body-link" href="/wineries/peninsula-cellars">Peninsula Cellars</a>.</li>
      <li><strong>Italian hillside and boutique rooms:</strong> <a class="body-link" href="/wineries/mari-vineyards">Mari Vineyards</a> and <a class="body-link" href="/wineries/bonobo-winery">Bonobo Winery</a>.</li>
      <li><strong>Seasonal ridge estates:</strong> <a class="body-link" href="/wineries/hawthorne-vineyards">Hawthorne Vineyards</a> and <a class="body-link" href="/wineries/tabone-vineyards">Tabone Vineyards</a> — call before you go.</li>
      <li><strong>Urban OMP producer in town:</strong> <a class="body-link" href="/wineries/left-foot-charley">Left Foot Charley</a> at Grand Traverse Commons.</li>
    </ul>

    <h2>What the Peninsula Actually Pours</h2>
    <p>Cool-climate whites lead many flights: Riesling in dry through late-harvest and ice-wine expressions at estates such as Chateau Grand Traverse; Pinot Grigio and Gewürztraminer at Peninsula Cellars and Brys; Chardonnay styles from oak-kissed to “naked” at Brys and Bowers Harbor. Sparkling wine is a Chateau Chantal signature (wineStyles-tagged), with Mari and Tabone also tagged for sparkling in our dataset. Reds reward patience in warmer vintages — Pinot Noir, Cabernet Franc, and Italian-leaning blends at Mari.</p>
    <p>Fees and flight menus change. Our winery data records hours and house strengths, not a live price sheet. Ask each tasting room for current tasting fees, waive policies, and reservation rules.</p>

    <h2>Food, Beer, and Winter Hours</h2>
    <p>On-site food tags in our data currently cover seasonal food trucks at Bowers Harbor and food pop-ups at Left Foot Charley — use the Food on site filter above when those tags matter. <a class="body-link" href="/breweries/jolly-pumpkin">Jolly Pumpkin Restaurant &amp; Brewery</a> on Peninsula Drive remains the full-service dining and artisan beer stop among the vineyards.</p>
    <p>Winter shortens daylight and schedules. Prefer <strong>Open today</strong> (verified hours only) or the <a class="body-link" href="/wineries-open-in-winter">wineries open in winter</a> planner, and re-check phones after storms.</p>

    <h2>Tour Guides Versus Self-Drive</h2>
    <p>Self-drive works when one adult stays sober and you keep the stop count modest. Guided options shine for celebrations and winter roads. Compare operators on <a class="body-link" href="/wine-tour-guides/old-mission-peninsula">Old Mission tour guides</a> and the <a class="body-link" href="/wine-tour-guides/">guides hub</a>, then book through <a class="body-link" href="/wine-tours">wine tours</a>.</p>
  </div>
"""


def lee_guide_html(winery_n: int, cider_n: int, closed_n: int, call_n: int) -> str:
    return f"""
  <div class="pen-guide">
    <h2>Why Leelanau Peninsula Rewards a Full Scenic Day</h2>
    <p>The Leelanau Peninsula wine trail winds west of Traverse City through cherry orchards, Lake Leelanau hills, and M-22 villages from Suttons Bay toward Northport and Leland. This hub lists {winery_n} active wineries plus {cider_n} peninsula cideries drawn from our venue data — more countryside miles than Old Mission, and the region’s strongest sparkling footprint (L. Mawby, Forty-Five North, Shady Lane, Chateau Fontaine are wineStyles-tagged for sparkling).</p>
    <p>Looking for every Traverse City tasting room across both peninsulas? That head term belongs to the <a class="body-link" href="/wineries/">Traverse City wineries directory</a>. Lake-and-bay scenery narratives live on <a class="body-link" href="/journal/best-lake-view-wineries-traverse-city">wineries with lake and bay views</a>; only rooms with verified lake/bay/water view amenities appear in the Lake / bay views filter here (currently Bel Lago and Leelanau Cellars among wineries, plus tagged cideries).</p>

    <h2>How to Route M-22, Suttons Bay, and Lake Leelanau</h2>
    <p>Most Leelanau days leave Traverse City via M-22 / Peninsula roads toward Suttons Bay, then either loop inland around Lake Leelanau or continue north toward Northport and Leland. Drives between north-end rooms are longer than Old Mission Center Road hops — three confirmed stops is a strong half-day; five is a full day with lunch.</p>
    <ul>
      <li><strong>Central / Suttons Bay corridor:</strong> <a class="body-link" href="/wineries/black-star-farms">Black Star Farms</a>, <a class="body-link" href="/wineries/shady-lane-cellars">Shady Lane Cellars</a>, <a class="body-link" href="/wineries/l-mawby">L. Mawby</a>, <a class="body-link" href="/wineries/forty-five-north">Forty-Five North</a>, <a class="body-link" href="/wineries/good-harbor-vineyards">Good Harbor Vineyards</a>.</li>
      <li><strong>Lake Leelanau views:</strong> <a class="body-link" href="/wineries/bel-lago">Bel Lago</a> (Lake Views amenity) and nearby <a class="body-link" href="/cideries/bel-lago-cidery">Bel Lago Cidery</a>.</li>
      <li><strong>Northport / Leland:</strong> <a class="body-link" href="/wineries/leelanau-cellars">Leelanau Cellars</a> (Water Views), <a class="body-link" href="/wineries/dune-bird-winery">Dune Bird</a>, <a class="body-link" href="/wineries/verterra-winery">Verterra</a> in Leland.</li>
      <li><strong>Cidery add-ons:</strong> <a class="body-link" href="/cideries/tandem-ciders">Tandem Ciders</a>, <a class="body-link" href="/cideries/suttons-bay-ciders">Suttons Bay Ciders</a>, and other Leelanau-area cideries on the map.</li>
    </ul>

    <h2>What Leelanau Actually Pours</h2>
    <p>Expect cool-climate Riesling and Pinot family wines across many estates, méthode traditionnelle sparkling at L. Mawby, hilltop reds and cider at Forty-Five North, Auxerrois and estate wines at Bel Lago, and small-batch Grüner / orange wine experiments at Verterra — all drawn from each room’s known-for notes in our dataset. Fruit wines and ice wines remain part of the story at pioneer rooms such as Leelanau Cellars and Black Star Farms.</p>
    <p>We do not publish live tasting fees. Confirm reservation rules, waive policies, and current flights with each tasting room.</p>

    <h2>Winter Hours Caveat</h2>
    <p>Leelanau has more seasonal variance than Old Mission in our hours data: {closed_n} active winery listing(s) currently marked closed-season and {call_n} marked call-ahead. Open today only counts verified schedules. For winter planning use <a class="body-link" href="/wineries-open-in-winter">wineries open in winter</a>, and treat Northport / Leland legs as appointment-sensitive after November.</p>

    <h2>Tour Guides Versus Self-Drive</h2>
    <p>Self-drive works for sober-driver couples who keep stops modest. Longer M-22 legs make a private driver especially useful for sparkling-focused or north-loop days. Compare operators on <a class="body-link" href="/wine-tour-guides/leelanau-peninsula">Leelanau tour guides</a>, then request a quote below or via <a class="body-link" href="/wine-tours">wine tours</a>. Pair with <a class="body-link" href="/old-mission-peninsula">Old Mission</a> if you want a compact first day and a scenic second.</p>
  </div>
"""


def faq_block(pen: str, winery_n: int, cider_n: int = 0) -> tuple[str, list[dict]]:
    if pen == "old-mission":
        faqs = [
            {
                "q": "How many wineries are on Old Mission Peninsula?",
                "a": f"This trail planner lists {winery_n} Old Mission–area producers on the map, from estate pioneers like Chateau Grand Traverse to boutique rooms such as Bonobo and seasonal estates like Tabone and Hawthorne. Always confirm open hours before you drive.",
            },
            {
                "q": "Is Old Mission better than Leelanau for a first visit?",
                "a": "Old Mission is usually the easier first peninsula: shorter drives from downtown Traverse City and tasting rooms clustered along Center Road and Peninsula Drive. Leelanau rewards a longer scenic day — compare both peninsula trail planners before you choose.",
            },
            {
                "q": "Do I need a wine tour on Old Mission?",
                "a": "Not required, but a private driver helps when your group wants to taste freely. Compare operators on wine tour guides and Old Mission–specific guide pages, then book through wine tours or the quote button on this page.",
            },
            {
                "q": "Where can I eat or drink beer on Old Mission?",
                "a": "Jolly Pumpkin Restaurant & Brewery on Peninsula Drive is a full-service dining and artisan beer stop among the vineyards. In our amenity data, Bowers Harbor lists seasonal food trucks and Left Foot Charley lists food pop-ups — use the Food on site filter when those tags matter.",
            },
        ]
    else:
        faqs = [
            {
                "q": "How many wineries are on the Leelanau Peninsula wine trail?",
                "a": f"This planner lists {winery_n} active Leelanau wineries plus {cider_n} peninsula cideries from our venue data. Counts shift as rooms pause seasonally — filter Open today for verified hours only.",
            },
            {
                "q": "Where is the Leelanau County winery map?",
                "a": "The interactive map on this page plots Leelanau tasting rooms with coordinates from each venue’s JSON-LD listing (not the approximate lat/lng fields in raw JSON). For both peninsulas together, use the Traverse City wineries directory or the full winery map.",
            },
            {
                "q": "Which Leelanau wineries have lake views?",
                "a": "Only rooms with verified lake, bay, or water view amenities appear in the Lake / bay views filter. In current data that includes Bel Lago and Leelanau Cellars among wineries, plus cideries tagged Bay Views or Lake Views. Broader scenery write-ups live in the lake-view journal guide.",
            },
            {
                "q": "Are Leelanau wineries open in winter?",
                "a": "Some stay open with shorter hours; others are closed-season or call-ahead in our dataset. Use Open today on this page or the wineries open in winter planner, and phone Northport / Leland rooms after storms.",
            },
        ]

    html_items = []
    entities = []
    for f in faqs:
        html_items.append(
            f'<div class="faq-item"><h3>{esc(f["q"])}</h3><p>{esc(f["a"])}</p></div>'
        )
        entities.append(
            {
                "@type": "Question",
                "name": f["q"],
                "acceptedAnswer": {"@type": "Answer", "text": f["a"]},
            }
        )
    html = (
        '<section class="faq-block" id="faq"><div class="faq-inner">'
        "<h2>Frequently Asked Questions</h2>"
        + "".join(html_items)
        + "</div></section>"
    )
    return html, entities


def build_page(pen: str) -> str:
    lodging = lodging_slugs()
    wineries = active_wineries(pen)
    cideries = leelanau_cideries() if pen == "leelanau" else []
    venues: list[tuple[dict, str]] = [(v, "winery") for v in wineries] + [
        (v, "cidery") for v in cideries
    ]
    by_slug = {v["slug"]: v for v, _ in venues}
    # Ensure route stop names resolve even if a cidery is in the route
    if pen == "leelanau":
        for c in load_json("data-cideries.json"):
            by_slug.setdefault(c["slug"], c)

    winery_n = len(wineries)
    cider_n = len(cideries)
    closed_n = sum(1 for v in wineries if (v.get("hoursStatus") or "") == "closed-season")
    call_n = sum(1 for v in wineries if (v.get("hoursStatus") or "") == "call-ahead")

    if pen == "old-mission":
        path = "/old-mission-peninsula"
        file_name = "old-mission-peninsula.html"
        title = "Old Mission Peninsula Wine Trail Map & Planner | Traverse City"
        meta = (
            "Old Mission Peninsula wine trail map and planner — filter tasting rooms by open today, "
            "sparkling, or food on site, then add a suggested loop to My day."
        )
        h1 = "<em>Old Mission Peninsula</em> Wine Trail"
        hero_tag = f"{winery_n} Wineries · Trail Planner"
        hero_desc = (
            "Filter the compact bay-to-bay wine trail, pin tasting rooms on the shared map, "
            "and load a suggested loop into Plan Your Day."
        )
        crumb = "Old Mission Peninsula"
        list_name = "Old Mission Peninsula Wine Trail"
        interest = "Old Mission Peninsula wine trail"
        sibling = ('<a class="body-link" href="/leelanau-peninsula">Leelanau Peninsula trail planner</a>')
        guide = omp_guide_html()
        hero_img = "/vineyard.jpg"
    else:
        path = "/leelanau-peninsula"
        file_name = "leelanau-peninsula.html"
        title = "Leelanau Peninsula Wine Trail Map & Planner | Traverse City"
        meta = (
            "Leelanau Peninsula wine trail map and planner — Leelanau County wineries and cideries "
            "with open-today, sparkling, lake-view, and food filters plus suggested loops."
        )
        h1 = "<em>Leelanau Peninsula</em> Wine Trail"
        hero_tag = f"{winery_n} Wineries · {cider_n} Cideries · Trail Planner"
        hero_desc = (
            "Plan a Leelanau County wine trail day: filter Suttons Bay to Northport tasting rooms, "
            "plot them on the map, and add a north loop or southern half-day to My day."
        )
        crumb = "Leelanau Peninsula"
        list_name = "Leelanau Peninsula Wine Trail"
        interest = "Leelanau Peninsula wine trail"
        sibling = ('<a class="body-link" href="/old-mission-peninsula">Old Mission Peninsula trail planner</a>')
        guide = lee_guide_html(winery_n, cider_n, closed_n, call_n)
        hero_img = "/wineglasses.jpg"

    attr_btns, _counts = filter_buttons(venues, lodging)
    cards = "\n".join(card_html(v, lodging, kind) for v, kind in venues)
    faq_html, faq_entities = faq_block(pen, winery_n, cider_n)

    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": f"{SITE}{path}",
                "url": f"{SITE}{path}",
                "name": title,
                "description": meta,
                "isPartOf": {"@id": f"{SITE}/#website"},
            },
            item_list(list_name, venues),
            {
                "@type": "BreadcrumbList",
                "@id": f"{SITE}{path}#breadcrumbs",
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": 1,
                        "name": "Home",
                        "item": f"{SITE}/",
                    },
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": "Wineries",
                        "item": f"{SITE}/wineries/",
                    },
                    {
                        "@type": "ListItem",
                        "position": 3,
                        "name": crumb,
                        "item": f"{SITE}{path}",
                    },
                ],
            },
            {
                "@type": "FAQPage",
                "@id": f"{SITE}{path}#faq",
                "mainEntity": faq_entities,
            },
        ],
    }

    area_param = "old-mission" if pen == "old-mission" else "leelanau"
    guide_spoke = (
        "old-mission-peninsula" if pen == "old-mission" else "leelanau-peninsula"
    )
    style = base_style()

    html = f"""<!DOCTYPE html>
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
<link rel="canonical" href="{SITE}{path}">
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
<meta property="og:url" content="{SITE}{path}">
<meta property="og:image" content="{SITE}/vineyard.jpg">
<meta property="og:image:alt" content="Vineyards in Traverse City wine country, Michigan">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(meta)}">
<meta name="twitter:image" content="{SITE}/vineyard.jpg">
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

<div class="top-bar">Michigan's #1 Wine Destination &nbsp;·&nbsp; 40+ Wineries on Two Peninsulas &nbsp;·&nbsp; Start Planning Today</div>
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
    <button class="nav-toggle" onclick="document.querySelector('.nav-links').classList.toggle('show')" aria-label="Menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg></button>
  </div>
</nav>
<section class="page-hero">
  <div class="page-hero-bg" style="background-image: url('{hero_img}');"></div>
  <div class="page-hero-content">
    <div class="page-hero-tag">{esc(hero_tag)}</div>
    <h1>{h1}</h1>
    <p class="page-hero-desc">{esc(hero_desc)}</p>
  </div>
</section>
<div class="breadcrumbs">
  <a href="/">Home</a><span>›</span>
  <a href="/wineries/">Wineries</a><span>›</span>
  <span class="current">{esc(crumb)}</span>
</div>

<section class="pen-intro" aria-label="Trail planner intro">
  <p>This page is the interactive {esc(crumb)} wine trail planner — filter stops, use the shared Leaflet map, load a suggested loop into <a class="body-link" href="/plan-your-day">Plan Your Day</a>, or request a driver quote. For every Traverse City tasting room on both peninsulas, start at the <a class="body-link" href="/wineries/">Traverse City wineries directory</a>. Sibling trail: {sibling}.</p>
  <div class="jump-links">
    <a href="/wineries/?area={area_param}">Directory · {esc(crumb)} filter</a>
    <a href="/winery-map">Full winery map</a>
    <a href="/journal/best-lake-view-wineries-traverse-city">Lake &amp; bay view guide</a>
    <a href="/wine-tour-guides/{guide_spoke}">Tour operators</a>
    <a href="#suggested-loops">Suggested loops</a>
    <a href="#faq">FAQ</a>
  </div>
</section>

<div class="ptp-wrap" data-peninsula-trail="{esc(pen)}">
  <div class="hub-filter-bar">
    <div class="hub-filter-row" role="group" aria-label="Filter trail stops">
      <span class="hub-filter-label">Filters</span>
      {attr_btns}
      <label class="hub-open-today"><input type="checkbox" id="ptpOpenToday"> Open today</label>
    </div>
  </div>
  <p class="results-count" id="ptpCount">{winery_n + cider_n} stops</p>
  <div class="hub-finder-layout">
    <div id="ptpMap" role="region" aria-label="{esc(crumb)} wine trail map"></div>
    <div>
      <div class="cards-grid" id="ptpGrid">
{cards}
      </div>
      <p class="hub-finder-empty" id="ptpEmpty" hidden>No stops match those filters. Clear a filter or turn off Open today.</p>
    </div>
  </div>
</div>

<section class="route-section" id="suggested-loops">
  <h2>Suggested loop routes</h2>
  <p>Built from venues already on this trail. Add a loop to My day to open <a class="body-link" href="/plan-your-day">Plan Your Day</a> with those stops loaded — then request a driver quote from the planner or the band below.</p>
  <div class="route-grid">
{routes_html(pen, by_slug)}
  </div>
</section>

{guide}

{faq_html}

<section class="quote-band">
  <h2>Want a driver for this peninsula?</h2>
  <p>Tell us your party size and preferred stops. We route the quote with this page as the source and tag interest as {esc(interest)}.</p>
  <button type="button" class="btn-primary" data-tour-quote data-tour-interest="{esc(interest)}" data-tour-label="{esc(interest)}">Get a driver quote</button>
</section>

<section class="newsletter">
  <div class="newsletter-inner">
    <h2>Stay Connected to Wine Country</h2>
    <p>Weekly updates on new wines, events, seasonal guides, and exclusive offers from Traverse City's finest wineries.</p>
    <form class="newsletter-form"><input type="email" name="email" placeholder="Enter your email address" required autocomplete="email"><button type="submit">Subscribe</button></form>
  </div>
</section>
<footer>
  <div class="footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <div class="logo"><span class="logo-main">Traverse City Wine</span><span class="logo-sub">Tours &amp; Winery Guide</span></div>
        <p>Practical guides to Traverse City wine country: wineries, tours, lodging, and day planning for Old Mission and Leelanau.</p>
      </div>
      <div class="footer-col"><h4>Explore</h4><ul>
        <li><a href="/wineries/">All Wineries</a></li>
        <li><a href="/old-mission-peninsula">Old Mission Peninsula</a></li>
        <li><a href="/leelanau-peninsula">Leelanau Peninsula</a></li>
        <li><a href="/journal/">Wine Country Journal</a></li>
        <li><a href="/events">Events Calendar</a></li>
      </ul></div>
      <div class="footer-col"><h4>Plan Your Trip</h4><ul>
        <li><a href="/wine-tours">Wine Tours</a></li>
        <li><a href="/where-to-stay">Hotels &amp; Lodging</a></li>
        <li><a href="/plan-your-day">Plan Your Day</a></li>
        <li><a href="/plan-your-visit">Visitor Guide</a></li>
        <li><a href="/about">About Us</a></li>
      </ul></div>
      <div class="footer-col"><h4>Resources</h4><ul>
        <li><a href="/advertise">Advertise With Us</a></li>
        <li><a href="/contact">Contact</a></li>
        <li><a href="/terms">Terms of Service</a></li>
        <li><a href="/privacy">Privacy Policy</a></li>
        <li><a href="/sitemap">Sitemap</a></li>
      </ul></div>
    </div>
    <div class="footer-bottom">
      <span>&copy; 2026 TraverseCityWineTours.com &middot; All Rights Reserved &middot; Built by <a href="https://solutionstud.io/" target="_blank" rel="noopener">Solution Studio</a></span>
      <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/sitemap">Sitemap</a>
    </div>
  </div>
</footer>
<script>
const nav=document.getElementById('mainNav');
window.addEventListener('scroll',()=>{{nav.classList.toggle('scrolled',window.scrollY>10);}});
</script>
<script src="/js/venue-map-data.js"></script>
<script src="/js/venue-hours-data.js"></script>
<script src="/js/hours.js"></script>
<script src="/js/my-day.js" defer></script>
<script src="/js/peninsula-trail-planner.js" defer></script>
<script src="/js/leads.js" defer></script>
</body>
</html>
"""
    out = ROOT / file_name
    out.write_text(html, encoding="utf-8")
    print(f"wrote {file_name} ({winery_n} wineries, {cider_n} cideries)")
    return file_name


def main() -> None:
    build_page("old-mission")
    build_page("leelanau")


if __name__ == "__main__":
    main()
