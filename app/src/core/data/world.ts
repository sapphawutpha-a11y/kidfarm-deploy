/* World data: fishing, mining, materials, crafting, TV shop, carpenter jobs, spirits, shells, decos. */
import { BALANCE } from '../config/balance';
import { GRADES, LIVESTOCK, RANCH_PRODUCTS } from './animals';
import type {
  CarpJobDef,
  CarpJobId,
  CraftDef,
  DecoDef,
  DeepSeaIslandDef,
  FishDef,
  FishId,
  FishPattern,
  IslandId,
  RockDef,
  RockType,
  SpiritType,
  TvItemId,
  TvShopDef,
  UpgradableToolId,
} from '../types/data';

export const TOOLS2 = ['hand', 'hoe', 'can', 'seed', 'feed', 'medicine', 'broom', 'rod', 'hammer'] as const;
export const UPGRADABLE_TOOLS: readonly UpgradableToolId[] = ['hoe', 'can', 'rod', 'hammer'];

export const TOOL_UPGRADE: ReadonlyArray<{ ore: string; n: number; money: number } | null> = [
  null,
  { ore: 'ore_copper', n: 5, money: 500 },
  { ore: 'ore_silver', n: 5, money: 1500 },
  { ore: 'ore_gold', n: 5, money: 4000 },
];

export const SPIRITS: Record<SpiritType, { color: SpiritType; strength: number; jobs: readonly string[]; fav: readonly string[] }> = {
  hom:   { color: 'hom',   strength: 1, jobs: ['water', 'harvest', 'trough', 'nest', 'rock1', 'carry'], fav: ['crop_morning_glory', 'egg', 'dish'] },
  niao:  { color: 'niao',  strength: 2, jobs: ['harvest', 'rock', 'carry'],                             fav: ['crop_corn', 'ore', 'dish'] },
  berry: { color: 'berry', strength: 1, jobs: ['water', 'harvest', 'swim', 'carry'],                    fav: ['fish', 'crop_pumpkin', 'egg'] },
};
export const SPIRIT_TYPES: readonly SpiritType[] = ['hom', 'niao', 'berry'];

export const FISH: Record<FishId, FishDef> = {
  nil:     { where: ['pond', 'river'], seasons: [0, 1, 2, 3], tier: 1, diff: 1, price: 60 },
  taphian: { where: ['pond'],          seasons: [0, 1],       tier: 1, diff: 2, price: 80 },
  chon:    { where: ['pond', 'river'], seasons: [2, 3],       tier: 2, diff: 3, price: 150 },
  duk:     { where: ['river'],         seasons: [0, 1, 2, 3], tier: 1, diff: 1, price: 70 },
  salit:   { where: ['river'],         seasons: [0, 2],       tier: 2, diff: 2, price: 110 },
  krai:    { where: ['river'],         seasons: [1],          tier: 3, diff: 4, price: 260 },
  buek:    { where: ['river'],         seasons: [3],          tier: 3, diff: 5, price: 1200 },
  thu:     { where: ['sea'],           seasons: [0, 1, 2, 3], tier: 1, diff: 1, price: 65 },
  kaphong: { where: ['sea'],           seasons: [1, 2],       tier: 2, diff: 3, price: 220 },
  insee:   { where: ['sea'],           seasons: [3, 0],       tier: 3, diff: 4, price: 600 },
  // Island 1: Coral Bay (อ่าวปะการัง)
  snapper_red:   { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 1, diff: 2, price: 350,  island: 'coral_bay' },
  squid_reef:    { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 1, diff: 2, price: 480,  island: 'coral_bay' },
  barracuda:     { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 2, diff: 3, price: 680,  island: 'coral_bay' },
  grouper_giant: { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 3, diff: 4, price: 1100, island: 'coral_bay' },
  // Island 2: Deep Trench (เกาะร่องน้ำลึก)
  mahi:          { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 1, diff: 3, price: 850,  island: 'deep_trench' },
  tuna_yellow:   { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 2, diff: 4, price: 1350, island: 'deep_trench' },
  king_mackerel: { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 2, diff: 4, price: 1750, island: 'deep_trench' },
  sailfish:      { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 3, diff: 5, price: 2400, island: 'deep_trench' },
  // Island 3: Emerald Abyss (เกาะมรกตในตำนาน)
  bluefin:       { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 1, diff: 5, price: 2200, island: 'emerald_abyss' },
  giant_squid:   { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 2, diff: 5, price: 2900, island: 'emerald_abyss' },
  oarfish:       { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 3, diff: 6, price: 3600, island: 'emerald_abyss' },
  golden_marlin: { where: ['deep_sea'], seasons: [0, 1, 2, 3], tier: 3, diff: 6, price: 4500, island: 'emerald_abyss' },
};

