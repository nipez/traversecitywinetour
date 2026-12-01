#!/usr/bin/env python3
"""Build /events from data-events.json.

Reads data-events.json, filters to upcoming (end >= now), and writes events.html
with month groupings, Event JSON-LD, filters, seasonal guide, and submit form.
"""
from __future__ import annotations

import html
import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data-events.json"
OUT = ROOT / "events.html"

SITE = "https://traversecitywinetour.com"
ARROW = (
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" '
    'stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>'
)


def parse_dt(value: str) -> datetime:
    return datetime.fromisoformat(value)


def is_upcoming(event: dict, now: datetime) -> bool:
    end = parse_dt(event["end"])
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    return end >= now


def esc(value) -> str:
    return html.escape("" if value is None else str(value), quote=True)


def format_when(event: dict) -> str:
    start = parse_dt(event["start"])
    end = parse_dt(event["end"])
    same_day = start.date() == end.date()
    if same_day:
        return f"{start.strftime('%a, %b %-d, %Y')} · {start.strftime('%-I:%M %p')}–{end.strftime('%-I:%M %p')}"
    if start.month == end.month and start.year == end.year:
        return f"{start.strftime('%b %-d')}–{end.strftime('%-d, %Y')} · from {start.strftime('%-I:%M %p')}"
    return f"{start.strftime('%b %-d, %Y')} – {end.strftime('%b %-d, %Y')}"


def venue_label(event: dict) -> str:
    path = event.get("venue_path")
    name = event.get("venue_name") or "Venue TBA"
    if path:
        return f'<a href="{esc(path)}">{esc(name)}</a>'
    return esc(name)


def event_card(event: dict) -> str:
    price = event.get("price")
    if event.get("is_free"):
        price_html = '<span class="event-price free">Free</span>'
    elif price:
        price_html = f'<span class="event-price">{esc(price)}</span>'
    else:
        price_html = '<span class="event-price muted">See source for tickets</span>'

    ticket = event.get("ticket_url") or event.get("source_url")
    ticket_html = (
        f'<a class="event-link" href="{esc(ticket)}" target="_blank" rel="noopener">Tickets / details {ARROW}</a>'
        if ticket
        else ""
    )
    note = event.get("recurrence_note")
    note_html = f'<p class="event-note">{esc(note)}</p>' if note else ""
    desc = event.get("description") or ""

    return f"""
    <article class="event-card" id="{esc(event['id'])}" data-area="{esc(event.get('area') or '')}" data-venue-type="{esc(event.get('venue_type') or '')}" data-end="{esc(event['end'])}">
      <div class="event-card-top">
        <div class="event-meta">
          <span class="event-area">{esc(event.get('area') or 'Traverse City')}</span>
          <span class="event-type">{esc((event.get('venue_type') or 'event').replace('-', ' '))}</span>
        </div>
        {price_html}
      </div>
      <h3 class="event-title">{esc(event['title'])}</h3>
      <p class="event-when">{esc(format_when(event))}</p>
      <p class="event-venue">{venue_label(event)}</p>
      <p class="event-desc">{esc(desc)}</p>
      {note_html}
      <div class="event-actions">
        {ticket_html}
        <a class="event-source" href="{esc(event['source_url'])}" target="_blank" rel="noopener">Source</a>
      </div>
    </article>
    """


def month_heading(key: str) -> str:
    year, month = key.split("-")
    dt = datetime(int(year), int(month), 1)
    return dt.strftime("%B %Y")


def schema_event(event: dict) -> dict:
    location = {
        "@type": "Place",
        "name": event.get("venue_name") or "Traverse City wine country",
    }
    if event.get("address"):
        location["address"] = {
            "@type": "PostalAddress",
            "streetAddress": event["address"],
            "addressLocality": "Traverse City",
            "addressRegion": "MI",
            "addressCountry": "US",
        }
    if event.get("venue_path"):
        location["url"] = f"{SITE}{event['venue_path']}"

    node = {
        "@type": "Event",
        "@id": f"{SITE}/events#{event['id']}",
        "name": event["title"],
        "description": event.get("description") or event["title"],
        "startDate": event["start"],
        "endDate": event["end"],
        "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
        "eventStatus": "https://schema.org/EventScheduled",
        "location": location,
        "organizer": {
            "@type": "Organization",
            "name": event.get("venue_name") or "Traverse City Wine Tour",
        },
        "url": event.get("ticket_url") or event.get("source_url") or f"{SITE}/events",
    }
    if event.get("is_free"):
        node["isAccessibleForFree"] = True
        node["offers"] = {
            "@type": "Offer",
            "price": 0,
            "priceCurrency": event.get("price_currency") or "USD",
            "availability": "https://schema.org/InStock",
            "url": event.get("ticket_url") or event.get("source_url") or f"{SITE}/events",
        }
    elif event.get("price_amount") is not None:
        node["offers"] = {
            "@type": "Offer",
            "price": event["price_amount"],
            "priceCurrency": event.get("price_currency") or "USD",
            "availability": "https://schema.org/InStock",
            "url": event.get("ticket_url") or event.get("source_url") or f"{SITE}/events",
        }
    elif event.get("ticket_url") or event.get("source_url"):
        node["offers"] = {
            "@type": "Offer",
            "url": event.get("ticket_url") or event.get("source_url"),
            "availability": "https://schema.org/InStock",
            "priceCurrency": event.get("price_currency") or "USD",
        }
    return node


