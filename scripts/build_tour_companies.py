#!/usr/bin/env python3
"""Build /tour-companies/ index + profile pages from data-tour-companies.json."""
from __future__ import annotations

import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data-tour-companies.json"
OUT_DIR = ROOT / "tour-companies"
SITE = "https://traversecitywinetour.com"


def esc(value) -> str:
    return html.escape("" if value is None else str(value), quote=True)


def esc_text(value) -> str:
    return html.escape("" if value is None else str(value), quote=False)


SHARED_CSS = """
*,*::before,*::after{margin:0;padding:0;box-sizing:border-box;}
:root{--burgundy:#4A0E1B;--wine:#722F37;--gold:#C9A96E;--gold-light:#D4BC8B;--cream:#F5F0E8;--cream-dark:#EDE6D8;--charcoal:#2C2420;--text:#3A3330;--text-light:#7A7068;--white:#FEFCF9;}
html{scroll-behavior:smooth;font-size:18px!important;}
body{font-family:'Inter',system-ui,sans-serif;color:var(--text);background:var(--white);line-height:1.7;}
svg{flex-shrink:0;}
.top-bar{background:var(--burgundy);color:var(--gold-light);font-size:0.75rem;letter-spacing:0.08em;text-transform:uppercase;padding:8px 0;text-align:center;}
nav{position:sticky;top:0;z-index:100;background:var(--white);border-bottom:1px solid rgba(74,14,27,0.08);}
nav.scrolled{box-shadow:0 2px 30px rgba(74,14,27,0.08);}
.nav-inner{max-width:1340px;margin:0 auto;padding:0 40px;display:flex;align-items:center;justify-content:space-between;height:80px;}
.logo{display:flex;flex-direction:column;line-height:1;text-decoration:none;}
.nav-links{display:flex;gap:36px;list-style:none;align-items:center;}
.nav-links a{text-decoration:none;font-size:0.9rem;font-weight:500;letter-spacing:0.04em;text-transform:uppercase;color:var(--text);position:relative;padding:4px 0;transition:color 0.3s;}
.nav-links a::after{content:'';position:absolute;bottom:-2px;left:0;width:0;height:1.5px;background:var(--gold);transition:width 0.3s;}
.nav-links a:hover{color:var(--burgundy);}
.nav-links a:hover::after{width:100%;}
.nav-cta{background:var(--burgundy)!important;color:var(--cream)!important;padding:10px 24px!important;border-radius:4px;font-size:0.9rem!important;}
.nav-cta::after{display:none!important;}
.nav-toggle{display:none;background:none;border:none;cursor:pointer;padding:8px;}
.page-hero{position:relative;height:42vh;min-height:320px;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;}
.page-hero-bg{position:absolute;inset:0;background:linear-gradient(135deg,#1a0808 0%,#3a0e1b 40%,#2C2420 100%);}
.page-hero-bg::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 70% 50% at 70% 30%,rgba(201,169,110,0.07) 0%,transparent 60%);}
.page-hero-content{position:relative;z-index:2;max-width:860px;padding:0 40px;}
.page-hero-tag{display:inline-flex;align-items:center;gap:10px;font-size:0.72rem;letter-spacing:0.3em;text-transform:uppercase;color:var(--gold-light);margin-bottom:20px;}
.page-hero-tag::before,.page-hero-tag::after{content:'';width:40px;height:1px;background:var(--gold);}
.page-hero h1{font-family:'Inter',system-ui,sans-serif;font-size:clamp(2rem,4.5vw,3.3rem);font-weight:800;line-height:1.15;color:var(--cream);}
.page-hero h1 em{font-style:normal;font-weight:800;color:var(--gold-light);}
.page-hero-desc{font-family:'Inter',system-ui,sans-serif;font-size:1.15rem;line-height:1.6;color:rgba(245,240,232,0.78);margin-top:14px;}
.breadcrumbs{max-width:1100px;margin:0 auto;padding:20px 40px;}
.breadcrumbs a{font-size:0.78rem;color:var(--text-light);text-decoration:none;}
.breadcrumbs a:hover{color:var(--burgundy);}
.breadcrumbs span{font-size:0.78rem;color:var(--text-light);margin:0 8px;}
.breadcrumbs .current{color:var(--burgundy);font-weight:500;}
.cluster-nav{max-width:1100px;margin:0 auto;padding:0 40px 10px;display:flex;flex-wrap:wrap;gap:10px;}
.cluster-nav a{display:inline-flex;align-items:center;padding:8px 14px;border-radius:4px;border:1px solid rgba(74,14,27,0.12);color:var(--burgundy);text-decoration:none;font-size:0.78rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;}
.cluster-nav a:hover,.cluster-nav a.active{background:var(--burgundy);color:var(--cream);border-color:var(--burgundy);}
.content{max-width:1100px;margin:0 auto;padding:40px 40px 90px;}
.intro{max-width:780px;margin-bottom:40px;}
.intro p{font-size:1rem;line-height:1.85;margin-bottom:18px;color:var(--text);}
.intro a,.body-link{color:var(--burgundy);font-weight:600;text-decoration:none;border-bottom:1px solid var(--gold);}
.intro a:hover,.body-link:hover{opacity:0.8;}
.section-tag{font-size:0.7rem;letter-spacing:0.3em;text-transform:uppercase;color:var(--gold);margin-bottom:12px;}
.section-title{font-family:'Inter',system-ui,sans-serif;font-size:clamp(1.7rem,3vw,2.4rem);font-weight:700;color:var(--burgundy);line-height:1.2;margin-bottom:12px;}
.section-desc{color:var(--text-light);max-width:720px;margin-bottom:28px;line-height:1.7;}
.operator-list{display:flex;flex-direction:column;gap:22px;margin:28px 0 48px;}
.operator-card{background:var(--white);border:1px solid rgba(74,14,27,0.08);border-radius:8px;padding:28px 32px;position:relative;}
.operator-card.featured{border-color:rgba(201,169,110,0.55);box-shadow:0 0 0 1px rgba(201,169,110,0.25);}
.operator-card h3{font-family:'Inter',system-ui,sans-serif;font-size:1.35rem;font-weight:700;color:var(--burgundy);margin-bottom:6px;}
.operator-card h3 a{color:inherit;text-decoration:none;}
.operator-card h3 a:hover{border-bottom:1px solid var(--gold);}
.operator-type{font-size:0.72rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--gold);margin-bottom:12px;}
.operator-card p{font-size:0.95rem;line-height:1.7;color:var(--text);margin-bottom:12px;}
.operator-meta{font-size:0.85rem;color:var(--text-light);line-height:1.6;margin-bottom:14px;}
.operator-meta strong{color:var(--text);}
.source-note{font-size:0.78rem;color:var(--text-light);font-style:italic;margin-bottom:14px;}
.btn-row{display:flex;flex-wrap:wrap;gap:12px;}
.btn-primary{display:inline-flex;align-items:center;gap:8px;background:var(--gold);color:var(--burgundy);padding:12px 22px;font-size:0.78rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;border-radius:4px;border:none;cursor:pointer;font-family:'Inter',system-ui,sans-serif;}
.btn-outline-dark{display:inline-flex;align-items:center;gap:8px;background:transparent;color:var(--burgundy);padding:12px 22px;font-size:0.78rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;border:1px solid var(--burgundy);border-radius:4px;cursor:pointer;font-family:'Inter',system-ui,sans-serif;}
.featured-badge{display:inline-flex;align-items:center;gap:6px;font-size:0.68rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--burgundy);background:rgba(201,169,110,0.22);border:1px solid rgba(201,169,110,0.45);padding:6px 10px;border-radius:4px;font-weight:700;margin-bottom:12px;}
.profile-grid{display:grid;grid-template-columns:2fr 1fr;gap:36px;margin-top:12px;}
.profile-main h2{font-family:'Inter',system-ui,sans-serif;font-size:1.5rem;font-weight:700;color:var(--burgundy);margin:28px 0 12px;}
.profile-main p,.profile-main li{font-size:0.98rem;line-height:1.75;color:var(--text);}
.profile-main ul{margin:0 0 16px;padding-left:18px;}
.fact-list{list-style:none;padding:0;margin:0 0 18px;}
.fact-list li{padding:10px 0;border-bottom:1px solid rgba(74,14,27,0.08);font-size:0.92rem;line-height:1.6;}
.fact-list strong{display:inline-block;min-width:118px;color:var(--burgundy);}
.sidebar-card{background:var(--cream);border-radius:8px;padding:28px;margin-bottom:20px;}
.sidebar-card h3{font-family:'Inter',system-ui,sans-serif;font-size:1.15rem;font-weight:700;color:var(--burgundy);margin-bottom:14px;}
.sidebar-card p{font-size:0.88rem;line-height:1.65;color:var(--text);margin-bottom:12px;}
.sidebar-card .btn-row{margin-top:14px;}
.confirm-note{font-size:0.82rem;color:var(--text-light);font-style:italic;margin-top:8px;}
.claim-card{background:var(--white);border:1px solid rgba(74,14,27,0.1);border-radius:8px;padding:28px;margin:36px 0 0;}
.claim-card h2{font-family:'Inter',system-ui,sans-serif;font-size:1.4rem;font-weight:700;color:var(--burgundy);margin-bottom:8px;}
.claim-card > p{color:var(--text-light);margin-bottom:18px;}
.inquiry-form-card .form-group{margin-bottom:16px;}
.inquiry-form-card .form-group label{display:block;font-size:0.7rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--text-light);margin-bottom:6px;}
.inquiry-form-card .form-group input,.inquiry-form-card .form-group select,.inquiry-form-card .form-group textarea{width:100%;padding:12px 14px;border:1px solid rgba(74,14,27,0.15);border-radius:6px;background:var(--white);font-family:'Inter',system-ui,sans-serif;font-size:0.88rem;color:var(--text);outline:none;}
.inquiry-form-card .form-group input:focus,.inquiry-form-card .form-group select:focus,.inquiry-form-card .form-group textarea:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(201,169,110,0.15);}
.inquiry-form-card .form-group textarea{resize:vertical;min-height:110px;}
.inquiry-form-card .form-row{display:grid;grid-template-columns:1fr 1fr;gap:14px;}
.inquiry-form-card .form-submit{display:inline-flex;align-items:center;justify-content:center;background:var(--burgundy);color:var(--cream);border:none;border-radius:4px;padding:12px 22px;font-size:0.78rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;cursor:pointer;font-family:'Inter',system-ui,sans-serif;}
.inquiry-form-card .form-note{font-size:0.78rem;color:var(--text-light);margin-top:12px;}
.form-success{display:none;background:rgba(201,169,110,0.12);border:1px solid rgba(201,169,110,0.35);border-radius:8px;padding:18px;}
.form-success h4{font-family:'Inter',system-ui,sans-serif;font-weight:700;color:var(--burgundy);margin-bottom:6px;}
.cta-box{background:linear-gradient(135deg,var(--burgundy),#2C2420);border-radius:10px;padding:36px;margin:48px 0 0;text-align:center;}
.cta-box h3{font-family:'Inter',system-ui,sans-serif;font-weight:700;color:var(--cream);font-size:1.4rem;margin-bottom:12px;}
.cta-box p{color:rgba(245,240,232,0.75);font-size:0.95rem;margin-bottom:20px;}
.cta-box a,.cta-box button{display:inline-flex;align-items:center;gap:8px;background:var(--gold);color:var(--burgundy);padding:12px 28px;border-radius:4px;font-size:0.78rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;border:none;cursor:pointer;font-family:'Inter',system-ui,sans-serif;}
footer{background:var(--charcoal);padding:64px 40px 32px;}
.footer-inner{max-width:1340px;margin:0 auto;}
.footer-grid{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:48px;margin-bottom:48px;}
.footer-brand p{font-size:0.88rem;color:rgba(245,240,232,0.72);line-height:1.7;margin-top:16px;}
.footer-brand .logo-main{color:var(--cream);font-size:1.3rem;font-family:'Inter',system-ui,sans-serif;font-weight:800;}
.footer-brand .logo-sub{color:var(--gold);font-size:0.6rem;letter-spacing:0.25em;text-transform:uppercase;}
.footer-col h4{font-size:0.72rem;font-weight:600;letter-spacing:0.15em;text-transform:uppercase;color:var(--gold);margin-bottom:20px;}
.footer-col ul{list-style:none;display:flex;flex-direction:column;gap:10px;}
.footer-col a{font-size:0.88rem;color:rgba(245,240,232,0.72);text-decoration:none;}
.footer-col a:hover{color:var(--gold-light);}
.footer-bottom{border-top:1px solid rgba(255,255,255,0.06);padding-top:28px;display:flex;justify-content:space-between;font-size:0.78rem;}
.footer-bottom span,.footer-bottom a{color:rgba(245,240,232,0.65);text-decoration:none;}
@media(max-width:1024px){.profile-grid,.footer-grid,.inquiry-form-card .form-row{grid-template-columns:1fr;}}
@media(max-width:768px){.nav-links{display:none;}.nav-toggle{display:block;}.content,.breadcrumbs,.cluster-nav{padding-left:20px;padding-right:20px;}.footer-bottom{flex-direction:column;gap:12px;}}
"""


