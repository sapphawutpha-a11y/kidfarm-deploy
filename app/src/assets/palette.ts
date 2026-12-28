/**
 * Thai Cozy 16-bit Master Palette (Phase 5.5.0 — 48 Hue-Shifted Colors).
 *
 * Color theory discipline (Saint11 / 16-bit SNES & GBA farming RPG standard):
 * - Shadows hue-shift toward cool indigo/violet (#241936, #3a2214)
 * - Highlights hue-shift toward warm sunlight cream/amber (#fcf4e2, #f8df96)
 * - Large background surfaces (grass, soil, wood, roof, limestone) stay low-to-mid saturation
 * - High saturation is reserved strictly for foreground focal points (hearts, fruit, spirits, fish)
 */
export const THAI_COZY_PALETTE = {
  // Deep inks & cool hue-shifted shadows (6)
  inkDeep: '#241936',
  inkWood: '#3a2214',
  shadowSoil: '#4f301e',
  shadowGreen: '#2d4c36',
  shadowSea: '#13324c',
  shadowStone: '#4b4c63',

  // Teak wood, bamboo & mulberry parchment (8)
  teakDark: '#5a351d',
  teakMid: '#7d4d2c',
  teakLight: '#a66d3f',
  bambooGold: '#cfa25c',
  parchmentShade: '#e8d4ad',
  parchment: '#fcf4e2',
  creamSun: '#fffaf0',
  thatchWarm: '#d9b470',

  // Rural soil & earth ramps (5)
  soilWet: '#5e3c24',
  soilDark: '#7b5030',
  soilMid: '#9c6c44',
  soilLight: '#be9161',
  sandWarm: '#e6cb99',

  // Thai countryside foliage (muted background greens, 6)
  leafDeep: '#355c3c',
  leafMid: '#52804a',
  leafLight: '#7aa65a',
  leafSun: '#a8c96b',
  mossCool: '#467058',
  bambooLeaf: '#6c9c56',

  // Brass, copper & gold highlights (5)
  copperDark: '#7a3f22',
  copperMid: '#b46234',
  brassMid: '#d49538',
  brassLight: '#f0c456',
  goldShine: '#fff0a8',

  // Coastal sky, limestone karsts & tropical sea (8)
  skyTop: '#4e8ec4',
  skyMid: '#7bb8de',
  skyHorizon: '#c9e6ef',
  skySunset: '#f2a86b',
  karstFar: '#6e8c9e',
  karstMid: '#4f6d7d',
  seaMid: '#247496',
  seaFoam: '#d9f4f2',

  // Foreground accents (hearts, blossoms, lotus, spirits, 10)
  berryDark: '#8c2d4c',
  lotusPink: '#dc5b86',
  blossomSoft: '#f6a8c0',
  chiliRed: '#cf5248',
  marigold: '#e89832',
  skyAccent: '#6db4ea',
  mintAccent: '#6ec485',
  riceWhite: '#f5f2e8',
  riceBerry: '#643d78',
  stoneLight: '#b9beca',
} as const;

export type PaletteKey = keyof typeof THAI_COZY_PALETTE;

export const MASTER_PALETTE_HEX: readonly string[] = Object.values(THAI_COZY_PALETTE);

/** Convert `#rrggbb` hex string to 24-bit integer for Phaser Graphics/Tint calls. */
export function hexToInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}
