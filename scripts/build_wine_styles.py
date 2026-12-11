#!/usr/bin/env python3
"""Generate js/wine-styles-data.js from data-wineries.json wineStyles fields.

Also rewrites data-wineries.json with ensure_ascii=False so Unicode stays readable.
Run after editing wine style tags/notes:
  python3 scripts/build_wine_styles.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data-wineries.json"
OUT = ROOT / "js" / "wine-styles-data.js"

STYLE_DEFS = [
    {"id": "dry-riesling", "label": "Dry Riesling", "group": "riesling", "short": "Dry Riesling"},
    {"id": "semi-dry-riesling", "label": "Semi-dry Riesling", "group": "riesling", "short": "Semi-dry Riesling"},
    {"id": "sparkling", "label": "Sparkling", "group": "style", "short": "Sparkling"},
    {"id": "rose", "label": "Rosé", "group": "style", "short": "Rosé"},
    {"id": "reds", "label": "Reds", "group": "style", "short": "Reds"},
    {"id": "ice-dessert", "label": "Ice / dessert", "group": "style", "short": "Ice / dessert"},
    {"id": "cider", "label": "Cider", "group": "style", "short": "Cider"},
]

PEN_LABEL = {
    "Old Mission Peninsula": "Old Mission",
    "Leelanau Peninsula": "Leelanau",
    "Old Mission": "Old Mission",
    "Leelanau": "Leelanau",
}


def load_data() -> dict:
    return json.loads(DATA.read_text(encoding="utf-8"))


def by_slug(data: dict) -> dict:
    out = {}
    for w in data.get("wineries", []):
        styles = w.get("wineStyles") or []
        if not styles:
            continue
        out[w["slug"]] = {
            "name": w["name"],
            "peninsula": PEN_LABEL.get(w.get("peninsula") or "", w.get("peninsula") or ""),
            "styles": list(styles),
            "source": w.get("wineStyleSource") or (w.get("website") or ""),
            "notes": w.get("wineStyleNotes") or {},
        }
    return out


def render_js(by: dict) -> str:
    styles_json = json.dumps(STYLE_DEFS, indent=2, ensure_ascii=False)
    by_json = json.dumps(by, indent=2, ensure_ascii=False)
    return f"""/**
 * Wine-style tags for directory/map filters and style landing pages.
 * Generated from data-wineries.json — run: python3 scripts/build_wine_styles.py
 */
(function (global) {{
  var STYLES = {styles_json};
  var BY_SLUG = {by_json};
  var LABEL = {{}};
  STYLES.forEach(function (s) {{ LABEL[s.id] = s.label; }});

  function stylesForSlug(slug) {{
    var row = BY_SLUG[slug];
    return row ? row.styles.slice() : [];
  }}

  function hasStyle(slug, styleId) {{
    return stylesForSlug(slug).indexOf(styleId) >= 0;
  }}

  function matchesFilter(slug, styleId) {{
    if (!styleId || styleId === 'all') return true;
    if (styleId === 'riesling') {{
      return hasStyle(slug, 'dry-riesling') || hasStyle(slug, 'semi-dry-riesling');
    }}
    return hasStyle(slug, styleId);
  }}

  global.TCWT_WINE_STYLE_DEFS = STYLES;
  global.TCWT_WINE_STYLES = BY_SLUG;
  global.TCWT_wineStyleLabel = function (id) {{ return LABEL[id] || id; }};
  global.TCWT_stylesForSlug = stylesForSlug;
  global.TCWT_matchesWineStyle = matchesFilter;
}})(window);
"""


def write_data(data: dict) -> None:
    DATA.write_text(
        json.dumps(data, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def main(argv: list[str]) -> int:
    rewrite = "--rewrite-data" in argv or "--check" not in argv
    data = load_data()
    if "--rewrite-data" in argv:
        write_data(data)
    by = by_slug(data)
    js = render_js(by)
    if "--check" in argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != js:
            print("js/wine-styles-data.js is out of sync with data-wineries.json", file=sys.stderr)
            print("Run: python3 scripts/build_wine_styles.py", file=sys.stderr)
            return 1
        print("wine-styles-data.js in sync")
        return 0
    OUT.write_text(js, encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({len(by)} tagged venues)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
