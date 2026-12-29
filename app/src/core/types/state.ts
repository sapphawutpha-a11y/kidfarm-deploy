/* Strict runtime GameState & SaveEnvelope types (Phase 5.0).
 * 100% compatible with Phase 4.36 serialized saves (SAVE_VERSION = 2, prefix 'mae-ploy-chicken-v2:'). */
import type {
  AllNpcId,
  ArenaOpponentDef,
  BreedId,
  CarpJobId,
  CropId,
  ForageId,
  Gender,
  Grade,
  Lang,
  LivestockKind,
  NpcId,
  OrchardTreeId,
  PetKind,
  PrestigeId,
  SeasonIndex,
  SpiritJob,
  SpiritType,
  TvItemId,
  UpgradableToolId,
  WeatherType,
} from './data';

export interface PlayerPos {
  x: number;
  y: number;
  room: string;
  day: number;
  lv?: string;
}

export interface PlayerState {
  name: string;
  gender: Gender;
  stamina: number;
  money: number;
  carrying: number | null;
  carryingPet?: PetKind | null;
  pos423?: PlayerPos;
}

export interface TimeState {
  day: number;
  min: number;
}

export interface WeatherState {
  today: WeatherType;
  tomorrow: WeatherType;
}

export interface Chicken {
  id: number;
  name: string;
  breed: BreedId;
  sex: 'hen' | 'rooster';
  stage: 'chick' | 'adult' | 'elder';
  ageDays: number;
  lifespan: number;
  aff: number;
  health: number;
  sick: boolean;
  pettedToday: boolean;
  fedToday: boolean;
  layCooldown: number;
  alive: boolean;
  diedReason: 'neglect' | 'age' | null;
  place: 'coop' | 'out';
  px: number | null;
  py: number | null;
  carriedToday: boolean;
}

export interface NestEgg {
  breed: BreedId;
  grade: Grade;
  fertile: boolean;
}

export interface IncubatorEgg {
  breed: BreedId;
  grade: Grade;
  golden: boolean;
  daysLeft: number;
}

export interface CoopState {
  clean: number;
  trough: number;
  feedSilo: number;
  doorOpen: boolean;
  capacity: number;
  incubatorSlots: number;
  level: 1 | 2 | 3;
}

export interface FieldCrop {
  type: CropId;
  age: number;
  ripe: boolean;
  harvests: number;
  wilted?: boolean;
}

export interface FieldTile {
  watered: boolean;
  crop: FieldCrop | null;
}

export interface OrchardSlot {
  type: OrchardTreeId;
  stage: 0 | 1 | 2;
  age: number;
}

export interface GameStats {
  eggsCollected: number;
  eggsShipped: number;
  hatched: number;
  bestGrade: number;
  festivalWins: number;
  moneyEarned: number;
  died: number;
  sGrade: number;
  fishCaught: number;
  dishesCooked: number;
  upgrades: number;
  chickensSold: number;
  chickenFestWins: number;
  foraged: number;
  arenaWins: number;
}

export interface YearEvalEntry {
  score: number;
  rank: string;
}

export interface StoryState {
  chapter: number;
  introDone: boolean;
  ending: boolean;
  yearEval: Record<string, YearEvalEntry | boolean>;
}

export interface NpcState {
  aff: number;
  talkedToday: boolean;
  giftedToday: boolean;
  events: number[];
}

export interface FlagsState {
  passedOut: boolean;
  benchRestDay?: number;
  foodBuff?: { kind: 'speed' | 'luck'; day: number } | null;
  petGiftDay?: number;
  homestayGiftDay?: number;
}

export interface SettingsState {
  music: boolean;
  sfx: boolean;
  toasts?: boolean;
  pauseOnBlur?: boolean;
}

export interface SmithJob {
  tool: UpgradableToolId;
  ready: number;
}

export interface Spirit {
  id: number;
  type: SpiritType;
  stage: 0 | 1 | 2;
  xp: number;
  happy: number;
  en: number;
}

export interface WildSpirit {
  id: number;
  type: SpiritType;
  fav: string;
  spot: number;
}

