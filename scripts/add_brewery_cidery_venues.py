#!/usr/bin/env python3
"""Add verified brewery/cidery venues, pages, hub finders, research hours, and counts.

Run from repo root:
  python3 scripts/add_brewery_cidery_venues.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHECKED = "2026-12-25"

NEW_BREWERIES = [
    {
        "name": "Farm Club",
        "slug": "farm-club",
        "area": "Leelanau Peninsula",
        "type": "Brewery",
        "address": "10051 Lake Leelanau Drive, Traverse City, MI 49684",
        "phone": "(231) 252-3079",
        "website": "https://farmclubtc.com",
        "hours": "Tue–Fri 12–8pm · Sat–Sun 10am–8pm",
        "description": "Farm, restaurant, brewery, market, and bakery on Lake Leelanau Drive in Leelanau County — about seven miles from downtown Traverse City and reachable via the TART trail. House beers lean lagers, contemporary IPAs, and farmhouse ales with local agricultural ingredients.",
        "known_for": [
            "Farmhouse Ales",
            "Farm Restaurant",
            "Bakery & Market",
            "TART Trail Access",
        ],
        "amenities": [
            "Restaurant",
            "Brewery",
            "Patio",
            "Bakery & Market",
            "No Tour Buses",
        ],
        "lat": 44.8331634,
        "lng": -85.6883791,
        "hoursStatus": "verified",
        "hoursCheckedAt": CHECKED,
        "hoursSource": "https://farmclubtc.com",
        "hoursSchedules": [
            {
                "id": "current",
                "label": "Restaurant + Brewery",
                "validFrom": "01-01",
                "validThrough": "12-31",
                "hours": "Tue–Fri 12–8pm · Sat–Sun 10am–8pm",
            }
        ],
        "holidayClosures": [],
        "street": "10051 Lake Leelanau Drive",
        "locality": "Traverse City",
        "postal": "49684",
        "faqs": [
            (
                "Is Farm Club open in winter?",
                "Yes — the official site says winter is a quiet season with the restaurant and brewery open on the published schedule. Confirm before you go.",
            ),
            (
                "Are tour buses allowed?",
                "No. Farm Club states it does not allow tour buses.",
            ),
            (
                "Do they take reservations?",
                "No reservations — first come, first served for restaurant and patio seating.",
            ),
            (
                "What styles does the brewery focus on?",
                "Official brewery notes emphasize lagers, contemporary IPAs, and farmhouse ales with a wild yeast strain harvested on the property.",
            ),
        ],
        "body_sections": [
            (
                "Farm Restaurant and Brewery on Lake Leelanau Drive",
                "Farm Club combines a full-service restaurant, on-site brewery, bakery, and market about seven miles from downtown Traverse City in Leelanau County. Table service runs indoors and on the patio; drinks and snacks are also available from the outdoor bar or market. The brewery program focuses on drinkable lagers, contemporary IPAs, and farmhouse ales.",
            ),
            (
                "How It Fits a Peninsula Day",
                "Pair Farm Club with nearby Leelanau cider and wine stops, or use it as a trail-adjacent meal after a TART ride. Cross-check the cideries directory and brewery tours page if you want a guided day that mixes beer with tasting rooms.",
            ),
        ],
    },
    {
        "name": "Loco Boys Brewing",
        "slug": "loco-boys-brewing",
        "area": "Downtown Traverse City",
        "type": "Brewery",
        "address": "901 West Front Street, Traverse City, MI 49684",
        "phone": "(231) 252-2378",
        "website": "https://www.locoboysbrewing.com/",
        "hours": "Mon–Wed 4–9pm · Thu 4–10pm · Fri–Sat 12–10pm · Sun 12–9pm",
        "description": "Craft brewery and restaurant near Traverse City’s Slabtown neighborhood on West Front Street. Local-focused taproom pouring a rotating craft beer list alongside a full kitchen.",
        "known_for": [
            "Slabtown Taproom",
            "Craft Beer & Kitchen",
            "West Front Street",
            "Local Ingredients Focus",
        ],
        "amenities": [
            "Taproom",
            "Full Kitchen",
            "Downtown / Slabtown",
            "Craft Beer",
        ],
        "lat": 44.7637148,
        "lng": -85.6382483,
        "hoursStatus": "verified",
        "hoursCheckedAt": CHECKED,
        "hoursSource": "https://www.locoboysbrewing.com/",
        "hoursSchedules": [
            {
                "id": "current",
                "label": "Current",
                "validFrom": "01-01",
                "validThrough": "12-31",
                "hours": "Mon–Wed 4–9pm · Thu 4–10pm · Fri–Sat 12–10pm · Sun 12–9pm",
            }
        ],
        "holidayClosures": [],
        "street": "901 West Front Street",
        "locality": "Traverse City",
        "postal": "49684",
        "faqs": [
            (
                "Where is Loco Boys?",
                "901 West Front Street in Traverse City, near the Slabtown neighborhood west of downtown’s Front Street core.",
            ),
            (
                "Do they serve food?",
                "Yes — the brewery operates with a restaurant kitchen alongside the tap list.",
            ),
            (
                "What are the published hours?",
                "Mon–Wed 4–9pm, Thursday 4–10pm, Friday–Saturday 12–10pm, Sunday 12–9pm per the official site. Confirm before you go.",
            ),
            (
                "How do I add it to a wine day?",
                "Use it as a late downtown stop after peninsula tastings, or request a driver quote that includes brewery stops.",
            ),
        ],
        "body_sections": [
            (
                "Slabtown Brewery on West Front Street",
                "Loco Boys Brewing pours at 901 West Front Street near Slabtown. The taproom pairs a rotating craft beer list with a full kitchen — a useful in-town beer stop when your day already covered Old Mission or Leelanau tasting rooms.",
            ),
            (
                "Planning Around Downtown Breweries",
                "Nearby downtown options include Rare Bird, Workshop, North Peak, and MiddleCoast. Compare routes on the brewery tours page or stitch stops in Plan Your Day.",
            ),
        ],
    },
    {
        "name": "Stone Hound Brewing Company",
        "slug": "stone-hound-brewing",
        "area": "Acme / Nearby",
        "type": "Brewery",
        "address": "3593 Bunker Hill Road, Williamsburg, MI 49690",
        "phone": "(231) 421-5010",
        "website": "https://stonehoundbrewing.com/welcome",
        "hours": "Sun–Thu 10am–10pm · Fri–Sat 10am–11pm",
        "description": "Brewery and kitchen on the eastern shore of Grand Traverse Bay in Acme Township (Williamsburg). In-house beer, a full food menu with vegetarian and vegan options, patio seating when weather allows, pinball, and live music.",
        "known_for": [
            "Bay-Side Taproom",
            "In-House Brewing",
            "Kitchen & Brunch",
            "Patio & Live Music",
        ],
        "amenities": [
            "Taproom",
            "Full Kitchen",
            "Patio",
            "Live Music",
            "Pinball",
        ],
        "lat": 44.7643489,
        "lng": -85.5055589,
        "hoursStatus": "verified",
        "hoursCheckedAt": CHECKED,
        "hoursSource": "https://stonehoundbrewing.com/welcome",
        "hoursSchedules": [
            {
                "id": "current",
                "label": "Taproom",
                "validFrom": "01-01",
                "validThrough": "12-31",
                "hours": "Sun–Thu 10am–10pm · Fri–Sat 10am–11pm",
            }
        ],
        "holidayClosures": [],
        "hoursNote": "Kitchen hours close earlier than the taproom; brunch menu published daily 10am–1pm on the official site.",
        "street": "3593 Bunker Hill Road",
        "locality": "Williamsburg",
        "postal": "49690",
        "faqs": [
            (
                "Where is Stone Hound?",
                "3593 Bunker Hill Road in Williamsburg (Acme Township), on the eastern shore of Grand Traverse Bay just outside Traverse City.",
            ),
            (
                "Do they serve food?",
                "Yes — a lunch and dinner kitchen plus a daily brunchfast menu. The site notes most dishes can be made vegetarian or vegan.",
            ),
            (
                "What are taproom hours?",
                "Sunday–Thursday 10am–10pm and Friday–Saturday 10am–11pm per the official site. Kitchen hours end earlier.",
            ),
            (
                "Is there a second location?",
                "The official site says a downtown Traverse City location is coming. Confirm current pour locations before you plan around downtown pins only.",
            ),
        ],
        "body_sections": [
            (
                "Bay-Side Brewing in Acme Township",
                "Stone Hound sits at 3593 Bunker Hill Road in Williamsburg with Grand Traverse Bay nearby. Beer is brewed in-house; the kitchen covers lunch, dinner, and a daily brunch window. Patio seating, pinball, and live music round out the visit when scheduled.",
            ),
            (
                "Day-Trip Pairing from Traverse City",
                "Use Stone Hound as an east-bay stop after Old Mission tastings or before returning downtown. For a guided itinerary that includes brewery stops, see brewery tours and the tour-quote flow.",
            ),
        ],
    },
    {
        "name": "Grand Traverse Brewing Company",
        "slug": "grand-traverse-brewing",
        "area": "Traverse City",
        "type": "Brewery",
        "address": "1974 Cass-Hartman Ct., Suite C, Traverse City, MI 49685",
        "phone": "(231) 590-8507",
        "website": "https://gtbeer.com/",
        "hours": "",
        "description": "Traverse City production brewery near Cherry Capital Airport offering tastings with pints, growlers, and kegs by appointment. Contact the brewery before visiting — it is not a walk-in downtown taproom.",
        "known_for": [
            "Production Facility",
            "Appointment Tastings",
            "Growlers & Kegs",
            "Near TVC Airport",
        ],
        "amenities": [
            "Production Facility",
            "Appointment-Only Tasting",
            "Growler Fills",
        ],
        "lat": 44.71490815,
        "lng": -85.62398517,
        "hoursStatus": "call-ahead",
        "hoursCheckedAt": CHECKED,
        "hoursSource": "https://gtbeer.com/",
        "hoursNote": "Official site: tastings by appointment only. Call or email before you go.",
        "hoursSchedules": [],
        "holidayClosures": [],
        "street": "1974 Cass-Hartman Ct., Suite C",
        "locality": "Traverse City",
        "postal": "49685",
        "faqs": [
            (
                "Can I walk in for a pint?",
                "Not as a standard walk-in taproom. The official site says tastings are by appointment only for now.",
            ),
            (
                "Where is the facility?",
                "1974 Cass-Hartman Ct., Suite C, Traverse City — minutes from downtown and Cherry Capital Airport per the brewery.",
            ),
            (
                "What can I buy?",
                "The site mentions pints, growlers, and kegs available for tasting appointments. Confirm current offerings when you schedule.",
            ),
            (
                "How should visitors plan around it?",
                "Treat it as a scheduled production visit, not an open-today downtown stop. Use the brewery directory map for walk-in taprooms when you need verified open hours.",
            ),
        ],
        "body_sections": [
            (
                "Appointment-Only Production Brewery",
                "Grand Traverse Brewing Company operates a production facility at Cass-Hartman Court. The official site invites visitors for a tasting with pints, growlers, and kegs — by appointment only. Call (231) 590-8507 or email info@gtbeer.com before you route a day around this stop.",
            ),
            (
                "Searching for Walk-In Taprooms Instead?",
                "If you need a same-day pour without an appointment, use downtown and peninsula brewery pages on this directory, filter Open today on the breweries hub, or request a brewery-capable tour quote.",
            ),
        ],
    },
]

NEW_CIDERIES = [
    {
        "name": "Heartwood Ciders",
        "slug": "heartwood-ciders",
        "area": "Leelanau Peninsula",
        "type": "Cidery",
        "address": "13775 S. Lautner Rd., Traverse City, MI 49684",
        "phone": "(231) 252-2053",
        "website": "https://heartwoodciders.com",
        "hours": "",
        "description": "Family-run orchard cidery about five miles from downtown Traverse City off M-72 in Leelanau County. Tasting room with hard cider flights, patio seating, and orchard setting.",
        "known_for": [
            "Orchard Tasting Room",
            "Hard Cider Flights",
            "Patio & Orchard",
            "Family-Run Farm",
        ],
        "amenities": [
            "Tasting Room",
            "Orchard Setting",
            "Patio",
            "Growlers To-Go",
            "Family Friendly",
        ],
        "photo": "vineyard.jpg",
        "lat": 44.777981175472,
        "lng": -85.731757919179,
        "hoursStatus": "call-ahead",
        "hoursCheckedAt": CHECKED,
        "hoursSource": "https://heartwoodciders.com/",
        "hoursNote": "Regular weekly hours were not clearly published on the official site at audit (holiday-week hours were posted). Call ahead or check the site before you go.",
        "hoursSchedules": [],
        "holidayClosures": [
            {"id": "christmas", "name": "Christmas Day", "monthDay": "12-25"},
        ],
        "holidayHours": [
            {"id": "christmas-eve", "monthDay": "12-24", "hours": "Daily 12–6pm"},
            {"id": "dec-26", "monthDay": "12-26", "hours": "Daily 12–8pm"},
            {"id": "dec-27", "monthDay": "12-27", "hours": "Daily 12–6pm"},
            {"id": "new-years-eve", "monthDay": "12-31", "hours": "Daily 2–9pm"},
            {"id": "new-years", "monthDay": "01-01", "hours": "Daily 12–8pm"},
        ],
        "street": "13775 S. Lautner Rd.",
        "locality": "Traverse City",
        "postal": "49684",
        "faqs": [
            (
                "How far is Heartwood from downtown Traverse City?",
                "About five miles west of downtown off M-72 in Leelanau County, per the cidery.",
            ),
            (
                "Do they require reservations?",
                "The official site says reservations are not required (first come, first served). Tour groups should contact them ahead.",
            ),
            (
                "What do they pour?",
                "The site describes multiple hard ciders on tap plus non-alcoholic sparkling apple and seasonal hot cider on weekends.",
            ),
            (
                "Are hours posted?",
                "Confirm before you go. At audit time the official site highlighted holiday-week hours rather than a clear year-round weekly schedule.",
            ),
        ],
        "body_sections": [
            (
                "Orchard Cidery off M-72",
                "Heartwood Ciders pours on South Lautner Road in a family-run orchard setting just west of Traverse City. Expect tasting flights, patio space, and cider made on the farm property — a quieter Leelanau stop than downtown cider bars.",
            ),
            (
                "Pairing with Nearby Cider and Wine",
                "Combine Heartwood with Tandem, Suttons Bay Ciders, Taproot Cellars, or Bel Lago on a Leelanau loop. Use the cideries hub map and Plan Your Day to sequence orchard stops without doubling back.",
            ),
        ],
    },
    {
        "name": "Taproot Cellars",
        "slug": "taproot-cellars",
        "area": "Leelanau Peninsula",
        "type": "Cidery",
        "address": "8844 E Lincoln Rd., Cedar, MI 49621",
        "phone": "",
        "website": "https://taprootcellars.com",
        "hours": "Thu–Fri 3–8pm · Sat 12–7pm · Sun 12–4pm",
        "description": "Artisanal cidery on farmland near Cedar in Leelanau County — a chef-led tasting room for small-batch hard cider about five miles from downtown Traverse City. Distinct from downtown Taproot Cider House on Front Street.",
        "known_for": [
            "Small-Batch Cider",
            "Chef-Led Cidery",
            "Cedar Farm Setting",
            "Intimate Tasting Room",
        ],
        "amenities": [
            "Tasting Room",
            "Farm Setting",
            "Small-Batch Cider",
        ],
        "photo": "grapes.jpg",
        "lat": 44.795838945916,
        "lng": -85.678297553993,
        "hoursStatus": "verified",
        "hoursCheckedAt": CHECKED,
        "hoursSource": "https://taprootcellars.com",
        "hoursSchedules": [
            {
                "id": "current",
                "label": "Current",
                "validFrom": "01-01",
                "validThrough": "12-31",
                "hours": "Thu–Fri 3–8pm · Sat 12–7pm · Sun 12–4pm",
            }
        ],
        "holidayClosures": [],
        "street": "8844 E Lincoln Rd.",
        "locality": "Cedar",
        "postal": "49621",
        "email": "taprootfarmscidery@gmail.com",
        "faqs": [
            (
                "Is Taproot Cellars the same as Taproot Cider House?",
                "No. Taproot Cellars is the Cedar/Leelanau farm cidery. Taproot Cider House is the downtown Traverse City cider restaurant on Front Street.",
            ),
            (
                "Where is it?",
                "8844 E Lincoln Rd., Cedar, MI 49621 — farmland near Cedar, about five miles from downtown Traverse City per the cidery.",
            ),
            (
                "What are the published hours?",
                "Thursday–Friday 3–8pm, Saturday 12–7pm, Sunday 12–4pm per the official site (hours noted as starting August 13). Confirm before you go.",
            ),
            (
                "How do I contact them?",
                "Email taprootfarmscidery@gmail.com via the official site. Phone is not listed on the homepage at audit time.",
            ),
        ],
        "body_sections": [
            (
                "Farm Cidery near Cedar",
                "Taproot Cellars is a boutique hard-cider tasting room on East Lincoln Road near Cedar. The project is chef-led and oriented toward intimate, small-batch pours in a farm setting — different from the downtown Taproot Cider House kitchen and bar.",
            ),
            (
                "Leelanau Cider Loop",
                "Stack Taproot Cellars with Heartwood, Tandem, Suttons Bay Ciders, or Bel Lago when you want orchard and farm cider outside downtown. Filter the cideries hub by Leelanau to see the peninsula set on the map.",
            ),
        ],
    },
]


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def esc(s: str) -> str:
    return (
        (s or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def esc_js(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def area_filter_key(area: str) -> str:
    a = (area or "").lower()
    if "old mission" in a:
        return "old-mission"
    if any(x in a for x in ("leelanau", "suttons bay", "cedar", "lake leelanau")):
        return "leelanau"
    if any(x in a for x in ("bellaire", "elk rapids", "lake ann", "nearby", "acme", "williamsburg")):
        return "nearby"
    return "in-town"


def json_store_fields(v: dict) -> dict:
    out = {k: v[k] for k in v if k not in {"street", "locality", "postal", "faqs", "body_sections", "email"}}
    return out


def research_entry(v: dict) -> dict:
    entry = {
        "hoursStatus": v["hoursStatus"],
        "hoursSource": v.get("hoursSource"),
        "hours": v.get("hours") or "",
        "hoursSchedules": v.get("hoursSchedules") or [],
        "holidayClosures": v.get("holidayClosures") or [],
        "hoursCheckedAt": v.get("hoursCheckedAt") or CHECKED,
    }
    if v.get("hoursNote"):
        entry["hoursNote"] = v["hoursNote"]
    if v.get("holidayHours"):
        entry["holidayHours"] = v["holidayHours"]
    return entry


def brewery_page(v: dict) -> str:
    slug = v["slug"]
    name = v["name"]
    title = f"{name} | Traverse City Brewery Guide"
    desc = v["description"]
    meta = desc if len(desc) <= 155 else desc[:152].rsplit(" ", 1)[0] + "…"
    kf = "".join(f'<span class="kf-tag">{esc(x)}</span>' for x in v["known_for"])
    am = "".join(f'<span class="amenity-tag">{esc(x)}</span>' for x in v["amenities"])
    faqs_schema = []
    faqs_html = []
    for q, a in v["faqs"]:
        faqs_schema.append(
            {
                "@type": "Question",
                "name": q,
                "acceptedAnswer": {"@type": "Answer", "text": a},
            }
        )
        faqs_html.append(
            f'<div class="faq-item"><h3>{esc(q)}</h3><p>{esc(a)}</p></div>'
        )
    sections = ""
    for h2, p in v["body_sections"]:
        sections += f"<h2>{esc(h2)}</h2>\n    <p>{esc(p)}</p>\n    "
    hours = v.get("hours") or ""
    hours_status = v.get("hoursStatus") or "call-ahead"
    hours_row = (
        f'<div class="info-row" data-hours-block data-hours="{esc(hours)}" '
        f'data-hours-status="{esc(hours_status)}" data-hours-checked="{esc(v.get("hoursCheckedAt") or "")}" '
        f'data-hours-slug="{esc(slug)}"><span class="info-icon">🕐</span>'
        f'<span class="info-text"><span class="hours-raw">{esc(hours or "Call ahead — hours not confirmed")}</span></span></div>'
    )
    phone_row = ""
    if v.get("phone"):
        phone_row = (
            f'<div class="info-row"><span class="info-icon">📞</span>'
            f'<span class="info-text"><a href="tel:{esc(v["phone"])}">{esc(v["phone"])}</a></span></div>'
        )
    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Brewery",
                "@id": f"https://traversecitywinetour.com/breweries/{slug}#place",
                "name": name,
                "description": desc,
                "url": f"https://traversecitywinetour.com/breweries/{slug}",
                "address": {
                    "@type": "PostalAddress",
                    "streetAddress": v["street"],
                    "addressLocality": v["locality"],
                    "addressRegion": "MI",
                    "addressCountry": "US",
                    "postalCode": v["postal"],
                },
                "telephone": v.get("phone") or None,
                "sameAs": [v["website"]],
                "geo": {
                    "@type": "GeoCoordinates",
                    "latitude": v["lat"],
                    "longitude": v["lng"],
                },
            },
            {
                "@type": "BreadcrumbList",
                "@id": f"https://traversecitywinetour.com/breweries/{slug}#breadcrumbs",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://traversecitywinetour.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Breweries", "item": "https://traversecitywinetour.com/breweries/"},
                    {"@type": "ListItem", "position": 3, "name": name, "item": f"https://traversecitywinetour.com/breweries/{slug}"},
                ],
            },
            {
                "@type": "FAQPage",
                "@id": f"https://traversecitywinetour.com/breweries/{slug}#faq",
                "mainEntity": faqs_schema,
            },
        ],
    }
    if not schema["@graph"][0]["telephone"]:
        del schema["@graph"][0]["telephone"]
    if hours and hours_status == "verified":
        schema["@graph"][0]["openingHours"] = hours

    # Reuse styles from an existing brewery detail page head chunk via template read
    style_src = (ROOT / "breweries/middlecoast-brewing.html").read_text(encoding="utf-8")
    style = re.search(r"<style>.*?</style>", style_src, re.S).group(0)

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
<link rel="canonical" href="https://traversecitywinetour.com/breweries/{slug}">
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
<meta property="og:url" content="https://traversecitywinetour.com/breweries/{slug}">
<meta property="og:image" content="https://traversecitywinetour.com/vineyard.jpg">
<meta property="og:image:alt" content="Vineyards in Traverse City wine country, Michigan">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(meta)}">
<meta name="twitter:image" content="https://traversecitywinetour.com/vineyard.jpg">
<link rel="stylesheet" href="/css/fonts.css">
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
<div class="detail-hero">
  <div class="area">Brewery · {esc(v["area"])}</div>
  <h1>{esc(name)}</h1>
</div>
<a href="/breweries/" class="back-link">← Back to All Breweries</a>
<div class="detail-body">
  <div class="detail-main">
    <p>{esc(desc)}</p>
    <div class="known-for">
      <h3>Known For</h3>
      <div class="kf-tags">{kf}</div>
    </div>
    {sections}
    <h2>Planning Your Visit</h2>
    <p>Address: {esc(v["address"])}.{" Phone: " + esc(v["phone"]) + "." if v.get("phone") else ""} Confirm hours and any appointment rules with the brewery before you go. We do not invent fees or amenities beyond what the venue publishes.</p>
    <h2>Frequently Asked Questions</h2>
    {"".join(faqs_html)}
  </div>
  <div>
    <div class="info-card">
      <h3>Visit Info</h3>
      <div class="info-row"><span class="info-icon">📍</span><span class="info-text">{esc(v["address"])}</span></div>
      {phone_row}
      {hours_row}
      <div class="info-row"><span class="info-icon">🌐</span><span class="info-text"><a href="{esc(v["website"])}" target="_blank" rel="noopener">Visit Website</a></span></div>
      <a href="{esc(v["website"])}" target="_blank" rel="noopener" class="cta-btn">Visit Website</a>
      <div class="venue-plan-actions">
      <button type="button" class="my-day-add" data-add-to-day="{esc(slug)}" data-add-to-day-name="{esc(name)}" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>
      <button type="button" class="winery-tour-quote" data-tour-quote data-venue-name="{esc(name)}" data-venue-slug="{esc(slug)}" data-venue-type="brewery" data-planner-stop="{esc(slug)}">Get a driver quote</button>
      <a href="/brewery-tours" class="winery-tour-secondary">Browse brewery tours</a>
    </div>
      <div class="amenities">
        <h4>Amenities</h4>
        <div class="amenity-tags">{am}</div>
      </div>
    </div>
  </div>
</div>

<section class="winery-tour-cta-band" aria-label="Add to your day or request a driver quote">
  <div class="winery-tour-cta-band-inner">
    <div class="winery-tour-cta-copy">
      <h2>Add {esc(name)} to your day</h2>
      <p>Save this brewery stop while you browse, then open Plan Your Day — or send a quick driver-quote request.</p>
    </div>
    <div class="winery-tour-cta-band-actions">
      <button type="button" class="my-day-add" data-add-to-day="{esc(slug)}" data-add-to-day-name="{esc(name)}" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>
      <button type="button" class="winery-tour-quote" data-tour-quote data-venue-name="{esc(name)}" data-venue-slug="{esc(slug)}" data-venue-type="brewery" data-planner-stop="{esc(slug)}">Get a driver quote</button>
    </div>
  </div>
</section>

<!-- venue-claim-cta:start -->
<aside class="venue-claim-cta" aria-label="Claim or feature this listing">
  <div class="venue-claim-cta-inner">Own or manage this tasting room? <a href="/advertise?tier=sponsored&venue={esc(slug)}">Claim or feature your listing →</a></div>
</aside>
<!-- venue-claim-cta:end -->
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
</body>
</html>
"""


