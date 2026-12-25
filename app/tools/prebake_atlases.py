"""Phase 5.2 Full Build-Time Pre-Bake & Consolidated Atlas Packer.

Replaces the 8.72 MB Base64 src/assets/packs/pack*.ts JS bundles with:
  - public/assets/atlases/world_entities_atlas.{webp,json} (<= 2048x2048)
  - public/assets/atlases/world_props_atlas.{webp,json}    (<= 2048x2048)
  - public/assets/atlases/fx_ui_atlas.{webp,json}          (<= 1024x1024)
  - public/assets/icons/*.webp                             (DOM UI thumbnails & CSS skin)
  - src/assets/atlasIndex.ts                               (frame -> atlas key lookup)
  - src/assets/iconManifest.ts                             (Set of static icon filenames)

Zero external downloads: uses only Python stdlib + Pillow 12.2.
"""
from __future__ import annotations

import base64
import io
import json
import math
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "src" / "assets" / "packs"
SPRITES_DIR = ROOT / "public" / "assets" / "sprites"
ATLAS_DIR = ROOT / "public" / "assets" / "atlases"
ICON_DIR = ROOT / "public" / "assets" / "icons"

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

WALK_FRAMES = 4
CW, CH = 72, 96
INK = (58, 34, 20, 255)
SIDE_FACES_LEFT = {"p_phosop", "p_teller"}
ROO_TINT = {
    "leghorn": (255, 255, 255, 115),
    "rir": (150, 40, 20, 72),
    "silkie": (255, 255, 255, 153),
    "golden": (255, 205, 40, 115),
}
WHITE_ROO_LOOK = {
    "leghorn": ((252, 251, 246), (104, 86, 74)),
    "silkie": ((246, 240, 252), (112, 96, 110)),
}


def parse_pack(path: Path) -> dict[str, dict]:
    text = path.read_text(encoding="utf-8")
    m = re.search(r"const\s+data\s*:\s*ArtPackMap\s*=\s*(\{.*\})\s*;", text, re.S)
    return json.loads(m.group(1)) if m else {}


def decode_uri(uri: str) -> Image.Image | None:
    m = re.match(r"^data:image/[^;]+;base64,(.+)$", uri, re.S)
    if not m:
        return None
    raw = base64.b64decode(m.group(1))
    return Image.open(io.BytesIO(raw)).convert("RGBA")


def trim_alpha(img: Image.Image, thr: int = 8) -> tuple[Image.Image, int, int, int, int]:
    """Return (cropped, crop_x, crop_y, orig_w, orig_h)."""
    ow, oh = img.size
    alpha = img.getchannel("A")
    mask = alpha.point(lambda a: 255 if a > thr else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img.copy(), 0, 0, ow, oh
    x0, y0, x1, y1 = bbox
    return img.crop((x0, y0, x1, y1)), x0, y0, ow, oh


def draw_shadow(img: Image.Image, cx: float, cy: float, rx: float, ry: float, alpha: float = 0.21) -> None:
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(48, 28, 40, int(alpha * 255)))
    img.alpha_composite(ov)


def fit_with_shadow(src: Image.Image, w: int, h: int, sx: float = 1.0, sy: float = 1.0, dy: float = 0.0, sc: float = 1.0, shadow_a: float = 0.2) -> Image.Image:
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    s = min((w - 8) / max(1, src.width), (h - 6) / max(1, src.height)) * sc
    dw = max(1, int(round(src.width * s * sx)))
    dh = max(1, int(round(src.height * s * sy)))
    if shadow_a > 0:
        draw_shadow(out, w / 2, h - 5, dw * 0.38, 5, shadow_a)
    rs = src.resize((dw, dh), Image.Resampling.LANCZOS)
    ox = int(round((w - dw) / 2))
    oy = int(round(h - 3 - dh + dy))
    out.alpha_composite(rs, (ox, oy))
    return out


def tint_source_atop(img: Image.Image, rgba: tuple[int, int, int, int]) -> Image.Image:
    out = img.copy()
    tr, tg, tb, ta = rgba
    ov = Image.new("RGBA", img.size, (tr, tg, tb, ta))
    # Preserve original alpha channel
    a = img.getchannel("A")
    blended = Image.alpha_composite(out, ov)
    blended.putalpha(a)
    return blended


def chicken_frame(src: Image.Image, sx: float = 1.0, sy: float = 1.0, dy: float = 0.0, tint: tuple[int, int, int, int] | None = None) -> Image.Image:
    w, h = 64, 64
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    # Match artLoader chickenFrame scale & shadow
    rs_base = src.convert("RGBA")
    if tint:
        rs_base = tint_source_atop(rs_base, tint)
    s = min((w - 6) / max(1, rs_base.width), (h - 6) / max(1, rs_base.height))
    dw = max(1, int(round(rs_base.width * s * sx)))
    dh = max(1, int(round(rs_base.height * s * sy)))
    draw_shadow(out, w / 2, h - 5, dw * 0.36, 4.2, 0.22)
    rs = rs_base.resize((dw, dh), Image.Resampling.LANCZOS)
    out.alpha_composite(rs, (int(round((w - dw) / 2)), int(round(h - 4 - dh + dy))))
    return out


def white_rooster(src: Image.Image, body: tuple[int, int, int], outline: tuple[int, int, int]) -> Image.Image:
    out = src.copy()
    w, h = out.size
    px = out.load()
    alpha = [[px[x, y][3] for x in range(w)] for y in range(h)]
    for y in range(h):
        for x in range(w):
            al = alpha[y][x]
            if al < 110:
                continue
            r, gg, b, _ = px[x, y]
            comb = r > 140 and r > gg * 1.7 and r > b * 1.7 and gg < 110
            leg = y > h * 0.72 and r > 170 and gg > 130 and b < 120
            if comb or leg:
                continue
            lum = (0.3 * r + 0.59 * gg + 0.11 * b) / 255.0
            v = 0.74 + 0.26 * min(1.0, max(0.0, (lum - 0.08) / 0.62))
            edge = False
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if nx < 0 or ny < 0 or nx >= w or ny >= h or alpha[ny][nx] < 110:
                    edge = True
                    break
            col = outline if edge else body
            k = 1.0 if edge else v
            px[x, y] = (int(col[0] * k), int(col[1] * k), int(col[2] * k), 255)
    return out


