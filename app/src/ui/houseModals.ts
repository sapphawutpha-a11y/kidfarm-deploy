/* Modular House, Fridge, Shipping Bin, Orchard & Unified Tools Panel Modals (Phase 5.0).
 * Strict layer compliance: imports only src/core, src/i18n, src/assets, and sibling src/ui helpers. */
import {
  BALANCE,
  CROPS,
  ORCHARD_TREES,
  RECIPES,
  allItems,
  calendar,
  eat,
  fridgeExempt,
  harvestOrchard,
  hasTvItem,
  isStarred,
  itemSellValue,
  millCornDetail,
  totalFeed,
  parseDishKey,
  plantOrchard,
  sellAll,
  sellAllPreview,
  shipItem,
  toggleStar,
  unshipItem,
  type GameState,
  type OrchardTreeId,
} from '../core';
import { itemIconSrc } from '../assets';
import { isThai, itemName, t } from '../i18n';
import { esc } from './dom';
import type { UIManager } from './uiManager';

export interface HouseModalDeps {
  ui: UIManager;
  getState: () => GameState | null;
  afterAction: () => void;
  refreshWorld: () => void;
  sfx: (name: string) => void;
  onSleepConfirm: () => void;
  getTools: () => readonly string[];
  getToolIdx: () => number;
  getSeedType: () => string;
  selectTool: (idx: number) => void;
  cycleSeed: () => void;
  hasBicycle: () => boolean;
  startSprinklerMove?: () => void;
  canPlaceSprinkler?: (tx: number, ty: number) => boolean;
}

export class HouseModals {
  constructor(private d: HouseModalDeps) {}

  /** Item 4 fix: ALWAYS ask before sleeping (matches v4.36 controller.js:347 confirmSleep!). */
  confirmSleep(): void {
    const th = isThai();
    const p = this.d.ui.modal({
      title: th ? 'เข้านอน?' : 'Sleep?',
      body: `<p class="note">${esc(t('sleep_q'))}</p>`,
      foot: `<div class="btnrow">
        <button type="button" class="btn" id="slCancel">${th ? 'ยกเลิก' : 'Cancel'}</button>
        <button type="button" class="btn pink" id="slOk">${th ? 'นอนเลย' : 'Sleep'}</button>
      </div>`,
      hideMoney: true,
    });
    p?.querySelector('#slCancel')?.addEventListener('click', () => this.d.ui.closeModal());
    p?.querySelector('#slOk')?.addEventListener('click', () => {
      this.d.ui.closeModal();
      this.d.onSleepConfirm();
    });
  }

