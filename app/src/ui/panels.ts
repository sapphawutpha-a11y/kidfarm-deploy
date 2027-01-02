/* Modular Modal Panel Coordinator (Phase 5.0).
 * Delegates specialized flows to sibling modules:
 *   - HouseModals  (houseModals.ts): sleep confirm, fridge, shipping bin, orchard
 *   - NpcModals    (npcModals.ts):   smith, fish seller, pets, egg fest, contests, spirits, granary, siamsi
 *   - ShopPanels   (shopPanels.ts):  Pha/Rancher shops, Carpenter, Prestige, TV 3-channel menu, Kitchen, Craft, Recipes
 *   - InfoPanels   (infoPanels.ts):  Status, Quests, Compendium, Diary, Guide, Fortune, Calendar, Tools, Menu, Account, Dev
 * Keeps Inventory, Storage Chest, and the unified NPC Hub directly here. */
import {
  BALANCE,
  FORAGE,
  NPCS,
  RECIPES,
  allItems,
  bagCap,
  bagUsed,
  blessAll,
  blessCost,
  buildingStatus,
  carriedChicken,
  chestCap,
  chestPut,
  chestSorted,
  chestTake,
  chickenFestival,
  contestDay,
  craftRing,
  deliverQuest,
  eat,
  endQuarrel,
  fridgeExempt,
  giftNpc,
  giftPha,
  isChickenFestDay,
  isFestivalDay,
  isGiftable,
  isStarred,
  itemSellValue,
  parseDishKey,
  npcHearts,
  propose,
  questHave,
  quickStack,
  sellAll,
  sellAllPreview,
  shipItem,
  talkNpc,
  tellFortune,
  toggleStar,
  unshipItem,
  useCharm,
  useLadder,
  vetVisit,
  type AllNpcId,
  type GameState,
  type LivestockKind,
  type NpcId,
  type PetKind,
} from '../core';
import { itemIconSrc } from '../assets';
import { isThai, itemName, t, tList } from '../i18n';
import { esc } from './dom';
import { HouseModals } from './houseModals';
import { InfoPanels } from './infoPanels';
import { checkHeartEventLine, npcRichChat } from './npcChat';
import { NpcModals } from './npcModals';
import { ShopPanels } from './shopPanels';
import type { UIManager } from './uiManager';

export interface PanelActions {
  getState: () => GameState | null;
  save: (silent?: boolean) => Promise<void>;
  exportSave: () => void;
  importSave: () => void;
  returnToTitle: () => void;
  refreshWorld: () => void;
  sleep: () => void;
  startRace: () => void;
  startArena: () => void;
  enterArrangeMode: (preselectId?: string) => void;
  onToolSelected: (toolIdx: number) => void;
  onCycleSeed: () => void;
  onSelectSeed?: (crop: string) => void;
  getSeedType: () => string;
  getTools: () => readonly string[];
  getToolIdx: () => number;
  setAudio: (music: boolean, sfx: boolean) => void;
  setBatterySaver: (on: boolean) => void;
  isBatterySaver: () => boolean;
  setQualityPref?: (pref: 'auto' | 'high' | 'medium' | 'low' | 'saver') => void;
  getQualityPref?: () => 'auto' | 'high' | 'medium' | 'low' | 'saver';
  getQualityTier?: () => 0 | 1 | 2 | 3;
  setPauseOnBlur: (on: boolean) => void;
  isPauseOnBlur: () => boolean;
  onCloudChanged: () => void;
  onContinueFromTitle: () => Promise<void>;
  getActiveSaveMode?: () => 'local' | 'cloud';
  openSaveManager?: (refreshCloud?: boolean) => Promise<void>;
  getNpcPortrait?: (id: string) => string;
  getCurrentRoom?: () => string;
  isNpcAtWork?: (id: AllNpcId) => boolean;
  openChickenCard?: (id: number) => void;
  openAnimalCard?: (id: string) => void;
  afterAction: () => void;
  sfx?: (name: string) => void;
  onSpiritJobChanged?: (id: number, job: 'none' | 'water' | 'fish') => void;
  onSelectSpiritToThrow?: (id: number) => void;
  onUseBomb?: () => void;
  onUseLadder?: (newFloor: number) => void;
  getMineFloor?: () => number;
  hasBicycle?: () => boolean;
  spawnHeartAtPet?: (pk: PetKind) => void;
  startSprinklerMove?: () => void;
  canPlaceSprinkler?: (tx: number, ty: number) => boolean;
  onEnterContestStage?: (plan: import('../core').ContestStagePlan) => void;
}

export class PanelRenderer {
  public house: HouseModals;
  public npcModals: NpcModals;
  public shops: ShopPanels;
  public info: InfoPanels;

