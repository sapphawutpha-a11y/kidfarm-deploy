/* Crops, orchard trees, forest foraging (kept chill!), and weather tables. */
import type { CropDef, CropId, ForageDef, ForageId, OrchardDef, OrchardTreeId, SeasonIndex, WeatherType } from '../types/data';

export const CROPS: Record<CropId, CropDef> = {
  morning_glory: { seasons: [0, 1, 2], days: 3, regrow: 0, seed: 20,  sell: 75 },
  corn:          { seasons: [0, 1],    days: 7, regrow: 3, seed: 80,  sell: 120, feed: 14 },
  pumpkin:       { seasons: [2],       days: 9, regrow: 0, seed: 150, sell: 480 },
  chili:         { seasons: [0, 1, 2], days: 5, regrow: 3, seed: 45,  sell: 95 },
  holy_basil:    { seasons: [0, 1, 2], days: 4, regrow: 2, seed: 35,  sell: 80 },
  tomato:        { seasons: [0, 1],    days: 6, regrow: 3, seed: 65,  sell: 115 },
  watermelon:    { seasons: [1],       days: 8, regrow: 0, seed: 130, sell: 410 },
  jasmine_rice:  { seasons: [2, 3],    days: 7, regrow: 0, seed: 90,  sell: 290, feed: 10 },
  lemongrass:    { seasons: [1, 2],    days: 5, regrow: 3, seed: 55,  sell: 105 },
  cabbage:       { seasons: [3],       days: 6, regrow: 0, seed: 70,  sell: 245 },
  strawberry:    { seasons: [3],       days: 7, regrow: 3, seed: 120, sell: 185 },
  garlic:        { seasons: [3],       days: 5, regrow: 0, seed: 50,  sell: 175 },
};

export const ORCHARD_TREES: Record<OrchardTreeId, OrchardDef> = {
  mango:      { cost: 1500, growDays: 5, fruitDays: 3, drop: 'forage_mango',      qty: [2, 3], sprite: 'tree_mango' },
  durian:     { cost: 3000, growDays: 7, fruitDays: 4, drop: 'forage_durian',     qty: [2, 2], sprite: 'tree_durian' },
  mangosteen: { cost: 2000, growDays: 6, fruitDays: 3, drop: 'forage_mangosteen', qty: [2, 3], sprite: 'tree_mangosteen' },
};
export const ORCHARD_IDS: readonly OrchardTreeId[] = ['mango', 'durian', 'mangosteen'];

// Foraging rates & prices deliberately kept unchanged (chill gameplay per user request)
export const FORAGE: Record<ForageId, ForageDef> = {
  hed_khon:   { price: 95,  stamina: 18, seasons: [0, 1, 2, 3], rarity: 1, weight: 24 },
  hed_fang:   { price: 70,  stamina: 15, seasons: [0, 1, 2, 3], rarity: 1, weight: 26 },
  bamboo:     { price: 85,  stamina: 16, seasons: [0, 1, 2, 3], rarity: 1, weight: 20 },
  honey:      { price: 160, stamina: 32, seasons: [0, 1, 2],    rarity: 2, weight: 14 },
  hed_linzhi: { price: 280, stamina: 45, seasons: [0, 1, 2, 3], rarity: 2, weight: 10 },
  truffle:    { price: 520, stamina: 60, seasons: [2, 3, 0],    rarity: 3, weight: 6 },
  mango:      { price: 130, stamina: 26, seasons: [0, 1, 2, 3], rarity: 1, weight: 10 },
  mangosteen: { price: 155, stamina: 28, seasons: [0, 1, 2, 3], rarity: 2, weight: 6 },
  durian:     { price: 340, stamina: 50, seasons: [0, 1, 2, 3], rarity: 3, weight: 3 },
  strawberry: { price: 145, stamina: 24, seasons: [0, 1, 2, 3], rarity: 2, weight: 18 },
  tomato:     { price: 80,  stamina: 16, seasons: [0, 1, 2, 3], rarity: 1, weight: 24 },
  chili:      { price: 75,  stamina: 14, seasons: [0, 1, 2, 3], rarity: 1, weight: 24 },
};
export const FORAGE_IDS: readonly ForageId[] = Object.keys(FORAGE) as ForageId[];

export const WEATHER_PROBS: Record<SeasonIndex, Record<WeatherType, number>> = {
  0: { sunny: 0.70, rain: 0.30, storm: 0.00, snow: 0.00 },
  1: { sunny: 0.65, rain: 0.25, storm: 0.10, snow: 0.00 },
  2: { sunny: 0.75, rain: 0.20, storm: 0.05, snow: 0.00 },
  3: { sunny: 0.60, rain: 0.00, storm: 0.00, snow: 0.40 },
};
