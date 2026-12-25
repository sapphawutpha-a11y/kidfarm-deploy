"""Phase 5.2 AI Watercolor 2.5D Deep-Sea Fishing Atlas Builder.

Combines:
  - AI-generated watercolor Thai fishing boat (cleaned & defringed outer-white alpha)
  - AI-generated watercolor 3 island horizon silhouettes (coral_bay, deep_trench, emerald_abyss)
  - AI-generated watercolor 12 deep-sea fish sprites extracted from 3x2 sheets
  - 6 seamless horizontal water ripple bands for Dual-Image Seam-Wrap (zero TileSprite!)
  - Underwater fish shadows, bobber, splash ring, counter-swipe arrows
  - Graceful Pillow fallbacks if any AI source image is absent

Outputs:
  - public/assets/atlases/fishing_25d_atlas.{webp,json}  (<= 1024x1536, <= 6.00 MB VRAM)
  - public/assets/icons/i_fish_<12>.webp, carp_boat.webp, boat_ticket.webp
  - public/assets/icons/moored_boat.webp (used by WorldScene pier moored boat)
  - Updates src/assets/iconManifest.ts with all newly exported icon stems.
"""
from __future__ import annotations

import collections
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path(r"C:\Users\LC270115\.gemini\antigravity\brain\1804d18b-c364-49e8-ad71-60b97b32915d")
BOAT_SRC = ARTIFACT_DIR / "fishing_boat_and_bow_1798164468587.jpg"
ISLAND_SRCS: dict[str, Path] = {
    "coral_bay": ARTIFACT_DIR / "island_coral_bay_1798165164563.jpg",
    "deep_trench": ARTIFACT_DIR / "island_deep_trench_1798165098079.jpg",
    "emerald_abyss": ARTIFACT_DIR / "island_emerald_abyss_1798165393379.jpg",
}
FISH_SHEET_1 = ARTIFACT_DIR / "ocean_fish_spritesheet_1798165293529.jpg"
FISH_SHEET_2 = ARTIFACT_DIR / "deep_sea_legendary_fish_sheet_1798165351160.jpg"
FISH_SHEET_1_ORDER = [
    ("snapper_red",   (232, 92, 82),   (255, 214, 198), (242, 152, 86),  "plump"),
    ("squid_reef",    (238, 168, 182), (255, 232, 238), (212, 112, 138), "squid"),
    ("barracuda",     (142, 178, 198), (232, 244, 250), (76, 108, 132),  "slender"),
    ("grouper_giant", (128, 98, 72),   (212, 186, 148), (88, 66, 48),    "plump"),
    ("mahi",          (98, 206, 142),  (252, 228, 112), (48, 148, 198),  "plump"),
    ("tuna_yellow",   (64, 118, 178),  (228, 240, 250), (246, 206, 56),  "plump"),
]
FISH_SHEET_2_ORDER = [
    ("king_mackerel", (82, 148, 186),  (224, 242, 252), (52, 98, 136),   "slender"),
    ("sailfish",      (56, 106, 186),  (212, 234, 252), (62, 162, 238),  "billfish"),
    ("bluefin",       (38, 72, 146),   (216, 230, 248), (28, 52, 112),   "plump"),
    ("giant_squid",   (186, 54, 72),   (248, 168, 172), (132, 32, 48),   "squid"),
    ("oarfish",       (218, 232, 246), (248, 252, 255), (228, 66, 72),   "oarfish"),
    ("golden_marlin", (242, 194, 58),  (255, 244, 182), (218, 128, 32),  "billfish"),
]
FISH_FLIP_LEFT: set[str] = set()
ATLAS_DIR = ROOT / "public" / "assets" / "atlases"
ICON_DIR = ROOT / "public" / "assets" / "icons"
INK = (58, 34, 20, 255)


