/* Ranch procedural placeholders + Gemini art pack40 overrides.
 * Includes clean 1px bottom-left edge trim on interior_barn (Low #11) and { willReadFrequently: true }. */
import { RanchArtGemini, SpriteCanvases } from './artRegistry';
import { loadImg } from './artLoader';
import type { LoadedArtPacks } from './packs';

const INK = '#3a2214';

function cv(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

function ell(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, lw?: number) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (lw !== 0) {
    g.lineWidth = lw ?? 3;
    g.strokeStyle = INK;
    g.stroke();
  }
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, lw?: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (lw !== 0) {
    g.lineWidth = lw ?? 3;
    g.strokeStyle = INK;
    g.stroke();
  }
}

function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  g.save();
  g.globalAlpha = 0.2;
  ell(g, x, y, rx, ry, '#2b2140', 0);
  g.restore();
}

export function drawCowPlaceholder(o: { bob?: number; step?: boolean; graze?: boolean } = {}): HTMLCanvasElement {
  const [c, g] = cv(128, 104);
  const bob = o.bob ?? 0;
  const graze = !!o.graze;
  shadow(g, 62, 98, 44, 6);
  for (const [lx, ph] of [[34, 0], [46, 1], [78, 1], [90, 0]]) {
    const dy = o.step && ph ? -3 : 0;
    rr(g, lx, 66 + dy, 9, 30, 4, '#f6efe4');
    rr(g, lx, 90 + dy, 9, 7, 3, '#4a3428', 2);
  }
  ell(g, 62, 60 + bob, 40, 24, '#fbf6ee');
  g.save();
  g.beginPath();
  g.ellipse(62, 60 + bob, 38, 22, 0, 0, Math.PI * 2);
  g.clip();
  ell(g, 46, 50 + bob, 12, 9, '#3d3432', 0);
  ell(g, 76, 66 + bob, 14, 10, '#3d3432', 0);
  ell(g, 90, 46 + bob, 7, 6, '#3d3432', 0);
  g.restore();
  ell(g, 62, 60 + bob, 40, 24, 'rgba(0,0,0,0)');
  ell(g, 56, 80 + bob, 9, 6, '#f5b3c0', 2);
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.beginPath();
  g.moveTo(22, 52 + bob);
  g.quadraticCurveTo(12, 60, 15, 74);
  g.stroke();
  ell(g, 15, 76, 3.5, 4.5, '#3d3432', 0);
  const hx = graze ? 104 : 102;
  const hy = graze ? 80 : 40 + bob;
  ell(g, hx - 10, hy - 12, 6, 4, '#f6e3b4', 2);
  ell(g, hx + 8, hy - 13, 6, 4, '#f6e3b4', 2);
  ell(g, hx - 14, hy - 4, 8, 5, '#fbf6ee', 2);
  ell(g, hx + 14, hy - 4, 8, 5, '#fbf6ee', 2);
  ell(g, hx, hy, 16, 15, '#fbf6ee');
  ell(g, hx + 2, hy + 9, 12, 8, '#f8c6c9', 2);
  ell(g, hx - 2, hy + 9, 1.6, 1.6, INK, 0);
  ell(g, hx + 6, hy + 9, 1.6, 1.6, INK, 0);
  ell(g, hx - 5, hy - 3, 2.6, 3, INK, 0);
  ell(g, hx + 7, hy - 3, 2.6, 3, INK, 0);
  return c;
}

export function drawSheepPlaceholder(o: { bob?: number; step?: boolean; graze?: boolean; shorn?: boolean } = {}): HTMLCanvasElement {
  const [c, g] = cv(104, 88);
  const bob = o.bob ?? 0;
  const graze = !!o.graze;
  const shorn = !!o.shorn;
  shadow(g, 50, 83, 34, 5);
  for (const [lx, ph] of [[30, 0], [40, 1], [62, 1], [72, 0]]) {
    const dy = o.step && ph ? -3 : 0;
    rr(g, lx, 56 + dy, 7, 26, 3, '#3d3432', 2);
  }
  if (shorn) {
    ell(g, 52, 50 + bob, 28, 17, '#f4d8cf');
  } else {
    for (const [x, y, r] of [[30, 44, 12], [42, 36, 13], [56, 35, 13], [70, 42, 12], [74, 54, 11], [60, 60, 13], [42, 60, 13], [27, 55, 11]]) {
      ell(g, x, y + bob, r, r, '#fffaf2');
    }
    ell(g, 52, 49 + bob, 26, 17, '#fffaf2', 0);
  }
  const hx = graze ? 84 : 82;
  const hy = graze ? 66 : 34 + bob;
  ell(g, hx - 11, hy - 2, 7, 4, '#3d3432', 2);
  ell(g, hx, hy, 11, 13, '#3d3432');
  if (!shorn) ell(g, hx, hy - 10, 8, 5, '#fffaf2', 2);
  ell(g, hx - 3, hy - 2, 2.4, 2.8, '#fff', 0);
  ell(g, hx + 5, hy - 2, 2.4, 2.8, '#fff', 0);
  ell(g, hx - 3, hy - 2, 1.2, 1.5, INK, 0);
  ell(g, hx + 5, hy - 2, 1.2, 1.5, INK, 0);
  ell(g, hx + 1, hy + 6, 3, 2, '#f3a8b5', 0);
  return c;
}

