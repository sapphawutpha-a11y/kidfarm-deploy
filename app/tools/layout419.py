"""Phase 4.19 interior layout templates for Gemini (and the collision map that will match them).
python tools/layout419.py  ->  docs/layout419/<room>.png + docs/layout419/layouts.json
Coordinates are in tiles from the top-left of the picture. Every picture is 4:3 (1024x768)."""
import json, pathlib
from PIL import Image, ImageDraw, ImageFont
OUT = pathlib.Path(__file__).resolve().parents[1] / 'docs' / 'layout419'; OUT.mkdir(parents=True, exist_ok=True)
FONT = None
for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf']:
    if pathlib.Path(f).exists(): FONT = f
def font(n): return ImageFont.truetype(FONT, n) if FONT else ImageFont.load_default()

# (label, x, y, w, h, kind)  kind: solid | use (solid + interact) | soft (walkable decoration)
L = {
 'coop16': dict(w=18, h=13.5, door=(8, 2), objs=[
   ('NEST BOXES x3', 2, 2, 3, 1.4, 'use'), ('NEST BOXES x3', 6, 2, 3, 1.4, 'use'), ('NEST BOXES x3', 10, 2, 3, 1.4, 'use'),
   ('FEED MILL', 13.4, 1.8, 1.6, 1.6, 'use'), ('INCUBATOR', 15.2, 1.8, 1.6, 1.6, 'use'),
   ('STRAW SHELF', 1, 4.2, 1.2, 3.2, 'solid'), ('SIGN', 1.1, 7.8, 1, 0.9, 'use'),
   ('FEED TROUGH', 6.4, 5.2, 1, 4.8, 'use'), ('WATER', 4.6, 5.0, 1, 1, 'solid'), ('WATER', 11.2, 9.6, 1, 1, 'solid'),
   ('DOOR LEVER', 10.6, 11.2, 0.8, 1, 'use'), ('SACKS', 1.2, 10.6, 2.2, 1.6, 'solid'), ('BARRELS', 14.6, 10.4, 2.2, 1.8, 'solid'),
   ('STRAW SHELF', 15.8, 4.6, 1.2, 3.4, 'solid')]),
 'coop24': dict(w=21.33, h=16, door=(9.67, 2), objs=[
   ('NEST BOXES x4', 2, 2, 4, 1.4, 'use'), ('NEST BOXES x4', 7, 2, 4, 1.4, 'use'), ('NEST BOXES x4', 12, 2, 4, 1.4, 'use'),
   ('FEED MILL', 16.6, 1.8, 1.6, 1.6, 'use'), ('INCUBATOR', 18.4, 1.8, 1.6, 1.6, 'use'),
   ('STRAW SHELF', 1, 4.2, 1.2, 3.6, 'solid'), ('SIGN', 1.1, 8.2, 1, 0.9, 'use'),
   ('FEED TROUGH', 6.2, 5.4, 1, 5.6, 'use'), ('FEED TROUGH', 14.2, 5.4, 1, 5.6, 'use'),
   ('WATER', 4.3, 5.2, 1, 1, 'solid'), ('WATER', 10.2, 12.2, 1, 1, 'solid'), ('WATER', 16.4, 5.2, 1, 1, 'solid'),
   ('DOOR LEVER', 12.6, 13.6, 0.8, 1, 'use'), ('SACKS', 1.2, 13.0, 2.4, 1.8, 'solid'), ('BARRELS', 17.6, 12.8, 2.4, 2, 'solid'),
   ('STRAW SHELF', 19.1, 4.6, 1.2, 3.8, 'solid')]),
 'barn8': dict(w=16, h=12, door=(7, 2), objs=[
   ('HAY BOX', 1.2, 2.4, 1.4, 1.8, 'use'), ('FEED TROUGH (long)', 3, 3.0, 9.2, 0.9, 'use'),
   ('CHEESE PRESS', 12.6, 2.4, 2.2, 1.8, 'use'), ('SPINNING WHEEL', 13.6, 6.4, 1.4, 2.4, 'use'),
   ('DOOR LEVER', 1.2, 9.6, 0.8, 1, 'use'), ('SIGN', 13.9, 9.4, 1, 1, 'use'), ('HAY BALES', 1.2, 5.6, 1.4, 2.4, 'solid')]),
 'house2': dict(w=16, h=12, door=(7, 2), objs=[
   ('STOVE + COUNTER (L-shape)', 1.2, 2.2, 4.2, 1.8, 'use'), ('COUNTER', 1.2, 4.0, 1.4, 1.6, 'use'),
   ('FRIDGE', 5.8, 1.8, 1.1, 2.2, 'use'), ('CHEST', 7.2, 2.8, 1.4, 1.2, 'use'), ('WINDOW (on wall)', 7.2, 0.6, 1.6, 1.4, 'soft'),
   ('WORKBENCH', 9.0, 2.8, 1.8, 1.2, 'use'), ('DIARY TABLE', 11.2, 3.0, 1, 1, 'use'),
   ('BIG BED', 12.6, 2.2, 2.6, 3.4, 'use'), ('CALENDAR (on wall)', 10.2, 0.8, 1, 1, 'soft'),
   ('LOW CABINET', 1.3, 6.4, 1.3, 1.0, 'solid'), ('TV', 1.3, 8.4, 1.3, 1.1, 'use'),
   ('RUG', 6.2, 6.6, 3.6, 2.4, 'soft'), ('EMPTY CORNER (lamp/aquarium)', 12.6, 8.6, 2.6, 1.6, 'soft')]),
}