def head(title: str, description: str, canonical: str, og_type: str = "website") -> str:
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
<title>{esc_text(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(canonical)}">
<meta name="robots" content="index, follow">
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo.svg">
<meta property="og:type" content="{esc(og_type)}">
<meta property="og:site_name" content="Traverse City Wine Tour">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical)}">
<meta property="og:image" content="https://traversecitywinetour.com/vineyard.jpg">
<meta property="og:image:alt" content="Vineyards in Traverse City wine country, Michigan">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(description)}">
<meta name="twitter:image" content="https://traversecitywinetour.com/vineyard.jpg">
<link rel="stylesheet" href="/css/fonts.css">
<style>{SHARED_CSS}</style>
</head>
<body>
"""


def chrome_top() -> str:
    return """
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
"""


def chrome_bottom() -> str:
    return """
<footer>
  <div class="footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <div class="logo"><span class="logo-main">Traverse City Wine</span><span class="logo-sub">Tours &amp; Winery Guide</span></div>
        <p>Your complete guide to exploring Michigan's premier wine region.</p>
      </div>
      <div class="footer-col"><h4>Explore</h4><ul>
        <li><a href="/wineries/">All Wineries</a></li>
        <li><a href="/old-mission-peninsula">Old Mission Peninsula</a></li>
        <li><a href="/leelanau-peninsula">Leelanau Peninsula</a></li>
        <li><a href="/tour-companies/">Tour Companies</a></li>
        <li><a href="/wine-tour-guides/">Wine Tour Guides</a></li>
      </ul></div>
      <div class="footer-col"><h4>Plan Your Trip</h4><ul>
        <li><a href="/wine-tours">Wine Tours</a></li>
        <li><a href="/brewery-tours">Brewery Tours</a></li>
        <li><a href="/tours/">Bookable Tours</a></li>
        <li><a href="/where-to-stay">Hotels &amp; Lodging</a></li>
        <li><a href="/plan-your-visit">Visitor Guide</a></li>
        <li><a href="/plan-your-day">Plan Your Day</a></li>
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
      <span>&copy; 2026 TraverseCityWineTour.com &middot; All Rights Reserved &middot; Built by <a href="https://solutionstud.io/" target="_blank" rel="noopener">Solution Studio</a></span>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
    </div>
  </div>
