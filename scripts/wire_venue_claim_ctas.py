#!/usr/bin/env python3
"""Add a subtle venue claim/feature CTA to all winery, cidery, and brewery profiles.

Idempotent. Links to /advertise?tier=sponsored&venue=<slug> with prefilled inquiry.
Does not touch titles, meta, or schema.
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

DIRS = [
    (ROOT / "wineries", "winery"),
    (ROOT / "cideries", "cidery"),
    (ROOT / "breweries", "brewery"),
]

# Style/landing pages that are not venue profiles.
EXCLUDE = {"index.html", "riesling.html", "sparkling.html"}

CLAIM_MARK = "<!-- venue-claim-cta:start -->"
CLAIM_END = "<!-- venue-claim-cta:end -->"

STYLE_SNIPPET = """
.venue-claim-cta { max-width:1340px; margin:0 auto 8px; padding:0 40px 40px; }
.venue-claim-cta-inner { padding:18px 22px; border-top:1px solid rgba(74,14,27,0.08); font-size:0.88rem; color:var(--text-light); line-height:1.55; }
.venue-claim-cta-inner a { color:var(--burgundy); font-weight:500; text-decoration:none; border-bottom:1px solid rgba(201,169,110,0.55); }
.venue-claim-cta-inner a:hover { border-bottom-color:var(--burgundy); }
@media (max-width:768px){ .venue-claim-cta { padding:0 20px 32px; } }
"""


def claim_html(slug: str) -> str:
    href = f"/advertise?tier=sponsored&venue={slug}"
    return (
        f"\n{CLAIM_MARK}\n"
        f'<aside class="venue-claim-cta" aria-label="Claim or feature this listing">\n'
        f'  <div class="venue-claim-cta-inner">'
        f"Own or manage this tasting room? "
        f'<a href="{href}">Claim or feature your listing →</a>'
        f"</div>\n"
        f"</aside>\n"
        f"{CLAIM_END}\n"
    )


def ensure_styles(html: str) -> str:
    if ".venue-claim-cta" in html:
        return html
    # Insert before closing </style> of the first large style block.
    m = re.search(r"</style>", html)
    if not m:
        return html
    return html[: m.start()] + STYLE_SNIPPET + html[m.start() :]


def inject_claim(html: str, slug: str) -> str:
    block = claim_html(slug)
    if CLAIM_MARK in html:
        # Refresh existing block
        html = re.sub(
            re.escape(CLAIM_MARK) + r".*?" + re.escape(CLAIM_END),
            block.strip(),
            html,
            count=1,
            flags=re.S,
        )
        return ensure_styles(html)

    # Prefer before newsletter, else before footer, else before leads.js
    anchors = [
        r'(<section class="newsletter")',
        r"(<footer[\s>])",
        r'(<script src="[^"]*js/leads\.js")',
    ]
    for pat in anchors:
        m = re.search(pat, html, re.I)
        if m:
            return ensure_styles(html[: m.start()] + block + html[m.start() :])
    return ensure_styles(html + block)


def main() -> None:
    updated = 0
    for folder, _kind in DIRS:
        if not folder.is_dir():
            continue
        for path in sorted(folder.glob("*.html")):
            if path.name in EXCLUDE:
                continue
            slug = path.stem
            text = path.read_text(encoding="utf-8")
            new = inject_claim(text, slug)
            if new != text:
                path.write_text(new, encoding="utf-8")
                updated += 1
                print(f"claimed {path.relative_to(ROOT)}")
    print(f"done — {updated} pages")


if __name__ == "__main__":
    main()
