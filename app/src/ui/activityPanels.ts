/* Interactive Activity & Farm Care Modals (Phase 5.0).
 * Implements:
 *   - Morning Sleep Report (earnings, eggs/milk/wool, hatches, elder livestock, carpenter, weather)
 *   - Coop Chicken Card & Incubator modal
 *   - Ranch / Barn menu, Animal Care Card (shows chill 'elder' stage, no old-age death), & Cheese Press / Spinning Wheel
 *   - Fishing Rhythm Mini-game + 2nd-step Treasure Chest modal
 *   - Chicken Race & Turn-based Rooster Arena modals
 *   - Mine Elevator / Checkpoint selector
 *   - Cloud Save Conflict Reconcile modal */
import {
  ARENA_OPPONENTS,
  BALANCE,
  DEEP_SEA_ISLANDS,
  FISH,
  ISLAND_IDS,
  RACE_TIERS,
  aliveAnimals,
  aliveChickens,
  animalHearts,
  animalSellPrice,
  renameAnimal,
  sellAnimal,
  arenaTurn,
  barnFull,
  breed,
  brushAnimal,
  buildContestStagePlan,
  calendar,
  canBoardWithFisher,
  catchFish,
  chickenPrice,
  consumeBait,
  consumeTicketOrPay,
  enterContest,
  fishParams,
  giveMedicine,
  hasPrivateBoat,
  hearts,
  harvestAnimal,
  incubate,
  invCount,
  isIslandUnlocked,
  islandProgress,
  isStarred,
  itemSellValue,
  liftOptions,
  medicateAnimal,
  collectMachine,
  type IslandId,
  type MachineKind,
  outputOf,
  petAnimal,
  petChicken,
  process,
  processingMachineItems,
  readyMachineItems,
  raceCanStart,
  raceEligible,
  raceFinish,
  raceStart,
  rideLift,
  sellCarried,
  pickUp,
  startArenaMatch,
  toolBusy,
  treasureLoot,
  type ArenaBattle,
  type DayReportEntry,
  type FishId,
  type GameState,
} from '../core';
import { itemIconSrc } from '../assets';
import { isThai, itemName, t, tList } from '../i18n';
import { esc } from './dom';
import { pxIcon } from './pixelIcons';
import type { UIManager } from './uiManager';

export interface ActivityPanelActions {
  getState: () => GameState | null;
  afterAction: () => void;
  refreshWorld: () => void;
  saveNow: () => Promise<void>;
  sfx: (name: string) => void;
  onFishingPhase?: (phase: 'wait' | 'bite' | 'reel' | 'stop') => void;
  setModalActionHook?: (fn: (() => void) | null) => void;
  onEnterDeepSea?: (island: IslandId, hasBoat: boolean, charter?: { usedTicket?: boolean; paid?: number }) => void;
  canEnterChickenRace?: () => boolean;
  onEnterChickenRace?: (cid: number, tierIdx: number, youSpd: number, aiSpds: number[]) => boolean | void;
  onEnterContestStage?: (plan: import('../core').ContestStagePlan) => void;
}

