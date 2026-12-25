/* Runtime canvas/icon registry (Phase 5.2 — zero Base64 pack bloat). */
import { getAssetBaseUrl } from './frameResolver';
import { STATIC_ICONS } from './iconManifest';

export const ART_SCALE = 4;
export const WALK_FRAMES = 4;

export const SpriteCanvases: Record<string, HTMLCanvasElement> = {};
export const ArtPackKeys = new Set<string>();
export const RanchArtGemini = new Set<string>();

export interface ArtRuntimeState {
  playerWalkFrames: number;
  art2Ready: boolean;
  ready: Promise<void> | null;
}

export const ArtState: ArtRuntimeState = {
  playerWalkFrames: 4,
  art2Ready: true,
  ready: null,
};

export function iconDataUrl(key: string): string {
  if (STATIC_ICONS.has(key)) {
    return `${getAssetBaseUrl()}assets/icons/${key}.webp`;
  }
  const c = SpriteCanvases[key];
  if (!c) return '';
  try {
    return c.toDataURL();
  } catch {
    return '';
  }
}
