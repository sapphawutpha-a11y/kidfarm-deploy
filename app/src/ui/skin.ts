/* Standardized UI Skin Loader (Phase 5.2.1 — iOS Safari reliable data-URI decode).
 * Pre-decodes static public/assets/icons/ui_*.webp into in-memory PNG data URIs before
 * enabling html.skin42-ready, because iOS Safari can paint CSS border-image transparent
 * when given an undecoded external WebP URL via CSS custom properties. */
import { staticIconUrl } from '../assets';

const SKIN_VARS: ReadonlyArray<readonly [string, string]> = [
  ['--ui-panel', 'ui_panel'],
  ['--ui-header', 'ui_panel_header'],
  ['--ui-btn', 'ui_button'],
  ['--ui-btn-p', 'ui_button_pressed'],
  ['--ui-tab', 'ui_tab'],
  ['--ui-slot', 'ui_slot'],
];

const dataUriCache = new Map<string, string>();
let decoding = false;

function decodeToDataUri(url: string): Promise<string | null> {
  const cached = dataUriCache.get(url);
  if (cached) return Promise.resolve(cached);
  if (typeof Image === 'undefined' || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w <= 0 || h <= 0) { resolve(null); return; }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) { resolve(null); return; }
        ctx.drawImage(img, 0, 0);
        const uri = c.toDataURL('image/png');
        dataUriCache.set(url, uri);
        resolve(uri);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function applyDecodedVars(root: HTMLElement): boolean {
  let loaded = 0;
  let hasPanel = false;
  for (const [cssVar, packKey] of SKIN_VARS) {
    const src = staticIconUrl(packKey);
    const uri = src ? dataUriCache.get(src) : undefined;
    if (uri) {
      root.style.setProperty(cssVar, `url("${uri}")`);
      loaded++;
      if (packKey === 'ui_panel') hasPanel = true;
    }
  }
  const ready = loaded >= 2 && hasPanel;
  root.classList.toggle('skin42-ready', ready);
  return ready;
}

export function applyUiSkin(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  if (applyDecodedVars(root)) return true;

  if (!decoding && typeof Image !== 'undefined') {
    decoding = true;
    const urls = SKIN_VARS.map(([, key]) => staticIconUrl(key)).filter(Boolean);
    void Promise.all(urls.map(u => decodeToDataUri(u))).then(() => {
      decoding = false;
      applyDecodedVars(root);
    });
  }
  // Stay on opaque parchment .panel fallback until ui_panel is genuinely decoded.
  return false;
}