  constructor(private ui: UIManager, private act: PanelActions) {
    this.house = new HouseModals({
      ui,
      getState: () => this.s(),
      afterAction: () => this.act.afterAction(),
      refreshWorld: () => this.act.refreshWorld(),
      sfx: n => this.act.sfx?.(n),
      onSleepConfirm: () => this.act.sleep(),
      getTools: () => this.act.getTools(),
      getToolIdx: () => this.act.getToolIdx(),
      getSeedType: () => this.act.getSeedType(),
      selectTool: i => this.act.onToolSelected(i),
      cycleSeed: () => this.act.onCycleSeed(),
      hasBicycle: () => this.act.hasBicycle?.() ?? false,
      startSprinklerMove: () => this.act.startSprinklerMove?.(),
      canPlaceSprinkler: (tx, ty) => this.act.canPlaceSprinkler?.(tx, ty) ?? true,
    });
    this.npcModals = new NpcModals({
      ui,
      getState: () => this.s(),
      npcAva: id => this.npcAva(id),
      reasonText: r => this.reasonText(r),
      afterAction: () => this.act.afterAction(),
      refreshWorld: () => this.act.refreshWorld(),
      sfx: n => this.act.sfx?.(n),
      spawnHeartAtPet: pk => this.act.spawnHeartAtPet?.(pk),
      onOpenFortune: () => this.openFortune(),
      onEnterContestStage: plan => this.act.onEnterContestStage?.(plan),
    });
    this.shops = new ShopPanels({
      ui,
      getState: () => this.s(),
      reasonText: r => this.reasonText(r),
      afterAction: () => this.act.afterAction(),
      sfx: n => this.act.sfx?.(n),
      enterArrangeMode: preselectId => this.act.enterArrangeMode(preselectId),
      getCurrentRoom: () => this.act.getCurrentRoom?.() ?? 'out',
    });
    this.info = new InfoPanels({
      ui,
      getState: () => this.s(),
      npcAva: id => this.npcAva(id),
      reasonText: r => this.reasonText(r),
      afterAction: () => this.act.afterAction(),
      save: silent => this.act.save(silent),
      exportSave: () => this.act.exportSave(),
      importSave: () => this.act.importSave(),
      returnToTitle: () => this.act.returnToTitle(),
      confirmSleep: () => this.house.confirmSleep(),
      openPrestige: () => this.shops.openPrestige(),
      openCraft: () => this.shops.openCraft(),
      openChickenCard: id => this.act.openChickenCard?.(id),
      openAnimalCard: id => this.act.openAnimalCard?.(id),
      onSpiritJobChanged: (id, job) => this.act.onSpiritJobChanged?.(id, job),
      onSelectSpiritToThrow: id => this.act.onSelectSpiritToThrow?.(id),
      getTools: () => this.act.getTools(),
      getToolIdx: () => this.act.getToolIdx(),
      getSeedType: () => this.act.getSeedType(),
      onToolSelected: i => this.act.onToolSelected(i),
      onCycleSeed: () => this.act.onCycleSeed(),
      onSelectSeed: crop => this.act.onSelectSeed?.(crop),
      setAudio: (m, sfx) => this.act.setAudio(m, sfx),
      setBatterySaver: on => this.act.setBatterySaver(on),
      isBatterySaver: () => this.act.isBatterySaver(),
      setQualityPref: pref => this.act.setQualityPref?.(pref),
      getQualityPref: () => this.act.getQualityPref?.() ?? 'auto',
      getQualityTier: () => this.act.getQualityTier?.() ?? 3,
      setPauseOnBlur: on => this.act.setPauseOnBlur(on),
      isPauseOnBlur: () => this.act.isPauseOnBlur(),
      onCloudChanged: () => this.act.onCloudChanged(),
      onContinueFromTitle: () => this.act.onContinueFromTitle(),
      getActiveSaveMode: () => this.act.getActiveSaveMode?.() ?? 'local',
      openSaveManager: refreshCloud => this.act.openSaveManager?.(refreshCloud) ?? Promise.resolve(),
    });
  }

  private s(): GameState | null {
    return this.act.getState();
  }

  private npcAva(id: string): string {
    return this.act.getNpcPortrait?.(id) || 'assets/portraits/yai_pha.jpg';
  }

  private reasonText(reason?: string): string {
    const s = this.s();
    if (reason === 'starred') return t('starred_blocked');
    if (reason === 'badAmount') return t('bad_amount');
    if (reason === 'bagFull') return t('p423.bag_full');
    if (reason === 'chestFull') return s ? t('p43.chest_full', { n: chestCap(s) }) : t('p423.chest_full');
    if (reason === 'medMax') return t('p423.med_max', { n: BALANCE.MEDICINE_MAX });
    if (reason === 'barnFull') return t('p4.barn_full', { cap: s?.ranch.cap ?? BALANCE.RANCH.BARN_CAP });
    if (reason === 'siloFull') return t('p4.silo_full');
    if (reason === 'feedSiloFull') return isThai() ? `ถังอาหารไก่เต็มแล้ว (สูงสุด ${BALANCE.FEED_SILO_MAX})` : `Chicken feed silo is full (max ${BALANCE.FEED_SILO_MAX})`;
    const th = isThai();
    const direct: Record<string, [string, string]> = {
      bottom: ['ถึงชั้นล่างสุดของเหมืองแล้ว (ชั้น 20)', 'Already at the bottom floor (Floor 20)'],
      noSpirits: ['ยังไม่มีภูติข้าวในทีม', 'No rice spirits yet'],
      rice: ['ข้าวในยุ้งฉางไม่พอ', 'Not enough rice in granary'],
      full: ['พลังงานและความสุขเต็มแล้ว', 'Already at full energy & happiness'],
      young: ['ยังโตไม่เต็มวัย', 'Not fully grown yet'],
      elder: ['สัตว์วัยชราไม่สามารถผสมพันธุ์ได้', 'Elder animals cannot breed'],
      sick: ['สัตว์กำลังป่วย ต้องป้อนยาก่อน', 'Animal is sick, give medicine first'],
      notFood: ['อาหารชนิดนี้ภูติไม่กิน', 'Spirit cannot eat this item'],
      gone: ['รายการนี้ไม่อยู่แล้ว', 'Item is no longer available'],
      notFav: ['ภูติไม่ได้ชอบสิ่งนี้เป็นพิเศษ', 'Not a favorite item'],
      none: ['ไม่พบไอเทมหรือเป้าหมาย', 'Item or target not found'],
      job: ['ประเภทงานไม่ถูกต้อง', 'Invalid job type'],
      fishBerry: ['งานตกปลาใช้ได้เฉพาะภูติข้าวไรซ์เบอร์รี', 'Only Riceberry spirits can auto-fish'],
      missing: ['ไม่พบภูติในลำดับ', 'Spirit not found in order'],
      edge: ['อยู่ตำแหน่งสุดขอบแล้ว', 'Already at the edge'],
      notQuarrel: ['ภูติไม่ได้กำลังทะเลาะกัน', 'Spirits are not quarreling'],
      noKit: ['ต้องมีชุดผสมพันธุ์ก่อน', 'Need a breeding kit first'],
      notToday: ['วันนี้ไม่ใช่วันจัดกิจกรรม', 'Not an event day today'],
      pregnant: ['กำลังตั้งท้องอยู่แล้ว', 'Already pregnant'],
      hearts: ['หัวใจยังไม่ถึงเกณฑ์', 'Not enough hearts yet'],
    };
    if (reason && direct[reason]) return th ? direct[reason][0] : direct[reason][1];
    const map: Record<string, string> = {
      tired: 'tired',
      money: 'money_short',
      coopFull: 'coop_full',
      noMedicine: 'no_medicine',
      ore: 'need_ore',
      max: 'max_lv',
      already: 'already_today',
      today: 'p42.ladder_err.today',
      clean: 'already_clean',
    };
    return t(map[reason ?? ''] ?? 'cant_here');
  }