def build_html(upcoming: list[dict], all_events: list[dict]) -> str:
    by_month: dict[str, list[dict]] = defaultdict(list)
    for event in upcoming:
        start = parse_dt(event["start"])
        by_month[f"{start.year:04d}-{start.month:02d}"].append(event)

    month_blocks = []
    for key in sorted(by_month):
        cards = "\n".join(event_card(e) for e in by_month[key])
        month_blocks.append(
            f"""
      <section class="event-month" data-month="{esc(key)}">
        <h2 class="event-month-title">{esc(month_heading(key))}</h2>
        <div class="event-grid">
          {cards}
        </div>
      </section>
            """
        )

    calendar_body = "\n".join(month_blocks) if month_blocks else (
        '<p class="events-empty">No dated upcoming events are listed right now. '
        "Check back soon, or <a href=\"#submit-event\">submit an event</a>.</p>"
    )

    graph = [
        {
            "@type": "WebPage",
            "@id": f"{SITE}/events",
            "url": f"{SITE}/events",
            "name": "Traverse City Wine Country Events Calendar",
            "description": (
                "Dated Traverse City wine-country events on Old Mission and Leelanau — "
                "dinners, trail weekends, tastings, and festivals."
            ),
            "isPartOf": {"@id": f"{SITE}/#website"},
        },
        {
            "@type": "BreadcrumbList",
            "@id": f"{SITE}/events#breadcrumbs",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
                {
                    "@type": "ListItem",
                    "position": 2,
                    "name": "Events",
                    "item": f"{SITE}/events",
                },
            ],
        },
    ]
    graph.extend(schema_event(e) for e in upcoming)
    ld_json = json.dumps({"@context": "https://schema.org", "@graph": graph}, indent=2)

    # Embed slim client dataset for filter re-evaluation after date rollover.
    client_events = [
        {
            "id": e["id"],
            "area": e.get("area"),
            "venue_type": e.get("venue_type"),
            "end": e["end"],
            "start": e["start"],
        }
        for e in all_events
    ]
    client_json = json.dumps(client_events)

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
<title>Wine Country Events Calendar | Traverse City</title>
<meta name="description" content="Dated Traverse City wine-country events on Old Mission and Leelanau — dinners, trail weekends, tastings, and festivals. Submit your winery event for review.">
<link rel="canonical" href="{SITE}/events">
<meta name="robots" content="index, follow">
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo.svg">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Traverse City Wine Tour">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="Wine Country Events Calendar | Traverse City">
<meta property="og:description" content="Dated Traverse City wine-country events on Old Mission and Leelanau — dinners, trail weekends, tastings, and festivals.">
<meta property="og:url" content="{SITE}/events">
<meta property="og:image" content="{SITE}/vineyard.jpg">
<meta property="og:image:alt" content="Vineyards in Traverse City wine country, Michigan">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Wine Country Events Calendar | Traverse City">
<meta name="twitter:description" content="Dated Traverse City wine-country events on Old Mission and Leelanau — dinners, trail weekends, tastings, and festivals.">
<meta name="twitter:image" content="{SITE}/vineyard.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>

*, *::before, *::after {{ margin: 0; padding: 0; box-sizing: border-box; }}
:root {{
  --burgundy: #4A0E1B; --wine: #722F37; --merlot: #8B3A3A;
  --gold: #C9A96E; --gold-light: #D4BC8B;
  --cream: #F5F0E8; --cream-dark: #EDE6D8;
  --charcoal: #2C2420; --text: #3A3330; --text-light: #7A7068; --white: #FEFCF9;
}}
html {{ scroll-behavior: smooth; }}
body {{ font-family: 'Outfit', sans-serif; color: var(--text); background: var(--white); overflow-x: hidden; }}
svg {{ flex-shrink: 0; }}

