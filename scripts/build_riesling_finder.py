#!/usr/bin/env python3
"""Build Riesling finder data JS (+ optional --check) from data-riesling.json.

Merges verified bottles with winery metadata (name, hours, description) from
data-wineries.json. Run: python3 scripts/build_riesling_finder.py
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
DATA_RIESLING = ROOT / "data-riesling.json"
DATA_WINERIES = ROOT / "data-wineries.json"
OUT_JS = ROOT / "js" / "riesling-finder-data.js"


def host_label(url: str) -> str:
    host = urlparse(url).netloc.replace("www.", "")
    return host or url


def primary_source(bottles: list[dict]) -> str:
    for b in bottles:
        for s in b.get("sources") or []:
            return s
    return "#"


def build_payload() -> dict:
    riesling = json.loads(DATA_RIESLING.read_text(encoding="utf-8"))
    wineries = {
        w["slug"]: w
        for w in json.loads(DATA_WINERIES.read_text(encoding="utf-8"))["wineries"]
    }
    venues = []
    for row in riesling["venues"]:
        slug = row["slug"]
        w = wineries.get(slug)
        if not w:
            raise SystemExit(f"Unknown winery slug in data-riesling.json: {slug}")
        styles = sorted(
            {
                sid
                for bottle in row["bottles"]
                for sid in bottle.get("styles") or []
            }
        )
        bottles_out = []
        for bottle in row["bottles"]:
            bottles_out.append(
                {
                    "name": bottle["name"],
                    "styles": list(bottle.get("styles") or []),
                    "sources": list(bottle.get("sources") or []),
                }
            )
        venues.append(
            {
                "slug": slug,
                "name": w["name"],
                "area": row["area"],
                "peninsulaLabel": {
                    "old-mission": "Old Mission Peninsula",
                    "leelanau": "Leelanau Peninsula",
                    "other": "In town / other",
                }.get(row["area"], row["area"]),
                "styles": styles,
                "bottles": bottles_out,
                "blurb": row.get("blurb") or (w.get("description") or ""),
                "tryFirst": row.get("tryFirst") or "",
                "source": primary_source(row["bottles"]),
                "sourceHost": host_label(primary_source(row["bottles"])),
                "path": f"/wineries/{slug}",
                "hours": w.get("hours") or "",
                "hoursStatus": w.get("hoursStatus") or "",
                "hoursCheckedAt": w.get("hoursCheckedAt") or "",
            }
        )
    return {
        "updated": riesling.get("updated"),
        "styles": riesling["styles"],
        "venues": venues,
    }


def render_js(payload: dict) -> str:
    body = json.dumps(payload, indent=2, ensure_ascii=False)
    return f"""/**
 * Riesling finder data for /wineries/riesling.
 * Generated from data-riesling.json — run: python3 scripts/build_riesling_finder.py
 */
(function (global) {{
  var DATA = {body};
  var BY_SLUG = {{}};
  DATA.venues.forEach(function (v) {{ BY_SLUG[v.slug] = v; }});

  function hasStyle(venue, styleId) {{
    if (!styleId || styleId === "all") return true;
    return (venue.styles || []).indexOf(styleId) >= 0;
  }}

  function bottlesForStyle(venue, styleId) {{
    if (!styleId || styleId === "all") return venue.bottles || [];
    return (venue.bottles || []).filter(function (b) {{
      return (b.styles || []).indexOf(styleId) >= 0;
    }});
  }}

  global.TCWT_RIESLING = DATA;
  global.TCWT_RIESLING_BY_SLUG = BY_SLUG;
  global.TCWT_rieslingHasStyle = hasStyle;
  global.TCWT_rieslingBottlesForStyle = bottlesForStyle;
}})(window);
"""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="Exit 1 if JS is out of sync")
    args = ap.parse_args()
    payload = build_payload()
    text = render_js(payload)
    if args.check:
        current = OUT_JS.read_text(encoding="utf-8") if OUT_JS.exists() else ""
        if current != text:
            print("js/riesling-finder-data.js is out of sync with data-riesling.json", file=sys.stderr)
            return 1
        print("riesling-finder-data.js in sync")
        return 0
    OUT_JS.write_text(text, encoding="utf-8")
    print(f"Wrote {OUT_JS.relative_to(ROOT)} ({len(payload['venues'])} venues)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
