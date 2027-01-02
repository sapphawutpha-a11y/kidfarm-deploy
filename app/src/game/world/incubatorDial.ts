/**
 * Diegetic Brass Incubator Dial Renderer (Phase 6.5.0 — R6A-P2-04 + R6B-P2-06).
 *
 * Generates and caches upright (0°), smooth anti-aliased 64×64 watercolor-ink
 * Phaser CanvasTextures (~16 KB VRAM each) mounted cleanly onto each coop level's
 * painted copper dome without jagged rotated pixel staircases or dark shadow bars:
 *   1. Per-level backdrop pixel anchors (`COOP_INCUBATOR_DIAL_ANCHORS`) for Coop Lv1–3.
 *   2. Neat non-overlapping egg silhouettes (1–3 slots: cream, golden, or dashed empty).
 *   3. Smooth curved amber progress arc around the warm parchment face.
 *   4. Snug upright brass countdown pill (`3d`/`2d`/`1d`/`!`) at top-right shoulder
 *      with blinking amber crown lamp.
 */
import type Phaser from 'phaser';
import { THAI_COZY_PALETTE } from '../../assets';
import { BALANCE, type GameState } from '../../core';

const FILTER_LINEAR = 0 as Phaser.Textures.FilterMode; // Phaser.Textures.FilterMode.LINEAR

/** Upright 0° angle across all coop levels so digits and circular bezel never staircase (R6A-P2-04). */
export const INCUBATOR_DIAL_BASE_ANGLE = 0;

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
  /** Dial canvas display width/height in 1024x768 backdrop pixels. */
  sizePx: number;
  /** Rotation angle in degrees (0° upright for clean anti-aliased readability). */
  angle: number;
}

/**
 * Single source of truth for incubator copper-dome anchors across all 3 coop levels
 * (measured directly on interior_coop418, interior_coop16, and interior_coop24 at 1024x768).
 */
export const COOP_INCUBATOR_DIAL_ANCHORS: Readonly<Record<1 | 2 | 3, IncubatorDomeAnchor>> = {
  // Coop Lv1 (interior_coop418): centered inside copper dome cap, upright 0° (R6B-P2-06 / R8 rim fix)
  1: { px: 832, py: 154, sizePx: 46, angle: INCUBATOR_DIAL_BASE_ANGLE },
  // Coop Lv2 (interior_coop16): centered on upright incubator dome cap, upright 0° (R6B-P2-06)
  2: { px: 904, py: 130, sizePx: 48, angle: INCUBATOR_DIAL_BASE_ANGLE },
  // Coop Lv3 (interior_coop24): centered inside copper dome cap, upright 0° (R6A-P2-04 / R8 rim fix)
  3: { px: 832, py: 154, sizePx: 46, angle: INCUBATOR_DIAL_BASE_ANGLE },
};

/** Canvas geometry constants for the 64x64 smooth watercolor-ink dial texture. */
const DIAL_CANVAS_SIZE = 64;
const SW_CX = 47;
const SW_CY = 15;
const SW_CROWN_CY = 5;

/** Normalized countdown badge center offset inside the 64x64 dial canvas (relative to center 32,32). */
const STOPWATCH_REL_X = (SW_CX - DIAL_CANVAS_SIZE / 2) / DIAL_CANVAS_SIZE;
const STOPWATCH_REL_Y = (SW_CY - DIAL_CANVAS_SIZE / 2) / DIAL_CANVAS_SIZE;

/** Normalized stopwatch crown lamp offset inside the 64x64 dial canvas. */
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
 * Computes the exact world-space position of the mini brass countdown badge center given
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
 * Resolves exact world-space dial position, proportional size, upright angle, and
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
    crownRadius: Math.max(0.65, size * 0.048),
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

function drawSmoothEgg(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  state: 'empty' | 'normal' | 'golden',
): void {
  const P = THAI_COZY_PALETTE;
  ctx.save();
  ctx.beginPath();
  // Organic egg silhouette (slightly narrower crown, fuller base)
  ctx.moveTo(cx, cy - ry);
  ctx.bezierCurveTo(cx + rx * 0.85, cy - ry * 0.9, cx + rx * 1.08, cy + ry * 0.25, cx, cy + ry);
  ctx.bezierCurveTo(cx - rx * 1.08, cy + ry * 0.25, cx - rx * 0.85, cy - ry * 0.9, cx, cy - ry);
  ctx.closePath();

  if (state === 'empty') {
    ctx.fillStyle = 'rgba(218, 194, 152, 0.36)';
    ctx.fill();
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = P.teakLight;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
    return;
  }

  const grad = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.35, 0.5, cx, cy, Math.max(rx, ry) * 1.25);
  if (state === 'golden') {
    grad.addColorStop(0, '#fff4b8');
    grad.addColorStop(0.55, P.brassLight);
    grad.addColorStop(1, '#b87a1c');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.6, P.creamSun);
    grad.addColorStop(1, '#dfc396');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = P.inkWood;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Warm specular droplet on upper-left of egg
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.3, cy - ry * 0.28, rx * 0.22, ry * 0.3, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fill();
  ctx.restore();
}