.top-bar {{ background: var(--burgundy); color: var(--gold-light); font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase; padding: 8px 0; text-align: center; }}
nav {{ position: sticky; top: 0; z-index: 100; background: var(--white); border-bottom: 1px solid rgba(74,14,27,0.08); transition: box-shadow 0.3s; }}
nav.scrolled {{ box-shadow: 0 2px 30px rgba(74,14,27,0.08); }}
.nav-inner {{ max-width: 1340px; margin: 0 auto; padding: 0 40px; display: flex; align-items: center; justify-content: space-between; height: 80px; }}
.logo {{ display: flex; flex-direction: column; line-height: 1; text-decoration: none; }}
.logo-main {{ font-family: 'Playfair Display', serif; font-size: 1.55rem; font-weight: 600; color: var(--burgundy); letter-spacing: -0.01em; }}
.logo-sub {{ font-family: 'Outfit', sans-serif; font-size: 0.6rem; letter-spacing: 0.25em; text-transform: uppercase; color: var(--gold); margin-top: 2px; }}
.nav-links {{ display: flex; gap: 36px; list-style: none; align-items: center; }}
.nav-links a {{ text-decoration: none; font-size: 0.82rem; font-weight: 500; letter-spacing: 0.04em; text-transform: uppercase; color: var(--text); position: relative; padding: 4px 0; transition: color 0.3s; }}
.nav-links a::after {{ content: ''; position: absolute; bottom: -2px; left: 0; width: 0; height: 1.5px; background: var(--gold); transition: width 0.3s; }}
.nav-links a:hover {{ color: var(--burgundy); }}
.nav-links a:hover::after {{ width: 100%; }}
.nav-cta {{ background: var(--burgundy) !important; color: var(--cream) !important; padding: 10px 24px !important; border-radius: 4px; font-size: 0.78rem !important; letter-spacing: 0.06em !important; transition: background 0.3s !important; }}
.nav-cta:hover {{ background: var(--wine) !important; }}
.nav-cta::after {{ display: none !important; }}
.nav-toggle {{ display: none; background: none; border: none; cursor: pointer; padding: 8px; }}

.page-hero {{ position: relative; height: 45vh; min-height: 360px; display: flex; align-items: center; justify-content: center; text-align: center; overflow: hidden; }}
.page-hero-bg {{ position: absolute; inset: 0; background-size: cover; background-position: center; }}
.page-hero-bg::after {{ content: ''; position: absolute; inset: 0; background: linear-gradient(135deg, rgba(74,14,27,0.82) 0%, rgba(44,36,32,0.65) 50%, rgba(74,14,27,0.5) 100%); }}
.page-hero-content {{ position: relative; z-index: 2; max-width: 800px; padding: 0 40px; }}
.page-hero-tag {{ display: inline-flex; align-items: center; gap: 10px; font-size: 0.72rem; letter-spacing: 0.3em; text-transform: uppercase; color: var(--gold-light); margin-bottom: 20px; }}
.page-hero-tag::before, .page-hero-tag::after {{ content: ''; width: 40px; height: 1px; background: var(--gold); }}
.page-hero h1 {{ font-family: 'Playfair Display', serif; font-size: clamp(2.2rem, 5vw, 3.5rem); font-weight: 500; line-height: 1.12; color: var(--cream); }}
.page-hero h1 em {{ font-style: italic; color: var(--gold-light); }}
.page-hero-desc {{ font-family: 'Cormorant Garamond', serif; font-size: 1.2rem; line-height: 1.6; color: rgba(245,240,232,0.8); margin-top: 16px; max-width: 600px; margin-left: auto; margin-right: auto; }}

.breadcrumbs {{ max-width: 1340px; margin: 0 auto; padding: 20px 40px; }}
.breadcrumbs a {{ font-size: 0.78rem; color: var(--text-light); text-decoration: none; transition: color 0.3s; }}
.breadcrumbs a:hover {{ color: var(--burgundy); }}
.breadcrumbs span {{ font-size: 0.78rem; color: var(--text-light); margin: 0 8px; }}
.breadcrumbs .current {{ font-size: 0.78rem; color: var(--burgundy); font-weight: 500; }}

.btn-primary {{ display: inline-flex; align-items: center; gap: 8px; background: var(--gold); color: var(--burgundy); padding: 16px 36px; font-family: 'Outfit', sans-serif; font-size: 0.82rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; border: none; cursor: pointer; transition: all 0.3s; border-radius: 4px; }}
.btn-primary:hover {{ background: var(--gold-light); transform: translateY(-1px); }}
.btn-outline-dark {{ display: inline-flex; align-items: center; gap: 8px; background: transparent; color: var(--burgundy); padding: 14px 28px; font-family: 'Outfit', sans-serif; font-size: 0.78rem; font-weight: 500; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; border: 1px solid var(--burgundy); cursor: pointer; transition: all 0.3s; border-radius: 4px; }}
.btn-outline-dark:hover {{ background: var(--burgundy); color: var(--cream); }}