export const ISLAND_IDS: readonly IslandId[] = ['coral_bay', 'deep_trench', 'emerald_abyss'];

export const DEEP_SEA_ISLANDS: Readonly<Record<IslandId, DeepSeaIslandDef>> = {
  coral_bay: {
    id: 'coral_bay',
    horizonFrame: 'island_coral_bay',
    skyTop: '#76c7ff',
    skyBot: '#ffecc7',
    waterTint: 0x3ec6d8,
    fish: ['snapper_red', 'squid_reef', 'barracuda', 'grouper_giant'],
  },
  deep_trench: {
    id: 'deep_trench',
    horizonFrame: 'island_deep_trench',
    skyTop: '#4a7eb8',
    skyBot: '#b6d8f2',
    waterTint: 0x2679b2,
    fish: ['mahi', 'tuna_yellow', 'king_mackerel', 'sailfish'],
  },
  emerald_abyss: {
    id: 'emerald_abyss',
    horizonFrame: 'island_emerald_abyss',
    skyTop: '#1f6a6c',
    skyBot: '#8ce3c8',
    waterTint: 0x1b9c89,
    fish: ['bluefin', 'giant_squid', 'oarfish', 'golden_marlin'],
  },
};

export const FISH_TIER_W: Record<1 | 2 | 3, number> = { 1: 60, 2: 30, 3: 10 };
export const FISH_PATTERN: Record<FishId, FishPattern> = {
  nil: 'steady', taphian: 'steady', duk: 'steady', thu: 'steady',
  chon: 'dart', salit: 'dart', kaphong: 'dart',
  krai: 'trick', insee: 'trick', buek: 'trick',
  snapper_red: 'steady', squid_reef: 'dart', barracuda: 'dart', grouper_giant: 'trick',
  mahi: 'dart', tuna_yellow: 'steady', king_mackerel: 'dart', sailfish: 'trick',
  bluefin: 'steady', giant_squid: 'trick', oarfish: 'trick', golden_marlin: 'trick',
};
export const FISH_ZONE_MULT: Record<1 | 2 | 3, number> = { 1: 1.0, 2: 0.85, 3: 0.68 };

export const ROCKS: Record<RockType, RockDef> = {
  stone:  { hard: 1, drop: 'stone',      minFloor: 1 },
  copper: { hard: 2, drop: 'ore_copper', minFloor: 1 },
  silver: { hard: 3, drop: 'ore_silver', minFloor: 5 },
  gold:   { hard: 4, drop: 'ore_gold',   minFloor: 10 },
  gem:    { hard: 4, drop: 'gem',        minFloor: 8 },
};

export const SHELLS: Record<string, number> = {
  clam: 30,
  cockle: 45,
  scallop: 80,
  oyster: 120,
  pearl_shell: 400,
};
export const SHELL_W: Record<string, number> = {
  clam: 40,
  cockle: 28,
  scallop: 18,
  oyster: 10,
  pearl_shell: 4,
};
export const JUNK: readonly string[] = ['junk_boot', 'junk_can', 'junk_weed'];

export const MATERIALS: Record<string, number> = (() => {
  const m: Record<string, number> = {
    stone: 5,
    ore_copper: 30,
    ore_silver: 80,
    ore_gold: 200,
    gem_ruby: 400,
    gem_sapphire: 400,
    gem_moon: 600,
    bar_copper: 180,
    bar_silver: 480,
    bar_gold: 1150,
    ring_ruby: 2900,
    pendant_sapphire: 2300,
    crown_moon: 5200,
    bomb: 0,
    bait: 0,
    bait_gold: 0,
    charm_kaechong: 0,
    charm_neck: 0,
    charm_lucky: 0,
    charm_amulet: 0,
    hay: 0,
    grass_seed: 0,
    breed_kit: 0,
    junk_boot: 2,
    junk_can: 2,
    junk_weed: 3,
    ladder: 0,
    food_pet: 0,
    log: 0,
    ribbon_gold: 0,
    ribbon_silver: 0,
    boat_ticket: 0,
  };
  for (const [k, v] of Object.entries(SHELLS)) m[`shell_${k}`] = v;
  for (const p of RANCH_PRODUCTS) {
    for (const g of GRADES) {
      const base = p === 'milk' || p === 'cheese' ? LIVESTOCK.cow.base : LIVESTOCK.sheep.base;
      const mult = BALANCE.RANCH.GRADE_MULT[g] * (p === 'cheese' || p === 'yarn' ? BALANCE.RANCH.PROCESS_MULT : 1);
      m[`${p}_${g}`] = Math.round(base * mult);
    }
  }
  return m;
})();

