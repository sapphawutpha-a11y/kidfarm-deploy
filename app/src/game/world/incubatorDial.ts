/**
 * Diegetic Brass Incubator Dial Renderer (Phase 5.17).
 *
 * Generates and caches high-contrast (256x256) watercolor-ink Phaser CanvasTextures
 * mounted directly onto the painted copper dome of each coop level's backdrop:
 *   1. Per-level backdrop pixel anchors (`COOP_INCUBATOR_DIAL_ANCHORS`) so Coop Lv1,
 *      Lv2, and Lv3 all align dead-center on their respective incubator dome caps.
 *   2. Egg count vs. total slots (1–3 slots: filled cream/gold eggs vs. dashed outlines).
 *   3. Golden egg shading when any golden egg is incubating.
 *   4. Curved amber progress arc around the center egg-in-nest.
 *   5. High-contrast mini brass stopwatch (`3d`/`2d`/`1d`) at top-right with a tiny
 *      blinking amber crown lamp (zero outer glow circles).
 */
import type Phaser from 'phaser';
import { BALANCE, type GameState } from '../../core';

/** Default isometric clockwise tilt (degrees) matching Coop Lv1 & Lv3's tilted copper dome. */
export const INCUBATOR_DIAL_BASE_ANGLE = 16;

/** Canonical interior backdrop resolution shared across all coop levels. */
export const COOP_BACKDROP_W = 1024;
export const COOP_BACKDROP_H = 768;

export interface BackdropRectTiles {
  x0: number;
  y0: number;
  w: number;
  h: number;
}

export interface IncubatorDomeAnchor {
  /** Center X of the copper dome cap in 1024x768 backdrop pixels. */
  px: number;
  /** Center Y of the copper dome cap in 1024x768 backdrop pixels. */
  py: number;
  /** Dial canvas display width/height in 1024x768 backdrop pixels (bezel = ~68.75% of sizePx). */
  sizePx: number;
  /** Clockwise tilt in degrees matching the incubator's dome perspective. */
  angle: number;
}

/**
 * Single source of truth for incubator copper-dome anchors across all 3 coop levels
 * (measured directly on interior_coop418, interior_coop16, and interior_coop24 at 1024x768).
 */
export const COOP_INCUBATOR_DIAL_ANCHORS: Readonly<Record<1 | 2 | 3, IncubatorDomeAnchor>> = {
  // Coop Lv1 (interior_coop418): tilted incubator top-right, brass dome cap at (842, 140)
  1: { px: 842, py: 140, sizePx: 68, angle: INCUBATOR_DIAL_BASE_ANGLE },
  // Coop Lv2 (interior_coop16): upright incubator top-right, round copper cap at (898, 112)
  2: { px: 900, py: 115, sizePx: 58, angle: 4 },
  // Coop Lv3 (interior_coop24): tilted incubator top-right, brass dome cap at (842, 140)
  3: { px: 842, py: 140, sizePx: 68, angle: INCUBATOR_DIAL_BASE_ANGLE },
};

/** Canvas geometry constants for the 256x256 dial texture. */
const DIAL_CANVAS_SIZE = 256;
const SW_CX = 194;
const SW_CY = 66;
const SW_R = 38;
const SW_CROWN_CY = SW_CY - SW_R - 8;

/** Normalized stopwatch center offset inside the 256x256 dial canvas (relative to center 128,128). */
const STOPWATCH_REL_X = (SW_CX - DIAL_CANVAS_SIZE / 2) / DIAL_CANVAS_SIZE;
const STOPWATCH_REL_Y = (SW_CY - DIAL_CANVAS_SIZE / 2) / DIAL_CANVAS_SIZE;

/** Normalized stopwatch crown lamp offset inside the 256x256 dial canvas. */
const STOPWATCH_CROWN_REL_X = (SW_CX - DIAL_CANVAS_SIZE / 2) / DIAL_CANVAS_SIZE;
const STOPWATCH_CROWN_REL_Y = (SW_CROWN_CY - DIAL_CANVAS_SIZE / 2) / DIAL_CANVAS_SIZE;

function rotateLocalOffset(
  dialX: number,
  dialY: number,
  dialSize: number,
  relX: number,
  relY: number,
  angleDeg: number,
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const lx = relX * dialSize;
  const ly = relY * dialSize;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: dialX + lx * cos - ly * sin,
    y: dialY + lx * sin + ly * cos,
  };
}