.filter-btn {{ padding: 10px 20px; border: 1px solid var(--burgundy); background: transparent; color: var(--burgundy); font-family: 'Outfit', sans-serif; font-size: 0.78rem; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; border-radius: 4px; cursor: pointer; transition: all 0.3s; }}
.filter-btn.active, .filter-btn:hover {{ background: var(--burgundy); color: var(--cream); }}

.newsletter {{ background: var(--burgundy); padding: 80px 40px; text-align: center; }}
.newsletter-inner {{ max-width: 600px; margin: 0 auto; }}
.newsletter h2 {{ font-family: 'Playfair Display', serif; font-size: 2rem; font-weight: 500; color: var(--cream); margin-bottom: 12px; }}
.newsletter p {{ font-family: 'Cormorant Garamond', serif; font-size: 1.15rem; color: rgba(245,240,232,0.7); margin-bottom: 32px; }}
.newsletter-form {{ display: flex; gap: 12px; max-width: 480px; margin: 0 auto; }}
.newsletter-form input {{ flex: 1; padding: 14px 20px; border: 1px solid rgba(201,169,110,0.3); background: rgba(255,255,255,0.06); color: var(--cream); font-family: 'Outfit', sans-serif; font-size: 0.88rem; border-radius: 4px; outline: none; }}
.newsletter-form input::placeholder {{ color: rgba(245,240,232,0.4); }}
.newsletter-form button {{ padding: 14px 28px; background: var(--gold); color: var(--burgundy); font-family: 'Outfit', sans-serif; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; border: none; border-radius: 4px; cursor: pointer; white-space: nowrap; }}

footer {{ background: var(--charcoal); padding: 80px 40px 40px; color: rgba(245,240,232,0.6); }}
.footer-inner {{ max-width: 1340px; margin: 0 auto; }}
.footer-grid {{ display: grid; grid-template-columns: 1.5fr 1fr 1fr 1fr; gap: 60px; margin-bottom: 60px; }}
.footer-brand .logo-main {{ color: var(--cream); font-size: 1.4rem; }}
.footer-brand .logo-sub {{ color: var(--gold); }}
.footer-brand p {{ font-size: 0.88rem; line-height: 1.7; margin-top: 16px; color: rgba(245,240,232,0.5); }}
.footer-col h4 {{ font-size: 0.72rem; letter-spacing: 0.2em; text-transform: uppercase; color: var(--gold); margin-bottom: 20px; }}
.footer-col ul {{ list-style: none; }}
.footer-col li {{ margin-bottom: 10px; }}
.footer-col a {{ font-size: 0.88rem; color: rgba(245,240,232,0.5); text-decoration: none; transition: color 0.3s; }}
.footer-col a:hover {{ color: var(--gold-light); }}
.footer-bottom {{ border-top: 1px solid rgba(245,240,232,0.08); padding-top: 32px; display: flex; justify-content: space-between; align-items: center; font-size: 0.78rem; }}
.footer-bottom a {{ color: rgba(245,240,232,0.4); text-decoration: none; }}

