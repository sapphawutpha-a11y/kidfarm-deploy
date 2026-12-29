/* Unified Asset Pipeline entry point (Phase 5.2 — Pre-Baked Atlases & Static WebP Icons).
 * Eliminates 8.72 MB of Base64 JS art-pack chunks from the runtime bundle:
 *   - World sprites load from 3 WebP JSON Hash atlases + 1 extruded tileset via preloadWorldAtlases().
 *   - DOM UI icons resolve directly to static public/assets/icons/<key>.webp URLs (0 MB JS Heap, zero toDataURL). */
import { ArtState, SpriteCanvases } from './artRegistry';
import { getAssetBaseUrl } from './frameResolver';
import { STATIC_ICONS } from './iconManifest';

export interface ProceduralSpriteApi {
  Sprites: {
    all: () => Record<string, HTMLCanvasElement>;
    iconDataURL: (key: string) => string;
    loadArtPack: () => Promise<string[]>;
    makeTools: () => Record<string, HTMLCanvasElement>;
    SCALE: number;
  };
  Sprites2: {
    all: () => Record<string, HTMLCanvasElement>;
  };
}

export function getSpriteApi(): ProceduralSpriteApi | null {
  return null;
}

export function staticIconUrl(key: string): string {
  if (!key || !STATIC_ICONS.has(key)) return '';
  return `${getAssetBaseUrl()}assets/icons/${key}.webp`;
}

export function bootstrapArt(): Promise<void> {
  if (ArtState.ready) return ArtState.ready;
  ArtState.playerWalkFrames = 4;
  ArtState.art2Ready = true;
  ArtState.ready = Promise.resolve();
  return ArtState.ready;
}

const COIN_SVG_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='10' fill='%23ffd84a' stroke='%235b3848' stroke-width='2'/%3E%3Ccircle cx='12' cy='12' r='7' fill='%23ffec8b' stroke='%23d49b24' stroke-width='1.5'/%3E%3Ctext x='12' y='16' text-anchor='middle' font-family='sans-serif' font-size='11' font-weight='bold' fill='%237a4e12'%3E%E0%B8%BF%3C/text%3E%3C/svg%3E";

function svgUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Distinct SVG icons for Phase 5.06 (R10-08 dishes, R10-13 saplings, carpenter & prestige)
const DISH_SVG_URIS: Record<string, string> = {
  cha_yen: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="19" y="2" width="2.5" height="10" rx="1" fill="#e85d75" stroke="#3a2214" stroke-width="1.2" transform="rotate(14 20 7)"/><path d="M9 10h14l-2 18H11z" fill="#e06d24" stroke="#3a2214" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 10h13l-.6 5H10.1z" fill="#fff3dc"/><rect x="12" y="13" width="3.5" height="3.5" rx="0.8" fill="#ffffff" opacity="0.85"/><rect x="16.5" y="15" width="3.5" height="3.5" rx="0.8" fill="#ffffff" opacity="0.75"/><path d="M8 10h16" stroke="#3a2214" stroke-width="2" stroke-linecap="round"/></svg>`),
  khanom_khai: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="23" rx="12" ry="5" fill="#fff6e6" stroke="#3a2214" stroke-width="1.6"/><ellipse cx="11.5" cy="19.5" rx="4.5" ry="3.4" fill="#f0b038" stroke="#3a2214" stroke-width="1.5"/><ellipse cx="20.5" cy="19.5" rx="4.5" ry="3.4" fill="#f0b038" stroke="#3a2214" stroke-width="1.5"/><ellipse cx="16" cy="15.5" rx="4.8" ry="3.6" fill="#ffca52" stroke="#3a2214" stroke-width="1.5"/><path d="M14 14.5c1-1 3-1 4 0" stroke="#9e5c16" stroke-width="1.2" fill="none" stroke-linecap="round"/></svg>`),
  khai_cheese: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="21" rx="13" ry="6.5" fill="#fff8ec" stroke="#3a2214" stroke-width="1.6"/><path d="M7 19c1-7 17-7 18 0-3 4-15 4-18 0z" fill="#f7c844" stroke="#3a2214" stroke-width="1.6"/><path d="M11 16c2 2 8 2 10 0l-1 4c-2.5 2-6.5 2-8 0z" fill="#ffe878" stroke="#c88418" stroke-width="1.2"/><circle cx="13" cy="18" r="1.2" fill="#5aa854"/><circle cx="19" cy="17.5" r="1.1" fill="#e05a3a"/></svg>`),
  khaopad_cheese: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M5 17h22c-1 8-6 11-11 11S6 25 5 17z" fill="#e87a5a" stroke="#3a2214" stroke-width="1.6"/><path d="M6 17c1-7 19-7 20 0z" fill="#f2c45a" stroke="#3a2214" stroke-width="1.5"/><path d="M10 13c2-2 10-2 12 0-1 3-11 3-12 0z" fill="#fff099"/><circle cx="12" cy="15" r="1.2" fill="#5aa854"/><circle cx="17" cy="14" r="1.2" fill="#d9534f"/><circle cx="20" cy="15.5" r="1.2" fill="#5aa854"/></svg>`),
  tom_hed: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M6 16h20c0 8-4.5 11-10 11S6 24 6 16z" fill="#8c5432" stroke="#3a2214" stroke-width="1.6"/><ellipse cx="16" cy="16" rx="10" ry="3.8" fill="#d48844" stroke="#3a2214" stroke-width="1.4"/><path d="M10 15c0-3 5-3 5 0z" fill="#f3dfc4" stroke="#3a2214" stroke-width="1.1"/><path d="M17 15.5c0-3 5-3 5 0z" fill="#e8cfa8" stroke="#3a2214" stroke-width="1.1"/><circle cx="15" cy="16.5" r="1.4" fill="#5aa854"/><path d="M12 9c0-2 1.5-2 1.5-4M19 9c0-2 1.5-2 1.5-4" stroke="#b89878" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`),
  phat_hed_truffle: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="15" cy="19" rx="11" ry="7" fill="#3b3238" stroke="#1e181c" stroke-width="1.6"/><rect x="24" y="17" width="6" height="3" rx="1.2" fill="#6e4730" stroke="#1e181c" stroke-width="1.2"/><ellipse cx="15" cy="18.5" rx="8.5" ry="4.8" fill="#5a3e2e"/><circle cx="12" cy="17.5" r="2.6" fill="#2d201c" stroke="#d8b26a" stroke-width="1"/><circle cx="17.5" cy="19" r="2.6" fill="#2d201c" stroke="#d8b26a" stroke-width="1"/><circle cx="16" cy="15.5" r="1.5" fill="#64b858"/></svg>`),
  som_tam: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="21" rx="13" ry="6.5" fill="#fff7e8" stroke="#3a2214" stroke-width="1.6"/><path d="M7 20c2-5 16-5 18 0-3 3-15 3-18 0z" fill="#f5b878" stroke="#c87838" stroke-width="1.1"/><path d="M10 18l5 1M13 16l6 2M11 20l8-1" stroke="#fff2d6" stroke-width="1.3" stroke-linecap="round"/><circle cx="11" cy="18.5" r="2" fill="#e04838" stroke="#3a2214" stroke-width="0.9"/><circle cx="20.5" cy="18" r="2.2" fill="#64c454" stroke="#3a2214" stroke-width="0.9"/><path d="M15 15c2-2 4-1 4 1" stroke="#e04838" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`),
  kaphrao_khai_dao: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="20" rx="13" ry="7.5" fill="#fff8ec" stroke="#3a2214" stroke-width="1.6"/><ellipse cx="12" cy="19" rx="6.5" ry="4.5" fill="#8b4d2b" stroke="#3a2214" stroke-width="1.2"/><circle cx="10" cy="18" r="1.8" fill="#4f9a46"/><circle cx="14" cy="20" r="1.4" fill="#d94238"/><ellipse cx="20" cy="19" rx="5.5" ry="4.2" fill="#ffffff" stroke="#c89e64" stroke-width="1.2"/><circle cx="20.2" cy="18.8" r="2.4" fill="#ffbe2e"/></svg>`),
  tom_kha_gai: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M5 16h22c0 8-4.5 11-11 11S5 24 5 16z" fill="#7c4a2e" stroke="#3a2214" stroke-width="1.6"/><ellipse cx="16" cy="16" rx="11" ry="4.2" fill="#f7edd4" stroke="#3a2214" stroke-width="1.4"/><circle cx="12" cy="15.5" r="2" fill="#e5d0a8"/><circle cx="19.5" cy="16.2" r="1.6" fill="#5da84e"/><circle cx="16" cy="16.5" r="1.4" fill="#e04c38"/></svg>`),
  watermelon_shake: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="18" y="3" width="2.4" height="10" rx="1" fill="#58a84e" stroke="#3a2214" stroke-width="1.1" transform="rotate(14 19 8)"/><path d="M9 11h14l-2 17H11z" fill="#f05a68" stroke="#3a2214" stroke-width="1.7" stroke-linejoin="round"/><ellipse cx="16" cy="11" rx="7" ry="2.5" fill="#ff8e99" stroke="#3a2214" stroke-width="1.3"/><circle cx="13" cy="17" r="1" fill="#3a2214"/><circle cx="18" cy="20" r="1" fill="#3a2214"/><circle cx="15" cy="23" r="1" fill="#3a2214"/></svg>`),
  cabbage_fish_sauce: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="21" rx="13" ry="6.5" fill="#fff7e8" stroke="#3a2214" stroke-width="1.6"/><ellipse cx="12" cy="19" rx="5.5" ry="3.8" fill="#88c96c" stroke="#3a2214" stroke-width="1.2"/><ellipse cx="20" cy="19" rx="5.5" ry="3.8" fill="#a2dc7e" stroke="#3a2214" stroke-width="1.2"/><ellipse cx="16" cy="16.5" rx="5" ry="3.4" fill="#c4eb98" stroke="#3a2214" stroke-width="1.2"/><circle cx="16" cy="18" r="1.4" fill="#e8c87a"/></svg>`),
  strawberry_chili_salt: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="22" rx="12" ry="5.5" fill="#fff7e8" stroke="#3a2214" stroke-width="1.6"/><path d="M11 19c-2-2-2-6 1-7 3 0 4 4 2 7z" fill="#ec4c62" stroke="#3a2214" stroke-width="1.3"/><path d="M18 20c-2-2-2-6 1-7 3 0 4 4 2 7z" fill="#ec4c62" stroke="#3a2214" stroke-width="1.3"/><circle cx="23" cy="20" r="3.4" fill="#f2d8b4" stroke="#3a2214" stroke-width="1.1"/><circle cx="22.5" cy="19.5" r="0.9" fill="#d93e38"/></svg>`),
};

function saplingSvg(fruitColor: string, accentColor: string, shape: 'oval' | 'spiky' | 'round' | 'banana' | 'coconut'): string {
  const fruit =
    shape === 'spiky'
      ? `<polygon points="22,8 24,10 27,9 26,12 28,14 25,15 25,18 22,16 19,18 19,15 16,14 18,12 17,9 20,10" fill="${fruitColor}" stroke="#3a2214" stroke-width="1.2"/>`
      : shape === 'banana'
        ? `<path d="M18 11c3 5 7 5 9 2-1 5-7 7-10 2z" fill="${fruitColor}" stroke="#3a2214" stroke-width="1.3"/>`
        : shape === 'coconut'
          ? `<circle cx="22.5" cy="13.5" r="4.8" fill="${fruitColor}" stroke="#3a2214" stroke-width="1.4"/><circle cx="21" cy="12" r="0.9" fill="${accentColor}"/><circle cx="23.5" cy="12" r="0.9" fill="${accentColor}"/><circle cx="22.2" cy="14" r="0.9" fill="${accentColor}"/>`
          : shape === 'round'
            ? `<circle cx="22.5" cy="13.5" r="4.6" fill="${fruitColor}" stroke="#3a2214" stroke-width="1.4"/><path d="M20 9.5c1.5-1.5 3.5-1.5 5 0" stroke="${accentColor}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
            : `<ellipse cx="22.5" cy="13.5" rx="4" ry="5.2" fill="${fruitColor}" stroke="#3a2214" stroke-width="1.4" transform="rotate(18 22.5 13.5)"/>`;
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M10 21h12l-1.6 8h-8.8z" fill="#b86b3a" stroke="#3a2214" stroke-width="1.6"/><rect x="8.5" y="19" width="15" height="3" rx="1" fill="#d4844c" stroke="#3a2214" stroke-width="1.5"/><path d="M16 19V11" stroke="#6c4528" stroke-width="2.2" stroke-linecap="round"/><path d="M16 13c-5-4-8-1-6 2 2 2 5 1 6-2z" fill="#5eb854" stroke="#3a2214" stroke-width="1.3"/><path d="M16 11c2-5 6-6 6-3 0 2-3 4-6 3z" fill="#7ad068" stroke="#3a2214" stroke-width="1.3"/>${fruit}</svg>`);
}

