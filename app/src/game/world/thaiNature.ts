/**
 * Cohesive Thai Countryside Trees & Environmental Storytelling Props (Phase 5 / v6.0.0).
 *
 * Backed directly by the single compact 512x512 pre-baked WebP atlas
 * (`thai_v6_atlas.webp`, ~78 KB on disk, 1.0 MB GPU VRAM total, zero runtime
 * CanvasTexture overhead) painted in the exact soft watercolor/gouache style of
 * the farm's shrines, buildings, and trees.
 */
import type Phaser from 'phaser';

export const THAI_TREE_KEYS = [
  'thai_ratchaphruek',
  'thai_flamboyant',
  'thai_raintree',
  'thai_bamboo',
  'thai_banana',
] as const;

export const THAI_PROP_KEYS = [
  'thai_dragon_jar',
  'thai_coop_basket',
  'thai_bamboo_bench',
  'thai_clothesline',
  'thai_herb_pots',
  'thai_soup_pot',
  'thai_garland_stand',
  'thai_beach_shell',
] as const;

export const THAI_RESTORE_KEYS = [
  'thai_market_stall',
] as const;

export type ThaiNatureKey =
  | (typeof THAI_TREE_KEYS)[number]
  | (typeof THAI_PROP_KEYS)[number]
  | (typeof THAI_RESTORE_KEYS)[number];

/** Calibrated world-space display scales matching world_props atlas trees & village props. */
export const THAI_NATURE_SCALE: Readonly<Record<ThaiNatureKey, number>> = {
  thai_ratchaphruek: 0.34,
  thai_flamboyant: 0.34,
  thai_raintree: 0.37,
  thai_bamboo: 0.33,
  thai_banana: 0.31,
  thai_dragon_jar: 0.26,
  thai_coop_basket: 0.28,
  thai_bamboo_bench: 0.32,
  thai_clothesline: 0.32,
  thai_herb_pots: 0.27,
  thai_soup_pot: 0.28,
  thai_garland_stand: 0.29,
  thai_beach_shell: 0.38,
  thai_market_stall: 0.38,
};

export function isThaiNatureKey(key: string): key is ThaiNatureKey {
  return key in THAI_NATURE_SCALE;
}

/**
 * Ensures the pre-baked `thai_v6` atlas uses crisp NEAREST filtering once loaded
 * and synthesizes the tiny 32x24 detailed beach scallop shell (~3 KB VRAM, R6B-P3-08).
 */
export function ensureThaiNatureTextures(scene: Phaser.Scene): void {
  const tex = scene.textures?.exists?.('thai_v6') ? scene.textures.get('thai_v6') : null;
  if (tex && typeof tex.setFilter === 'function') {
    tex.setFilter(1 as Phaser.Textures.FilterMode);
  }
  if (scene.textures && !scene.textures.exists('thai_beach_shell') && typeof scene.textures.createCanvas === 'function') {
    const ct = scene.textures.createCanvas('thai_beach_shell', 32, 24);
    const ctx = ct?.getContext();
    if (ct && ctx) {
      ctx.clearRect(0, 0, 32, 24);
      // Warm sand grounding shadow
      ctx.fillStyle = 'rgba(130, 96, 58, 0.32)';
      ctx.beginPath();
      ctx.ellipse(16, 20.5, 11.5, 3.0, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cream-peach fluted scallop shell body
      const grad = ctx.createRadialGradient(14, 10, 2, 16, 14, 13);
      grad.addColorStop(0, '#fff7e8');
      grad.addColorStop(0.55, '#f4d3b8');
      grad.addColorStop(1, '#cf997c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(16, 20);
      ctx.quadraticCurveTo(5, 18, 5, 11);
      ctx.quadraticCurveTo(7, 4, 16, 4);
      ctx.quadraticCurveTo(25, 4, 27, 11);
      ctx.quadraticCurveTo(27, 18, 16, 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6b4535';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Fluted scallop ribs radiating from hinge
      ctx.strokeStyle = 'rgba(128, 78, 56, 0.55)';
      ctx.lineWidth = 1.1;
      for (const rx of [9, 12.5, 16, 19.5, 23]) {
        ctx.beginPath();
        ctx.moveTo(16, 19);
        ctx.quadraticCurveTo((16 + rx) * 0.5, 12, rx, 6.5);
        ctx.stroke();
      }
      // Hinge base ears + pearl specular highlight
      ctx.fillStyle = '#d9aa89';
      ctx.fillRect(13, 18.5, 6, 2.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(13, 9.5, 2.8, 1.4, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ct.refresh();
    }
  }
}