def strip_outer_white(
    img: Image.Image,
    thr: int = 232,
    soft: int = 195,
    clear_inner_holes: bool = False,
) -> Image.Image:
    """Remove flat white background via border flood-fill, optional hole clearing, and color decontamination."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    seen = bytearray(w * h)
    q: collections.deque[tuple[int, int]] = collections.deque()

    def is_bg(r: int, g: int, b: int) -> bool:
        return r >= thr and g >= thr and b >= thr and (max(r, g, b) - min(r, g, b)) <= 24

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b):
                i = y * w + x
                if not seen[i]:
                    seen[i] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b):
                i = y * w + x
                if not seen[i]:
                    seen[i] = 1
                    q.append((x, y))
    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                i = ny * w + nx
                if not seen[i]:
                    r, g, b, _ = px[nx, ny]
                    if is_bg(r, g, b):
                        seen[i] = 1
                        q.append((nx, ny))

    if clear_inner_holes:
        hseen = bytearray(w * h)
        for sy in range(1, h - 1):
            for sx in range(1, w - 1):
                si = sy * w + sx
                if hseen[si]:
                    continue
                r, g, b, a = px[sx, sy]
                if a == 0 or r < 242 or g < 242 or b < 242 or (max(r, g, b) - min(r, g, b)) > 12:
                    continue
                comp: list[tuple[int, int]] = []
                hq: collections.deque[tuple[int, int]] = collections.deque([(sx, sy)])
                hseen[si] = 1
                while hq:
                    cx, cy = hq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            ni = ny * w + nx
                            if not hseen[ni]:
                                nr, ng, nb, na = px[nx, ny]
                                if na > 0 and nr >= 242 and ng >= 242 and nb >= 242 and (max(nr, ng, nb) - min(nr, ng, nb)) <= 12:
                                    hseen[ni] = 1
                                    hq.append((nx, ny))
                if len(comp) >= 220:
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)

    # 2-pass white-fringe color decontamination on pixels adjacent to transparency
    for _pass in range(2):
        # Snapshot which opaque pixels border alpha == 0
        border: list[tuple[int, int, int, int, int, int]] = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if r < soft and g < soft and b < soft:
                    continue
                touches_bg = False
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        touches_bg = True
                        break
                if touches_bg:
                    # Estimate distance from pure white (255,255,255)
                    dr, dg, db = 255 - r, 255 - g, 255 - b
                    dist = math.sqrt((dr * dr + dg * dg + db * db) / 3.0)
                    if _pass == 0 and r >= thr and g >= thr and b >= thr and (max(r, g, b) - min(r, g, b)) <= 20:
                        border.append((x, y, 0, 0, 0, 0))
                    elif dist < 96:
                        af = max(0.0, min(1.0, (dist - 8.0) / 88.0))
                        na = int(round(a * af))
                        if na <= 8:
                            border.append((x, y, 0, 0, 0, 0))
                        else:
                            denom = max(af, 0.12)
                            nr = max(0, min(255, int(round((r - 255.0 * (1.0 - af)) / denom))))
                            ng = max(0, min(255, int(round((g - 255.0 * (1.0 - af)) / denom))))
                            nb = max(0, min(255, int(round((b - 255.0 * (1.0 - af)) / denom))))
                            border.append((x, y, nr, ng, nb, na))
        for x, y, nr, ng, nb, na in border:
            px[x, y] = (nr, ng, nb, na)
    return rgba


def extract_grid_sprites(
    img: Image.Image,
    expected_rows: int = 2,
    expected_cols: int = 3,
) -> list[Image.Image]:
    """Extract sprites from a grid sheet using connected components grouped into (row, col) cells."""
    clean = strip_outer_white(img)
    w, h = clean.size
    px = clean.load()
    cell_w = w / expected_cols
    cell_h = h / expected_rows
    min_area = max(12, int(0.002 * cell_w * cell_h))

    visited = bytearray(w * h)
    # Assign each connected component to its nearest (row, col) cell center
    cell_pixels: dict[tuple[int, int], list[tuple[int, int]]] = {
        (r, c): [] for r in range(expected_rows) for c in range(expected_cols)
    }

    for sy in range(h):
        for sx in range(w):
            si = sy * w + sx
            if visited[si] or px[sx, sy][3] <= 16:
                continue
            q: collections.deque[tuple[int, int]] = collections.deque([(sx, sy)])
            visited[si] = 1
            comp: list[tuple[int, int]] = []
            sum_x = 0
            sum_y = 0
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                sum_x += cx
                sum_y += cy
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        ni = ny * w + nx
                        if not visited[ni] and px[nx, ny][3] > 16:
                            visited[ni] = 1
                            q.append((nx, ny))
            if len(comp) < min_area:
                continue
            avg_x = sum_x / len(comp)
            avg_y = sum_y / len(comp)
            col = min(expected_cols - 1, max(0, int(avg_x / cell_w)))
            row = min(expected_rows - 1, max(0, int(avg_y / cell_h)))
            cell_pixels[(row, col)].extend(comp)

    out: list[Image.Image] = []
    for r in range(expected_rows):
        for c in range(expected_cols):
            coords = cell_pixels[(r, c)]
            if not coords:
                raise RuntimeError(f"extract_grid_sprites found empty cell ({r}, {c})!")
            min_x = min(p[0] for p in coords)
            min_y = min(p[1] for p in coords)
            max_x = max(p[0] for p in coords)
            max_y = max(p[1] for p in coords)
            # Include 1px halo of soft semi-transparent edge pixels around component bounds
            pad = 2
            bx0 = max(0, min_x - pad)
            by0 = max(0, min_y - pad)
            bx1 = min(w - 1, max_x + pad)
            by1 = min(h - 1, max_y + pad)
            sp = Image.new("RGBA", (bx1 - bx0 + 1, by1 - by0 + 1), (0, 0, 0, 0))
            spx = sp.load()
            for x, y in coords:
                spx[x - bx0, y - by0] = px[x, y]
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if bx0 <= nx <= bx1 and by0 <= ny <= by1 and px[nx, ny][3] > 0:
                        if spx[nx - bx0, ny - by0][3] == 0:
                            spx[nx - bx0, ny - by0] = px[nx, ny]
            cr, *_ = trim_alpha(sp, thr=4)
            out.append(cr)
    return out


def fit_inside(img: Image.Image, max_w: int, max_h: int) -> Image.Image:
    sc = min(max_w / max(1, img.width), max_h / max(1, img.height))
    nw = max(1, int(round(img.width * sc)))
    nh = max(1, int(round(img.height * sc)))
    return img.resize((nw, nh), Image.Resampling.LANCZOS)


def make_square_icon(img: Image.Image, size: int = 88, pad: int = 2) -> Image.Image:
    fitted = fit_inside(img, size - pad * 2, size - pad * 2)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - fitted.width) // 2
    oy = (size - fitted.height) // 2
    canvas.alpha_composite(fitted, (ox, oy))
    return canvas


def trim_alpha(img: Image.Image, thr: int = 8) -> tuple[Image.Image, int, int, int, int]:
    ow, oh = img.size
    mask = img.getchannel("A").point(lambda a: 255 if a > thr else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img.copy(), 0, 0, ow, oh
    x0, y0, x1, y1 = bbox
    return img.crop((x0, y0, x1, y1)), x0, y0, ow, oh


def make_water_band(w: int, h: int, band_idx: int) -> Image.Image:
    """Create a strictly seamless horizontal water ripple band (periodic over width w)."""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()
    # Gentle translucent highlight sheen at bottom/middle, deeper water near top
    freq1 = 2 + band_idx
    freq2 = 5 + band_idx
    phase = band_idx * 1.13
    for y in range(h):
        vy = y / max(1, h - 1)
        base_a = 175 + int(45 * vy)
        for x in range(w):
            ang1 = (x / w) * math.tau * freq1 + phase
            ang2 = (x / w) * math.tau * freq2 - phase * 0.7
            wave = 0.5 + 0.3 * math.sin(ang1 + vy * 2.2) + 0.2 * math.cos(ang2 - vy * 3.1)
            foam = max(0.0, (wave - 0.76) / 0.24) ** 1.6
            r = int(20 + 55 * vy + 175 * foam)
            g = int(102 + 88 * vy + 145 * foam)
            b = int(138 + 90 * vy + 115 * foam)
            a = min(255, int(base_a + 65 * foam))
            px[x, y] = (min(255, r), min(255, g), min(255, b), a)
    # Periodic horizontal sparkle streaks
    d = ImageDraw.Draw(im)
    for i in range(6 + band_idx * 2):
        cx = int(((i * 97 + band_idx * 41) % w))
        cy = int(h * (0.2 + ((i * 37) % 65) / 100.0))
        rw = 14 + (i % 4) * 8
        for ox in (0, -w, w):
            d.ellipse((cx + ox - rw, cy - 2, cx + ox + rw, cy + 2), fill=(235, 255, 255, 115))
    return im


def make_island_horizon(kind: str) -> Image.Image:
    """Create wide atmospheric island silhouette panorama (512x128)."""
    w, h = 512, 128
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if kind == "coral_bay":
        # Sunny limestone islets + coconut palms + wooden beacon
        d.polygon([(0, h), (35, 86), (92, 54), (155, 68), (210, h)], fill=(122, 184, 152, 235), outline=(72, 116, 98, 220))
        d.polygon([(285, h), (332, 74), (382, 46), (432, 62), (488, 92), (w, h)], fill=(108, 174, 144, 240), outline=(66, 108, 90, 220))
        # Sandy beaches
        d.ellipse((28, 104, 196, 134), fill=(246, 226, 176, 255))
        d.ellipse((298, 104, 492, 134), fill=(246, 226, 176, 255))
        # Palms
        for px, py, sc in ((78, 74, 1.0), (118, 66, 0.85), (366, 58, 1.0), (402, 64, 0.9)):
            d.line([(px, py + 24), (px - 6 * sc, py)], fill=(128, 86, 52, 255), width=3)
            for ang in (-2.5, -1.8, -1.0, -0.4, 0.3):
                d.line([(px - 6 * sc, py), (px - 6 * sc + math.cos(ang) * 16 * sc, py + math.sin(ang) * 10 * sc)], fill=(76, 160, 96, 255), width=3)
        # Small lighthouse/beacon
        d.polygon([(418, 106), (424, 72), (434, 72), (440, 106)], fill=(255, 246, 232, 255), outline=INK)
        d.rectangle((422, 82, 436, 90), fill=(232, 92, 82, 255))
        d.ellipse((424, 64, 434, 73), fill=(255, 228, 118, 255), outline=INK)
    elif kind == "deep_trench":
        # Misty twin peaks + dramatic rocky sea arch
        d.polygon([(0, h), (58, 64), (124, 24), (190, 70), (260, h)], fill=(78, 112, 148, 215))
        d.polygon([(220, h), (305, 52), (370, 18), (445, 58), (w, h)], fill=(64, 96, 132, 235))
        # Sea arch cutout illusion
        d.polygon([(285, h), (305, 76), (348, 68), (380, 92), (398, h)], fill=(52, 78, 108, 250))
        d.pieslice((316, 86, 368, 148), 180, 360, fill=(182, 216, 242, 220))
        # Mist bands
        d.ellipse((60, 74, 250, 98), fill=(214, 234, 248, 110))
        d.ellipse((280, 56, 470, 82), fill=(214, 234, 248, 95))
    else:
        # Legendary emerald abyss jade cliffs + glowing golden shrine spire
        d.polygon([(0, h), (62, 62), (128, 36), (198, 72), (242, h)], fill=(38, 118, 106, 235))
        d.polygon([(232, h), (298, 42), (366, 22), (432, 48), (w, h)], fill=(32, 104, 94, 245))
        # Glowing golden shrine spire
        d.ellipse((340, 12, 392, 64), fill=(255, 228, 112, 92))
        d.polygon([(354, 72), (366, 14), (378, 72)], fill=(248, 206, 84, 255), outline=(112, 74, 24, 255))
        d.rectangle((344, 68, 388, 76), fill=(218, 166, 62, 255), outline=(112, 74, 24, 255))
        # Emerald sparkle motes
        for mx, my in ((90, 52), (150, 62), (308, 44), (420, 48), (466, 72)):
            d.ellipse((mx - 3, my - 3, mx + 3, my + 3), fill=(168, 255, 224, 185))
    return im


def make_fish_sprite(fish_id: str, body: tuple[int, int, int], belly: tuple[int, int, int], fin: tuple[int, int, int], style: str) -> Image.Image:
    """Draw a charming watercolor-ink fish sprite facing right (96x64)."""
    w, h = 96, 64
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if style == "squid":
        # Mantle + tentacles
        d.polygon([(8, 24), (28, 22), (24, 28), (6, 30)], fill=(*fin, 255), outline=INK)
        d.polygon([(8, 36), (28, 34), (24, 40), (6, 44)], fill=(*fin, 255), outline=INK)
        d.polygon([(14, 18), (32, 20), (32, 44), (14, 48)], fill=(*body, 255), outline=INK)
        d.polygon([(28, 16), (88, 32), (28, 48)], fill=(*body, 255), outline=INK)
        d.polygon([(40, 22), (82, 32), (40, 42)], fill=(*belly, 220))
        d.ellipse((27, 25, 35, 33), fill=(255, 255, 255, 255), outline=INK)
        d.ellipse((30, 27, 34, 31), fill=INK)
    elif style == "oarfish":
        # Long flowing ribbon body + red crest
        d.polygon([(14, 30), (32, 16), (56, 42), (76, 20), (88, 30), (74, 40), (54, 52), (28, 34), (8, 44)], fill=(*body, 255), outline=INK)
        d.polygon([(68, 14), (78, 8), (82, 22)], fill=(*fin, 255), outline=INK)
        d.ellipse((74, 23, 81, 30), fill=(255, 255, 255, 255), outline=INK)
        d.ellipse((76, 25, 80, 29), fill=INK)
    elif style == "billfish":
        # Sailfish / Golden Marlin with long bill & tall dorsal sail
        d.polygon([(22, 28), (38, 6), (58, 14), (66, 26)], fill=(*fin, 255), outline=INK)
        d.polygon([(16, 32), (4, 16), (12, 32), (4, 48)], fill=(*fin, 255), outline=INK)
        d.polygon([(14, 32), (52, 20), (94, 30), (74, 34), (52, 44)], fill=(*body, 255), outline=INK)
        d.ellipse((22, 30, 74, 42), fill=(*belly, 210))
        d.ellipse((64, 25, 71, 32), fill=(255, 255, 255, 255), outline=INK)
        d.ellipse((66, 27, 70, 31), fill=INK)
    elif style == "slender":
        # Barracuda / Mackerel
        d.polygon([(16, 32), (4, 20), (10, 32), (4, 44)], fill=(*fin, 255), outline=INK)
        d.polygon([(38, 22), (48, 12), (58, 23)], fill=(*fin, 255), outline=INK)
        d.ellipse((14, 21, 86, 43), fill=(*body, 255), outline=INK, width=2)
        d.ellipse((22, 32, 80, 42), fill=(*belly, 230))
        for sx in (32, 42, 52, 62):
            d.line([(sx, 24), (sx - 4, 34)], fill=(*fin, 180), width=2)
        d.ellipse((69, 25, 77, 33), fill=(255, 255, 255, 255), outline=INK)
        d.ellipse((72, 27, 76, 31), fill=INK)
    else:
        # Classic plump ocean fish (snapper, grouper, mahi, tuna)
        d.polygon([(18, 32), (5, 16), (11, 32), (5, 48)], fill=(*fin, 255), outline=INK)
        d.polygon([(34, 18), (50, 7), (66, 20)], fill=(*fin, 255), outline=INK)
        d.polygon([(36, 46), (48, 56), (58, 44)], fill=(*fin, 255), outline=INK)
        d.ellipse((15, 16, 82, 48), fill=(*body, 255), outline=INK, width=2)
        d.ellipse((24, 31, 76, 46), fill=(*belly, 225))
        d.ellipse((32, 20, 62, 27), fill=(255, 255, 255, 75))
        d.ellipse((63, 24, 72, 33), fill=(255, 255, 255, 255), outline=INK)
        d.ellipse((66, 26, 70, 30), fill=INK)
    return im


def make_boat_ticket_icon() -> Image.Image:
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((6, 16, 58, 48), radius=6, fill=(255, 232, 168, 255), outline=INK, width=3)
    d.ellipse((2, 26, 12, 38), fill=(0, 0, 0, 0))
    d.ellipse((52, 26, 62, 38), fill=(0, 0, 0, 0))
    d.rounded_rectangle((11, 21, 53, 43), radius=4, outline=(196, 124, 52, 255), width=2)
    # Little boat silhouette
    d.polygon([(20, 34), (44, 34), (40, 40), (24, 40)], fill=(72, 138, 186, 255))
    d.polygon([(31, 24), (31, 33), (41, 33)], fill=(255, 252, 240, 255), outline=(72, 138, 186, 255))
    return im


def pack_atlas(name: str, items: dict[str, Image.Image], max_w: int = 1024, max_h: int = 1536, pad: int = 2) -> tuple[Image.Image, dict]:
    trimmed = []
    for k, im in items.items():
        cr, cx, cy, ow, oh = trim_alpha(im, thr=4)
        trimmed.append((k, cr, cx, cy, ow, oh))
    trimmed.sort(key=lambda t: (-t[1].height, -t[1].width, t[0]))
    x, y, sh = pad, pad, 0
    placed = []
    for k, cr, cx, cy, ow, oh in trimmed:
        w, h = cr.size
        if x + w + pad > max_w:
            x = pad
            y += sh + pad
            sh = 0
        if y + h + pad > max_h:
            raise RuntimeError(f"fishing_25d overflowed {max_w}x{max_h} at frame {k} ({w}x{h})!")
        placed.append((k, cr, x, y, cx, cy, ow, oh))
        x += w + pad
        sh = max(sh, h)
    ah = min(max_h, max(64, ((y + sh + pad + 63) // 64) * 64))
    sheet = Image.new("RGBA", (max_w, ah), (0, 0, 0, 0))
    frames = {}
    for k, cr, px, py, cx, cy, ow, oh in placed:
        sheet.alpha_composite(cr, (px, py))
        w, h = cr.size
        frames[k] = {
            "frame": {"x": px, "y": py, "w": w, "h": h},
            "rotated": False,
            "trimmed": (w != ow or h != oh),
            "spriteSourceSize": {"x": cx, "y": cy, "w": w, "h": h},
            "sourceSize": {"w": ow, "h": oh},
        }
    return sheet, {"frames": frames, "meta": {"image": f"{name}_atlas.webp", "format": "RGBA8888", "size": {"w": max_w, "h": ah}, "scale": "1"}}


def main() -> None:
    ATLAS_DIR.mkdir(parents=True, exist_ok=True)
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    items: dict[str, Image.Image] = {}

    # 1. AI-generated Thai wooden fishing boat (cleaned outer white!)
    if BOAT_SRC.exists():
        raw_boat = Image.open(BOAT_SRC)
        clean_boat = strip_outer_white(raw_boat)
        cr, *_ = trim_alpha(clean_boat)
        # Scale boat nicely for 2.5D foreground & icon & world moored pier sprite
        sc_bow = min(300 / max(1, cr.width), 160 / max(1, cr.height))
        items["boat_bow"] = cr.resize((max(1, int(cr.width * sc_bow)), max(1, int(cr.height * sc_bow))), Image.Resampling.LANCZOS)
        sc_icon = min(92 / max(1, cr.width), 92 / max(1, cr.height))
        cr.resize((max(1, int(cr.width * sc_icon)), max(1, int(cr.height * sc_icon))), Image.Resampling.LANCZOS).save(ICON_DIR / "carp_boat.webp", format="WEBP", quality=88, method=6)
        sc_pier = min(140 / max(1, cr.width), 80 / max(1, cr.height))
        pier_boat = cr.resize((max(1, int(cr.width * sc_pier)), max(1, int(cr.height * sc_pier))), Image.Resampling.LANCZOS)
        pier_boat.save(ICON_DIR / "moored_boat.webp", format="WEBP", quality=88, method=6)
        items["moored_boat"] = pier_boat
        print(f"Loaded AI fishing boat: {cr.size} -> bow {items['boat_bow'].size}")
    else:
        print("WARN: AI boat image missing, creating fallback.")
        fb = Image.new("RGBA", (180, 90), (0, 0, 0, 0))
        d = ImageDraw.Draw(fb)
        d.polygon([(12, 46), (168, 46), (146, 80), (34, 80)], fill=(156, 102, 58, 255), outline=INK, width=3)
        items["boat_bow"] = fb
        items["moored_boat"] = fb.resize((120, 60))
        fb.resize((88, 44)).save(ICON_DIR / "carp_boat.webp", format="WEBP", quality=88)
        fb.resize((120, 60)).save(ICON_DIR / "moored_boat.webp", format="WEBP", quality=88)

    # 2. Boat ticket icon
    ticket = make_boat_ticket_icon()
    ticket.save(ICON_DIR / "boat_ticket.webp", format="WEBP", quality=88, method=6)

    # 3. 3 Island horizon silhouettes (AI watercolor preferred, Pillow fallback)
    for island_id in ("coral_bay", "deep_trench", "emerald_abyss"):
        src = ISLAND_SRCS[island_id]
        if src.exists():
            raw_isl = Image.open(src)
            clean_isl = strip_outer_white(raw_isl, clear_inner_holes=(island_id == "deep_trench"))
            cr_isl, *_ = trim_alpha(clean_isl, thr=6)
            scaled_isl = fit_inside(cr_isl, 512, 160)
            items[f"island_{island_id}"] = scaled_isl
            print(f"Loaded AI island {island_id}: {cr_isl.size} -> {scaled_isl.size}")
        else:
            print(f"WARN: AI island {island_id} missing, using fallback.")
            items[f"island_{island_id}"] = make_island_horizon(island_id)

    # 4. 6 seamless horizontal water ripple bands (512x64 each) for Dual-Image Seam-Wrap
    for b in range(6):
        items[f"water_band_{b}"] = make_water_band(512, 64, b)

    # 5. Underwater target shadows (S / M / L)
    for sk, sw, sh in (("shadow_sm", 44, 18), ("shadow_md", 64, 24), ("shadow_lg", 88, 32)):
        si = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        sd = ImageDraw.Draw(si)
        sd.polygon([(sw * 0.16, sh * 0.5), (2, sh * 0.15), (2, sh * 0.85)], fill=(10, 32, 54, 165))
        sd.ellipse((sw * 0.14, sh * 0.12, sw * 0.96, sh * 0.88), fill=(10, 32, 54, 185))
        items[sk] = si

    # 6. Bobber, splash ring, counter-swipe arrows, tension bar BG
    bb = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bb)
    bd.ellipse((4, 4, 20, 20), fill=(255, 76, 102, 255), outline=INK, width=2)
    bd.pieslice((4, 4, 20, 20), 0, 180, fill=(255, 255, 255, 255), outline=INK)
    items["bobber"] = bb

    sr = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    ImageDraw.Draw(sr).ellipse((4, 4, 60, 28), outline=(255, 255, 255, 220), width=3)
    items["splash_ring"] = sr

    al = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    ImageDraw.Draw(al).polygon([(6, 24), (28, 8), (28, 18), (42, 18), (42, 30), (28, 30), (28, 40)], fill=(255, 224, 92, 255), outline=INK, width=2)
    items["arrow_left"] = al
    items["arrow_right"] = al.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

    # 7. 12 deep-sea fish sprites + static icons (AI 3x2 sheets preferred, Pillow fallback)
    for sheet_path, specs in ((FISH_SHEET_1, FISH_SHEET_1_ORDER), (FISH_SHEET_2, FISH_SHEET_2_ORDER)):
        if sheet_path.exists():
            raw_sheet = Image.open(sheet_path)
            extracted = extract_grid_sprites(raw_sheet, expected_rows=2, expected_cols=3)
            for (fid, _body, _belly, _fin, _style), fim_raw in zip(specs, extracted):
                if fid in FISH_FLIP_LEFT:
                    fim_raw = fim_raw.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                fim_atlas = fit_inside(fim_raw, 124, 86)
                items[f"fish_{fid}"] = fim_atlas
                icon_im = make_square_icon(fim_raw, size=88, pad=2)
                icon_im.save(ICON_DIR / f"i_fish_{fid}.webp", format="WEBP", quality=88, method=6)
                print(f"Loaded AI fish {fid}: {fim_raw.size} -> atlas {fim_atlas.size}, icon {icon_im.size}")
        else:
            print(f"WARN: AI fish sheet {sheet_path.name} missing, using fallback.")
            for fid, body, belly, fin, style in specs:
                fim = make_fish_sprite(fid, body, belly, fin, style)
                items[f"fish_{fid}"] = fim
                make_square_icon(fim, size=88, pad=2).save(ICON_DIR / f"i_fish_{fid}.webp", format="WEBP", quality=88, method=6)

    sheet, meta = pack_atlas("fishing_25d", items, max_w=1024, max_h=1536, pad=2)
    sheet.save(ATLAS_DIR / "fishing_25d_atlas.webp", format="WEBP", quality=88, method=6)
    (ATLAS_DIR / "fishing_25d_atlas.json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")

    # Refresh src/assets/iconManifest.ts to include all new deep-sea icons
    stems = sorted(p.stem for p in ICON_DIR.glob("*.webp"))
    icon_lines = [
        "/* AUTO-GENERATED by tools/prebake_atlases.py & build_fishing_atlas.py — do not edit by hand. */",
        "export const STATIC_ICONS: ReadonlySet<string> = new Set([",
    ]
    for s in stems:
        icon_lines.append(f"  {json.dumps(s)},")
    icon_lines.append("]);")
    (ROOT / "src" / "assets" / "iconManifest.ts").write_text("\n".join(icon_lines) + "\n", encoding="utf-8")

    vram_mb = (sheet.width * sheet.height * 4) / (1024 * 1024)
    kb = (ATLAS_DIR / "fishing_25d_atlas.webp").stat().st_size / 1024
    print(f"Built fishing_25d_atlas.webp: {sheet.width}x{sheet.height} ({len(items)} frames, {kb:.1f} KB wire, {vram_mb:.2f} MB VRAM)")
    print(f"Updated iconManifest.ts: {len(stems)} static icons")


if __name__ == "__main__":
    main()
