#!/usr/bin/env python3
"""Rebuild /wineries/riesling.html and /wineries/sparkling.html from data-wineries.json."""
from __future__ import annotations

import html
import json
import re
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "data-wineries.json").read_text(encoding="utf-8"))

STYLE_LABEL = {
    "dry-riesling": "Dry Riesling",
    "semi-dry-riesling": "Semi-dry Riesling",
    "sparkling": "Sparkling",
    "rose": "Rosé",
    "reds": "Reds",
    "ice-dessert": "Ice / dessert",
    "cider": "Cider",
}

RIESLING_STYLES = ("dry-riesling", "semi-dry-riesling", "ice-dessert")


def esc(s: str) -> str:
    return html.escape(s, quote=True)


def host_label(url: str) -> str:
    host = urlparse(url).netloc.replace("www.", "")
    return host or url


def pen_label(pen: str) -> str:
    if "Old Mission" in (pen or ""):
        return "Old Mission Peninsula"
    if "Leelanau" in (pen or ""):
        return "Leelanau Peninsula"
    return pen or ""


def full_desc(w: dict) -> str:
    text = (w.get("description") or "").strip()
    return text


def style_labels(styles: list[str]) -> str:
    return ", ".join(STYLE_LABEL.get(s, s) for s in styles)


def bottles_for(w: dict, wanted: tuple[str, ...] | None = None) -> list[str]:
    notes = w.get("wineStyleNotes") or {}
    styles = wanted or tuple(w.get("wineStyles") or [])
    out: list[str] = []
    seen = set()
    for sid in styles:
        for bottle in notes.get(sid) or []:
            if bottle not in seen:
                seen.add(bottle)
                out.append(bottle)
    return out


def venue_card(w: dict, *, section: str, bottle_styles: tuple[str, ...] | None = None, style_filter: tuple[str, ...] | None = None) -> str:
    slug = w["slug"]
    styles = [s for s in (w.get("wineStyles") or []) if (style_filter is None or s in style_filter)]
    if style_filter is None:
        styles = list(w.get("wineStyles") or [])
    bottles = bottles_for(w, bottle_styles)
    source = w.get("wineStyleSource") or w.get("website") or "#"
    desc = full_desc(w)
    card_id = f"{slug}-{section}"
    return f"""
<article class="venue-card" id="{esc(card_id)}">
  <div class="venue-card-top">
    <div>
      <div class="venue-pen">{esc(pen_label(w.get('peninsula') or ''))}</div>
      <h3><a class="body-link" href="/wineries/{esc(slug)}">{esc(w['name'])}</a></h3>
      <div class="venue-styles">{esc(style_labels(styles))}</div>
    </div>
    <div class="venue-actions">
      <button type="button" class="my-day-add" data-add-to-day="{esc(slug)}" data-add-to-day-name="{esc(w['name'])}" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>
      <a class="btn-outline-dark small" href="/wineries/{esc(slug)}">Venue page</a>
    </div>
  </div>
  <p class="venue-desc">{esc(desc)}</p>
  <p class="must-try"><strong>Bottles listed:</strong> {esc(', '.join(bottles)) if bottles else 'See the winery website for the current list.'}</p>
  <p class="venue-source">Website: <a href="{esc(source)}" target="_blank" rel="noopener">{esc(host_label(source))}</a></p>
</article>
"""


def item_list(venues: list[dict]) -> str:
    items = []
    for i, w in enumerate(venues, 1):
        items.append(
            {
                "@type": "ListItem",
                "position": i,
                "name": w["name"],
                "url": f"https://traversecitywinetour.com/wineries/{w['slug']}",
            }
        )
    return json.dumps(items, indent=8, ensure_ascii=False)


def tagged_with(*style_ids: str) -> list[dict]:
    out = []
    for w in DATA["wineries"]:
        styles = set(w.get("wineStyles") or [])
        if styles.intersection(style_ids):
            out.append(w)
    return out