</footer>
<script>
const nav=document.getElementById('mainNav');
if(nav){window.addEventListener('scroll',()=>{nav.classList.toggle('scrolled',window.scrollY>10);});}
</script>
<script src="/js/leads.js" defer></script>
</body>
</html>
"""


def format_address(addr: dict | None) -> str:
    if not addr:
        return ""
    parts = [
        addr.get("streetAddress"),
        ", ".join(
            p
            for p in [
                addr.get("addressLocality"),
                addr.get("addressRegion"),
                addr.get("postalCode"),
            ]
            if p
        ),
    ]
    return ", ".join(p for p in parts if p)


def tel_href(phone: str) -> str:
    digits = "".join(ch for ch in phone if ch.isdigit())
    return f"tel:{digits}"


def sorted_companies(companies: list[dict]) -> list[dict]:
    return sorted(
        companies,
        key=lambda c: (0 if c.get("featured") else 1, c["name"].lower()),
    )


def index_jsonld(companies: list[dict]) -> str:
    items = []
    for i, company in enumerate(sorted_companies(companies), start=1):
        items.append(
            {
                "@type": "ListItem",
                "position": i,
                "url": f"{SITE}/tour-companies/{company['slug']}/",
                "name": company["name"],
            }
        )
    graph = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": f"{SITE}/tour-companies/#webpage",
                "url": f"{SITE}/tour-companies/",
                "name": "Traverse City Wine Tour Companies Directory",
                "description": "Directory of verified Traverse City wine tour companies with profile pages, sourced details, and claim or feature options for operators.",
            },
            {
                "@type": "ItemList",
                "@id": f"{SITE}/tour-companies/#list",
                "name": "Traverse City wine tour companies",
                "numberOfItems": len(companies),
                "itemListElement": items,
            },
            {
                "@type": "BreadcrumbList",
                "@id": f"{SITE}/tour-companies/#breadcrumbs",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": "Tour Companies",
                        "item": f"{SITE}/tour-companies/",
                    },
                ],
            },
        ],
    }
    return json.dumps(graph, indent=2, ensure_ascii=False)


def profile_jsonld(company: dict) -> str:
    url = f"{SITE}/tour-companies/{company['slug']}/"
    business = {
        "@type": ["LocalBusiness", "TravelAgency"],
        "@id": f"{url}#business",
        "name": company["name"],
        "url": company.get("website") or url,
        "description": company["summary"],
        "areaServed": company.get("peninsulas") or ["Traverse City"],
    }
    telephones = []
    for key in ("phone", "phone_alt"):
        raw = company.get(key)
        if not raw:
            continue
        digits = "".join(ch for ch in str(raw) if ch.isdigit())
        if len(digits) == 11 and digits.startswith("1"):
            digits = digits[1:]
        if len(digits) == 10:
            telephones.append(f"+1-{digits[:3]}-{digits[3:6]}-{digits[6:]}")
        elif digits:
            telephones.append(f"+1-{digits}")
    if len(telephones) == 1:
        business["telephone"] = telephones[0]
    elif telephones:
        business["telephone"] = telephones
    if company.get("email"):
        business["email"] = company["email"]
    if company.get("address"):
        business["address"] = {"@type": "PostalAddress", **company["address"]}
    # Never invent aggregateRating / review.
    graph = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                "@id": f"{url}#webpage",
                "url": url,
                "name": f"{company['name']} | Traverse City Wine Tour Company",
                "description": company["summary"][:160],
                "about": {"@id": f"{url}#business"},
            },
            business,
            {
                "@type": "BreadcrumbList",
                "@id": f"{url}#breadcrumbs",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": "Tour Companies",
                        "item": f"{SITE}/tour-companies/",
                    },
                    {
                        "@type": "ListItem",
                        "position": 3,
                        "name": company["name"],
                        "item": url,
                    },
                ],
            },
        ],
    }
    return json.dumps(graph, indent=2, ensure_ascii=False)


def index_card(company: dict) -> str:
    featured = bool(company.get("featured"))
    badge = '<div class="featured-badge">Featured listing</div>' if featured else ""
    price = ""
    if company.get("pricing") and company["pricing"].get("summary"):
        price = f'<div class="operator-meta"><strong>Published from-prices:</strong> {esc_text(company["pricing"]["summary"])}</div>'
    elif company.get("pricing_notes"):
        price = f'<div class="operator-meta"><strong>Pricing:</strong> {esc_text(company["pricing_notes"])}</div>'
    return f"""
