import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  activeFoodBuff,
  addChicken,
  bless,
  BREEDS,
  buy,
  buyPrestige,
  claimHighHeartPetGift,
  cook,
  CROPS,
  deserialize,
  eat,
  endDay,
  getVillageGathering,
  giftNpc,
  giftPha,
  invAdd,
  luckOf,
  newGame,
  plant,
  playerWalkSpeedMult,
  PRESTIGE_PROJECTS,
  previewCook,
  RACE_BREED,
  RECIPES,
  SAVE_VERSION,
  serialize,
  till,
  type CropId,
  type SeasonIndex,
} from '../../src/core';
import { FRAME_ATLAS } from '../../src/assets/atlasIndex';
import { STATIC_ICONS } from '../../src/assets/iconManifest';
import { APP_VERSION } from '../../src/ui';
import { npcRichChat } from '../../src/ui/npcChat';
import { EN, setLang, TH } from '../../src/i18n';

const ROOT = path.resolve(__dirname, '../..');

const NEW_CROPS: CropId[] = [
  'chili',
  'holy_basil',
  'tomato',
  'watermelon',
  'jasmine_rice',
  'lemongrass',
  'cabbage',
  'strawberry',
  'garlic',
];

const V6_ATLAS_FRAMES = [
  'thai_raintree',
  'thai_ratchaphruek',
  'thai_flamboyant',
  'thai_bamboo',
  'thai_banana',
  'thai_dragon_jar',
  'thai_bamboo_bench',
  'thai_coop_basket',
  'thai_clothesline',
  'thai_herb_pots',
  'thai_garland_stand',
  'thai_soup_pot',
  'thai_market_stall',
  ...NEW_CROPS.map(id => `crop_${id}_2`),
];

