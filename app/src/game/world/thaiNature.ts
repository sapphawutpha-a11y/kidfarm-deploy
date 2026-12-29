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
  thai_market_stall: 0.38,
};

export function isThaiNatureKey(key: string): key is ThaiNatureKey {
  return key in THAI_NATURE_SCALE;
}

/**
 * Ensures the pre-baked `thai_v6` atlas uses crisp NEAREST filtering once loaded.
 * Zero extra runtime CanvasTextures allocated (saves ~420 KB RAM/VRAM vs v5.6.0).
 */
export function ensureThaiNatureTextures(scene: Phaser.Scene): void {
  const tex = scene.textures?.exists?.('thai_v6') ? scene.textures.get('thai_v6') : null;
  if (tex && typeof tex.setFilter === 'function') {
    tex.setFilter(1 as Phaser.Textures.FilterMode);
  }
}