const SAPLING_SVG_URIS: Record<string, string> = {
  sapling_mango: saplingSvg('#ffbe32', '#ff8c24', 'oval'),
  sapling_durian: saplingSvg('#8db844', '#5a7824', 'spiky'),
  sapling_mangosteen: saplingSvg('#6c2d68', '#5aa854', 'round'),
  sapling_banana: saplingSvg('#ffe048', '#c89818', 'banana'),
  sapling_coconut: saplingSvg('#7a4e2c', '#3a2214', 'coconut'),
};

const SPECIAL_SVG_URIS: Record<string, string> = {
  carp_storage: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="4" y="10" width="24" height="17" rx="2.5" fill="#b8743c" stroke="#3a2214" stroke-width="1.8"/><path d="M4 15h24" stroke="#3a2214" stroke-width="1.6"/><rect x="13.5" y="13" width="5" height="5" rx="1" fill="#ffd24a" stroke="#3a2214" stroke-width="1.4"/><path d="M7 10V7h18v3" fill="#d49052" stroke="#3a2214" stroke-width="1.6"/></svg>`),
  carp_bed: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="4" y="13" width="24" height="12" rx="2" fill="#e87a8c" stroke="#3a2214" stroke-width="1.8"/><rect x="6" y="10" width="9" height="5" rx="1.5" fill="#fff8ee" stroke="#3a2214" stroke-width="1.4"/><rect x="17" y="10" width="9" height="5" rx="1.5" fill="#fff8ee" stroke="#3a2214" stroke-width="1.4"/><path d="M4 9v18M28 13v14" stroke="#6c4528" stroke-width="2.4" stroke-linecap="round"/></svg>`),
  carp_field2: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="4" y="8" width="24" height="18" rx="2.5" fill="#9c6a42" stroke="#3a2214" stroke-width="1.8"/><path d="M7 13h18M7 17h18M7 21h18" stroke="#6c4528" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="12" r="2.2" fill="#64c454"/><circle cx="16" cy="16" r="2.2" fill="#64c454"/><circle cx="22" cy="20" r="2.2" fill="#64c454"/></svg>`),
  prestige_monument: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="7" y="22" width="18" height="6" rx="1.5" fill="#b8b0a8" stroke="#3a2214" stroke-width="1.6"/><circle cx="16" cy="14" r="7" fill="#ffd24a" stroke="#3a2214" stroke-width="1.6"/><path d="M13 8l3-4 3 4" fill="#e85d50" stroke="#3a2214" stroke-width="1.3"/></svg>`),
  prestige_festival: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M4 10Q16 17 28 10" stroke="#3a2214" stroke-width="1.8" fill="none"/><polygon points="7,12 11,13 9,19" fill="#ff6b81" stroke="#3a2214" stroke-width="1.2"/><polygon points="14,14 18,14 16,20" fill="#ffd24a" stroke="#3a2214" stroke-width="1.2"/><polygon points="21,13 25,12 23,19" fill="#5ec4f0" stroke="#3a2214" stroke-width="1.2"/><circle cx="16" cy="25" r="3" fill="#ff9c4a" stroke="#3a2214" stroke-width="1.2"/></svg>`),
  prestige_garden: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="24" rx="12" ry="4" fill="#64c454" stroke="#3a2214" stroke-width="1.5"/><circle cx="11" cy="15" r="4" fill="#ff7aa2" stroke="#3a2214" stroke-width="1.4"/><circle cx="21" cy="15" r="4" fill="#ffd24a" stroke="#3a2214" stroke-width="1.4"/><circle cx="16" cy="11" r="4.2" fill="#a882ff" stroke="#3a2214" stroke-width="1.4"/><circle cx="16" cy="11" r="1.5" fill="#fff6c0"/></svg>`),
  prestige_fountain: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="24" rx="11" ry="4" fill="#9cd8f8" stroke="#3a2214" stroke-width="1.6"/><rect x="13.5" y="13" width="5" height="10" fill="#d8e4ec" stroke="#3a2214" stroke-width="1.5"/><path d="M16 12c-4-5-8-3-8 2M16 12c4-5 8-3 8 2" stroke="#4fb8f0" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`),
  prestige_estate: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><polygon points="4,15 16,5 28,15" fill="#f5b832" stroke="#3a2214" stroke-width="1.8" stroke-linejoin="round"/><rect x="7" y="15" width="18" height="12" fill="#fff6e0" stroke="#3a2214" stroke-width="1.8"/><rect x="13.5" y="19" width="5" height="8" fill="#8c5432" stroke="#3a2214" stroke-width="1.4"/><circle cx="16" cy="11" r="2" fill="#fff8d8"/></svg>`),
  seasoning: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="12" y="4" width="8" height="4.5" rx="1.4" fill="#d94e4e" stroke="#3a2214" stroke-width="1.5"/><path d="M13 8.5h6l2.5 5.5v11.5a2.5 2.5 0 0 1-2.5 2.5h-6a2.5 2.5 0 0 1-2.5-2.5V14z" fill="#7c4224" stroke="#3a2214" stroke-width="1.7" stroke-linejoin="round"/><rect x="12" y="15" width="8" height="7" rx="1" fill="#fff4d8" stroke="#3a2214" stroke-width="1.1"/><circle cx="16" cy="18.5" r="1.8" fill="#d94e4e"/></svg>`),
  stone: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M6 21c0-6 4.5-11 10.5-11 5.5 0 9.5 4.2 9.5 10.2 0 3.2-3.5 5.8-10 5.8S6 24.5 6 21z" fill="#b4b0bc" stroke="#3a2214" stroke-width="1.8" stroke-linejoin="round"/><ellipse cx="13" cy="15.5" rx="3.8" ry="2.2" fill="#dedbe6" opacity="0.85"/><path d="M10 22.5c3 1.4 9 1.2 12.5-0.8" stroke="#858090" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`),
  bag_2: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M11 10V7.5a5 5 0 0 1 10 0V10" fill="none" stroke="#5a341a" stroke-width="2.2" stroke-linecap="round"/><rect x="5" y="10" width="22" height="17" rx="4" fill="#b86b35" stroke="#3a2214" stroke-width="1.8"/><path d="M5 16h22" stroke="#3a2214" stroke-width="1.6"/><rect x="13" y="14" width="6" height="5" rx="1.2" fill="#ffd84a" stroke="#3a2214" stroke-width="1.4"/></svg>`),
};