export interface LuckState {
  today: number;
  tomorrow: number;
  known: boolean;
  siamsiDay: number;
  tellerDay: number;
  siamsiNum?: number;
  siamsiBumped?: boolean;
  forecastKnown?: boolean;
  weatherForecastKnown?: boolean;
}

export interface WeddingState {
  npc: NpcId;
  day: number;
}

export interface MineState {
  deepest: number;
  claimedDay?: number;
  claimedChests?: number[];
  claimedVeins?: Record<number, string[]>;
}

export interface CollectionState {
  discovered: Record<string, { count: number; firstDay: number }>;
  rewardsClaimed: number[];
}

export interface ForageItem {
  id: number;
  type: ForageId;
  spot: number;
  picked: boolean;
}

export interface ArenaState {
  wins: number;
  streak: number;
  bestTier: number;
  foughtToday: number;
  trophies: string[];
}

export interface ArenaFighter {
  id: number | string;
  name?: string;
  breed?: BreedId;
  sex?: 'hen' | 'rooster';
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  sp: number;
  guarding: boolean;
}

export interface ArenaTurnEvent {
  who: 'player' | 'enemy';
  mv: 'peck' | 'wing' | 'guard' | 'special' | 'counter';
  dmg: number;
  spGain?: number;
  isCrit?: boolean;
  recoil?: number;
}

export interface ArenaBattle {
  turn: number;
  done: boolean;
  winner: 'player' | 'enemy' | null;
  tierIdx: number;
  opp: ArenaOpponentDef;
  player: ArenaFighter;
  enemy: ArenaFighter;
  log: Array<{ turn: number; events: ArenaTurnEvent[] }>;
}

export interface DecoEntry {
  id: string;
  x: number;
  y: number;
}

export interface QuestEntry {
  id: number;
  npc: AllNpcId;
  cat: string;
  qty: number;
  money: number;
  aff: number;
  done: boolean;
}

export interface RaceState {
  today: number;
  day: number;
  wins: number;
  races: number;
  best: Record<string, number>;
}

export interface P3State {
  deco: DecoEntry[];
  quests: QuestEntry[];
  questDay: number;
  race: RaceState;
  stats: { questsDone: number; decoPlaced: number };
  pets: Record<PetKind, boolean>;
}

export interface CraftQueueEntry {
  id: string;
  daysLeft: number;
}

export interface EquipState {
  neck: { days: number } | null;
  lucky: { days: number } | null;
  amulet: boolean;
}

export interface P34State {
  bagLv: number;
  chest: Record<string, number>;
  starred: Record<string, boolean>;
  bagOrder: string[];
  equip: EquipState;
  kaechongDay: number;
  craftQ: CraftQueueEntry[];
  onceDone: Record<string, boolean>;
  crafted: number;
  seenRecipes: Record<string, boolean>;
}

export interface LivestockAnimal {
  id: string;
  kind: LivestockKind;
  name: string;
  stage: 'baby' | 'adult' | 'elder';
  ageDays: number;
  aff: number;
  health: number;
  sick: boolean;
  alive: boolean;
  diedReason?: 'neglect' | null;
  ready: boolean;
  readyGrade?: Grade | null;
  woolDays: number;
  pregnant: number;
  pettedToday: boolean;
  brushedToday: boolean;
  fedToday: boolean;
  grazedToday: boolean;
  place: 'barn' | 'out';
  gradeBonus?: number;
}

export interface PastureTile {
  stage: 0 | 1 | 2;
  planted: boolean;
}

export interface MachineQueueEntry {
  key: string;
  days: number;
}

export interface RanchState {
  built: boolean;
  buildDay: number;
  builtNotified?: boolean;
  doorOpen: boolean;
  trough: number;
  hay: number;
  cap: number;
  animals: LivestockAnimal[];
  pasture: Record<string, PastureTile>;
  press: MachineQueueEntry[];
  wheel: MachineQueueEntry[];
  tools: { pail: boolean; shears: boolean; brush: boolean };
  nextId: number;
  stats: { milk: number; wool: number; born: number; died: number };
}

export interface P41State {
  blessFreeDay: number;
  dev: boolean;
  devLog: Array<{ day: number; cmd: string }>;
}

