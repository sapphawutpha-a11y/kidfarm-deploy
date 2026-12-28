/**
 * 16-bit Pixel Art Procedural Textures for Deep-Sea FishingScene (Phase 5.5.0).
 *
 * Replaces mismatched AI watercolor island backdrops with crisp Nearest-Neighbor
 * 16-bit Thai coastal pixel art locked to THAI_COZY_PALETTE:
 *   - 320x72 Thai Andaman/Gulf Limestone Karst panoramas (3 islands)
 *   - 160x56 Thai wooden longtail fishing boat bow with 3-color silk ribbons
 *
 * Memory budget: ~25 KB total GPU texture memory, cleaned up on scene shutdown.
 */
import type Phaser from 'phaser';
import type { IslandId } from '../../core';
import { THAI_COZY_PALETTE } from '../../assets/palette';

const FILTER_NEAREST = 1 as Phaser.Textures.FilterMode; // Phaser.Textures.FilterMode.NEAREST

export const KARST_TEX_PREFIX = 'kf_px_karst_';
export const BOAT_BOW_TEX_KEY = 'kf_px_boat_bow';

interface KarstTheme {
  farRock: string;
  midRock: string;
  nearRock: string;
  rockHi: string;
  foliageDark: string;
  foliageMid: string;
  foliageHi: string;
  sand: string;
  accent: string;
}

const KARST_THEMES: Readonly<Record<IslandId, KarstTheme>> = {
  coral_bay: {
    farRock: THAI_COZY_PALETTE.karstFar,
    midRock: THAI_COZY_PALETTE.karstMid,
    nearRock: THAI_COZY_PALETTE.soilWet,
    rockHi: THAI_COZY_PALETTE.soilLight,
    foliageDark: THAI_COZY_PALETTE.leafDeep,
    foliageMid: THAI_COZY_PALETTE.leafMid,
    foliageHi: THAI_COZY_PALETTE.leafSun,
    sand: THAI_COZY_PALETTE.sandWarm,
    accent: THAI_COZY_PALETTE.brassLight,
  },
  deep_trench: {
    farRock: THAI_COZY_PALETTE.shadowStone,
    midRock: THAI_COZY_PALETTE.inkDeep,
    nearRock: THAI_COZY_PALETTE.shadowSea,
    rockHi: THAI_COZY_PALETTE.karstFar,
    foliageDark: THAI_COZY_PALETTE.shadowGreen,
    foliageMid: THAI_COZY_PALETTE.leafDeep,
    foliageHi: THAI_COZY_PALETTE.mossCool,
    sand: THAI_COZY_PALETTE.karstFar,
    accent: THAI_COZY_PALETTE.chiliRed,
  },
  emerald_abyss: {
    farRock: THAI_COZY_PALETTE.mossCool,
    midRock: THAI_COZY_PALETTE.shadowGreen,
    nearRock: THAI_COZY_PALETTE.shadowSea,
    rockHi: THAI_COZY_PALETTE.bambooLeaf,
    foliageDark: THAI_COZY_PALETTE.shadowGreen,
    foliageMid: THAI_COZY_PALETTE.mossCool,
    foliageHi: THAI_COZY_PALETTE.mintAccent,
    sand: THAI_COZY_PALETTE.leafSun,
    accent: THAI_COZY_PALETTE.seaFoam,
  },
};