  // ---------- Delegated Shop & Info Panel Entrypoints ----------
  openShop(kind: 'pha' | 'rancher' | 'clinic'): void { this.shops.openShop(kind); }
  openCarpenter(): void { this.shops.openCarpenter(); }
  openPrestige(): void { this.shops.openPrestige(); }
  openTvMenu(): void { this.shops.openTvMenu(); }
  openTvWeather(): void { this.shops.openTvWeather(); }
  openTvShop(): void { this.shops.openTvShop(); }
  openKitchen(): void { this.shops.openKitchen(); }
  openCraft(): void { this.shops.openCraft(); }
  openRecipeShop(): void { this.shops.openRecipeShop(); }

  openStatus(tab: 'people' | 'animals' | 'spirits' = 'people'): void { this.info.openStatus(tab); }
  openQuests(): void { this.info.openQuests(); }
  openCompendium(tabId?: string, selectedKey?: string): void { this.info.openCompendium(tabId, selectedKey); }
  openDiary(): void { this.info.openDiary(); }
  openGuide(initialTab = 'controls', initialQuery = ''): void { this.info.openGuide(initialTab, initialQuery); }
  openFortune(): void { this.info.openFortune(); }
  openCalendar(): void { this.info.openCalendar(); }
  openToolsPanel(initialTab: 'act' | 'slot' = 'act'): void { this.info.openToolsPanel(initialTab); }
  openMenu(): void { this.info.openMenu(); }
  openAccount(mode?: 'login' | 'register'): void { this.info.openAccount(mode); }
  openDevConsole(): void { this.info.openDevConsole(); }