<div class="operator-card{' featured' if featured else ''}" id="{esc(company['slug'])}">
  {badge}
  <h3><a href="/tour-companies/{esc(company['slug'])}/">{esc_text(company['name'])}</a></h3>
  <div class="operator-type">{esc_text(company.get('style_label') or company.get('style') or '')}</div>
  <p>{esc_text(company['summary'])}</p>
  <div class="operator-meta"><strong>Style:</strong> {esc_text(company.get('style') or '')} &nbsp;·&nbsp; <strong>Vehicle:</strong> {esc_text(company.get('vehicle') or 'See profile')}</div>
  {price}
  <p class="source-note">Confirm rates with the operator before you pay a deposit.</p>
  <div class="btn-row">
    <a class="btn-primary" href="/tour-companies/{esc(company['slug'])}/">View profile</a>
    <a class="btn-outline-dark" href="{esc(company['website'])}" target="_blank" rel="noopener">Operator site</a>
  </div>
</div>
"""


def build_index(companies: list[dict]) -> str:
    title = "Traverse City Wine Tour Companies Directory | Profiles & Booking"
    description = (
        "Browse verified Traverse City wine tour company profiles — vehicles, join-in vs private, "
        "sourced from-prices, and claim or feature options for operators."
    )
    cards = "\n".join(index_card(c) for c in sorted_companies(companies))
    return (
        head(title, description, f"{SITE}/tour-companies/")
        + f'<script type="application/ld+json">\n{index_jsonld(companies)}\n</script>\n'
        + chrome_top()
        + """
