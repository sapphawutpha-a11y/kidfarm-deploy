/* Pure data type definitions for KidFarm (Phase 5.0). Zero DOM/Phaser dependencies. */

export type Lang = 'th' | 'en';
export type Gender = 'f' | 'm';
export type SeasonIndex = 0 | 1 | 2 | 3;
export type SeasonKey = 'spring' | 'summer' | 'fall' | 'winter';
export type WeatherType = 'sunny' | 'rain' | 'storm' | 'snow';
export type Grade = 'C' | 'B' | 'A' | 'S';
export type BreedId = 'native' | 'leghorn' | 'rir' | 'silkie' | 'golden';
export type LivestockKind = 'cow' | 'sheep';
export type PetKind = 'cat' | 'dog';
export type SpiritType = 'hom' | 'niao' | 'berry';
export type SpiritJob = 'water' | 'fish';
export type CropId =
  | 'morning_glory'
  | 'corn'
  | 'pumpkin'
  | 'chili'
  | 'holy_basil'
  | 'tomato'
  | 'watermelon'
  | 'jasmine_rice'
  | 'lemongrass'
  | 'cabbage'
  | 'strawberry'
  | 'garlic';
export type OrchardTreeId = 'mango' | 'durian' | 'mangosteen';
export type ToolId = 'hand' | 'hoe' | 'can' | 'seed' | 'feed' | 'medicine' | 'broom' | 'rod' | 'hammer';
export type UpgradableToolId = 'hoe' | 'can' | 'rod' | 'hammer';
export type ForageId =
  | 'hed_khon'
  | 'hed_fang'
  | 'bamboo'
  | 'honey'
  | 'hed_linzhi'
  | 'truffle'
  | 'mango'
  | 'mangosteen'
  | 'durian'
  | 'strawberry'
  | 'tomato'
  | 'chili';
export type IslandId = 'coral_bay' | 'deep_trench' | 'emerald_abyss';
export type FishId =
  | 'nil'
  | 'taphian'
  | 'chon'
  | 'duk'
  | 'salit'
  | 'krai'
  | 'buek'
  | 'thu'
  | 'kaphong'
  | 'insee'
  // Phase 5.2 Deep-Sea Islands (3 islands x 4 fish = 12 new species)
  | 'snapper_red'
  | 'squid_reef'
  | 'barracuda'
  | 'grouper_giant'
  | 'mahi'
  | 'tuna_yellow'
  | 'king_mackerel'
  | 'sailfish'
  | 'bluefin'
  | 'giant_squid'
  | 'oarfish'
  | 'golden_marlin';
export type FishWhere = 'pond' | 'river' | 'sea' | 'deep_sea';
export type FishPattern = 'steady' | 'dart' | 'trick';
export type RockType = 'stone' | 'copper' | 'silver' | 'gold' | 'gem';
export type NpcId =
  | 'vet'
  | 'fisher'
  | 'smith'
  | 'cook'
  | 'teller'
  | 'rancher'
  | 'carpenter'
  | 'phosop'
  | 'courier';
export type AllNpcId = 'pha' | NpcId;
export type GiftReaction = 'loved' | 'liked' | 'neutral' | 'disliked';
export type ShopRoom = 'shop' | 'clinic' | 'smithy' | 'restaurant' | 'tent' | 'hut' | 'carpenter' | 'rancher';
export type CarpJobId =
  | 'field2'
  | 'storage'
  | 'workbench'
  | 'bed'
  | 'coop1'
  | 'coop2'
  | 'barn'
  | 'barn2'
  | 'house'
  | 'boat';
export type TvItemId =
  | 'rug'
  | 'ball'
  | 'lamp'
  | 'fan'
  | 'radio'
  | 'rice_cooker'
  | 'cookware'
  | 'scarecrow'
  | 'fridge'
  | 'aquarium'
  | 'bicycle'
  | 'sprinkler';
export type PrestigeId =
  | 'prestige_garden'
  | 'prestige_fountain'
  | 'prestige_monument'
  | 'prestige_festival'
  | 'prestige_estate';