def shared_css() -> str:
    path = ROOT / "wineries" / "riesling.html"
    text = path.read_text(encoding="utf-8")
    m = re.search(r"<style>(.*?)</style>", text, re.S)
    assert m
    css = m.group(1)
    # venue-styles should not force capitalize (breaks Rosé / Ice / dessert)
    css = css.replace(
        ".venue-styles{font-size:0.72rem;color:var(--text-light);text-transform:capitalize;}",
        ".venue-styles{font-size:0.72rem;color:var(--text-light);}",
    )
    return css


SHARED_FOOT = """
<section class="newsletter">
  <div class="newsletter-inner">
    <h2>Stay Connected to Wine Country</h2>
    <p>Seasonal tasting tips, style guides, and Traverse City wine-day ideas.</p>
    <form class="newsletter-form"><input type="email" name="email" placeholder="Enter your email address" required autocomplete="email"><button type="submit">Subscribe</button></form>
  </div>
</section>
<footer>
  <div class="footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <div class="logo"><span class="logo-main">Traverse City Wine</span><span class="logo-sub">Tours & Winery Guide</span></div>
        <p>Your complete guide to exploring Michigan's premier wine region. Discover wineries, plan tours, and experience the best of Traverse City wine country.</p>
      </div>
      <div class="footer-col"><h4>Explore</h4><ul>
        <li><a href="/wineries/">All Wineries</a></li>
        <li><a href="/wineries/riesling">Michigan Riesling</a></li>
        <li><a href="/wineries/sparkling">Sparkling Wine</a></li>
        <li><a href="/old-mission-peninsula">Old Mission Peninsula</a></li>
        <li><a href="/leelanau-peninsula">Leelanau Peninsula</a></li>
        <li><a href="/journal/">Wine Country Journal</a></li>
      </ul></div>
      <div class="footer-col"><h4>Plan Your Trip</h4><ul>
        <li><a href="/wine-tours">Wine Tours</a></li>
        <li><a href="/winery-map">Winery Map</a></li>
        <li><a href="/plan-your-day">Plan Your Day</a></li>
        <li><a href="/where-to-stay">Hotels &amp; Lodging</a></li>
        <li><a href="/about">About Us</a></li>
      </ul></div>
      <div class="footer-col"><h4>Resources</h4><ul>
        <li><a href="/advertise">Advertise With Us</a></li>
        <li><a href="/contact">Contact</a></li>
        <li><a href="/privacy">Privacy Policy</a></li>
        <li><a href="/sitemap">Sitemap</a></li>
      </ul></div>
    </div>
    <div class="footer-bottom">
      <span>&copy; 2026 TraverseCityWineTours.com &middot; All Rights Reserved &middot; Built by <a href="https://solutionstud.io/" target="_blank" rel="noopener">Solution Studio</a></span>
      <div style="display:flex;gap:24px;"><a href="/privacy">Privacy</a><a href="/sitemap">Sitemap</a></div>
    </div>
  </div>
</footer>
<script>
  window.addEventListener('scroll', function() {
    document.getElementById('mainNav').classList.toggle('scrolled', window.scrollY > 40);
  });
</script>
<script src="/js/my-day.js" defer></script>
<script src="/js/leads.js" defer></script>
"""

NAV = """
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
    <button class="nav-toggle" onclick="document.querySelector('.nav-links').classList.toggle('show')" aria-label="Menu">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg>
    </button>
  </div>
</nav>
"""