export interface PetStatus {
  aff: number;
  happy: number;
  petted: boolean;
  fed: boolean;
  heldDay?: number;
}

export interface QuarrelState {
  a: number;
  b: number;
  day: number;
  fed: Record<number, boolean>;
}

export interface DigSpot {
  x: number;
  y: number;
}

export type FurnDir = 'front' | 'back' | 'left' | 'right';

export interface P42State {
  owned: Partial<Record<TvItemId, boolean>>;
  orders: Array<{ id: TvItemId; day: number }>;
  lastSaveMin: number | null;
  jobs: Record<string, SpiritJob>;
  jobClock: number;
  quarrel: QuarrelState | null;
  lastQuarrelDay: number;
  checkpoints: number[];
  ladderDay: number;
  dig: { day: number; spots: DigSpot[] };
  pets: Record<PetKind, PetStatus>;
  contest: Record<string, 'gold' | 'silver' | 'lose'>;
  recipesBought: string[];
  pinned: Array<string | number>;
  furnPos?: Record<number, Record<string, [number, number]>>;
  furnDir?: Record<number, Record<string, FurnDir>>;
  sprinklerPos?: [number, number] | null;
}

export interface CarpActiveJob {
  id: CarpJobId;
  minLeft: number;
  startDay: number;
}

export interface P43State {
  done: Partial<Record<CarpJobId, number>>;
  job: CarpActiveJob | null;
  stumps: Record<string, number>;
  axe: boolean;
  chestBase: number;
}

export interface DayReportEntry {
  key: string;
  p: Record<string, string | number | boolean>;
}

export interface P45State {
  spiritOrder: number[];
  courierToday: boolean;
  lastReport: DayReportEntry[];
  returnedDecos: number;
  villageMigrated?: boolean;
  savedAt: string | null;
}

export interface P420State {
  bell: boolean;
  slot: string;
  quickTools?: string[];
  bikeAt: [number, number] | null;
}

export interface FurnPlacement {
  x: number;
  y: number;
  dir: FurnDir;
}

export interface P50State {
  prestige: Partial<Record<PrestigeId, boolean>>;
}

export interface GameState {
  version: number;
  rng: number;
  lang: Lang;
  player: PlayerState;
  time: TimeState;
  weather: WeatherState;
  inv: Record<string, number>;
  eggs: Record<string, number>;
  chickens: Chicken[];
  nextChickenId: number;
  nest: NestEgg[];
  incubator: IncubatorEgg[];
  coop: CoopState;
  fields: Record<string, FieldTile>;
  ship: Record<string, number>;
  stats: GameStats;
  story: StoryState;
  npc: Record<string, NpcState>;
  flags: FlagsState;
  settings: SettingsState;
  tools: Record<UpgradableToolId, number>;
  smith: SmithJob | null;
  spirits: Spirit[];
  nextSpiritId: number;
  granary: number;
  wild: WildSpirit[];
  nextWildId: number;
  luck: LuckState;
  spouse: NpcId | null;
  wedding: WeddingState | null;
  recipes: string[];
  mine: MineState;
  blessDay: number;
  collection: CollectionState;
  forage: ForageItem[];
  arena: ArenaState;
  orchard: Array<OrchardSlot | null>;
  p3: P3State;
  p34: P34State;
  ranch: RanchState;
  p41: P41State;
  p42: P42State;
  p43: P43State;
  p45: P45State;
  p420: P420State;
  furn425?: Record<number, Record<string, FurnPlacement>>;
  p50: P50State;
}

export interface CalendarDate {
  year: number;
  season: SeasonIndex;
  date: number;
}

export interface SaveEnvelope {
  app: 'mae-ploy-chicken';
  saveVersion: number;
  savedAt: string;
  state: GameState;
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
  [k: string]: unknown;
}

export interface SpiritGrowthEvent {
  id: number;
  type: SpiritType;
  stage: number;
}

export interface SpiritJobLogEntry {
  id: number;
  job: SpiritJob;
  out: string;
}

export interface SimTransientEvents {
  carpDone: CarpJobId[];
  spiritGrew: SpiritGrowthEvent[];
  jobLog: SpiritJobLogEntry[];
}