function grass(stage: number): HTMLCanvasElement {
  const [c, g] = cv(64, 64);
  g.lineCap = 'round';
  if (stage === 0) {
    for (const [x, y] of [[20, 40], [34, 30], [44, 44], [28, 50]]) ell(g, x, y, 3, 2.2, '#8a5a34', 0);
    return c;
  }
  const blades = stage >= 2 ? 9 : 5;
  for (let i = 0; i < blades; i++) {
    const x = 10 + (i * 47) % 44;
    const h = stage >= 2 ? 28 + (i * 13) % 14 : 12 + (i * 7) % 8;
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x, 58);
    g.quadraticCurveTo(x - 4, 58 - h / 2, x + (i % 2 ? 6 : -6), 58 - h);
    g.stroke();
    g.strokeStyle = stage >= 2 ? '#5fae5a' : '#8fd07a';
    g.lineWidth = 3;
    g.stroke();
  }
  return c;
}

function fit(img: HTMLImageElement, w: number, h: number, o: { sx?: number; sy?: number; dy?: number; sc?: number } = {}): HTMLCanvasElement {
  const [c, g] = cv(w, h);
  const s = Math.min((w - 8) / img.width, (h - 6) / img.height) * (o.sc ?? 1);
  const dw = img.width * s * (o.sx ?? 1);
  const dh = img.height * s * (o.sy ?? 1);
  shadow(g, w / 2, h - 5, dw * 0.38, 5);
  g.drawImage(img, (w - dw) / 2, h - 3 - dh + (o.dy ?? 0), dw, dh);
  return c;
}

export async function loadRanchArt(packs: LoadedArtPacks): Promise<string[]> {
  const ph: Record<string, HTMLCanvasElement> = {
    cow_0: drawCowPlaceholder({}),
    cow_1: drawCowPlaceholder({ bob: -2, step: true }),
    cow_graze: drawCowPlaceholder({ graze: true }),
    sheep_0: drawSheepPlaceholder({}),
    sheep_1: drawSheepPlaceholder({ bob: -2, step: true }),
    sheep_graze: drawSheepPlaceholder({ graze: true }),
    sheepS_0: drawSheepPlaceholder({ shorn: true }),
    sheepS_1: drawSheepPlaceholder({ shorn: true, bob: -2, step: true }),
    sheepS_graze: drawSheepPlaceholder({ shorn: true, graze: true }),
    grass_0: grass(0),
    grass_1: grass(1),
    grass_2: grass(2),
  };
  for (const k of ['cow', 'sheep']) {
    for (const f of ['_0', '_1', '_graze']) ph[`baby_${k}${f}`] = ph[`${k}${f}`];
  }

  const imgs: Record<string, HTMLImageElement | null> = {};
  await Promise.all(
    Object.entries(packs.pack40).map(async ([k, v]) => {
      imgs[k] = await loadImg(v.src);
    })
  );

  const gem: Record<string, HTMLCanvasElement> = {};
  const animal = (base: string, walk: string, graze: string, W: number, H: number) => {
    const wi = imgs[walk];
    if (!wi) return;
    gem[`${base}_0`] = fit(wi, W, H);
    gem[`${base}_1`] = fit(wi, W, H, { sx: 1.03, sy: 0.96, dy: -2 });
    const gi = imgs[graze];
    gem[`${base}_graze`] = gi ? fit(gi, W, H) : gem[`${base}_0`];
  };
  animal('cow', 'cow__walk', 'cow__graze', 128, 104);
  animal('sheep', 'sheep__walk', 'sheep__graze', 104, 88);
  animal('sheepS', 'sheep_shorn__walk', 'sheep_shorn__walk', 104, 88);
  animal('baby_cow', 'calf__walk', 'calf__walk', 128, 104);
  animal('baby_sheep', 'lamb__walk', 'lamb__walk', 104, 88);

  if (imgs.barn__exterior) gem.barn = fit(imgs.barn__exterior, 320, 224);
  if (imgs.barn__site) gem.barnSite = fit(imgs.barn__site, 320, 224);
  // interior_barn is lazy-loaded from public/assets/interiors/barn.webp (pre-trimmed) by InteriorRenderer.
  if (imgs.grass__short) gem.grass_1 = fit(imgs.grass__short, 64, 64);
  if (imgs.grass__tall) gem.grass_2 = fit(imgs.grass__tall, 64, 64);
  for (const [k, im] of Object.entries(imgs)) {
    if (k.startsWith('icon_') && im) {
      const [c, g] = cv(128, 128);
      g.drawImage(im, 0, 0, 128, 128);
      gem[`ri_${k.slice(5)}`] = c;
    }
  }

  for (const k of Object.keys(gem)) RanchArtGemini.add(k);
  Object.assign(SpriteCanvases, ph, gem);
  return [...Object.keys(ph), ...Object.keys(gem)];
}