def build_riesling() -> str:
    dry = tagged_with("dry-riesling")
    semi = tagged_with("semi-dry-riesling")
    # ItemList: unique venues with either dry or semi-dry
    seen = set()
    listed = []
    for w in dry + semi:
        if w["slug"] in seen:
            continue
        seen.add(w["slug"])
        listed.append(w)

    dry_names = ", ".join(w["name"] for w in dry)
    faq = [
        (
            "What does dry Riesling mean on a Michigan label?",
            "Dry Riesling is labeled so residual sugar stays low — citrus and mineral notes lead. Confirm on the bottle or tasting sheet; shops such as Chateau Grand Traverse and Peninsula Cellars list Dry Riesling by name.",
        ),
        (
            "What does semi-dry Riesling mean here?",
            "Semi-dry, semidry, medium-dry, off-dry, and some medium-sweet Rieslings keep a touch of sugar. Peninsula Cellars Semidry Riesling and Chateau Grand Traverse Semidry Riesling are clear examples on their own sites.",
        ),
        (
            "Which wineries make dry Riesling?",
            f"Wineries that list a dry Riesling on their menu include {dry_names}. Always confirm the current pour list when you visit.",
        ),
        (
            "How do I plan a Riesling tasting day?",
            "Stay on one peninsula, add three or four Riesling stops, open Plan Your Day, and request a driver quote so everyone can taste from dry through sweeter pours.",
        ),
    ]
    faq_ld = []
    for q, a in faq:
        faq_ld.append(
            {
                "@type": "Question",
                "name": q,
                "acceptedAnswer": {"@type": "Answer", "text": a},
            }
        )

    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                "@id": "https://traversecitywinetour.com/wineries/riesling#webpage",
                "url": "https://traversecitywinetour.com/wineries/riesling",
                "name": "Michigan Riesling Wineries | Traverse City Dry & Semi-Dry Guide",
                "description": "Which Old Mission and Leelanau wineries make dry vs semi-dry Riesling? Bottle lists from winery menus, Michigan label meanings, and a Riesling tasting-day plan.",
                "isPartOf": {"@id": "https://traversecitywinetour.com/#website"},
            },
            {
                "@type": "BreadcrumbList",
                "@id": "https://traversecitywinetour.com/wineries/riesling#breadcrumb",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://traversecitywinetour.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Wineries", "item": "https://traversecitywinetour.com/wineries/"},
                    {"@type": "ListItem", "position": 3, "name": "Michigan Riesling", "item": "https://traversecitywinetour.com/wineries/riesling"},
                ],
            },
            {
                "@type": "ItemList",
                "@id": "https://traversecitywinetour.com/wineries/riesling#list",
                "name": "Traverse City wineries with dry or semi-dry Riesling",
                "numberOfItems": len(listed),
                "itemListElement": json.loads(item_list(listed)),
            },
            {
                "@type": "FAQPage",
                "@id": "https://traversecitywinetour.com/wineries/riesling#faq",
                "mainEntity": faq_ld,
            },
        ],
    }

    dry_cards = "\n".join(
        venue_card(
            w,
            section="dry",
            bottle_styles=RIESLING_STYLES,
            style_filter=("dry-riesling", "semi-dry-riesling", "ice-dessert"),
        )
        for w in dry
    )
    semi_cards = "\n".join(
        venue_card(
            w,
            section="semi-dry",
            bottle_styles=RIESLING_STYLES,
            style_filter=("dry-riesling", "semi-dry-riesling", "ice-dessert"),
        )
        for w in semi
    )

    css = shared_css()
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
<title>Michigan Riesling Wineries | Traverse City Dry &amp; Semi-Dry Guide</title>
<meta name="description" content="Which Old Mission and Leelanau wineries make dry vs semi-dry Riesling? Bottle lists from winery menus, Michigan label meanings, and a Riesling tasting-day plan.">
<link rel="canonical" href="https://traversecitywinetour.com/wineries/riesling">
<meta name="robots" content="index, follow">
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo.svg">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Traverse City Wine Tour">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="Michigan Riesling Wineries | Traverse City Dry & Semi-Dry Guide">
<meta property="og:description" content="Find Traverse City wineries that list a dry or semi-dry Riesling on their menu, plus a tasting-day plan.">
<meta property="og:url" content="https://traversecitywinetour.com/wineries/riesling">
<meta property="og:image" content="https://traversecitywinetour.com/vineyard.jpg">
<meta property="og:image:alt" content="Vineyards in Traverse City wine country, Michigan">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Michigan Riesling Wineries | Traverse City">
<meta name="twitter:description" content="Dry vs semi-dry Riesling on Old Mission and Leelanau — from winery menus.">
<meta name="twitter:image" content="https://traversecitywinetour.com/vineyard.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>{css}</style>
<script type="application/ld+json">
{json.dumps(ld, indent=2, ensure_ascii=False)}
</script>
</head>
<body>