const BICYCLE_SVG_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='8.5' cy='22' r='5.5' fill='none' stroke='%235b3848' stroke-width='2.4'/%3E%3Ccircle cx='23.5' cy='22' r='5.5' fill='none' stroke='%235b3848' stroke-width='2.4'/%3E%3Ccircle cx='8.5' cy='22' r='1.6' fill='%23d97745'/%3E%3Ccircle cx='23.5' cy='22' r='1.6' fill='%23d97745'/%3E%3Cpath d='M8.5 22L14 13h7.5l2 9M14 13l-1.5-3.5h-2.5M21.5 13l-1-4h3' fill='none' stroke='%23d9534f' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3Crect x='22' y='8.5' width='5' height='3.5' rx='1' fill='%23e8b56b' stroke='%235b3848' stroke-width='1.3'/%3E%3C/svg%3E";

const PRODUCE_SVG_URIS: Record<string, string> = {
  mango:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M18 6c4-2 8 1 8 6 0 7-6 14-12 14-4 0-7-3-7-7 0-6 5-11 11-13z' fill='%23ffc83d' stroke='%235b3848' stroke-width='2'/%3E%3Cellipse cx='19' cy='12' rx='4' ry='5' fill='%23ff8f66' opacity='.55'/%3E%3Cpath d='M16 6c-2-3-6-3-8-1 2 2 5 3 8 1z' fill='%2358b368' stroke='%235b3848' stroke-width='1.5'/%3E%3C/svg%3E",
  durian:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpolygon points='16,4 19,8 24,7 23,12 28,15 24,19 26,24 21,24 18,28 14,25 10,28 9,23 5,21 8,16 5,12 10,10 12,5' fill='%23a9c94a' stroke='%235b3848' stroke-width='1.8' stroke-linejoin='round'/%3E%3Cellipse cx='16' cy='17' rx='6' ry='7' fill='%23f6d85e' opacity='.65'/%3E%3Cpath d='M16 5V2' stroke='%237c4e2a' stroke-width='2.5' stroke-linecap='round'/%3E%3C/svg%3E",
  mangosteen:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='18' r='9.5' fill='%236f2c6c' stroke='%235b3848' stroke-width='2'/%3E%3Cellipse cx='12.5' cy='15' rx='2.5' ry='3.5' fill='%23a655a2' opacity='.55'/%3E%3Cpath d='M10 10c2-2 4-2 6-1 2-1 4-1 6 1-2 2-4 2-6 1-2 1-4 1-6-1z' fill='%2358b368' stroke='%235b3848' stroke-width='1.6'/%3E%3Cpath d='M16 9V5' stroke='%235b3848' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E",
  strawberry:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M16 27c-6-3-9-9-8-14 1-4 4-5 8-5s7 1 8 5c1 5-2 11-8 14z' fill='%23f2556b' stroke='%235b3848' stroke-width='2'/%3E%3Cpath d='M10 9l6 3 6-3-3-3-3 2-3-2z' fill='%2358b368' stroke='%235b3848' stroke-width='1.4'/%3E%3C/svg%3E",
  tomato:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='18' r='9.5' fill='%23ef4b4c' stroke='%235b3848' stroke-width='2'/%3E%3Cpath d='M11 10l5 2 5-2-2-3-3 2-3-2z' fill='%2358b368' stroke='%235b3848' stroke-width='1.4'/%3E%3C/svg%3E",
  chili:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M22 9c2 6-1 14-12 18 4-5 5-10 5-16 0-2 5-4 7-2z' fill='%23e83f48' stroke='%235b3848' stroke-width='2' stroke-linejoin='round'/%3E%3Cpath d='M18 8c1-2 3-3 5-3' stroke='%2358b368' stroke-width='2.2' stroke-linecap='round'/%3E%3C/svg%3E",
};

