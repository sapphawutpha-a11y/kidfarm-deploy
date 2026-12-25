/* Phase 5.0 Art Loader: converts lazy-loaded illustrated art packs into runtime 4x canvases.
 * All 2D canvases use { willReadFrequently: true } to eliminate Chrome/Phaser warnings (Low #11). */
import { ART_SCALE, ArtState, SpriteCanvases, WALK_FRAMES } from './artRegistry';
import type { LoadedArtPacks } from './packs';

export const CW = 72;
export const CH = 96;
export const HIP = 0.72;

const SIDE_FACES_LEFT = new Set(['p_phosop', 'p_teller']);
const ROO_TINT: Record<string, string> = {
  leghorn: 'rgba(255,255,255,0.45)',
  rir: 'rgba(150,40,20,0.28)',
  silkie: 'rgba(255,255,255,0.6)',
  golden: 'rgba(255,205,40,0.45)',
};

function whiteRooster(
  src: HTMLCanvasElement,
  body: readonly [number, number, number],
  outline: readonly [number, number, number]
): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const [c, g] = makeCanvas(w, h);
  g.drawImage(src, 0, 0);
  const id = g.getImageData(0, 0, w, h);
  const d = id.data;
  const a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const al = a[p];
      if (al < 110) continue;
      const r = d[i];
      const gg = d[i + 1];
      const b = d[i + 2];
      const comb = r > 140 && r > gg * 1.7 && r > b * 1.7 && gg < 110;
      const leg = y > h * 0.72 && r > 170 && gg > 130 && b < 120;
      if (comb || leg) continue;
      const L = (0.3 * r + 0.59 * gg + 0.11 * b) / 255;
      const v = 0.74 + 0.26 * Math.min(1, Math.max(0, (L - 0.08) / 0.62));
      let edge = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || a[ny * w + nx] < 110) {
          edge = true;
          break;
        }
      }
      const col = edge ? outline : body;
      const k = edge ? 1 : v;
      d[i] = col[0] * k;
      d[i + 1] = col[1] * k;
      d[i + 2] = col[2] * k;
      d[i + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  return c;
}

function trimCanvas(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return c;
  const w = c.width;
  const h = c.height;
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return c;
  const [out, og] = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
  og.drawImage(c, -x0, -y0);
  return out;
}

export function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