  /** Item 10 fix: Dedicated Fridge modal (checks tv_fridge ownership, lists fridgeExempt fresh foods, strips :S gourmet suffix). */
  openFridge(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    if (!hasTvItem(s, 'fridge')) {
      this.d.ui.closeModal();
      this.d.sfx('error');
      this.d.ui.toast(t('p423.fridge_off'), 'bad');
      return;
    }
    const items = allItems(s).filter(([k]) => fridgeExempt(s, k));
    const rows = items.length
      ? items.map(([k, qty]) => {
          const ic = itemIconSrc(k);
          const isDish = k.startsWith('dish_');
          const parsed = isDish ? parseDishKey(k) : null;
          const rec = parsed ? RECIPES[parsed.id as keyof typeof RECIPES] : undefined;
          const stam = rec
            ? Math.round(
                rec.stamina *
                  (parsed?.tier === 'SS'
                    ? BALANCE.GOURMET.MASTERWORK_STAMINA_MULT
                    : parsed?.tier === 'S'
                      ? BALANCE.GOURMET.STAMINA_MULT
                      : 1)
              )
            : 0;
          const sub = stam > 0 ? t('p423.stamina_gain', { n: stam }) : (th ? 'เก็บในตู้เย็น (ไม่กินช่องกระเป๋า)' : 'Stored in fridge (0 bag slots)');
          return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(k))}</b> ×${qty}<div class="sub">${esc(sub)}</div></div>${isDish ? `<button type="button" class="btn small mint" data-eat="${esc(k)}">${th ? 'กิน' : 'Eat'}</button>` : ''}</div>`;
        }).join('')
      : `<p class="empty">${esc(t('p423.fridge_empty'))}</p>`;

    const p = this.d.ui.modal({
      title: t('p42.fridge_title'),
      body: `<p class="note">${esc(t('p423.fridge_note', { n: items.length }))}</p>${rows}`,
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-eat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.eat ?? '';
        const r = eat(s, k);
        if (r.ok) {
          this.d.sfx('ui');
          this.d.ui.toast(`+${r.gain ?? 0} ${th ? 'พลัง' : 'stamina'}`, 'good', itemIconSrc(k));
          if (r.replacedBuff && r.buff) {
            this.d.ui.toast(
              t('food_buff_replaced', {
                prev: t(`buff.${String(r.replacedBuff)}`),
                next: t(`buff.${String(r.buff)}`),
              })
            );
          }
        } else {
          this.d.ui.toast(th ? 'กินไม่ได้ตอนนี้' : 'Cannot eat', 'bad');
        }
        this.d.afterAction();
        this.openFridge();
      });
    });
  }

  /** Dedicated Shipping Bin modal (star-lock toggle, ship 1/all, unship 1/all, Ship All unstarred, preserves scroll). */
  openShip(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const bagRows = allItems(s)
      .filter(([k]) => itemSellValue(k) > 0)
      .map(([k, qty]) => {
        const st = isStarred(s, k);
        const ic = itemIconSrc(k);
        const val = itemSellValue(k);
        return `<div class="row${st ? ' starred' : ''}">
          <button type="button" class="star${st ? ' on' : ''}" data-star="${esc(k)}" title="${th ? 'ล็อกดาว' : 'Lock star'}">★</button>
          ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
          <div class="grow"><b>${esc(itemName(k))}</b> ×${qty}<div class="sub">${val.toLocaleString()} ${th ? 'บาท' : 'THB'} / ${th ? 'ชิ้น' : 'ea'}</div></div>
          <button type="button" class="btn small sky" data-sh1="${esc(k)}" ${st ? 'disabled' : ''}>+1</button>
          <button type="button" class="btn small pink" data-sha="${esc(k)}" ${st ? 'disabled' : ''}>${th ? 'ทั้งหมด' : 'All'}</button></div>`;
      })
      .join('');
    const binEntries = Object.entries(s.ship).filter(([, n]) => n > 0);
    const binCount = binEntries.reduce((a, [, q]) => a + q, 0);
    const binRows = binEntries
      .map(([k, qty]) => {
        const ic = itemIconSrc(k);
        return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(k))}</b> ×${qty}</div>
          <button type="button" class="btn small" data-un1="${esc(k)}">-1</button>
          <button type="button" class="btn small" data-una="${esc(k)}">${th ? 'คืน' : 'All'}</button></div>`;
      })
      .join('');
    const preview = sellAllPreview(s);
    const previewItems = preview.reduce((a, [, q]) => a + q, 0);
    const previewTotal = preview.reduce((a, [k, q]) => a + itemSellValue(k) * q, 0);
    const p = this.d.ui.modal({
      title: th ? 'กล่องส่งของ' : 'Shipping Bin',
      body: `<h3 class="book-h">${th ? 'ของในกระเป๋า (กด ★ เพื่อล็อกไม่ขาย)' : 'Sellable Bag Items (tap ★ to lock)'}</h3>
        ${bagRows || `<p class="empty">${th ? 'ไม่มีของที่ขายได้' : 'No sellable items'}</p>`}
        <h3 class="book-h">${th ? 'รอขายในกล่องคืนนี้' : 'Queued in Bin'} (${binCount})</h3>
        ${binRows || `<p class="empty">${th ? 'กล่องว่าง' : 'Bin is empty'}</p>`}`,
      foot: `<button type="button" class="btn gold" id="shipSellAll" ${previewItems > 0 ? '' : 'disabled'}>${th ? 'ส่งขายทั้งหมด (เว้น ★)' : 'Ship All (keep ★)'} (${previewTotal.toLocaleString()} ${th ? 'บาท' : 'THB'})</button>`,
      wide: true,
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-star]').forEach(b => b.addEventListener('click', () => {
      toggleStar(s, b.dataset.star ?? '');
      this.d.sfx('ui');
      this.d.afterAction();
      this.openShip();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-sh1]').forEach(b => b.addEventListener('click', () => {
      shipItem(s, b.dataset.sh1 ?? '', 1);
      this.d.sfx('ui');
      this.d.afterAction();
      this.openShip();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-sha]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.sha ?? '';
      const qty = allItems(s).find(([ik]) => ik === k)?.[1] ?? 0;
      if (qty > 0) shipItem(s, k, qty);
      this.d.sfx('ui');
      this.d.afterAction();
      this.openShip();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-un1]').forEach(b => b.addEventListener('click', () => {
      const ok = unshipItem(s, b.dataset.un1 ?? '', 1);
      if (!ok) {
        this.d.sfx('error');
        this.d.ui.toast(t('p423.bag_full'), 'bad');
      } else {
        this.d.sfx('ui');
      }
      this.d.afterAction();
      this.openShip();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-una]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.una ?? '';
      const qty = s.ship[k] ?? 0;
      const ok = qty > 0 ? unshipItem(s, k, qty) : false;
      if (!ok && qty > 0) {
        this.d.sfx('error');
        this.d.ui.toast(t('p423.bag_full'), 'bad');
      } else {
        this.d.sfx('ui');
      }
      this.d.afterAction();
      this.openShip();
    }));
    p?.querySelector('#shipSellAll')?.addEventListener('click', () => {
      const r = sellAll(s);
      if (r.value > 0) {
        this.d.sfx('ui');
        this.d.ui.toast(
          th
            ? `ส่งเข้าลังส่งของแล้ว ${r.n} ชิ้น (รับ ${r.value.toLocaleString()} บาท คืนนี้)`
            : `Queued ${r.n} item(s) (${r.value.toLocaleString()} THB tonight)`,
          'good'
        );
      }
      this.d.afterAction();
      this.openShip();
    });
  }

  /** Item 9 / R6B-P3-11 fix: Full Orchard tree modal (winter dormancy notice, bag_chest_moved, starred saplings disabled). */
  openOrchard(idx: number): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const isWinter = calendar(s.time.day).season === 3;
    const slot = s.orchard[idx];
    if (slot) {
      if (slot.stage >= 2) {
        const r = harvestOrchard(s, idx);
        if (r.ok) {
          this.d.sfx('egg');
          const k = String(r.key ?? '');
          if (r.where === 'chest') {
            this.d.ui.toast(t('bag_chest_moved', { item: itemName(k) }), 'good', itemIconSrc(k));
          } else {
            this.d.ui.toast(`${itemName(k)} ×${r.qty ?? 1}`, 'good', itemIconSrc(k));
          }
          this.d.afterAction();
          this.d.refreshWorld();
        } else if (r.reason === 'bagFull') {
          this.d.sfx('error');
          this.d.ui.toast(t('bag_and_chest_full'), 'bad');
        }
        return;
      }
      if (isWinter) {
        this.d.ui.toast(t('sys.orchard_winter_dormant'), '');
        return;
      }
      const def = ORCHARD_TREES[slot.type];
      const left = Math.max(1, (slot.stage === 0 ? def.growDays : def.fruitDays) - slot.age);
      this.d.ui.toast(
        slot.stage >= 1
          ? (th ? `ต้นไม้โตแล้ว ออกผลในอีก ${left} วัน` : `Mature tree, fruiting in ${left} day(s)`)
          : (th ? `ต้นไม้โตในอีก ${left} วัน` : `Ready in ${left} day(s)`),
        ''
      );
      return;
    }

    const opts = (Object.keys(ORCHARD_TREES) as OrchardTreeId[]).map(tid => {
      const def = ORCHARD_TREES[tid];
      const sapKey = `sapling_${tid}`;
      const have = s.inv[sapKey] ?? 0;
      const locked = isStarred(s, sapKey);
      const ic = itemIconSrc(sapKey);
      return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(sapKey))}${locked ? ' ★' : ''}</b><div class="sub">${th ? `โต ${def.growDays} วัน (มี ${have})` : `${def.growDays}d grow (Have ${have})`}${locked ? (th ? ' ล็อกดาว' : ' Star-locked') : ''}</div></div>
        <button type="button" class="btn small mint" data-plant="${tid}" ${have > 0 && !locked ? '' : 'disabled'}>${th ? 'ปลูก' : 'Plant'}</button></div>`;
    }).join('');
    const winterNote = isWinter ? `<p class="note">${esc(t('sys.orchard_winter_dormant'))}</p>` : '';
    const p = this.d.ui.modal({
      title: th ? 'ปลูกต้นผลไม้' : 'Plant Orchard Tree',
      body: `${winterNote}<p class="note">${th ? 'ซื้อกล้าไม้ได้ที่ร้านยายผา' : 'Buy saplings at Grandma Pha’s shop'}</p>${opts}`,
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-plant]').forEach(btn => {
      btn.addEventListener('click', () => {
        const r = plantOrchard(s, idx, btn.dataset.plant as OrchardTreeId, true);
        if (r.ok) {
          this.d.sfx('till');
          this.d.ui.toast(th ? 'ปลูกต้นผลไม้แล้ว!' : 'Tree planted!', 'good');
          this.d.ui.closeModal();
          this.d.afterAction();
          this.d.refreshWorld();
        } else {
          this.d.ui.toast(r.reason === 'starred' ? t('starred_blocked') : (th ? 'ไม่มีกล้าไม้' : 'No sapling'), 'bad');
        }
      });
    });
  }

  /** R6-A03-03 fix: Dedicated Feed Mill modal with ×1 / ×5 / All & clear favorite-lock notice. */
  openMill(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const corn = s.inv.crop_corn ?? 0;
    const starred = isStarred(s, 'crop_corn');
    const yieldPerCorn = CROPS.corn.feed ?? 14;
    const cornIc = itemIconSrc('crop_corn');
    const feedIc = itemIconSrc('feed');
    const body = `
      <div class="stat"><span>${cornIc ? `<img src="${cornIc}" alt="" style="width:18px;height:18px;vertical-align:middle;margin-right:4px">` : ''}${esc(itemName('crop_corn'))}</span><b>${corn}${starred ? ' ★' : ''}</b></div>
      <div class="stat"><span>${feedIc ? `<img src="${feedIc}" alt="" style="width:18px;height:18px;vertical-align:middle;margin-right:4px">` : ''}${th ? 'ถังอาหารไก่' : 'Coop Feed Silo'}</span><b>${s.coop.feedSilo ?? 0}/${BALANCE.FEED_SILO_MAX}${(s.inv.feed ?? 0) > 0 ? ` (+${s.inv.feed})` : ''}</b></div>
      <p class="note">${th ? `บดข้าวโพด 1 ฝัก ได้อาหารไก่ ${yieldPerCorn} ถุง` : `1 corn mills into ${yieldPerCorn} chicken feed.`}</p>
      ${starred ? `<div class="confirm34">${esc(t('mill_starred'))}</div>` : ''}
      <div class="btnrow">
        <button type="button" class="btn small mint" data-mill="1" ${corn >= 1 && !starred ? '' : 'disabled'}>×1 (+${yieldPerCorn})</button>
        <button type="button" class="btn small sky" data-mill="5" ${corn >= 5 && !starred ? '' : 'disabled'}>×5 (+${yieldPerCorn * 5})</button>
        <button type="button" class="btn small gold" data-mill="${corn}" ${corn > 0 && !starred ? '' : 'disabled'}>${th ? 'ทั้งหมด' : 'All'} (+${corn * yieldPerCorn})</button>
      </div>
    `;
    const p = this.d.ui.modal({ title: t('mill_title'), body, hideMoney: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-mill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qty = Number(btn.dataset.mill ?? 1);
        const r = millCornDetail(s, qty);
        if (r.ok) {
          this.d.sfx('action');
          this.d.ui.toast(
            `${th ? 'บดอาหารไก่' : 'Milled feed'} +${r.feed ?? 0}`,
            'good',
            feedIc
          );
        } else {
          this.d.sfx('error');
          this.d.ui.toast(
            r.reason === 'starred' ? t('mill_starred') : r.reason === 'siloFull' ? t('mill_silo_full') : t('mill_empty'),
            'bad'
          );
        }
        this.d.afterAction();
        this.openMill();
      });
    });
  }

  /** Sprinkler info, free walk-to-place relocation, & quick farm-edge presets. */
  openSprinkler(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const spots: Array<{ id: string; label: string; pos: [number, number] }> = [
      { id: 'east',  label: th ? 'ขอบแปลงฝั่งขวา (แนะนำ)' : 'East Field Edge (Default)', pos: [12.5, 16.5] },
      { id: 'west',  label: th ? 'ขอบแปลงฝั่งซ้าย' : 'West Field Edge', pos: [1.5, 16.5] },
      { id: 'north', label: th ? 'ขอบแปลงฝั่งบน' : 'North Field Edge', pos: [6.5, 12.5] },
      { id: 'south', label: th ? 'ขอบแปลงฝั่งล่าง' : 'South Field Edge', pos: [6.5, 23.5] },
    ];
    const cur = s.p42.sprinklerPos ?? [12.5, 16.5];
    const body = `
      <p class="note">${th ? 'รดน้ำพืชที่ยังไม่สุกที่อยู่ใกล้สปริงเกลอร์ที่สุดสูงสุด 12 แปลงทุกเช้า ย้ายไปวางจุดไหนในฟาร์มก็ได้' : 'Automatically waters up to 12 growing crops nearest to the sprinkler every morning. Place it anywhere on your farm!'}</p>
      <div class="row" style="margin-bottom:8px;">
        <div class="grow">
          <b>${th ? 'ย้ายตำแหน่งอิสระ (เดินไปวาง)' : 'Move Freely (Walk & Place)'}</b>
          <div class="sub">${th ? 'เดินไปยังจุดที่ต้องการในฟาร์ม แล้วกด "วางที่นี่"' : 'Walk to any clear farm spot and tap "Place Here"'}</div>
        </div>
        <button type="button" class="btn small pink" id="spWalkMove">${th ? 'เดินไปวาง' : 'Move'}</button>
      </div>
      ${spots
        .map(sp => {
          const active = Math.abs(cur[0] - sp.pos[0]) < 0.25 && Math.abs(cur[1] - sp.pos[1]) < 0.25;
          return `<div class="row">
            <div class="grow"><b>${esc(sp.label)}</b></div>
            <button type="button" class="btn small ${active ? '' : 'sky'}" data-sppos="${sp.pos[0]},${sp.pos[1]}" ${active ? 'disabled' : ''}>${active ? (th ? 'ตำแหน่งปัจจุบัน' : 'Current') : (th ? 'ย้ายมาที่นี่' : 'Move Here')}</button>
          </div>`;
        })
        .join('')}
    `;
    const p = this.d.ui.modal({ title: t('sprinkler_title'), body, hideMoney: true });
    p?.querySelector('#spWalkMove')?.addEventListener('click', () => {
      this.d.sfx('ui');
      this.d.ui.closeModal(true);
      this.d.startSprinklerMove?.();
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-sppos]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [x, y] = (btn.dataset.sppos ?? '12.5,16.5').split(',').map(Number);
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        if (this.d.canPlaceSprinkler && !this.d.canPlaceSprinkler(tx, ty)) {
          this.d.sfx('error');
          this.d.ui.toast(th ? 'วางตรงนี้ไม่ได้ (ติดสิ่งกีดขวาง/พืช/ประตู)' : 'Cannot place sprinkler here', 'bad');
          return;
        }
        s.p42.sprinklerPos = [x, y];
        this.d.sfx('ui');
        this.d.ui.toast(t('sprinkler_moved'), 'good');
        this.d.afterAction();
        this.d.refreshWorld();
        this.openSprinkler();
      });
    });
  }

  /** Unified v4.36 Tools Panel (for Use button & Quick Slot: tabs animal/tool/other + empty dimming). */
  openToolsPanel(target: 'act' | 'slot' = 'act'): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    let tgt: 'act' | 'slot' = target;
    const GROUP: Record<string, 'animal' | 'tool' | 'other'> = {
      hand: 'animal',
      hold: 'animal',
      brush: 'animal',
      pail: 'animal',
      shears: 'animal',
      bell: 'other',
      bike: 'other',
    };
    const ORDER: Record<string, number> = { animal: 0, tool: 1, other: 2 };
    const tools = this.d.getTools();
    const seedType = this.d.getSeedType();

    const countOf = (id: string): number | null => {
      if (id === 'seed') return s.inv[`seed_${seedType}`] ?? 0;
      if (id === 'feed') return totalFeed(s);
      if (id === 'medicine') return s.inv[id] ?? 0;
      return null;
    };

    const render = () => {
      const list: Array<{ id: string; i: number; label: string; group: string; slot: string }> = [];
      if (tgt === 'slot') {
        list.push({ id: 'pet', i: -1, label: t('p420.slot_pet'), group: 'animal', slot: 'pet' });
        list.push({ id: 'hold', i: -1, label: t('p420.slot_hold'), group: 'animal', slot: 'hold' });
        tools.forEach((id, i) => {
          if (id === 'hand' || id === 'hold') return;
          list.push({ id, i, label: t(`tools.${id}`), group: GROUP[id] ?? 'tool', slot: `tool:${id}` });
        });
        if (this.d.hasBicycle()) {
          list.push({ id: 'bike', i: -1, label: t('p422.bike'), group: 'other', slot: 'bike' });
        }
      } else {
        tools.forEach((id, i) => {
          list.push({
            id, i,
            label: id === 'hand' ? t('p420.slot_pet') : t(`tools.${id}`),
            group: GROUP[id] ?? 'tool',
            slot: String(i),
          });
        });
      }
      list.sort((a, b) => (ORDER[a.group] ?? 9) - (ORDER[b.group] ?? 9));
      const curSlot = s.p420.slot;
      const curIdx = this.d.getToolIdx();
      const cells = list.map(x => {
        const n = countOf(x.id);
        const on = tgt === 'slot' ? curSlot === x.slot : x.i === curIdx;
        const ic = itemIconSrc(
          x.id === 'seed' ? `seed_${seedType}` : x.id === 'bike' ? 'tv_bicycle' : x.id === 'bell' ? 'tool_bell' : x.id
        );
        return `<button type="button" class="tc422 ${on ? 'on' : ''} ${n === 0 ? 'empty' : ''}" data-tk="${esc(x.slot)}">
          ${ic ? `<img src="${ic}" alt="">` : ''}<span>${esc(x.label)}</span>
          ${n !== null ? `<i>${n === 0 ? esc(th ? 'หมด' : '0') : n}</i>` : ''}
        </button>`;
      }).join('');
      const body = `<div class="tgt422">
          <button type="button" data-tab="act" class="${tgt === 'act' ? 'on' : ''}">${esc(th ? 'ปุ่มใช้ (Use)' : 'Use Button')}</button>
          <button type="button" data-tab="slot" class="${tgt === 'slot' ? 'on' : ''}">${esc(th ? 'ปุ่มลัด' : 'Quick Slot')}</button>
        </div>
        <div class="grid422">${cells}</div>
        <p class="note">${esc(th ? 'แตะซ้ำที่เมล็ดพันธุ์เพื่อสลับชนิดเมล็ด' : 'Tap seed again to cycle crop seeds')}</p>`;
      const p = this.d.ui.modal({ title: t('p422.panel'), body });
      p?.classList.add('tools422');
      p?.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b =>
        b.addEventListener('click', () => { tgt = b.dataset.tab as 'act' | 'slot'; render(); })
      );
      p?.querySelectorAll<HTMLButtonElement>('[data-tk]').forEach(b =>
        b.addEventListener('click', () => {
          const k = b.dataset.tk ?? '';
          if (tgt === 'slot') {
            s.p420.slot = k;
            this.d.sfx('ui');
            this.d.ui.closeModal();
            this.d.afterAction();
            return;
          }
          const i = Number(k);
          if (i === this.d.getToolIdx() && tools[i] === 'seed') {
            this.d.cycleSeed();
            render();
            return;
          }
          this.d.selectTool(i);
          this.d.ui.closeModal();
          this.d.afterAction();
        })
      );
    };
    render();
    void BALANCE;
  }
}