def cidery_page(v: dict) -> str:
    slug = v["slug"]
    name = v["name"]
    title = f"{name} | Traverse City Cidery Guide"
    desc = v["description"]
    meta = desc if len(desc) <= 155 else desc[:152].rsplit(" ", 1)[0] + "…"
    kf = "".join(f'<span class="known-for-tag">{esc(x)}</span>' for x in v["known_for"])
    am = "".join(f'<span class="amenity-tag">{esc(x)}</span>' for x in v["amenities"])
    faqs_schema = []
    faqs_html = []
    for q, a in v["faqs"]:
        faqs_schema.append(
            {
                "@type": "Question",
                "name": q,
                "acceptedAnswer": {"@type": "Answer", "text": a},
            }
        )
        faqs_html.append(
            f'<div class="faq-item"><h3>{esc(q)}</h3><p>{esc(a)}</p></div>'
        )
    sections = ""
    for h2, p in v["body_sections"]:
        sections += f"<h2>{esc(h2)}</h2>\n    <p>{esc(p)}</p>\n    "
    hours = v.get("hours") or ""
    hours_status = v.get("hoursStatus") or "call-ahead"
    hours_row = (
        f'<div class="info-row" data-hours-block data-hours="{esc(hours)}" '
        f'data-hours-status="{esc(hours_status)}" data-hours-checked="{esc(v.get("hoursCheckedAt") or "")}" '
        f'data-hours-slug="{esc(slug)}"><span class="info-icon">🕐</span>'
        f'<span class="info-text"><span class="hours-raw">{esc(hours or "Call ahead — hours not confirmed")}</span></span></div>'
    )
    phone_row = ""
    if v.get("phone"):
        phone_row = (
            f'<div class="info-row"><span class="info-icon">📞</span>'
            f'<span class="info-text"><a href="tel:{esc(v["phone"])}">{esc(v["phone"])}</a></span></div>'
        )
    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": ["Winery", "LocalBusiness"],
                "@id": f"https://traversecitywinetour.com/cideries/{slug}#place",
                "name": name,
                "description": desc,
                "url": f"https://traversecitywinetour.com/cideries/{slug}",
                "address": {
                    "@type": "PostalAddress",
                    "streetAddress": v["street"],
                    "addressLocality": v["locality"],
                    "addressRegion": "MI",
                    "addressCountry": "US",
                    "postalCode": v["postal"],
                },
                "additionalType": "https://schema.org/Winery",
                "telephone": v.get("phone") or None,
                "sameAs": [v["website"]],
                "geo": {
                    "@type": "GeoCoordinates",
                    "latitude": v["lat"],
                    "longitude": v["lng"],
                },
            },
            {
                "@type": "BreadcrumbList",
                "@id": f"https://traversecitywinetour.com/cideries/{slug}#breadcrumbs",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://traversecitywinetour.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Cideries", "item": "https://traversecitywinetour.com/cideries/"},
                    {"@type": "ListItem", "position": 3, "name": name, "item": f"https://traversecitywinetour.com/cideries/{slug}"},
                ],
            },
            {
                "@type": "FAQPage",
                "@id": f"https://traversecitywinetour.com/cideries/{slug}#faq",
                "mainEntity": faqs_schema,
            },
        ],
    }
    if not schema["@graph"][0]["telephone"]:
        del schema["@graph"][0]["telephone"]
    if hours and hours_status == "verified":
        schema["@graph"][0]["openingHours"] = hours

    style_src = (ROOT / "cideries/tandem-ciders.html").read_text(encoding="utf-8")
    style = re.search(r"<style>.*?</style>", style_src, re.S).group(0)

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
<link rel="canonical" href="https://traversecitywinetour.com/cideries/{slug}">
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
<meta property="og:url" content="https://traversecitywinetour.com/cideries/{slug}">
<meta property="og:image" content="https://traversecitywinetour.com/vineyard.jpg">
<meta property="og:image:alt" content="Vineyards in Traverse City wine country, Michigan">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(meta)}">
<meta name="twitter:image" content="https://traversecitywinetour.com/vineyard.jpg">
<link rel="stylesheet" href="/css/fonts.css">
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
  </div>