export const EXTRA_ITEMS: ReadonlySet<string> = new Set([
  'ladder', 'food_pet', 'log', 'ribbon_gold', 'ribbon_silver', 'boat_ticket',
  ...Object.entries(MATERIALS).filter(([, v]) => v <= 0).map(([k]) => k),
]);

export const CRAFT_CATS = ['material', 'farm', 'luck', 'jewel'] as const;

export const CRAFT: Record<string, CraftDef> = {
  bar_copper:       { cat: 'material', ing: { ore_copper: 5 }, out: 1, days: 0, unlock: () => true, hint: 'u_always' },
  bar_silver:       { cat: 'material', ing: { ore_silver: 5 }, out: 1, days: 0, unlock: s => (s.mine.deepest || 0) >= 5, hint: 'u_floor5' },
  bar_gold:         { cat: 'material', ing: { ore_gold: 5 }, out: 1, days: 0, unlock: s => (s.mine.deepest || 0) >= 10, hint: 'u_floor10' },
  bait:             { cat: 'farm', ing: { crop: 2 }, out: 3, days: 0, unlock: s => (s.stats.fishCaught || 0) >= 3, hint: 'u_fish3' },
  bait_gold:        { cat: 'farm', ing: { bait: 3, bar_gold: 1 }, out: 3, days: 0, unlock: s => (s.stats.fishCaught || 0) >= 25, hint: 'u_fish25' },
  bomb:             { cat: 'farm', ing: { ore_copper: 3, stone: 10 }, out: 1, days: 0, unlock: s => (s.mine.deepest || 0) >= 5, hint: 'u_floor5' },
  ladder:           { cat: 'farm', ing: { log: 10, bar_silver: 1 }, out: 1, days: 0, unlock: s => (s.mine.deepest || 0) >= 5, hint: 'u_floor5' },
  bag_1:            { cat: 'farm', ing: { forage: 6, bar_copper: 2 }, money: 3000, out: 0, days: 0, unlock: () => true, once: true, hint: 'u_always' },
  bag_2:            { cat: 'farm', ing: { bar_silver: 3, fish: 10 }, money: 12000, out: 0, days: 0, unlock: s => !!s.p34 && s.p34.bagLv >= 1, once: true, hint: 'u_bag1' },
  charm_kaechong:   { cat: 'luck', ing: { gem_ruby: 1, bar_copper: 2, rice: 3 }, out: 1, days: 0, unlock: s => (s.mine.deepest || 0) >= 8, hint: 'u_floor8' },
  charm_lucky:      { cat: 'luck', ing: { gem_sapphire: 1, bar_silver: 1, fish: 3 }, out: 1, days: 1, unlock: s => (s.mine.deepest || 0) >= 8, hint: 'u_floor8' },
  charm_neck:       { cat: 'luck', ing: { gem_sapphire: 1, bar_silver: 2, eggA: 3 }, out: 1, days: 1, unlock: s => (s.mine.deepest || 0) >= 10, hint: 'u_floor10' },
  charm_amulet:     {
    cat: 'luck',
    ing: { gem_moon: 3, gem_ruby: 2, gem_sapphire: 2, bar_gold: 5, fishRare: 2, eggS: 5 },
    money: 20000,
    out: 1,
    days: 3,
    unlock: s => (s.mine.deepest || 0) >= 15 && (s.stats.fishCaught || 0) >= 40 && !!s.p34 && s.p34.crafted >= 10,
    once: true,
    hint: 'u_amulet',
  },
  ring_ruby:        { cat: 'jewel', ing: { gem_ruby: 1, bar_gold: 1 }, out: 1, days: 1, unlock: s => (s.mine.deepest || 0) >= 10, hint: 'u_floor10' },
  pendant_sapphire: { cat: 'jewel', ing: { gem_sapphire: 1, bar_silver: 2 }, out: 1, days: 1, unlock: s => (s.mine.deepest || 0) >= 8, hint: 'u_floor8' },
  crown_moon:       { cat: 'jewel', ing: { gem_moon: 2, bar_gold: 1, bar_silver: 1 }, out: 1, days: 2, unlock: s => (s.mine.deepest || 0) >= 12, hint: 'u_floor12' },
};

