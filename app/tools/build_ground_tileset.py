"""Phase 5.2 Ground Tileset Pre-Baker (2-Layer TilemapLayer + 2px Edge Extrusion).

Generates public/assets/atlases/world_tileset.webp (1024x1024, 32x32 logical tiles,
margin=2, spacing=4 => 36px stride, 28x28 = 784 tile slots, 4.00 MB VRAM, 0 MB Canvas 2D)
and src/game/world/tilesetIndex.ts mapping tile names -> 0-based tile GIDs.
"""
from __future__ import annotations

import base64
import io
import json
import math
import re
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "src" / "assets" / "packs"
OUT_WEBP = ROOT / "public" / "assets" / "atlases" / "world_tileset.webp"
OUT_TS = ROOT / "src" / "game" / "world" / "tilesetIndex.ts"

TILE_PX = 32
MARGIN = 2
SPACING = 4
STRIDE = TILE_PX + SPACING  # 36px
SHEET_SIZE = 1024
COLS = (SHEET_SIZE - MARGIN * 2 + SPACING) // STRIDE  # 28 cols


def load_pack_tiles() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}
    for fname in ("pack.ts", "pack2.ts"):
        p = PACKS_DIR / fname
        if not p.exists():
            continue
        text = p.read_text(encoding="utf-8")
        m = re.search(r"const\s+data\s*:\s*ArtPackMap\s*=\s*(\{.*\})\s*;", text, re.S)
        if not m:
            continue
        for k, v in json.loads(m.group(1)).items():
            if k.startswith("tile__") and v.get("src"):
                bm = re.match(r"^data:image/[^;]+;base64,(.+)$", v["src"], re.S)
                if bm:
                    out[k[6:]] = Image.open(io.BytesIO(base64.b64decode(bm.group(1)))).convert("RGBA").resize((TILE_PX, TILE_PX), Image.Resampling.LANCZOS)
    return out


