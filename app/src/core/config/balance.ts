/* Single Source of Truth for ALL game balance numbers (Phase 5.0).
 * Eliminates the old Phase 4.36 drift between config/balance.js, js/core/balance.js, and sim9.js.
 * Units: THB, in-game days, rates 0..1. */

export const BALANCE = {
  // Core world & time
  DAYS_PER_SEASON: 28,
  SEASONS: ['spring', 'summer', 'fall', 'winter'] as const,
  DAY_START_MIN: 6 * 60,        // 06:00
  DAY_END_MIN: 26 * 60,         // 02:00 next day -> pass out
  REAL_SECONDS_PER_DAY: 600,    // 1 game day = 10 real minutes (2.0 game min / real sec)
  START_MONEY: 1000,
  START_FEED: 10,
  BASE_MAX_STAMINA: 100,
  MEDICINE_MAX: 5,
  PASSOUT_STAMINA: 60,
  PASSOUT_FINE_RATE: 0.1,
  PASSOUT_FINE_MAX: 500,

  // Movement (Bug #2 fix: flat 1.85x ONLY while riding bicycle)
  PLAYER_WALK_SPEED: 72,
  SPRINT_SPEED_BONUS: 0.58,     // sprint = 1.58x (113.76 px/s)
  BIKE_SPEED_MULT: 2.20,        // riding bike = 2.20x (158.40 px/s; faster than full-buff sprinting & stacks with speed dish)

  // Coop & chickens
  COOP_CAPACITY: 8,
  COOP_CAPACITY_UPGRADED: 16,
  COOP_CAPACITY_MAX: 24,
  FEED_SILO_MAX: 120,
  INCUBATOR_SLOTS: 1,
  INCUBATOR_SLOTS_UPGRADED: 3,
  INCUBATE_DAYS: 3,
  CHICK_DAYS: 7,
  ELDER_RATIO: 0.85,
  FERTILE_CHANCE: 0.6,
  GOLDEN_FROM_S_CHANCE: 0.05,
  COOP_DIRT_PER_CHICKEN: 6,
  BROOM_CLEAN: 35,
  ROOSTER_PRICE: 1000,

  // Shop / NPC hours
  SHOP_OPEN: 8 * 60,            // 08:00 (Grandma Pha)
  SHOP_CLOSE: 18 * 60,          // 18:00 (Grandma Pha)
  NPC_OPEN: 9 * 60,             // 09:00 (Village shops & clinics)
  NPC_CLOSE: 17 * 60,           // 17:00
  NPC_SLEEP: 21 * 60,           // 21:00 villagers sleep at home
  NPC_DISCOUNT_HEARTS: 5,
  NPC_DISCOUNT: 0.1,

  // Festivals & contests
  FESTIVAL_SEASON: 2,           // fall
  FESTIVAL_DAY: 20,
  FESTIVAL_PRIZE: 3000,
  CHICKEN_FEST_SEASON: 1,       // summer
  CHICKEN_FEST_DAY: 14,
  CHICKEN_FEST_PRIZE: 2000,
  CHICKEN_FEST_HEARTS: 8,

  // Spirits, fortune, mine, marriage
  MAX_SPIRITS: 6,
  SPIRIT_STAGE_XP: [0, 30, 100] as readonly [number, number, number],
  SPIRIT_HAPPY_START: 70,
  SIAMSI_PRICE: 20,
  FORTUNE_PRICE: 100,
  VET_PRICE: 200,
  MINE_MAX_FLOOR: 20,
  RING_GOLD: 3,
  RING_MONEY: 3000,
  MARRY_HEARTS: 10,
  WILD_SPIRITS_PER_DAY: [1, 3] as readonly [number, number],
  WILD_SPOTS: 10,
  CHEST_WEIGHT: 3,

  // Foraging (kept chill as requested by user!)
  FORAGE_PER_DAY: [5, 8] as readonly [number, number],
  FORAGE_SPOTS: 14,

  // Minigames
  ARENA_MAX_PER_DAY: 3,
  RACE_MAX_PER_DAY: 3,
  RACE_LEN: 100,
  QUESTS_PER_DAY: 3,

  // Stamina costs
  STAMINA_COST: {
    hoe: 4,
    can: 2,
    seed: 1,
    broom: 2,
    hand: 0,
    feed: 0,
    medicine: 0,
    rod: 3,
    hammer: 2,
    axe: 4,
  } as Record<string, number>,

  ITEMS: {
    feed: { price: 10, sell: 0 },
    medicine: { price: 150, sell: 0 },
  },

  UPGRADES: {
    incubator: { price: 3000 },
    coop: { price: 8000 },
  },

  SHOP2: {
    rice: 15,
    seasoning: 20,
  } as Record<string, number>,

  // Phase 3.4: bag, charms, fishing, mining
  P34: {
    BAG_LEVELS: [18, 24, 36] as readonly number[],
    BAG_EXEMPT: ['feed', 'medicine'] as readonly string[],
    LUCK_SICK_STEP: 0.2,
    NECK_DAYS: 7,
    NECK_SICK_MULT: 0.5,
    AMULET_SICK_MULT: 0.8,
    LUCKY_DAYS: 7,
    KAECHONG_COOLDOWN: 1,
    TREASURE_BASE: 0.12,
    RICH_VEIN: 0.08,
    RICH_MULT: [3, 5] as readonly [number, number],
    WEAK_PERIOD: 2.2,
    WEAK_WINDOW: 0.65,
    CHICK_SCALE: { chick: 0.4, young: 0.7, adult: 1.0 },
    YOUNG_FROM_DAY: 3,
    NOTIF_MS: 10000,
    NOTIF_LOG: 30,
  },

  // Phase 4.0: ranch
  RANCH: {
    BARN_PRICE: 15000,
    BARN_CAP: 4,
    BARN_CAP_UPGRADED: 8,
    HAY_SILO_MAX: 120,
    HAY_PRICE: 50,
    GRASS_SEED_PRICE: 40,
    GRASS_GROW_DAYS: 2,
    GRASS_WILD_CHANCE: 0.06,
    GRADE_MULT: { C: 1.0, B: 1.25, A: 1.5, S: 2.0 } as Record<string, number>,
    PROCESS_MULT: 1.65,
    PROCESS_DAYS: 1,
    MACHINE_QUEUE: 6,
    PREG_DAYS: 10,
    BABY_DAYS: 7,
    BREED_KIT_PRICE: 3000,
    BREED_MIN_HEARTS: 4,
    AFF: { PET: 20, BRUSH: 25, FED: 5, GRAZE: 10, UNFED: -40, SICK: -10, BAD_WEATHER_OUT: -40 },
    HEALTH: { FED: 10, UNFED: -25, SICK: -15, BAD_WEATHER_OUT: -20 },
    TOOL_PRICE: { pail: 1500, shears: 1500, brush: 800 } as Record<string, number>,
    MAX_DEAD_HISTORY: 20,
  },

  // Phase 4.1: spirit energy & granary
  GRANARY_MAX: 999,
  SPIRIT_ENERGY: {
    MAX: 100,
    COST: 4,
    COST_ROCK: 6,
    COST_FISH: 10,
    LOW: 20,
    LOW_SPEED: 0.5,
    FAV_GAIN: 40,
    BLESS_RICE_PER_SPIRIT: 1,
    HAPPY_FEED_GAIN: 5,
    WET_HAPPY_PENALTY: 5,
    WET_HAPPY_FLOOR: 15,
    WET_COOLDOWN_SEC: 2.5,
  },

  // Phase 4.2: TV, lift, ladder, dig, quarrel, pets, contest
  P42: {
    AUTOSAVE_MIN: 240,
    LIFT: { 5: 300, 10: 800, 15: 1500 } as Record<number, number>,
    LADDER_FLOORS: 3,
    LADDER_PER_DAY: 1,
    DIG_SPOTS: [6, 10] as readonly [number, number],
    DIG_STAMINA: 2,
    DIG_TREASURE: 0.05,
    QUARREL_CHANCE: 0.3,
    QUARREL_MIN_GAP: 3,
    SP_FISH: { fish: 0.4, junk: 0.4 },
    SP_JOB_EVERY: 30,
    PET: {
      DECAY: 30,
      PET_HAPPY: 20,
      FEED_HAPPY: 40,
      PET_AFF: 15,
      FEED_AFF: 25,
      FOOD_PRICE: 40,
      BALL_DECAY: 15,
    },
    CONTEST: {
      cow: { season: 0 as const, date: 20 },
      sheep: { season: 2 as const, date: 10 },
      PRIZE: 3000,
      MIN_HEARTS: 7,
      MIN_HEALTH: 80,
    },
    RECIPE_PRICE_MULT: 6,
  },

  // Phase 4.3: carpenter (SINGLE SOURCE OF TRUTH: DAY_OFF = 1 = Tuesday!)
  P43: {
    WORK_START: 8,
    WORK_END: 17,
    CARPENTER_DAY_OFF: 1, // 0=Mon, 1=Tue (matches NPCS.carpenter.holiday)
    LOG_PRICE: 250,
    LOG_PRICE_CARP: 150,
    AXE_PRICE: 2500,
    AXE_STAMINA: 4,
    LOGS_PER_TREE: 3,
    STUMP_DAYS: 5,
    CHEST_BASE: 40,
    CHEST_STEP: 30,
    STAMINA_HOUSE: 20,
    STAMINA_BED: 10,
    COOP1_LOGS: 20,
    COOP1_DAYS: 1,
    BARN_LOGS: 30,
    BARN_DAYS: 2,
  },

  // Phase 4.5 / 5.0: chill livestock aging (enter elder stage, NEVER die of old age!)
  P45: {
    SP_FISH_STAGE_BONUS: 0.25,
    SP_JOB_XP: 1,
    LIVESTOCK_ELDER_DAYS: {
      cow: 120,
      sheep: 105,
    } as Record<'cow' | 'sheep', number>,
    ELDER_YIELD_CHANCE: 0.6,
  },

  // Phase 4.20: bell
  P420: {
    BELL_PRICE: 500,
    BELL_SECONDS: 10,
    SLOT_DEFAULT: 'hold',
  },

  // Phase 5.0: Gourmet & Masterwork dish quality bonus (eliminates S-grade cooking loss trap)
  GOURMET: {
    SELL_MULT: 1.5,
    STAMINA_MULT: 1.25,
    COST_RATIO_THRESHOLD: 0.75,    // variable-ingredient dishes upgrade to Gourmet (:S) smoothly
    MASTERWORK_MULT: 2.0,          // :SS Masterwork scales above :S so high-grade inputs increase net profit
    MASTERWORK_FLOOR_MULT: 1.35,   // guarantees >= 1.35x max raw ingredient value (zero loss trap)
    MASTERWORK_STAMINA_MULT: 1.5,
    MASTERWORK_TRIGGER_RATIO: 0.78,
  },

  // Maprang's Restaurant ready-to-eat stamina meals (consumed on-site, zero arbitrage)
  RESTAURANT_MEALS: [
    { id: 'khai_dao',          price: 60,  stamina: 25 },
    { id: 'khao_khai_jiao',    price: 120, stamina: 50 },
    { id: 'tom_yam',           price: 180, stamina: 75 },
    { id: 'mango_sticky_rice', price: 220, stamina: 100 },
  ] as ReadonlyArray<{ id: string; price: number; stamina: number }>,

  // Rice cooker daily granary output (improves ROI from ~400d to ~100d)
  RICE_COOKER_DAILY: 2,

  // Prestige passive farm bonuses (endgame rewards)
  PRESTIGE_BONUS: {
    GARDEN_CROP_MULT: 0.05,
    FOUNTAIN_STAMINA_MULT: 0.1,
    MONUMENT_ANIMAL_MULT: 0.1,
    FESTIVAL_AFF_MULT: 0.1,
    ESTATE_SHIP_MULT: 0.1,
  },

  // Save debounce (Low #7)
  SAVE_DEBOUNCE_MS: 600,

  // Phase 5.2 Deep-Sea Pier, Boat Ticket, Carpenter Private Boat & 2.5D FishingScene
  DEEP_SEA: {
    TICKET_PRICE: 500,
    BOAT_PRICE: 50000,
    BOAT_LOGS: 100,
    BOAT_DAYS: 3,
    TIME_SCALE: 0.5, // Clock advances at 50% speed while sailing/fishing at sea
    CAST_STAMINA: 3,
    SPIRIT_SKILL_COOLDOWN: 12,
  },
} as const;

export const PASTURE2 = { x0: 28, y0: 21, x1: 31, y1: 28 } as const;
