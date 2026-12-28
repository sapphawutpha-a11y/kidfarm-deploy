#!/usr/bin/env python3
"""
KidFarm 16-bit Pixel Asset Cleanup & Alpha-Trim Pipeline (Phase 5.5.0).

Features:
- Alpha dust cleanup: forces near-transparent fringe pixels (alpha < 12) to 0
  so sprites never show muddy halos under Nearest-Neighbor / pixelArt rendering.
- Optional Nearest-Neighbor downscale to exact 16-bit grid dimensions.
- Optional Thai Cozy Master Palette quantization (48 hue-shifted colors).
- Supports --audit (read-only report) and --clean-alpha (in-place alpha<12 trim).
"""
import argparse
import os
from pathlib import Path
from PIL import Image

MASTER_PALETTE_HEX = [
    "#241936", "#3a2214", "#4f301e", "#2d4c36", "#13324c", "#4b4c63",
    "#5a351d", "#7d4d2c", "#a66d3f", "#cfa25c", "#e8d4ad", "#fcf4e2",
    "#fffaf0", "#d9b470", "#5e3c24", "#7b5030", "#9c6c44", "#be9161",
    "#e6cb99", "#355c3c", "#52804a", "#7aa65a", "#a8c96b", "#467058",
    "#6c9c56", "#7a3f22", "#b46234", "#d49538", "#f0c456", "#fff0a8",
    "#4e8ec4", "#7bb8de", "#c9e6ef", "#f2a86b", "#6e8c9e", "#4f6d7d",
    "#247496", "#d9f4f2", "#8c2d4c", "#dc5b86", "#f6a8c0", "#cf5248",
    "#e89832", "#6db4ea", "#6ec485", "#f5f2e8", "#643d78", "#b9beca",
]


def build_palette_image() -> Image.Image:
    pal = Image.new("P", (1, 1))
    flat: list[int] = []
    for hx in MASTER_PALETTE_HEX:
        h = hx.lstrip("#")
        flat.extend([int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)])
    flat.extend([0] * (768 - len(flat)))
    pal.putpalette(flat)
    return pal


def clean_alpha_file(path: Path, threshold: int = 12, dry_run: bool = False) -> tuple[int, int]:
    """Trim stray alpha pixels (0 < alpha < threshold) -> 0. Returns (trimmed_px, total_px)."""
    with Image.open(path) as im:
        if "A" not in im.getbands():
            return 0, im.width * im.height
        rgba = im.convert("RGBA")
        px = rgba.load()
        assert px is not None
        trimmed = 0
        w, h = rgba.size
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if 0 < a < threshold:
                    px[x, y] = (0, 0, 0, 0)
                    trimmed += 1
        if trimmed > 0 and not dry_run:
            ext = path.suffix.lower()
            if ext == ".webp":
                import io
                buf_lossy = io.BytesIO()
                rgba.save(buf_lossy, format="WEBP", quality=92, alpha_quality=100, method=5)
                buf_lossless = io.BytesIO()
                rgba.save(buf_lossless, format="WEBP", lossless=True, method=4)
                chosen = buf_lossless.getvalue() if len(buf_lossless.getvalue()) <= len(buf_lossy.getvalue()) else buf_lossy.getvalue()
                path.write_bytes(chosen)
            else:
                rgba.save(path, optimize=True)
        return trimmed, w * h


def main() -> None:
    ap = argparse.ArgumentParser(description="KidFarm 16-bit Pixel Asset Pipeline")
    ap.add_argument("target", help="File or directory to audit/clean")
    ap.add_argument("--audit", action="store_true", help="Report alpha dust without modifying files")
    ap.add_argument("--clean-alpha", action="store_true", help="Clean alpha < threshold pixels in-place")
    ap.add_argument("--threshold", type=int, default=12, help="Alpha dust threshold (default: 12)")
    args = ap.parse_args()

    target = Path(args.target)
    files = [target] if target.is_file() else sorted(
        p for p in target.rglob("*") if p.suffix.lower() in {".png", ".webp"}
    )
    dirty_files = 0
    total_trimmed = 0
    for fp in files:
        trimmed, _ = clean_alpha_file(fp, threshold=args.threshold, dry_run=not args.clean_alpha)
        if trimmed > 0:
            dirty_files += 1
            total_trimmed += trimmed
            if args.audit:
                print(f"  {fp.name}: {trimmed} dust px (alpha < {args.threshold})")
    mode = "CLEANED" if args.clean_alpha else "AUDIT"
    print(f"[{mode}] scanned {len(files)} images | {dirty_files} had alpha<{args.threshold} dust | {total_trimmed} px")


if __name__ == "__main__":
    main()
