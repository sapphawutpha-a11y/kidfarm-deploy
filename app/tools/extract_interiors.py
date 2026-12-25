"""Extract all interior_* Base64 images from src/assets/packs/pack*.ts into public/assets/interiors/.

Preserves standardized shop backdrops already in public/assets/interiors/, applies the
Phase 5.0 1px bottom-left seam trim for interior_barn (768x576), and strips outer white
borders on legacy interior_house / interior_coop if extracted.
"""
from __future__ import annotations

import base64
import collections
import io
import json
import re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "src" / "assets" / "packs"
OUT_DIR = ROOT / "public" / "assets" / "interiors"

PACK_ORDER = [
    "pack.ts",
    "pack2.ts",
    "pack3.ts",
    "pack34.ts",
    "pack40.ts",
    "pack42.ts",
    "pack48.ts",
    "pack418.ts",
    "pack420.ts",
    "pack423.ts",
]

STD_SHOPS = {
    "shop",
    "clinic",
    "smithy",
    "restaurant",
    "tent",
    "hut",
    "carpenter",
    "rancher",
}


def parse_pack_json(path: Path) -> dict[str, dict]:
    text = path.read_text(encoding="utf-8")
    m = re.search(r"const\s+data\s*:\s*ArtPackMap\s*=\s*(\{.*\})\s*;", text, re.S)
    if not m:
        return {}
    return json.loads(m.group(1))


def strip_outer_white(img: Image.Image, thr: int = 232, soft: int = 205) -> Image.Image:
    """Flood-fill outer near-white border pixels to transparent (matching artLoader.stripOuterWhite)."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    seen = bytearray(w * h)
    q: collections.deque[tuple[int, int]] = collections.deque()

    def is_bg(r: int, g: int, b: int, a: int) -> bool:
        return a < 16 or (r >= thr and g >= thr and b >= thr)

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if is_bg(r, g, b, a):
                idx = y * w + x
                if not seen[idx]:
                    seen[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, a = px[x, y]
            if is_bg(r, g, b, a):
                idx = y * w + x
                if not seen[idx]:
                    seen[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not seen[idx]:
                    r, g, b, a = px[nx, ny]
                    if is_bg(r, g, b, a):
                        seen[idx] = 1
                        q.append((nx, ny))

    # Feather adjacent soft white edge pixels
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= soft and g >= soft and b >= soft:
                adj = False
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        adj = True
                        break
                if adj:
                    px[x, y] = (r, g, b, min(a, 64))
    return rgba


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    merged: dict[str, tuple[str, str]] = {}
    for fname in PACK_ORDER:
        p = PACKS_DIR / fname
        if not p.exists():
            continue
        data = parse_pack_json(p)
        for k, v in data.items():
            if k.startswith("interior_") and isinstance(v, dict) and v.get("src"):
                merged[k] = (fname, v["src"])

    extracted = []
    skipped = []
    for k, (src_pack, uri) in sorted(merged.items()):
        stem = k[len("interior_"):]
        out_path = OUT_DIR / f"{stem}.webp"
        if stem in STD_SHOPS and out_path.exists():
            skipped.append((k, src_pack, "already standardized in public/assets/interiors"))
            continue
        m = re.match(r"^data:image/[^;]+;base64,(.+)$", uri, re.S)
        if not m:
            skipped.append((k, src_pack, "not a base64 data URI"))
            continue
        raw = base64.b64decode(m.group(1))
        img = Image.open(io.BytesIO(raw)).convert("RGBA")
        if k == "interior_barn":
            w, h = img.size
            img = img.crop((2, 0, max(3, w), max(1, h - 2))).resize((768, 576), Image.Resampling.LANCZOS)
        elif k == "interior_house":
            img = strip_outer_white(img)
        elif k == "interior_coop":
            img = strip_outer_white(img, 224, 195)
        img.save(out_path, format="WEBP", quality=88, method=6)
        extracted.append((k, src_pack, img.size, out_path.stat().st_size))

    print(f"Extracted {len(extracted)} interiors:")
    for k, sp, sz, b in extracted:
        print(f"  {k:24s} <- {sp:12s} {sz[0]}x{sz[1]}  {b/1024:.1f} KB")
    print(f"Skipped {len(skipped)} interiors:")
    for k, sp, why in skipped:
        print(f"  {k:24s} <- {sp:12s} ({why})")


if __name__ == "__main__":
    main()