function drawPixelKarstSpire(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  bodyCol: string,
  hiCol: string,
  folDark: string,
  folMid: string,
  folHi: string,
  seed: number
): void {
  const halfW = Math.floor(w / 2);
  for (let row = 0; row < h; row++) {
    const t = row / Math.max(1, h - 1); // 0 = sharp peak, 1 = sea base
    // Authentic Krabi / Phang-Nga steep jagged karst tower silhouette (tapered peak -> sheer vertical limestone face -> subtle sea undercut)
    const peakTaper = t < 0.25 ? 0.22 + (t / 0.25) * 0.54 : 0.76 + Math.sin((t - 0.25) * Math.PI * 0.85) * 0.22;
    const undercut = t > 0.86 ? (t - 0.86) * 1.1 : 0;
    const ridgeNoise = (((row * 5 + seed * 11) % 5) - 2) * (t < 0.3 ? 0.45 : 0.65);
    const rw = Math.max(2, Math.round(halfW * (peakTaper - undercut) + ridgeNoise));
    const y = baseY - h + row;
    const x0 = cx - rw;
    const x1 = cx + rw;
    ctx.fillStyle = bodyCol;
    ctx.fillRect(x0, y, x1 - x0, 1);

    // Crisp sunlit left cliff face
    if (rw >= 4 && row > 3) {
      ctx.fillStyle = hiCol;
      const hiW = Math.max(1, Math.floor(rw * 0.26));
      ctx.fillRect(x0 + 1, y, hiW, 1);
    }

    // Irregular tropical cliff-top jungle tufts (clinging asymmetrically to top 28% of karst peak)
    const canopyCutoff = 0.26 + ((seed % 3) * 0.04);
    if (t < canopyCutoff) {
      ctx.fillStyle = t < 0.10 ? folHi : t < 0.18 ? folMid : folDark;
      ctx.fillRect(x0, y, x1 - x0, 1);
      if (t < 0.12 && rw >= 3) {
        ctx.fillStyle = folHi;
        ctx.fillRect(x0 + 1, y - 1, Math.max(2, Math.floor((x1 - x0) * 0.48)), 1);
      }
    }
  }
}

function drawTinyPixelPalm(ctx: CanvasRenderingContext2D, x: number, y: number, theme: KarstTheme): void {
  ctx.fillStyle = THAI_COZY_PALETTE.teakMid;
  ctx.fillRect(x, y - 5, 1, 5);
  ctx.fillRect(x + 1, y - 7, 1, 3);
  ctx.fillStyle = theme.foliageMid;
  ctx.fillRect(x - 2, y - 8, 6, 1);
  ctx.fillRect(x - 1, y - 9, 4, 1);
  ctx.fillStyle = theme.foliageHi;
  ctx.fillRect(x, y - 9, 2, 1);
  ctx.fillStyle = theme.foliageDark;
  ctx.fillRect(x - 3, y - 7, 2, 1);
  ctx.fillRect(x + 3, y - 7, 2, 1);
}

/**
 * Creates & caches a crisp 320x72 16-bit Thai Limestone Karst parallax panorama.
 * FilterMode is strictly NEAREST so every pixel stays razor-sharp when upscaled.
 */