.events-wrap {{ max-width: 1100px; margin: 0 auto; padding: 24px 40px 80px; }}
.events-intro {{ font-size: 1.05rem; color: var(--text-light); line-height: 1.75; margin-bottom: 28px; max-width: 720px; }}
.events-toolbar {{ display: flex; flex-wrap: wrap; gap: 24px; justify-content: space-between; align-items: end; margin-bottom: 36px; padding-bottom: 24px; border-bottom: 1px solid rgba(74,14,27,0.08); }}
.filter-group {{ display: flex; flex-direction: column; gap: 10px; }}
.filter-label {{ font-size: 0.68rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--gold); }}
.filter-row {{ display: flex; flex-wrap: wrap; gap: 8px; }}
.events-count {{ font-size: 0.88rem; color: var(--text-light); }}
.event-month {{ margin-bottom: 48px; }}
.event-month-title {{ font-family: 'Playfair Display', serif; font-size: 1.7rem; color: var(--burgundy); margin-bottom: 20px; font-weight: 500; }}
.event-grid {{ display: flex; flex-direction: column; gap: 16px; }}
.event-card {{ padding: 24px 28px; background: var(--cream); border-left: 3px solid var(--gold); border-radius: 0 8px 8px 0; transition: transform 0.25s, box-shadow 0.25s; }}
.event-card:hover {{ transform: translateY(-2px); box-shadow: 0 10px 28px rgba(74,14,27,0.08); }}
.event-card.is-hidden {{ display: none; }}
.event-card-top {{ display: flex; justify-content: space-between; gap: 12px; align-items: start; margin-bottom: 10px; }}
.event-meta {{ display: flex; flex-wrap: wrap; gap: 8px; }}
.event-area, .event-type {{ font-size: 0.68rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--gold); }}
.event-type {{ color: var(--text-light); }}
.event-price {{ font-size: 0.82rem; font-weight: 600; color: var(--burgundy); text-align: right; max-width: min(46%, 16rem); line-height: 1.35; overflow-wrap: anywhere; }}
.event-price.free {{ color: #2f6b3a; }}
.event-price.muted {{ font-weight: 500; color: var(--text-light); }}
.event-title {{ font-family: 'Playfair Display', serif; font-size: 1.25rem; color: var(--burgundy); margin-bottom: 6px; font-weight: 600; overflow-wrap: anywhere; }}
.event-when, .event-venue {{ font-size: 0.9rem; color: var(--text); margin-bottom: 4px; overflow-wrap: anywhere; }}
.event-venue a {{ color: var(--burgundy); text-decoration: none; font-weight: 500; }}
.event-venue a:hover {{ text-decoration: underline; }}
.event-desc {{ font-size: 0.92rem; color: var(--text-light); line-height: 1.65; margin-top: 10px; overflow-wrap: anywhere; }}
.event-note {{ font-size: 0.82rem; color: var(--text-light); font-style: italic; margin-top: 8px; overflow-wrap: anywhere; }}
.event-actions {{ display: flex; flex-wrap: wrap; gap: 16px; align-items: center; margin-top: 16px; }}
.event-link {{ display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--burgundy); text-decoration: none; }}
.event-source {{ font-size: 0.78rem; color: var(--text-light); text-decoration: underline; text-underline-offset: 2px; }}
.events-empty {{ padding: 32px; background: var(--cream); border-radius: 8px; color: var(--text-light); }}
.events-empty a {{ color: var(--burgundy); }}
.event-card {{ min-width: 0; }}
.events-wrap, #eventsCalendar, .event-grid, .event-month {{ min-width: 0; max-width: 100%; }}

.season-block {{ margin-top: 72px; padding-top: 48px; border-top: 1px solid rgba(74,14,27,0.08); }}
.season-block h2 {{ font-family: 'Playfair Display', serif; font-size: 1.6rem; color: var(--burgundy); margin-bottom: 12px; }}
.season-block > p {{ font-size: 0.95rem; color: var(--text-light); line-height: 1.7; margin-bottom: 24px; max-width: 720px; }}
.season-list {{ display: flex; flex-direction: column; gap: 16px; }}
.season-item {{ padding: 24px; background: var(--cream); border-radius: 8px; border-left: 3px solid var(--gold); }}
.season-item .label {{ font-size: 0.68rem; letter-spacing: 0.15em; text-transform: uppercase; color: var(--gold); margin-bottom: 6px; }}
.season-item h3 {{ font-family: 'Playfair Display', serif; font-size: 1.1rem; color: var(--burgundy); margin-bottom: 4px; }}
.season-item p {{ font-size: 0.88rem; color: var(--text-light); line-height: 1.6; }}

.submit-block {{ margin-top: 72px; padding: 40px; background: linear-gradient(135deg, rgba(74,14,27,0.05), rgba(201,169,110,0.12)); border: 1px solid rgba(74,14,27,0.08); border-radius: 12px; }}
.submit-block h2 {{ font-family: 'Playfair Display', serif; font-size: 1.6rem; color: var(--burgundy); margin-bottom: 10px; }}
.submit-block .lede {{ font-size: 0.95rem; color: var(--text-light); line-height: 1.7; margin-bottom: 24px; max-width: 640px; }}
.inquiry-form-card .form-row {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }}
.inquiry-form-card .form-group {{ margin-bottom: 16px; }}
.inquiry-form-card .form-group.full {{ grid-column: 1 / -1; }}
.inquiry-form-card .form-group label {{ display: block; font-size: 0.7rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-light); margin-bottom: 6px; }}
.inquiry-form-card .form-group input,
.inquiry-form-card .form-group select,
.inquiry-form-card .form-group textarea {{ width: 100%; padding: 12px 14px; border: 1px solid rgba(74,14,27,0.15); border-radius: 6px; background: var(--white); font-family: 'Outfit', sans-serif; font-size: 0.88rem; color: var(--text); outline: none; }}
.inquiry-form-card .form-group textarea {{ resize: vertical; min-height: 110px; }}
.inquiry-form-card .form-submit {{ display: inline-flex; align-items: center; justify-content: center; background: var(--burgundy); color: var(--cream); border: none; border-radius: 4px; padding: 14px 28px; font-family: 'Outfit', sans-serif; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer; }}
.inquiry-form-card .form-submit:hover {{ background: var(--wine); }}
.inquiry-form-card .form-note {{ margin-top: 12px; font-size: 0.78rem; color: var(--text-light); line-height: 1.5; }}
.form-success {{ display: none; padding: 28px; background: var(--white); border-radius: 8px; border: 1px solid rgba(74,14,27,0.08); }}
.form-success h3 {{ font-family: 'Playfair Display', serif; color: var(--burgundy); margin-bottom: 8px; }}
.form-success p {{ color: var(--text-light); line-height: 1.6; }}
.form-success a {{ color: var(--burgundy); }}