export interface BreedDef {
  price: number;
  egg: number;
  layRate: number;
  love: number;
  sick: number;
  life: number;
  color: BreedId;
  shop: boolean;
  noRest?: boolean;
}

export interface LivestockDef {
  price: number;
  product: 'milk' | 'wool';
  every: number;
  base: number;
  sick: number;
  love: number;
  size: readonly [number, number];
}

export interface CropDef {
  seasons: readonly SeasonIndex[];
  days: number;
  regrow: number;
  seed: number;
  sell: number;
  feed?: number;
}

export interface OrchardDef {
  cost: number;
  growDays: number;
  fruitDays: number;
  drop: string;
  qty: readonly [number, number];
  sprite: string;
}

export interface ForageDef {
  price: number;
  stamina: number;
  seasons: readonly SeasonIndex[];
  rarity: 1 | 2 | 3;
  weight: number;
}

export interface FishDef {
  where: readonly FishWhere[];
  seasons: readonly SeasonIndex[];
  tier: 1 | 2 | 3;
  diff: number;
  price: number;
  island?: IslandId;
}

export interface DeepSeaIslandDef {
  id: IslandId;
  horizonFrame: string;
  skyTop: string;
  skyBot: string;
  waterTint: number;
  fish: readonly [FishId, FishId, FishId, FishId];
}

export interface RockDef {
  hard: number;
  drop: string;
  minFloor: number;
}

export type FoodBuffKind = 'speed' | 'luck';

export interface RecipeDef {
  ing: Record<string, number>;
  stamina: number;
  sell: number;
  learn: number;
  buff?: FoodBuffKind;
}

export interface CraftDef {
  cat: 'material' | 'farm' | 'luck' | 'jewel';
  ing: Record<string, number>;
  out: number;
  days: number;
  money?: number;
  once?: boolean;
  hint: string;
  unlock: (s: GameStateRef) => boolean;
}

export interface NpcDef {
  gender: Gender;
  marry: boolean;
  holiday: number; // 0=Mon..6=Sun, -1=none
  work: string;
  home: string;
  leisure: string;
  service: string | null;
  fixed?: boolean;
  loved: readonly string[];
  liked: readonly string[];
  disliked: readonly string[];
}

export interface CarpJobDef {
  price: number;
  logs: number;
  days: number;
  once?: boolean;
  max?: number;
  site: readonly [number, number];
  needKey?: string;
  need?: (s: GameStateRef) => boolean;
}

export interface TvShopDef {
  price: number;
  place?: 'house';
  effect?: string;
}

export interface DecoDef {
  art: string;
  price: number;
  scale: number;
  tree?: boolean;
}

export interface RaceTierDef {
  id: 'village' | 'district' | 'royal';
  fee: number;
  prize: number;
  ai: readonly [number, number, number];
}

export interface ArenaOpponentDef {
  id: 'daeng' | 'khiao' | 'pradu' | 'luang';
  tier: number;
  entry: number;
  prize: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  sprite: string;
}

export interface RankDef {
  min: number;
  key: string;
}

export interface PrestigeProjectDef {
  id: PrestigeId;
  price: number;
  score: number;
  minScore?: number;
}

export interface ShopCatalogItem {
  id: string;
  price: number;
  animal?: boolean;
  once?: boolean;
  ranch?: boolean;
}

// Forward-reference type used in data predicates (avoids circular imports)
export interface GameStateRef {
  coop: { capacity: number };
  mine: { deepest: number };
  stats: { fishCaught: number; eggsCollected: number; eggsShipped: number; hatched: number; bestGrade: number; festivalWins: number; dishesCooked: number; upgrades: number };
  chickens: Array<{ alive: boolean; breed: BreedId }>;
  spirits: Array<{ id: number }>;
  npc: Record<string, { aff: number }>;
  ranch?: { built: boolean; buildDay: number };
  p34?: { bagLv: number; crafted: number };
  time: { day: number };
}
