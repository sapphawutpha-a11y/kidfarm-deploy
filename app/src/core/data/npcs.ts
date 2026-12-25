/* Single Source of Truth for all NPCs, weekly holidays, hours, stroll locations, and gifts (Phase 5.0).
 * Every weekday 0=Mon..6=Sun has at most one village shop closed:
 *   Mon(0): cook | Tue(1): carpenter | Wed(2): fisher | Thu(3): smith
 *   Fri(4): rancher | Sat(5): teller | Sun(6): vet */
import type { AllNpcId, GiftReaction, NpcDef, NpcId, ShopRoom } from '../types/data';

export const GIFT_AFF: Record<GiftReaction, number> = {
  loved: 80,
  liked: 40,
  neutral: 15,
  disliked: -30,
};

export const HEART_EVENTS: readonly number[] = [2, 4, 6, 8];

export const PHA_PREF: Pick<NpcDef, 'loved' | 'liked' | 'disliked'> = {
  loved: ['eggS', 'dish_khai_palo'],
  liked: ['egg', 'dish', 'crop'],
  disliked: ['ore', 'stone'],
};

export const NPCS: Record<NpcId, NpcDef> = {
  vet: {
    gender: 'f', marry: true, holiday: 6,
    work: 'vet_work', home: 'vet_home', leisure: 'plaza', service: 'vet',
    loved: ['eggA', 'dish_khao_tom_pla'], liked: ['egg', 'crop', 'dish'], disliked: ['ore', 'stone'],
  },
  fisher: {
    gender: 'm', marry: true, holiday: 2,
    work: 'fisher_work', home: 'fisher_home', leisure: 'beach', service: 'fisher',
    loved: ['fishRare', 'dish_tom_yam'], liked: ['fish', 'dish'], disliked: ['crop_pumpkin'],
  },
  smith: {
    gender: 'm', marry: true, holiday: 3,
    work: 'smith_work', home: 'smith_home', leisure: 'pond', service: 'smith',
    loved: ['gem', 'ore_gold', 'dish_khai_palo'], liked: ['ore', 'dish'], disliked: ['crop_morning_glory'],
  },
  cook: {
    gender: 'f', marry: true, holiday: 0,
    work: 'cook_work', home: 'cook_home', leisure: 'plaza2', service: 'cook',
    loved: ['crop_pumpkin', 'eggS'], liked: ['egg', 'crop', 'fish'], disliked: ['ore', 'stone', 'gem'],
  },
  teller: {
    gender: 'f', marry: true, holiday: 5,
    work: 'teller_work', home: 'teller_home', leisure: 'shrine', service: 'teller',
    loved: ['gem_moon', 'dish_khao_pan'], liked: ['gem', 'crop_corn', 'dish'], disliked: ['fish'],
  },
  rancher: {
    gender: 'm', marry: false, holiday: 4,
    work: 'rancher_work', home: 'rancher_home', leisure: 'rancher_leisure', service: 'rancher',
    loved: ['milk', 'wool', 'yarn', 'cheese', 'dish_khai_jiao'], liked: ['egg', 'crop', 'dish'], disliked: ['ore', 'stone', 'gem'],
  },
  carpenter: {
    gender: 'f', marry: true, holiday: 1, // Tuesday (Bug #10 + P43.DAY_OFF drift fix!)
    work: 'carp_work', home: 'carp_home', leisure: 'carp_leisure', service: 'carpenter',
    loved: ['log', 'dish_khao_pan', 'dish_khai_jiao'], liked: ['ore', 'dish', 'crop'], disliked: ['fish'],
  },
  phosop: {
    gender: 'f', marry: false, holiday: -1, fixed: true,
    work: 'phosop_work', home: 'phosop_work', leisure: 'phosop_work', service: 'phosop',
    loved: ['dish_khao_pan', 'dish_khao_tom_pla', 'dish_khao_khai_jiao'], liked: ['crop', 'dish'], disliked: ['ore', 'stone'],
  },
  courier: {
    gender: 'm', marry: false, holiday: -1,
    work: 'courier_work', home: 'courier_home', leisure: 'courier_home', service: null,
    loved: ['dish_khao_pan', 'milk'], liked: ['egg', 'crop', 'dish', 'fish'], disliked: ['stone'],
  },
};

export const NPC_IDS: readonly NpcId[] = [
  'vet', 'fisher', 'smith', 'cook', 'teller', 'rancher', 'carpenter', 'phosop', 'courier',
];
export const VILLAGER_IDS: readonly NpcId[] = ['rancher', 'carpenter', 'courier'];

export const NPC_HOURS: Record<AllNpcId, readonly [string, string]> = {
  pha:       ['08:00', '18:00'],
  vet:       ['09:00', '17:00'],
  fisher:    ['09:00', '17:00'],
  smith:     ['09:00', '17:00'],
  cook:      ['09:00', '17:00'],
  teller:    ['09:00', '17:00'],
  rancher:   ['08:00', '17:00'],
  carpenter: ['08:00', '17:00'],
  phosop:    ['06:00', '21:00'],
  courier:   ['08:00', '17:00'], // Visible during daytime around village gate & deliveries
};

export const NPC_STROLL: Record<string, readonly [string, string]> = {
  rancher:   ['หน้าร้านปศุสัตว์', 'In front of the ranch shop'],
  carpenter: ['ถนนหมู่บ้าน', 'Village road'],
  courier:   ['ทางเข้าหมู่บ้าน', 'Village gate'],
};

export const ROOM_NPC: Record<ShopRoom, AllNpcId> = {
  shop: 'pha',
  clinic: 'vet',
  smithy: 'smith',
  restaurant: 'cook',
  tent: 'teller',
  hut: 'fisher',
  carpenter: 'carpenter',
  rancher: 'rancher',
};