<section class="page-hero"><div class="page-hero-bg"></div><div class="page-hero-content">
  <div class="page-hero-tag">Tour Company Directory</div>
  <h1>Traverse City Wine Tour <em>Companies</em></h1>
  <p class="page-hero-desc">Individual profiles for verified operators — style, vehicles, sourced details, and ways to request a quote or claim a listing.</p>
</div></section>
<div class="breadcrumbs"><a href="/">Home</a><span>›</span><span class="current">Tour Companies</span></div>
<div class="cluster-nav">
  <a href="/tour-companies/" class="active">All Companies</a>
  <a href="/wine-tour-guides/">Guides Hub</a>
  <a href="/wine-tours">Wine Tours</a>
  <a href="/tours/">Bookable Days</a>
  <a href="/advertise#operator-listings">Operators: advertise</a>
</div>
<div class="content">
<div class="intro">
  <p>This directory turns the comparison cards from the <a href="/wine-tour-guides/">wine tour guides hub</a> into one page per company. Facts here come from pages already published on this site or from each operator’s own public website. We do not invent prices, ratings, reviews, or contact details.</p>
  <p>Looking for a shortlist with bookable products first? Start on <a href="/wine-tours">/wine-tours</a>.</p>
  <p><strong>Tour operators:</strong> Claim or correct your listing from your profile page, or apply for <a href="/advertise#advertise-inquiry">Preferred Lead Partner</a> access — priority routing of unbranded tour, group, itinerary, and bachelorette quote requests (capped at three partners per season). Package details live on <a href="/advertise">Advertise</a>.</p>