/**
 * Computes the exact world-space position of the mini brass stopwatch center given
 * the dial's world position, display size, and rotation angle (degrees).
 */
export function computeStopwatchWorldPos(
  dialX: number,
  dialY: number,
  dialSize: number,
  angleDeg = INCUBATOR_DIAL_BASE_ANGLE,
): { x: number; y: number } {
  return rotateLocalOffset(dialX, dialY, dialSize, STOPWATCH_REL_X, STOPWATCH_REL_Y, angleDeg);
}

/**
 * Computes the exact world-space position of the mini stopwatch's top crown lamp
 * so the blinking amber dot tracks the crown across all coop levels and dial sizes.
 */
export function computeStopwatchCrownPos(
  dialX: number,
  dialY: number,
  dialSize: number,
  angleDeg = INCUBATOR_DIAL_BASE_ANGLE,
): { x: number; y: number } {
  return rotateLocalOffset(dialX, dialY, dialSize, STOPWATCH_CROWN_REL_X, STOPWATCH_CROWN_REL_Y, angleDeg);
}

export interface ResolvedIncubatorDialLayout {
  x: number;
  y: number;
  size: number;
  angle: number;
  crownX: number;
  crownY: number;
  crownRadius: number;
}

/**
 * Resolves exact world-space dial position, proportional size, tilt angle, and
 * stopwatch crown lamp coordinates for any coop level (1, 2, or 3).
 */
export function resolveIncubatorDialLayout(
  coopLevel: number,
  imgRect: BackdropRectTiles,
  tileSize = 16,
): ResolvedIncubatorDialLayout {
  const lvl: 1 | 2 | 3 = coopLevel >= 3 ? 3 : coopLevel === 2 ? 2 : 1;
  const anchor = COOP_INCUBATOR_DIAL_ANCHORS[lvl];
  const worldW = imgRect.w * tileSize;
  const worldH = imgRect.h * tileSize;
  const x = imgRect.x0 * tileSize + (anchor.px / COOP_BACKDROP_W) * worldW;
  const y = imgRect.y0 * tileSize + (anchor.py / COOP_BACKDROP_H) * worldH;
  const size = (anchor.sizePx / COOP_BACKDROP_W) * worldW;
  const crown = computeStopwatchCrownPos(x, y, size, anchor.angle);
  return {
    x,
    y,
    size,
    angle: anchor.angle,
    crownX: crown.x,
    crownY: crown.y,
    crownRadius: Math.max(0.65, size * 0.052),
  };
}

/**
 * Computes the pulsing indicator light alpha & scale for the mini stopwatch.
 * Pulses steadily while incubating and slightly faster when 1 day remains.
 */
export function computeStopwatchBlink(
  timeMs: number,
  minDays: number,
): { alpha: number; scale: number } {
  const hatchingSoon = minDays > 0 && minDays <= 1;
  const periodMs = hatchingSoon ? 320 : 620;
  const wave = 0.5 + 0.5 * Math.sin(timeMs / periodMs);
  return {
    alpha: 0.18 + wave * 0.72,
    scale: 0.88 + wave * 0.28,
  };
}

export interface IncubatorDialState {
  slots: number;
  eggs: ReadonlyArray<Pick<GameState['incubator'][number], 'golden' | 'daysLeft'>>;
}

export interface IncubatorDialSummary {
  slots: number;
  filled: number;
  minDays: number;
  hasGolden: boolean;
  progress: number;
  slotStates: Array<'empty' | 'normal' | 'golden'>;
  textureKey: string;
}

/** Pure helper computing normalized dial state & cache key (unit-testable without DOM/Phaser). */
export function summarizeIncubatorDial(input: IncubatorDialState): IncubatorDialSummary {
  const slots = Math.max(1, Math.min(3, Math.floor(input.slots || 1)));
  const eggs = input.eggs.slice(0, slots);
  const filled = eggs.length;
  const minDays = filled > 0 ? Math.max(0, Math.min(...eggs.map(e => Math.max(0, Math.round(e.daysLeft))))) : 0;
  const hasGolden = eggs.some(e => e.golden);
  const maxDays = Math.max(1, BALANCE.INCUBATE_DAYS);
  const progress =
    filled > 0
      ? Math.max(0.22, Math.min(1, (maxDays - minDays + 0.55) / maxDays))
      : 0;

  const slotStates: Array<'empty' | 'normal' | 'golden'> = [];
  for (let i = 0; i < slots; i++) {
    const entry = eggs[i];
    if (!entry) slotStates.push('empty');
    else slotStates.push(entry.golden ? 'golden' : 'normal');
  }
  const slotSig = slotStates.map(st => (st === 'golden' ? 'g' : st === 'normal' ? 'n' : 'e')).join('');
  const textureKey = `inc_dial_v3_${slots}_${slotSig}_${minDays}d`;

  return { slots, filled, minDays, hasGolden, progress, slotStates, textureKey };
}