  // ---------- Inventory & Storage Chest ----------
  openInventory(): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const used = bagUsed(s);
    const cap = bagCap(s);
    const items = allItems(s);
    const pct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));

    const lvNames = tList('tool_lv');
    const toolsChips = (['hoe', 'can', 'rod', 'hammer'] as const)
      .map(tl => {
        const ic = itemIconSrc(`tool_${tl}`);
        return `<span class="chip">${ic ? `<img src="${ic}" alt="">` : ''}${esc(t(`tools.${tl}`))} · ${esc(lvNames[s.tools[tl] ?? 0] ?? '')}</span>`;
      })
      .join('');
    const body = `
      <div class="bagbar"><i style="width:${pct}%"></i><b>${th ? 'กระเป๋า' : 'Bag'} ${used}/${cap}</b></div>
      <div class="st45-tools">${toolsChips}</div>
      ${
        Object.keys(s.p34.equip).length
          ? `<div class="equip34">${Object.entries(s.p34.equip).filter(([, d]) => (d ?? 0) > 0).map(([k, d]) => `<span class="chip">${esc(itemName(k))} · ${d}d</span>`).join('')}</div>`
          : ''
      }
      <div class="btnrow">
        <button type="button" class="btn small mint" id="invQuick">${th ? 'เก็บเข้าคลังซ้ำอัตโนมัติ' : 'Quick Stack'}</button>
        <button type="button" class="btn small gold" id="invSellAll">${th ? 'ขายทั้งหมด (เว้น ★)' : 'Sell All (keep ★)'}</button>
        ${(s.inv.ladder ?? 0) > 0 && (this.act.getCurrentRoom?.() === 'mine') ? `<button type="button" class="btn small sky" id="invLadder">${th ? 'ใช้บันได (-3 ชั้น)' : 'Use Ladder (-3F)'}</button>` : ''}
        ${(s.inv.bomb ?? 0) > 0 && (this.act.getCurrentRoom?.() === 'mine') ? `<button type="button" class="btn small danger" id="invBomb">${th ? 'วางระเบิด (5×5)' : 'Use Bomb (5×5)'}</button>` : ''}
      </div>
      ${
        items.length
          ? items
              .map(([k, n]) => {
                const st = isStarred(s, k);
                const val = itemSellValue(k);
                const ic = itemIconSrc(k);
                const canEat = k.startsWith('dish_') || k.startsWith('forage_');
                const canCharm = k.startsWith('charm_');
                const dishStam = k.startsWith('dish_')
                  ? (() => {
                      const pd = parseDishKey(k);
                      if (!pd || !RECIPES[pd.id]) return 0;
                      const mult =
                        pd.tier === 'SS'
                          ? BALANCE.GOURMET.MASTERWORK_STAMINA_MULT
                          : pd.tier === 'S'
                            ? BALANCE.GOURMET.STAMINA_MULT
                            : 1;
                      const fountainMult = s.p50?.prestige?.prestige_fountain ? 1 + BALANCE.PRESTIGE_BONUS.FOUNTAIN_STAMINA_MULT : 1;
                      return Math.round(RECIPES[pd.id].stamina * mult * fountainMult);
                    })()
                  : k.startsWith('forage_')
                    ? (() => {
                        const base = (FORAGE as Record<string, { stamina?: number }>)[k.slice(7)]?.stamina ?? 0;
                        const fountainMult = s.p50?.prestige?.prestige_fountain ? 1 + BALANCE.PRESTIGE_BONUS.FOUNTAIN_STAMINA_MULT : 1;
                        return Math.round(base * fountainMult);
                      })()
                    : 0;
                const subParts = [
                  val > 0 ? `${val.toLocaleString()} ${th ? 'บาท' : 'THB'}` : '',
                  dishStam > 0 ? `+${dishStam} ${th ? 'พลัง' : 'EN'}` : '',
                ].filter(Boolean).join(' · ');
                return `<div class="row${st ? ' starred' : ''}">
                  <button type="button" class="star${st ? ' on' : ''}" data-star="${esc(k)}" title="${th ? 'ล็อกดาว' : 'Lock star'}">★</button>
                  ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
                  <div class="grow"><b>${esc(itemName(k))}</b> ×${n}${subParts ? `<div class="sub">${esc(subParts)}</div>` : ''}</div>
                  ${canEat ? `<button type="button" class="btn small mint" data-eat="${esc(k)}">${th ? 'กิน' : 'Eat'}</button>` : ''}
                  ${canCharm ? `<button type="button" class="btn small gold" data-charm="${esc(k)}">${th ? 'ใช้' : 'Use'}</button>` : ''}
                  ${val > 0 ? `<button type="button" class="btn small sky" data-ship="${esc(k)}" ${st ? 'disabled' : ''}>${th ? 'ส่งขาย' : 'Ship'}</button>` : ''}
                </div>`;
              })
              .join('')
          : `<div class="empty">${th ? 'กระเป๋าว่าง' : 'Bag is empty'}</div>`
      }
      ${
        Object.keys(s.ship).length
          ? `<h3 class="book-h">${th ? 'ลังส่งของคืนนี้' : 'Shipping Bin'}</h3>` +
            Object.entries(s.ship)
              .map(([k, n]) => {
                const ic = itemIconSrc(k);
                return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow">${esc(itemName(k))} ×${n}</div><button type="button" class="btn small" data-unship="${esc(k)}">${th ? 'นำคืน' : 'Undo'}</button></div>`;
              })
              .join('')
          : ''
      }
    `;

    const p = this.ui.modal({ title: t('hub.bag'), body, wide: true });
    if (!p) return;
    p.querySelector('#invQuick')?.addEventListener('click', () => {
      const m = quickStack(s);
      this.ui.toast(th ? `ย้ายเข้าคลัง ${m} รายการ` : `Stacked ${m} stacks`, m ? 'good' : '');
      this.openInventory();
    });
    p.querySelector('#invLadder')?.addEventListener('click', () => {
      const curF = this.act.getMineFloor?.() ?? 1;
      const r = useLadder(s, curF);
      if (r.ok) {
        this.ui.closeModal();
        // R5-A01-02 fix: read r.to (clamped to Lift Checkpoint!) before r.floor
        this.act.onUseLadder?.(Number(r.to ?? r.floor ?? curF + 3));
        this.act.afterAction();
      } else {
        this.ui.toast(this.reasonText(r.reason), 'bad');
      }
    });
    p.querySelector('#invBomb')?.addEventListener('click', () => {
      this.ui.closeModal();
      this.act.onUseBomb?.();
    });
    p.querySelector('#invSellAll')?.addEventListener('click', () => {
      const prev = sellAllPreview(s);
      if (!prev.length) { this.ui.toast(th ? 'ไม่มีของให้ขาย' : 'Nothing to sell'); return; }
      const r = sellAll(s);
      this.ui.toast(th ? `ส่งขาย ${r.n} ชิ้น (${r.value.toLocaleString()} บาท)` : `Shipped ${r.n} (${r.value.toLocaleString()} THB)`, 'good');
      this.act.afterAction();
      this.openInventory();
    });
    p.querySelectorAll<HTMLButtonElement>('[data-star]').forEach(b =>
      b.addEventListener('click', () => { toggleStar(s, b.dataset.star!); this.openInventory(); })
    );
    p.querySelectorAll<HTMLButtonElement>('[data-eat]').forEach(b =>
      b.addEventListener('click', () => {
        const r = eat(s, b.dataset.eat!);
        if (r.ok) {
          this.ui.toast(`+${r.gain} ${th ? 'พลัง' : 'stamina'}`, 'good');
          if (r.replacedBuff && r.buff) {
            this.ui.toast(
              t('food_buff_replaced', {
                prev: t(`buff.${String(r.replacedBuff)}`),
                next: t(`buff.${String(r.buff)}`),
              })
            );
          }
        } else {
          this.ui.toast(this.reasonText(r.reason), 'bad');
        }
        this.act.afterAction();
        this.openInventory();
      })
    );
    p.querySelectorAll<HTMLButtonElement>('[data-charm]').forEach(b =>
      b.addEventListener('click', () => {
        const r = useCharm(s, b.dataset.charm!);
        this.ui.toast(r.ok ? (th ? 'เปิดใช้เครื่องรางแล้ว!' : 'Charm activated!') : this.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.act.afterAction();
        this.openInventory();
      })
    );
    p.querySelectorAll<HTMLButtonElement>('[data-ship]').forEach(b =>
      b.addEventListener('click', () => {
        const k = b.dataset.ship!;
        const ok = shipItem(s, k, 1);
        this.ui.toast(ok ? `${itemName(k)} → ${th ? 'ลังส่งของ' : 'Ship'}` : this.reasonText(isStarred(s, k) ? 'starred' : 'cant'), ok ? 'good' : 'bad');
        this.act.afterAction();
        this.openInventory();
      })
    );
    p.querySelectorAll<HTMLButtonElement>('[data-unship]').forEach(b =>
      b.addEventListener('click', () => {
        const ok = unshipItem(s, b.dataset.unship!, 1);
        this.ui.toast(ok ? (th ? 'นำกลับเข้ากระเป๋าแล้ว' : 'Returned to bag') : this.reasonText('bagFull'), ok ? '' : 'bad');
        this.act.afterAction();
        this.openInventory();
      })
    );
  }

  openChest(tab: 'put' | 'take' = 'put'): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const chestItems = chestSorted(s);
    const bagItems = allItems(s).filter(([k]) => !fridgeExempt(s, k));
    const activeTab: 'put' | 'take' = tab === 'take' && !chestItems.length && bagItems.length ? 'put' : tab;
    const listHtml =
      activeTab === 'put'
        ? bagItems.length
          ? bagItems
              .map(([k, n]) => {
                const ic = itemIconSrc(k);
                return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(k))}</b> ×${n}</div>
                  <button type="button" class="btn small sky" data-put="${esc(k)}" data-n="1">${th ? 'เก็บ 1' : 'Store 1'}</button>
                  ${n > 1 ? `<button type="button" class="btn small mint" data-put="${esc(k)}" data-n="${n}">${th ? 'ทั้งหมด' : 'All'}</button>` : ''}</div>`;
              })
              .join('')
          : `<div class="empty">${th ? 'ไม่มีของในกระเป๋าที่เก็บเข้าคลังได้' : 'No storable items in bag'}</div>`
        : chestItems.length
          ? chestItems
              .map(([k, n]) => {
                const ic = itemIconSrc(k);
                return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(k))}</b> ×${n}</div>
                  <button type="button" class="btn small mint" data-take="${esc(k)}" data-n="1">${th ? 'หยิบ 1' : 'Take 1'}</button>
                  ${n > 1 ? `<button type="button" class="btn small sky" data-take="${esc(k)}" data-n="${n}">${th ? 'ทั้งหมด' : 'All'}</button>` : ''}</div>`;
              })
              .join('')
          : `<div class="empty">${th ? 'คลังยังว่างอยู่' : 'Chest is empty'}</div>`;

    const body = `
      <div class="chest-tabs">
        <button type="button" class="btn small ${activeTab === 'put' ? 'sky' : ''}" data-ctab="put">
          ${th ? 'เก็บของเข้าคลัง' : 'Store to Chest'} (${bagUsed(s)}/${bagCap(s)})
        </button>
        <button type="button" class="btn small ${activeTab === 'take' ? 'mint' : ''}" data-ctab="take">
          ${th ? 'หยิบของจากคลัง' : 'Take from Chest'} (${chestItems.length}/${chestCap(s)})
        </button>
      </div>
      <p class="note">${esc(
        activeTab === 'put'
          ? (th ? 'เลือกของในกระเป๋าเพื่อฝากเก็บในตู้ (ประหยัดช่องกระเป๋า)' : 'Select items from your bag to store in the chest.')
          : (th ? 'เลือกของในตู้เก็บของเพื่อหยิบกลับมาใส่กระเป๋า' : 'Select stored items to take back into your bag.')
      )}</p>
      ${listHtml}
    `;
    const p = this.ui.modal({ title: th ? 'ตู้เก็บของ' : 'Storage Chest', body, wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-ctab]').forEach(b =>
      b.addEventListener('click', () => this.openChest((b.dataset.ctab as 'put' | 'take') || 'put'))
    );
    p?.querySelectorAll<HTMLButtonElement>('[data-take]').forEach(b =>
      b.addEventListener('click', () => {
        const k = b.dataset.take!;
        const qty = Math.max(1, Number(b.dataset.n ?? 1));
        const r = chestTake(s, k, qty);
        if (!r.ok) this.ui.toast(this.reasonText(r.reason), 'bad');
        else this.ui.toast(`${th ? 'หยิบ' : 'Took'} ${itemName(k)} ×${qty}`, 'good', itemIconSrc(k));
        this.act.afterAction();
        this.openChest('take');
      })
    );
    p?.querySelectorAll<HTMLButtonElement>('[data-put]').forEach(b =>
      b.addEventListener('click', () => {
        const k = b.dataset.put!;
        const qty = Math.max(1, Number(b.dataset.n ?? 1));
        const r = chestPut(s, k, qty);
        if (!r.ok) this.ui.toast(this.reasonText(r.reason), 'bad');
        else this.ui.toast(`${th ? 'เก็บเข้าคลัง' : 'Stored'} ${itemName(k)} ×${qty}`, 'good', itemIconSrc(k));
        this.act.afterAction();
        this.openChest('put');
      })
    );
  }

  // ---------- Unified NPC Interaction Hub (no confusing Shop & Chat tab bar) ----------
  openNpc(id: AllNpcId): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    const NPC_ROOM: Partial<Record<AllNpcId, string>> = {
      pha: 'shop',
      vet: 'clinic',
      smith: 'smithy',
      cook: 'restaurant',
      teller: 'tent',
      fisher: 'hut',
      rancher: 'rancher',
      carpenter: 'carpenter',
    };
    const npcRoom = NPC_ROOM[id];
    const st = npcRoom ? buildingStatus(s, npcRoom) : { open: true, state: 'open' as const, npcId: null, openH: 8, closeH: 18, holiday: -1 };
    const inOwnShop = !npcRoom || !this.act.getCurrentRoom || this.act.getCurrentRoom() === npcRoom;
    const atWork = !this.act.isNpcAtWork || this.act.isNpcAtWork(id);
    // R5-A08-01 fix: allow carpenter shop/progress menu when working on-site outdoors!
    const carpOnSite = id === 'carpenter' && st.open && atWork;
    const working = id === 'phosop' || carpOnSite || (id !== 'courier' && !!npcRoom && st.open && atWork && inOwnShop);

    const n = s.npc[id] ?? { aff: 0, talkedToday: false, giftedToday: false, events: [] };
    const hNow = npcHearts(s, id);
    const name = t(`npc.${id}`);
    const greetLine = npcRichChat(id, 'greet', s, hNow);
    const say = (lines: string[]) => this.ui.dialog(lines, { portrait: this.npcAva(id), name });

    const svcBtns: string[] = [];
    // R5-A03-01 fix: Egg Festival (Fall 20) & Chicken Festival (Summer 14) work BOTH in shop AND outdoors!
    if (id === 'pha') {
      if (working) {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="svc">${esc(t('shop'))}</button>`);
      }
      if (isFestivalDay(s)) {
        svcBtns.push(`<button type="button" class="btn mint npc-svc-btn" data-a="fest">${esc(t('p42.fest_egg'))}</button>`);
      }
      if (isChickenFestDay(s)) {
        svcBtns.push(`<button type="button" class="btn gold npc-svc-btn" data-a="cfest">${esc(t('p42.fest_chicken'))}</button>`);
      }
    } else if (id === 'rancher') {
      if (working) {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="svc">${esc(t('p419.svc_rancher'))}</button>`);
      }
      if (contestDay(s, 'cow') || contestDay(s, 'sheep')) {
        svcBtns.push(`<button type="button" class="btn gold npc-svc-btn" data-a="contest">${esc(t('p42.contest_btn'))}</button>`);
      }
    } else if (working) {
      if (id === 'carpenter') {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="svc">${esc(t('p419.svc_carpenter'))}</button>`);
      } else if (id === 'vet') {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="clinicShop">${esc(t('svc_clinic_shop'))}</button>`);
        svcBtns.push(`<button type="button" class="btn sky npc-svc-btn" data-a="svc">${esc(t('svc_vet', { price: BALANCE.VET_PRICE }))}</button>`);
        svcBtns.push(`<button type="button" class="btn mint npc-svc-btn" data-a="pets">${esc(t('pets.btn'))}</button>`);
      } else if (id === 'cook') {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="svc">${esc(t('svc_cook'))}</button>`);
      } else if (id === 'smith') {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="svc">${esc(t('svc_smith'))}</button>`);
        svcBtns.push(`<button type="button" class="btn gold npc-svc-btn" data-a="ring">${esc(t('svc_ring', { g: BALANCE.RING_GOLD, m: BALANCE.RING_MONEY.toLocaleString() }))}</button>`);
      } else if (id === 'fisher') {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="svc">${esc(t('svc_fisher'))}</button>`);
      } else if (id === 'teller') {
        svcBtns.push(`<button type="button" class="btn pink npc-svc-btn" data-a="svc">${esc(t('svc_teller', { price: BALANCE.FORTUNE_PRICE }))}</button>`);
      } else if (id === 'phosop') {
        svcBtns.push(`<button type="button" class="btn gold npc-svc-btn" data-a="blessAll">${esc(t('svc_phosop'))}</button>`);
        svcBtns.push(`<button type="button" class="btn mint npc-svc-btn" data-a="siamsi">${th ? 'เซียมซี' : 'Siamsi'}</button>`);
      }
    }

    const wds = tList('weekday');
    const hol = st.holiday ?? -1;
    const holTxt = hol >= 0 ? t('npc_holiday_fmt', { wd: wds[hol] ?? '' }) : t('npc_shop_daily');
    const openStr = `${String(st.openH || 9).padStart(2, '0')}:00`;
    const closeStr = `${String(st.closeH || 17).padStart(2, '0')}:00`;
    let svcSection = '';
    if (id === 'courier') {
      svcSection = `<div class="npc-primary-box"><p class="npc-closed-note">${esc(t('p419.courier_note'))}</p></div>`;
    } else if (svcBtns.length) {
      svcSection = `<div class="npc-primary-box" id="npcSvcZone">${svcBtns.join('')}</div>`;
    } else if (st.state === 'festival') {
      svcSection = `<div class="npc-primary-box" id="npcSvcZone"><p class="npc-closed-note">${esc(t('npc_festival_closed_hint'))}</p></div>`;
    } else if (!inOwnShop && st.open) {
      svcSection = `<div class="npc-primary-box" id="npcSvcZone"><p class="npc-closed-note">${esc(th ? `คุยได้ตามปกติ หากต้องการซื้อของหรือใช้บริการ กรุณาไปที่ร้าน (${openStr}–${closeStr} น.)` : `You can chat here. Visit their shop (${openStr}–${closeStr}) to buy or use services.`)}</p></div>`;
    } else {
      svcSection = `<div class="npc-primary-box" id="npcSvcZone"><p class="npc-closed-note">${esc(t('npc_closed_hint', { open: openStr, close: closeStr, hol: holTxt }))}</p></div>`;
    }

    const activeQuests = (s.p3?.quests ?? []).filter(x => x.npc === id && !x.done);
    const questHtml = activeQuests.length
      ? `<div class="npc-quest-list">${activeQuests
          .map(q => {
            const catLbl = t(`quest.cat.${q.cat}`);
            const qName = catLbl !== `quest.cat.${q.cat}` ? catLbl : (itemName(q.cat) !== `items.${q.cat}` ? itemName(q.cat) : q.cat);
            const qIc = itemIconSrc(q.cat) || itemIconSrc('coin');
            const have = questHave(s, q);
            const ready = have >= q.qty;
            return `<div class="npc-quest-card${ready ? ' ready' : ''}">
              ${qIc ? `<img class="ic" src="${qIc}" alt="">` : ''}
              <div class="grow">
                <b>${esc(qName)} ×${q.qty}</b>
                <div class="sub">${th ? 'มี' : 'Have'} ${have}/${q.qty} · +${q.money.toLocaleString()} ${unit}</div>
              </div>
              <button type="button" class="btn small ${ready ? 'mint' : ''}" data-q="${esc(String(q.id))}">${esc(t('quest.give'))}</button>
            </div>`;
          })
          .join('')}</div>`
      : '';

    const npcDef = id === 'pha' ? null : NPCS[id as NpcId];
    const ringStarred = isStarred(s, 'ring');
    const proposeHtml =
      npcDef?.marry && !s.spouse && !s.wedding && (s.inv.ring ?? 0) > 0
        ? `<button type="button" class="btn gold npc-svc-btn" data-a="propose"${ringStarred ? ` disabled title="${esc(t('starred_blocked'))}"` : ''}>${itemIconSrc('ring') ? `<img class="btn-ic" src="${itemIconSrc('ring')}" alt="">` : ''}${esc(t('propose'))}${ringStarred ? ` (${th ? 'ล็อกดาว' : 'Starred'})` : ''}</button>`
        : '';

    const giftCount = Object.entries(s.inv)
      .concat(Object.entries(s.eggs).map(([ek, qty]) => [`egg:${ek}`, qty] as [string, number]))
      .filter(([k, qty]) => qty > 0 && isGiftable(k) && !isStarred(s, k)).length;
    const giftBtnLbl = `${th ? 'มอบของขวัญ' : 'Gift'}${n.giftedToday ? ' ✓' : giftCount ? ` (${giftCount})` : ''}`;

    const spouseTag = s.spouse === id ? `<span class="tag gold">${esc(t('spouse'))}</span>` : '';
    const discNote =
      (id === 'pha' || id === 'rancher' || id === 'carpenter' || id === 'vet') && hNow >= BALANCE.NPC_DISCOUNT_HEARTS
        ? ` <span class="tag gold">${esc(th ? 'ลด 10%' : '-10%')}</span>`
        : '';

    const body = `
      <div class="npc-head">
        <img src="${esc(this.npcAva(id))}" alt="">
        <div class="grow">
          <div class="npc-role-row"><b>${esc(t(`role.${id}`))}</b>${spouseTag}${discNote}</div>
          ${this.ui.heartsHTML(n.aff)}
          <div class="npc-quote-inline">“${esc(greetLine)}”</div>
        </div>
      </div>
      ${svcSection}
      ${questHtml}
      ${proposeHtml}
      <div class="npc-talk-bar" id="npcTalkZone">
        <button type="button" class="btn sky" data-a="talk">${esc(t('npc_btn_talk', { name }))}${n.talkedToday ? ' ✓' : ''}</button>
        <button type="button" class="btn" data-a="tip">${esc(th ? 'เคล็ดลับอาชีพ' : 'Job Tip')}</button>
        <button type="button" class="btn" data-a="personal">${esc(th ? 'เรื่องส่วนตัว' : 'Personal')}</button>
        <button type="button" class="btn gold" data-a="gift">${esc(giftBtnLbl)}</button>
      </div>
    `;
    const p = this.ui.modal({ title: name, body });
    if (!p) return;

    p.querySelectorAll<HTMLButtonElement>('[data-q]').forEach(b =>
      b.addEventListener('click', () => {
        const qid = Number(b.dataset.q);
        const res = deliverQuest(s, qid);
        this.ui.closeModal();
        if (!res.ok) {
          const q = (s.p3?.quests ?? []).find(x => x.id === qid);
          this.ui.toast(t('quest.missing', { n: Number(res.have ?? 0), qty: Number(q?.qty ?? 1) }), 'bad');
          return;
        }
        this.act.sfx?.('coin');
        say([t('quest.ok', { npc: name, money: (res.money ?? 0).toLocaleString() })]);
        this.act.afterAction();
      })
    );

    p.querySelectorAll<HTMLButtonElement>('[data-a]').forEach(b =>
      b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'talk') {
          const r = talkNpc(s, id);
          const ev = r.event ? checkHeartEventLine(id, s, r.event) : null;
          this.ui.closeModal();
          if (ev) { this.act.sfx?.('hatch'); say(ev); }
          else say([npcRichChat(id, 'talk', s, npcHearts(s, id))]);
          const gainParts: string[] = [];
          if (r.first) {
            const talkGain = s.p50?.prestige?.prestige_festival ? Math.round(10 * (1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT)) : 10;
            gainParts.push(`+${talkGain} ♥`);
          }
          if (r.eventBonus > 0) gainParts.push(`+${r.eventBonus} ♥`);
          if (gainParts.length) this.ui.toast(gainParts.join(' · '), 'good');
          if (r.learned.length) {
            const names = r.learned.map(rid => itemName(`dish_${rid}`)).join(', ');
            this.ui.toast(th ? `ได้สูตรใหม่จากมะปราง: ${names}!` : `Learned recipe(s): ${names}!`, 'good');
          }
          this.act.afterAction();
        } else if (a === 'tip') {
          this.ui.closeModal();
          say([npcRichChat(id, 'tip', s, hNow)]);
        } else if (a === 'personal') {
          this.ui.closeModal();
          say([npcRichChat(id, 'personal', s, hNow)]);
        } else if (a === 'gift') {
          this.openNpcGift(id);
        } else if (a === 'clinicShop') {
          if (!working) return;
          this.openShop('clinic');
        } else if (a === 'propose') {
          const r = propose(s, id as NpcId);
          this.ui.closeModal();
          if (r.ok) {
            this.act.sfx?.('win');
            say([t('propose_ok')]);
          } else {
            this.act.sfx?.('error');
            const msg =
              r.reason === 'starred'
                ? t('starred_blocked')
                : t(r.reason === 'notYet' ? 'propose_not_yet' : r.reason === 'married' ? 'married_already' : 'propose_no_ring');
            this.ui.toast(msg, 'bad');
          }
          this.act.afterAction();
        } else if (a === 'svc') {
          if (!working) return;
          if (id === 'pha') this.openShop('pha');
          else if (id === 'rancher') this.openShop('rancher');
          else if (id === 'carpenter') this.openCarpenter();
          else if (id === 'cook') this.openRecipeShop();
          else if (id === 'vet') {
            const r = vetVisit(s);
            if (r.ok) this.act.sfx?.('hatch');
            this.ui.toast(r.ok ? (th ? 'รักษาสัตว์ทั้งหมดแล้ว!' : 'All animals healed!') : this.reasonText(r.reason), r.ok ? 'good' : 'bad');
            this.act.afterAction();
          } else if (id === 'smith') {
            this.npcModals.openSmithShop();
          } else if (id === 'fisher') {
            this.npcModals.openFishSeller();
          } else if (id === 'teller') {
            const r = tellFortune(s);
            if (r.ok) this.openFortune();
            else this.ui.toast(this.reasonText(r.reason), 'bad');
            this.act.afterAction();
          }
        } else if (a === 'pets') {
          this.npcModals.openPetShop();
        } else if (a === 'ring') {
          const r = craftRing(s);
          this.act.sfx?.(r.ok ? 'win' : 'error');
          this.ui.toast(r.ok ? t('ring_ok') : this.reasonText(r.reason), r.ok ? 'good' : 'bad', itemIconSrc('ring'));
          this.act.afterAction();
        } else if (a === 'fest') {
          this.npcModals.openEggFestival();
        } else if (a === 'cfest') {
          if (!carriedChicken(s)) {
            this.ui.closeModal();
            this.ui.toast(
              th ? 'อุ้มไก่โตเต็มวัยมาคุยกับยายผาเพื่อส่งประกวดไก่นะ!' : 'Carry an adult chicken and talk to Grandma Pha to enter!',
              'bad'
            );
            return;
          }
          const r = chickenFestival(s);
          this.ui.closeModal();
          if (!r.ok) {
            this.ui.toast(this.reasonText(r.reason), 'bad');
          } else if (r.win) {
            this.act.sfx?.('win');
            const wonPrize = Number(r.prize ?? BALANCE.CHICKEN_FEST_PRIZE).toLocaleString();
            say([th ? `${String(r.name)} ชนะเลิศประกวดไก่! ได้รับรางวัล ${wonPrize} บาท!` : `${String(r.name)} won the Chicken Festival! +${wonPrize} THB!`]);
          } else {
            say([th ? `${String(r.name)} ยังไม่ชนะ (${String(r.hearts ?? 0)} หัวใจ) วันนี้ลองพาตัวอื่นมาแข่งใหม่ได้นะ!` : `${String(r.name)} did not win (${String(r.hearts ?? 0)} hearts). You can try another chicken today!`]);
          }
          this.act.afterAction();
        } else if (a === 'contest') {
          const k: LivestockKind = contestDay(s, 'cow') ? 'cow' : 'sheep';
          this.npcModals.openLivestockContest(k);
        } else if (a === 'blessAll') {
          const c = blessCost(s);
          const r = blessAll(s);
          if (r.ok) {
            if (!c.free) endQuarrel(s);
            this.act.sfx?.('hatch');
          }
          this.ui.toast(r.ok ? (c.free ? (th ? 'ขอพรฟรีแล้ว! พลังภูติเต็ม' : 'Free blessing! Sprites rested') : (th ? 'ภูติพลังเต็มแล้ว! (หายงอน)' : 'Sprites rested! (Quarrel cleared)')) : this.reasonText(r.reason), r.ok ? 'good' : 'bad');
          this.act.afterAction();
        } else if (a === 'siamsi') {
          this.npcModals.openSiamsi();
        }
      })
    );
  }

  openNpcGift(id: AllNpcId): void {
    const s = this.s();
    if (!s) return;
    const th = isThai();
    const n = s.npc[id] ?? { aff: 0, talkedToday: false, giftedToday: false, events: [] };
    const name = t(`npc.${id}`);
    const say = (lines: string[]) => this.ui.dialog(lines, { portrait: this.npcAva(id), name });
    const giftItems = Object.entries(s.inv)
      .concat(Object.entries(s.eggs).map(([ek, qty]) => [`egg:${ek}`, qty] as [string, number]))
      .filter(([k, qty]) => qty > 0 && isGiftable(k) && !isStarred(s, k));
    const listHtml = n.giftedToday
      ? `<div class="npc-gift-done">${th ? 'มอบของขวัญให้วันนี้แล้ว พรุ่งนี้ค่อยนำมาฝากใหม่นะ' : 'Already gifted today. Come back tomorrow!'}</div>`
      : giftItems.length
        ? `<div class="npc-gift-list" id="npcGiftList">${giftItems
            .map(([k, qty]) => {
              const ic = itemIconSrc(k);
              return `<div class="row">
                ${ic ? `<img class="ic" src="${ic}" alt="">` : '<span class="ic-ph"></span>'}
                <div class="grow"><b>${esc(itemName(k))}</b> <span class="sub">×${qty}</span></div>
                <button type="button" class="btn small pink" data-gift="${esc(k)}">${th ? 'ให้' : 'Give'}</button>
              </div>`;
            })
            .join('')}</div>`
        : `<div class="empty">${th ? 'ไม่มีของที่มอบได้ในกระเป๋า (ไอเทมที่ติดดาว ★ จะถูกซ่อนไว้)' : 'No giftable items in bag (★ starred items are protected)'}</div>`;
    const body = `
      <div class="npc-head">
        <img src="${esc(this.npcAva(id))}" alt="">
        <div class="grow">
          <b>${esc(name)}</b>
          ${this.ui.heartsHTML(n.aff)}
        </div>
      </div>
      <div id="npcGiftZone" style="margin-top:8px;">${listHtml}</div>
      <div class="btnrow" style="margin-top:10px;"><button type="button" class="btn small" id="giftBack">${th ? '← กลับ' : '← Back'}</button></div>
    `;
    const p = this.ui.modal({ title: `${th ? 'มอบของขวัญให้' : 'Gift'} ${name}`, body, preserveScroll: true });
    if (!p) return;
    p.querySelector('#giftBack')?.addEventListener('click', () => this.openNpc(id));
    p.querySelectorAll<HTMLButtonElement>('[data-gift]').forEach(b =>
      b.addEventListener('click', () => {
        const k = b.dataset.gift!;
        const r = id === 'pha' && k.startsWith('egg:') ? giftPha(s, k.slice(4)) : giftNpc(s, id, k);
        this.ui.closeModal();
        if (r.ok) {
          this.act.sfx?.(r.reaction === 'disliked' ? 'error' : 'coin');
          const rx = r.reaction ? t(`gift_r.${r.reaction}`) : `+${r.gain ?? 0} ♥`;
          say([rx]);
        } else {
          this.act.sfx?.('error');
          this.ui.toast(this.reasonText(r.reason), 'bad');
        }
        this.act.afterAction();
      })
    );
  }
}