</div>
<div class="section-tag">Directory</div>
<h2 class="section-title">All Traverse City wine tour companies</h2>
<p class="section-desc">Featured listings (when active) appear first. Everyone else is alphabetical. Rates change — confirm before you deposit.</p>
<div class="operator-list">
"""
        + cards
        + """
</div>
<div class="cta-box">
  <h3>Need a driver quote instead?</h3>
  <p>Tell us your date and group size — we’ll match you with a local operator through the existing quote pipeline.</p>
  <button type="button" data-tour-quote data-tour-interest="Tour companies directory quote" data-operator="Tour companies directory quote" data-tour-label="Traverse City wine tour quote">Get a tour quote</button>
</div>
</div>
"""
        + chrome_bottom()
    )


def claim_form(company: dict) -> str:
    slug = company["slug"]
    name = company["name"]
    success_id = f"operatorClaimSuccess-{slug}"
    return f"""
<div class="claim-card" id="claim-listing">
  <h2>Own this business?</h2>
  <p>Claim this listing, send a correction, ask about featured placement, or apply for <a class="body-link" href="/advertise#advertise-inquiry">Preferred Lead Partner</a> access. Requests are reviewed manually — nothing auto-publishes.</p>
  <div class="inquiry-form-card">
    <form data-lead-form="operator_listing" data-success="{esc(success_id)}">
      <input type="hidden" name="company" value="{esc(name)}">
      <input type="hidden" name="company_slug" value="{esc(slug)}">
      <div class="form-row">
        <div class="form-group">
          <label for="op-name-{esc(slug)}">Your Name</label>
          <input id="op-name-{esc(slug)}" type="text" name="name" placeholder="First and last name" required autocomplete="name">
        </div>
        <div class="form-group">
          <label for="op-email-{esc(slug)}">Work Email</label>
          <input id="op-email-{esc(slug)}" type="email" name="email" placeholder="you@yourbusiness.com" required autocomplete="email">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="op-phone-{esc(slug)}">Phone</label>
          <input id="op-phone-{esc(slug)}" type="tel" name="phone" placeholder="Optional" autocomplete="tel">
        </div>
        <div class="form-group">
          <label for="op-request-{esc(slug)}">Request Type</label>
          <select id="op-request-{esc(slug)}" name="request_type" required>
            <option value="">Select…</option>
            <option value="Claim this listing">Claim this listing</option>
            <option value="Correct listing info">Correct listing info</option>
            <option value="Featured placement">Featured placement</option>
            <option value="Preferred Lead Partner">Preferred Lead Partner</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label for="op-message-{esc(slug)}">Message</label>
        <textarea id="op-message-{esc(slug)}" name="message" placeholder="What should we update, verify, or feature?" required></textarea>
      </div>
      <button type="submit" class="form-submit">Send request</button>
      <p class="form-note">By submitting you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>. We’ll confirm by email when the request is received. Prefer package details first? See <a href="/advertise">Advertise</a>.</p>
    </form>
    <div class="form-success" id="{esc(success_id)}">
      <h4>Request received</h4>
      <p>Thanks — your operator listing request is in the queue. We’ll follow up from the site contact address.</p>
    </div>
  </div>
