/* Story chapters, expanded ranks (0..7), prestige gold sinks, quests, race, arena, album tabs. */
import { NPC_IDS } from './npcs';
import { FISH, SHELLS } from './world';
import type {
  ArenaOpponentDef,
  GameStateRef,
  PrestigeProjectDef,
  RaceTierDef,
  RankDef,
} from '../types/data';

// Expanded 8-tier farm ranks (Phase 5.0 endgame progression)
export const RANKS: readonly RankDef[] = [
  { min: 0,     key: 'rank0' },
  { min: 300,   key: 'rank1' },
  { min: 1000,  key: 'rank2' },
  { min: 2500,  key: 'rank3' },
  { min: 4000,  key: 'rank4' },
  { min: 6000,  key: 'rank5' },
  { min: 8500,  key: 'rank6' },
  { min: 11000, key: 'rank7' },
];

// Chill endgame prestige gold sinks (total: 425,000 THB)
export const PRESTIGE_PROJECTS: readonly PrestigeProjectDef[] = [
  { id: 'prestige_garden',   price: 25000,  score: 400 },
  { id: 'prestige_fountain', price: 50000,  score: 700 },
  { id: 'prestige_monument', price: 100000, score: 1200 },
  { id: 'prestige_festival', price: 50000,  score: 600 },
  { id: 'prestige_estate',   price: 200000, score: 2500 },
];

export const CHAPTERS: ReadonlyArray<{ id: string; check: (s: GameStateRef) => boolean }> = [
  { id: 'first_egg', check: s => s.stats.eggsCollected >= 1 },
  { id: 'ship10',    check: s => s.stats.eggsShipped >= 10 },
  { id: 'spirit',    check: s => s.spirits.length >= 1 },
  { id: 'three',     check: s => s.chickens.filter(c => c.alive).length >= 3 },
  { id: 'fish',      check: s => s.stats.fishCaught >= 1 },
  { id: 'cook',      check: s => s.stats.dishesCooked >= 1 },
  { id: 'hatch',     check: s => s.stats.hatched >= 1 },
  { id: 'friend',    check: s => ['pha', ...NPC_IDS].some(id => Math.floor((s.npc[id]?.aff ?? 0) / 100) >= 4) },
  { id: 'mine5',     check: s => s.mine.deepest >= 5 },
  { id: 'gradeA',    check: s => s.stats.bestGrade >= 2 },
  { id: 'upgrade',   check: s => s.stats.upgrades >= 1 },
  { id: 'squad',     check: s => s.spirits.length >= 3 },
  { id: 'gradeS',    check: s => s.stats.bestGrade >= 3 },
  { id: 'festival',  check: s => s.stats.festivalWins >= 1 },
  { id: 'golden',    check: s => s.chickens.some(c => c.alive && c.breed === 'golden') },
];

export const COLLECTION_TABS: ReadonlyArray<{ id: string; items: readonly string[] }> = [
  { id: 'eggs',    items: ['eggC', 'eggB', 'eggA', 'eggS', 'eggG'] },
  { id: 'fish',    items: Object.keys(FISH).map(k => `fish_${k}`) },
  {
    id: 'crops',
    items: [
      'crop_morning_glory', 'crop_corn', 'crop_pumpkin',
      'crop_chili', 'crop_holy_basil', 'crop_tomato',
      'crop_watermelon', 'crop_jasmine_rice', 'crop_lemongrass',
      'crop_cabbage', 'crop_strawberry', 'crop_garlic',
    ],
  },
  { id: 'produce', items: ['forage_mango', 'forage_mangosteen', 'forage_durian', 'forage_strawberry', 'forage_tomato', 'forage_chili'] },
  { id: 'ores',    items: ['stone', 'ore_copper', 'ore_silver', 'ore_gold', 'gem_ruby', 'gem_sapphire', 'gem_moon'] },
  { id: 'forage',  items: ['forage_hed_khon', 'forage_hed_fang', 'forage_bamboo', 'forage_honey', 'forage_hed_linzhi', 'forage_truffle'] },
  { id: 'ranch',   items: ['milk_C', 'milk_B', 'milk_A', 'milk_S', 'wool_C', 'wool_B', 'wool_A', 'wool_S', 'cheese', 'yarn'] },
  { id: 'beach',   items: Object.keys(SHELLS).map(k => `shell_${k}`) },
];

export const COLLECTION_MILESTONES: ReadonlyArray<{ pct: number; prize: number }> = [
  { pct: 25, prize: 500 },
  { pct: 50, prize: 1500 },
  { pct: 75, prize: 3000 },
  { pct: 100, prize: 10000 },
];

// Matches chill economy tuning from js/core/balance.js
export const RACE_TIERS: readonly RaceTierDef[] = [
  { id: 'village',  fee: 50,  prize: 250,  ai: [0.86, 0.9, 0.94] },
  { id: 'district', fee: 150, prize: 650,  ai: [0.95, 0.99, 1.03] },
  { id: 'royal',    fee: 300, prize: 1100, ai: [1.05, 1.09, 1.13] },
];

export const RACE_BREED: Record<string, number> = {
  native: 1.15,
  leghorn: 1.08,
  rir: 1.03,
  silkie: 0.92,
  golden: 1.12,
};

export const ARENA_OPPONENTS: readonly ArenaOpponentDef[] = [
  { id: 'daeng', tier: 1, entry: 100, prize: 300,  hp: 78,  atk: 16, def: 8,  spd: 11, sprite: 'roo_rir' },
  { id: 'khiao', tier: 2, entry: 250, prize: 650,  hp: 95,  atk: 19, def: 12, spd: 14, sprite: 'roo_native' },
  { id: 'pradu', tier: 3, entry: 450, prize: 1200, hp: 130, atk: 25, def: 17, spd: 18, sprite: 'roo_golden' },
  { id: 'luang', tier: 4, entry: 800, prize: 1800, hp: 175, atk: 33, def: 22, spd: 22, sprite: 'roo_fighter' },
];

export const QUEST_POOL: Record<string, ReadonlyArray<readonly [string, number, number, number]>> = {
  pha:       [['eggB', 3, 6, 70], ['crop_corn', 2, 4, 90]],
  vet:       [['eggB', 2, 4, 75], ['crop_morning_glory', 3, 5, 55]],
  fisher:    [['fish', 1, 3, 90], ['dish', 1, 1, 200]],
  smith:     [['ore_copper', 2, 5, 30], ['stone', 5, 10, 5]],
  cook:      [['crop_morning_glory', 3, 6, 55], ['eggB', 3, 5, 70], ['crop_pumpkin', 1, 2, 380]],
  teller:    [['crop_corn', 2, 3, 90], ['dish', 1, 1, 200]],
  rancher:   [['eggB', 2, 4, 75], ['crop_corn', 2, 4, 90], ['milk', 1, 2, 180], ['wool', 1, 2, 220], ['cheese', 1, 1, 320]],
  carpenter: [['log', 5, 10, 20], ['ore_copper', 2, 4, 30], ['dish', 1, 1, 200]],
};