export const TV_SHOP: Record<TvItemId, TvShopDef> = {
  rug:         { price: 3000,  place: 'house' },
  ball:        { price: 3000,  effect: 'pets' },
  lamp:        { price: 3500,  place: 'house' },
  fan:         { price: 4000,  place: 'house' },
  radio:       { price: 5000,  effect: 'spirits' },
  rice_cooker: { price: 3000,  effect: 'rice' },
  cookware:    { price: 8000,  effect: 'cook' },
  scarecrow:   { price: 9000,  effect: 'crops' },
  fridge:      { price: 12000, effect: 'fridge' },
  aquarium:    { price: 15000, place: 'house' },
  bicycle:     { price: 18000, effect: 'speed' },
  sprinkler:   { price: 40000, effect: 'water' },
};

export const DECOS: Record<string, DecoDef> = {
  deco_flower: { art: 'bushFlower', price: 120,  scale: 1.0 },
  deco_bush:   { art: 'bush',       price: 80,   scale: 1.0 },
  deco_pot:    { art: 'flowerPot',  price: 60,   scale: 1.2 },
  deco_sign:   { art: 'sign',       price: 150,  scale: 1.1 },
  deco_well:   { art: 'well',       price: 900,  scale: 1.4 },
  deco_sakura: { art: 'treeSakura', price: 1500, scale: 0.75, tree: true },
  deco_palm:   { art: 'palm',       price: 1100, scale: 0.7,  tree: true },
};

export const CARP_JOBS: Record<CarpJobId, CarpJobDef> = {
  field2:    { price: 8000,  logs: 30, days: 1, once: true, site: [11, 24] },
  storage:   { price: 5000,  logs: 20, days: 1, max: 3,     site: [7, 6] },
  workbench: { price: 4000,  logs: 15, days: 1, once: true, site: [7, 6] },
  bed:       { price: 3000,  logs: 10, days: 1, once: true, site: [7, 6] },
  coop1:     { price: BALANCE.UPGRADES.coop.price, logs: BALANCE.P43.COOP1_LOGS, days: BALANCE.P43.COOP1_DAYS, once: true, site: [10, 6] },
  coop2:     {
    price: 15000,
    logs: 40,
    days: 2,
    once: true,
    site: [10, 6],
    need: s => s.coop.capacity >= BALANCE.COOP_CAPACITY_UPGRADED,
    needKey: 'need_coop16',
  },
  barn:      { price: BALANCE.RANCH.BARN_PRICE, logs: BALANCE.P43.BARN_LOGS, days: BALANCE.P43.BARN_DAYS, once: true, site: [23, 7] },
  barn2:     {
    price: 25000,
    logs: 80,
    days: 3,
    once: true,
    site: [23, 7],
    need: s => !!(s.ranch && s.ranch.built && s.time.day >= s.ranch.buildDay),
    needKey: 'need_barn',
  },
  house:     { price: 20000, logs: 60, days: 3, once: true, site: [7, 6] },
  boat:      { price: BALANCE.DEEP_SEA.BOAT_PRICE, logs: BALANCE.DEEP_SEA.BOAT_LOGS, days: BALANCE.DEEP_SEA.BOAT_DAYS, once: true, site: [55, 34] },
};

export const VILLAGE_BLOCKED_45: ReadonlySet<string> = new Set([
  '42,11',
  '35,9', '40,9', '46,9', '51,9', '39,14', '45,14',
  '34,8', '35,8', '37,8', '38,8', '39,8', '40,8', '41,8', '42,8',
  '44,8', '45,8', '46,8', '47,8', '48,8', '50,8', '51,8', '52,8',
  '34,20', '40,20', '50,21', '39,2', '46,2', '52,2', '39,26', '46,26',
]);