</div>
"""


def build_profile(company: dict) -> str:
    slug = company["slug"]
    name = company["name"]
    url = f"{SITE}/tour-companies/{slug}/"
    title = f"{name} | Traverse City Wine Tour Company"
    description = (
        f"{name}: Traverse City wine tour operator profile with verified style, vehicles, "
        f"and sourced details. Confirm current rates before you book."
    )[:160]

    facts = []
    facts.append(f"<li><strong>Style</strong> {esc_text(company.get('style') or 'See summary')}</li>")
    if company.get("vehicle"):
        facts.append(f"<li><strong>Vehicles</strong> {esc_text(company['vehicle'])}</li>")
    if company.get("service_modes"):
        facts.append(
            f"<li><strong>Formats</strong> {esc_text(', '.join(company['service_modes']))}</li>"
        )
    if company.get("peninsulas"):
        facts.append(
            f"<li><strong>Service area</strong> {esc_text(', '.join(company['peninsulas']))}</li>"
        )
    if company.get("how_to_book"):
        facts.append(f"<li><strong>How to book</strong> {esc_text(company['how_to_book'])}</li>")
    addr = format_address(company.get("address"))
    if addr:
        facts.append(f"<li><strong>Address</strong> {esc_text(addr)}</li>")
    phone_bits = []
    for key, label_key in (("phone", "phone_label"), ("phone_alt", "phone_alt_label")):
        number = company.get(key)
        if not number:
            continue
        label = company.get(label_key)
        link = f'<a class="body-link" href="{tel_href(number)}">{esc_text(number)}</a>'
        phone_bits.append(f"{esc_text(label)} {link}" if label else link)
    if phone_bits:
        facts.append(f'<li><strong>Phone</strong> {" · ".join(phone_bits)}</li>')
    emails = []
    if company.get("email"):
        emails.append(company["email"])
    if company.get("email_alt"):
        emails.append(company["email_alt"])
    if emails:
        email_html = " · ".join(
            f'<a class="body-link" href="mailto:{esc(e)}">{esc_text(e)}</a>' for e in emails
        )
        facts.append(f"<li><strong>Email</strong> {email_html}</li>")
    if company.get("website"):
        facts.append(
            f'<li><strong>Website</strong> <a class="body-link" href="{esc(company["website"])}" target="_blank" rel="noopener">{esc_text(company.get("website_label") or company["website"])}</a></li>'
        )

    pricing_block = ""
    if company.get("pricing") and company["pricing"].get("summary"):
        src = ""
        if company["pricing"].get("source_url"):
            src = (
                f' Source: <a class="body-link" href="{esc(company["pricing"]["source_url"])}" '
                f'target="_blank" rel="noopener">{esc_text(company["pricing"].get("source_label") or "operator site")}</a>.'
            )
        pricing_block = f"""
<h2>Published from-prices</h2>
<p>{esc_text(company["pricing"]["summary"])}{src}</p>
<p class="confirm-note">Confirm current pricing with the operator before you pay a deposit. Figures on this page are sourced, not guaranteed quotes.</p>
"""
    elif company.get("pricing_notes"):
        pricing_block = f"""