html {{ font-size: 18px !important; }}
body {{ font-size: 1rem; line-height: 1.7; }}
.nav-links a, .nav-cta {{ font-size: 0.9rem !important; }}
.footer-brand p, .footer-col a {{ color: rgba(245,240,232,0.72) !important; }}
.footer-bottom {{ color: rgba(245,240,232,0.65) !important; }}

@media (max-width: 1024px) {{
  .footer-grid {{ grid-template-columns: 1fr 1fr; gap: 40px; }}
}}
@media (max-width: 768px) {{
  .nav-links {{ display: none; position: absolute; top: 80px; left: 0; right: 0; background: var(--white); flex-direction: column; padding: 24px 40px; gap: 16px; border-bottom: 1px solid rgba(74,14,27,0.08); box-shadow: 0 8px 30px rgba(74,14,27,0.08); }}
  .nav-links.show {{ display: flex; }}
  .nav-toggle {{ display: block; }}
  .nav-inner, .breadcrumbs, .events-wrap {{ padding-left: 20px; padding-right: 20px; }}
  .page-hero {{ height: 35vh; min-height: 280px; }}
  .newsletter-form {{ flex-direction: column; }}
  .footer-grid {{ grid-template-columns: 1fr; gap: 32px; }}
  .footer-bottom {{ flex-direction: column; gap: 12px; text-align: center; }}
  .inquiry-form-card .form-row {{ grid-template-columns: 1fr; }}
  .event-card {{ padding: 20px; }}
  .event-card-top {{ flex-direction: column; align-items: stretch; gap: 8px; }}
  .event-price {{ max-width: 100%; text-align: left; }}
  .submit-block {{ padding: 28px 20px; }}
  .events-toolbar {{ flex-direction: column; align-items: stretch; }}
}}
</style>
</head>
<body>
<script type="application/ld+json">
{ld_json}
</script>

<div class="top-bar">Michigan's #1 Wine Destination &nbsp;·&nbsp; 40+ Wineries on Two Peninsulas &nbsp;·&nbsp; Start Planning Today</div>
<nav id="mainNav">
  <div class="nav-inner">
    <a href="/" class="logo"><img src="/logo.svg" alt="Traverse City Wine Guide" height="44" style="display:block;"></a>
    <ul class="nav-links">
      <li><a href="/wineries/">Wineries</a></li>
      <li><a href="/cideries/">Cideries</a></li>
      <li><a href="/breweries/">Breweries</a></li>
      <li><a href="/events">Events</a></li>
      <li><a href="/journal/">Journal</a></li>
      <li><a href="/plan-your-day">Plan Your Day</a></li>
      <li><a href="/wine-tours" class="nav-cta">Book a Tour</a></li>
    </ul>
    <button class="nav-toggle" onclick="document.querySelector('.nav-links').classList.toggle('show')"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg></button>
  </div>
</nav>
<section class="page-hero"><div class="page-hero-bg" style="background-image: url('/wineglasses.jpg');"></div><div class="page-hero-content"><div class="page-hero-tag">What's Happening</div><h1>Wine Country <em>Events</em></h1><p class="page-hero-desc">Dated dinners, trail weekends, and tastings across Old Mission and Leelanau — verified from venue and tourism sources.</p></div></section>
<div class="breadcrumbs"><a href="/">Home</a><span>›</span><span class="current">Events</span></div>