def draw(name, spec):
    W, H = spec['w'], spec['h']; px = 1024 / W
    im = Image.new('RGB', (1024, 768), (122, 77, 47)); d = ImageDraw.Draw(im)
    # floor area (walls: top 2 tiles, sides 1 tile, bottom 1 tile)
    fl = (1 * px, 2 * px, (W - 1) * px, (H - 1) * px)
    d.rectangle(fl, fill=(205, 165, 112))
    for y in range(int(2 * px), int((H - 1) * px), 18): d.line((fl[0], y, fl[2], y), fill=(184, 140, 90), width=2)   # HORIZONTAL planks
    d.rectangle((1 * px, 0, (W - 1) * px, 2 * px), fill=(156, 98, 62))
    dx, dw = spec['door']; d.rectangle((dx * px, (H - 1) * px, (dx + dw) * px, 768), fill=(240, 220, 170))
    d.text(((dx + dw / 2) * px, (H - 0.5) * px), 'EXIT DOOR', fill=(200, 0, 40), font=font(20), anchor='mm')
    d.text((W * px / 2, 1 * px), 'WALL (not walkable)', fill=(255, 240, 220), font=font(22), anchor='mm')
    col = {'use': (240, 200, 90), 'solid': (150, 150, 160), 'soft': (170, 210, 160)}
    for (lab, x, y, w, h, k) in spec['objs']:
        d.rectangle((x * px, y * px, (x + w) * px, (y + h) * px), fill=col[k], outline=(60, 30, 20), width=3)
        d.text(((x + w / 2) * px, (y + h / 2) * px), lab, fill=(150, 0, 30), font=font(15 if len(lab) > 12 else 18), anchor='mm')
    for i in range(int(W) + 1): d.line((i * px, 0, i * px, 768), fill=(0, 0, 0), width=1)
    for j in range(int(H) + 1): d.line((0, j * px, 1024, j * px), fill=(0, 0, 0), width=1)
    d.text((8, 750), f'{name}: {W} x {H} tiles · yellow = usable object · grey = blocks walking · green = decoration you can walk over', fill=(255, 255, 255), font=font(14))
    im.save(OUT / f'{name}.png')

for k, v in L.items(): draw(k, v)
(OUT / 'layouts.json').write_text(json.dumps(L, indent=1))
print('wrote', [p.name for p in OUT.iterdir()])