</nav>
<div class="detail-hero cider">
  <div class="area">Cidery · {esc(v["area"])}</div>
  <h1>{esc(name)}</h1>
</div>
<div class="detail-body">
  <div class="detail-main">
    <p>{esc(desc)}</p>
    <div class="known-for">
      <h3>Known For</h3>
      <div class="known-for-tags">{kf}</div>
    </div>
    {sections}
    <h2>Planning Your Visit</h2>
    <p>Address: {esc(v["address"])}.{" Phone: " + esc(v["phone"]) + "." if v.get("phone") else ""} Confirm hours with the cidery before you go. We do not invent fees or amenities beyond what the venue publishes.</p>
    <h2>Frequently Asked Questions</h2>
    {"".join(faqs_html)}
  </div>
  <div>
    <div class="info-card">
      <h3>Visit Info</h3>
      <div class="info-row"><span class="info-icon">📍</span><span class="info-text">{esc(v["address"])}</span></div>
      {phone_row}
      {hours_row}
      <div class="info-row"><span class="info-icon">🌐</span><span class="info-text"><a href="{esc(v["website"])}" target="_blank" rel="noopener">Visit Website</a></span></div>
      <a href="{esc(v["website"])}" target="_blank" rel="noopener" class="cta-btn">Visit Website</a>
      <div class="venue-plan-actions">
      <button type="button" class="my-day-add" data-add-to-day="{esc(slug)}" data-add-to-day-name="{esc(name)}" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>
      <button type="button" class="winery-tour-quote" data-tour-quote data-venue-name="{esc(name)}" data-venue-slug="{esc(slug)}" data-venue-type="cidery" data-planner-stop="{esc(slug)}">Get a driver quote</button>
      <a href="/wine-tours" class="winery-tour-secondary">Browse wine tour operators</a>
    </div>
      <div class="amenities">
        <h4>Amenities</h4>
        <div class="amenity-tags">{am}</div>
      </div>
    </div>
  </div>
