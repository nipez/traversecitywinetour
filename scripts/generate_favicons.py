#!/usr/bin/env python3
"""Generate square brand favicons from the wine-glass emblem in logo.svg."""

from __future__ import annotations

import struct
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]

# Brand colors from logo.svg / site CSS
WINE = "#4A0E1B"
GOLD_TOP = "#D4A843"
GOLD_BOT = "#B8892E"
CREAM = "#F5F0E8"

# Emblem geometry from logo.svg (glass + wave only), centered in a square.
# Original glass roughly spans x=5..31, y=2..39 around center x=18.
ICON_SVG = f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:{GOLD_TOP}"/>
      <stop offset="100%" style="stop-color:{GOLD_BOT}"/>
    </linearGradient>
    <clipPath id="bowl">
      <path d="M23,12 C21,19 20,26 22,31 C23,34 25,36 28,37 L31,38 L34,37 C37,36 39,34 40,31 C42,26 41,19 39,12 Z"/>
    </clipPath>
  </defs>
  <rect width="64" height="64" fill="{WINE}"/>
  <!-- Wine glass (scaled/centered from logo.svg emblem) -->
  <path d="M23,12 C21,19 20,26 22,31 C23,34 25,36 28,37 L31,38 L34,37 C37,36 39,34 40,31 C42,26 41,19 39,12 Z"
        fill="none" stroke="url(#g)" stroke-width="2.4" stroke-linejoin="round"/>
  <rect x="20" y="27" width="22" height="12" fill="url(#g)" opacity="0.85" clip-path="url(#bowl)"/>
  <line x1="31" y1="38" x2="31" y2="46" stroke="url(#g)" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M26,46 Q31,44 36,46" stroke="url(#g)" stroke-width="2.4" stroke-linecap="round" fill="none"/>
  <path d="M18,50 C21,46 24,51 27,49 C29,48 30,48 31,48 C32,48 33,48 35,49 C38,51 41,46 44,50"
        fill="none" stroke="url(#g)" stroke-width="1.8" stroke-linecap="round"/>
</svg>
"""


def render_png(svg_path: Path, size: int, out: Path) -> None:
    subprocess.run(
        [
            "rsvg-convert",
            "-w",
            str(size),
            "-h",
            str(size),
            str(svg_path),
            "-o",
            str(out),
        ],
        check=True,
    )
    img = Image.open(out).convert("RGBA")
    if img.size != (size, size):
        img = img.resize((size, size), Image.Resampling.LANCZOS)
        img.save(out, format="PNG")


def png_to_ico_frames(png_paths: list[Path], ico_path: Path) -> None:
    """Write a valid multi-size ICO from PNG frames (keeps PNG-compressed images)."""
    frames: list[tuple[int, int, bytes]] = []
    for p in png_paths:
        img = Image.open(p).convert("RGBA")
        w, h = img.size
        assert w <= 256 and h <= 256
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp_path = Path(tmp.name)
        img.save(tmp_path, format="PNG", optimize=True)
        data = tmp_path.read_bytes()
        tmp_path.unlink(missing_ok=True)
        # ICO width/height bytes use 0 for 256
        frames.append((w % 256, h % 256, data))

    # ICONDIR + ICONDIRENTRY * n + image data
    count = len(frames)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entries = b""
    blobs = b""
    for w, h, data in frames:
        entries += struct.pack(
            "<BBBBHHII",
            w,
            h,
            0,  # color count
            0,  # reserved
            1,  # planes
            32,  # bit count
            len(data),
            offset,
        )
        offset += len(data)
        blobs += data

    ico_path.write_bytes(header + entries + blobs)


def make_preview(out: Path) -> None:
    """Light/dark checkerboard preview of 192 / 48 / 16 icons."""
    sizes = [192, 48, 16]
    gap = 24
    pad = 32
    col_w = 192
    row_h = 192
    width = pad * 2 + col_w * 3 + gap * 2
    height = pad * 2 + row_h * 2 + gap + 40

    canvas = Image.new("RGBA", (width, height), (245, 240, 232, 255))
    # dark bottom half
    for y in range(pad + row_h + gap + 20, height):
        for x in range(width):
            canvas.putpixel((x, y), (26, 18, 20, 255))

    icons = {
        192: Image.open(ROOT / "favicon-192x192.png").convert("RGBA"),
        48: Image.open(ROOT / "favicon-48x48.png").convert("RGBA"),
        16: Image.open(ROOT / "_favicon-16.png").convert("RGBA"),
    }

    labels_y = [pad - 4, pad + row_h + gap + 16]
    backgrounds = ["light", "dark"]
    for row, bg in enumerate(backgrounds):
        for col, size in enumerate(sizes):
            icon = icons[size]
            x = pad + col * (col_w + gap) + (col_w - size) // 2
            y = pad + 20 + row * (row_h + gap + 20) + (row_h - size) // 2
            if bg == "light":
                # subtle tile behind small icons
                tile = Image.new("RGBA", (size + 8, size + 8), (255, 252, 249, 255))
                canvas.paste(tile, (x - 4, y - 4))
            canvas.alpha_composite(icon, (x, y))

    canvas.convert("RGB").save(out, format="PNG", optimize=True)


def main() -> None:
    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        svg_path = td_path / "icon.svg"
        svg_path.write_text(ICON_SVG, encoding="utf-8")

        # Also keep a source icon svg in repo for regeneration? User didn't ask —
        # only the 4 root assets. Keep generation script only.

        render_png(svg_path, 192, ROOT / "favicon-192x192.png")
        render_png(svg_path, 48, ROOT / "favicon-48x48.png")
        render_png(svg_path, 180, ROOT / "apple-touch-icon.png")
        render_png(svg_path, 32, ROOT / "_favicon-32.png")
        render_png(svg_path, 16, ROOT / "_favicon-16.png")

        png_to_ico_frames(
            [
                ROOT / "_favicon-16.png",
                ROOT / "_favicon-32.png",
                ROOT / "favicon-48x48.png",
            ],
            ROOT / "favicon.ico",
        )

        preview_path = Path("/opt/cursor/artifacts/favicon-preview.png")
        preview_path.parent.mkdir(parents=True, exist_ok=True)
        make_preview(preview_path)

        # cleanup temp renders not needed in repo
        for name in ("_favicon-16.png", "_favicon-32.png"):
            (ROOT / name).unlink(missing_ok=True)

    # verify
    for path, expected in (
        (ROOT / "favicon-48x48.png", (48, 48)),
        (ROOT / "favicon-192x192.png", (192, 192)),
        (ROOT / "apple-touch-icon.png", (180, 180)),
    ):
        size = Image.open(path).size
        assert size == expected, f"{path.name}: {size} != {expected}"
        print(f"OK {path.name} {size}")

    ico = (ROOT / "favicon.ico").read_bytes()
    assert ico[:4] == b"\x00\x00\x01\x00", "not a valid ICO"
    count = struct.unpack_from("<H", ico, 4)[0]
    widths = [ico[6 + i * 16] for i in range(count)]
    # 48 is stored as 48; 0 means 256
    assert 48 in widths, f"ICO missing 48px frame, widths={widths}"
    print(f"OK favicon.ico frames={count} widths={widths}")
    print("Preview:", "/opt/cursor/artifacts/favicon-preview.png")


if __name__ == "__main__":
    main()
