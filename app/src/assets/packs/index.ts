/* Lazy ESM loader for all illustrated art packs (emitted as separate cacheable Vite chunks). */
import type { ArtPackMap, LoadedArtPacks } from './types';

let cached: LoadedArtPacks | null = null;
let loading: Promise<LoadedArtPacks> | null = null;

export function getLoadedPacks(): LoadedArtPacks | null {
  return cached;
}

export function findPackSrc(key: string): string {
  if (!cached) return '';
  for (const p of [
    cached.pack423,
    cached.pack420,
    cached.pack418,
    cached.pack48,
    cached.pack42,
    cached.pack40,
    cached.pack34,
    cached.pack2,
    cached.pack,
  ]) {
    const entry = p[key];
    if (entry && entry.src) return entry.src;
  }
  return '';
}

export async function loadAllArtPacks(): Promise<LoadedArtPacks> {
  if (cached) return cached;
  if (loading) return loading;
  loading = Promise.all([
    import('./pack'),
    import('./pack2'),
    import('./pack3'),
    import('./pack34'),
    import('./pack40'),
    import('./pack42'),
    import('./pack48'),
    import('./pack418'),
    import('./pack420'),
    import('./pack423'),
  ]).then(([p, p2, p3, p34, p40, p42, p48, p418, p420, p423]) => {
    const mergedPack2: ArtPackMap = { ...p2.default, ...p3.default };
    for (const [k, v] of Object.entries(p34.default)) {
      if (k.startsWith('icon_') || k.startsWith('interior_')) mergedPack2[k] = v;
    }
    cached = {
      pack: p.default,
      pack2: mergedPack2,
      pack34: p34.default,
      pack40: p40.default,
      pack42: p42.default,
      pack48: p48.default,
      pack418: p418.default,
      pack420: p420.default,
      pack423: p423.default,
    };
    return cached;
  });
  return loading;
}

export type { ArtEntry, ArtPackMap, LoadedArtPacks } from './types';