describe('v6.0.0 Phase 5 Regressions — Painterly Thai Atlas, 12 Crops, 5 Breed Traits, Living Village & Micro-Delights', () => {
  it('1. APP_VERSION is v6.0.0, SAVE_VERSION is 3, and single 512px thai_v6_atlas.webp + 18 crop/seed icons stay RAM-lean', () => {
    expect(APP_VERSION).toMatch(/^v6\.\d+\.\d+$/);
    expect(SAVE_VERSION).toBe(3);

    const atlasWebp = path.join(ROOT, 'public/assets/atlases/thai_v6_atlas.webp');
    const atlasJson = path.join(ROOT, 'public/assets/atlases/thai_v6_atlas.json');
    expect(fs.existsSync(atlasWebp)).toBe(true);
    expect(fs.existsSync(atlasJson)).toBe(true);

    const stat = fs.statSync(atlasWebp);
    expect(stat.size).toBeGreaterThan(10_000);
    expect(stat.size).toBeLessThan(160_000); // RAM/disk budget: single compact WebP (< 160 KB)

    const meta = JSON.parse(fs.readFileSync(atlasJson, 'utf-8')) as {
      frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>;
      meta: { size: { w: number; h: number } };
    };
    expect(meta.meta.size.w).toBeLessThanOrEqual(512);
    expect(meta.meta.size.h).toBeLessThanOrEqual(512);

    for (const frame of V6_ATLAS_FRAMES) {
      expect(meta.frames[frame], `missing frame ${frame} in thai_v6_atlas.json`).toBeTruthy();
      expect(FRAME_ATLAS[frame]).toBe('thai_v6');
    }

    for (const cropId of NEW_CROPS) {
      for (const key of [`crop_${cropId}`, `seed_${cropId}`]) {
        expect(STATIC_ICONS.has(key), `missing ${key} in STATIC_ICONS`).toBe(true);
        expect(fs.existsSync(path.join(ROOT, `public/assets/icons/${key}.webp`))).toBe(true);
      }
    }
  });

  it('2. Expands CROPS to 12 Thai varieties across all 4 seasons (including Winter!) + 5 Thai dishes with speed/luck buffs', () => {
    const cropIds = Object.keys(CROPS) as CropId[];
    expect(cropIds.length).toBe(12);

    // Every season 0..3 must have at least 3 plantable crops (no empty Winter!)
    for (const season of [0, 1, 2, 3] as SeasonIndex[]) {
      const inSeason = cropIds.filter(id => CROPS[id].seasons.includes(season));
      expect(inSeason.length, `season ${season} needs >= 3 crops`).toBeGreaterThanOrEqual(3);
    }

    // Winter farming actually works on Day 85 (Year 1 Winter Day 1)
    const s = newGame({ seed: 6001 });
    s.time.day = 85; // season 3 (Winter)
    s.player.money = 5000;
    const buyRes = buy(s, 'seed_strawberry', 2, 'pha');
    expect(buyRes.ok).toBe(true);
    expect(till(s, 3, 13, true).ok).toBe(true);
    expect(plant(s, 3, 13, 'strawberry').ok).toBe(true);

    // 5 new Thai dishes exist and speed/luck buffs work cleanly
    const newDishes = [
      'kaphrao_khai_dao',
      'tom_kha_gai',
      'watermelon_shake',
      'cabbage_fish_sauce',
      'strawberry_chili_salt',
    ];
    for (const rid of newDishes) {
      expect(RECIPES[rid], `missing recipe ${rid}`).toBeTruthy();
    }

    const baseSpeed = playerWalkSpeedMult(s, 'farm');
    invAdd(s, 'dish_watermelon_shake', 1);
    expect(eat(s, 'dish_watermelon_shake').ok).toBe(true);
    expect(activeFoodBuff(s)).toBe('speed');
    expect(playerWalkSpeedMult(s, 'farm')).toBeGreaterThan(baseSpeed);

    const baseLuck = luckOf(s);
    invAdd(s, 'dish_tom_kha_gai', 1);
    expect(eat(s, 'dish_tom_kha_gai').ok).toBe(true);
    expect(activeFoodBuff(s)).toBe('luck');
    expect(luckOf(s)).toBeGreaterThan(baseLuck);
  });

  it('3. Implements all 5 distinct chicken breed traits with zero nerfs to egg multipliers', () => {
    // Native: buffed base 78 THB, +15% race speed, rain-hardy outdoors
    expect(BREEDS.native.egg).toBe(78);
    expect(RACE_BREED.native).toBe(1.15);

    const sRain = newGame({ seed: 6002 });
    sRain.weather.today = 'rain';
    sRain.coop.doorOpen = true;
    sRain.coop.trough = 10;
    const nativeHen = addChicken(sRain, { breed: 'native', sex: 'hen', stage: 'adult', ageDays: 15, aff: 60 });
    nativeHen.health = 90;
    nativeHen.fedToday = true;
    const legHen = addChicken(sRain, { breed: 'leghorn', sex: 'hen', stage: 'adult', ageDays: 15, aff: 60 });
    legHen.health = 90;
    legHen.fedToday = true;
    endDay(sRain);
    expect(nativeHen.health).toBeGreaterThan(legHen.health);

    // RIR: rich egg elevates standard dish to Gourmet (:S) in both previewCook & cook
    const sRir = newGame({ seed: 6003 });
    invAdd(sRir, 'egg:rir|C|0', 1);
    invAdd(sRir, 'seasoning', 1);
    expect(previewCook(sRir, 'khai_dao').tier).toBe('S');
    const rirCook = cook(sRir, 'khai_dao');
    expect(rirCook.ok).toBe(true);
    expect(rirCook.key).toBe('dish_khai_dao:S');

    // Leghorn: keeps noRest: true and clean coop >= 80 can bump egg grade up +1 tier
    expect(BREEDS.leghorn.noRest).toBe(true);
    let bumped = false;
    for (let seed = 1; seed <= 40 && !bumped; seed++) {
      const sLeg = newGame({ seed: 6100 + seed });
      sLeg.coop.clean = 95;
      sLeg.coop.trough = 10;
      const hen = addChicken(sLeg, { breed: 'leghorn', sex: 'hen', stage: 'adult', ageDays: 20, aff: 0 });
      hen.health = 100;
      hen.fedToday = true;
      endDay(sLeg);
      if (sLeg.nest.some(e => e.breed === 'leghorn' && e.grade !== 'C')) bumped = true;
    }
    expect(bumped).toBe(true);

    // Silkie: 2x NPC gift affection + Phosop Shrine extra luck
    const sSil1 = newGame({ seed: 6004 });
    const sSil2 = newGame({ seed: 6004 });
    invAdd(sSil1, 'egg:native|C|0', 1);
    invAdd(sSil2, 'egg:silkie|C|0', 1);
    const gNative = giftNpc(sSil1, 'cook', 'egg:native|C|0');
    const gSilkie = giftNpc(sSil2, 'cook', 'egg:silkie|C|0');
    expect(gNative.ok && gSilkie.ok).toBe(true);
    expect(sSil2.npc.cook.aff).toBeGreaterThan(sSil1.npc.cook.aff);

    const sPha1 = newGame({ seed: 6005 });
    const sPha2 = newGame({ seed: 6005 });
    invAdd(sPha1, 'egg:native|C|0', 1);
    invAdd(sPha2, 'egg:silkie|C|0', 1);
    giftPha(sPha1, 'native|C|0');
    giftPha(sPha2, 'silkie|C|0');
    expect(sPha2.npc.pha.aff).toBeGreaterThan(sPha1.npc.pha.aff);

    const sShrine1 = newGame({ seed: 6006 });
    const sShrine2 = newGame({ seed: 6006 });
    sShrine1.luck.today = 0;
    sShrine2.luck.today = 0;
    invAdd(sShrine1, 'egg:native|C|0', 1);
    invAdd(sShrine2, 'egg:silkie|C|0', 1);
    bless(sShrine1, 'egg:native|C|0');
    bless(sShrine2, 'egg:silkie|C|0');
    expect(sShrine2.luck.today).toBeGreaterThan(sShrine1.luck.today);

    // Golden: morning aura boosts coop-mates' aff & health
    const sGold = newGame({ seed: 6007 });
    sGold.coop.trough = 10;
    const buddy = addChicken(sGold, { breed: 'native', sex: 'hen', stage: 'adult', ageDays: 15, aff: 40 });
    buddy.health = 80;
    buddy.fedToday = true;
    const gold = addChicken(sGold, { breed: 'golden', sex: 'hen', stage: 'adult', ageDays: 15, aff: 80 });
    gold.health = 100;
    gold.fedToday = true;
    endDay(sGold);
    expect(buddy.aff).toBeGreaterThanOrEqual(50);
    expect(buddy.health).toBeGreaterThanOrEqual(85);
  });

  it('4. Transforms all 5 prestige items into Living Village Restoration projects with tangible world bonuses', () => {
    expect(PRESTIGE_PROJECTS.map(p => p.id)).toEqual([
      'prestige_garden',
      'prestige_fountain',
      'prestige_monument',
      'prestige_festival',
      'prestige_estate',
    ]);

    const s = newGame({ seed: 6008 });
    s.player.money = 1_000_000;
    const baseOutSpeed = playerWalkSpeedMult(s, 'out');
    expect(buyPrestige(s, 'prestige_monument').ok).toBe(true);
    expect(playerWalkSpeedMult(s, 'out')).toBeGreaterThan(baseOutSpeed);

    // Restored Shrine boosts bless() Phosop affection and spirit XP
    const sF1 = newGame({ seed: 6009 });
    const sF2 = newGame({ seed: 6009 });
    sF2.p50.prestige.prestige_fountain = true;
    invAdd(sF1, 'crop_morning_glory', 1);
    invAdd(sF2, 'crop_morning_glory', 1);
    const b1 = bless(sF1, 'crop_morning_glory');
    const b2 = bless(sF2, 'crop_morning_glory');
    expect(b1.ok && b2.ok).toBe(true);
    expect(b2.shrineRestored).toBe(true);
    expect(sF2.npc.phosop.aff).toBeGreaterThan(sF1.npc.phosop.aff);

    // Mae Ploy's Homestay leaves a morning neighbor gift every 3rd day
    const sHome = newGame({ seed: 6010 });
    sHome.p50.prestige.prestige_estate = true;
    sHome.time.day = 2; // endDay increments to day 3 (day % 3 === 0)
    const report = endDay(sHome);
    expect(report.some(r => r.key === 'rpt_homestay_gift')).toBe(true);
    expect(sHome.flags.homestayGiftDay).toBe(3);

    // Live world ambiance wires all 5 restoration project sprites
    const ambianceSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/worldAmbiance.ts'), 'utf-8');
    expect(ambianceSrc).toContain('prestige_monument');
    expect(ambianceSrc).toContain('prestige_festival');
    expect(ambianceSrc).toContain('prestige_garden');
    expect(ambianceSrc).toContain('prestige_fountain');
    expect(ambianceSrc).toContain('prestige_estate');
  });

  it('5. Supports Friday/Sunday weekly NPC gatherings and distinct character voices with zero em-dashes', () => {
    const s = newGame({ seed: 6011 });
    // Day 1 = Sunday (weekday 6), so Day 6 = Friday (weekday 4) & Day 8 = Sunday (weekday 6)
    s.weather.today = 'sunny';
    s.time.day = 6;
    s.time.min = 18 * 60 + 30;
    expect(getVillageGathering(s)).toBe('friday_supper');

    s.time.day = 8;
    s.time.min = 18 * 60 + 30;
    expect(getVillageGathering(s)).toBe('sunday_plaza');

    s.weather.today = 'rain';
    expect(getVillageGathering(s)).toBe(null);

    s.weather.today = 'sunny';
    s.time.min = 12 * 60;
    expect(getVillageGathering(s)).toBe(null);

    // Verify Thai & English dialogue has zero em-dashes or middots
    s.time.day = 6;
    s.time.min = 19 * 60;
    for (const lang of ['th', 'en'] as const) {
      setLang(lang);
      for (const npc of ['pha', 'vet', 'cook', 'smith', 'carpenter', 'fisher'] as const) {
        const line = npcRichChat(npc, 'greet', s, 2);
        expect(line.length).toBeGreaterThan(8);
        expect(line.includes('—')).toBe(false);
        expect(line.includes('·')).toBe(false);
      }
    }
    setLang('th');
  });

  it('6. Grants high-heart evening pet keepsake once/day and preserves save backward compatibility', () => {
    const s = newGame({ seed: 6012 });
    s.p3.pets.dog = true;
    s.p42.pets.dog.happy = 40;
    expect(claimHighHeartPetGift(s, 'dog').ok).toBe(false);

    s.p42.pets.dog.happy = 65;
    const first = claimHighHeartPetGift(s, 'dog');
    expect(first.ok).toBe(true);
    expect(first.item).toBeTruthy();
    expect(claimHighHeartPetGift(s, 'dog').ok).toBe(false);

    // Save serialization & migration sanitizes malformed v6 flags safely
    s.flags.foodBuff = { kind: 'speed', day: s.time.day };
    const raw = JSON.parse(serialize(s)) as { state: { flags: Record<string, unknown> } };
    raw.state.flags.petGiftDay = Number.NaN;
    raw.state.flags.foodBuff = { kind: 'invalid', day: 'oops' };
    const restored = deserialize(JSON.stringify(raw));
    expect(restored.flags.foodBuff).toBeUndefined();
    expect(restored.flags.petGiftDay).toBeUndefined();

    // Breed traits exist in both TH & EN with zero em-dashes
    for (const breed of ['native', 'leghorn', 'rir', 'silkie', 'golden'] as const) {
      expect(TH.breed_trait[breed]).toBeTruthy();
      expect(EN.breed_trait[breed]).toBeTruthy();
      expect(TH.breed_trait[breed].includes('—')).toBe(false);
      expect(EN.breed_trait[breed].includes('—')).toBe(false);
    }
  });
});