const KEY_MAP: Record<string, string> = {
  feed: 'tool_feed',
  medicine: 'tool_medicine',
  hay: 'icon_hay',
  bomb: 'icon_bomb',
  milk: 'icon_milk',
  wool: 'icon_wool',
  cheese: 'icon_cheese',
  yarn: 'icon_yarn',
  calendar: 'deco423_wall_calendar',
  ladder: 'icon_ladder',
  food_pet: 'icon_pet_food_dog',
  food_cat: 'icon_pet_food_dog',
  food_dog: 'icon_pet_food_dog',
  log: 'icon_log',
  ribbon_gold: 'icon_ribbon_gold',
  ribbon_silver: 'icon_ribbon_silver',
  junk_boot: 'icon_junk_boot',
  junk_can: 'icon_junk_can',
  junk_weed: 'icon_junk_weed',
  shell_clam: 'icon_clam',
  shell_cockle: 'icon_cockle',
  shell_scallop: 'icon_scallop',
  shell_oyster: 'icon_oyster',
  shell_pearl_shell: 'icon_pearl_shell',
  coin: 'coin',
  tool_bell: 'tool_bell',
  tool_brush: 'icon_brush',
  brush: 'icon_brush',
  tool_pail: 'icon_pail',
  pail: 'icon_pail',
  tool_shears: 'icon_shears',
  shears: 'icon_shears',
  axe: 'icon_axe',
  broom: 'tool_broom',
  ring: 'icon_ring_ruby',
  dish_khao_khai_jiao: 'i_dish_khao_khai_jiao',
  hoe: 'tool_hoe',
  can: 'tool_can',
  rod: 'tool_rod',
  hammer: 'tool_hammer',
  chicken_native: 'hen_native_0',
  chicken_leghorn: 'hen_leghorn_0',
  chicken_rir: 'hen_rir_0',
  chicken_silkie: 'hen_silkie_0',
  rooster: 'roo_native_0',
  carp_field2: 'tool_hoe',
  carp_storage: 'carp_storage',
  carp_workbench: 'deco423_workbench',
  carp_bed: 'house',
  carp_coop1: 'coop',
  carp_coop2: 'coop',
  carp_barn: 'barn',
  carp_barn2: 'barn',
  carp_house: 'house',
  carp_boat: 'carp_boat',
  boat_ticket: 'boat_ticket',
  icon_festival: 'icon_festival',
  tool_hold: 'icon_hold423',
  hold: 'icon_hold423',
  tool_food_pet: 'icon_pet_food_dog',
  tool_food_dog: 'icon_pet_food_dog',
  tool_food_cat: 'icon_pet_food_dog',
  pet_cat: 'pet_cat_sit',
  pet_dog: 'pet_dog_sit',
  golden_egg: 'eggG',
  rice: 'i_rice',
  egg: 'eggC',
  eggB: 'eggB',
  crop: 'crop_corn_2',
  fish: 'i_fish_taphian',
  forage: 'forage_bamboo',
  dish: 'i_dish_khao_khai_jiao',
  ore: 'i_ore_copper',
};