def tint_multiply(im: Image.Image, rgb: tuple[int, int, int]) -> Image.Image:
    out = im.copy()
    px = out.load()
    tr, tg, tb = rgb
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            px[x, y] = ((r * tr) // 255, (g * tg) // 255, (b * tb) // 255, a)
    return out


def wash(im: Image.Image, rgba: tuple[int, int, int, int]) -> Image.Image:
    ov = Image.new("RGBA", im.size, rgba)
    return Image.alpha_composite(im.convert("RGBA"), ov)


def make_fallback_base(name: str) -> Image.Image:
    # Supersample 2x (64x64 -> 32x32 LANCZOS) for silky 5.1.7-authentic pastel anti-aliased tiles!
    S = TILE_PX * 2  # 64px (4px per 16px logical world unit)
    im = Image.new("RGBA", (S, S), (43, 33, 64, 255))
    d = ImageDraw.Draw(im)
    LINE = (72, 48, 56, 255)

    def vgrad(c0: tuple[int, int, int], c1: tuple[int, int, int]) -> None:
        px = im.load()
        for y in range(S):
            u = y / max(1, S - 1)
            col = (
                int(c0[0] + (c1[0] - c0[0]) * u),
                int(c0[1] + (c1[1] - c0[1]) * u),
                int(c0[2] + (c1[2] - c0[2]) * u),
                255,
            )
            for x in range(S):
                px[x, y] = col

    if name == "mineFloor":
        # Exact 5.1.7 soft lavender-slate stone floor with organic speckled pebbles
        d.rectangle((0, 0, S - 1, S - 1), fill=(166, 152, 174, 255))
        for i in range(10):
            px_ = int(((i * 37 + 11) % 54) + 5)
            py_ = int(((i * 53 + 7) % 54) + 5)
            d.ellipse((px_ - 3, py_ - 2, px_ + 3, py_ + 2), fill=(140, 126, 150, 255))
        for i in range(6):
            px_ = int(((i * 43 + 19) % 52) + 6)
            py_ = int(((i * 29 + 13) % 52) + 6)
            d.ellipse((px_ - 2, py_ - 2, px_ + 2, py_ + 2), fill=(196, 184, 204, 255))
    elif name == "mineWall":
        # Exact 5.1.7 shaded lavender-purple cave rock with TWO smooth rounded boulders
        vgrad((122, 106, 138), (95, 80, 110))
        d.ellipse((4, 13, 37, 35), fill=(141, 124, 158, 255), outline=(82, 68, 96, 255), width=2)
        d.ellipse((34, 39, 61, 57), fill=(107, 92, 122, 255), outline=(73, 60, 86, 255), width=2)
    elif name == "mineDoor":
        # Exact 5.1.7 arched stone cliff cave entrance + timber frame + warm hanging lantern!
        vgrad((196, 179, 153), (166, 148, 122))
        d.ellipse((7, 12, 57, 72), fill=(46, 32, 54, 255))
        d.rounded_rectangle((4, 7, 14, 64), radius=3, fill=(154, 101, 64, 255), outline=LINE, width=2)
        d.rounded_rectangle((50, 7, 60, 64), radius=3, fill=(154, 101, 64, 255), outline=LINE, width=2)
        d.rounded_rectangle((3, 4, 61, 15), radius=3, fill=(176, 120, 78, 255), outline=LINE, width=2)
        # Warm glowing hanging lantern
        glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse((22, 9, 42, 29), fill=(255, 225, 120, 115))
        im.alpha_composite(glow)
        d = ImageDraw.Draw(im)
        d.ellipse((28, 13, 36, 21), fill=(255, 232, 133, 255), outline=(156, 104, 34, 255), width=2)
    elif name == "stone":
        # Cozy warm sunlit village cobblestone (soft low-contrast painterly flags matching path/grass, seamless edges!)
        d.rectangle((0, 0, S - 1, S - 1), fill=(208, 195, 173, 255))
        # Staggered warm sandstone flagstones wrapping gently without harsh high-contrast waffle grid
        stones = [
            (2, 2, 30, 20, 6, (232, 222, 204, 255)),
            (33, 2, 62, 20, 6, (226, 215, 196, 255)),
            (14, 23, 48, 41, 6, (230, 220, 202, 255)),
            (-16, 23, 11, 41, 6, (223, 212, 193, 255)),
            (51, 23, 80, 41, 6, (223, 212, 193, 255)),
            (2, 44, 26, 62, 6, (225, 214, 194, 255)),
            (29, 44, 62, 62, 6, (233, 224, 206, 255)),
        ]
        for x0, y0, x1, y1, rad, col in stones:
            # Soft warm underside shadow
            d.rounded_rectangle((x0, y0 + 2, x1, y1 + 1), radius=rad, fill=(192, 178, 156, 255))
            # Main warm sandstone face
            d.rounded_rectangle((x0, y0, x1, y1), radius=rad, fill=col, outline=(199, 185, 163, 255), width=2)
            # Gentle sunlit top bevel (opaque soft cream — subtle, never stark white!)
            d.rounded_rectangle((x0 + 4, y0 + 2, x1 - 4, y0 + 5), radius=2, fill=(241, 234, 220, 255))
        # Subtle painterly mineral flecks matching tile__path texture
        for i in range(18):
            fx = (i * 23 + 7) % (S - 4) + 2
            fy = (i * 31 + 11) % (S - 4) + 2
            c = (214, 202, 182, 255) if i % 2 == 0 else (238, 230, 216, 255)
            d.rectangle((fx, fy, fx + 1, fy + 1), fill=c)
    elif name == "ladderUp":
        # Exact 5.1.7 shaded wooden ladder on mine slate floor
        d.rectangle((0, 0, S - 1, S - 1), fill=(139, 124, 146, 255))
        d.rounded_rectangle((15, 0, 23, S - 1), radius=2, fill=(212, 157, 100, 255), outline=LINE, width=2)
        d.rounded_rectangle((41, 0, 49, S - 1), radius=2, fill=(212, 157, 100, 255), outline=LINE, width=2)
        for ry in (8, 23, 38, 53):
            d.rounded_rectangle((17, ry, 47, ry + 6), radius=2, fill=(230, 181, 124, 255), outline=LINE, width=2)
    elif name == "cliff":
        # Exact 5.1.7 warm tan cliff rock with rounded boulders + shadow lip
        vgrad((196, 179, 153), (166, 148, 122))
        d.ellipse((3, 10, 37, 32), fill=(212, 196, 172, 255), outline=(143, 125, 100, 255), width=2)
        d.ellipse((30, 32, 62, 54), fill=(181, 162, 136, 255), outline=(143, 125, 100, 255), width=2)
        d.rectangle((0, 58, S - 1, S - 1), fill=(133, 116, 93, 255))
    elif name == "bridge":
        # Exact 5.1.7 warm vertical planks with top/bottom guardrails
        vgrad((226, 178, 118), (204, 150, 88))
        for bx in range(0, S, 16):
            d.line((bx + 1, 6, bx + 1, S - 6), fill=(168, 116, 64, 255), width=3)
        d.rectangle((0, 0, S - 1, 7), fill=(164, 111, 60, 255))
        d.rectangle((0, S - 7, S - 1, S - 1), fill=(164, 111, 60, 255))
        d.line((0, 7, S - 1, 7), fill=(245, 210, 156, 255), width=2)
    elif name == "pier":
        # Warm cozy cohesive wooden pier planks (uniform across all rows y=32..36!)
        d.rectangle((0, 0, S - 1, S - 1), fill=(214, 164, 108, 255))
        for y in range(10, S, 13):
            d.line((0, y, S - 1, y), fill=(166, 116, 68, 255), width=2)
            d.line((0, y + 2, S - 1, y + 2), fill=(234, 192, 138, 255), width=2)
        for nx in (8, 54):
            for ny in (14, 40):
                d.rectangle((nx, ny, nx + 2, ny + 2), fill=(124, 82, 46, 255))
    elif name == "pierEdgeL":
        im = make_fallback_base("pier").resize((S, S), Image.Resampling.LANCZOS)
        dd = ImageDraw.Draw(im)
        dd.rectangle((0, 0, 5, S - 1), fill=(156, 106, 60, 255))
        dd.line((6, 0, 6, S - 1), fill=(236, 196, 146, 255), width=2)
    elif name == "pierEdgeR":
        im = make_fallback_base("pier").resize((S, S), Image.Resampling.LANCZOS)
        dd = ImageDraw.Draw(im)
        dd.rectangle((S - 6, 0, S - 1, S - 1), fill=(156, 106, 60, 255))
        dd.line((S - 7, 0, S - 7, S - 1), fill=(236, 196, 146, 255), width=2)
    elif name == "pierEnd":
        im = make_fallback_base("pier").resize((S, S), Image.Resampling.LANCZOS)
        dd = ImageDraw.Draw(im)
        dd.rectangle((0, 54, S - 1, S - 1), fill=(140, 94, 52, 255))
        dd.ellipse((6, 46, 18, 58), fill=(176, 124, 74, 255), outline=(104, 68, 38, 255), width=2)
        dd.ellipse((46, 46, 58, 58), fill=(176, 124, 74, 255), outline=(104, 68, 38, 255), width=2)
    elif name == "path":
        d.rectangle((0, 0, S - 1, S - 1), fill=(242, 215, 164, 255))
    elif name in ("grass0", "grass1"):
        d.rectangle((0, 0, S - 1, S - 1), fill=(152, 212, 123, 255))
    elif name in ("fgrass0", "fgrass1"):
        d.rectangle((0, 0, S - 1, S - 1), fill=(126, 196, 140, 255))
    elif name == "soil":
        d.rectangle((0, 0, S - 1, S - 1), fill=(184, 134, 88, 255))
    elif name == "sand":
        d.rectangle((0, 0, S - 1, S - 1), fill=(244, 224, 168, 255))
    elif name in ("pond", "river", "sea"):
        d.rectangle((0, 0, S - 1, S - 1), fill=(76, 190, 210, 255))
    return im.resize((TILE_PX, TILE_PX), Image.Resampling.LANCZOS)


def place_extruded(sheet: Image.Image, idx: int, tile: Image.Image) -> None:
    col = idx % COLS
    row = idx // COLS
    ox = MARGIN + col * STRIDE
    oy = MARGIN + row * STRIDE
    # Center tile
    sheet.paste(tile, (ox, oy))
    # 2px edge extrusion to kill linear-filter tile seams
    top = tile.crop((0, 0, TILE_PX, 1)).resize((TILE_PX, MARGIN))
    bot = tile.crop((0, TILE_PX - 1, TILE_PX, TILE_PX)).resize((TILE_PX, MARGIN))
    left = tile.crop((0, 0, 1, TILE_PX)).resize((MARGIN, TILE_PX))
    right = tile.crop((TILE_PX - 1, 0, TILE_PX, TILE_PX)).resize((MARGIN, TILE_PX))
    sheet.paste(top, (ox, oy - MARGIN))
    sheet.paste(bot, (ox, oy + TILE_PX))
    sheet.paste(left, (ox - MARGIN, oy))
    sheet.paste(right, (ox + TILE_PX, oy))
    # Corners
    for cx, cy, sx, sy in (
        (ox - MARGIN, oy - MARGIN, 0, 0),
        (ox + TILE_PX, oy - MARGIN, TILE_PX - 1, 0),
        (ox - MARGIN, oy + TILE_PX, 0, TILE_PX - 1),
        (ox + TILE_PX, oy + TILE_PX, TILE_PX - 1, TILE_PX - 1),
    ):
        px = tile.getpixel((sx, sy))
        sheet.paste(Image.new("RGBA", (MARGIN, MARGIN), px), (cx, cy))


def make_detail_tiles() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    def blank() -> Image.Image:
        return Image.new("RGBA", (TILE_PX, TILE_PX), (0, 0, 0, 0))

    # Grass tufts per season
    tuft_cols = {
        "tuft_s0": (70, 171, 114, 255),
        "tuft_s1": (70, 171, 114, 255),
        "tuft_s2": (196, 131, 50, 255),
        "tuft_s3": (184, 212, 232, 255),
    }
    for k, col in tuft_cols.items():
        im = blank()
        d = ImageDraw.Draw(im)
        d.line([(16, 25), (12, 18)], fill=col, width=2)
        d.line([(17, 25), (17, 16)], fill=col, width=2)
        d.line([(19, 25), (23, 18)], fill=col, width=2)
        out[k] = im

    # 5-petal wildflowers per season
    palettes = {
        0: [(255, 255, 255), (255, 183, 213), (255, 230, 122), (184, 232, 255)],
        1: [(255, 223, 77), (255, 138, 180), (255, 255, 255), (126, 226, 255)],
        2: [(230, 138, 62), (217, 91, 56), (242, 189, 78), (201, 111, 50)],
    }
    for s, cols in palettes.items():
        for i, rgb in enumerate(cols):
            im = blank()
            d = ImageDraw.Draw(im)
            fx, fy = 16, 16
            d.ellipse((fx - 5, fy + 1, fx + 5, fy + 5), fill=(62, 118, 74, 56))
            for a_i in range(5):
                ang = a_i * (math.pi * 2 / 5) + i * 0.4
                px = fx + math.cos(ang) * 3.5
                py = fy + math.sin(ang) * 3.5
                d.ellipse((px - 2.3, py - 2.3, px + 2.3, py + 2.3), fill=(*rgb, 255))
            d.ellipse((fx - 1.8, fy - 1.8, fx + 1.8, fy + 1.8), fill=(255, 216, 74, 255))
            out[f"flower_s{s}_{i}"] = im

    # Winter snow drift
    sn = blank()
    ImageDraw.Draw(sn).ellipse((8, 13, 24, 21), fill=(255, 255, 255, 185))
    out["snow_drift"] = sn

    # Path & stone pebbles
    pb = blank()
    ImageDraw.Draw(pb).ellipse((10, 12, 20, 18), fill=(240, 184, 140, 82))
    out["pebble_path"] = pb
    ps = blank()
    ImageDraw.Draw(ps).ellipse((10, 12, 22, 20), fill=(255, 230, 245, 68))
    out["pebble_stone"] = ps

    # Grass-to-path organic fringes (U/D/L/R)
    for side in ("U", "D", "L", "R"):
        im = blank()
        d = ImageDraw.Draw(im)
        for i in range(4):
            off = (i + 0.5) * (TILE_PX / 4)
            c = (146, 214, 134, 178) if i % 2 == 0 else (116, 196, 118, 186)
            if side == "U":
                d.ellipse((off - 3.6, -1.5, off + 3.6, 3.2), fill=c)
            elif side == "D":
                d.ellipse((off - 3.6, 28.8, off + 3.6, 33.5), fill=c)
            elif side == "L":
                d.ellipse((-1.5, off - 3.6, 3.2, off + 3.6), fill=c)
            else:
                d.ellipse((28.8, off - 3.6, 33.5, off + 3.6), fill=c)
        out[f"fringe_{side}"] = im

    # Water shoreline banks & scalloped white foam (U/D/L/R)
    bank_col = (244, 220, 158, 255)
    shelf_col = (152, 250, 236, 158)
    foam_col = (255, 255, 255, 225)
    for side in ("U", "D", "L", "R"):
        im = blank()
        d = ImageDraw.Draw(im)
        if side == "U":
            d.rectangle((0, 3, 31, 11), fill=shelf_col)
            for i in range(4):
                ox = (i + 0.5) * 8
                d.ellipse((ox - 5, -2, ox + 5, 5), fill=bank_col)
                d.ellipse((ox - 4, 5, ox + 4, 9), fill=foam_col)
        elif side == "D":
            d.rectangle((0, 20, 31, 28), fill=shelf_col)
            for i in range(4):
                ox = (i + 0.5) * 8
                d.ellipse((ox - 5, 27, ox + 5, 34), fill=bank_col)
                d.ellipse((ox - 4, 22, ox + 4, 26), fill=foam_col)
        elif side == "L":
            d.rectangle((3, 0, 11, 31), fill=shelf_col)
            for i in range(4):
                oy = (i + 0.5) * 8
                d.ellipse((-2, oy - 5, 5, oy + 5), fill=bank_col)
                d.ellipse((5, oy - 4, 9, oy + 4), fill=foam_col)
        else:
            d.rectangle((20, 0, 28, 31), fill=shelf_col)
            for i in range(4):
                oy = (i + 0.5) * 8
                d.ellipse((27, oy - 5, 34, oy + 5), fill=bank_col)
                d.ellipse((22, oy - 4, 26, oy + 4), fill=foam_col)
        out[f"bank_{side}"] = im

    # Water caustic shimmer
    cs = blank()
    ImageDraw.Draw(cs).ellipse((7, 13, 25, 19), fill=(232, 255, 255, 148))
    out["water_caustic"] = cs

    # Lily pad + pink lotus
    lp = blank()
    d = ImageDraw.Draw(lp)
    d.ellipse((8, 12, 24, 25), fill=(26, 118, 126, 72))
    d.pieslice((8, 9, 24, 23), 20, 345, fill=(92, 214, 130, 255), outline=(59, 156, 94, 255))
    d.ellipse((11, 11, 17, 15), fill=(158, 245, 174, 255))
    out["lily_pad"] = lp

    lot = lp.copy()
    ld = ImageDraw.Draw(lot)
    for idx in range(6):
        ang = idx * (math.pi / 3)
        px = 16 + math.cos(ang) * 4.2
        py = 14 + math.sin(ang) * 2.8
        col = (255, 158, 196, 255) if idx % 2 == 0 else (255, 208, 228, 255)
        ld.ellipse((px - 3, py - 2, px + 3, py + 2), fill=col)
    ld.ellipse((14, 12, 18, 16), fill=(255, 230, 122, 255))
    out["lily_lotus"] = lot

    # Village north terrace retaining wall & 3-step stone staircase
    wall = blank()
    wd = ImageDraw.Draw(wall)
    wd.rectangle((0, 6, 31, 27), fill=(168, 145, 121, 255))
    wd.rectangle((0, 0, 31, 9), fill=(231, 216, 190, 255))
    wd.rectangle((0, 9, 31, 12), fill=(111, 89, 70, 255))
    wd.rectangle((2, 15, 14, 24), outline=(72, 50, 36, 92))
    wd.rectangle((16, 15, 29, 24), outline=(72, 50, 36, 92))
    wd.rectangle((0, 27, 31, 31), fill=(46, 26, 48, 56))
    out["terrace_wall"] = wall

    stair = blank()
    sd = ImageDraw.Draw(stair)
    for st in range(3):
        sy = st * 10
        sd.rectangle((2, sy, 29, sy + 6), fill=(239, 226, 201, 255))
        sd.rectangle((2, sy + 6, 29, sy + 10), fill=(156, 131, 105, 255))
    sd.rectangle((0, 0, 3, 31), fill=(126, 101, 80, 255))
    sd.rectangle((28, 0, 31, 31), fill=(126, 101, 80, 255))
    out["terrace_stair"] = stair

    # Well stone collar
    wc = blank()
    ImageDraw.Draw(wc).ellipse((3, 12, 29, 28), fill=(186, 162, 134, 72))
    out["well_collar"] = wc

    # AO drop shadow below cliff/wall
    ao = blank()
    apx = ao.load()
    for y in range(14):
        a = int((1.0 - y / 14.0) * 0.28 * 255)
        for x in range(TILE_PX):
            apx[x, y] = (46, 26, 48, a)
    out["ao_top"] = ao

    return out


def main() -> None:
    OUT_WEBP.parent.mkdir(parents=True, exist_ok=True)
    raw = load_pack_tiles()
    sheet = Image.new("RGBA", (SHEET_SIZE, SHEET_SIZE), (0, 0, 0, 0))
    gid_map: dict[str, int] = {}
    idx = 0

    def add(name: str, im: Image.Image) -> None:
        nonlocal idx
        gid_map[name] = idx
        place_extruded(sheet, idx, im)
        idx += 1

    # Base terrain tiles
    base_map = {
        "grass0": raw.get("grass") or make_fallback_base("grass0"),
        "grass1": raw.get("grass") or make_fallback_base("grass1"),
        "fgrass0": tint_multiply(raw["grass"], (200, 225, 205)) if "grass" in raw else make_fallback_base("fgrass0"),
        "fgrass1": tint_multiply(raw["grass"], (200, 225, 205)) if "grass" in raw else make_fallback_base("fgrass1"),
        "path": raw.get("path") or make_fallback_base("path"),
        "soil": raw.get("dirt") or make_fallback_base("soil"),
        "sand": raw.get("sand") or make_fallback_base("sand"),
        "pond": raw.get("pond") or make_fallback_base("pond"),
        "river": raw.get("water") or make_fallback_base("river"),
        "sea": raw.get("water") or make_fallback_base("sea"),
        "stone": make_fallback_base("stone"),
        "bridge": make_fallback_base("bridge"),
        "pier": make_fallback_base("pier"),
        "pierEdgeL": make_fallback_base("pierEdgeL"),
        "pierEdgeR": make_fallback_base("pierEdgeR"),
        "pierEnd": make_fallback_base("pierEnd"),
        "cliff": make_fallback_base("cliff"),
        "mineDoor": make_fallback_base("mineDoor"),
        "mineFloor": make_fallback_base("mineFloor"),
        "mineWall": make_fallback_base("mineWall"),
        "ladderUp": make_fallback_base("ladderUp"),
        "void": make_fallback_base("void"),
    }

    # Seasonal variants (0=Spring, 1=Summer, 2=Fall, 3=Winter)
    season_grass_wash = {
        0: None,
        1: (255, 224, 96, 23),
        2: (218, 138, 52, 72),
        3: (232, 244, 255, 158),
    }
    for name, base_im in base_map.items():
        add(name, base_im)
        for s in (1, 2, 3):
            if name in ("grass0", "grass1", "fgrass0", "fgrass1"):
                w_col = season_grass_wash[s]
                add(f"{name}_s{s}", wash(base_im, w_col) if w_col else base_im)
            elif s == 3 and name in ("path", "stone", "soil"):
                add(f"{name}_s3", wash(base_im, (225, 240, 255, 62)))
            elif s == 3 and name in ("pond", "river", "sea"):
                add(f"{name}_s3", wash(base_im, (205, 232, 255, 56)))

    # Detail overlay tiles
    for k, im in make_detail_tiles().items():
        add(k, im)

    sheet.save(OUT_WEBP, format="WEBP", quality=90, method=6)

    ts_lines = [
        "/* AUTO-GENERATED by tools/build_ground_tileset.py — do not edit by hand. */",
        f"export const TILESET_TILE_PX = {TILE_PX};",
        f"export const TILESET_MARGIN = {MARGIN};",
        f"export const TILESET_SPACING = {SPACING};",
        "export const TILE_GID: Readonly<Record<string, number>> = {",
    ]
    for k, gid in gid_map.items():
        ts_lines.append(f"  {json.dumps(k)}: {gid},")
    ts_lines.append("};")
    OUT_TS.write_text("\n".join(ts_lines) + "\n", encoding="utf-8")

    kb = OUT_WEBP.stat().st_size / 1024
    print(f"Built world_tileset.webp: {SHEET_SIZE}x{SHEET_SIZE} ({idx} tiles, {kb:.1f} KB wire, 4.00 MB VRAM)")


if __name__ == "__main__":
    main()
