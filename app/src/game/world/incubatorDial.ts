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
import { THAI_COZY_PALETTE } from '../../assets';
import { BALANCE, type GameState } from '../../core';

const FILTER_NEAREST = 1 as Phaser.Textures.FilterMode; // Phaser.Textures.FilterMode.NEAREST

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

/** Crisp 3x5 bitmap glyphs for 16-bit pixel countdown badges (`1`, `2`, `3`, `4`, `d`, `!`). */
const PX_GLYPHS: Record<string, readonly string[]> = {
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  'd': ['001', '001', '111', '101', '111'],
  '!': ['010', '010', '010', '000', '010'],
};

function drawPxCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  outline?: string,
): void {
  const r2 = r * r;
  const ro2 = (r + 1) * (r + 1);
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 <= r2) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, 1, 1);
      } else if (outline && d2 <= ro2) {
        ctx.fillStyle = outline;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

function drawPxEgg(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  state: 'empty' | 'normal' | 'golden',
): void {
  const P = THAI_COZY_PALETTE;
  const fill = state === 'golden' ? P.brassLight : state === 'normal' ? P.creamSun : P.parchmentShade;
  const shade = state === 'golden' ? P.brassMid : state === 'normal' ? P.parchmentShade : P.teakLight;
  const border = state === 'empty' ? P.teakLight : P.inkWood;
  const mask = [
    '..O..',
    '.OFO.',
    'OFSFO',
    'OFFSO',
    '.OSO.',
    '..O..',
  ];
  const ox = Math.round(cx - 2);
  const oy = Math.round(cy - 3);
  for (let row = 0; row < mask.length; row++) {
    for (let col = 0; col < mask[row].length; col++) {
      const ch = mask[row][col];
      if (ch === '.') continue;
      ctx.fillStyle = ch === 'O' ? border : ch === 'S' ? shade : fill;
      ctx.fillRect(ox + col, oy + row, 1, 1);
    }
  }
  if (state !== 'empty') {
    ctx.fillStyle = P.creamSun;
    ctx.fillRect(ox + 1, oy + 2, 1, 1);
  }
}

function drawPxGlyphs(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, color: string): void {
  const chars = text.split('');
  const totalW = chars.length * 4 - 1;
  let ox = Math.round(cx - totalW / 2);
  const oy = Math.round(cy - 2);
  ctx.fillStyle = color;
  for (const ch of chars) {
    const g = PX_GLYPHS[ch] ?? PX_GLYPHS['!'];
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < g[r].length; c++) {
        if (g[r][c] === '1') ctx.fillRect(ox + c, oy + r, 1, 1);
      }
    }
    ox += 4;
  }
}

/**
 * Ensures the cached crisp 32x32 16-bit Pixel Art CanvasTexture for `summary`
 * exists in Phaser's TextureManager (Nearest-Neighbor, Master Palette, 64x less VRAM than 256x256).
 */
export function ensureIncubatorDialTexture(scene: Phaser.Scene, summary: IncubatorDialSummary): string {
  const key = summary.textureKey;
  if (scene.textures.exists(key)) return key;

  const P = THAI_COZY_PALETTE;
  const size = 32;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);

  const cx = 15;
  const cy = 16;

  // 1. Grounding shadow & top brass ring
  ctx.fillStyle = P.inkDeep;
  ctx.fillRect(9, 27, 13, 2);
  ctx.fillStyle = P.inkWood;
  ctx.fillRect(13, 2, 5, 3);
  ctx.fillStyle = P.brassLight;
  ctx.fillRect(14, 3, 3, 1);

  // 2. Brass outer bezel + warm parchment inner face
  drawPxCircle(ctx, cx, cy, 10, P.brassMid, P.inkWood);
  ctx.fillStyle = P.goldShine;
  ctx.fillRect(9, 8, 3, 1);
  ctx.fillRect(8, 9, 1, 2);
  drawPxCircle(ctx, cx, cy, 8, P.parchment, P.inkWood);

  // 3. Stepped pixel progress ticks along upper dial arc (7 segments)
  const segCount = 7;
  const litSegs = Math.round(summary.progress * segCount);
  for (let i = 0; i < segCount; i++) {
    const a = Math.PI * 0.9 + (i / (segCount - 1)) * Math.PI * 1.2;
    const tx = Math.round(cx + Math.cos(a) * 6.5);
    const ty = Math.round(cy + Math.sin(a) * 6.5);
    ctx.fillStyle = i < litSegs ? P.marigold : P.parchmentShade;
    ctx.fillRect(tx, ty, 1, 1);
  }

  // 4. Pixel straw nest + eggs (1..3 slots)
  ctx.fillStyle = P.teakLight;
  ctx.fillRect(10, 20, 11, 2);
  ctx.fillStyle = P.thatchWarm;
  ctx.fillRect(11, 19, 9, 2);

  if (summary.slots === 1) {
    drawPxEgg(ctx, cx, cy + 1, summary.slotStates[0] ?? 'empty');
  } else if (summary.slots === 2) {
    drawPxEgg(ctx, cx - 3, cy + 1, summary.slotStates[0] ?? 'empty');
    drawPxEgg(ctx, cx + 3, cy + 1, summary.slotStates[1] ?? 'empty');
  } else {
    drawPxEgg(ctx, cx - 4, cy + 2, summary.slotStates[0] ?? 'empty');
    drawPxEgg(ctx, cx, cy, summary.slotStates[1] ?? 'empty');
    drawPxEgg(ctx, cx + 4, cy + 2, summary.slotStates[2] ?? 'empty');
  }

  // 5. Crisp pixel stopwatch countdown badge at top-right when incubating
  if (summary.filled > 0) {
    const wx = 24;
    const wy = 8;
    drawPxCircle(ctx, wx, wy, 5, P.brassLight, P.inkWood);
    drawPxCircle(ctx, wx, wy, 4, P.creamSun);
    const lbl = summary.minDays > 0 ? `${Math.min(4, summary.minDays)}d` : '!';
    drawPxGlyphs(ctx, lbl, wx, wy, P.inkWood);
  }

  tex.refresh();
  tex.setFilter(FILTER_NEAREST);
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