function drawShadow(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, a: number): void {
  g.fillStyle = `rgba(48, 28, 40, ${a})`;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

export interface ArmPart {
  cv: HTMLCanvasElement;
  px: number;
  py: number;
  side: number;
}

export interface AnalyzedView {
  rest: HTMLCanvasElement;
  arms: ArmPart[];
  w: number;
  h: number;
}

export function analyzeView(img: HTMLImageElement | HTMLCanvasElement, view: number, facesLeft: boolean): AnalyzedView {
  const w = img.width;
  const h = img.height;
  const [rc, rg] = makeCanvas(w, h);
  rg.drawImage(img, 0, 0);
  const id = rg.getImageData(0, 0, w, h);
  const d = id.data;
  const A = (x: number, y: number) => d[(y * w + x) * 4 + 3];
  let top = h;
  let bot = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (A(x, y) > 40) {
        if (y < top) top = y;
        if (y > bot) bot = y;
        break;
      }
    }
  }
  const H = Math.max(1, bot - top);
  const Y = (f: number) => Math.round(top + H * f);
  const arms: ArmPart[] = [];
  const mkArm = (pix: number[], px: number, py: number, side: number): ArmPart => {
    const [ac, ag] = makeCanvas(w, h);
    const ad = ag.createImageData(w, h);
    for (const i of pix) {
      for (let k = 0; k < 4; k++) ad.data[i * 4 + k] = d[i * 4 + k];
    }
    ag.putImageData(ad, 0, 0);
    return { cv: ac, px, py, side };
  };

  if (view !== 2) {
    const L: number[] = [];
    const R: number[] = [];
    let lTop: [number, number] | null = null;
    let rTop: [number, number] | null = null;
    for (let y = Y(0.34); y <= Y(0.7); y++) {
      const runs: Array<[number, number]> = [];
      let st = -1;
      for (let x = 0; x <= w; x++) {
        const on = x < w && A(x, y) > 60;
        if (on && st < 0) st = x;
        if (!on && st >= 0) {
          runs.push([st, x - 1]);
          st = -1;
        }
      }
      if (runs.length < 2) continue;
      let bi = 0;
      let bd = 1e9;
      runs.forEach((r, i) => {
        const dd = r[0] <= w / 2 && r[1] >= w / 2 ? 0 : Math.min(Math.abs(r[0] - w / 2), Math.abs(r[1] - w / 2));
        if (dd < bd) {
          bd = dd;
          bi = i;
        }
      });
      runs.forEach((r, i) => {
        if (i === bi || r[1] - r[0] > w * 0.22) return;
        if (i < bi && r[1] >= w * 0.38) return;
        if (i > bi && r[0] <= w * 0.62) return;
        const tgt = i < bi ? L : R;
        for (let x = r[0]; x <= r[1]; x++) tgt.push(y * w + x);
        if (i < bi && !lTop) lTop = [r[1], y];
        if (i > bi && !rTop) rTop = [r[0], y];
      });
    }
    if (L.length > 30 && lTop) {
      arms.push(mkArm(L, lTop[0], lTop[1] - 2, -1));
      for (const i of L) d[i * 4 + 3] = 0;
    }
    if (R.length > 30 && rTop) {
      arms.push(mkArm(R, rTop[0], rTop[1] - 2, 1));
      for (const i of R) d[i * 4 + 3] = 0;
    }
  } else {
    const fy = Y(0.24);
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let n = 0;
    for (let x = 0; x < w; x++) {
      const i = (fy * w + x) * 4;
      if (d[i + 3] > 200) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        if (r > g && g > b && r > 150) {
          sr += r;
          sg += g;
          sb += b;
          n++;
        }
      }
    }
    if (n > 6) {
      sr /= n;
      sg /= n;
      sb /= n;
      const skin = (i: number) =>
        d[i + 3] > 200 && Math.abs(d[i] - sr) < 34 && Math.abs(d[i + 1] - sg) < 34 && Math.abs(d[i + 2] - sb) < 38;
      let hx0 = w;
      let hx1 = -1;
      let hy0 = h;
      let hy1 = -1;
      for (let y = Y(0.52); y <= Y(0.69); y++) {
        for (let x = Math.round(w * 0.2); x < Math.round(w * 0.8); x++) {
          if (skin((y * w + x) * 4)) {
            hx0 = Math.min(hx0, x);
            hx1 = Math.max(hx1, x);
            hy0 = Math.min(hy0, y);
            hy1 = Math.max(hy1, y);
          }
        }
      }
      if (hx1 - hx0 >= 4 && hx1 - hx0 < w * 0.3) {
        const cx0 = hx0 - 8;
        const cx1 = hx1 + 8;
        const y0 = Y(0.37);
        const y1 = Math.min(Y(0.7), hy1 + 2);
        const col = (i: number) => [d[i], d[i + 1], d[i + 2]] as const;
        const near = (a: readonly [number, number, number], b: readonly [number, number, number], tol: number) =>
          Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < tol;
        const seeds: number[] = [];
        for (let y = hy0; y <= hy1; y++) {
          for (let x = hx0; x <= hx1; x++) if (skin((y * w + x) * 4)) seeds.push(y * w + x);
        }
        let skinTop = hy0;
        for (let y = hy0; y >= y0; y--) {
          let any = false;
          for (let x = hx0 - 2; x <= hx1 + 2; x++) {
            if (x >= 0 && x < w && skin((y * w + x) * 4)) {
              any = true;
              seeds.push(y * w + x);
            }
          }
          if (any) skinTop = y;
          else if (hy0 - y > 3) break;
        }
        const sy = Math.max(y0, skinTop - 3);
        const sxm = Math.round((hx0 + hx1) / 2);
        const sleeve = col((sy * w + sxm) * 4);
        const inMask = new Uint8Array(w * h);
        const q = seeds.slice();
        for (const i of q) inMask[i] = 1;
        while (q.length) {
          const i = q.pop()!;
          const x = i % w;
          const y = (i / w) | 0;
          for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            if (nx < cx0 || nx > cx1 || ny < y0 || ny > y1 || nx < 0 || nx >= w) continue;
            const j = ny * w + nx;
            if (inMask[j] || d[j * 4 + 3] < 150) continue;
            if (skin(j * 4) || near(col(j * 4), sleeve, 60)) {
              inMask[j] = 1;
              q.push(j);
            }
          }
        }
        const lab = new Int32Array(w * h);
        let best = 0;
        let bestN = 0;
        let lid = 0;
        for (let i = 0; i < w * h; i++) {
          if (inMask[i] && !lab[i]) {
            lid++;
            let cnt = 0;
            const st = [i];
            lab[i] = lid;
            while (st.length) {
              const u = st.pop()!;
              cnt++;
              const ux = u % w;
              for (const v of [u + 1, u - 1, u + w, u - w]) {
                if (v >= 0 && v < w * h && inMask[v] && !lab[v] && Math.abs((v % w) - ux) <= 1) {
                  lab[v] = lid;
                  st.push(v);
                }
              }
            }
            if (cnt > bestN) {
              bestN = cnt;
              best = lid;
            }
          }
        }
        for (let i = 0; i < w * h; i++) if (inMask[i] && lab[i] !== best) inMask[i] = 0;
        const ring: number[] = [];
        for (let i = 0; i < w * h; i++) {
          if (!inMask[i]) continue;
          const x = i % w;
          for (const j of [i + 1, i - 1, i + w, i - w]) {
            if (j > 0 && j < w * h && !inMask[j] && d[j * 4 + 3] > 150) {
              const c = col(j * 4);
              if (c[0] + c[1] + c[2] < 260 && Math.abs((j % w) - x) <= 1) ring.push(j);
            }
          }
        }
        for (const j of ring) inMask[j] = 1;
        const pix: number[] = [];
        for (let i = 0; i < w * h; i++) if (inMask[i]) pix.push(i);
        if (pix.length > 40 && pix.length < w * h * 0.08) {
          const arm = mkArm(pix, sxm, y0 + 3, 0);
          const back = facesLeft ? 1 : -1;
          for (const i of pix) {
            const x = i % w;
            const y = (i / w) | 0;
            let src = -1;
            for (const dir of [back, -back]) {
              for (let step = 1; step < 26; step++) {
                const xx = x + dir * step;
                if (xx < 0 || xx >= w) break;
                const j = y * w + xx;
                if (inMask[j]) continue;
                if (d[j * 4 + 3] < 150) break;
                const c = col(j * 4);
                if (c[0] + c[1] + c[2] < 200) continue;
                src = j;
                break;
              }
              if (src >= 0) break;
            }
            if (src >= 0) {
              for (let k = 0; k < 4; k++) d[i * 4 + k] = d[src * 4 + k];
            } else {
              d[i * 4 + 3] = 0;
            }
          }
          arms.push(arm);
        }
      }
    }
  }
  rg.putImageData(id, 0, 0);
  return { rest: rc, arms, w, h };
}

