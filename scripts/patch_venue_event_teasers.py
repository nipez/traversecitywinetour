#!/usr/bin/env python3
"""Insert a small Upcoming events teaser on venue pages that have events.

Idempotent. Reads data-events.json, groups upcoming events by venue_slug,
and inserts a sidebar card before the Plan Your Visit card when present.
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data-events.json"

MARKER_START = "<!-- venue-events-teaser:start -->"
MARKER_END = "<!-- venue-events-teaser:end -->"


def parse_dt(value: str) -> datetime:
    return datetime.fromisoformat(value)


def upcoming_by_slug(events: list[dict]) -> dict[str, list[dict]]:
    now = datetime.now(timezone.utc)
    grouped: dict[str, list[dict]] = defaultdict(list)
    for event in events:
        slug = event.get("venue_slug")
        if not slug:
            continue
        end = parse_dt(event["end"])
        if end.tzinfo is None:
            end = end.replace(tzinfo=timezone.utc)
        if end < now:
            continue
        grouped[slug].append(event)
    for slug in grouped:
        grouped[slug].sort(key=lambda e: parse_dt(e["start"]))
    return grouped


def teaser_html(events: list[dict]) -> str:
    items = []
    for event in events[:3]:
        start = parse_dt(event["start"])
        when = start.strftime("%b %-d")
        items.append(
            f'<li><span class="venue-event-when">{when}</span> '
            f'<a href="/events#{event["id"]}">{event["title"]}</a></li>'
        )
    more = ""
    if len(events) > 3:
        more = f'<p class="venue-event-more"><a href="/events">+{len(events) - 3} more on the calendar</a></p>'
    return f"""
    {MARKER_START}
    <div class="sidebar-card venue-events-teaser">
      <h3>Upcoming events</h3>
      <ul class="venue-event-list">
        {''.join(items)}
      </ul>
      {more}
      <a href="/events" class="venue-events-all">See all wine-country events →</a>
    </div>
    {MARKER_END}
"""


STYLE_BLOCK = """
<style id="venue-events-teaser-style">
.venue-events-teaser .venue-event-list{list-style:none;margin:0 0 12px;padding:0;display:flex;flex-direction:column;gap:10px;}
.venue-events-teaser .venue-event-list li{font-size:0.88rem;line-height:1.45;color:var(--text);}
.venue-events-teaser .venue-event-when{display:inline-block;min-width:3.4rem;font-size:0.72rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--gold);margin-right:6px;}
.venue-events-teaser .venue-event-list a{color:var(--burgundy);text-decoration:none;font-weight:500;}
.venue-events-teaser .venue-event-list a:hover{text-decoration:underline;}
.venue-events-teaser .venue-event-more{margin:0 0 10px;font-size:0.8rem;}
.venue-events-teaser .venue-event-more a,.venue-events-teaser .venue-events-all{color:var(--burgundy);text-decoration:none;font-size:0.78rem;font-weight:600;letter-spacing:0.04em;}
.venue-events-teaser .venue-events-all{display:inline-block;margin-top:4px;}
</style>
"""


def strip_existing(html: str) -> str:
    return re.sub(
        re.escape(MARKER_START) + r".*?" + re.escape(MARKER_END),
        "",
        html,
        flags=re.S,
    )


def ensure_style(html: str) -> str:
    if 'id="venue-events-teaser-style"' in html:
        return html
    if "</head>" in html:
        return html.replace("</head>", STYLE_BLOCK + "\n</head>", 1)
    return html


def patch_file(path: Path, events: list[dict]) -> bool:
    original = path.read_text(encoding="utf-8")
    html = strip_existing(original)
    teaser = teaser_html(events)

    # Prefer inserting before Plan Your Visit sidebar card.
    plan_re = re.compile(
        r'(<div class="sidebar-card">\s*<h3>Plan Your Visit</h3>)',
        re.I,
    )
    if plan_re.search(html):
        html = plan_re.sub(teaser + r"\1", html, count=1)
    else:
        # Fall back: before closing winery-sidebar / end of first sidebar stack.
        sidebar_close = re.search(r'</div>\s*</div>\s*</div>\s*<section class="wine-club-section"', html)
        if sidebar_close:
            html = html[: sidebar_close.start()] + teaser + html[sidebar_close.start() :]
        else:
            print(f"! skip (no insert point): {path.relative_to(ROOT)}")
            return False

    html = ensure_style(html)
    if html != original:
        path.write_text(html, encoding="utf-8")
        return True
    return False


def main() -> None:
    data = json.loads(DATA.read_text(encoding="utf-8"))
    grouped = upcoming_by_slug(data.get("events") or [])
    changed = 0
    for slug, events in sorted(grouped.items()):
        path = ROOT / "wineries" / f"{slug}.html"
        if not path.exists():
            # Try cideries/breweries if ever needed
            for folder in ("cideries", "breweries"):
                alt = ROOT / folder / f"{slug}.html"
                if alt.exists():
                    path = alt
                    break
        if not path.exists():
            print(f"! missing venue page for {slug}")
            continue
        if patch_file(path, events):
            print(f"✓ teaser → {path.relative_to(ROOT)} ({len(events)} events)")
            changed += 1
        else:
            print(f"· unchanged {path.relative_to(ROOT)}")
    print(f"Done. Updated {changed} venue page(s).")


if __name__ == "__main__":
    main()