<div class="events-wrap">
  <p class="events-intro">Upcoming wine-country events with source links. Past dates hide automatically. Confirm tickets and hours with the venue before you go — listings are not auto-updated from every winery calendar.</p>

  <div class="events-toolbar">
    <div class="filter-group">
      <div class="filter-label">Peninsula / area</div>
      <div class="filter-row" id="areaFilters" role="group" aria-label="Filter by area">
        <button type="button" class="filter-btn active" data-area="all">All</button>
        <button type="button" class="filter-btn" data-area="Old Mission">Old Mission</button>
        <button type="button" class="filter-btn" data-area="Leelanau">Leelanau</button>
      </div>
    </div>
    <div class="filter-group">
      <div class="filter-label">Venue type</div>
      <div class="filter-row" id="typeFilters" role="group" aria-label="Filter by venue type">
        <button type="button" class="filter-btn active" data-venue-type="all">All</button>
        <button type="button" class="filter-btn" data-venue-type="winery">Winery</button>
        <button type="button" class="filter-btn" data-venue-type="trail">Wine trail</button>
        <button type="button" class="filter-btn" data-venue-type="cidery">Cidery</button>
        <button type="button" class="filter-btn" data-venue-type="brewery">Brewery</button>
      </div>
    </div>
    <p class="events-count" id="eventsCount"></p>
  </div>

  <div id="eventsCalendar">
    {calendar_body}
  </div>

  <p style="margin-top: 12px; font-size: 0.92rem; color: var(--text-light);">Planning a tasting day around an event? Use <a href="/plan-your-day" style="color:var(--burgundy);">Plan Your Day</a> or <a href="/wine-tours" style="color:var(--burgundy);">book a guided tour</a>. Wineries and trails: <a href="#submit-event" style="color:var(--burgundy);">submit your event</a> for review.</p>

  <div class="season-block" id="seasons">
    <h2>Wine-country seasons</h2>
    <p>Exact festival dates shift each year. Use this seasonal guide to pick the right month, then confirm hours and tickets with the winery or trail.</p>
    <div class="season-list">
      <div class="season-item"><div class="label">April–May</div><h3>Blossom Days &amp; spring openings</h3><p>Cherry and apple blossoms usually peak in May. Many tasting rooms launch weekend hours, vineyard walks, and blossom-weekend flights.</p></div>
      <div class="season-item"><div class="label">June–August</div><h3>High season &amp; National Cherry Festival</h3><p>July’s Cherry Festival fills downtown. Wineries run full tasting-room hours, live music, and patio service through Labor Day.</p></div>
      <div class="season-item"><div class="label">September–October</div><h3>Harvest season</h3><p>Grapes come in, crush pads get busy, and harvest weekends are the most atmospheric time to visit.</p></div>
      <div class="season-item"><div class="label">November–December</div><h3>Wine &amp; food weekends</h3><p>Late-fall pairing dinners and holiday open houses. Hours shorten — call ahead.</p></div>
      <div class="season-item"><div class="label">January–March</div><h3>Winter wine trail</h3><p>Quieter rooms, fireplace tastings, and trail weekends like Sips &amp; Soups. See our <a href="/journal/winter-wine-trail" style="color:var(--burgundy);">winter wine trail guide</a>.</p></div>
    </div>
  </div>

  <div class="submit-block" id="submit-event">
    <h2>Submit your event</h2>
    <p class="lede">Wineries, cideries, and breweries can send a dated listing for review. Submissions are <strong>not</strong> auto-published — Nick reviews each one before it appears on the calendar. For paid placement, see <a href="/advertise" style="color:var(--burgundy);">Advertise</a>.</p>
    <div class="inquiry-form-card">
      <form data-lead-form="event_submission" data-success="eventSubmitSuccess">
        <div class="form-row">
          <div class="form-group">
            <label for="ev-name">Contact name</label>
            <input id="ev-name" type="text" name="name" required autocomplete="name" placeholder="First and last name">
          </div>
          <div class="form-group">
            <label for="ev-email">Email</label>
            <input id="ev-email" type="email" name="email" required autocomplete="email" placeholder="you@yourvenue.com">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="ev-venue">Venue / business</label>
            <input id="ev-venue" type="text" name="venue" required autocomplete="organization" placeholder="Winery, cidery, or brewery name">
          </div>
          <div class="form-group">
            <label for="ev-venue-type">Venue type</label>
            <select id="ev-venue-type" name="venue_type">
              <option value="">Select…</option>
              <option>Winery</option>
              <option>Cidery</option>
              <option>Brewery</option>
              <option>Wine trail / multi-venue</option>
              <option>Other</option>
            </select>
          </div>
        </div>
        <div class="form-group full">
          <label for="ev-title">Event title</label>
          <input id="ev-title" type="text" name="event_title" required placeholder="e.g. Harvest dinner, live music Friday">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="ev-start">Start date</label>
            <input id="ev-start" type="date" name="event_start" required>
          </div>
          <div class="form-group">
            <label for="ev-end">End date <span style="font-weight:400;text-transform:none;letter-spacing:0;">(optional)</span></label>
            <input id="ev-end" type="date" name="event_end">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="ev-link">Event / ticket link</label>
            <input id="ev-link" type="url" name="event_url" placeholder="https://…">
          </div>
          <div class="form-group">
            <label for="ev-price">Price / tickets <span style="font-weight:400;text-transform:none;letter-spacing:0;">(optional)</span></label>
            <input id="ev-price" type="text" name="price" placeholder="Free, $45, ticket link…">
          </div>
        </div>
        <div class="form-group full">
          <label for="ev-details">Event details</label>
          <textarea id="ev-details" name="event_details" required placeholder="Times, recurrence (e.g. every Friday), what visitors should know…"></textarea>
        </div>
        <button type="submit" class="form-submit">Submit for review</button>
        <p class="form-note">We’ll email you if we need a clarification. Listings go live only after review — usually within a few business days.</p>
      </form>
      <div class="form-success" id="eventSubmitSuccess">
        <h3>Submission received</h3>
        <p>Thanks — we logged your event for review. It will not appear on the calendar until approved. Questions? Email <a href="mailto:hello@traversecitywinetour.com">hello@traversecitywinetour.com</a>.</p>
      </div>
    </div>
  </div>