function firstIcon(...keys: string[]): string {
  for (const k of keys) {
    const u = staticIconUrl(k);
    if (u) return u;
    const c = SpriteCanvases[k];
    if (c) {
      try {
        const d = c.toDataURL();
        if (d) return d;
      } catch {
        // ignore
      }
    }
  }
  return '';
}

export function findPackSrc(key: string): string {
  return staticIconUrl(key);
}

export function getLoadedPacks(): null {
  return null;
}

export function loadAllArtPacks(): Promise<null> {
  return Promise.resolve(null);
}

export function itemIconSrc(id: string): string {
  const cleanId = id.startsWith('dish_') ? id.replace(/:S{1,2}$/, '') : id;
  if (SPECIAL_SVG_URIS[cleanId]) return SPECIAL_SVG_URIS[cleanId];

  if (/^(milk|wool|cheese|yarn)_[SABC]$/.test(id)) {
    const base = id.slice(0, -2);
    return firstIcon(`icon_${base}`, `ri_${base}`, base);
  }
  if (id.startsWith('dish_')) {
    const baseDish = cleanId.slice(5).replace(/_(SS|S)$/, '');
    if (DISH_SVG_URIS[baseDish]) return DISH_SVG_URIS[baseDish];
    return firstIcon(`i_dish_${baseDish}`, `i_dish_${baseDish.replace(/^khao_/, '')}`);
  }
  if (id.startsWith('sapling_')) {
    if (SAPLING_SVG_URIS[id]) return SAPLING_SVG_URIS[id];
    const kind = id.slice(8);
    return firstIcon(`icon_${id}`, `forage_${kind}`, `tree_${kind}`, 'tree_sapling');
  }
  if (id.startsWith('fruit_')) {
    const kind = id.slice(6);
    return firstIcon(`i_${id}`, `icon_${id}`, `forage_${kind}`, `tree_${kind}`);
  }
  if (id.startsWith('animal_')) {
    const kind = id.slice(7);
    const k = kind === 'cow' ? 'cow_0' : kind === 'sheep' ? 'sheep_0' : `${kind}_0`;
    return firstIcon(`icon_${id}`, `icon_${kind}`, k);
  }
  if (id === 'pet_cat' || id === 'pet_dog') {
    return firstIcon(KEY_MAP[id], `${id.slice(4)}_0`);
  }
  if (id.startsWith('hen_')) {
    return firstIcon(id, `${id}_0`, 'hen_native_0');
  }
  if (id.startsWith('roo_')) {
    return firstIcon(id, `${id}_0`, 'roo_native_0');
  }
  if (id.startsWith('chick_')) {
    return firstIcon(id, 'chick_native', 'hen_native_0');
  }
  if (id.startsWith('sp_')) {
    const baseSp = id.replace(/(__angry|_angry|__swim|_swim|_[012]_[012]|_walk_[012]|_[012])$/, '');
    return firstIcon(id, `${id}_0`, `${id}_walk_0`, `${baseSp}_walk_0`, `${baseSp}_0`, baseSp);
  }
  if (id === 'tv_bicycle' || id === 'bicycle') {
    return firstIcon('icon_shop_bicycle', 'p_bicycle') || BICYCLE_SVG_URI;
  }
  if (id.startsWith('tv_')) {
    const k = id.slice(3);
    return firstIcon(`icon_shop_${k}`, `deco423_${k}`, `p_${k}`);
  }
  if (id === 'golden_egg') {
    return firstIcon('i_egg_gold', 'eggG', 'eggS');
  }
  if (KEY_MAP[id]) {
    const u = firstIcon(KEY_MAP[id]);
    if (u) return u;
  }
  if (id.startsWith('egg:')) {
    const parts = id.slice(4).split('|');
    const grade = parts[1] ?? 'C';
    const isGold = parts[0] === 'golden';
    return firstIcon(isGold ? 'i_egg_gold' : `i_egg_${grade}`, isGold ? 'eggG' : `egg${grade}`, 'eggC');
  }
  if (id.startsWith('seed_')) {
    const crop = id.slice(5);
    return firstIcon(id, `icon_${id}`, `i_${id}`, `icon_${crop}_seed`, `i_crop_${crop}`, `crop_${crop}_2`, 'tool_seed');
  }
  if (id.startsWith('fish_')) {
    const fid = id.slice(5);
    return firstIcon(`i_fish_${fid}`, `i_fish_pla_${fid}`, `fish_${fid}`, 'i_fish_duk');
  }
  if (id.startsWith('crop_')) {
    const crop = id.slice(5);
    if (crop === 'rice') return firstIcon('i_rice');
    return firstIcon(id, `i_${id}`, `icon_${id}`, `${id}_2`);
  }
  if (id.startsWith('forage_')) {
    const ft = id.slice(7);
    return firstIcon(`i_${id}`, `forage_${ft}`) || PRODUCE_SVG_URIS[ft] || '';
  }
  if (id.startsWith('bait_')) {
    return firstIcon(`icon_${id}`, `i_${id}`, 'tool_rod');
  }
  const direct = firstIcon(`icon_${id}`, `i_${id}`, id);
  if (direct) return direct;
  if (id === 'coin') return COIN_SVG_URI;
  return '';
}

export * from './artRegistry';
export * from './frameResolver';
export * from './palette';
export { STATIC_ICONS } from './iconManifest';