</div>

<section class="winery-tour-cta-band" aria-label="Add to your day or request a driver quote">
  <div class="winery-tour-cta-band-inner">
    <div class="winery-tour-cta-copy">
      <h2>Add {esc(name)} to your day</h2>
      <p>Save this cidery stop while you browse, then open Plan Your Day to map nearby wineries — or send a quick driver-quote request.</p>
    </div>
    <div class="winery-tour-cta-band-actions">
      <button type="button" class="my-day-add" data-add-to-day="{esc(slug)}" data-add-to-day-name="{esc(name)}" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>
      <button type="button" class="winery-tour-quote" data-tour-quote data-venue-name="{esc(name)}" data-venue-slug="{esc(slug)}" data-venue-type="cidery" data-planner-stop="{esc(slug)}">Get a driver quote</button>
    </div>
  </div>
</section>

<!-- venue-claim-cta:start -->
<aside class="venue-claim-cta" aria-label="Claim or feature this listing">
  <div class="venue-claim-cta-inner">Own or manage this tasting room? <a href="/advertise?tier=sponsored&venue={esc(slug)}">Claim or feature your listing →</a></div>
</aside>
<!-- venue-claim-cta:end -->
<footer>
  <div class="footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <a href="/" class="logo"><img src="/logo.svg" alt="Traverse City Wine Guide" height="44" style="display:block;"></a>
        <p>Your complete guide to exploring Michigan's premier wine region — and craft beverage scene.</p>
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
</body>
</html>
"""


def upsert_list(items: list, new_items: list) -> tuple[int, int]:
    by_slug = {v["slug"]: i for i, v in enumerate(items)}
    added = 0
    updated = 0
    for raw in new_items:
        store = json_store_fields(raw)
        if store["slug"] in by_slug:
            items[by_slug[store["slug"]]] = store
            updated += 1
        else:
            items.append(store)
            added += 1
    return added, updated


def main() -> None:
    breweries = load_json(ROOT / "data-breweries.json")
    cideries = load_json(ROOT / "data-cideries.json")
    before_b = sum(1 for v in breweries if (v.get("listingStatus") or "active") == "active")
    before_c = sum(1 for v in cideries if (v.get("listingStatus") or "active") == "active")

    ba, bu = upsert_list(breweries, NEW_BREWERIES)
    ca, cu = upsert_list(cideries, NEW_CIDERIES)
    save_json(ROOT / "data-breweries.json", breweries)
    save_json(ROOT / "data-cideries.json", cideries)
    print(f"breweries +{ba} ~{bu}; cideries +{ca} ~{cu}")

    research = load_json(ROOT / "scripts/hours_research_2026_12_08.json")
    for v in NEW_BREWERIES:
        research.setdefault("breweries", {})[v["slug"]] = research_entry(v)
    for v in NEW_CIDERIES:
        research.setdefault("cideries", {})[v["slug"]] = research_entry(v)
    save_json(ROOT / "scripts/hours_research_2026_12_08.json", research)

    for v in NEW_BREWERIES:
        path = ROOT / "breweries" / f"{v['slug']}.html"
        path.write_text(brewery_page(v), encoding="utf-8")
        print("wrote", path.relative_to(ROOT))
    for v in NEW_CIDERIES:
        path = ROOT / "cideries" / f"{v['slug']}.html"
        path.write_text(cidery_page(v), encoding="utf-8")
        print("wrote", path.relative_to(ROOT))

    after_b = sum(1 for v in breweries if (v.get("listingStatus") or "active") == "active")
    after_c = sum(1 for v in cideries if (v.get("listingStatus") or "active") == "active")
    print(f"active counts brewery {before_b}->{after_b}, cidery {before_c}->{after_c}")


if __name__ == "__main__":
    main()
