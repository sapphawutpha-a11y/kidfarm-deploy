/* Animal data tables: chicken breeds, livestock, pets, chicken names (Phase 5.0). */
import type { BreedDef, BreedId, Grade, LivestockDef, LivestockKind, PetKind } from '../types/data';

export const GRADES: readonly Grade[] = ['C', 'B', 'A', 'S'];
export const GRADE_MULT: Record<Grade, number> = { C: 1.0, B: 1.5, A: 2.0, S: 3.0 };

export const AFF = {
  PET: 20,
  FED: 5,
  GRAZE: 10,
  UNFED: -40,
  SICK: -10,
  BAD_WEATHER_OUT: -40,
  DIRTY: -10,
} as const;

export const HEALTH = {
  FED: 10,
  UNFED: -12,
  SICK: -15,
  BAD_WEATHER_OUT: -25,
} as const;

// Phase 5.0 Balance fix:
//   Leghorn (1,500 THB, noRest: true): egg 75 * 3 (S) * 0.80 = ~180 THB/hen/day
//   Silkie  (2,500 THB, 1-day rest):   egg 180 * 3 (S) * 0.72 / (1 + 0.72) = ~226 THB/hen/day
export const BREEDS: Record<BreedId, BreedDef> = {
  native:  { price: 800,  egg: 60,  layRate: 0.7,  love: 1.0, sick: 0.01,  life: 336, color: 'native',  shop: true },
  leghorn: { price: 1500, egg: 75,  layRate: 0.8,  love: 0.9, sick: 0.04,  life: 224, color: 'leghorn', shop: true, noRest: true },
  rir:     { price: 1300, egg: 85,  layRate: 0.8,  love: 1.0, sick: 0.025, life: 280, color: 'rir',     shop: true },
  silkie:  { price: 2500, egg: 180, layRate: 0.72, love: 1.5, sick: 0.03,  life: 336, color: 'silkie',  shop: true },
  golden:  { price: 0,    egg: 600, layRate: 0.7,  love: 1.2, sick: 0.02,  life: 448, color: 'golden',  shop: false },
};

export const LIVESTOCK: Record<LivestockKind, LivestockDef> = {
  cow:   { price: 9000, product: 'milk', every: 1, base: 260, sick: 0.012, love: 1.0, size: [2, 1.6] },
  sheep: { price: 7000, product: 'wool', every: 3, base: 650, sick: 0.015, love: 1.1, size: [1.5, 1.25] },
};

export const LIVESTOCK_IDS: readonly LivestockKind[] = ['cow', 'sheep'];
export const RANCH_PRODUCTS: readonly ('milk' | 'wool' | 'cheese' | 'yarn')[] = ['milk', 'wool', 'cheese', 'yarn'];

export const PETS: Record<PetKind, { price: number; art: string }> = {
  cat: { price: 1200, art: 'critter_cat' },
  dog: { price: 1500, art: 'critter_dog' },
};

export const CHICKEN_NAMES = {
  th: [
    'ไข่มุก', 'ขนมปัง', 'มะลิ', 'ปุยฝ้าย', 'ส้มจี๊ด', 'บัวลอย', 'ทองหยิบ', 'ลูกชุบ',
    'ไข่ตุ๋น', 'โมจิ', 'ถั่วแดง', 'เฉาก๊วย', 'น้ำผึ้ง', 'ขนุน', 'มะปราง', 'กะทิ',
  ],
  en: [
    'Pearl', 'Bun', 'Jasmine', 'Cotton', 'Kumquat', 'Mochi', 'Honey', 'Peanut',
    'Pudding', 'Cookie', 'Biscuit', 'Maple', 'Clover', 'Daisy', 'Nugget', 'Sunny',
  ],
} as const;