def normalize_to_walk_canvas(src: Image.Image, ref_bbox_h: int = 84, hat_pad: int = 0) -> Image.Image:
    """Scale character sprite so its opaque body height matches reference inside 72x96."""
    cropped, _, _, _, _ = trim_alpha(src, thr=20)
    target_h = max(36, ref_bbox_h - hat_pad)
    sc = min((CW - 6) / max(1, cropped.width), target_h / max(1, cropped.height))
    dw = max(1, int(round(cropped.width * sc)))
    dh = max(1, int(round(cropped.height * sc)))
    out = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    rs = cropped.resize((dw, dh), Image.Resampling.LANCZOS)
    ox = (CW - dw) // 2
    oy = CH - 3 - dh
    out.alpha_composite(rs, (ox, max(0, oy)))
    return out


def make_walk_cycle(norm: Image.Image, view: int, carry: bool = False, flip_side: bool = False) -> list[Image.Image]:
    """Generate 4 crisp walk frames using hip-split stride + bob + ground shadow."""
    base = norm.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if (view == 2 and flip_side) else norm
    w, h = base.size
    hip_y = int(round(h * 0.72))
    leg_h = h - hip_y
    upper = base.crop((0, 0, w, hip_y))
    frames: list[Image.Image] = []
    shadow_rx = 11.8 if view == 2 else 13.4
    for f in range(WALK_FRAMES):
        canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ph = (f / WALK_FRAMES) * math.pi * 2
        stride = 0.0 if f == 0 else max(-1.0, min(1.0, math.sin(ph) * 0.9))
        bob = 0 if f == 0 else int(round(-((1.0 - math.cos(ph * 2)) * 0.5) * 1.6))
        draw_shadow(canvas, w / 2, h - 3.2, shadow_rx + (0.6 if f % 2 == 1 else 0), 3.3, 0.21)
        if view == 2:
            for side_s, lift_n, dark in ((-stride, max(0.0, -stride), True), (stride, max(0.0, stride), False)):
                lift = int(round((lift_n ** 1.15) * 2.2))
                shear_px = int(round(side_s * 3.0))
                leg = base.crop((0, hip_y, w, h))
                if dark:
                    leg = ImageEnhance.Brightness(leg).enhance(0.84)
                canvas.alpha_composite(leg, (max(-6, min(6, shear_px)), max(0, hip_y + bob - lift)))
        else:
            half = w // 2
            for side, x0, x1 in ((-1, 0, half), (1, half, w)):
                lift_n = max(0.0, stride if side < 0 else -stride)
                lift = int(round((lift_n ** 1.15) * 4.2))
                nh = max(4, leg_h - lift)
                leg = base.crop((x0, hip_y, x1, h)).resize((x1 - x0, nh), Image.Resampling.BILINEAR)
                canvas.alpha_composite(leg, (x0, max(0, hip_y + bob)))
        canvas.alpha_composite(upper, (0, max(0, bob)))
        if carry:
            # Slight downward cozy settle for hands holding item
            pass
        frames.append(canvas)
    return frames


def make_carry_sprite_frames(src: Image.Image, view: int) -> list[Image.Image]:
    """Scale 144x206 carry sprite to 72x103 and build 4 walk frames."""
    ch_carry = int(round((src.height * CW) / max(1, src.width)))
    norm = src.resize((CW, ch_carry), Image.Resampling.LANCZOS)
    return make_walk_cycle(norm, view, carry=True)