/**
 * Ensures the cached upright 64×64 smooth watercolor-ink brass gauge CanvasTexture
 * exists in Phaser's TextureManager (linear filtered, warm Thai Cozy palette, ~16 KB VRAM).
 */
export function ensureIncubatorDialTexture(scene: Phaser.Scene, summary: IncubatorDialSummary): string {
  const key = summary.textureKey;
  if (scene.textures.exists(key)) return key;

  const P = THAI_COZY_PALETTE;
  const size = DIAL_CANVAS_SIZE;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, size, size);

  const cx = 27;
  const cy = 36;
  const outerR = 20.5;
  const innerR = 16;

  // 1. Subtle soft contact rim around bezel (ZERO dark horizontal shadow bar over eggs!)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy + 1.2, outerR + 1.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(58, 34, 20, 0.22)';
  ctx.fill();
  ctx.restore();

  // 2. Small brass hanging loop at top of dial
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy - outerR - 2.2, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = P.brassLight;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = P.inkWood;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - outerR - 2.2, 1.3, 0, Math.PI * 2);
  ctx.fillStyle = P.inkWood;
  ctx.fill();
  ctx.restore();

  // 3. Smooth brushed-brass outer bezel
  ctx.save();
  const bezelGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  bezelGrad.addColorStop(0, '#fae29c');
  bezelGrad.addColorStop(0.48, P.brassMid);
  bezelGrad.addColorStop(1, '#8c5a26');
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = bezelGrad;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = P.inkWood;
  ctx.stroke();

  // Subtle brass bevel shine arc
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 2.1, Math.PI * 1.12, Math.PI * 1.56);
  ctx.strokeStyle = 'rgba(255, 250, 224, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.stroke();

  // 4. Warm cream parchment inner dial face
  const faceGrad = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, innerR);
  faceGrad.addColorStop(0, '#fffdf5');
  faceGrad.addColorStop(0.7, P.parchment);
  faceGrad.addColorStop(1, '#e6d0a6');
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#6e4522';
  ctx.stroke();

  // 5. Smooth curved progress arc along upper inner rim
  const arcR = innerR - 2.8;
  const arcStart = Math.PI * 0.88;
  const arcSpan = Math.PI * 1.24;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, arcStart, arcStart + arcSpan);
  ctx.strokeStyle = '#dfcca4';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  if (summary.progress > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, arcStart, arcStart + arcSpan * summary.progress);
    ctx.strokeStyle = summary.hasGolden ? '#f0a61a' : P.marigold;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // 6. Soft warm straw nest base
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8.5, 10.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.thatchWarm;
  ctx.fill();
  ctx.strokeStyle = '#8b5e34';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // 7. Cleanly spaced smooth eggs (1, 2, or 3 slots — zero overlap/clutter!)
  if (summary.slots === 1) {
    drawSmoothEgg(ctx, cx, cy + 2.2, 5.2, 6.8, summary.slotStates[0] ?? 'empty');
  } else if (summary.slots === 2) {
    drawSmoothEgg(ctx, cx - 5.2, cy + 2.8, 4.1, 5.4, summary.slotStates[0] ?? 'empty');
    drawSmoothEgg(ctx, cx + 5.2, cy + 2.8, 4.1, 5.4, summary.slotStates[1] ?? 'empty');
  } else {
    drawSmoothEgg(ctx, cx - 6.8, cy + 3.4, 3.4, 4.6, summary.slotStates[0] ?? 'empty');
    drawSmoothEgg(ctx, cx + 6.8, cy + 3.4, 3.4, 4.6, summary.slotStates[2] ?? 'empty');
    drawSmoothEgg(ctx, cx, cy + 1.8, 3.7, 5.0, summary.slotStates[1] ?? 'empty');
  }
  ctx.restore();

  // 8. Crisp upright brass countdown pill snug on top-right shoulder (never clips dome!)
  if (summary.filled > 0) {
    const bw = 24;
    const bh = 16;
    const bx = SW_CX - bw / 2;
    const by = SW_CY - bh / 2;
    const br = 7;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, br);
    const pillGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    pillGrad.addColorStop(0, '#fff9e6');
    pillGrad.addColorStop(1, '#f5d996');
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = P.inkWood;
    ctx.stroke();

    const lbl = summary.minDays > 0 ? `${Math.min(4, summary.minDays)}d` : '!';
    ctx.fillStyle = P.inkWood;
    ctx.font = '700 10.5px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl, SW_CX, SW_CY + 0.5);
    ctx.restore();
  }

  tex.refresh();
  tex.setFilter(FILTER_LINEAR);
  return key;
}

export const INCUBATOR_DIAL_TEX_PREFIX = 'inc_dial_v3_';

/** R6B-P3-21 fix: remove stale incubator dial canvas textures from Phaser TextureManager. */
export function cleanupIncubatorDialTextures(scene: Phaser.Scene, keepKey?: string): number {
  let removed = 0;
  try {
    const keys = scene.textures.getTextureKeys();
    for (const k of keys) {
      if (k.startsWith(INCUBATOR_DIAL_TEX_PREFIX) && k !== keepKey) {
        if (scene.textures.exists(k)) {
          scene.textures.remove(k);
          removed++;
        }
      }
    }
  } catch {
    /* ignore in headless/mocked scenes */
  }
  return removed;
}