export function walkFrame(parts: AnalyzedView, dir: number, frame: number, flipSrc: boolean): HTMLCanvasElement {
  const [c0, g] = makeCanvas(CW, CH);
  const img = parts.rest;
  const sw = parts.w;
  const sh = parts.h;
  const k = CW / sw;
  const hipS = Math.round(sh * HIP);
  const hipD = hipS * k;
  const legH = sh - hipS;
  const ph = (frame / WALK_FRAMES) * Math.PI * 2;
  const sn = Math.sin(ph) + 0.08 * Math.sin(ph * 3);
  const stride = Math.max(-1, Math.min(1, sn * 0.96));
  const bobWave = (1 - Math.cos(ph * 2)) * 0.5;
  const drawPart = (sx: number, sy: number, swp: number, shp: number, dx: number, dy: number, dwp: number, dhp: number) =>
    g.drawImage(img, sx, sy, swp, shp, dx, dy, dwp, dhp);
  const fwd = flipSrc ? -1 : 1;
  let bob = 0;
  let swayX = 0;
  let rot = 0;

  const drawArm = (arm: ArmPart, ang: number, sy: number, dark: boolean) => {
    g.save();
    g.translate(arm.px * k + swayX, arm.py * k + bob);
    g.rotate(ang);
    g.scale(1, sy);
    if (dark) g.filter = 'brightness(0.75)';
    g.drawImage(arm.cv, -arm.px * k, -arm.py * k, sw * k, sh * k);
    g.restore();
  };

  if (dir === 2) {
    bob = -bobWave * 1.9;
    const spread = Math.abs(stride);
    drawShadow(g, CW / 2, CH - 3.2, 11.5 + spread * 3.2, 3.3, 0.21);
    const a = stride * 0.42;
    const arm = parts.arms[0];
    const legs: Array<[number, number, boolean]> = [
      [-a, Math.max(0, -stride), true],
      [a, Math.max(0, stride), false],
    ];
    for (const [sh_, liftN, dark] of legs) {
      const footLift = Math.pow(liftN, 1.15) * 2.2;
      g.save();
      g.translate(CW / 2, hipD + bob);
      g.transform(1, 0, sh_ * fwd, 1, 0, 0);
      g.translate(-CW / 2, -(hipD + bob));
      if (dark) g.filter = 'brightness(0.8)';
      drawPart(0, hipS, sw, legH, 0, hipD + bob - footLift * 0.45, CW, legH * k - footLift * 0.55);
      g.restore();
    }
    rot = (0.022 + bobWave * 0.012) * fwd;
    g.save();
    g.translate(CW / 2, hipD + bob);
    g.rotate(rot);
    g.translate(-CW / 2, -(hipD + bob));
    drawPart(0, 0, sw, hipS + 2, 0, bob, CW, (hipS + 2) * k);
    g.restore();
    if (arm) drawArm(arm, stride * 0.36 * fwd, 1, false);
  } else {
    bob = -bobWave * 1.75;
    swayX = stride * 0.72;
    rot = stride * 0.022;
    drawShadow(g, CW / 2 + swayX, CH - 3.2, 13.8 - bobWave * 1.2, 3.5, 0.21);
    const half = sw / 2;
    for (const side of [-1, 1]) {
      const liftN = Math.max(0, side < 0 ? stride : -stride);
      const lift = Math.pow(liftN, 1.15) * 5.2;
      const sx = side < 0 ? 0 : half;
      drawPart(sx, hipS, half, legH, sx * k + swayX * 0.35, hipD + bob - lift * 0.38, half * k, legH * k - lift * 0.62);
    }
    g.save();
    g.translate(CW / 2 + swayX, hipD + bob);
    g.rotate(rot);
    g.translate(-CW / 2, -(hipD + bob));
    drawPart(0, 0, sw, hipS + 3, 0, bob, CW, (hipS + 3) * k);
    g.restore();
    for (const arm of parts.arms) {
      const s = arm.side < 0 ? -stride : stride;
      drawArm(arm, arm.side * s * 0.12, 1 - Math.max(0, s) * 0.075, false);
    }
  }

  if (!flipSrc) return c0;
  const [c, g2] = makeCanvas(CW, CH);
  g2.translate(CW, 0);
  g2.scale(-1, 1);
  g2.drawImage(c0, 0, 0);
  return c;
}

export const CARRY_TOP_PAD = 16;