<div class="top-bar">Find wineries by wine style &nbsp;·&nbsp; Dry &amp; semi-dry Riesling &nbsp;·&nbsp; Old Mission &amp; Leelanau</div>
{NAV}
<section class="page-hero">
  <div class="page-hero-bg" role="img" aria-label="Vineyard rows in Traverse City wine country"></div>
  <div class="page-hero-content">
    <div class="page-hero-tag">Wine style finder</div>
    <h1>Michigan <em>Riesling</em></h1>
    <p class="page-hero-desc">Dry vs semi-dry on Old Mission and Leelanau — which tasting rooms list the style you want, and how to build a Riesling day.</p>
    <div class="hero-buttons">
      <a class="btn-primary" href="#dry">Dry Riesling list</a>
      <a class="btn-outline" href="#semi-dry">Semi-dry list</a>
    </div>
  </div>
</section>
<div class="breadcrumbs">
  <a href="/">Home</a><span>›</span>
  <a href="/wineries/">Wineries</a><span>›</span>
  <span class="current">Michigan Riesling</span>
</div>
<section class="answer-section">
  <div class="answer-inner">
    <span class="section-tag">Direct answer</span>
    <h2 class="section-title">Which Traverse City wineries make Riesling?</h2>
    <div class="section-divider"></div>
    <p style="margin-top:22px;">Many Old Mission and Leelanau rooms pour Riesling, but sweetness varies bottle to bottle. This page highlights wineries that list a dry or semi-dry (or clearly labeled medium-sweet / off-dry) Riesling on their menu or shop.</p>
    <p>Use the style chips on <a class="body-link" href="/wineries/?style=dry-riesling#wine-style-filter">All Wineries</a> or the <a class="body-link" href="/winery-map?style=dry-riesling">winery map</a> to filter the directory. For the “why Riesling thrives here” story, see <a class="body-link" href="/journal/michigan-riesling-moment">Why Michigan Riesling Matters</a>.</p>
  </div>
</section>
<section class="explain-section" id="labels">
  <div class="explain-inner">
    <span class="section-tag">Michigan labels</span>
    <h2 class="section-title">What dry vs semi-dry means here</h2>
    <div class="section-divider"></div>
    <div class="style-grid">
      <div class="style-box">
        <h3>Dry Riesling</h3>
        <p>Look for “Dry Riesling” or a dry-section listing (for example Chateau Chantal’s Reserve Riesling under dry whites). Expect citrus, mineral, and orchard fruit with acidity in the foreground — sweetness should not lead.</p>
      </div>
      <div class="style-box">
        <h3>Semi-dry / off-dry</h3>
        <p>Labels may say Semidry, Semi-Dry, Medium Dry, Off-Dry, Semi-Sweet, or Medium Sweet. A little residual sugar softens the edges while acid keeps the wine food-friendly — ask for a pour from dry toward sweet if the list is long.</p>
      </div>
    </div>
    <p style="margin-top:18px;">Late harvest and ice wine Rieslings are sweeter still; they appear under Ice / dessert on the directory filter when a winery lists them.</p>
  </div>
</section>
<section class="list-section" id="dry">
  <div class="list-inner">
    <span class="section-tag">Dry Riesling</span>
    <h2 class="section-title">Dry Riesling tasting rooms</h2>
    <div class="section-divider"></div>
    <p style="margin:18px 0 8px;color:var(--text-light);font-size:0.92rem;line-height:1.65;">Add stops to My Day, then open Plan Your Day for map order and a driver quote.</p>
    {dry_cards}
  </div>
