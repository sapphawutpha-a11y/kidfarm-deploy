#!/usr/bin/env python3
"""Clean opaque white backgrounds & edge halos from Phase 4.36 QA-flagged sprites:
  1. h_cookware  (art_pack42.js): flood-fill opaque near-white exterior & gaps between handles/pans -> alpha 0
  2. p_scaffold  (art_pack42.js): defringe translucent/edge near-white halo pixels around wood scaffold
  3. Writes cleaned data URIs into tools/cleaned_art_overrides.json (consumed by tools/convert_art_packs.mjs).
"""
import base64
import collections
import io
import json
import os
import re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent


def load_pack_object(js_path: Path, var_name: str) -> dict:
    text = js_path.read_text(encoding="utf-8")
    m = re.search(rf"MPG\.{var_name}\s*=\s*(\{{.*?\}})\s*;", text, re.S)
    if not m:
        raise RuntimeError(f"Could not find MPG.{var_name} in {js_path}")
    return json.loads(m.group(1))


def decode_data_uri(uri: str) -> tuple[Image.Image, str]:
    header, b64 = uri.split(",", 1)
    fmt = "PNG" if "png" in header.lower() else "WEBP"
    img = Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGBA")
    return img, fmt


def encode_data_uri(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def is_near_white(r: int, g: int, b: int, a: int, min_lum: int = 230, max_sat: int = 26) -> bool:
    if a < 10:
        return False
    hi = max(r, g, b)
    lo = min(r, g, b)
    return lo >= min_lum and (hi - lo) <= max_sat


def clean_h_cookware(img: Image.Image) -> tuple[Image.Image, dict]:
    w, h = img.size
    px = img.load()
    before_white = sum(
        1 for y in range(h) for x in range(w) if px[x, y][3] >= 200 and is_near_white(*px[x, y], 238, 22)
    )

    # 1. Seed BFS from all transparent/edge pixels to clear exterior connected white
    visited = [[False] * w for _ in range(h)]
    q = collections.deque()

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 20 or x in (0, w - 1) or y in (0, h - 1):
                if a < 20 or is_near_white(r, g, b, a, 215, 34):
                    visited[y][x] = True
                    q.append((x, y))

    # Clear exterior-connected near-white pixels
    while q:
        x, y = q.popleft()
        r, g, b, a = px[x, y]
        if a >= 20 and is_near_white(r, g, b, a, 215, 34):
            px[x, y] = (r, g, b, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                nr, ng, nb, na = px[nx, ny]
                if na < 20 or is_near_white(nr, ng, nb, na, 215, 34):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # 2. Clear enclosed opaque near-white background pockets (between copper pan handles & rack)
    # Copper pans are saturated/warm; pure neutral white pockets >= 15px are background cutouts.
    seen = [[False] * w for _ in range(h)]
    enclosed_cleared = 0
    for y in range(h):
        for x in range(w):
            if seen[y][x]:
                continue
            r, g, b, a = px[x, y]
            if a >= 180 and is_near_white(r, g, b, a, 236, 18):
                comp = []
                cq = collections.deque([(x, y)])
                seen[y][x] = True
                while cq:
                    cx, cy = cq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx]:
                            nr, ng, nb, na = px[nx, ny]
                            if na >= 120 and is_near_white(nr, ng, nb, na, 224, 24):
                                seen[ny][nx] = True
                                cq.append((nx, ny))
                # Any enclosed neutral white region >= 12 px is background trapped between pans/handles
                if len(comp) >= 12:
                    for cx, cy in comp:
                        cr, cg, cb, _ = px[cx, cy]
                        px[cx, cy] = (cr, cg, cb, 0)
                    enclosed_cleared += len(comp)

    # 3. 1px white fringe cleanup adjacent to transparent pixels
    to_fade = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if is_near_white(r, g, b, a, 200, 38):
                if any(
                    0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0
                    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
                ):
                    to_fade.append((x, y))
    for x, y in to_fade:
        r, g, b, a = px[x, y]
        px[x, y] = (r, g, b, 0)

    after_white = sum(
        1 for y in range(h) for x in range(w) if px[x, y][3] >= 200 and is_near_white(*px[x, y], 238, 22)
    )
    return img, {
        "size": [w, h],
        "white_before": before_white,
        "white_after": after_white,
        "enclosed_cleared": enclosed_cleared,
        "fringe_cleared": len(to_fade),
    }


def clean_defringe(img: Image.Image, passes: int = 2) -> tuple[Image.Image, dict]:
    w, h = img.size
    px = img.load()
    total_edge = 0
    white_edge_before = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if any(
                not (0 <= nx < w and 0 <= ny < h) or px[nx, ny][3] < 20
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
            ):
                total_edge += 1
                if is_near_white(r, g, b, a, 205, 36):
                    white_edge_before += 1

    cleared = 0
    for _ in range(passes):
        candidates = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if is_near_white(r, g, b, a, 198, 42):
                    if any(
                        not (0 <= nx < w and 0 <= ny < h) or px[nx, ny][3] < 24
                        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
                    ):
                        candidates.append((x, y))
        for x, y in candidates:
            r, g, b, a = px[x, y]
            px[x, y] = (r, g, b, 0)
            cleared += 1

    # Soften remaining semi-transparent bright fringe pixels by darkening RGB slightly toward outline brown
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if 0 < a < 220 and is_near_white(r, g, b, a, 185, 45):
                px[x, y] = (max(0, r - 60), max(0, g - 75), max(0, b - 80), int(a * 0.45))

    white_edge_after = 0
    total_edge_after = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if any(
                not (0 <= nx < w and 0 <= ny < h) or px[nx, ny][3] < 20
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
            ):
                total_edge_after += 1
                if is_near_white(r, g, b, a, 205, 36):
                    white_edge_after += 1

    return img, {
        "size": [w, h],
        "white_edge_before": white_edge_before,
        "white_edge_pct_before": round(100 * white_edge_before / max(1, total_edge), 2),
        "white_edge_after": white_edge_after,
        "white_edge_pct_after": round(100 * white_edge_after / max(1, total_edge_after), 2),
        "cleared": cleared,
    }


def main():
    p42 = load_pack_object(ROOT / "js/game/art_pack42.js", "ArtPack42")
    overrides = {}
    stats = {}

    if "h_cookware" in p42:
        img, _ = decode_data_uri(p42["h_cookware"]["src"])
        cleaned, st = clean_h_cookware(img)
        overrides["h_cookware"] = {"w": cleaned.width, "h": cleaned.height, "src": encode_data_uri(cleaned)}
        stats["h_cookware"] = st

    if "p_scaffold" in p42:
        img, _ = decode_data_uri(p42["p_scaffold"]["src"])
        cleaned, st = clean_defringe(img, passes=2)
        overrides["p_scaffold"] = {"w": cleaned.width, "h": cleaned.height, "src": encode_data_uri(cleaned)}
        stats["p_scaffold"] = st

    out_path = ROOT / "tools/cleaned_art_overrides.json"
    out_path.write_text(json.dumps(overrides), encoding="utf-8")
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