export function carryFrame(parts: AnalyzedView, dir: number, frame: number, flipSrc: boolean): HTMLCanvasElement {
  const CHC = CH + CARRY_TOP_PAD;
  const yOff = CARRY_TOP_PAD;
  const [c0, g] = makeCanvas(CW, CHC);
  const img = parts.rest;
  const sw = parts.w;
  const sh = parts.h;
  const k = CW / sw;
  const hipS = Math.round(sh * HIP);
  const hipD = hipS * k;
  const legH = sh - hipS;
  const ph = (frame / WALK_FRAMES) * Math.PI * 2;
  const sn = frame === 0 ? 0 : Math.sin(ph) + 0.08 * Math.sin(ph * 3);
  const stride = Math.max(-1, Math.min(1, sn * 0.96));
  const bobWave = frame === 0 ? 0 : (1 - Math.cos(ph * 2)) * 0.5;
  const drawPart = (sx: number, sy: number, swp: number, shp: number, dx: number, dy: number, dwp: number, dhp: number) =>
    g.drawImage(img, sx, sy, swp, shp, dx, dy, dwp, dhp);
  const fwd = flipSrc ? -1 : 1;
  let bob = 0;
  let swayX = 0;
  let rot = 0;

  const drawRaisedArm = (arm: ArmPart, ang: number, dx: number, dy: number, dark: boolean) => {
    g.save();
    g.translate(arm.px * k + swayX + dx, yOff + arm.py * k + bob + dy);
    g.rotate(ang);
    if (dark) g.filter = 'brightness(0.76)';
    g.drawImage(arm.cv, -arm.px * k, -arm.py * k, sw * k, sh * k);
    g.restore();
  };

  if (dir === 2) {
    bob = -bobWave * 1.6;
    const spread = Math.abs(stride);
    drawShadow(g, CW / 2, CHC - 3.2, 11.5 + spread * 3.2, 3.3, 0.21);
    const arm = parts.arms[0];
    // Far-side arm slightly behind torso reaching overhead
    if (arm) drawRaisedArm(arm, (-2.62 + stride * 0.04) * fwd, 2.6 * fwd, -2.6, true);
    const a = stride * 0.38;
    const legs: Array<[number, number, boolean]> = [
      [-a, Math.max(0, -stride), true],
      [a, Math.max(0, stride), false],
    ];
    for (const [sh_, liftN, dark] of legs) {
      const footLift = Math.pow(liftN, 1.15) * 2.0;
      g.save();
      g.translate(CW / 2, yOff + hipD + bob);
      g.transform(1, 0, sh_ * fwd, 1, 0, 0);
      g.translate(-CW / 2, -(yOff + hipD + bob));
      if (dark) g.filter = 'brightness(0.8)';
      drawPart(0, hipS, sw, legH, 0, yOff + hipD + bob - footLift * 0.45, CW, legH * k - footLift * 0.55);
      g.restore();
    }
    rot = (0.015 + bobWave * 0.01) * fwd;
    g.save();
    g.translate(CW / 2, yOff + hipD + bob);
    g.rotate(rot);
    g.translate(-CW / 2, -(yOff + hipD + bob));
    drawPart(0, 0, sw, hipS + 2, 0, yOff + bob, CW, (hipS + 2) * k);
    g.restore();
    // Near-side arm raised forward-up toward overhead chicken
    if (arm) drawRaisedArm(arm, (-2.42 - stride * 0.04) * fwd, 1.0 * fwd, -2.4, false);
  } else {
    bob = -bobWave * 1.5;
    swayX = stride * 0.6;
    rot = stride * 0.016;
    drawShadow(g, CW / 2 + swayX, CHC - 3.2, 13.8 - bobWave * 1.2, 3.5, 0.21);
    const half = sw / 2;
    for (const side of [-1, 1]) {
      const liftN = Math.max(0, side < 0 ? stride : -stride);
      const lift = Math.pow(liftN, 1.15) * 4.8;
      const sx = side < 0 ? 0 : half;
      drawPart(sx, hipS, half, legH, sx * k + swayX * 0.35, yOff + hipD + bob - lift * 0.38, half * k, legH * k - lift * 0.62);
    }
    // Draw raised arms slightly behind head silhouette so face/hair stay crisp
    for (const arm of parts.arms) {
      const ang = arm.side < 0 ? 2.52 + stride * 0.035 : -2.52 + stride * 0.035;
      drawRaisedArm(arm, ang, -arm.side * 1.0, -2.5, dir === 1);
    }
    g.save();
    g.translate(CW / 2 + swayX, yOff + hipD + bob);
    g.rotate(rot);
    g.translate(-CW / 2, -(yOff + hipD + bob));
    drawPart(0, 0, sw, hipS + 3, 0, yOff + bob, CW, (hipS + 3) * k);
    g.restore();
  }

  if (!flipSrc) return c0;
  const [c, g2] = makeCanvas(CW, CHC);
  g2.translate(CW, 0);
  g2.scale(-1, 1);
  g2.drawImage(c0, 0, 0);
  return c;
}

export function normalizeToWalkCanvas(
  img: HTMLImageElement | HTMLCanvasElement,
  refImg: HTMLImageElement | HTMLCanvasElement | null,
  opts?: { hatPad?: number }
): HTMLCanvasElement {
  const NW = CW * 2;
  const NH = CH * 2;
  let refTop = 7;
  let refBot = 191;
  if (refImg && refImg.width && refImg.height) {
    const rw = refImg.width;
    const rh = refImg.height;
    const [, rg] = makeCanvas(rw, rh);
    rg.drawImage(refImg, 0, 0);
    const rd = rg.getImageData(0, 0, rw, rh).data;
    let rt = rh;
    let rb = -1;
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        if (rd[(y * rw + x) * 4 + 3] > 80) {
          if (y < rt) rt = y;
          if (y > rb) rb = y;
        }
      }
    }
    if (rb > rt) {
      const sy = NH / rh;
      refTop = Math.round(rt * sy);
      refBot = Math.min(NH - 1, Math.round((rb + 1) * sy) - 1);
    }
  }
  const iw = img.width;
  const ih = img.height;
  const [, tg] = makeCanvas(iw, ih);
  tg.drawImage(img, 0, 0);
  const px = tg.getImageData(0, 0, iw, ih).data;
  let x0 = iw;
  let y0 = ih;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < ih; y++) {
    for (let x = 0; x < iw; x++) {
      if (px[(y * iw + x) * 4 + 3] > 32) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0) { x0 = 0; y0 = 0; x1 = iw - 1; y1 = ih - 1; }
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const hatPad = opts?.hatPad ?? 0;
  const targetTop = Math.max(2, refTop - hatPad);
  const targetH = Math.max(40, refBot - targetTop + 1);
  const scale = Math.min(targetH / bh, (NW - 8) / bw);
  const dw = bw * scale;
  const dh = bh * scale;
  const [oc, og] = makeCanvas(NW, NH);
  og.drawImage(img, x0, y0, bw, bh, (NW - dw) / 2, refBot + 1 - dh, dw, dh);
  return oc;
}