<h2>Pricing</h2>
<p>{esc_text(company["pricing_notes"])}</p>
<p class="confirm-note">Confirm current pricing with the operator before you pay a deposit.</p>
"""

    products = company.get("product_pages") or []
    products_html = ""
    if products:
        items = "".join(
            f'<li><a class="body-link" href="{esc(p["href"])}">{esc_text(p["label"])}</a></li>'
            for p in products
        )
        products_html = f"<h2>Bookable pages on this site</h2><ul>{items}</ul>"

    guides = company.get("related_guides") or []
    guides_html = ""
    if guides:
        items = "".join(
            f'<li><a class="body-link" href="{esc(g["href"])}">{esc_text(g["label"])}</a></li>'
            for g in guides
        )
        guides_html = f"<h2>Related guides</h2><ul>{items}</ul>"

    sources = company.get("sources") or []
    sources_html = ""
    if sources:
        items = " · ".join(
            f'<a class="body-link" href="{esc(s["url"])}" target="_blank" rel="noopener">{esc_text(s["label"])}</a>'
            for s in sources
        )
        sources_html = f'<p class="source-note">Sources: {items}. Always reconfirm details with the operator.</p>'

    featured_badge = (
        '<div class="featured-badge">Featured listing</div>' if company.get("featured") else ""
    )

    return (
        head(title, description, url)
        + f'<script type="application/ld+json">\n{profile_jsonld(company)}\n</script>\n'
        + chrome_top()
        + f"""
<section class="page-hero"><div class="page-hero-bg"></div><div class="page-hero-content">
  <div class="page-hero-tag">Tour Company Profile</div>
  <h1>{esc_text(name)}</h1>
  <p class="page-hero-desc">{esc_text(company.get('style_label') or company.get('style') or 'Traverse City wine tour operator')}</p>
</div></section>
<div class="breadcrumbs"><a href="/">Home</a><span>›</span><a href="/tour-companies/">Tour Companies</a><span>›</span><span class="current">{esc_text(name)}</span></div>
<div class="cluster-nav">
  <a href="/tour-companies/">All Companies</a>
  <a href="/wine-tour-guides/#{esc(slug)}">Guides hub card</a>
  <a href="/wine-tours">Wine Tours</a>
  <a href="#claim-listing">Claim / feature</a>
</div>
<div class="content">
{featured_badge}
<div class="profile-grid">
  <div class="profile-main">
    <div class="section-tag">Operator overview</div>
    <h2 class="section-title" style="margin-top:0;">{esc_text(name)}</h2>
    <p>{esc_text(company['summary'])}</p>
    <ul class="fact-list">
      {''.join(facts)}
    </ul>
    {pricing_block}
    {products_html}
    {guides_html}
    {sources_html}
  </div>
  <aside>
    <div class="sidebar-card">
      <h3>Request a driver quote</h3>
      <p>Uses the same quote pipeline as /wine-tours. Your source page is recorded for follow-up in /admin/leads.</p>
      <div class="btn-row">
        <button type="button" class="btn-primary" data-tour-quote data-tour-interest="{esc(name)} profile quote" data-operator="{esc(name)}" data-tour-label="{esc(name)} wine tour">Get a quote</button>
      </div>
      <p class="confirm-note">No payment collected here. Availability and final pricing depend on the operator.</p>
    </div>
    <div class="sidebar-card">
      <h3>Visit the operator</h3>
      <p>Book or confirm details on their public site.</p>
      <div class="btn-row">
        <a class="btn-outline-dark" href="{esc(company['website'])}" target="_blank" rel="noopener">Operator website</a>
      </div>
    </div>
    <div class="sidebar-card">
      <h3>Own this business?</h3>
      <p>Claim or correct this listing, or apply for Preferred Lead Partner access for priority quote routing.</p>
      <div class="btn-row">
        <a class="btn-outline-dark" href="#claim-listing">Claim or feature</a>
        <a class="btn-outline-dark" href="/advertise#advertise-inquiry">Preferred Partner</a>
      </div>
    </div>
  </aside>
</div>
{claim_form(company)}
<div class="cta-box">
  <h3>Compare more operators</h3>
  <p>Browse the full directory or return to the side-by-side guides hub.</p>
  <a href="/tour-companies/">All tour companies</a>
</div>
</div>
"""
        + chrome_bottom()
    )


def main() -> None:
    data = json.loads(DATA.read_text(encoding="utf-8"))
    companies = data["companies"]
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    index_path = OUT_DIR / "index.html"
    index_path.write_text(build_index(companies), encoding="utf-8")
    print(f"Wrote {index_path.relative_to(ROOT)}")

    for company in companies:
        profile_dir = OUT_DIR / company["slug"]
        profile_dir.mkdir(parents=True, exist_ok=True)
        path = profile_dir / "index.html"
        path.write_text(build_profile(company), encoding="utf-8")
        print(f"Wrote {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