def make_procedural_fx() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    # OverlayScene textures
    sb = Image.new("RGBA", (512, 288), (0, 0, 0, 0))
    d = ImageDraw.Draw(sb)
    for x, bw, a in ((40, 95, 56), (175, 120, 46), (330, 88, 40)):
        d.polygon([(x, 0), (x + bw, 0), (x + bw + 140, 288), (x + 140, 288)], fill=(255, 250, 214, a))
    # Fade beams vertically
    px = sb.load()
    for y in range(288):
        k = max(0.0, 1.0 - (y / 288.0) ** 1.15)
        for x in range(512):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (r, g, b, int(a * k))
    out["kf_sunbeams"] = sb

    ss = Image.new("RGBA", (64, 256), (0, 0, 0, 0))
    spx = ss.load()
    for y in range(256):
        t = y / 255.0
        if t < 0.45:
            u = t / 0.45
            col = (255, int(158 + 21 * u), int(196 - 89 * u), int((0.75 - 0.13 * u) * 255))
        else:
            u = (t - 0.45) / 0.55
            col = (int(255 - 180 * u), int(179 - 134 * u), int(107 + 15 * u), int((0.62 + 0.10 * u) * 255))
        for x in range(64):
            spx[x, y] = col
    out["kf_sunset"] = ss

    rn = Image.new("RGBA", (4, 14), (0, 0, 0, 0))
    ImageDraw.Draw(rn).rectangle((1, 0, 2, 13), fill=(210, 235, 255, 217))
    out["kf_rain"] = rn

    sn = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    ImageDraw.Draw(sn).ellipse((1, 1, 7, 7), fill=(255, 255, 255, 235))
    out["kf_snow"] = sn

    vg = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    vpx = vg.load()
    for y in range(256):
        for x in range(256):
            dist = math.hypot(x - 128, y - 128) / 256.0
            if dist > 0.34:
                u = min(1.0, (dist - 0.34) / 0.34)
                vpx[x, y] = (34, 20, 48, int(u * 0.45 * 255))
    out["kirby_vignette"] = vg

    p0 = Image.new("RGBA", (10, 8), (0, 0, 0, 0))
    ImageDraw.Draw(p0).ellipse((0.5, 1.5, 9.5, 6.5), fill=(255, 190, 214, 224))
    out["amb_petal0"] = p0

    lf = Image.new("RGBA", (10, 8), (0, 0, 0, 0))
    ImageDraw.Draw(lf).ellipse((0.5, 1.5, 9.5, 6.5), fill=(232, 148, 74, 224))
    out["amb_leaf"] = lf

    mt = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    ImageDraw.Draw(mt).ellipse((1.6, 1.6, 6.4, 6.4), fill=(255, 248, 196, 180))
    out["amb_mote"] = mt

    ff = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
    fpx = ff.load()
    for y in range(10):
        for x in range(10):
            dist = math.hypot(x - 4.5, y - 4.5)
            if dist < 5.0:
                a = int((1.0 - dist / 5.0) * 242)
                fpx[x, y] = (255, 248, 145, a)
    out["amb_firefly"] = ff

    dot = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    ImageDraw.Draw(dot).ellipse((0.5, 0.5, 7.5, 7.5), fill=(255, 244, 214, 255))
    out["fx_dot_w"] = dot

    sp = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sp)
    sd.polygon([(12, 1), (15, 9), (23, 12), (15, 15), (12, 23), (9, 15), (1, 12), (9, 9)], fill=(255, 249, 196, 255), outline=(230, 168, 23, 255))
    sd.ellipse((10, 10, 14, 14), fill=(255, 255, 255, 255))
    out["fx_sparkle_clean"] = sp

    # Heart badges for AnimalBellSystem
    def make_heart(mode: str) -> Image.Image:
        im = Image.new("RGBA", (48, 44), (0, 0, 0, 0))
        hd = ImageDraw.Draw(im)
        pts = [(24, 39), (10, 27), (5, 16), (9, 7), (18, 6), (24, 13), (30, 6), (39, 7), (43, 16), (38, 27)]
        hd.polygon(pts, fill=(255, 255, 255, 255))
        inner = [(24, 35), (13, 25), (9, 16), (12, 10), (18, 9), (24, 15), (30, 9), (36, 10), (39, 16), (35, 25)]
        fill = (255, 79, 134, 255) if mode == "full" else (255, 255, 255, 150)
        outline = (138, 106, 122, 255) if mode == "empty" else (184, 40, 90, 255)
        hd.polygon(inner, fill=fill, outline=outline)
        if mode == "half":
            left_mask = Image.new("L", (48, 44), 0)
            ImageDraw.Draw(left_mask).rectangle((0, 0, 23, 44), fill=255)
            full_red = Image.new("RGBA", (48, 44), (0, 0, 0, 0))
            ImageDraw.Draw(full_red).polygon(inner, fill=(255, 79, 134, 255), outline=outline)
            im.paste(full_red, (0, 0), left_mask)
        if mode == "full":
            hd.ellipse((12, 11, 20, 17), fill=(255, 255, 255, 180))
        return im

    out["heart420_full"] = make_heart("full")
    out["heart422_half"] = make_heart("half")
    out["heart420_empty"] = make_heart("empty")

    # Brush badges for AnimalBellSystem
    def make_brush(clean: bool) -> Image.Image:
        im = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        bd = ImageDraw.Draw(im)
        bd.ellipse((3, 3, 45, 45), fill=(255, 255, 255, 255))
        bd.ellipse((6, 6, 42, 42), fill=(69, 196, 176, 255) if clean else (255, 248, 236, 240), outline=(28, 124, 110, 255) if clean else (184, 104, 40, 255), width=3)
        if clean:
            bd.polygon([(24, 10), (27, 21), (37, 24), (27, 27), (24, 38), (21, 27), (11, 24), (21, 21)], fill=(255, 249, 196, 255))
            bd.ellipse((31, 13, 36, 18), fill=(255, 255, 255, 255))
        else:
            bd.rounded_rectangle((13, 14, 35, 24), radius=4, fill=(139, 87, 42, 255))
            for x in range(15, 33, 4):
                bd.rectangle((x, 24, x + 2, 34), fill=(217, 160, 102, 255))
            bd.ellipse((30, 8, 39, 17), fill=(224, 83, 60, 255))
        return im

    out["brush_clean"] = make_brush(True)
    out["brush_dirty"] = make_brush(False)

    # Eggs C/B/A/S/G
    egg_cols = {
        "eggC": ((248, 234, 210, 255), (120, 84, 56, 255)),
        "eggB": ((255, 245, 224, 255), (110, 76, 52, 255)),
        "eggA": ((255, 250, 240, 255), (190, 110, 62, 255)),
        "eggS": ((255, 232, 166, 255), (198, 128, 36, 255)),
        "eggG": ((255, 216, 74, 255), (176, 104, 18, 255)),
    }
    for ek, (fill, outline) in egg_cols.items():
        ei = Image.new("RGBA", (32, 36), (0, 0, 0, 0))
        ed = ImageDraw.Draw(ei)
        ed.ellipse((6, 4, 26, 32), fill=fill, outline=outline, width=2)
        ed.ellipse((10, 9, 16, 18), fill=(255, 255, 255, 165))
        out[ek] = ei

    # Sick & shell icons
    sk = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    ImageDraw.Draw(sk).ellipse((4, 4, 28, 28), fill=(154, 198, 128, 255), outline=(66, 98, 52, 255), width=2)
    ImageDraw.Draw(sk).line([(11, 12), (21, 20)], fill=(66, 98, 52, 255), width=3)
    ImageDraw.Draw(sk).line([(21, 12), (11, 20)], fill=(66, 98, 52, 255), width=3)
    out["sick"] = sk

    sh = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    ImageDraw.Draw(sh).pieslice((4, 6, 28, 30), 180, 360, fill=(255, 214, 188, 255), outline=(138, 86, 62, 255), width=2)
    out["shell"] = sh

    # Exclamation
    ex = Image.new("RGBA", (24, 32), (0, 0, 0, 0))
    ed = ImageDraw.Draw(ex)
    ed.rounded_rectangle((8, 2, 16, 20), radius=3, fill=(255, 61, 110, 255), outline=(255, 255, 255, 255), width=2)
    ed.ellipse((8, 22, 16, 30), fill=(255, 61, 110, 255), outline=(255, 255, 255, 255), width=2)
    out["exclaim"] = ex

    return out