export function stripOuterWhite(img: HTMLImageElement, minRG = 236, minB = 236): HTMLCanvasElement {
  const w = img.width;
  const h = img.height;
  const [c, g] = makeCanvas(w, h);
  g.drawImage(img, 0, 0, w, h);
  const id = g.getImageData(0, 0, w, h);
  const d = id.data;
  const isWhite = (i: number) => d[i + 3] > 0 && d[i] > minRG && d[i + 1] > minRG && d[i + 2] > minB;
  const seen = new Uint8Array(w * h);
  const q: number[] = [];
  const push = (x: number, y: number) => {
    const p = y * w + x;
    if (!seen[p] && isWhite(p * 4)) {
      seen[p] = 1;
      q.push(p);
    }
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 1; y < h - 1; y++) { push(0, y); push(w - 1, y); }
  while (q.length) {
    const p = q.pop()!;
    const x = p % w;
    const y = (p / w) | 0;
    d[p * 4 + 3] = 0;
    if (x > 0) push(x - 1, y);
    if (x + 1 < w) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < h) push(x, y + 1);
  }
  g.putImageData(id, 0, 0);
  return c;
}

function chickenFrame(img: HTMLImageElement, opts: { sx?: number; sy?: number; dy?: number; tint?: string | null } = {}): HTMLCanvasElement {
  const [c, g] = makeCanvas(72, 72);
  drawShadow(g, 36, 68, 20, 4, 0.2);
  const dw = 64 * (opts.sx ?? 1);
  const dh = 64 * (opts.sy ?? 1);
  g.drawImage(img, 36 - dw / 2, 70 - dh + (opts.dy ?? 0), dw, dh);
  if (opts.tint) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = opts.tint;
    g.fillRect(0, 0, 72, 72);
    g.restore();
  }
  return c;
}

function tintTile(src: HTMLImageElement, rgba: string): HTMLCanvasElement {
  const [c, g] = makeCanvas(64, 64);
  g.drawImage(src, 0, 0, 64, 64);
  g.fillStyle = rgba;
  g.globalCompositeOperation = 'multiply';
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'source-over';
  return c;
}

function scaled(img: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const [c, g] = makeCanvas(w, h);
  g.drawImage(img, 0, 0, w, h);
  return c;
}