/** Draw a smooth upright egg path centered at (cx, cy) with radii (rx, ry). */
function traceEggPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.bezierCurveTo(cx + rx * 0.88, cy - ry * 0.92, cx + rx * 1.12, cy + ry * 0.25, cx + rx * 0.78, cy + ry * 0.78);
  ctx.bezierCurveTo(cx + rx * 0.45, cy + ry * 1.08, cx - rx * 0.45, cy + ry * 1.08, cx - rx * 0.78, cy + ry * 0.78);
  ctx.bezierCurveTo(cx - rx * 1.12, cy + ry * 0.25, cx - rx * 0.88, cy - ry * 0.92, cx, cy - ry);
  ctx.closePath();
}

/**
 * Ensures the cached 256x256 high-contrast watercolor-ink CanvasTexture for `summary`
 * exists in Phaser's TextureManager and returns its texture key.
 */
export function ensureIncubatorDialTexture(scene: Phaser.Scene, summary: IncubatorDialSummary): string {
  const key = summary.textureKey;
  if (scene.textures.exists(key)) return key;

  const size = DIAL_CANVAS_SIZE;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, size, size);

  const ink = '#341b0c';
  const cx = 120;
  const cy = 128;
  const outerR = 88;
  const innerR = 72;

  // 1. Soft warm shadow grounding the dial onto the copper dome
  ctx.save();
  ctx.fillStyle = 'rgba(42, 20, 8, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 79, 72, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Top brass hanging loop
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 12.5;
  ctx.beginPath();
  ctx.arc(cx, cy - outerR - 7, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ebb85f';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy - outerR - 7, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Brass mounting brackets clasping the dome (bottom-left & bottom-right)
  ctx.save();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * 66, cy + 62);
    ctx.rotate(side * 0.55);
    ctx.fillStyle = '#bd7b34';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-11, -8, 22, 23, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 4. Outer hand-painted brass bezel
  ctx.save();
  const brassGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  brassGrad.addColorStop(0, '#f8da92');
  brassGrad.addColorStop(0.45, '#d99842');
  brassGrad.addColorStop(0.85, '#995d24');
  brassGrad.addColorStop(1, '#c88738');
  ctx.fillStyle = brassGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 250, 226, 0.65)';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 6, Math.PI * 1.12, Math.PI * 1.56);
  ctx.stroke();
  ctx.restore();

  // 5. Crisp warm parchment-cream dial face
  ctx.save();
  const faceGrad = ctx.createRadialGradient(cx - 12, cy - 18, 10, cx, cy, innerR);
  faceGrad.addColorStop(0, '#fffef8');
  faceGrad.addColorStop(0.76, '#faecd0');
  faceGrad.addColorStop(1, '#e8cda0');
  ctx.fillStyle = faceGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 6. Curved amber progress arc around the nest
  const arcR = 57;
  const startAng = Math.PI * 0.85;
  const sweep = Math.PI * 1.30;
  const endAng = startAng + sweep;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#653f1e';
  ctx.lineWidth = 13.5;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, startAng, endAng);
  ctx.stroke();

  ctx.strokeStyle = '#eedcb7';
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, startAng, endAng);
  ctx.stroke();

  if (summary.progress > 0) {
    const progGrad = ctx.createLinearGradient(cx - arcR, cy, cx + arcR, cy - arcR);
    progGrad.addColorStop(0, '#ffd04f');
    progGrad.addColorStop(1, '#df7c1e');
    ctx.strokeStyle = progGrad;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, startAng, startAng + sweep * summary.progress);
    ctx.stroke();
  }
  ctx.restore();

  // 7. Cozy straw nest in center
  ctx.save();
  const nestY = cy + 12;
  ctx.fillStyle = '#c88732';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.ellipse(cx, nestY, 39, 15.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const wisps: Array<[number, number, number, number, string]> = [
    [-32, -2, -10, 7, '#f4cc74'],
    [-20, 5, 8, 10, '#9d601e'],
    [-8, -3, 22, 5, '#f4cc74'],
    [10, 4, 32, -3, '#9d601e'],
    [-26, 8, 4, 2, '#e4ac4e'],
    [2, 9, 28, 3, '#f4cc74'],
  ];
  ctx.lineCap = 'round';
  for (const [x1, y1, x2, y2, col] of wisps) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(cx + x1, nestY + y1);
    ctx.lineTo(cx + x2, nestY + y2);
    ctx.stroke();
  }
  ctx.restore();

  // 8. Center shaded watercolor egg (gold or warm ivory-cream)
  ctx.save();
  const eggCy = cy - 10;
  const eggGrad = ctx.createRadialGradient(cx - 10, eggCy - 14, 5, cx, eggCy, 36);
  if (summary.hasGolden) {
    eggGrad.addColorStop(0, '#fff8c4');
    eggGrad.addColorStop(0.55, '#f7c43e');
    eggGrad.addColorStop(1, '#bf7714');
  } else {
    eggGrad.addColorStop(0, '#ffffff');
    eggGrad.addColorStop(0.65, '#f7e6ca');
    eggGrad.addColorStop(1, '#d3ad7e');
  }
  traceEggPath(ctx, cx, eggCy, 24, 31);
  ctx.fillStyle = eggGrad;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
  ctx.beginPath();
  ctx.ellipse(cx - 7.5, eggCy - 11, 5.2, 9.2, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 9. High-contrast lower egg-slot cradle (1–3 slots: filled egg vs. crisp dashed hollow outline)
  ctx.save();
  const trayY = cy + 63;
  const trayW = summary.slots === 1 ? 58 : summary.slots === 2 ? 86 : 112;
  const trayH = 38;
  ctx.fillStyle = '#fff6e0';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.roundRect(cx - trayW / 2, trayY - trayH / 2, trayW, trayH, 19);
  ctx.fill();
  ctx.stroke();

  const spacing = 30;
  const startX = cx - ((summary.slots - 1) * spacing) / 2;
  for (let i = 0; i < summary.slots; i++) {
    const sx = startX + i * spacing;
    const st = summary.slotStates[i];
    ctx.save();
    traceEggPath(ctx, sx, trayY, 9.5, 12.2);
    if (st === 'empty') {
      ctx.fillStyle = 'rgba(198, 164, 114, 0.24)';
      ctx.fill();
      ctx.setLineDash([5, 3.5]);
      ctx.strokeStyle = '#6d4724';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    } else {
      const pipGrad = ctx.createRadialGradient(sx - 3, trayY - 4, 1, sx, trayY, 13);
      if (st === 'golden') {
        pipGrad.addColorStop(0, '#fff8bb');
        pipGrad.addColorStop(0.58, '#f5ba29');
        pipGrad.addColorStop(1, '#b56d0f');
      } else {
        pipGrad.addColorStop(0, '#ffffff');
        pipGrad.addColorStop(0.62, '#f8d694');
        pipGrad.addColorStop(1, '#cc9145');
      }
      ctx.fillStyle = pipGrad;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.6;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // 10. High-contrast top-right mini brass stopwatch (`3d`, `2d`, `1d`, or `!` when daysLeft === 0!)
  if (summary.filled > 0) {
    const wx = SW_CX;
    const wy = SW_CY;
    const wr = SW_R;

    ctx.save();
    // Stopwatch crown stem
    ctx.fillStyle = '#cf8d3b';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.roundRect(wx - 8, wy - wr - 13, 16, 14, 4.5);
    ctx.fill();
    ctx.stroke();

    // Brass stopwatch bezel
    const swGrad = ctx.createLinearGradient(wx - wr, wy - wr, wx + wr, wy + wr);
    swGrad.addColorStop(0, '#f9da8f');
    swGrad.addColorStop(0.6, '#d3903b');
    swGrad.addColorStop(1, '#92541d');
    ctx.fillStyle = swGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(wx, wy, wr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bright crisp cream-white face for maximum numeral contrast
    ctx.fillStyle = '#fffef8';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, wy, wr - 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ultra-legible bold countdown text (`3d`, `2d`, `1d`, or `!` when ready/coop full)
    const label = summary.minDays > 0 ? `${summary.minDays}d` : '!';
    ctx.font = '900 39px "Arial Black", "Mitr", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fffdf8';
    ctx.lineWidth = 3.5;
    ctx.strokeText(label, wx, wy + 2);
    ctx.fillStyle = '#1f0e04';
    ctx.fillText(label, wx, wy + 2);
    ctx.restore();
  }

  tex.refresh();
  return key;
}