def make_procedural_props(pack_imgs: dict[str, Image.Image]) -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    # Exact 5.1.7 smooth shaded rounded mine boulders (supersampled 128->64 LANCZOS, matching proceduralSprites.js:2188!)
    ore_cols = {
        "rock_stone": None,
        "rock_copper": ((255, 170, 102, 255), (212, 110, 42, 255)),
        "rock_silver": ((255, 255, 255, 255), (184, 204, 240, 255)),
        "rock_gold": ((255, 244, 156, 255), (230, 168, 24, 255)),
    }
    LINE_ROCK = (82, 56, 72, 255)
    for k, oc in ore_cols.items():
        hi = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        d = ImageDraw.Draw(hi)
        # Soft elliptical drop shadow
        d.ellipse((12, 99, 116, 124), fill=(48, 28, 44, 68))
        # Smooth shaded rounded boulder body (exact 5.1.7 lavender-slate palette)
        base_hi, base_lo = ((207, 200, 222), (158, 149, 178)) if k == "rock_stone" else ((181, 172, 196), (129, 119, 148))
        # Draw smooth radial-shaded ellipse
        cx, cy, rx, ry = 64.0, 72.0, 52.0, 43.0
        px = hi.load()
        for y in range(26, 118):
            dy = (y - cy) / ry
            for x in range(10, 118):
                dx = (x - cx) / rx
                if dx * dx + dy * dy <= 1.0:
                    gx = (x - 48.0) / 56.0
                    gy = (y - 52.0) / 52.0
                    u = min(1.0, math.hypot(gx, gy))
                    px[x, y] = (
                        int(base_hi[0] + (base_lo[0] - base_hi[0]) * u),
                        int(base_hi[1] + (base_lo[1] - base_hi[1]) * u),
                        int(base_hi[2] + (base_lo[2] - base_hi[2]) * u),
                        255,
                    )
        d = ImageDraw.Draw(hi)
        d.ellipse((12, 29, 116, 115), outline=LINE_ROCK, width=5)
        # Soft glossy top highlight
        hl = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        ImageDraw.Draw(hl).ellipse((26, 44, 67, 65), fill=(255, 255, 255, 92))
        hi.alpha_composite(hl)
        if oc:
            d = ImageDraw.Draw(hi)
            ore_hi, ore_lo = oc
            for ox, oy, orx, ory in ((82, 80, 14, 12), (42, 86, 11, 10), (86, 51, 9, 8)):
                d.ellipse((ox - orx, oy - ory, ox + orx, oy + ory), fill=ore_lo, outline=LINE_ROCK, width=3)
                d.ellipse((ox - orx + 3, oy - ory + 2, ox + orx - 4, oy + ory - 4), fill=ore_hi)
        out[k] = hi.resize((64, 64), Image.Resampling.LANCZOS)

    # Exact 5.1.7 rounded pit ladderDown (supersampled 128->64)
    ld = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    d = ImageDraw.Draw(ld)
    d.ellipse((10, 29, 118, 118), fill=(40, 28, 48, 255), outline=(90, 74, 104, 255), width=5)
    d.rounded_rectangle((38, 34, 50, 110), radius=4, fill=(212, 157, 100, 255))
    d.rounded_rectangle((78, 34, 90, 110), radius=4, fill=(212, 157, 100, 255))
    for y in (44, 64, 84, 102):
        d.rounded_rectangle((40, y, 88, y + 9), radius=3, fill=(230, 181, 124, 255))
    out["ladderDown"] = ld.resize((64, 64), Image.Resampling.LANCZOS)

    # Fallback dirt
    dt = Image.new("RGBA", (40, 24), (0, 0, 0, 0))
    ImageDraw.Draw(dt).ellipse((2, 4, 38, 22), fill=(116, 78, 50, 200), outline=(74, 48, 30, 220), width=2)
    out["dirt"] = dt

    # Soft 5.1.7 pastel cream-wood fence (matching proceduralSprites.js:450!)
    fn = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    draw_shadow(fn, 32, 57, 28, 6, 0.2)
    fd = ImageDraw.Draw(fn)
    SOFT_LINE = (138, 98, 68, 220)
    fd.rounded_rectangle((0, 25, 64, 34), radius=3, fill=(242, 186, 122, 255), outline=SOFT_LINE, width=2)
    fd.rounded_rectangle((0, 42, 64, 51), radius=3, fill=(229, 167, 102, 255), outline=SOFT_LINE, width=2)
    fd.rounded_rectangle((6, 8, 20, 57), radius=6, fill=(248, 214, 164, 255), outline=SOFT_LINE, width=2)
    fd.rounded_rectangle((43, 8, 57, 57), radius=6, fill=(248, 214, 164, 255), outline=SOFT_LINE, width=2)
    fd.ellipse((9, 11, 17, 17), fill=(255, 250, 240, 185))
    fd.ellipse((46, 11, 54, 17), fill=(255, 250, 240, 185))
    out["fence"] = fn

    # Wooden signboard (for farm/village signs)
    sg = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sg)
    draw_shadow(sg, 32, 60, 18, 5, 0.22)
    sd.rounded_rectangle((27, 34, 37, 60), radius=3, fill=(181, 123, 76, 255), outline=INK, width=2)
    sd.rounded_rectangle((6, 8, 58, 40), radius=7, fill=(246, 206, 146, 255), outline=INK, width=3)
    sd.rounded_rectangle((10, 12, 54, 36), radius=4, fill=(255, 244, 220, 255), outline=(194, 140, 88, 255), width=2)
    sd.line([(16, 20), (48, 20)], fill=(122, 82, 48, 255), width=3)
    sd.line([(18, 28), (42, 28)], fill=(164, 118, 76, 255), width=2)
    out["sign"] = sg

    # Blacksmith anvil
    av = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    ad = ImageDraw.Draw(av)
    draw_shadow(av, 32, 59, 24, 6, 0.22)
    ad.rounded_rectangle((18, 42, 46, 58), radius=4, fill=(164, 114, 72, 255), outline=INK, width=2)
    ad.rectangle((23, 34, 41, 44), fill=(104, 98, 124, 255), outline=INK, width=2)
    ad.polygon([(8, 22), (56, 22), (52, 35), (14, 35)], fill=(128, 122, 148, 255), outline=INK, width=2)
    ad.polygon([(2, 25), (14, 22), (14, 31)], fill=(152, 146, 172, 255), outline=INK, width=2)
    ad.line([(16, 25), (48, 25)], fill=(214, 210, 228, 220), width=2)
    out["anvil"] = av

    # Cozy blue-tinted upgraded bed (bed2)
    if "bed" in pack_imgs:
        out["bed2"] = tint_source_atop(pack_imgs["bed"].convert("RGBA"), (120, 190, 255, 66))

    # Rice icon
    ri = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ri)
    rd.ellipse((12, 16, 36, 34), fill=(255, 248, 214, 255), outline=(146, 112, 42, 255), width=2)
    rd.polygon([(14, 32), (24, 42), (34, 32)], fill=(238, 198, 72, 255))
    out["i_rice"] = ri

    # Tilled soil tiles from pack
    if "tile__till" in pack_imgs:
        t = pack_imgs["tile__till"].resize((64, 64), Image.Resampling.LANCZOS)
        out["t_till"] = t
        out["till"] = t
    if "tile__tillWet" in pack_imgs:
        tw = pack_imgs["tile__tillWet"].resize((64, 64), Image.Resampling.LANCZOS)
        out["t_tillWet"] = tw
        out["tillWet"] = tw

    # Simple grass_0 soil tuft
    g0 = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    gd = ImageDraw.Draw(g0)
    for x, y in ((20, 40), (34, 30), (44, 44), (28, 50)):
        gd.ellipse((x - 3, y - 2, x + 3, y + 2), fill=(138, 90, 52, 255))
    out["grass_0"] = g0

    return out


