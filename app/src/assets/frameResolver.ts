/* Consolidated Pre-Baked Atlas Frame Resolver (Phase 5.2).
 * Maps legacy single-texture keys (e.g. 'p_f_0_0', 'coop', 'deco423_fan', 'kf_sunbeams')
 * onto the 3 consolidated Phaser JSON Hash atlases ('world_entities', 'world_props', 'fx_ui'),
 * falling back cleanly to standalone runtime textures (e.g. lazy interiors, inc_dial_v3_*). */
import type Phaser from 'phaser';
import { FRAME_ATLAS, type AtlasKey } from './atlasIndex';

export interface ResolvedTex {
  texture: string;
  frame?: string | number;
}

export function getAssetBaseUrl(): string {
  const baseUrl = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

export function preloadWorldAtlases(scene: Phaser.Scene): void {
  const base = `${getAssetBaseUrl()}assets/atlases/`;
  if (!scene.textures.exists('world_entities')) {
    scene.load.atlas('world_entities', `${base}world_entities_atlas.webp`, `${base}world_entities_atlas.json`);
  }
  if (!scene.textures.exists('world_props')) {
    scene.load.atlas('world_props', `${base}world_props_atlas.webp`, `${base}world_props_atlas.json`);
  }
  if (!scene.textures.exists('fx_ui')) {
    scene.load.atlas('fx_ui', `${base}fx_ui_atlas.webp`, `${base}fx_ui_atlas.json`);
  }
  if (!scene.textures.exists('world_tileset')) {
    scene.load.image('world_tileset', `${base}world_tileset.webp`);
  }
  if (!scene.textures.exists('thai_v6')) {
    scene.load.atlas('thai_v6', `${base}thai_v6_atlas.webp`, `${base}thai_v6_atlas.json`);
  }
  if (!scene.textures.exists('cow_walk')) {
    scene.load.spritesheet('cow_walk', `${getAssetBaseUrl()}assets/sprites/cow_walk.webp`, {
      frameWidth: 128,
      frameHeight: 104,
    });
  }
}

export function atlasForKey(key: string): AtlasKey | null {
  return FRAME_ATLAS[key] ?? null;
}

export function resolveTex(scene: Phaser.Scene, key: string): ResolvedTex | null {
  if (!key || !scene.textures) return null;
  if (key.startsWith('cow_walk_') && scene.textures.exists?.('cow_walk')) {
    const idx = Number(key.slice(9));
    if (Number.isInteger(idx) && idx >= 0 && idx < 4) {
      return { texture: 'cow_walk', frame: idx };
    }
  }
  const atlas = FRAME_ATLAS[key];
  if (atlas && scene.textures.exists?.(atlas)) {
    if (typeof scene.textures.get === 'function') {
      const tex = scene.textures.get(atlas);
      if (tex?.has?.(key)) return { texture: atlas, frame: key };
    } else {
      return { texture: atlas, frame: key };
    }
  }
  if (scene.textures.exists?.(key)) return { texture: key };
  return null;
}

export function hasFrame(scene: Phaser.Scene, key: string): boolean {
  return resolveTex(scene, key) !== null;
}

export function texKeyOf(img: Phaser.GameObjects.Image): string {
  const fn = img.frame?.name;
  if (img.texture.key === 'cow_walk' && fn !== undefined && fn !== '__BASE') {
    return `cow_walk_${fn}`;
  }
  return fn && fn !== '__BASE' ? String(fn) : img.texture.key;
}

export function getFrameSize(scene: Phaser.Scene, key: string): { width: number; height: number } | null {
  const res = resolveTex(scene, key);
  if (!res || typeof scene.textures?.get !== 'function') return null;
  const tex = scene.textures.get(res.texture);
  if (!tex) return null;
  if (res.frame !== undefined) {
    const f = tex.get(res.frame);
    if (f) {
      return { width: f.realWidth || f.width, height: f.realHeight || f.height };
    }
  }
  const src = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | null;
  if (src && src.width > 0 && src.height > 0) {
    return { width: src.width, height: src.height };
  }
  return null;
}

export function applyTex(scene: Phaser.Scene, img: Phaser.GameObjects.Image, key: string): boolean {
  const res = resolveTex(scene, key);
  if (!res) return false;
  const curFrame = img.frame?.name;
  if (
    img.texture.key === res.texture &&
    (res.frame !== undefined ? String(curFrame) === String(res.frame) : curFrame === '__BASE' || !curFrame)
  ) {
    return true;
  }
  img.setTexture(res.texture, res.frame);
  return true;
}

export function addImg(scene: Phaser.Scene, x: number, y: number, key: string): Phaser.GameObjects.Image {
  const res = resolveTex(scene, key);
  if (res) return scene.add.image(x, y, res.texture, res.frame);
  return scene.add.image(x, y, '__WHITE');
}