</section>
<section class="list-section" id="semi-dry">
  <div class="list-inner">
    <span class="section-tag">Semi-dry Riesling</span>
    <h2 class="section-title">Semi-dry &amp; off-dry Riesling tasting rooms</h2>
    <div class="section-divider"></div>
    <p style="margin:18px 0 8px;color:var(--text-light);font-size:0.92rem;line-height:1.65;">These rooms list a semi-dry, medium-dry, off-dry, or medium-sweet Riesling on their menu.</p>
    {semi_cards}
  </div>
</section>
<section class="plan-section" id="plan">
  <div class="plan-inner">
    <span class="section-tag">Tasting day</span>
    <h2 class="section-title">Build a Riesling-focused day</h2>
    <div class="section-divider"></div>
    <ol class="plan-steps">
      <li><strong>Choose one peninsula.</strong> Crossing the bay costs tasting time. Old Mission is compact for dry benchmarks; Leelanau spreads out with Black Star Farms, 45 North, and Good Harbor.</li>
      <li><strong>Stack dry → semi-dry → dessert.</strong> Start with a Dry Riesling, then a Semidry or Medium Sweet, and finish with late harvest or ice wine if listed that day.</li>
      <li><strong>Cap at three or four stops.</strong> Use <a class="body-link" href="/plan-your-day">Plan Your Day</a> after Add to my day so drive times stay honest.</li>
      <li><strong>Bring a driver.</strong> Request a quote from the band below so the whole group can taste.</li>
    </ol>
    <p>More context: <a class="body-link" href="/journal/best-rieslings-traverse-city">Best Traverse City Rieslings</a> tasting guide.</p>
  </div>
</section>
<section class="cta-band">
  <div class="cta-band-inner">
    <div>
      <h2>Turn Riesling stops into a driven route</h2>
      <p>Save venues with Add to my day, refine order on Plan Your Day, or request a driver quote.</p>
    </div>
    <div class="cta-actions">
      <a class="btn-primary" href="/plan-your-day">Open Plan Your Day</a>
      <button type="button" class="btn-outline-dark" style="border-color:rgba(245,240,232,0.45);color:var(--cream);" data-tour-quote data-tour-interest="Riesling tasting day" data-tour-label="Riesling day planner">Get a driver quote</button>
      <a class="btn-outline" href="/wineries/?style=dry-riesling#wine-style-filter">Filter all wineries</a>
    </div>
  </div>
</section>
<section class="faq-section" id="faq">
  <div class="faq-inner">
    <span class="section-tag">FAQ</span>
    <h2 class="section-title">Riesling questions</h2>
    <div class="section-divider"></div>
    {''.join(f'<div class="faq-item"><h3>{esc(q)}</h3><p>{esc(a)}</p></div>' for q,a in faq)}
  </div>
</section>
{SHARED_FOOT}