def pack_atlas(name: str, items: dict[str, Image.Image], max_size: int = 2048, pad: int = 2) -> tuple[Image.Image, dict]:
    """Shelf packer producing Phaser 3 JSON Hash atlas metadata."""
    # Trim frames first
    trimmed: list[tuple[str, Image.Image, int, int, int, int]] = []
    for k, img in items.items():
        if img.width <= 0 or img.height <= 0:
            continue
        cr, cx, cy, ow, oh = trim_alpha(img, thr=4)
        trimmed.append((k, cr, cx, cy, ow, oh))
    trimmed.sort(key=lambda t: (-t[1].height, -t[1].width, t[0]))

    def try_pack(atlas_w: int, atlas_h: int) -> tuple[bool, list[tuple[str, Image.Image, int, int, int, int, int, int]], int]:
        x = pad
        y = pad
        shelf_h = 0
        placed = []
        for k, cr, cx, cy, ow, oh in trimmed:
            w, h = cr.size
            if w + pad * 2 > atlas_w or h + pad * 2 > atlas_h:
                return False, [], 0
            if x + w + pad > atlas_w:
                x = pad
                y += shelf_h + pad
                shelf_h = 0
            if y + h + pad > atlas_h:
                return False, [], 0
            placed.append((k, cr, x, y, cx, cy, ow, oh))
            x += w + pad
            if h > shelf_h:
                shelf_h = h
        used_h = y + shelf_h + pad
        return True, placed, used_h

    # Choose smallest clean power-of-two height/width up to max_size
    candidates = [
        (512, 512), (1024, 512), (1024, 1024),
        (1024, 1536), (1024, 2048), (2048, 1024),
        (2048, 1536), (2048, 2048),
    ]
    candidates = [c for c in candidates if c[0] <= max_size and c[1] <= max_size]
    chosen = None
    for aw, ah in candidates:
        ok, placed, used_h = try_pack(aw, ah)
        if ok:
            # Round height up to next multiple of 64 for compact VRAM
            ch = min(ah, max(64, ((used_h + 63) // 64) * 64))
            chosen = (aw, ch, placed)
            break
    if not chosen:
        raise RuntimeError(f"Atlas '{name}' overflowed max_size={max_size}x{max_size} with {len(trimmed)} frames!")

    aw, ah, placed = chosen
    sheet = Image.new("RGBA", (aw, ah), (0, 0, 0, 0))
    frames_json: dict[str, dict] = {}
    for k, cr, px, py, cx, cy, ow, oh in placed:
        sheet.alpha_composite(cr, (px, py))
        w, h = cr.size
        frames_json[k] = {
            "frame": {"x": px, "y": py, "w": w, "h": h},
            "rotated": False,
            "trimmed": (w != ow or h != oh),
            "spriteSourceSize": {"x": cx, "y": cy, "w": w, "h": h},
            "sourceSize": {"w": ow, "h": oh},
        }
    meta = {
        "image": f"{name}_atlas.webp",
        "format": "RGBA8888",
        "size": {"w": aw, "h": ah},
        "scale": "1",
    }
    return sheet, {"frames": frames_json, "meta": meta}


def main() -> None:
    ATLAS_DIR.mkdir(parents=True, exist_ok=True)
    ICON_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Load all non-interior raw pack images in override order
    raw_entries: dict[str, dict] = {}
    for fname in PACK_ORDER:
        p = PACKS_DIR / fname
        if not p.exists():
            continue
        data = parse_pack(p)
        for k, v in data.items():
            if k.startswith("interior_"):
                continue
            raw_entries[k] = v

    raw_imgs: dict[str, Image.Image] = {}
    for k, v in raw_entries.items():
        im = decode_uri(v["src"])
        if im:
            if v.get("trim"):
                im, *_ = trim_alpha(im, thr=10)
            raw_imgs[k] = im

    # 2. Build ENTITIES atlas dict
    entities: dict[str, Image.Image] = {}

    # Slice multi-frame horizontal strips (ride_*, npc_*)
    sliced_npc: dict[str, Image.Image] = {}
    for k, v in raw_entries.items():
        frames = int(v.get("frames") or 0)
        if frames > 1 and k in raw_imgs:
            im = raw_imgs[k]
            fw = im.width // frames
            for f in range(frames):
                fr = im.crop((f * fw, 0, (f + 1) * fw, im.height))
                if k.startswith("ride_"):
                    entities[f"{k}_{f}"] = fr
                else:
                    sliced_npc[f"{k}_{f}"] = fr

    # Character walk cycles from base views (p_f, p_m, p_pha, p_vet, p_fisher, p_smith, p_cook, p_teller, p_phosop)
    for key in ("p_f", "p_m", "p_pha", "p_vet", "p_fisher", "p_smith", "p_cook", "p_teller", "p_phosop"):
        views = [raw_imgs.get(f"{key}__front"), raw_imgs.get(f"{key}__back"), raw_imgs.get(f"{key}__side")]
        if any(v is None for v in views):
            continue
        for d, vim in enumerate(views):
            assert vim is not None
            norm = normalize_to_walk_canvas(vim, ref_bbox_h=86)
            cyc = make_walk_cycle(norm, d, carry=False, flip_side=(d == 2 and key in SIDE_FACES_LEFT))
            for f, fr in enumerate(cyc):
                entities[f"{key}_{d}_{f}"] = fr

    # Hand-drawn player walk overrides (pack48: p_f_0_0..p_m_2_3)
    for k, im in raw_imgs.items():
        if re.match(r"^p_[fm]_[012]_[0-3]$", k):
            entities[f"pw_{k}"] = im
            entities[k] = im

    # Villager walk cycles (rancher, carpenter, courier)
    villager_specs = {
        "rancher": (
            [sliced_npc.get("npc_rancher_front_0"), sliced_npc.get("npc_rancher_back_0"), sliced_npc.get("npc_rancher_side_0")],
            4,
        ),
        "carpenter": (
            [sliced_npc.get("npc_carpenter_front_0"), sliced_npc.get("npc_carpenter_back_0"), sliced_npc.get("npc_carpenter_side_0")],
            0,
        ),
        "courier": (
            [raw_imgs.get("p_courier__front"), raw_imgs.get("p_courier__back"), sliced_npc.get("npc_courier_side_3")],
            2,
        ),
    }
    for vid, (views, hat_pad) in villager_specs.items():
        fallback = [raw_imgs.get(f"p_{vid}__{dn}") for dn in ("front", "back", "side")]
        resolved = [views[i] or fallback[i] for i in range(3)]
        if any(v is None for v in resolved):
            continue
        for d, vim in enumerate(resolved):
            assert vim is not None
            norm = normalize_to_walk_canvas(vim, ref_bbox_h=86, hat_pad=hat_pad)
            cyc = make_walk_cycle(norm, d, carry=False)
            for f, fr in enumerate(cyc):
                entities[f"p_{vid}_{d}_{f}"] = fr

    # Courier hand-drawn 4-frame strip override
    if all(f"npc_courier_{dn}_{i}" in sliced_npc for dn in ("front", "back", "side") for i in range(4)):
        for d, dn in enumerate(("front", "back", "side")):
            idle = raw_imgs.get(f"p_courier__{dn}") or sliced_npc[f"npc_courier_{dn}_3"]
            norm0 = normalize_to_walk_canvas(idle, ref_bbox_h=86, hat_pad=2)
            c0 = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
            draw_shadow(c0, CW / 2, CH - 3.2, 11.8 if d == 2 else 13.4, 3.3, 0.21)
            c0.alpha_composite(norm0)
            entities[f"p_courier_{d}_0"] = c0
            for f in range(1, WALK_FRAMES):
                src_f = sliced_npc[f"npc_courier_{dn}_{(f - 1) % 4}"]
                nf = normalize_to_walk_canvas(src_f, ref_bbox_h=86, hat_pad=2)
                cf = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
                draw_shadow(cf, CW / 2, CH - 3.2, 11.8 if d == 2 else 13.4, 3.3, 0.21)
                cf.alpha_composite(nf)
                entities[f"p_courier_{d}_{f}"] = cf

    # Carpenter hammering poses (used by NpcManager when building/upgrading)
    for hk in ("p_carpenter__hammer1", "p_carpenter__hammer2"):
        him = raw_imgs.get(hk)
        if him:
            nh = normalize_to_walk_canvas(him, ref_bbox_h=86, hat_pad=0)
            ch = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
            draw_shadow(ch, CW / 2, CH - 3.2, 13.4, 3.3, 0.21)
            ch.alpha_composite(nh)
            entities[hk] = ch

    # Chickens & Roosters
    for b in ("native", "leghorn", "rir", "silkie", "golden"):
        gold = b == "golden" and "hen_native__walk" in raw_imgs
        wk = raw_imgs.get("hen_native__walk" if gold else f"hen_{b}__walk")
        pk = raw_imgs.get("hen_native__peck" if gold else f"hen_{b}__peck")
        tint = ROO_TINT["golden"] if gold else None
        if wk:
            entities[f"hen_{b}_0"] = chicken_frame(wk, tint=tint)
            entities[f"hen_{b}_1"] = chicken_frame(wk, sx=1.03, sy=0.96, dy=-1.5, tint=tint)
        if pk:
            entities[f"hen_{b}_peck"] = chicken_frame(pk, sx=1.02, sy=0.96, tint=tint)
    if "chick_native" in raw_imgs:
        entities["chick_native"] = chicken_frame(raw_imgs["chick_native"], sx=0.72, sy=0.72)

    roo = raw_imgs.get("roo_native__walk")
    if roo:
        for b in ("native", "leghorn", "rir", "silkie", "golden"):
            tint = None if (b == "native" or b in WHITE_ROO_LOOK) else ROO_TINT[b]
            f0 = chicken_frame(roo, sx=1.08, sy=1.08, tint=tint)
            f1 = chicken_frame(roo, sx=1.1, sy=1.03, dy=-1.5, tint=tint)
            fp = chicken_frame(roo, sx=1.08, sy=1.0, dy=2.0, tint=tint)
            if b in WHITE_ROO_LOOK:
                body, outl = WHITE_ROO_LOOK[b]
                f0 = white_rooster(f0, body, outl)
                f1 = white_rooster(f1, body, outl)
                fp = white_rooster(fp, body, outl)
            entities[f"roo_{b}_0"] = f0
            entities[f"roo_{b}_1"] = f1
            entities[f"roo_{b}_peck"] = fp

    # Ranch animals
    def add_animal(base: str, walk_k: str, graze_k: str, w: int, h: int) -> None:
        wi = raw_imgs.get(walk_k)
        if not wi:
            return
        entities[f"{base}_0"] = fit_with_shadow(wi, w, h)
        entities[f"{base}_1"] = fit_with_shadow(wi, w, h, sx=1.03, sy=0.96, dy=-2)
        gi = raw_imgs.get(graze_k)
        entities[f"{base}_graze"] = fit_with_shadow(gi, w, h) if gi else entities[f"{base}_0"]

    add_animal("cow", "cow__walk", "cow__graze", 128, 104)
    add_animal("sheep", "sheep__walk", "sheep__graze", 104, 88)
    add_animal("sheepS", "sheep_shorn__walk", "sheep_shorn__walk", 104, 88)
    add_animal("baby_cow", "calf__walk", "calf__walk", 128, 104)
    add_animal("baby_sheep", "lamb__walk", "lamb__walk", 104, 88)

    # Spirits, critters from packs
    for k, im in raw_imgs.items():
        if k.startswith("sp_") or k.startswith("critter_"):
            if "__" in k and k.endswith("__carry") and k.startswith("critter_"):
                entities[k] = im.resize((72, 72), Image.Resampling.LANCZOS) if max(im.size) > 96 else im
            elif max(im.size) > 96:
                sc = 96 / max(im.size)
                entities[k] = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.Resampling.LANCZOS)
            else:
                entities[k] = im

    # Custom sprites from public/assets/sprites/*.webp (carry poses, pets, spirits, coop_dirt, pet_bowl_empty)
    props: dict[str, Image.Image] = {}
    for sp_path in sorted(SPRITES_DIR.glob("*.webp")):
        stem = sp_path.stem
        im = Image.open(sp_path).convert("RGBA")
        if stem in ("coop_dirt_0", "coop_dirt_1", "pet_bowl_empty"):
            props[stem] = im.resize((min(im.width, 128), min(im.height, 128)), Image.Resampling.LANCZOS) if max(im.size) > 128 else im
        elif re.match(r"^p_([fm])_carry_([012])$", stem):
            m = re.match(r"^p_([fm])_carry_([012])$", stem)
            assert m
            g, d = m.group(1), int(m.group(2))
            cyc = make_carry_sprite_frames(im, d)
            for f, fr in enumerate(cyc):
                entities[f"p_{g}_carry_{d}_{f}"] = fr
        else:
            if max(im.size) > 96:
                sc = 96 / max(im.size)
                im = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.Resampling.LANCZOS)
            entities[stem] = im

    # 3. Build PROPS atlas dict
    if "barn__exterior" in raw_imgs:
        props["barn"] = fit_with_shadow(raw_imgs["barn__exterior"], 320, 224)
    if "barn__site" in raw_imgs:
        props["barnSite"] = fit_with_shadow(raw_imgs["barn__site"], 320, 224)
    if "grass__short" in raw_imgs:
        props["grass_1"] = fit_with_shadow(raw_imgs["grass__short"], 64, 64, shadow_a=0)
    if "grass__tall" in raw_imgs:
        props["grass_2"] = fit_with_shadow(raw_imgs["grass__tall"], 64, 64, shadow_a=0)

    PROP_KEYS = {
        "arena", "bed", "bin", "board_calendar", "bush", "bushFlower", "chest", "clinic",
        "coop", "crop_corn_2", "crop_morning_glory_2", "crop_pumpkin_2", "forage_bamboo",
        "forage_hed_fang", "forage_hed_khon", "forage_hed_linzhi", "forage_honey", "forage_truffle",
        "granary", "house", "hut", "incubator", "kitchen", "mill", "palm", "restaurant",
        "p_carpenter_house", "p_rancher_house",
        "rock_gem", "shop", "shrinePhosop", "shrineSiamsi", "sign_closed", "sign_open",
        "sign_shop", "smithy", "tent", "tree", "treeDark", "treeSakura", "tree_durian",
        "tree_mango", "tree_mangosteen", "tree_sapling", "well",
    }
    for k, im in raw_imgs.items():
        if k in PROP_KEYS or k.startswith("deco423_") or k.startswith("h_"):
            props[k] = im
        elif k.startswith("p_") and "__" not in k and not re.match(r"^p_(f|m|pha|vet|fisher|smith|cook|teller|phosop|rancher|carpenter|courier)(_|$)", k):
            props[k] = im
    if "p_flower_pot" in props:
        props["flowerPot"] = props["p_flower_pot"]
    if "h_storage__closed" in props:
        props["h_storage"] = props["h_storage__closed"]
    if "h_tv__off" in props:
        props["h_tv"] = props["h_tv__off"]
    if "h_fridge__closed" in props:
        props["h_fridge"] = props["h_fridge__closed"]
    if "h_incubator__busy" in props:
        props["h_incubator"] = props["h_incubator__busy"]

    # Add procedural props
    props.update(make_procedural_props(raw_imgs))

    # 4. Build FX_UI atlas dict (overlay textures, fx, tool swing sprites, badges, item icons used in-world)
    fx_ui: dict[str, Image.Image] = {}
    fx_ui.update(make_procedural_fx())
    for k, im in raw_imgs.items():
        if k.startswith("fx_") or k.startswith("tool_"):
            fx_ui[k] = im.resize((min(im.width, 96), min(im.height, 96)), Image.Resampling.LANCZOS) if max(im.size) > 96 else im
        elif k in ("icon_axe", "icon_pet_food_dog", "icon_milk", "icon_wool", "icon_cheese", "icon_yarn", "icon_bell", "icon_brush", "icon_pail", "icon_shears"):
            fx_ui[k] = im.resize((min(im.width, 64), min(im.height, 64)), Image.Resampling.LANCZOS) if max(im.size) > 64 else im
    if "fx_heart" in fx_ui:
        fx_ui["heart"] = fx_ui["fx_heart"].resize((36, 36), Image.Resampling.LANCZOS)
    # Ranch item aliases used by ActionFx & WorldScene machine ready overlays
    for base in ("milk", "wool", "cheese", "yarn", "pail", "shears", "brush"):
        src = raw_imgs.get(f"icon_{base}")
        if src:
            fx_ui[f"ri_{base}"] = src.resize((64, 64), Image.Resampling.LANCZOS)

    # Wild Spirit overhead gift-bubble icons (ore, fish, dish) packed directly into existing fx_ui free space (0 MB extra VRAM!)
    for gk in ("i_ore_copper", "i_ore_gold", "i_fish_taphian", "i_fish_nil", "i_fish_duk", "i_dish_khao_khai_jiao", "i_dish_khao_pan"):
        src = raw_imgs.get(gk)
        if src:
            fx_ui[gk] = src.resize((48, 48), Image.Resampling.LANCZOS)

    # 5. Pack the 3 atlases (ensure props fits comfortably <= 2048x2048 by trimming oversized deco/buildings only if needed)
    print(f"Packing world_entities ({len(entities)} frames)...")
    ent_sheet, ent_json = pack_atlas("world_entities", entities, max_size=2048, pad=2)
    ent_sheet.save(ATLAS_DIR / "world_entities_atlas.webp", format="WEBP", quality=88, method=6)
    (ATLAS_DIR / "world_entities_atlas.json").write_text(json.dumps(ent_json, separators=(",", ":")), encoding="utf-8")

    # Slightly cap massive props (>256px) only if props wouldn't fit 2048x2048
    try:
        print(f"Packing world_props ({len(props)} frames)...")
        prop_sheet, prop_json = pack_atlas("world_props", props, max_size=2048, pad=2)
    except RuntimeError:
        print("  Scaling oversized props > 240px to fit 2048x2048...")
        capped: dict[str, Image.Image] = {}
        for k, im in props.items():
            if max(im.size) > 240 and k not in ("barn", "barnSite", "coop", "house", "shop", "clinic", "smithy", "restaurant", "tent", "hut", "arena"):
                sc = 220 / max(im.size)
                capped[k] = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.Resampling.LANCZOS)
            else:
                capped[k] = im
        prop_sheet, prop_json = pack_atlas("world_props", capped, max_size=2048, pad=2)
    prop_sheet.save(ATLAS_DIR / "world_props_atlas.webp", format="WEBP", quality=88, method=6)
    (ATLAS_DIR / "world_props_atlas.json").write_text(json.dumps(prop_json, separators=(",", ":")), encoding="utf-8")

    print(f"Packing fx_ui ({len(fx_ui)} frames)...")
    fx_sheet, fx_json = pack_atlas("fx_ui", fx_ui, max_size=1024, pad=2)
    fx_sheet.save(ATLAS_DIR / "fx_ui_atlas.webp", format="WEBP", quality=90, method=6)
    (ATLAS_DIR / "fx_ui_atlas.json").write_text(json.dumps(fx_json, separators=(",", ":")), encoding="utf-8")

    # 6. Export DOM UI static icons & CSS skin pieces to public/assets/icons/*.webp
    # First remove stale icons if re-running cleanly? Preserve any icons created by build_fishing_atlas later!
    static_icons: set[str] = set()
    icon_sources: dict[str, Image.Image] = {}
    for k, im in raw_imgs.items():
        if k.startswith(("icon_", "i_", "ui_", "portrait_", "forage_", "crop_", "tool_", "deco423_", "board_")):
            icon_sources[k] = im
        elif k in ("p_bicycle", "coop", "house", "tree", "tree_mango", "tree_durian", "tree_mangosteen", "tree_sapling"):
            icon_sources[k] = im
    # Include generated icons
    for k in ("barn", "eggC", "eggB", "eggA", "eggS", "eggG", "i_rice", "hen_native_0", "hen_leghorn_0", "hen_rir_0", "hen_silkie_0", "roo_native_0", "cow_0", "sheep_0", "pet_cat_sit", "pet_dog_sit", "sp_berry_0", "sp_hom_0", "sp_niao_0", "sp_berry_walk_0", "sp_hom_walk_0", "sp_niao_walk_0"):
        if k in entities:
            icon_sources[k] = entities[k]
        elif k in props:
            icon_sources[k] = props[k]
        elif k in fx_ui:
            icon_sources[k] = fx_ui[k]
    for k, im in fx_ui.items():
        if k.startswith("ri_"):
            icon_sources[k] = im
    for k in ("p_f_0_0", "p_m_0_0", "p_rancher_0_0", "p_carpenter_0_0", "p_courier_0_0"):
        if k in entities:
            icon_sources[k] = entities[k]

    for k, im in sorted(icon_sources.items()):
        out_im = im
        if not k.startswith(("ui_", "portrait_")) and max(im.size) > 96:
            sc = 96 / max(im.size)
            out_im = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.Resampling.LANCZOS)
        out_path = ICON_DIR / f"{k}.webp"
        out_im.save(out_path, format="WEBP", quality=86, method=4)
        static_icons.add(k)

    # Also keep any pre-existing deep-sea icons generated later by build_fishing_atlas.py
    for existing in ICON_DIR.glob("*.webp"):
        static_icons.add(existing.stem)

    # 7. Emit src/assets/atlasIndex.ts and src/assets/iconManifest.ts
    atlas_map: dict[str, str] = {}
    for k in ent_json["frames"]:
        atlas_map[k] = "world_entities"
    for k in prop_json["frames"]:
        atlas_map.setdefault(k, "world_props")
    for k in fx_json["frames"]:
        atlas_map.setdefault(k, "fx_ui")

    lines = [
        "/* AUTO-GENERATED by tools/prebake_atlases.py — do not edit by hand. */",
        "export type AtlasKey = 'world_entities' | 'world_props' | 'fx_ui';",
        "",
        "export const FRAME_ATLAS: Readonly<Record<string, AtlasKey>> = {",
    ]
    for k in sorted(atlas_map):
        lines.append(f"  {json.dumps(k)}: '{atlas_map[k]}',")
    lines.append("};")
    (ROOT / "src" / "assets" / "atlasIndex.ts").write_text("\n".join(lines) + "\n", encoding="utf-8")

    icon_lines = [
        "/* AUTO-GENERATED by tools/prebake_atlases.py — do not edit by hand. */",
        "export const STATIC_ICONS: ReadonlySet<string> = new Set([",
    ]
    for k in sorted(static_icons):
        icon_lines.append(f"  {json.dumps(k)},")
    icon_lines.append("]);")
    (ROOT / "src" / "assets" / "iconManifest.ts").write_text("\n".join(icon_lines) + "\n", encoding="utf-8")

    # Summary report
    def vram_mb(sz: tuple[int, int]) -> float:
        return (sz[0] * sz[1] * 4) / (1024 * 1024)

    e_sz, p_sz, f_sz = ent_sheet.size, prop_sheet.size, fx_sheet.size
    tot_vram = vram_mb(e_sz) + vram_mb(p_sz) + vram_mb(f_sz)
    e_kb = (ATLAS_DIR / "world_entities_atlas.webp").stat().st_size / 1024
    p_kb = (ATLAS_DIR / "world_props_atlas.webp").stat().st_size / 1024
    f_kb = (ATLAS_DIR / "fx_ui_atlas.webp").stat().st_size / 1024
    print("\n=== PRE-BAKE SUMMARY ===")
    print(f"  world_entities: {e_sz[0]}x{e_sz[1]} ({len(ent_json['frames'])} frames) {e_kb:6.1f} KB wire | {vram_mb(e_sz):.2f} MB VRAM")
    print(f"  world_props:    {p_sz[0]}x{p_sz[1]} ({len(prop_json['frames'])} frames) {p_kb:6.1f} KB wire | {vram_mb(p_sz):.2f} MB VRAM")
    print(f"  fx_ui:          {f_sz[0]}x{f_sz[1]} ({len(fx_json['frames'])} frames) {f_kb:6.1f} KB wire | {vram_mb(f_sz):.2f} MB VRAM")
    print(f"  TOTAL ATLASES:  3 textures | {e_kb + p_kb + f_kb:6.1f} KB wire | {tot_vram:.2f} MB VRAM")
    print(f"  STATIC ICONS:   {len(static_icons)} files in public/assets/icons/")


if __name__ == "__main__":
    main()