export function ensureKarstParallaxTexture(scene: Phaser.Scene, island: IslandId): string {
  const key = `${KARST_TEX_PREFIX}${island}`;
  if (scene.textures.exists(key)) return key;

  const W = 320;
  const H = 72;
  const ct = scene.textures.createCanvas(key, W, H);
  if (!ct) return key;

  const ctx = ct.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  const th = KARST_THEMES[island];
  const baseY = H - 2;

  // Far misty karst ridge silhouette (Layer 2a)
  const farSpireSets: Readonly<Record<IslandId, Array<[number, number, number]>>> = {
    coral_bay: [
      [34, 44, 24],
      [88, 36, 20],
      [164, 52, 28],
      [234, 42, 22],
      [292, 38, 19],
    ],
    deep_trench: [
      [28, 36, 30],
      [112, 48, 34],
      [206, 44, 32],
      [284, 38, 28],
    ],
    emerald_abyss: [
      [42, 46, 32],
      [130, 56, 36],
      [218, 50, 34],
      [290, 44, 26],
    ],
  };

  for (let i = 0; i < farSpireSets[island].length; i++) {
    const [cx, w, h] = farSpireSets[island][i];
    drawPixelKarstSpire(ctx, cx, baseY, w, h, th.farRock, th.farRock, th.farRock, th.farRock, th.farRock, i + 3);
  }

  // Midground signature Thai limestone karsts (Layer 2b)
  const midSpireSets: Readonly<Record<IslandId, Array<[number, number, number]>>> = {
    coral_bay: [
      [56, 42, 36],
      [124, 28, 28],
      [212, 48, 42],
      [264, 30, 26],
    ],
    deep_trench: [
      [62, 34, 46],
      [158, 42, 52],
      [252, 32, 44],
    ],
    emerald_abyss: [
      [68, 44, 48],
      [166, 52, 54],
      [260, 40, 44],
    ],
  };

  for (let i = 0; i < midSpireSets[island].length; i++) {
    const [cx, w, h] = midSpireSets[island][i];
    drawPixelKarstSpire(ctx, cx, baseY, w, h, th.midRock, th.rockHi, th.foliageDark, th.foliageMid, th.foliageHi, i + 17);
  }

  // Island-specific landmark touches (16-bit storytelling!)
  if (island === 'coral_bay') {
    // Warm golden sandy cove + tiny pixel palm trees at base of central karsts
    ctx.fillStyle = th.sand;
    ctx.fillRect(42, baseY - 3, 28, 3);
    ctx.fillRect(198, baseY - 3, 30, 3);
    drawTinyPixelPalm(ctx, 48, baseY - 3, th);
    drawTinyPixelPalm(ctx, 206, baseY - 3, th);
    drawTinyPixelPalm(ctx, 220, baseY - 3, th);
  } else if (island === 'deep_trench') {
    // Distant coastal Thai lighthouse tower on central sea stack
    ctx.fillStyle = THAI_COZY_PALETTE.creamSun;
    ctx.fillRect(156, baseY - 59, 4, 8);
    ctx.fillStyle = th.accent;
    ctx.fillRect(156, baseY - 57, 4, 2);
    ctx.fillStyle = THAI_COZY_PALETTE.goldShine;
    ctx.fillRect(157, baseY - 61, 2, 2);
  } else {
    // Emerald Abyss natural limestone sea arch carve-out + turquoise water shimmer inside arch
    ctx.clearRect(160, baseY - 12, 12, 12);
    ctx.fillStyle = th.accent;
    ctx.fillRect(161, baseY - 2, 10, 2);
    drawTinyPixelPalm(ctx, 74, baseY - 46, th);
    drawTinyPixelPalm(ctx, 256, baseY - 42, th);
  }

  // Crisp pixel shoreline foam line at bottom of every island
  ctx.fillStyle = THAI_COZY_PALETTE.seaFoam;
  for (let x = 0; x < W; x += 2) {
    const alpha = ctx.getImageData(x, baseY - 2, 1, 1).data[3];
    if (alpha > 0) {
      ctx.fillRect(x, baseY, 2, 1);
    }
  }

  ct.refresh();
  ct.setFilter(FILTER_NEAREST);
  return key;
}

/**
 * Creates & caches a crisp 160x56 16-bit pixel-art Thai wooden longtail boat bow
 * with dark teak outlines, warm deck planks, and 3-color Thai silk bow ribbons.
 */