</body>
</html>
"""


def build_sparkling() -> str:
    sparkling = tagged_with("sparkling")
    # Mawby first
    sparkling.sort(key=lambda w: (0 if w["slug"] == "l-mawby" else 1, w["name"].lower()))

    names = ", ".join(w["name"] for w in sparkling)
    faq = [
        (
            "Where should I taste sparkling wine near Traverse City?",
            f"Begin with L. Mawby, then explore other Old Mission and Leelanau rooms that list sparkling wines on their menus — currently {names}.",
        ),
        (
            "Is L. Mawby only sparkling?",
            "MAWBY presents itself around Michigan sparkling wine and méthode / cuve close production on its site. Plan the tasting room as a sparkling stop; check current releases when you arrive.",
        ),
        (
            "How do I plan a sparkling wine day?",
            "Pick Leelanau or Old Mission, add two to four sparkling stops, open Plan Your Day, and request a driver quote.",
        ),
    ]
    faq_ld = [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}}
        for q, a in faq
    ]
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                "@id": "https://traversecitywinetour.com/wineries/sparkling#webpage",
                "url": "https://traversecitywinetour.com/wineries/sparkling",
                "name": "Michigan Sparkling Wine Wineries | Traverse City Guide",
                "description": "Find Traverse City and Leelanau sparkling wine tasting rooms — L. Mawby and other bubbly stops — plus a tasting-day plan and driver quote.",
                "isPartOf": {"@id": "https://traversecitywinetour.com/#website"},
            },
            {
                "@type": "BreadcrumbList",
                "@id": "https://traversecitywinetour.com/wineries/sparkling#breadcrumb",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://traversecitywinetour.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Wineries", "item": "https://traversecitywinetour.com/wineries/"},
                    {"@type": "ListItem", "position": 3, "name": "Sparkling Wine", "item": "https://traversecitywinetour.com/wineries/sparkling"},
                ],
            },
            {
                "@type": "ItemList",
                "@id": "https://traversecitywinetour.com/wineries/sparkling#list",
                "name": "Traverse City wineries with sparkling wine",
                "numberOfItems": len(sparkling),
                "itemListElement": json.loads(item_list(sparkling)),
            },
            {
                "@type": "FAQPage",
                "@id": "https://traversecitywinetour.com/wineries/sparkling#faq",
                "mainEntity": faq_ld,
            },
        ],
    }

    cards = "\n".join(
        venue_card(
            w,
            section="sparkling",
            bottle_styles=("sparkling",),
            style_filter=("sparkling",),
        )
        for w in sparkling
    )
    css = shared_css()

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
<title>Michigan Sparkling Wine Wineries | Traverse City Guide</title>
<meta name="description" content="Find Traverse City and Leelanau sparkling wine tasting rooms — L. Mawby and other bubbly stops — plus a tasting-day plan and driver quote.">
<link rel="canonical" href="https://traversecitywinetour.com/wineries/sparkling">
<meta name="robots" content="index, follow">
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo.svg">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Traverse City Wine Tour">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="Michigan Sparkling Wine Wineries | Traverse City Guide">
<meta property="og:description" content="L. Mawby and other sparkling wine tasting rooms across Old Mission and Leelanau.">
<meta property="og:url" content="https://traversecitywinetour.com/wineries/sparkling">
<meta property="og:image" content="https://traversecitywinetour.com/wineglasses.jpg">
<meta property="og:image:alt" content="Wine glasses set for a Traverse City sparkling wine tasting">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Michigan Sparkling Wine | Traverse City">
<meta name="twitter:description" content="Sparkling wine stops near Traverse City, led by L. Mawby.">
<meta name="twitter:image" content="https://traversecitywinetour.com/wineglasses.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>{css}</style>
<script type="application/ld+json">
{json.dumps(ld, indent=2, ensure_ascii=False)}
</script>
</head>
<body>

<div class="top-bar">Find wineries by wine style &nbsp;·&nbsp; Sparkling wine &nbsp;·&nbsp; Old Mission &amp; Leelanau</div>
{NAV}
<section class="page-hero">
  <div class="page-hero-bg spark" role="img" aria-label="Wine glasses set for a Traverse City sparkling wine tasting"></div>
  <div class="page-hero-content">
    <div class="page-hero-tag">Wine style finder</div>
    <h1>Michigan <em>sparkling wine</em></h1>
    <p class="page-hero-desc">Bubbles from Leelanau and Old Mission — starting with L. Mawby — and other tasting rooms that list sparkling wines on their menus.</p>
    <div class="hero-buttons">
      <a class="btn-primary" href="#list">Sparkling list</a>
      <a class="btn-outline" href="/wineries/l-mawby">L. Mawby page</a>
    </div>
  </div>
</section>
<div class="breadcrumbs">
  <a href="/">Home</a><span>›</span>
  <a href="/wineries/">Wineries</a><span>›</span>
  <span class="current">Sparkling Wine</span>
</div>
<section class="answer-section">
  <div class="answer-inner">
    <span class="section-tag">Direct answer</span>
    <h2 class="section-title">Where to taste sparkling wine near Traverse City</h2>
    <div class="section-divider"></div>
    <p style="margin-top:22px;"><a class="body-link" href="/wineries/l-mawby">L. Mawby</a> in Suttons Bay is the region’s sparkling specialist — méthode traditionnelle and cuve close wines published on <a class="body-link" href="https://mawby.wine/" target="_blank" rel="noopener">mawby.wine</a>. The rooms below also list sparkling wines or named bubbly cuvées on their menus.</p>
    <p>Filter the directory for <a class="body-link" href="/wineries/?style=sparkling#wine-style-filter">sparkling wine</a>, or read <a class="body-link" href="/journal/l-mawby-michigan-sparkling-wine">L. Mawby’s sparkling story</a> in the journal.</p>
  </div>
</section>
<section class="list-section" id="list">
  <div class="list-inner">
    <span class="section-tag">Sparkling list</span>
    <h2 class="section-title">Sparkling wine tasting rooms</h2>
    <div class="section-divider"></div>
    <p style="margin:18px 0 8px;color:var(--text-light);font-size:0.92rem;line-height:1.65;">Add stops to My Day, then open Plan Your Day for map order and a driver quote.</p>
    {cards}
  </div>
</section>
<section class="plan-section" id="plan">
  <div class="plan-inner">
    <span class="section-tag">Tasting day</span>
    <h2 class="section-title">Build a sparkling-focused day</h2>
    <div class="section-divider"></div>
    <ol class="plan-steps">
      <li><strong>Anchor at L. Mawby</strong> on Leelanau for a dedicated sparkling flight (Talismøn, Sex, Blanc Brut, and current releases).</li>
      <li><strong>Add one or two nearby sparkling rooms</strong> — Shady Lane (Sparkling Riesling), Left Foot Charley, or 45 North — without overpacking the drive.</li>
      <li><strong>Or stay on Old Mission</strong> with Chateau Chantal bubbly and Mari’s Simplicissimus Sparkling Riesling.</li>
      <li><strong>Use a driver.</strong> Bubbles add up; request a quote below after you save stops.</li>
    </ol>
  </div>
</section>
<section class="cta-band">
  <div class="cta-band-inner">
    <div>
      <h2>Book a driver for a sparkling day</h2>
      <p>Save Mawby and friends with Add to my day, then request a quote.</p>
    </div>
    <div class="cta-actions">
      <a class="btn-primary" href="/plan-your-day">Open Plan Your Day</a>
      <button type="button" class="btn-outline-dark" style="border-color:rgba(245,240,232,0.45);color:var(--cream);" data-tour-quote data-tour-interest="Sparkling wine tasting day" data-tour-label="Sparkling day planner">Get a driver quote</button>
      <a class="btn-outline" href="/wineries/?style=sparkling#wine-style-filter">Filter all wineries</a>
    </div>
  </div>
</section>
<section class="faq-section" id="faq">
  <div class="faq-inner">
    <span class="section-tag">FAQ</span>
    <h2 class="section-title">Sparkling questions</h2>
    <div class="section-divider"></div>
    {''.join(f'<div class="faq-item"><h3>{esc(q)}</h3><p>{esc(a)}</p></div>' for q,a in faq)}
  </div>
</section>
{SHARED_FOOT}

</body>
</html>
"""


def main() -> None:
    # /wineries/riesling is the interactive finder (data-riesling.json +
    # js/riesling-finder.js). Do not overwrite it from wineStyles tags.
    (ROOT / "wineries" / "sparkling.html").write_text(build_sparkling(), encoding="utf-8")
    print("Wrote wineries/sparkling.html (riesling finder is maintained separately)")


if __name__ == "__main__":
    main()