export class ActivityPanels {
  private fishRaf: number | null = null;
  private raceTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private ui: UIManager, private act: ActivityPanelActions) {}

  private s(): GameState | null {
    return this.act.getState();
  }

  private stopTimers(): void {
    if (this.fishRaf !== null) {
      cancelAnimationFrame(this.fishRaf);
      this.fishRaf = null;
    }
    if (this.raceTimer !== null) {
      clearInterval(this.raceTimer);
      this.raceTimer = null;
    }
  }

  // ---------- Morning Sleep Report ----------
  openMorningReport(report: DayReportEntry[], onDone?: () => void): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    const cal = calendar(s.time.day);
    const seasonName = tList('seasons')[cal.season] ?? '';
    const wx = t(`weather.${s.weather.today}`);
    const wxTom = t(`weather.${s.weather.tomorrow}`);

    type Tone = '' | 'good' | 'warn' | 'bad';
    interface MrRow { ic: string; text: string; names?: string; right?: string; tone?: Tone; }

    const coinIc = itemIconSrc('coin');
    const eggIc = itemIconSrc('eggC') || itemIconSrc('egg:native|C|0');
    const goldIc = itemIconSrc('golden_egg') || eggIc;
    const chickIc = itemIconSrc('chick_native_0') || eggIc;
    const henIc = itemIconSrc('hen_native_0') || eggIc;
    const cowIc = itemIconSrc('animal_cow');
    const cheeseIc = itemIconSrc('cheese_C') || itemIconSrc('milk_C');
    const medIc = itemIconSrc('medicine') || itemIconSrc('tool_medicine');
    const feedIc = itemIconSrc('feed') || itemIconSrc('tool_feed');
    const hayIc = itemIconSrc('hay') || feedIc;
    const festIc = itemIconSrc('icon_festival') || coinIc;
    const calIc = itemIconSrc('calendar') || festIc;
    const broomIc = itemIconSrc('tool_broom');
    const canIc = itemIconSrc('tool_can');
    const hamIc = itemIconSrc('tool_hammer');
    const logIc = itemIconSrc('log');
    const dogIc = itemIconSrc('pet_dog') || coinIc;
    const catIc = itemIconSrc('pet_cat') || coinIc;

    const resolveSpiritName = (type: unknown): string => {
      const k = String(type ?? 'hom');
      const v = t(`sp.${k}`);
      return v !== `sp.${k}` ? v : k;
    };
    const resolveSpiritIcon = (type: unknown, angry = false): string => {
      const k = String(type ?? 'hom');
      return (
        (angry ? itemIconSrc(`sp_${k}__angry`) : '') ||
        itemIconSrc(`sp_${k}_0_0`) ||
        itemIconSrc('sp_hom_0_0')
      );
    };
    const safeItemName = (rawKey: unknown): string => {
      const k = String(rawKey ?? '');
      if (!k) return '';
      const nm = itemName(k);
      if (nm === k || nm === `items.${k}`) {
        const cropTry = itemName(`crop_${k}`);
        if (cropTry !== `crop_${k}` && cropTry !== `items.crop_${k}`) return cropTry;
      }
      return nm;
    };
    const safeNpcName = (rawId: unknown): string => {
      const k = String(rawId ?? '');
      const v = t(`npc.${k}`);
      return v !== `npc.${k}` ? v : k;
    };
    const stageName = (st: unknown): string => {
      const idx = Number(st ?? 0);
      return tList('sp_stage')[idx] ?? `Lv.${idx + 1}`;
    };
    const joinNames = (names: string[]): string => {
      const clean = names.filter(Boolean);
      return clean.length ? `(${clean.join(', ')})` : '';
    };

    const shipItems: Array<{ item: string; n: number; money: number }> = [];
    let incomeTotal = 0;
    let passoutRow: MrRow | null = null;

    // Grouped animal / spirit / pet buckets
    const ckHungry: string[] = [];
    const anHungry: string[] = [];
    const ckSick: string[] = [];
    const anSick: string[] = [];
    const diedNames: string[] = [];
    const grownNames: string[] = [];
    const elderNames: string[] = [];
    const animalSingleRows: MrRow[] = [];
    const machineDoneItems: string[] = [];

    const spHungryTypes: string[] = [];
    const spLeftTypes: string[] = [];
    const cropSpiritRows: MrRow[] = [];
    const petGiftRows: MrRow[] = [];
    const villageRows: MrRow[] = [];

    // Also track concise single lines for Summary tab
    const summaryAnimalSingle: MrRow[] = [];
    const summaryCropSingle: MrRow[] = [];
    const summaryVillageSingle: MrRow[] = [];

    for (const e of report) {
      const p = e.p ?? {};
      switch (e.key) {
        case 'rpt_income':
          incomeTotal = Math.max(incomeTotal, Number(p.money ?? 0));
          break;
        case 'rpt_ship_item':
          shipItems.push({
            item: String(p.item ?? ''),
            n: Number(p.n ?? 1),
            money: Number(p.money ?? 0),
          });
          break;
        case 'rpt_passout':
          passoutRow = {
            ic: medIc,
            text: th
              ? `เผลอหลับดึก! เสียค่ารักษา ${Number(p.money ?? 0).toLocaleString()} ${unit}`
              : `Passed out! Clinic fee ${Number(p.money ?? 0).toLocaleString()} ${unit}`,
            tone: 'bad',
          };
          break;

        // Animals & Coop/Barn
        case 'rpt_hungry':
          ckHungry.push(String(p.name ?? ''));
          break;
        case 'rpt_animal_hungry':
          anHungry.push(String(p.name ?? ''));
          break;
        case 'rpt_sick':
          ckSick.push(String(p.name ?? ''));
          break;
        case 'rpt_animal_sick':
          anSick.push(String(p.name ?? ''));
          break;
        case 'rpt_died_neglect':
        case 'rpt_animal_died':
        case 'rpt_died_age':
          diedNames.push(String(p.name ?? ''));
          break;
        case 'rpt_grown':
        case 'rpt_animal_grown':
          grownNames.push(String(p.name ?? ''));
          break;
        case 'rpt_elder':
        case 'rpt_animal_elder':
          elderNames.push(String(p.name ?? ''));
          break;
        case 'rpt_eggs': {
          const r: MrRow = { ic: eggIc, text: th ? `แม่ไก่ออกไข่ ${p.n} ฟอง` : `${p.n} new egg(s) laid`, tone: 'good' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_hatch': {
          const r: MrRow = { ic: chickIc, text: th ? `ลูกเจี๊ยบ "${p.name}" ฟักออกมาแล้ว!` : `${p.name} hatched!`, tone: 'good' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_hatch_golden': {
          const r: MrRow = { ic: goldIc, text: th ? `ลูกเจี๊ยบทอง "${p.name}" ฟักออกมาแล้ว!` : `Golden chick ${p.name} hatched!`, tone: 'good' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_hatch_blocked': {
          const r: MrRow = { ic: eggIc, text: th ? 'เล้าเต็ม! ไข่ในตู้ฟักยังรออยู่' : 'Coop full! Incubator egg is waiting', tone: 'warn' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_weak':
          animalSingleRows.push({ ic: medIc, text: th ? `${p.name} สุขภาพอ่อนแอ` : `${p.name} is weak`, tone: 'warn' });
          break;
        case 'rpt_outside_bad': {
          const r: MrRow = { ic: henIc, text: th ? 'ปล่อยไก่ไว้ข้างนอกตอนอากาศไม่ดี' : 'Chickens left outside in bad weather', tone: 'warn' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_dirty': {
          const r: MrRow = { ic: broomIc, text: th ? 'เล้าไก่เริ่มสกปรก ช่วยกวาดด้วยนะ' : 'Coop is getting dirty', tone: 'warn' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_feed_low': {
          const r: MrRow = { ic: feedIc, text: th ? `อาหารไก่ใกล้หมด (ต้องใช้ ${p.need} ถุง/วัน)` : `Feed running low (need ${p.need}/day)`, tone: 'warn' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_animal_ready': {
          const r: MrRow = { ic: cowIc, text: th ? `สัตว์ในโรงนามีผลผลิตพร้อมเก็บ ${p.n} ตัว` : `${p.n} barn animal(s) ready to harvest`, tone: 'good' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_animal_born': {
          const r: MrRow = { ic: cowIc, text: th ? `${p.name} คลอดลูก "${p.baby}"!` : `${p.name} gave birth to ${p.baby}!`, tone: 'good' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_barn_built': {
          const r: MrRow = { ic: cowIc, text: th ? 'โรงนาสร้างเสร็จแล้ว!' : 'Barn construction completed!', tone: 'good' };
          animalSingleRows.push(r);
          summaryAnimalSingle.push(r);
          break;
        }
        case 'rpt_machine_done': {
          const it = String(p.item ?? '');
          machineDoneItems.push(it);
          animalSingleRows.push({
            ic: itemIconSrc(it) || cheeseIc,
            text: th ? `พร้อมเก็บที่เครื่อง: ${safeItemName(it)}` : `Ready on machine: ${safeItemName(it)}`,
            tone: 'good',
          });
          break;
        }

        // Crops & Spirits
        case 'rpt_spirit_hungry':
          spHungryTypes.push(resolveSpiritName(p.type));
          break;
        case 'rpt_spirit_left':
          spLeftTypes.push(resolveSpiritName(p.type));
          break;
        case 'rpt_spirit_grow': {
          const r: MrRow = {
            ic: resolveSpiritIcon(p.type),
            text: th
              ? `${resolveSpiritName(p.type)} โตเป็น ${stageName(p.stage)} แล้ว!`
              : `${resolveSpiritName(p.type)} grew to ${stageName(p.stage)}!`,
            tone: 'good',
          };
          cropSpiritRows.push(r);
          summaryCropSingle.push(r);
          break;
        }
        case 'rpt_quarrel': {
          const r: MrRow = {
            ic: resolveSpiritIcon('hom', true),
            text: th ? 'เช้านี้ภูติ 2 ตัวทะเลาะกัน ไปปลอบด้วยของที่ชอบนะ' : 'Two spirits are quarreling — calm them with snacks!',
            tone: 'warn',
          };
          cropSpiritRows.push(r);
          summaryCropSingle.push(r);
          break;
        }
        case 'rpt_quarrel_over': {
          const r: MrRow = {
            ic: resolveSpiritIcon('hom'),
            text: th ? 'ภูติที่ทะเลาะกันหายงอนแล้ว' : 'Quarreling spirits made up',
            tone: 'good',
          };
          cropSpiritRows.push(r);
          summaryCropSingle.push(r);
          break;
        }
        case 'rpt_wilted': {
          const r: MrRow = { ic: canIc, text: th ? `พืชเหี่ยว ${p.n} ต้น (เปลี่ยนฤดู)` : `${p.n} crop(s) wilted (season change)`, tone: 'warn' };
          cropSpiritRows.push(r);
          summaryCropSingle.push(r);
          break;
        }
        case 'rpt_sprinkler': {
          const r: MrRow = { ic: canIc, text: th ? `สปริงเกลอร์รดน้ำให้ ${p.n} แปลง` : `Sprinkler watered ${p.n} crop(s)`, tone: 'good' };
          cropSpiritRows.push(r);
          summaryCropSingle.push(r);
          break;
        }
        case 'rpt_season': {
          const sn = tList('seasons')[Number(p.season ?? 0)] ?? '';
          const r: MrRow = { ic: calIc, text: th ? `เข้าสู่${sn}แล้ว` : `Entered ${sn}`, tone: 'good' };
          cropSpiritRows.push(r);
          summaryCropSingle.push(r);
          break;
        }

        // Pets & Village
        case 'rpt_pet_dog': {
          const r: MrRow = {
            ic: dogIc,
            text: th ? 'น้องหมาช่วยเฝ้าเล้า ไก่ทุกตัวอุ่นใจ (+ความรักและสุขภาพ)' : 'Dog guarded the coop (+affection & health)',
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_pet_cat_item': {
          const it = String(p.item ?? '');
          petGiftRows.push({
            ic: itemIconSrc(it) || catIc,
            text: th ? `แมวส้มคาบ ${safeItemName(it)} มาฝากไว้หน้าบ้าน!` : `Cat brought ${safeItemName(it)}!`,
            tone: 'good',
          });
          break;
        }
        case 'rpt_dog_dig': {
          const it = String(p.item ?? '');
          petGiftRows.push({
            ic: itemIconSrc(it) || dogIc,
            text: th ? `หมาขุดชายหาดได้ ${safeItemName(it)}` : `Dog dug up ${safeItemName(it)}`,
            tone: 'good',
          });
          break;
        }
        case 'rpt_dog_treasure': {
          const hasMoney = Number(p.money ?? 0) > 0;
          const it = String(p.item ?? '');
          petGiftRows.push({
            ic: hasMoney ? coinIc : itemIconSrc(it) || dogIc,
            text: hasMoney
              ? (th ? `หมาขุดเจอหีบสมบัติ! +${Number(p.money).toLocaleString()} ${unit}` : `Dog dug up treasure! +${Number(p.money).toLocaleString()} ${unit}`)
              : (th ? `หมาขุดเจอหีบสมบัติ: ${safeItemName(it)}` : `Dog dug up treasure: ${safeItemName(it)}`),
            tone: 'good',
          });
          break;
        }
        case 'rpt_tool_ready': {
          const r: MrRow = {
            ic: itemIconSrc(`tool_${p.tool}`) || hamIc,
            text: th ? `อัปเกรด ${t(`tools.${p.tool}`)} Lv.${p.lv} เสร็จแล้ว!` : `${t(`tools.${p.tool}`)} upgraded to Lv.${p.lv}!`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_carp_done': {
          const it = String(p.item ?? '');
          const r: MrRow = {
            ic: logIc,
            text: th ? `งานช่างไม้เสร็จสมบูรณ์: ${safeItemName(it)}` : `Carpenter finished: ${safeItemName(it)}`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_delivered': {
          const it = String(p.item ?? '');
          const r: MrRow = {
            ic: itemIconSrc(it) || coinIc,
            text: th ? `พัสดุมาถึงแล้ว: ${safeItemName(it)}` : `Delivered: ${safeItemName(it)}`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_craft_done': {
          const it = String(p.item ?? '');
          const r: MrRow = {
            ic: itemIconSrc(it) || hamIc,
            text: th ? `คราฟต์เสร็จ (อยู่ในตู้เก็บของ): ${safeItemName(it)}` : `Craft ready (in chest): ${safeItemName(it)}`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_charm_broke': {
          const it = String(p.item ?? '');
          const r: MrRow = {
            ic: itemIconSrc(it) || festIc,
            text: th ? `${safeItemName(it)} หมดอายุและแตกแล้ว` : `${safeItemName(it)} broke`,
            tone: 'warn',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_bag_overflow': {
          const r: MrRow = {
            ic: logIc,
            text: th ? `กระเป๋าเต็ม ส่งของล้น ${p.n} ชิ้นเข้าคลัง` : `Bag full: moved ${p.n} item(s) to chest`,
            tone: 'warn',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_wedding': {
          const r: MrRow = {
            ic: festIc,
            text: th ? `งานแต่งงานกับ${safeNpcName(p.npc)}! ยินดีด้วย` : `Wedding day with ${safeNpcName(p.npc)}!`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_spouse_feed': {
          const r: MrRow = {
            ic: feedIc,
            text: t('rpt_spouse_feed', { npc: safeNpcName(p.npc) }),
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_spouse_water': {
          const r: MrRow = {
            ic: canIc,
            text: th ? `${safeNpcName(p.npc)} รดน้ำผักให้ ${p.n} แปลง` : `${safeNpcName(p.npc)} watered ${p.n} crop(s)`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_spouse_dish': {
          const dKey = `dish_${String(p.dish ?? '')}`;
          const r: MrRow = {
            ic: itemIconSrc(dKey) || coinIc,
            text: th ? `${safeNpcName(p.npc)} ทำ ${safeItemName(dKey)} ไว้ให้` : `${safeNpcName(p.npc)} cooked ${safeItemName(dKey)}`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_homestay_gift': {
          const gKey = String(p.item ?? 'forage_honey');
          const r: MrRow = {
            ic: itemIconSrc(gKey) || coinIc,
            text: t('act.homestay_morning_gift', { item: safeItemName(gKey) }),
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_festival_today': {
          const fk = String(p.fest ?? 'fest_egg');
          const fname = t(`p42.${fk}`);
          const r: MrRow = {
            ic: festIc,
            text: fname !== `p42.${fk}`
              ? (th ? `วันนี้มี${fname}!` : `${fname} is today!`)
              : (th ? 'วันนี้มีเทศกาลประกวดไข่!' : 'Egg Festival is today!'),
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_festival_tomorrow': {
          const fk = String(p.fest ?? 'fest_egg');
          const fname = t(`p42.${fk}`);
          const resolved = fname !== `p42.${fk}` ? fname : (th ? 'เทศกาลหมู่บ้าน' : 'Village Festival');
          const r: MrRow = {
            ic: festIc,
            text: t('rpt_festival_tomorrow', { name: resolved }),
            tone: 'warn',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_chicken_fest_today': {
          const r: MrRow = { ic: festIc, text: th ? 'วันนี้มีเทศกาลประกวดไก่!' : 'Chicken Festival is today!', tone: 'good' };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_quests_new': {
          const r: MrRow = { ic: calIc, text: th ? `มีคำขอใหม่ประจำวัน ${p.n} รายการ` : `${p.n} new daily quest(s)` };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'rpt_year_end': {
          const r: MrRow = {
            ic: festIc,
            text: th
              ? `สรุปปีที่ ${p.year}: คะแนน ${p.score} (${t(String(p.rank ?? 'rank0'))})`
              : `Year ${p.year} Score: ${p.score} (${t(String(p.rank ?? 'rank0'))})`,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        case 'story_done': {
          // R5-P2 #16 fix: look up ch.<id> (chapters) before story.<id> so raw IDs like 'first_egg' never leak
          const sid = String(p.id ?? '');
          const chKey = `ch.${sid}`;
          const stKey = `story.${sid}`;
          const chTxt = t(chKey);
          const stTxt = t(stKey);
          const resolved = chTxt !== chKey ? chTxt : stTxt !== stKey ? stTxt : (th ? `บรรลุเป้าหมาย: ${sid}` : `Goal complete: ${sid}`);
          const r: MrRow = {
            ic: festIc,
            text: resolved,
            tone: 'good',
          };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
        default: {
          const txt = t(e.key, p);
          const r: MrRow = { ic: calIc, text: txt !== e.key ? txt : `• ${e.key}` };
          villageRows.push(r);
          summaryVillageSingle.push(r);
          break;
        }
      }
    }

    // Live morning health & spirit team snapshot
    const liveChickens = aliveChickens(s);
    const liveAnimals = aliveAnimals(s);
    const sickList = [
      ...liveChickens.filter(c => c.sick).map(c => c.name),
      ...liveAnimals.filter(a => a.sick).map(a => a.name),
    ];
    const totalAnimals = liveChickens.length + liveAnimals.length;
    const spLow = s.spirits.filter(sp => (sp.happy ?? 0) < 50);
    const spDanger = s.spirits.filter(sp => (sp.happy ?? 0) <= 25);

    const shipSumFromItems = shipItems.reduce((acc, it) => acc + it.money, 0);
    if (incomeTotal === 0 && shipSumFromItems > 0) incomeTotal = shipSumFromItems;

    const renderRow = (r: MrRow): string =>
      `<div class="mr-row${r.tone ? ` ${r.tone}` : ''}">${r.ic ? `<img class="mr-ic" src="${r.ic}" alt="">` : ''}<span class="grow">${esc(r.text)}${r.names ? ` <span class="mr-names">${esc(r.names)}</span>` : ''}</span>${r.right ? `<span class="mr-ship-amt">${esc(r.right)}</span>` : ''}</div>`;

    const buildSummaryRows = (): MrRow[] => {
      const out: MrRow[] = [];
      if (passoutRow) out.push(passoutRow);
      if (ckSick.length + anSick.length > 0) {
        out.push({
          ic: medIc,
          text: th
            ? `สัตว์ป่วยใหม่ ${ckSick.length + anSick.length} ตัว (รีบป้อนยา!)`
            : `${ckSick.length + anSick.length} animal(s) fell sick!`,
          tone: 'bad',
        });
      } else if (sickList.length > 0) {
        out.push({
          ic: medIc,
          text: th
            ? `มีสัตว์ป่วยรอป้อนยา ${sickList.length} ตัว`
            : `${sickList.length} sick animal(s) need medicine`,
          tone: 'bad',
        });
      }
      if (diedNames.length > 0) {
        out.push({
          ic: henIc,
          text: th ? `สัตว์จากไป ${diedNames.length} ตัว` : `${diedNames.length} animal(s) passed away`,
          tone: 'bad',
        });
      }
      if (spLeftTypes.length > 0) {
        out.push({
          ic: resolveSpiritIcon('hom', true),
          text: th ? `ภูติเสียใจแล้วจากไป ${spLeftTypes.length} ตัว` : `${spLeftTypes.length} spirit(s) left`,
          tone: 'bad',
        });
      }
      if (spHungryTypes.length > 0) {
        out.push({
          ic: resolveSpiritIcon('hom'),
          text: th ? `ภูติหิว ${spHungryTypes.length} ตัว (ยุ้งข้าวหมด)` : `${spHungryTypes.length} spirit(s) hungry (granary empty)`,
          tone: 'warn',
        });
      } else if (spLow.length > 0) {
        out.push({
          ic: resolveSpiritIcon(spLow[0].type, spDanger.length > 0),
          text: spDanger.length > 0
            ? (th ? `ภูติความสุขต่ำเสี่ยงหนี ${spDanger.length} ตัว` : `${spDanger.length} spirit(s) may leave soon!`)
            : (th ? `ภูติความสุขต่ำ (<50) ${spLow.length} ตัว` : `${spLow.length} spirit(s) have low happiness (<50)`),
          tone: spDanger.length > 0 ? 'bad' : 'warn',
        });
      }
      if (ckHungry.length > 0) {
        out.push({
          ic: feedIc,
          text: th ? `ไก่หิว ${ckHungry.length} ตัว` : `${ckHungry.length} chicken(s) hungry`,
          tone: 'warn',
        });
      }
      if (anHungry.length > 0) {
        out.push({
          ic: hayIc,
          text: th ? `สัตว์โรงนาหิว ${anHungry.length} ตัว` : `${anHungry.length} barn animal(s) hungry`,
          tone: 'warn',
        });
      }
      if (grownNames.length > 0) {
        out.push({
          ic: henIc,
          text: th ? `สัตว์โตเต็มวัย ${grownNames.length} ตัว` : `${grownNames.length} animal(s) grew up`,
          tone: 'good',
        });
      }
      if (elderNames.length > 0) {
        out.push({
          ic: cowIc,
          text: th ? `สัตว์เข้าสู่วัยชรา ${elderNames.length} ตัว` : `${elderNames.length} animal(s) became elder`,
        });
      }
      if (machineDoneItems.length > 1) {
        out.push({
          ic: cheeseIc,
          text: th ? `เครื่องแปรรูปเสร็จ ${machineDoneItems.length} รายการ` : `${machineDoneItems.length} processed item(s) ready`,
          tone: 'good',
        });
      } else if (machineDoneItems.length === 1) {
        const it = machineDoneItems[0];
        out.push({
          ic: itemIconSrc(it) || cheeseIc,
          text: th ? `เครื่องแปรรูปเสร็จ: ${safeItemName(it)}` : `Machine ready: ${safeItemName(it)}`,
          tone: 'good',
        });
      }
      out.push(...summaryAnimalSingle);
      out.push(...summaryCropSingle);
      if (petGiftRows.length > 0) {
        out.push({
          ic: petGiftRows[0].ic || dogIc,
          text: th ? `สัตว์เลี้ยงหาของฝากมาให้ ${petGiftRows.length} ชิ้น` : `Pets brought ${petGiftRows.length} gift(s)`,
          tone: 'good',
        });
      }
      out.push(...summaryVillageSingle);
      return out;
    };

    const renderSummaryHtml = (): string => {
      const rows = buildSummaryRows();
      return rows.length
        ? `<div class="mr-list">${rows.map(renderRow).join('')}</div>`
        : `<div class="mr-empty">${th ? 'ค่ำคืนสงบสุข ไม่มีเหตุการณ์พิเศษ' : 'A peaceful night on the farm.'}</div>`;
    };

    const renderDetailsHtml = (): string => {
      // 1) Finance & Shipping
      const finRows: MrRow[] = [];
      if (passoutRow) finRows.push(passoutRow);
      for (const si of shipItems) {
        finRows.push({
          ic: itemIconSrc(si.item) || coinIc,
          text: `${safeItemName(si.item)} ×${si.n}`,
          right: `+${si.money.toLocaleString()} ${unit}`,
          tone: 'good',
        });
      }
      const finHtml = `
        <div class="mr-sec">
          <div class="mr-sec-h">
            <span>${th ? 'การเงินและยอดขาย' : 'Finance & Shipping'}</span>
            <span class="sub">${th ? 'คงเหลือ' : 'Balance'} ${s.player.money.toLocaleString()} ${unit}</span>
          </div>
          <div class="mr-list">
            <div class="mr-row${incomeTotal > 0 ? ' good' : ''}">
              ${coinIc ? `<img class="mr-ic" src="${coinIc}" alt="">` : ''}
              <span class="grow">${th ? 'รวมรายได้ส่งขายเมื่อคืน' : 'Total shipping income'}</span>
              <span class="mr-ship-amt">${incomeTotal > 0 ? `+${incomeTotal.toLocaleString()}` : '0'} ${unit}</span>
            </div>
            ${finRows.length ? finRows.map(renderRow).join('') : `<div class="mr-empty">${th ? 'ไม่มีรายการส่งของขายเมื่อคืน' : 'Nothing was shipped last night.'}</div>`}
          </div>
        </div>`;

      // 2) Animals & Coop/Barn
      const anRows: MrRow[] = [];
      if (ckHungry.length) {
        anRows.push({
          ic: feedIc,
          text: th ? `ไก่หิว ${ckHungry.length} ตัว` : `${ckHungry.length} chicken(s) hungry`,
          names: joinNames(ckHungry),
          tone: 'warn',
        });
      }
      if (anHungry.length) {
        anRows.push({
          ic: hayIc,
          text: th ? `สัตว์โรงนาหิว ${anHungry.length} ตัว` : `${anHungry.length} barn animal(s) hungry`,
          names: joinNames(anHungry),
          tone: 'warn',
        });
      }
      if (ckSick.length) {
        anRows.push({
          ic: medIc,
          text: th ? `ไก่ป่วยใหม่ ${ckSick.length} ตัว` : `${ckSick.length} chicken(s) fell sick`,
          names: joinNames(ckSick),
          tone: 'bad',
        });
      }
      if (anSick.length) {
        anRows.push({
          ic: medIc,
          text: th ? `สัตว์โรงนาป่วยใหม่ ${anSick.length} ตัว` : `${anSick.length} barn animal(s) fell sick`,
          names: joinNames(anSick),
          tone: 'bad',
        });
      }
      if (diedNames.length) {
        anRows.push({
          ic: henIc,
          text: th ? `สัตว์จากไป ${diedNames.length} ตัว` : `${diedNames.length} animal(s) passed away`,
          names: joinNames(diedNames),
          tone: 'bad',
        });
      }
      if (grownNames.length) {
        anRows.push({
          ic: henIc,
          text: th ? `โตเต็มวัย ${grownNames.length} ตัว` : `${grownNames.length} grew up`,
          names: joinNames(grownNames),
          tone: 'good',
        });
      }
      if (elderNames.length) {
        anRows.push({
          ic: cowIc,
          text: th ? `เข้าสู่วัยชรา ${elderNames.length} ตัว` : `${elderNames.length} became elder`,
          names: joinNames(elderNames),
        });
      }
      anRows.push(...animalSingleRows);
      const hungryTotal = ckHungry.length + anHungry.length;
      if (sickList.length > 0) {
        anRows.push({
          ic: medIc,
          text: th ? `สัตว์ป่วยปัจจุบัน ${sickList.length} ตัว (ต้องป้อนยา)` : `Currently sick (${sickList.length}, give medicine)`,
          names: joinNames(sickList),
          tone: 'bad',
        });
      } else if (hungryTotal === 0 && totalAnimals > 0) {
        anRows.push({
          ic: henIc,
          text: th ? 'สัตว์ทั้งหมดแข็งแรงดี ✓' : 'All animals are healthy ✓',
          tone: 'good',
        });
      }
      const anHtml = `
        <div class="mr-sec">
          <div class="mr-sec-h">
            <span>${th ? 'สัตว์และเล้า' : 'Animals & Coop/Barn'}</span>
            <span class="sub">${th ? `ทั้งหมด ${totalAnimals} ตัว` : `${totalAnimals} total`}</span>
          </div>
          <div class="mr-list">
            ${anRows.length ? anRows.map(renderRow).join('') : `<div class="mr-empty">${th ? 'ไม่มีเหตุการณ์ด้านสัตว์เมื่อคืน' : 'No animal events overnight.'}</div>`}
          </div>
        </div>`;

      // 3) Crops & Spirits
      const spRows: MrRow[] = [];
      if (spHungryTypes.length) {
        spRows.push({
          ic: resolveSpiritIcon('hom'),
          text: th ? `ภูติหิว ${spHungryTypes.length} ตัว (ยุ้งข้าวหมด)` : `${spHungryTypes.length} spirit(s) hungry (granary empty)`,
          names: joinNames(spHungryTypes),
          tone: 'warn',
        });
      }
      if (spLeftTypes.length) {
        spRows.push({
          ic: resolveSpiritIcon('hom', true),
          text: th ? `ภูติเสียใจแล้วจากไป ${spLeftTypes.length} ตัว` : `${spLeftTypes.length} spirit(s) left`,
          names: joinNames(spLeftTypes),
          tone: 'bad',
        });
      }
      spRows.push(...cropSpiritRows);
      for (const sp of spLow) {
        const hp = Math.max(0, Math.min(100, Math.round(sp.happy ?? 0)));
        const danger = hp <= 25;
        spRows.push({
          ic: resolveSpiritIcon(sp.type, danger),
          text: danger
            ? (th ? `${resolveSpiritName(sp.type)} · ♥ ${hp}/100 (เสี่ยงหนี!)` : `${resolveSpiritName(sp.type)} · ♥ ${hp}/100 (May leave!)`)
            : (th ? `${resolveSpiritName(sp.type)} · ♥ ${hp}/100 (ความสุขต่ำ <50)` : `${resolveSpiritName(sp.type)} · ♥ ${hp}/100 (Low <50)`),
          tone: danger ? 'bad' : 'warn',
        });
      }
      if (s.spirits.length > 0 && spLow.length === 0) {
        spRows.push({
          ic: resolveSpiritIcon(s.spirits[0].type),
          text: th ? 'ภูติทุกตัวอารมณ์ดี ✓' : 'All spirits are happy ✓',
          tone: 'good',
        });
      }
      const spHtml = `
        <div class="mr-sec">
          <div class="mr-sec-h">
            <span>${th ? 'พืชและทีมภูติ' : 'Crops & Spirits'}</span>
            <span class="sub">${th ? `ภูติ ${s.spirits.length} ตัว · ข้าวยุ้ง ${s.granary}` : `${s.spirits.length} spirits · Granary ${s.granary}`}</span>
          </div>
          <div class="mr-list">
            ${spRows.length ? spRows.map(renderRow).join('') : `<div class="mr-empty">${th ? 'ไม่มีเหตุการณ์ด้านพืชหรือภูติ' : 'No crop or spirit events.'}</div>`}
          </div>
        </div>`;

      // 4) Pets & Village
      const pvRows = [...petGiftRows, ...villageRows];
      const pvHtml = `
        <div class="mr-sec">
          <div class="mr-sec-h">
            <span>${th ? 'สัตว์เลี้ยงและหมู่บ้าน' : 'Pets & Village'}</span>
          </div>
          <div class="mr-list">
            ${pvRows.length ? pvRows.map(renderRow).join('') : `<div class="mr-empty">${th ? 'ไม่มีเหตุการณ์เพิ่มเติมในหมู่บ้าน' : 'No extra village events.'}</div>`}
          </div>
        </div>`;

      return finHtml + anHtml + spHtml + pvHtml;
    };

    const spSubText =
      spDanger.length > 0
        ? (th ? `เสี่ยงหนี ${spDanger.length} ตัว` : `${spDanger.length} may leave!`)
        : spLow.length > 0
          ? (th ? `ความสุขต่ำ ${spLow.length} ตัว` : `${spLow.length} low mood`)
          : '';
    const spSubCls = spDanger.length > 0 ? 'bad' : spLow.length > 0 ? 'warn' : '';
    const kpiHungryTotal = ckHungry.length + anHungry.length;
    const healthValText = sickList.length > 0
      ? (th ? `สัตว์ป่วย ${sickList.length} ตัว` : `${sickList.length} sick`)
      : kpiHungryTotal > 0
        ? (th ? `สัตว์หิว ${kpiHungryTotal} ตัว` : `${kpiHungryTotal} hungry`)
        : (th ? 'แข็งแรงดี ✓' : 'Healthy ✓');
    const healthValCls = sickList.length > 0 ? 'bad' : kpiHungryTotal > 0 ? 'warn' : 'good';

    let tab: 'summary' | 'details' = 'summary';
    const body = `
      <div class="st45-card">
        <b>${th ? `ปีที่ ${cal.year} · ${seasonName} · วันที่ ${cal.date}` : `Year ${cal.year} · ${seasonName} · Day ${cal.date}`}</b>
        <span class="grow"></span>
        <span class="tag">${esc(wx)}</span>
      </div>
      <div class="note" style="margin:-2px 0 8px;">${th ? 'พรุ่งนี้' : 'Tomorrow'}: ${esc(wxTom)}</div>
      <div class="mr-kpi">
        <div class="mr-kpi-box">
          <div class="mr-kpi-lbl">${th ? 'การเงินเมื่อคืน' : 'Finance'}</div>
          <div class="mr-kpi-val${incomeTotal > 0 ? ' good' : ''}" id="mrAbacusIncome">${incomeTotal > 0 ? `+${incomeTotal.toLocaleString()}` : '0'} ${unit}</div>
          <div class="mr-kpi-sub">${th ? 'คงเหลือ' : 'Balance'} ${s.player.money.toLocaleString()} ${unit}</div>
        </div>
        <div class="mr-kpi-box">
          <div class="mr-kpi-lbl">${th ? 'ทีมภูติ & สัตว์' : 'Team & Health'}</div>
          <div class="mr-kpi-val ${healthValCls}">${esc(healthValText)}</div>
          <div class="mr-kpi-sub${spSubCls ? ` ${spSubCls}` : ''}">${th ? `ภูติ ${s.spirits.length} ตัว` : `${s.spirits.length} spirit(s)`}${spSubText ? ` · ${esc(spSubText)}` : ''}</div>
        </div>
      </div>
      <div class="tabs">
        <button type="button" class="btn small on" data-mrtab="summary">${th ? 'สรุปย่อ' : 'Summary'}</button>
        <button type="button" class="btn small" data-mrtab="details">${th ? 'รายละเอียด' : 'Details'}</button>
      </div>
      <div id="mrTabBody">${renderSummaryHtml()}</div>
    `;
    const foot = `<button type="button" class="btn pink" id="mrOk">${th ? 'เริ่มวันใหม่' : 'Start New Day'}</button>`;
    const p = this.ui.modal({ title: th ? 'รายงานเช้าวันใหม่' : 'Morning Report', body, foot, hideMoney: true, onClose: onDone });
    // Phase 5 (v6.0.0) Micro-Delight: wooden abacus rolling counter for overnight shipping income
    const abacusEl = p?.querySelector<HTMLElement>('#mrAbacusIncome');
    if (abacusEl && incomeTotal > 0 && typeof requestAnimationFrame === 'function') {
      const startMs = performance.now();
      const durMs = 520;
      let lastTickStep = -1;
      const stepAbacus = (now: number) => {
        if (!abacusEl.isConnected) return;
        const prog = Math.min(1, (now - startMs) / durMs);
        const eased = 1 - Math.pow(1 - prog, 3);
        const cur = Math.round(incomeTotal * eased);
        abacusEl.textContent = `+${cur.toLocaleString()} ${unit}`;
        const tickStep = Math.floor(prog * 4);
        if (tickStep > lastTickStep && prog < 1) {
          lastTickStep = tickStep;
          this.act.sfx?.('ui');
        }
        if (prog < 1) requestAnimationFrame(stepAbacus);
        else {
          abacusEl.textContent = `+${incomeTotal.toLocaleString()} ${unit}`;
          this.act.sfx?.('coin');
        }
      };
      abacusEl.textContent = `+0 ${unit}`;
      requestAnimationFrame(stepAbacus);
    }
    const tabBody = p?.querySelector('#mrTabBody');
    p?.querySelectorAll<HTMLButtonElement>('[data-mrtab]').forEach(btn =>
      btn.addEventListener('click', () => {
        const next = btn.dataset.mrtab === 'details' ? 'details' : 'summary';
        if (next === tab) return;
        tab = next;
        p.querySelectorAll<HTMLButtonElement>('[data-mrtab]').forEach(b => b.classList.toggle('on', b === btn));
        if (tabBody) tabBody.innerHTML = tab === 'summary' ? renderSummaryHtml() : renderDetailsHtml();
        const bodyScroll = p.querySelector('.body');
        if (bodyScroll) bodyScroll.scrollTop = 0;
      })
    );
    p?.querySelector('#mrOk')?.addEventListener('click', () => this.ui.closeModal());
  }

  // ---------- Coop: Chicken Card & Incubator ----------
  openChickenCard(chickenId: number): void {
    const s = this.s();
    if (!s) return;
    const c = s.chickens.find(x => x.id === chickenId && x.alive);
    if (!c) return;
    const th = isThai();
    const bName = t(`breeds.${c.breed}`);
    const traitTxt = t(`breed_trait.${c.breed}`);
    const stageLbl = c.stage === 'chick' ? (th ? 'ลูกเจี๊ยบ' : 'Chick') : c.stage === 'elder' ? (th ? 'วัยชรา' : 'Elder') : (th ? 'โตเต็มวัย' : 'Adult');
    const ckIc = itemIconSrc(`${c.stage === 'chick' ? 'chick_' : c.sex === 'rooster' ? 'roo_' : 'hen_'}${c.breed}`) || itemIconSrc(`hen_${c.breed}_0`);
    const body = `
      <div class="row">${ckIc ? `<img class="ic" src="${ckIc}" alt="">` : ''}<div class="grow"><b>${esc(c.name)}</b><div class="sub">${esc(bName)} · ${c.sex === 'rooster' ? (th ? 'ตัวผู้' : 'Rooster') : (th ? 'ตัวเมีย' : 'Hen')} · ${esc(stageLbl)} (${c.ageDays}d)</div></div><span>${this.ui.heartsHTML(c.aff)}</span></div>
      ${traitTxt !== `breed_trait.${c.breed}` ? `<div class="note" style="margin:2px 0 6px;">${esc(traitTxt)}</div>` : ''}
      <div class="row"><span class="grow">${th ? 'สุขภาพ' : 'Health'}</span><b>${c.health}% ${c.sick ? `<span class="tag sick">${th ? 'ป่วย' : 'Sick'}</span>` : ''}</b></div>
      <div class="row"><span class="grow">${th ? 'หัวใจ' : 'Hearts'}</span><b>${hearts(c)}/10</b></div>
      <div class="row"><span class="grow">${th ? 'อาหารวันนี้' : 'Fed today'}</span><b>${c.fedToday ? '✓' : '—'}</b></div>
      <div class="field"><label>${th ? 'เปลี่ยนชื่อ' : 'Rename'}</label><input id="ckName" maxlength="16" value="${esc(c.name)}"></div>
      <div class="btnrow">
        <button type="button" class="btn small pink" id="ckPet" ${c.pettedToday ? 'disabled' : ''}>${th ? 'ลูบหัว' : 'Pet'}</button>
        <button type="button" class="btn small sky" id="ckCarry">${th ? 'อุ้ม' : 'Carry'}</button>
        ${c.sick ? `<button type="button" class="btn small mint" id="ckMed">${th ? 'ป้อนยา' : 'Medicine'} (${invCount(s, 'medicine')})</button>` : ''}
        <button type="button" class="btn small gold" id="ckRename">${th ? 'บันทึกชื่อ' : 'Save Name'}</button>
        <button type="button" class="btn small danger" id="ckSell">${th ? 'ขาย' : 'Sell'} (${chickenPrice(c).toLocaleString()} ${th ? 'บาท' : 'THB'})</button>
      </div>
    `;
    const p = this.ui.modal({ title: c.name, body });
    p?.querySelector('#ckPet')?.addEventListener('click', () => {
      const r = petChicken(s, c);
      this.ui.toast(r.ok ? (th ? `ลูบ ${c.name} แล้ว` : `Petted ${c.name}`) : (th ? 'ลูบไปแล้ววันนี้' : 'Already petted'), r.ok ? 'good' : '');
      this.act.afterAction();
      this.openChickenCard(chickenId);
    });
    p?.querySelector('#ckCarry')?.addEventListener('click', () => {
      const r = pickUp(s, c);
      if (r.ok) { this.ui.toast(th ? `กำลังอุ้ม ${c.name}` : `Carrying ${c.name}`, 'good'); this.ui.closeModal(); this.act.afterAction(); this.act.refreshWorld(); }
    });
    p?.querySelector('#ckMed')?.addEventListener('click', () => {
      const r = giveMedicine(s, c);
      this.ui.toast(r.ok ? (th ? 'ป้อนยาแล้ว หายป่วย!' : 'Cured!') : (th ? 'ไม่มียา' : 'No medicine'), r.ok ? 'good' : 'bad');
      this.act.afterAction();
      this.openChickenCard(chickenId);
    });
    p?.querySelector('#ckRename')?.addEventListener('click', () => {
      const nv = (p.querySelector('#ckName') as HTMLInputElement | null)?.value.trim().slice(0, 16);
      if (nv) { c.name = nv; this.ui.toast(th ? 'เปลี่ยนชื่อแล้ว' : 'Renamed', 'good'); this.act.afterAction(); this.openChickenCard(chickenId); }
    });
    // Safe delete: sell THIS specific chicken (never hijack already-carried chicken!)
    p?.querySelector('#ckSell')?.addEventListener('click', () => {
      if (s.player.carrying && s.player.carrying !== c.id) {
        this.ui.toast(th ? 'วางไก่ที่อุ้มอยู่ก่อนขายตัวนี้' : 'Put down carried chicken first', 'bad');
        return;
      }
      if (!s.player.carrying) pickUp(s, c);
      const r = sellCarried(s);
      if (r.ok) {
        this.ui.toast(`${th ? 'ขายแล้ว' : 'Sold'} +${Number(r.price ?? 0).toLocaleString()} ${th ? 'บาท' : 'THB'}`, 'good');
        this.ui.closeModal();
        this.act.afterAction();
        this.act.refreshWorld();
      }
    });
  }

  openIncubator(): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const cur = s.incubator
      .map(e => {
        const ic = itemIconSrc(e.golden ? 'golden_egg' : `egg:${e.breed}|${e.grade}|0`) || itemIconSrc('egg:native|C|0');
        return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(t(`breeds.${e.breed}`))} (${e.grade})${e.golden ? ` <span class="tag gold">${th ? 'ทอง' : 'Gold'}</span>` : ''}</b><div class="sub">${th ? `เหลืออีก ${e.daysLeft} วัน` : `${e.daysLeft} day(s) left`}</div></div></div>`;
      })
      .join('');

    const eggKeys: Array<{ key: string; label: string; count: number; ic: string }> = [];
    if ((s.inv.golden_egg ?? 0) > 0) {
      eggKeys.push({
        key: 'golden_egg',
        label: itemName('golden_egg'),
        count: s.inv.golden_egg,
        ic: itemIconSrc('golden_egg') || itemIconSrc('egg:golden|S|0'),
      });
    }
    // Fix P0 Incubator bug: fertile eggs live in s.eggs with suffix '|1' (NOT s.inv '|F')!
    for (const [k, n] of Object.entries(s.eggs)) {
      if (n > 0 && k.endsWith('|1') && !s.p34.starred[`egg:${k}`]) {
        const parts = k.split('|');
        const breedId = parts[0];
        const grade = parts[1];
        eggKeys.push({ key: k, label: `${t(`breeds.${breedId}`)} (${grade})`, count: n, ic: itemIconSrc(`egg:${k}`) });
      }
    }

    const body = `
      <div class="row"><span class="grow">${th ? 'ช่องตู้ฟัก' : 'Incubator Slots'}</span><b>${s.incubator.length}/${s.coop.incubatorSlots}</b></div>
      <div class="row"><span class="grow">${th ? 'ความจุเล้า' : 'Coop Space'}</span><b>${aliveChickens(s).length}/${s.coop.capacity}</b></div>
      <h3 class="book-h">${th ? 'กำลังฟัก' : 'Hatching'}</h3>
      ${cur || `<p class="note">${th ? 'ยังไม่มีไข่ในตู้ฟัก' : 'Incubator is empty'}</p>`}
      <h3 class="book-h">${th ? 'เลือกไข่มีเชื้อ / ไข่ทอง' : 'Insert Fertile / Golden Egg'}</h3>
      ${
        eggKeys.length
          ? eggKeys
              .map(
                e => `<div class="row">${e.ic ? `<img class="ic" src="${e.ic}" alt="">` : ''}<div class="grow"><b>${esc(e.label)}</b><div class="sub">×${e.count}</div></div><button type="button" class="btn small pink" data-inc="${esc(e.key)}" ${s.incubator.length >= s.coop.incubatorSlots ? 'disabled' : ''}>${th ? 'ฟัก' : 'Incubate'}</button></div>`
              )
              .join('')
          : `<p class="note">${th ? 'ไม่มีไข่มีเชื้อ (ต้องมีไก่ตัวผู้ในเล้าหรือไข่ทอง)' : 'No fertile eggs (need a rooster or golden egg)'}</p>`
      }
    `;
    const p = this.ui.modal({ title: th ? 'ตู้ฟักไข่' : 'Incubator', body });
    p?.querySelectorAll<HTMLButtonElement>('[data-inc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const r = incubate(s, btn.dataset.inc ?? '');
        this.ui.toast(
          r.ok ? (th ? `เริ่มฟักไข่แล้ว! รอ ${BALANCE.INCUBATE_DAYS} วัน` : `Incubating (${BALANCE.INCUBATE_DAYS}d)!`) : (th ? 'ใส่ไข่ไม่ได้ (ตู้เต็ม/ล็อกดาว)' : 'Cannot incubate'),
          r.ok ? 'good' : 'bad'
        );
        this.act.afterAction();
        this.act.refreshWorld();
        this.openIncubator();
      });
    });
  }

  // ---------- Ranch / Barn & Machines ----------
  openRanch(): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const animals = aliveAnimals(s);
    const body = `
      <div class="stat"><span>${th ? 'โรงนา' : 'Barn'}</span><b>${animals.length}/${s.ranch.cap}</b></div>
      <div class="stat"><span>${th ? 'หญ้าแห้งในไซโล' : 'Silage Hay'}</span><b>${s.ranch.hay}/${BALANCE.RANCH.HAY_SILO_MAX}</b></div>
      <div class="stat"><span>${th ? 'รางหญ้า' : 'Trough'}</span><b>${s.ranch.trough}</b></div>
      <div class="btnrow">
        <button type="button" class="btn small gold" id="rnPress">${th ? 'เครื่องทำชีส' : 'Cheese Press'} (${s.ranch.press.length}${readyMachineItems(s, 'press').length ? ` · ${th ? 'พร้อมเก็บ' : 'Ready'} ${readyMachineItems(s, 'press').length}` : ''})</button>
        <button type="button" class="btn small sky" id="rnWheel">${th ? 'เครื่องปั่นไหม' : 'Spinning Wheel'} (${s.ranch.wheel.length}${readyMachineItems(s, 'wheel').length ? ` · ${th ? 'พร้อมเก็บ' : 'Ready'} ${readyMachineItems(s, 'wheel').length}` : ''})</button>
      </div>
      <h3 class="book-h">${th ? 'สัตว์ในโรงนา' : 'Barn Animals'}</h3>
      ${
        animals.length
          ? animals
              .map(a => {
                const ic = itemIconSrc(`animal_${a.kind}`);
                const cleanTag = a.brushedToday
                  ? `<span class="tag mint">${pxIcon('sparkle', 'sm')} ${th ? 'ขัดแล้ว' : 'Clean'}</span>`
                  : `<span class="tag">${th ? 'ยังไม่ขัด' : 'Needs brush'}</span>`;
                return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(a.name)} ${a.stage === 'elder' ? `<span class="tag elder">${th ? 'ชรา' : 'Elder'}</span>` : ''} ${a.sick ? `<span class="tag sick">${th ? 'ป่วย' : 'Sick'}</span>` : ''} ${a.ready ? `<span class="tag gold">${th ? 'พร้อมเก็บ' : 'Ready'}</span>` : ''} ${cleanTag}</b><div class="sub">${this.ui.heartsHTML(a.aff)} · HP ${a.health}%</div></div><button type="button" class="btn small" data-an="${esc(a.id)}">${th ? 'ดูแล' : 'Care'}</button></div>`;
              })
              .join('')
          : `<p class="note">${th ? 'ยังไม่มีสัตว์ในโรงนา (ซื้อได้ที่ร้านปศุสัตว์)' : 'No barn animals yet'}</p>`
      }
    `;
    const p = this.ui.modal({ title: th ? 'โรงนาและปศุสัตว์' : 'Barn & Livestock', body, wide: true });
    p?.querySelector('#rnPress')?.addEventListener('click', () => this.openMachine('press'));
    p?.querySelector('#rnWheel')?.addEventListener('click', () => this.openMachine('wheel'));
    p?.querySelectorAll<HTMLButtonElement>('[data-an]').forEach(btn => {
      btn.addEventListener('click', () => this.openAnimalCard(btn.dataset.an ?? ''));
    });
  }

  openAnimalCard(animalId: string): void {
    const s = this.s();
    if (!s) return;
    const a = s.ranch.animals.find(x => x.id === animalId && x.alive);
    if (!a) return;
    const th = isThai();
    const isCow = a.kind === 'cow';
    const stageLbl =
      a.stage === 'baby'
        ? (th ? 'ลูกสัตว์' : 'Baby')
        : a.stage === 'elder'
          ? (th ? 'วัยชรา (ไม่ตายตามอายุ)' : 'Elder (no old-age death)')
          : (th ? 'โตเต็มวัย' : 'Adult');
    const anIc = itemIconSrc(`animal_${a.kind}`);
    const body = `
      <div class="row">${anIc ? `<img class="ic" src="${anIc}" alt="">` : ''}<div class="grow"><b>${esc(a.name)}</b><div class="sub">${esc(stageLbl)} · ${a.ageDays} ${th ? 'วัน' : 'd'}</div></div><span>${this.ui.heartsHTML(a.aff)}</span></div>
      <div class="row"><span class="grow">${th ? 'สุขภาพ' : 'Health'}</span><b>${a.health}% ${a.sick ? `<span class="tag sick">${th ? 'ป่วย' : 'Sick'}</span>` : ''}</b></div>
      <div class="stat"><span>${th ? 'หัวใจ' : 'Hearts'}</span><b>${animalHearts(a)}/10</b></div>
      <div class="stat"><span>${th ? 'ผลผลิต' : 'Product'}</span><b>${a.ready ? (th ? `พร้อมเก็บ (${a.readyGrade ?? 'C'})!` : `Ready (${a.readyGrade ?? 'C'})!`) : (th ? 'กำลังผลิต' : 'Growing')}</b></div>
      ${a.pregnant > 0 ? `<div class="stat"><span>${th ? 'ตั้งท้อง' : 'Pregnant'}</span><b>${a.pregnant} ${th ? 'วัน' : 'd'}</b></div>` : ''}
      <div class="field"><label>${th ? 'เปลี่ยนชื่อ' : 'Rename'}</label><input id="anName" maxlength="16" value="${esc(a.name)}"></div>
      <div class="btnrow">
        <button type="button" class="btn small pink" id="anPet" ${a.pettedToday ? 'disabled' : ''}>${th ? 'ลูบ' : 'Pet'}</button>
        <button type="button" class="btn small sky" id="anBrush" ${a.brushedToday || !s.ranch.tools.brush ? 'disabled' : ''}>${th ? 'แปรงขน' : 'Brush'}</button>
        ${a.ready ? `<button type="button" class="btn small gold" id="anHarv">${isCow ? (th ? 'รีดนม' : 'Milk') : (th ? 'ตัดขน' : 'Shear')}</button>` : ''}
        ${a.sick ? `<button type="button" class="btn small mint" id="anMed">${th ? 'ป้อนยา' : 'Medicine'}</button>` : ''}
        ${a.stage === 'adult' && !a.pregnant && !barnFull(s) ? `<button type="button" class="btn small" id="anBreed">${th ? 'ผสมพันธุ์' : 'Breed'}</button>` : ''}
        <button type="button" class="btn small" id="anContest">${th ? 'ประกวด' : 'Contest'}</button>
        <button type="button" class="btn small gold" id="anRename">${th ? 'บันทึกชื่อ' : 'Save Name'}</button>
        <button type="button" class="btn small danger" id="anSell">${th ? 'ขาย' : 'Sell'} (${animalSellPrice(a).toLocaleString()} ${th ? 'บาท' : 'THB'})</button>
        <button type="button" class="btn small" id="anBack" style="white-space:nowrap;">${th ? 'กลับ' : 'Back'}</button>
      </div>
    `;
    const p = this.ui.modal({ title: a.name, body });
    p?.querySelector('#anPet')?.addEventListener('click', () => {
      const r = petAnimal(s, a);
      this.ui.toast(r.ok ? (th ? `ลูบ ${a.name} แล้ว` : `Petted ${a.name}`) : (th ? 'ดูแลแล้ววันนี้' : 'Already petted'), r.ok ? 'good' : '');
      this.act.afterAction();
      this.openAnimalCard(animalId);
    });
    p?.querySelector('#anBrush')?.addEventListener('click', () => {
      const r = brushAnimal(s, a);
      if (r.ok) this.act.sfx('till');
      this.ui.toast(
        r.ok ? (th ? `แปรงขน ${a.name} สะอาดแล้ว` : `Brushed ${a.name} clean!`) : (th ? 'ต้องมีแปรงหรือแปรงไปแล้ว' : 'Cannot brush'),
        r.ok ? 'good' : '',
        r.ok ? itemIconSrc('tool_brush') : undefined
      );
      this.act.afterAction();
      this.openAnimalCard(animalId);
    });
    const animalReason = (reason: string | undefined, fallbackTh: string, fallbackEn: string): string => {
      const map: Record<string, [string, string]> = {
        bagFull: ['กระเป๋าเต็มแล้ว', 'Bag is full'],
        starred: ['ไอเท็มถูกล็อกดาว (★) อยู่', 'Item is star-locked (★)'],
        sick: ['สัตว์กำลังป่วยอยู่ ต้องป้อนยาก่อน', 'Animal is sick — give medicine first'],
        noTool: [isCow ? 'ต้องมีถังรีดนม' : 'ต้องมีกรรไกรตัดขน', isCow ? 'Need a Milking Pail' : 'Need Shears'],
        noMed: ['ไม่มียารักษาในกระเป๋า', 'No medicine in bag'],
        noKit: ['ต้องมีชุดผสมพันธุ์ในกระเป๋า', 'Need a Breeding Kit'],
        hearts: ['หัวใจยังไม่พอสำหรับการผสมพันธุ์', 'Not enough hearts to breed'],
        barnFull: ['โรงนาเต็มแล้ว', 'Barn is full'],
        pregnant: ['สัตว์กำลังตั้งท้องอยู่แล้ว', 'Already pregnant'],
        notReady: ['ยังไม่พร้อมเก็บผลผลิต', 'Not ready to harvest'],
        notToday: ['วันนี้ไม่ใช่วันประกวดสัตว์', 'Today is not a contest day'],
        already: ['เข้าร่วมประกวดไปแล้ววันนี้', 'Already entered today'],
      };
      if (reason && map[reason]) return th ? map[reason][0] : map[reason][1];
      return th ? fallbackTh : fallbackEn;
    };
    p?.querySelector('#anHarv')?.addEventListener('click', () => {
      const r = harvestAnimal(s, a, isCow ? 'pail' : 'shears');
      this.ui.toast(r.ok ? `${th ? 'เก็บได้' : 'Got'} ${itemName(String(r.key ?? ''))}!` : animalReason(r.reason, `ต้องมี${isCow ? 'ถังนม' : 'กรรไกรตัดขน'}`, 'Cannot harvest'), r.ok ? 'good' : 'bad');
      this.act.afterAction();
      this.openAnimalCard(animalId);
    });
    p?.querySelector('#anMed')?.addEventListener('click', () => {
      const r = medicateAnimal(s, a);
      this.ui.toast(r.ok ? (th ? 'หายป่วยแล้ว!' : 'Cured!') : animalReason(r.reason, 'ไม่มียารักษา', 'No medicine'), r.ok ? 'good' : 'bad');
      this.act.afterAction();
      this.openAnimalCard(animalId);
    });
    p?.querySelector('#anBreed')?.addEventListener('click', () => {
      const r = breed(s, a);
      this.ui.toast(r.ok ? (th ? `ตั้งท้องแล้ว! คลอดใน ${r.days} วัน` : `Pregnant! ${r.days}d`) : animalReason(r.reason, 'ต้องมีชุดผสมพันธุ์และหัวใจเพียงพอ', 'Cannot breed'), r.ok ? 'good' : 'bad');
      this.act.afterAction();
      this.openAnimalCard(animalId);
    });
    p?.querySelector('#anContest')?.addEventListener('click', () => {
      const r = enterContest(s, a);
      if (!r.ok) {
        this.ui.toast(animalReason(r.reason, 'วันนี้ไม่ใช่วันประกวดหรือสัตว์ยังไม่พร้อม', 'Cannot enter contest'), 'bad');
        return;
      }
      this.act.afterAction();
      if (this.act.onEnterContestStage) {
        this.ui.closeModal(true);
        const outcome = r.result === 'gold' ? 'gold' : r.result === 'silver' ? 'silver' : 'lose';
        const prize = Number(r.prize ?? 0);
        this.act.onEnterContestStage(
          buildContestStagePlan({
            category: a.kind,
            playerEntryName: a.name,
            playerSpriteKey: a.kind === 'cow' ? 'cow_0' : 'sheep_0',
            outcome,
            prize,
            bonusItem: outcome === 'gold' ? 'ribbon_gold' : outcome === 'silver' ? 'ribbon_silver' : undefined,
            qualityHint: Math.floor(a.aff / 100),
          })
        );
      } else {
        this.ui.toast(`${a.name}: ${r.result} (+${Number(r.prize ?? 0).toLocaleString()} ${th ? 'บาท' : 'THB'})`, 'good');
        this.openAnimalCard(animalId);
      }
    });
    p?.querySelector('#anRename')?.addEventListener('click', () => {
      const nv = (p.querySelector('#anName') as HTMLInputElement | null)?.value ?? '';
      const r = renameAnimal(s, a.id, nv);
      if (r.ok) {
        this.ui.toast(th ? 'เปลี่ยนชื่อแล้ว' : 'Renamed', 'good');
        this.act.afterAction();
        this.openAnimalCard(animalId);
      }
    });
    const doSell = () => {
      const r = sellAnimal(s, a.id);
      if (r.ok) {
        this.ui.toast(`${th ? 'ขายแล้ว' : 'Sold'} ${String(r.name ?? '')} +${Number(r.price ?? 0).toLocaleString()} ${th ? 'บาท' : 'THB'}`, 'good');
        this.act.afterAction();
        this.act.refreshWorld();
        this.openRanch();
      }
    };
    p?.querySelector('#anSell')?.addEventListener('click', () => {
      if (a.pregnant > 0) {
        const cp = this.ui.modal({
          title: th ? 'ยืนยันการขายสัตว์ตั้งท้อง' : 'Sell Pregnant Animal?',
          body: `<div class="confirm34">${th ? `${esc(a.name)} กำลังตั้งท้องอยู่ (อีก ${a.pregnant} วันคลอด) ยืนยันที่จะขายหรือไม่?` : `${esc(a.name)} is pregnant (${a.pregnant}d left). Are you sure you want to sell?`}</div>`,
          foot: `<button type="button" class="btn small" id="anSellCancel">${th ? 'ยกเลิก' : 'Cancel'}</button><button type="button" class="btn small danger" id="anSellConfirm">${th ? 'ยืนยันขาย' : 'Confirm Sell'}</button>`,
          hideMoney: true,
        });
        cp?.querySelector('#anSellCancel')?.addEventListener('click', () => this.openAnimalCard(animalId));
        cp?.querySelector('#anSellConfirm')?.addEventListener('click', doSell);
        return;
      }
      doSell();
    });
    p?.querySelector('#anBack')?.addEventListener('click', () => this.openRanch());
  }

  openMachine(kind: MachineKind): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const isPress = kind === 'press';
    const q = s.ranch[kind];
    const ready = readyMachineItems(s, kind);
    const working = processingMachineItems(s, kind);
    const prefix = isPress ? 'milk_' : 'wool_';
    const inputs = Object.entries(s.inv).filter(([k, n]) => k.startsWith(prefix) && n > 0);
    const readyIc = ready.length ? itemIconSrc(outputOf(ready[0].key)) : '';
    const body = `
      <div class="stat"><span>${th ? 'คิวเครื่อง' : 'Queue'}</span><b>${q.length}/${BALANCE.RANCH.MACHINE_QUEUE}</b></div>
      ${
        ready.length
          ? `
            <h3>${th ? `พร้อมเก็บ (${ready.length})` : `Ready to Collect (${ready.length})`}</h3>
            <div class="row">
              ${readyIc ? `<img class="ic" src="${readyIc}" alt="">` : ''}
              <div class="grow">
                <b>${ready.map(x => esc(itemName(outputOf(x.key)))).join(', ')}</b>
                <div class="sub">${th ? 'วางรอบนเครื่องแล้ว กดเก็บเพื่อนำเข้ากระเป๋า' : 'Waiting on machine — collect into your bag'}</div>
              </div>
              <button type="button" class="btn small gold" id="mcCollect">${th ? 'เก็บทั้งหมด' : 'Collect All'}</button>
            </div>
          `
          : ''
      }
      <h3>${th ? 'กำลังแปรรูป' : 'Processing'}</h3>
      ${
        working.length
          ? working
              .map(x => {
                const outKey = outputOf(x.key);
                const outIc = itemIconSrc(outKey);
                return `<div class="row">${outIc ? `<img class="ic" src="${outIc}" alt="">` : ''}<div class="grow"><b>${esc(itemName(x.key))} → ${esc(itemName(outKey))}</b><div class="sub">${th ? `เหลือ ${x.days} วัน` : `${x.days}d left`}</div></div></div>`;
              })
              .join('')
          : `<p class="note">${ready.length ? (th ? 'ไม่มีรายการที่กำลังแปรรูป' : 'Nothing currently processing') : (th ? 'เครื่องว่าง' : 'Machine is idle')}</p>`
      }
      <h3>${th ? 'ใส่วัตถุดิบ' : 'Load Ingredient'}</h3>
      ${
        inputs.length
          ? inputs
              .map(([k, n]) => {
                const locked = isStarred(s, k);
                const disabled = locked || q.length >= BALANCE.RANCH.MACHINE_QUEUE;
                const inIc = itemIconSrc(k);
                return `<div class="row">${inIc ? `<img class="ic" src="${inIc}" alt="">` : ''}<div class="grow"><b>${locked ? '★ ' : ''}${esc(itemName(k))}</b><div class="sub">×${n} → ${esc(itemName(outputOf(k)))}${locked ? (th ? ' (ล็อกดาว)' : ' (Starred)') : ''}</div></div><button type="button" class="btn small gold" data-proc="${esc(k)}" ${disabled ? 'disabled' : ''}>${locked ? (th ? 'ล็อกดาว' : 'Locked') : (th ? 'ใส่เครื่อง' : 'Process')}</button></div>`;
              })
              .join('')
          : `<p class="note">${th ? `ไม่มี${isPress ? 'นม' : 'ขนแกะ'}ในกระเป๋า` : `No ${isPress ? 'milk' : 'wool'} in bag`}</p>`
      }
    `;
    const p = this.ui.modal({ title: isPress ? (th ? 'เครื่องทำชีส' : 'Cheese Press') : (th ? 'เครื่องปั่นไหม' : 'Spinning Wheel'), body });
    p?.querySelector('#mcCollect')?.addEventListener('click', () => {
      const res = collectMachine(s, kind);
      if (res.collected.length > 0) {
        const counts = new Map<string, number>();
        for (const k of res.collected) counts.set(k, (counts.get(k) ?? 0) + 1);
        for (const [k, n] of counts) {
          this.ui.toast(`${itemName(k)} +${n}`, 'good', itemIconSrc(k));
        }
      }
      if (res.bagFull) {
        this.ui.toast(
          res.collected.length > 0
            ? (th ? 'กระเป๋าเต็ม! ที่เหลือยังอยู่บนเครื่อง' : 'Bag full! Remaining items stay on machine')
            : (th ? 'กระเป๋าเต็ม! เคลียร์ช่องก่อนเก็บของจากเครื่อง' : 'Bag full! Clear space to collect'),
          'bad',
        );
      }
      this.act.afterAction();
      this.openMachine(kind);
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-proc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const r = process(s, btn.dataset.proc ?? '');
        const errTxt = r.reason === 'starred'
          ? (th ? 'ไอเทมถูกล็อกดาวไว้ (ปลดดาวในกระเป๋าก่อน)' : 'Item is star-locked')
          : (th ? 'เครื่องเต็ม/ใส่ไม่ได้' : 'Queue full');
        this.ui.toast(r.ok ? (th ? `เริ่มแปรรูป (${r.days} วัน)` : `Started (${r.days}d)`) : errTxt, r.ok ? 'good' : 'bad');
        this.act.afterAction();
        this.openMachine(kind);
      });
    });
  }

  // ---------- Phase 5.09 Frameless Floating Fishing HUD (vertical side gauge + dedicated thumb reel button) ----------
  openFishingGame(
    fishId: FishId,
    berryHelp: boolean,
    onComplete: (caught: boolean, hasTreasure: boolean) => void,
  ): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const cfg = fishParams(s, fishId, berryHelp);
    const fishKey = `fish_${fishId}`;
    const fName = itemName(fishKey);
    const fIcon = itemIconSrc(fishKey);
    let phase: 'wait' | 'reel' = 'wait';
    let pos = 0.08;
    let dir = 1;
    let hits = 0;
    let misses = 0;
    let phaseTimer = 0.65;
    let waitElapsed = 0;
    let targetStart = 0.22 + Math.random() * Math.max(0.05, 0.78 - cfg.zone - 0.22);
    let targetEnd = targetStart + cfg.zone;
    let finished = false;
    let lastTs = performance.now();

    const rodIc = itemIconSrc('tool_rod');
    const hitDots = Array.from({ length: cfg.hits }, () => '<span class="fish-pip hit"></span>').join('');
    const missDots = Array.from({ length: cfg.misses }, () => '<span class="fish-pip miss"></span>').join('');
    const body = `
      <div class="fish-hud" id="fgHud">
        <button type="button" class="fish-close" data-close aria-label="${th ? 'ยกเลิกตกปลา' : 'Cancel fishing'}">×</button>
        <div class="fish-vbar" id="fgBar">
          <div class="fish-vzone" id="fgZone" style="top:${(targetStart * 100).toFixed(1)}%;height:${(cfg.zone * 100).toFixed(1)}%;"></div>
          <div class="fish-vcur" id="fgCur" style="top:8%;"></div>
        </div>
        <div class="fish-pips" aria-label="${th ? 'สถานะการดึงเบ็ด' : 'Reel progress'}">
          <div class="fish-pip-row" id="fgHits">${hitDots}</div>
          <div class="fish-pip-row" id="fgMisses">${missDots}</div>
        </div>
      </div>
      <button type="button" class="fish-reel-btn waiting" id="fgTap" aria-label="${th ? 'ดึงเบ็ด' : 'Reel'}">
        ${rodIc ? `<img src="${rodIc}" alt="">` : ''}
        <span id="fgTapLbl">${th ? 'รอปลา...' : 'Wait...'}</span>
      </button>
    `;

    this.act.onFishingPhase?.('wait');
    const finish = (won: boolean) => {
      if (finished) return;
      finished = true;
      this.stopTimers();
      this.act.setModalActionHook?.(null);
      this.act.onFishingPhase?.('stop');
      if (!won) {
        this.ui.toast(th ? 'ปลาหลุดไปซะแล้ว...' : 'The fish got away...', 'bad');
        this.ui.closeModal();
        this.act.afterAction();
        onComplete(false, false);
        return;
      }
      const isNew = !s.collection.discovered[fishKey];
      consumeBait(s, cfg.bait);
      catchFish(s, fishId);
      const gotTreasure = Math.random() < cfg.treasure;
      const val = itemSellValue(fishKey);
      this.act.sfx('coin');
      this.ui.toast(`${th ? 'ตกได้' : 'Caught'} ${fName}!`, 'good', fIcon);
      this.act.afterAction();
      let bonusHtml = '';
      if (gotTreasure) {
        const loot = treasureLoot(s, cfg.bait);
        const lootKey = String(loot.key ?? '');
        const lootIc = loot.money ? itemIconSrc('coin') : itemIconSrc(lootKey);
        const ltxt = loot.money ? `+${loot.money.toLocaleString()} ${th ? 'บาท' : 'THB'}` : `${itemName(lootKey)} ×${loot.n ?? 1}`;
        bonusHtml = `<div class="fish-bonus">
          <div class="sub">${th ? 'หีบสมบัติใต้น้ำ!' : 'Bonus Underwater Treasure!'}</div>
          <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:4px;">
            ${lootIc ? `<img src="${lootIc}" alt="" style="width:28px;height:28px;object-fit:contain;">` : ''}
            <b>${esc(ltxt)}</b>
          </div>
        </div>`;
      }
      const rp = this.ui.modal({
        title: gotTreasure ? (th ? 'ตกปลา + หีบสมบัติ!' : 'Catch + Treasure!') : (th ? 'ตกปลาสำเร็จ!' : 'Fish Caught!'),
        body: `<div class="fish-catch-card">
          ${fIcon ? `<img class="fish-catch-img" src="${fIcon}" alt="">` : ''}
          <div class="fish-catch-name">${esc(fName)} ${isNew ? `<span class="tag gold">${th ? 'ปลาใหม่!' : 'NEW!'}</span>` : ''}</div>
          <div class="sub">${th ? `ราคาขาย ${val.toLocaleString()} บาท · เก็บเข้ากระเป๋าแล้ว` : `Value ${val.toLocaleString()} THB · Added to bag`}</div>
          ${bonusHtml}
        </div>`,
        foot: `<button type="button" class="btn gold" id="fishCatchOk">${th ? 'ยอดเยี่ยม!' : 'Awesome!'}</button>`,
        hideMoney: true,
      });
      rp?.querySelector('#fishCatchOk')?.addEventListener('click', () => this.ui.closeModal());
      onComplete(true, gotTreasure);
    };

    const p = this.ui.modal({
      title: th ? 'ตกปลา' : 'Fishing',
      body,
      frameless: true,
      hideMoney: true,
      onClose: () => {
        this.stopTimers();
        this.act.setModalActionHook?.(null);
        this.act.onFishingPhase?.('stop');
        if (!finished) {
          finished = true;
          onComplete(false, false);
        }
      },
    });
    const barEl = p?.querySelector('#fgBar') as HTMLElement | null;
    const curEl = p?.querySelector('#fgCur') as HTMLElement | null;
    const zoneEl = p?.querySelector('#fgZone') as HTMLElement | null;
    const tapBtn = p?.querySelector('#fgTap') as HTMLButtonElement | null;
    const tapLbl = p?.querySelector('#fgTapLbl');
    const hitPips = p ? [...p.querySelectorAll('#fgHits .fish-pip')] : [];
    const missPips = p ? [...p.querySelectorAll('#fgMisses .fish-pip')] : [];

    const startReel = () => {
      phase = 'reel';
      lastTs = performance.now();
      barEl?.classList.add('biting');
      tapBtn?.classList.remove('waiting');
      if (tapLbl) tapLbl.textContent = th ? 'ดึงเบ็ด!' : 'REEL!';
      if (zoneEl) zoneEl.style.opacity = '0.92';
      if (curEl) {
        curEl.style.opacity = '1';
        curEl.style.top = `${(pos * 100).toFixed(1)}%`;
      }
      this.act.onFishingPhase?.('bite');
      this.act.onFishingPhase?.('reel');
      this.act.sfx('splash');
    };

    const handleTap = () => {
      if (finished) return;
      if (phase === 'wait') {
        // Ignore accidental double-tap right after casting (< 0.25s)
        if (waitElapsed < 0.25) return;
        finish(false);
        return;
      }
      tapBtn?.classList.add('pressed');
      window.setTimeout(() => tapBtn?.classList.remove('pressed'), 100);
      if (pos >= targetStart - 0.03 && pos <= targetEnd + 0.03) {
        hits++;
        this.act.sfx('ui');
        hitPips[hits - 1]?.classList.add('on');
        if (hits >= cfg.hits) { finish(true); return; }
        targetStart = 0.16 + Math.random() * Math.max(0.05, 0.84 - cfg.zone - 0.16);
        targetEnd = targetStart + cfg.zone;
        if (zoneEl) zoneEl.style.top = `${(targetStart * 100).toFixed(1)}%`;
      } else {
        misses++;
        this.act.sfx('error');
        missPips[misses - 1]?.classList.add('on');
        if (misses >= cfg.misses) finish(false);
      }
    };

    // Bind BOTH Space/E/Enter/J via InputManager hook AND instant mobile pointerdown!
    this.act.setModalActionHook?.(handleTap);
    p?.querySelector('#fgTap')?.addEventListener('pointerdown', e => {
      e.preventDefault();
      handleTap();
    });

    const tick = (now: number) => {
      if (finished) return;
      const dt = Math.max(0, Math.min(0.05, (now - lastTs) / 1000));
      lastTs = now;
      if (phase === 'wait') {
        waitElapsed += dt;
        phaseTimer -= dt;
        if (phaseTimer <= 0) {
          // Immediately begin left-right reel sweep when fish bites (no frozen bite pause)
          startReel();
        }
      } else {
        const dartMult = cfg.pattern === 'dart' ? (1 + Math.abs(Math.sin(now / 260)) * 0.65) : cfg.pattern === 'trick' ? (Math.sin(now / 420) < -0.7 ? -0.5 : 1.2) : 1;
        pos += dir * cfg.speed * dartMult * dt;
        if (pos >= 0.96) { pos = 0.96; dir = -1; }
        if (pos <= 0.04) { pos = 0.04; dir = 1; }
        if (curEl) curEl.style.top = `${(pos * 100).toFixed(1)}%`;
      }
      this.fishRaf = requestAnimationFrame(tick);
    };
    this.fishRaf = requestAnimationFrame(tick);
    void FISH[fishId];
  }

  /** Unified Arena Hub (Chicken Race default + Rooster Arena tab). */
  openArenaHub(tab: 'race' | 'arena' = 'race'): void {
    const th = isThai();
    const p = this.ui.modal({
      title: th ? 'ลานประลอง & แข่งไก่' : 'Race & Arena Hub',
      body: `<div class="btnrow">
        <button type="button" class="btn gold" id="hubRace">${th ? 'แข่งวิ่งไก่' : 'Chicken Race'}</button>
        <button type="button" class="btn danger" id="hubArena">${th ? 'สังเวียนไก่ชน' : 'Rooster Arena'}</button>
      </div>`,
      hideMoney: true,
    });
    p?.querySelector('#hubRace')?.addEventListener('click', () => this.openRace());
    p?.querySelector('#hubArena')?.addEventListener('click', () => this.openArena());
    void tab;
  }

  // ---------- Chicken Race ----------
  openRace(): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const elig = raceEligible(s);
    const body = `
      <div class="stat"><span>${th ? 'ลงแข่งวันนี้' : 'Races today'}</span><b>${s.p3.race.today}/${BALANCE.RACE_MAX_PER_DAY}</b></div>
      <div class="field"><label>${th ? 'เลือกไก่' : 'Choose Chicken'}</label>
        <select id="rcCk">${elig.map(c => `<option value="${esc(String(c.id))}">${esc(c.name)} (${esc(t(`breeds.${c.breed}`))} · ${th ? `ใจ ${hearts(c)}` : `Hearts ${hearts(c)}`})</option>`).join('')}</select>
      </div>
      ${
        elig.length
          ? RACE_TIERS.map(
              (tier, i) => {
                const tierNames: Record<string, [string, string]> = {
                  village: ['ระดับหมู่บ้าน', 'Village Cup'],
                  district: ['ระดับอำเภอ', 'District Cup'],
                  royal: ['ระดับหลวง', 'Royal Cup'],
                };
                const tLbl = tierNames[tier.id] ? (th ? tierNames[tier.id][0] : tierNames[tier.id][1]) : tier.id.toUpperCase();
                return `<div class="row"><div class="grow"><b>${esc(tLbl)}</b><div class="sub">${th ? 'ค่าสมัคร' : 'Fee'} ${tier.fee.toLocaleString()} ${th ? 'บาท' : 'THB'} · ${th ? 'รางวัล' : 'Prize'} ${tier.prize.toLocaleString()} ${th ? 'บาท' : 'THB'}</div></div><button type="button" class="btn small pink" data-rt="${i}">${th ? 'ลงแข่ง' : 'Enter'}</button></div>`;
              }
            ).join('')
          : `<p class="note">${th ? 'ไม่มีไก่โตเต็มวัยที่แข็งแรง' : 'No eligible adult healthy chickens'}</p>`
      }
    `;
    const p = this.ui.modal({ title: th ? 'สนามแข่งวิ่งไก่' : 'Chicken Race', body });
    p?.querySelectorAll<HTMLButtonElement>('[data-rt]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = Number((p.querySelector('#rcCk') as HTMLSelectElement | null)?.value ?? 0);
        const ti = Number(btn.dataset.rt ?? 0);
        if (this.act.canEnterChickenRace && !this.act.canEnterChickenRace()) {
          this.ui.toast(th ? 'ลงแข่งไม่ได้ในขณะนี้' : 'Cannot enter race right now', 'bad');
          return;
        }
        const chk = raceCanStart(s, cid, ti);
        if (!chk.ok) {
          this.ui.toast(th ? 'ลงแข่งไม่ได้ (เงิน/โควตา/ไก่ไม่พร้อม)' : 'Cannot enter race', 'bad');
          return;
        }
        const st = raceStart(s, cid, ti);
        if (!st.ok) return;
        const youSpd = Number(st.you ?? 14);
        const aiSpds = (st.ai as number[]) ?? [12, 13, 14];
        if (this.act.onEnterChickenRace) {
          this.ui.closeModal(true);
          this.act.onEnterChickenRace(cid, ti, youSpd, aiSpds);
        } else {
          this.runRaceTrack(cid, ti, youSpd, aiSpds);
        }
      });
    });
  }

  private runRaceTrack(cid: number, tierIdx: number, youSpd: number, aiSpds: number[]): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    const youName = s.chickens.find(x => x.id === cid)?.name ?? (th ? 'ไก่ของคุณ' : 'Your Hen');
    let youP = 0;
    const aiP = [0, 0, 0];
    let boost = 0;
    let finished = false;
    const body = `
      <div class="race-track">
        <div class="stat"><b>${esc(youName)} (${th ? 'คุณ' : 'You'})</b> <progress id="rpYou" max="100" value="0" style="width:62%"></progress></div>
        ${aiSpds.map((_, i) => `<div class="stat"><span>${th ? `คู่แข่ง ${i + 1}` : `Rival ${i + 1}`}</span> <progress id="rpAi${i}" max="100" value="0" style="width:62%"></progress></div>`).join('')}
      </div>
      <div class="btnrow"><button type="button" class="btn gold" id="rpBoost">${th ? 'เชียร์! (+สปีด)' : 'CHEER! (+Speed)'}</button></div>
      <div id="rpExitWarn" class="confirm34 hidden" style="margin-top:8px;">
        <div>${th ? 'ออกจากการแข่งกลางคันใช่ไหม? (ค่าสมัครจะไม่ได้รับคืน)' : 'Forfeit this race? Your entry fee will not be refunded.'}</div>
        <div class="btnrow" style="margin-top:6px;">
          <button type="button" class="btn small" id="rpStay">${th ? 'แข่งต่อ' : 'Keep Racing'}</button>
          <button type="button" class="btn small danger" id="rpConfirmExit">${th ? 'ยืนยันออก' : 'Forfeit'}</button>
        </div>
      </div>
    `;
    const p = this.ui.modal({
      title: th ? 'กำลังแข่งขัน!' : 'Race in Progress!',
      body,
      hideMoney: true,
      onClose: () => {
        this.stopTimers();
        if (!finished) {
          this.ui.toast(th ? 'ออกจากการแข่งกลางคัน (ไม่ได้รับค่าสมัครคืน)' : 'Race forfeited (entry fee not refunded)', 'bad');
        }
      },
    });
    // R4-P3-17: intercept header close button while race is live so player confirms before forfeiting entry fee
    const closeBtn = p?.querySelector<HTMLButtonElement>('[data-close]');
    if (closeBtn) {
      const guardedClose = closeBtn.cloneNode(true) as HTMLButtonElement;
      closeBtn.replaceWith(guardedClose);
      guardedClose.addEventListener('click', () => {
        if (finished) { this.ui.closeModal(true); return; }
        p?.querySelector('#rpExitWarn')?.classList.remove('hidden');
      });
    }
    p?.querySelector('#rpStay')?.addEventListener('click', () => p.querySelector('#rpExitWarn')?.classList.add('hidden'));
    p?.querySelector('#rpConfirmExit')?.addEventListener('click', () => this.ui.closeModal(true));
    p?.querySelector('#rpBoost')?.addEventListener('click', () => { boost = Math.min(8, boost + 2.2); this.act.sfx('ui'); });

    this.stopTimers();
    this.raceTimer = setInterval(() => {
      youP = Math.min(100, youP + (youSpd + boost) * 0.25);
      boost = Math.max(0, boost - 0.6);
      aiSpds.forEach((sp, i) => { aiP[i] = Math.min(100, aiP[i] + sp * 0.25); });
      const yEl = p?.querySelector('#rpYou') as HTMLProgressElement | null;
      if (yEl) yEl.value = youP;
      aiP.forEach((v, i) => {
        const el = p?.querySelector(`#rpAi${i}`) as HTMLProgressElement | null;
        if (el) el.value = v;
      });
      if (youP >= 100 || aiP.some(v => v >= 100)) {
        finished = true;
        this.stopTimers();
        // Fair tie-breaking + R6-A04-01/04 standings screen & EN 2nd-place refund message!
        const racers = [
          { name: `${youName} (${th ? 'คุณ' : 'You'})`, isYou: true, dist: youP, tie: Math.random() },
          ...aiP.map((d, i) => ({ name: th ? `คู่แข่ง ${i + 1}` : `Rival ${i + 1}`, isYou: false, dist: d, tie: Math.random() })),
        ].sort((a, b) => (b.dist !== a.dist ? b.dist - a.dist : b.tie - a.tie));
        const place = racers.findIndex(r => r.isYou) + 1;
        const res = raceFinish(s, cid, tierIdx, place);
        const prizeTxt = res.money
          ? place === 2
            ? (th ? `คืนค่าสมัคร +${res.money.toLocaleString()} ${unit}` : `Fee refunded +${res.money.toLocaleString()} ${unit}`)
            : `+${res.money.toLocaleString()} ${unit}`
          : (th ? `รางวัล 0 ${unit}` : `Prize: 0 ${unit}`);
        if (place === 1) this.act.sfx('win');
        this.ui.toast(
          place === 1
            ? (th ? `ชนะเลิศ! ${prizeTxt}` : `1st Place! ${prizeTxt}`)
            : (th ? `ได้ที่ ${place}${prizeTxt ? ` (${prizeTxt})` : ''}` : `Finished #${place}${prizeTxt ? ` (${prizeTxt})` : ''}`),
          place === 1 ? 'good' : ''
        );
        this.act.afterAction();
        const standHtml = racers
          .map(
            (r, idx) =>
              `<div class="row${r.isYou ? ' on' : ''}"><b style="min-width:28px">#${idx + 1}</b><div class="grow"><b>${esc(r.name)}</b></div><span class="sub">${Math.round(r.dist)}%</span></div>`
          )
          .join('');
        const rp = this.ui.modal({
          title: th ? 'สรุปผลการแข่งขัน' : 'Race Results',
          body: `<p class="note">${place === 1 ? (th ? `${pxIcon('trophy', 'sm')} ${esc(youName)} เข้าเส้นชัยอันดับ 1! (${prizeTxt})` : `${pxIcon('trophy', 'sm')} ${esc(youName)} took 1st place! (${prizeTxt})`) : (th ? `${esc(youName)} ได้อันดับ ${place}${prizeTxt ? ` · ${prizeTxt}` : ''}` : `${esc(youName)} finished #${place}${prizeTxt ? ` · ${prizeTxt}` : ''}`)}</p>${standHtml}`,
          foot: `<button type="button" class="btn pink" id="rcAgain">${th ? 'กลับหน้าสนามแข่ง' : 'Back to Race Track'}</button>`,
          hideMoney: true,
        });
        rp?.querySelector('#rcAgain')?.addEventListener('click', () => this.openRace());
      }
    }, 100);
  }

  // ---------- Rooster Arena ----------
  openArena(): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const elig = aliveChickens(s).filter(c => c.stage !== 'chick' && !c.sick);
    const body = `
      <div class="stat"><span>${th ? 'ต่อสู้วันนี้' : 'Matches today'}</span><b>${s.arena.foughtToday}/${BALANCE.ARENA_MAX_PER_DAY}</b></div>
      <div class="field"><label>${th ? 'เลือกนักสู้' : 'Choose Fighter'}</label>
        <select id="arCk">${elig.map(c => `<option value="${esc(String(c.id))}">${esc(c.name)} (${esc(t(`breeds.${c.breed}`))} · ${c.sex === 'rooster' ? '♂' : '♀'} · ${th ? `ใจ ${hearts(c)}` : `Hearts ${hearts(c)}`})</option>`).join('')}</select>
      </div>
      ${
        elig.length
          ? ARENA_OPPONENTS.map((op, i) => {
              const oppName = this.arenaOppName(op.id, th);
              return `<div class="row"><div class="grow"><b>T${op.tier} · ${esc(oppName)}</b><div class="sub">HP ${op.hp} · ATK ${op.atk} · <span style="white-space:nowrap;">${th ? 'ค่าเข้า' : 'Fee'} ${op.entry.toLocaleString()} ${th ? 'บาท' : 'THB'}</span> · <span style="white-space:nowrap;">${th ? 'รางวัล' : 'Prize'} ${op.prize.toLocaleString()} ${th ? 'บาท' : 'THB'}</span></div></div><button type="button" class="btn small danger" data-ar="${i}" style="white-space:nowrap;">${th ? 'ท้าชิง' : 'Fight'}</button></div>`;
            }).join('')
          : `<p class="note">${th ? 'ไม่มีไก่พร้อมลงสนาม' : 'No eligible fighters'}</p>`
      }
    `;
    const p = this.ui.modal({ title: th ? 'สังเวียนไก่ชน' : 'Rooster Arena', body });
    p?.querySelectorAll<HTMLButtonElement>('[data-ar]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = Number((p.querySelector('#arCk') as HTMLSelectElement | null)?.value ?? 0);
        const ti = Number(btn.dataset.ar ?? 0);
        const r = startArenaMatch(s, cid, ti);
        if (!r.ok || !r.battle) {
          this.ui.toast(th ? 'ลงสนามไม่ได้ (เงิน/โควตา/ไก่)' : 'Cannot start match', 'bad');
          return;
        }
        this.renderArenaBattle(r.battle as ArenaBattle);
      });
    });
  }

  private arenaOppName(id: string, th: boolean): string {
    const map: Record<string, [string, string]> = {
      daeng: ['ไก่แดง', 'Red Rooster'],
      khiao: ['ไก่เขียวพาลี', 'Green Pali'],
      pradu: ['ไก่ประดู่หางดำ', 'Black-Tail Pradu'],
      luang: ['ไก่เหลืองหางขาว', 'White-Tail Luang'],
      rookie: ['ไก่ฝึกหัด', 'Rookie Rooster'],
      scrapper: ['ไก่นักเลงบ้านนา', 'Barn Scrapper'],
      ironspur: ['ไก่เดือยเหล็ก', 'Iron Spur'],
      champ: ['แชมป์สังเวียน', 'Arena Champ'],
      legend: ['ราชันย์ไก่ชน', 'Legend Rooster'],
    };
    return map[id] ? (th ? map[id][0] : map[id][1]) : id.toUpperCase();
  }

  private renderArenaBattle(b: ArenaBattle): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const oppName = this.arenaOppName(b.opp.id, th);
    const mvMap: Record<string, [string, string]> = {
      peck: ['จิก', 'Peck'],
      wing: ['ฟาดปีก', 'Wing'],
      guard: ['ตั้งรับ', 'Guard'],
      special: ['ท่าไม้ตาย', 'Special'],
      counter: ['สวนกลับ', 'Counter'],
    };
    const mvName = (mv: string): string => (mvMap[mv] ? (th ? mvMap[mv][0] : mvMap[mv][1]) : mv);
    const last = b.log[b.log.length - 1];
    const logTxt = last
      ? last.events.map(ev => `${ev.who === 'player' ? b.player.name : oppName}: ${mvName(ev.mv)}${ev.dmg ? ` -${ev.dmg}` : ''}${ev.recoil ? (th ? ` (สะท้อน -${ev.recoil})` : ` (Recoil -${ev.recoil})`) : ''}${ev.isCrit ? (th ? ' คริติคอล!' : ' CRIT!') : ''}`).join(' · ')
      : (th ? 'เลือกท่าโจมตี!' : 'Choose a move!');
    const body = `
      <div class="stat"><b>${esc(b.player.name)}</b><span>HP ${b.player.hp}/${b.player.maxHp} · SP ${b.player.sp}%</span></div>
      <div class="arena-bars">
        <progress max="${b.player.maxHp}" value="${Math.max(0, b.player.hp)}"></progress>
        <progress class="sp" max="100" value="${Math.max(0, Math.min(100, b.player.sp))}"></progress>
      </div>
      <div class="stat"><b>${esc(oppName)}</b><span>HP ${b.enemy.hp}/${b.enemy.maxHp} · SP ${b.enemy.sp}%</span></div>
      <div class="arena-bars">
        <progress max="${b.enemy.maxHp}" value="${Math.max(0, b.enemy.hp)}"></progress>
        <progress class="sp" max="100" value="${Math.max(0, Math.min(100, b.enemy.sp))}"></progress>
      </div>
      <p class="note">${esc(logTxt)}</p>
      ${
        b.done
          ? `<div class="btnrow"><button type="button" class="btn gold" id="arDone">${b.winner === 'player' ? (th ? `${pxIcon('trophy', 'sm')} ชนะ! +${b.opp.prize.toLocaleString()} บาท` : `${pxIcon('trophy', 'sm')} Victory! +${b.opp.prize.toLocaleString()} THB`) : (th ? 'พ่ายแพ้ (ลองใหม่)' : 'Defeat (Close)')}</button></div>`
          : `<div class="btnrow">
              <button type="button" class="btn small pink" data-mv="peck">${th ? 'จิก' : 'Peck'}</button>
              <button type="button" class="btn small danger" data-mv="wing">${th ? 'ฟาดปีก' : 'Wing'}</button>
              <button type="button" class="btn small sky" data-mv="guard">${th ? 'ตั้งรับ' : 'Guard'}</button>
              <button type="button" class="btn small gold" data-mv="special" ${b.player.sp < 100 ? 'disabled' : ''}>${th ? 'ท่าไม้ตาย' : 'Special'}</button>
            </div>
            <div id="arExitWarn" class="confirm34 hidden" style="margin-top:8px;">
              <div>${th ? 'ออกกลางศึกใช่ไหม? (ค่าเข้าสังเวียนจะไม่ได้รับคืน)' : 'Leave match early? Entry fee will not be refunded.'}</div>
              <div class="btnrow" style="margin-top:6px;">
                <button type="button" class="btn small" id="arStay">${th ? 'สู้ต่อ' : 'Keep Fighting'}</button>
                <button type="button" class="btn small danger" id="arConfirmExit">${th ? 'ยืนยันออก' : 'Forfeit'}</button>
              </div>
            </div>`
      }
    `;
    let replacing = false;
    const p = this.ui.modal({
      title: `${th ? 'เทิร์น' : 'Turn'} ${b.turn}`,
      body,
      hideMoney: true,
      onClose: () => {
        if (!b.done && !replacing) {
          this.ui.toast(th ? 'ออกกลางศึก เสียค่าเข้าสังเวียนแล้ว' : 'Left match early, entry fee forfeited', 'bad');
        }
      },
    });
    // R4-P3-17: intercept header close button while match is active so player confirms before forfeiting entry fee
    const closeBtn = p?.querySelector<HTMLButtonElement>('[data-close]');
    if (closeBtn && !b.done) {
      const guardedClose = closeBtn.cloneNode(true) as HTMLButtonElement;
      closeBtn.replaceWith(guardedClose);
      guardedClose.addEventListener('click', () => {
        p?.querySelector('#arExitWarn')?.classList.remove('hidden');
      });
    }
    p?.querySelector('#arStay')?.addEventListener('click', () => p.querySelector('#arExitWarn')?.classList.add('hidden'));
    p?.querySelector('#arConfirmExit')?.addEventListener('click', () => this.ui.closeModal(true));
    p?.querySelectorAll<HTMLButtonElement>('[data-mv]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mv = btn.dataset.mv as 'peck' | 'wing' | 'guard' | 'special';
        arenaTurn(s, b, mv);
        this.act.sfx('ui');
        this.act.afterAction();
        replacing = true;
        this.renderArenaBattle(b);
      });
    });
    p?.querySelector('#arDone')?.addEventListener('click', () => this.openArena());
  }

  // ---------- Mine Elevator (P0 surface Floor 0 + R5-P2 #9 spacing + P3 Floor 1 & current-floor guard) ----------
  openMineLift(onFloor: (floor: number) => void, currentFloor?: number): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const opts = liftOptions(s);
    const body = opts
      .map(o => {
        const isHere = currentFloor !== undefined && o.floor === currentFloor;
        const label =
          o.floor === 0
            ? t('lift_surface')
            : th
              ? `ชั้น ${o.floor}`
              : `Floor ${o.floor}`;
        const feeTxt = isHere
          ? (th ? 'ชั้นปัจจุบัน' : 'Current floor')
          : o.fee
            ? `${o.fee.toLocaleString()} ${th ? 'บาท' : 'THB'}`
            : (th ? 'ฟรี' : 'Free');
        return `<div class="row"><div class="grow"><b>${esc(label)}</b><div class="sub">${esc(feeTxt)}</div></div><button type="button" class="btn small ${o.floor === 0 ? 'mint' : 'gold'}" data-fl="${o.floor}" ${isHere ? 'disabled' : ''}>${o.floor === 0 ? (th ? 'ออกเหมือง' : 'Exit') : (th ? 'ลงลิฟต์' : 'Go')}</button></div>`;
      })
      .join('');
    const p = this.ui.modal({ title: th ? 'ลิฟต์เหมือง' : 'Mine Lift', body });
    p?.querySelectorAll<HTMLButtonElement>('[data-fl]').forEach(btn => {
      btn.addEventListener('click', () => {
        const fl = Number(btn.dataset.fl ?? 1);
        const r = rideLift(s, fl, currentFloor);
        if (!r.ok) {
          this.ui.toast(
            r.reason === 'alreadyHere' ? t('lift_here') : (th ? 'เงินไม่พอหรือยังไม่ได้ปลดล็อก' : 'Locked or insufficient funds'),
            'bad'
          );
          return;
        }
        this.ui.closeModal(true);
        this.act.afterAction();
        onFloor(fl);
      });
    });
  }

  // ---------- Phase 5.2 Deep-Sea Pier Boarding Modal ----------
  openPierModal(): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const boatOwned = hasPrivateBoat(s);
    const fisherOk = canBoardWithFisher(s);
    const tickets = invCount(s, 'boat_ticket');
    const boatIc = itemIconSrc('carp_boat');
    const ticketIc = itemIconSrc('boat_ticket');

    const statusBanner = boatOwned
      ? `<div class="note" style="background:rgba(92,214,130,0.18);border-radius:10px;padding:8px;">${boatIc ? `<img src="${boatIc}" alt="" style="width:24px;height:24px;vertical-align:middle;margin-right:6px;">` : ''}<b>${esc(t('deep_sea.sail_private'))}</b></div>`
      : fisherOk.ok
        ? `<div class="note" style="background:rgba(92,196,240,0.16);border-radius:10px;padding:8px;">${ticketIc ? `<img src="${ticketIc}" alt="" style="width:22px;height:22px;vertical-align:middle;margin-right:6px;">` : ''}<b>${esc(t('deep_sea.sail_charter', { cost: tickets > 0 ? (th ? 'ใช้ตั๋ว 1 ใบ' : '1 ticket') : `${BALANCE.DEEP_SEA.TICKET_PRICE} ฿` }))}</b> · ${esc(t('deep_sea.ticket_owned', { n: String(tickets) }))}</div>`
        : `<div class="note" style="background:rgba(232,102,92,0.16);border-radius:10px;padding:8px;"><b>${esc(t(fisherOk.reason === 'closed_holiday' ? 'deep_sea.fisher_closed_wed' : 'deep_sea.fisher_closed_hours'))}</b><div class="sub">${esc(t('deep_sea.need_boat_tip'))}</div></div>`;

    const cards = ISLAND_IDS.map(id => {
      const def = DEEP_SEA_ISLANDS[id];
      const unlocked = isIslandUnlocked(s, id);
      const prog = islandProgress(s, id);
      const canSail = unlocked && (boatOwned || fisherOk.ok);
      const fishIcons = def.fish
        .map(fid => {
          const got = !!s.collection.discovered[`fish_${fid}`];
          const ic = itemIconSrc(`fish_${fid}`);
          return `<span title="${esc(itemName(`fish_${fid}`))}" style="display:inline-flex;align-items:center;padding:2px;border-radius:6px;background:${got ? 'rgba(92,214,130,0.28)' : 'rgba(60,50,70,0.15)'};opacity:${got ? 1 : 0.48};">${ic ? `<img src="${ic}" alt="" style="width:26px;height:18px;object-fit:contain;">` : '🐟'}</span>`;
        })
        .join(' ');
      const btnLbl = !unlocked
        ? (th ? 'ล็อก' : 'Locked')
        : boatOwned
          ? (th ? 'ออกเรือฟรี' : 'Sail Free')
          : tickets > 0
            ? (th ? 'ใช้ตั๋วออกเรือ' : 'Use Ticket')
            : `${BALANCE.DEEP_SEA.TICKET_PRICE} ฿`;
      return `<div class="row" style="align-items:center;gap:10px;">
        <div class="grow">
          <b>${esc(t(`deep_sea.island_${id}`))}</b>
          <span class="tag ${prog.complete ? 'gold' : ''}" style="margin-left:6px;">${esc(t('deep_sea.progress', { c: String(prog.caught), t: String(prog.total) }))}</span>
          <div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;">${fishIcons}</div>
          ${!unlocked ? `<div class="sub">${esc(t('deep_sea.locked'))}</div>` : ''}
        </div>
        <button type="button" class="btn small ${canSail ? 'gold' : ''}" data-sail="${id}" ${canSail ? '' : 'disabled'}>${esc(btnLbl)}</button>
      </div>`;
    }).join('');

    const p = this.ui.modal({
      title: t('deep_sea.pier_title'),
      body: `${statusBanner}<div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">${cards}</div>`,
      wide: true,
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-sail]').forEach(btn => {
      btn.addEventListener('click', () => {
        const island = btn.dataset.sail as IslandId;
        if (!isIslandUnlocked(s, island)) return;
        // R6A-P1-01 fix: validate stamina & rod status BEFORE charging 500 THB / consuming boat ticket!
        if (s.player.stamina <= 0) {
          this.act.sfx('error');
          this.ui.toast(t('sys.out_of_stamina_sail'), 'bad');
          return;
        }
        if (toolBusy(s, 'rod')) {
          this.act.sfx('error');
          this.ui.toast(t('sys.rod_upgrading'), 'bad');
          return;
        }
        let charter: { usedTicket?: boolean; paid?: number } | undefined;
        if (!boatOwned) {
          const boardChk = canBoardWithFisher(s);
          if (!boardChk.ok) {
            this.ui.toast(t(boardChk.reason === 'closed_holiday' ? 'deep_sea.fisher_closed_wed' : 'deep_sea.fisher_closed_hours'), 'bad');
            return;
          }
          const pay = consumeTicketOrPay(s);
          if (!pay.ok) {
            this.act.sfx('error');
            this.ui.toast(t('no_money'), 'bad');
            return;
          }
          charter = { usedTicket: pay.usedTicket, paid: pay.paid };
          this.act.afterAction();
        }
        this.act.sfx('boat_horn');
        this.ui.closeModal(true);
        this.act.onEnterDeepSea?.(island, boatOwned, charter);
      });
    });
  }
}