</div>

<section class="newsletter" id="newsletter">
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
        <div class="logo"><span class="logo-main">Traverse City Wine</span><span class="logo-sub">Tours & Winery Guide</span></div>
        <p>Your complete guide to exploring Michigan's premier wine region. Discover wineries, plan tours, and experience the best of Traverse City wine country.</p>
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
        <li><a href="/where-to-stay">Hotels & Lodging</a></li>
        <li><a href="/plan-your-day">Plan Your Day</a></li>
        <li><a href="/plan-your-visit">Visitor Guide</a></li>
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
      <div style="display: flex; gap: 24px;">
        <a href="/privacy">Privacy</a>
        <a href="/sitemap">Sitemap</a>
      </div>
    </div>
  </div>
</footer>
<script type="application/json" id="events-data">{client_json}</script>
<script>
const nav=document.getElementById('mainNav');
window.addEventListener('scroll',()=>{{nav.classList.toggle('scrolled',window.scrollY>10);}});

(function(){{
  const cards = Array.from(document.querySelectorAll('.event-card'));
  const months = Array.from(document.querySelectorAll('.event-month'));
  const countEl = document.getElementById('eventsCount');
  let area = 'all';
  let venueType = 'all';

  function endPassed(card) {{
    const end = card.getAttribute('data-end');
    if (!end) return false;
    return new Date(end).getTime() < Date.now();
  }}

  function applyFilters() {{
    let visible = 0;
    cards.forEach((card) => {{
      const past = endPassed(card);
      const areaOk = area === 'all' || card.getAttribute('data-area') === area;
      const typeOk = venueType === 'all' || card.getAttribute('data-venue-type') === venueType;
      const show = !past && areaOk && typeOk;
      card.classList.toggle('is-hidden', !show);
      if (show) visible += 1;
    }});
    months.forEach((month) => {{
      const any = month.querySelectorAll('.event-card:not(.is-hidden)').length > 0;
      month.style.display = any ? '' : 'none';
    }});
    if (countEl) {{
      countEl.textContent = visible + ' upcoming event' + (visible === 1 ? '' : 's');
    }}
  }}

  function wire(groupId, attr, setter) {{
    const group = document.getElementById(groupId);
    if (!group) return;
    group.addEventListener('click', (event) => {{
      const btn = event.target.closest('.filter-btn');
      if (!btn) return;
      group.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      setter(btn.getAttribute(attr) || 'all');
      applyFilters();
    }});
  }}

  wire('areaFilters', 'data-area', (v) => {{ area = v; }});
  wire('typeFilters', 'data-venue-type', (v) => {{ venueType = v; }});
  applyFilters();
}})();
</script>
<script src="/js/leads.js" defer></script>
</body></html>
"""


def main() -> None:
    data = json.loads(DATA.read_text(encoding="utf-8"))
    events = data.get("events") or []
    now = datetime.now(timezone.utc)
    upcoming = sorted(
        [e for e in events if is_upcoming(e, now)],
        key=lambda e: parse_dt(e["start"]),
    )
    OUT.write_text(build_html(upcoming, events), encoding="utf-8")
    print(f"✓ wrote {OUT.relative_to(ROOT)} with {len(upcoming)} upcoming / {len(events)} total events")


if __name__ == "__main__":
    main()