export function ensureBoatBowTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(BOAT_BOW_TEX_KEY)) return BOAT_BOW_TEX_KEY;

  const W = 160;
  const H = 56;
  const ct = scene.textures.createCanvas(BOAT_BOW_TEX_KEY, W, H);
  if (!ct) return BOAT_BOW_TEX_KEY;

  const ctx = ct.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  const ink = THAI_COZY_PALETTE.inkWood;
  const darkWood = THAI_COZY_PALETTE.teakDark;
  const midWood = THAI_COZY_PALETTE.teakMid;
  const lightWood = THAI_COZY_PALETTE.teakLight;
  const goldTrim = THAI_COZY_PALETTE.bambooGold;
  const plankHi = THAI_COZY_PALETTE.parchmentShade;

  // 1. Classic curved Thai longtail wooden prow post (หัวเรือหางยาว) at left-front (x=14..28)
  const prowCols: Array<[number, number, number]> = [
    [16, 4, 7],
    [15, 7, 8],
    [15, 10, 8],
    [16, 13, 8],
    [17, 16, 9],
    [19, 19, 9],
    [21, 22, 10],
    [23, 25, 11],
  ];
  for (const [px, py, pw] of prowCols) {
    ctx.fillStyle = ink;
    ctx.fillRect(px - 1, py, pw + 2, 4);
    ctx.fillStyle = darkWood;
    ctx.fillRect(px, py + 1, pw, 3);
    ctx.fillStyle = midWood;
    ctx.fillRect(px + 1, py + 1, Math.max(2, pw - 3), 2);
    ctx.fillStyle = goldTrim;
    ctx.fillRect(px + 1, py + 1, 2, 1);
  }
  // Golden prow finial cap
  ctx.fillStyle = ink;
  ctx.fillRect(15, 2, 9, 4);
  ctx.fillStyle = THAI_COZY_PALETTE.brassLight;
  ctx.fillRect(16, 3, 7, 2);
  ctx.fillStyle = THAI_COZY_PALETTE.goldShine;
  ctx.fillRect(17, 3, 3, 1);

  // 2. Iconic 3-color Thai silk bow ribbons (ผ้าผูกหัวเรือสามสี: red, marigold, mint) fluttering on prow!
  // Garland tie around prow neck
  ctx.fillStyle = THAI_COZY_PALETTE.brassLight;
  ctx.fillRect(15, 12, 9, 2);
  ctx.fillStyle = THAI_COZY_PALETTE.chiliRed;
  ctx.fillRect(16, 14, 7, 2);
  // Fluttering silk tails streaming gently left
  ctx.fillStyle = THAI_COZY_PALETTE.chiliRed;
  ctx.fillRect(10, 14, 6, 2);
  ctx.fillRect(6, 15, 5, 2);
  ctx.fillStyle = THAI_COZY_PALETTE.brassLight;
  ctx.fillRect(9, 16, 7, 2);
  ctx.fillRect(4, 18, 6, 2);
  ctx.fillStyle = THAI_COZY_PALETTE.mintAccent;
  ctx.fillRect(11, 18, 6, 2);
  ctx.fillRect(7, 20, 5, 2);

  // 3. Sweeping Wooden Gunwale & Deck (y=26..55, spanning x=18..156)
  for (let row = 0; row < 30; row++) {
    const y = 26 + row;
    const leftEdge = Math.max(12, Math.round(22 - row * 0.35));
    const rightEdge = Math.min(W, Math.round(146 + row * 0.6));
    // Outer teak ink outline
    ctx.fillStyle = ink;
    ctx.fillRect(leftEdge - 2, y, rightEdge - leftEdge + 4, 1);

    if (row < 4) {
      // Raised rounded teak gunwale rim
      ctx.fillStyle = row === 0 ? goldTrim : row === 1 ? lightWood : midWood;
      ctx.fillRect(leftEdge, y, rightEdge - leftEdge, 1);
    } else if (row < 18) {
      // Warm interior wooden deck where Rice Spirits sit & cheer!
      const isSeam = (row - 4) % 4 === 0;
      ctx.fillStyle = isSeam ? darkWood : row < 10 ? plankHi : goldTrim;
      ctx.fillRect(leftEdge + 2, y, rightEdge - leftEdge - 4, 1);
      // Side gunwale thickness
      ctx.fillStyle = darkWood;
      ctx.fillRect(leftEdge, y, 3, 1);
    } else {
      // Lower boat hull planking near waterline
      const isPlank = row % 4 === 0;
      ctx.fillStyle = isPlank ? ink : row % 8 < 4 ? midWood : darkWood;
      ctx.fillRect(leftEdge, y, rightEdge - leftEdge, 1);
      // Brass nail accents along hull seam
      if (isPlank) {
        ctx.fillStyle = goldTrim;
        for (let nx = leftEdge + 12; nx < rightEdge - 8; nx += 18) {
          ctx.fillRect(nx, y - 1, 2, 1);
        }
      }
    }
  }

  // Vertical deck plank joints & bench cleat for Rice Spirits
  ctx.fillStyle = darkWood;
  for (let bx = 42; bx <= 136; bx += 22) {
    ctx.fillRect(bx, 30, 1, 14);
  }
  // Wooden thwart bench seat across deck (y=36..41)
  ctx.fillStyle = ink;
  ctx.fillRect(34, 35, 96, 8);
  ctx.fillStyle = lightWood;
  ctx.fillRect(35, 36, 94, 5);
  ctx.fillStyle = plankHi;
  ctx.fillRect(36, 36, 92, 1);
  ctx.fillStyle = midWood;
  ctx.fillRect(35, 40, 94, 2);

  // Coiled mooring rope on bow deck (left side)
  ctx.fillStyle = ink;
  ctx.fillRect(24, 31, 10, 7);
  ctx.fillStyle = THAI_COZY_PALETTE.sandWarm;
  ctx.fillRect(25, 32, 8, 5);
  ctx.fillStyle = THAI_COZY_PALETTE.bambooGold;
  ctx.fillRect(27, 33, 4, 3);

  ct.refresh();
  ct.setFilter(FILTER_NEAREST);
  return BOAT_BOW_TEX_KEY;
}