export async function loadArtPack2Canvases(packs: LoadedArtPacks): Promise<string[]> {
  if (typeof Image === 'undefined') return [];
  const imgs: Record<string, HTMLImageElement | null> = {};
  await Promise.all(
    Object.entries(packs.pack2).map(async ([k, v]) => {
      imgs[k] = await loadImg(v.src);
    })
  );
  const out: Record<string, HTMLCanvasElement> = {};
  const put = (k: string, c: HTMLCanvasElement | null) => { if (c) out[k] = c; };

  for (const key of ['p_f', 'p_m', 'p_pha', 'p_vet', 'p_fisher', 'p_smith', 'p_cook', 'p_teller', 'p_phosop']) {
    const v = [imgs[`${key}__front`], imgs[`${key}__back`], imgs[`${key}__side`]];
    if (v.some(x => !x)) continue;
    const parts = (v as HTMLImageElement[]).map((im, d) => analyzeView(im, d, d === 2 && SIDE_FACES_LEFT.has(key)));
    for (let d = 0; d < 3; d++) {
      for (let f = 0; f < WALK_FRAMES; f++) {
        put(`${key}_${d}_${f}`, walkFrame(parts[d], d, f, d === 2 && SIDE_FACES_LEFT.has(key)));
        if (key === 'p_f' || key === 'p_m') {
          put(`${key}_carry_${d}_${f}`, carryFrame(parts[d], d, f, false));
        }
      }
    }
  }

  for (const b of ['native', 'leghorn', 'rir', 'silkie', 'golden']) {
    const gold = b === 'golden' && imgs.hen_native__walk;
    const w = gold ? imgs.hen_native__walk : imgs[`hen_${b}__walk`];
    const p = gold ? imgs.hen_native__peck : imgs[`hen_${b}__peck`];
    const gt = gold ? { tint: ROO_TINT.golden } : {};
    if (!w) continue;
    put(`hen_${b}_0`, chickenFrame(w, gt));
    put(`hen_${b}_1`, chickenFrame(w, { sx: 1.03, sy: 0.96, dy: -1.5, ...gt }));
    if (p) put(`hen_${b}_peck`, chickenFrame(p, { sx: 1.02, sy: 0.96, ...gt }));
  }

  const roo = imgs.roo_native__walk;
  if (roo) {
    const whiteLook: Record<string, readonly [readonly [number, number, number], readonly [number, number, number]]> = {
      leghorn: [[252, 251, 246], [104, 86, 74]],
      silkie: [[246, 240, 252], [112, 96, 110]],
    };
    for (const b of ['native', 'leghorn', 'rir', 'silkie', 'golden']) {
      const tint = b === 'native' || whiteLook[b] ? null : ROO_TINT[b];
      const f0 = chickenFrame(roo, { sx: 1.08, sy: 1.08, tint });
      const f1 = chickenFrame(roo, { sx: 1.1, sy: 1.03, dy: -1.5, tint });
      const fp = chickenFrame(roo, { sx: 1.08, sy: 1.0, dy: 2, tint });
      const wl = whiteLook[b];
      put(`roo_${b}_0`, wl ? whiteRooster(f0, wl[0], wl[1]) : f0);
      put(`roo_${b}_1`, wl ? whiteRooster(f1, wl[0], wl[1]) : f1);
      put(`roo_${b}_peck`, wl ? whiteRooster(fp, wl[0], wl[1]) : fp);
    }
  }

  const T = (n: string) => imgs[`tile__${n}`];
  if (T('grass')) {
    put('t_grass0', scaled(T('grass')!, 64, 64));
    put('t_grass1', scaled(T('grass')!, 64, 64));
    put('t_fgrass0', tintTile(T('grass')!, 'rgb(200,225,205)'));
    put('t_fgrass1', tintTile(T('grass')!, 'rgb(200,225,205)'));
  }
  if (T('path')) put('t_path', scaled(T('path')!, 64, 64));
  if (T('dirt')) put('t_soil', scaled(T('dirt')!, 64, 64));
  if (T('sand')) put('t_sand', scaled(T('sand')!, 64, 64));
  if (T('pond')) put('t_pond', scaled(T('pond')!, 64, 64));
  if (T('water')) {
    put('t_river', scaled(T('water')!, 64, 64));
    put('t_sea', scaled(T('water')!, 64, 64));
  }
  if (T('till')) put('t_till', scaled(T('till')!, 64, 64));
  if (T('tillWet')) put('t_tillWet', scaled(T('tillWet')!, 64, 64));

  for (const [k, im] of Object.entries(imgs)) {
    if (!im) continue;
    if (/^(critter_|i_dish_|fx_|tool_)/.test(k)) put(k, scaled(im, im.width, im.height));
  }
  if (imgs.fx_heart) put('heart', scaled(imgs.fx_heart, 36, 36));

  // Hand-drawn 4-frame player walk cycles (pack48)
  await Promise.all(
    Object.entries(packs.pack48).map(async ([k, v]) => {
      const im = await loadImg(v.src);
      if (im) put(`pw_${k}`, scaled(im, im.width, im.height));
    })
  );
  ArtState.playerWalkFrames = 4;

  // World props from pack42 (critter_*, sp_*, h_cookware, p_scaffold, p_flower_pot). Interiors are lazy-loaded by InteriorRenderer.
  const WORLD_PROP_RE = /^(h_|p_|board_|sign_|critter_|sp_)/;
  const ALIAS42: Record<string, string> = {
    h_storage: 'h_storage__closed',
    h_tv: 'h_tv__off',
    h_fridge: 'h_fridge__closed',
    h_incubator: 'h_incubator__busy',
    flowerPot: 'p_flower_pot',
  };
  await Promise.all(
    Object.entries(packs.pack42)
      .filter(([k]) => WORLD_PROP_RE.test(k))
      .map(async ([k, v]) => {
        const im = await loadImg(v.src);
        if (im) put(k, scaled(im, im.width, im.height));
      })
  );
  // Intentionally overwrite procedural fallbacks (e.g. crude flowerPot) with pack42 art
  for (const [k, v] of Object.entries(ALIAS42)) {
    if (out[v]) out[k] = out[v];
  }

  // Load pack418 + pack420 (pack420 overrides pack418), slicing multi-frame horizontal strips (ride_*, npc_*).
  // Skip interior_* keys — lazy-loaded on demand by InteriorRenderer.
  const merged420 = Object.assign({}, packs.pack418, packs.pack420);
  await Promise.all(
    Object.entries(merged420)
      .filter(([k]) => !k.startsWith('interior_'))
      .map(async ([k, v]) => {
      const im = await loadImg(v.src);
      if (!im) return;
      const frames = typeof v.frames === 'number' && v.frames > 1 ? Math.floor(v.frames) : 0;
      if (frames > 1) {
        const fw = Math.floor(im.width / frames);
        for (let f = 0; f < frames; f++) {
          const [fc, fg] = makeCanvas(fw, im.height);
          fg.drawImage(im, -f * fw, 0);
          put(`${k}_${f}`, fc);
        }
      } else {
        const c = scaled(im, im.width, im.height);
        put(k, v.trim ? trimCanvas(c) : c);
      }
    })
  );

  // Load pack423 deco423_* (levers, wall calendar, movable house furniture front/back/side). Interiors are lazy-loaded.
  await Promise.all(
    Object.entries(packs.pack423)
      .filter(([k]) => /^deco423_/.test(k))
      .map(async ([k, v]) => {
        const im = await loadImg(v.src);
        if (im) put(k, scaled(im, im.width, im.height));
      })
  );

  // Helper: render a single normalized hand-drawn frame (144x192 -> 72x96) with ground shadow
  const renderNormalizedWalkFrame = (
    im: HTMLImageElement | HTMLCanvasElement,
    refImg: HTMLImageElement | HTMLCanvasElement | null,
    hatPad: number,
    shadowRx: number
  ): HTMLCanvasElement => {
    const norm = normalizeToWalkCanvas(im, refImg, { hatPad });
    const [c0, g] = makeCanvas(CW, CH);
    drawShadow(g, CW / 2, CH - 3.2, shadowRx, 3.3, 0.21);
    g.drawImage(norm, 0, 0, CW, CH);
    return c0;
  };

  // Generate normalized 12-frame walk sprites for rancher, carpenter, and courier (Phase 4.35 parity)
  const FULL_VILLAGER_VIEWS: Record<string, [string, string, string]> = {
    rancher: ['npc_rancher_front_0', 'npc_rancher_back_0', 'npc_rancher_side_0'],
    carpenter: ['npc_carpenter_front_0', 'npc_carpenter_back_0', 'npc_carpenter_side_0'],
    courier: ['p_courier__front', 'p_courier__back', 'npc_courier_side_3'],
  };
  const HAND_DRAWN_STRIPS: Partial<Record<string, [string, string, string]>> = {
    courier: ['npc_courier_front', 'npc_courier_back', 'npc_courier_side'],
  };
  const HAT_PAD: Record<string, number> = { rancher: 4, courier: 2, carpenter: 0 };
  const refVet = out.p_vet_0_0 ?? null;
  for (const id of ['rancher', 'carpenter', 'courier'] as const) {
    const hatPad = HAT_PAD[id] ?? 0;
    const stripPrefixes = HAND_DRAWN_STRIPS[id];
    const pref = FULL_VILLAGER_VIEWS[id];
    const hasStrip =
      !!stripPrefixes &&
      stripPrefixes.every(prefix => [0, 1, 2, 3].every(i => !!out[`${prefix}_${i}`]));

    if (hasStrip && stripPrefixes) {
      // Use real 4-frame hand-drawn walk strips (pack420) + clean standing idle frame (f=0)
      for (let d = 0; d < 3; d++) {
        const prefix = stripPrefixes[d];
        const walkSources = [0, 1, 2, 3].map(i => out[`${prefix}_${i}`]!);
        const idleSrc = out[pref[d]] ?? walkSources[3] ?? walkSources[0];
        const shadowRx = d === 2 ? 11.8 : 13.4;
        put(`p_${id}_${d}_0`, renderNormalizedWalkFrame(idleSrc, refVet, hatPad, shadowRx));
        const bakedWalk = walkSources.map((srcImg, idx) =>
          renderNormalizedWalkFrame(srcImg, refVet, hatPad, shadowRx + (idx % 2 === 0 ? 0.8 : -0.4))
        );
        const moveSlots = Math.max(1, WALK_FRAMES - 1);
        for (let f = 1; f < WALK_FRAMES; f++) {
          const stripIdx = Math.floor(((f - 1) * bakedWalk.length) / moveSlots) % bakedWalk.length;
          put(`p_${id}_${d}_${f}`, bakedWalk[stripIdx]);
        }
      }
      continue;
    }

    const prefImgs = pref.map(k => out[k] ?? null);
    const hasPref = prefImgs.every(Boolean);
    let views: Array<HTMLImageElement | HTMLCanvasElement | null>;
    if (hasPref) {
      views = prefImgs;
    } else {
      const fallbackSrc = await Promise.all(
        (['front', 'back', 'side'] as const).map(async d => {
          const entry = packs.pack42[`p_${id}__${d}`];
          return entry ? loadImg(entry.src) : null;
        })
      );
      views = fallbackSrc;
    }
    if (views.some(v => !v || !v.width)) continue;
    const parts = (views as Array<HTMLImageElement | HTMLCanvasElement>).map((im, d) =>
      analyzeView(normalizeToWalkCanvas(im, refVet, { hatPad }), d, false)
    );
    for (let d = 0; d < 3; d++) {
      for (let f = 0; f < WALK_FRAMES; f++) {
        put(`p_${id}_${d}_${f}`, walkFrame(parts[d], d, f, false));
      }
    }
  }

  // Prune intermediate NPC strip/raw frames now that normalized p_*_d_f frames are baked (saves ~2.6 MB VRAM)
  for (const k of Object.keys(out)) {
    if (/^npc_(carpenter|rancher|courier)_/.test(k) || /^p_(carpenter|rancher|courier)__/.test(k)) {
      const cv = out[k];
      if (cv && typeof cv === 'object') {
        cv.width = 0;
        cv.height = 0;
      }
      delete out[k];
    }
  }

  // Shop and building interiors are lazy-loaded per active room in InteriorRenderer (public/assets/interiors/*.webp).
  const baseUrl = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const normBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  // Load custom watercolor sprites (U2 coop_dirt_0/1 + U3 attached raised-arm carry poses) & preload yai_pha portrait (P2#2)
  const buildCarryWalkFrames = (im: HTMLImageElement, dir: number, keyPrefix: string) => {
    // Source carry sprite is 144x206 (144x192 body + 14px top headroom for cupped hands) -> scale to 72x103 matching CW=72
    const chCarry = Math.round((im.height * CW) / Math.max(1, im.width));
    const hipY = Math.round(chCarry * 0.74);
    const legH = chCarry - hipY;
    for (let f = 0; f < WALK_FRAMES; f++) {
      const [c0, g] = makeCanvas(CW, chCarry);
      const ph = (f / WALK_FRAMES) * Math.PI * 2;
      const stride = f === 0 ? 0 : Math.max(-1, Math.min(1, Math.sin(ph) * 0.9));
      const bob = f === 0 ? 0 : -((1 - Math.cos(ph * 2)) * 0.5) * 1.4;
      drawShadow(g, CW / 2, chCarry - 3.0, 12.5, 3.2, 0.21);
      if (dir === 2) {
        const a = stride * 0.32;
        for (const [sh_, liftN, dark] of [[-a, Math.max(0, -stride), true], [a, Math.max(0, stride), false]] as Array<[number, number, boolean]>) {
          const lift = Math.pow(liftN, 1.15) * 2.0;
          g.save();
          g.translate(CW / 2, hipY + bob);
          g.transform(1, 0, sh_, 1, 0, 0);
          g.translate(-CW / 2, -(hipY + bob));
          if (dark) g.filter = 'brightness(0.84)';
          g.drawImage(im, 0, Math.round(im.height * 0.74), im.width, im.height - Math.round(im.height * 0.74), 0, hipY + bob - lift * 0.45, CW, legH - lift * 0.55);
          g.restore();
        }
        g.drawImage(im, 0, 0, im.width, Math.round(im.height * 0.75), 0, bob, CW, Math.round(chCarry * 0.75));
      } else {
        const half = im.width / 2;
        for (const side of [-1, 1]) {
          const liftN = Math.max(0, side < 0 ? stride : -stride);
          const lift = Math.pow(liftN, 1.15) * 4.2;
          const sx = side < 0 ? 0 : half;
          const dx = side < 0 ? 0 : CW / 2;
          g.drawImage(im, sx, Math.round(im.height * 0.74), half, im.height - Math.round(im.height * 0.74), dx, hipY + bob - lift * 0.38, CW / 2, legH - lift * 0.62);
        }
        g.drawImage(im, 0, 0, im.width, Math.round(im.height * 0.75), 0, bob, CW, Math.round(chCarry * 0.75));
      }
      put(`${keyPrefix}_${f}`, c0);
    }
  };

  const makeSpiritCanvas = (
    im: HTMLImageElement,
    stage: 0 | 1 | 2,
    bounceY: number,
    sparkle: string | null
  ): HTMLCanvasElement => {
    const W = 96;
    const H = 116;
    const [c, g] = makeCanvas(W, H);
    drawShadow(g, W / 2, 111, 20, 5, 0.2);
    const sc = stage >= 2 ? 1.03 : stage === 1 ? 0.96 : 0.90;
    const dw = im.width * sc;
    const dh = im.height * sc;
    g.drawImage(im, (W - dw) / 2, 112 - dh + bounceY, dw, dh);
    if (sparkle) {
      g.fillStyle = sparkle;
      g.beginPath();
      g.arc(W * 0.78, 22, 4.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(W * 0.78, 22, 2.1, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  };

  await Promise.all([
    loadImg(`${normBase}assets/sprites/coop_dirt_0.webp`).then(im => {
      if (im) {
        const c = scaled(im, im.width, im.height);
        put('coop_dirt_0', c);
        put('dirt', c);
      }
    }),
    loadImg(`${normBase}assets/sprites/coop_dirt_1.webp`).then(im => {
      if (im) put('coop_dirt_1', scaled(im, im.width, im.height));
    }),
    ...(['f', 'm'] as const).flatMap(g =>
      ([0, 1, 2] as const).map(d =>
        loadImg(`${normBase}assets/sprites/p_${g}_carry_${d}.webp`).then(im => {
          if (im) buildCarryWalkFrames(im, d, `p_${g}_carry_${d}`);
        })
      )
    ),
    // Redesigned Golden Retriever & Orange Tabby Cat sprites + empty pet bowl
    loadImg(`${normBase}assets/sprites/pet_bowl_empty.webp`).then(im => {
      if (im) put('pet_bowl_empty', scaled(im, im.width, im.height));
    }),
    ...(['dog', 'cat'] as const).flatMap(pk => [
      ...[0, 1, 2, 3].map(f =>
        loadImg(`${normBase}assets/sprites/pet_${pk}_walk_${f}.webp`).then(im => {
          if (im) {
            const c = scaled(im, im.width, im.height);
            put(`pet_${pk}_walk_${f}`, c);
            if (f === 0) put(`critter_${pk}__dig`, c);
          }
        })
      ),
      loadImg(`${normBase}assets/sprites/pet_${pk}_sit.webp`).then(im => {
        if (im) {
          const c = scaled(im, im.width, im.height);
          put(`pet_${pk}_sit`, c);
          put(`critter_${pk}`, c);
        }
      }),
      loadImg(`${normBase}assets/sprites/pet_${pk}_carry.webp`).then(im => {
        if (im) {
          const c = scaled(im, im.width, im.height);
          put(`pet_${pk}_carry`, c);
          put(`critter_${pk}__carry`, c);
        }
      }),
    ]),
    // Cohesive mochi rice spirits (identical body proportions across walk, angry, tired!)
    ...(['hom', 'niao', 'berry'] as const).flatMap(ty => [
      ...[0, 1].map(f =>
        loadImg(`${normBase}assets/sprites/sp_${ty}_walk_${f}.webp`).then(im => {
          if (!im) return;
          const by = f === 1 ? -1.5 : 0;
          put(`sp_${ty}_0_${f}`, makeSpiritCanvas(im, 0, by, null));
          put(`sp_${ty}_1_${f}`, makeSpiritCanvas(im, 1, by, 'rgba(140, 232, 130, 0.85)'));
          put(`sp_${ty}_2_${f}`, makeSpiritCanvas(im, 2, by, 'rgba(255, 224, 82, 0.92)'));
        })
      ),
      ...[0, 1].map(f =>
        loadImg(`${normBase}assets/sprites/sp_${ty}_angry_${f}.webp`).then(im => {
          if (!im) return;
          const c = makeSpiritCanvas(im, 0, f === 1 ? -1.5 : 0, null);
          put(`sp_${ty}_angry_${f}`, c);
          if (f === 0) put(`sp_${ty}__angry`, c);
        })
      ),
      ...[0, 1].map(f =>
        loadImg(`${normBase}assets/sprites/sp_${ty}_tired_${f}.webp`).then(im => {
          if (!im) return;
          const c = makeSpiritCanvas(im, 0, f === 1 ? 0.8 : 0, null);
          put(`sp_${ty}_tired_${f}`, c);
          if (f === 0) put(`sp_${ty}__tired`, c);
        })
      ),
    ]),
    // Preload Grandma Pha portrait so Continue/Import welcome dialog never shows a blank white frame (P2#2)
    loadImg(`${normBase}assets/portraits/yai_pha.jpg`),
  ]);

  Object.assign(SpriteCanvases, out);
  ArtState.art2Ready = true;
  void ART_SCALE;
  return Object.keys(out);
}
