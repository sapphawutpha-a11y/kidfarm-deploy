/* Modular Shop, Carpenter, Prestige, TV 3-Channel, Kitchen, Workbench & Recipe Modals (Phase 5.0).
 * Strict layer compliance: imports only src/core, src/i18n, src/assets, and sibling src/ui helpers. */
import {
  BALANCE,
  CARP_JOBS,
  CRAFT,
  CRAFT_CATS,
  DECOS,
  PRESTIGE_PROJECTS,
  RECIPES,
  TV_SHOP,
  buy,
  buyAxe,
  buyDeco,
  buyLogCarp,
  buyPrestige,
  buyRecipe,
  buyRestaurantMeal,
  canCook,
  clinicCatalog,
  cook,
  craft,
  craftStatus,
  ingCount,
  jobPrice,
  jobProgress,
  jobStatus,
  logPriceCarp,
  orderJob,
  phaCatalog,
  previewCook,
  rancherCatalog,
  recipeShop,
  restaurantMeals,
  totalFeed,
  tvBuy,
  type CarpJobId,
  type GameState,
} from '../core';
import { itemIconSrc } from '../assets';
import { isThai, itemName, t } from '../i18n';
import { esc } from './dom';
import type { UIManager } from './uiManager';

export interface ShopPanelDeps {
  ui: UIManager;
  getState: () => GameState | null;
  reasonText: (reason?: string) => string;
  afterAction: () => void;
  sfx: (name: string) => void;
  enterArrangeMode: (preselectId?: string) => void;
  getCurrentRoom?: () => string;
}

export class ShopPanels {
  constructor(private d: ShopPanelDeps) {}

  openShop(kind: 'pha' | 'rancher' | 'clinic'): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    const list = kind === 'pha' ? phaCatalog(s) : kind === 'rancher' ? rancherCatalog(s) : clinicCatalog(s);
    const title = kind === 'pha' ? t('npc.pha') : kind === 'rancher' ? t('npc.rancher') : t('svc_clinic_shop');
    const body = list
      .map(i => {
        const ic = itemIconSrc(i.id);
        const multi = !i.animal && !i.once;
        const btns = multi
          ? `<button type="button" class="btn small pink" data-buy="${esc(i.id)}" data-qty="1">×1</button>
             <button type="button" class="btn small sky" data-buy="${esc(i.id)}" data-qty="10">×10</button>`
          : `<button type="button" class="btn small pink" data-buy="${esc(i.id)}" data-qty="1">${th ? 'ซื้อ' : 'Buy'}</button>`;
        const ownedCount = multi
          ? i.id === 'feed'
            ? totalFeed(s)
            : i.id === 'hay'
              ? s.ranch.hay
              : (s.inv[i.id] ?? 0)
          : 0;
        const ownedSuffix = multi ? ` · ${th ? 'มี' : 'Own'} ${ownedCount}` : '';
        return `<div class="row">
          ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
          <div class="grow"><b>${esc(itemName(i.id))}</b><div class="sub">${i.price.toLocaleString()} ${unit}${ownedSuffix}</div></div>
          ${btns}
        </div>`;
      })
      .join('');
    const p = this.d.ui.modal({ title, body, wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach(b =>
      b.addEventListener('click', () => {
        const itemId = b.dataset.buy!;
        const qty = Math.max(1, Number(b.dataset.qty ?? 1));
        const r = buy(s, itemId, qty, kind);
        if (!r.ok) {
          this.d.sfx('error');
          this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
        } else {
          this.d.sfx('coin');
          const boughtQty = Number(r.qty ?? qty);
          const lbl = boughtQty > 1 ? `${itemName(itemId)} ×${boughtQty}` : itemName(itemId);
          this.d.ui.toast(`${lbl} ✓`, 'good', itemIconSrc(itemId));
          if (r.troughAutoFilled) this.d.ui.toast(t('trough_auto_filled'), 'good');
          else if (r.troughNeedsRefill) this.d.ui.toast(t('trough_needs_refill'), 'bad');
        }
        this.d.afterAction();
        this.openShop(kind);
      })
    );
  }

  openCarpenter(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    const prog = jobProgress(s);
    const logP = logPriceCarp(s);
    const jobsHtml = (Object.keys(CARP_JOBS) as CarpJobId[])
      .map(id => {
        const j = CARP_JOBS[id];
        const st = jobStatus(s, id);
        const price = jobPrice(s, id);
        const done = st.reason === 'done';
        const starred = st.reason === 'starred';
        const jic = itemIconSrc(`carp_${id}`) || itemIconSrc('log');
        return `<div class="row">
          ${jic ? `<img class="ic" src="${jic}" alt="">` : ''}
          <div class="grow"><b>${esc(itemName(`carp_${id}`))}</b><div class="sub">${price.toLocaleString()} ${unit} · ${j.logs} ${th ? 'ท่อนซุง' : 'logs'} · ${j.days} ${th ? 'วัน' : 'd'}${starred ? (th ? ' · ★ ซุงถูกล็อกดาว' : ' · ★ Logs starred') : ''}</div></div>
          <button type="button" class="btn small ${done ? '' : 'pink'}" data-job="${id}" ${st.ok ? '' : 'disabled'}>${done ? (th ? 'เสร็จแล้ว' : 'Done') : starred ? (th ? 'ล็อกดาว' : 'Locked') : (th ? 'จ้าง' : 'Build')}</button>
        </div>`;
      })
      .join('');

    const logIc = itemIconSrc('log');
    const axeIc = itemIconSrc('axe');
    const body = `
      ${prog ? `<div class="sp45-card"><b>${esc(itemName(`carp_${prog.id}`))}</b> ${prog.pct}% (${prog.daysLeft} ${th ? 'วัน' : 'd'})</div>` : ''}
      <div class="row">
        ${logIc ? `<img class="ic" src="${logIc}" alt="">` : ''}
        <div class="grow"><b>${esc(itemName('log'))}</b><div class="sub">${logP.toLocaleString()} ${unit} · ${th ? 'มีอยู่' : 'Have'}: ${s.inv.log ?? 0}</div></div>
        <button type="button" class="btn small pink" id="buyLog1">×1</button>
        <button type="button" class="btn small sky" id="buyLog10">×10</button>
      </div>
      ${!s.p43.axe ? `<div class="row">${axeIc ? `<img class="ic" src="${axeIc}" alt="">` : ''}<div class="grow"><b>${esc(itemName('axe'))}</b><div class="sub">${BALANCE.P43.AXE_PRICE.toLocaleString()} ${unit}</div></div><button type="button" class="btn small gold" id="buyAxe">${th ? 'ซื้อ' : 'Buy'}</button></div>` : ''}
      <h3 class="book-h">${th ? 'งานก่อสร้าง' : 'Build Jobs'}</h3>
      ${jobsHtml}
      <div class="btnrow"><button type="button" class="btn small gold" id="openPrestige">${esc(t('prestige_title'))}</button></div>
    `;
    const p = this.d.ui.modal({ title: t('npc.carpenter'), body, wide: true });
    p?.querySelector('#buyLog1')?.addEventListener('click', () => {
      const r = buyLogCarp(s, 1);
      this.d.ui.toast(r.ok ? `+1 ${itemName('log')}` : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
      this.d.afterAction();
      this.openCarpenter();
    });
    p?.querySelector('#buyLog10')?.addEventListener('click', () => {
      const r = buyLogCarp(s, 10);
      this.d.ui.toast(r.ok ? `+10 ${itemName('log')}` : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
      this.d.afterAction();
      this.openCarpenter();
    });
    p?.querySelector('#buyAxe')?.addEventListener('click', () => {
      const r = buyAxe(s);
      this.d.ui.toast(r.ok ? `${itemName('axe')} ✓` : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
      this.d.afterAction();
      this.openCarpenter();
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-job]').forEach(b =>
      b.addEventListener('click', () => {
        const r = orderJob(s, b.dataset.job as CarpJobId);
        this.d.ui.toast(r.ok ? (th ? 'เริ่มงานก่อสร้างแล้ว!' : 'Construction started!') : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
        this.openCarpenter();
      })
    );
    p?.querySelector('#openPrestige')?.addEventListener('click', () => this.openPrestige());
  }

  openPrestige(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    const bonusMap: Record<string, { th: string; en: string }> = {
      prestige_monument: { th: 'รายได้ผลผลิตสัตว์ (ไข่/นม/ขนแกะ/ชีส) +10%', en: '+10% animal product value (eggs/milk/wool/cheese)' },
      prestige_festival: { th: 'ค่าความสัมพันธ์ NPC และรางวัลเทศกาล +10%', en: '+10% NPC affinity & festival rewards' },
      prestige_garden: { th: 'ราคาขายพืชผัก +5%', en: '+5% crop sell value' },
      prestige_fountain: { th: 'ฟื้นพลังงานจากอาหารและของป่า +10%', en: '+10% meal & forage stamina restore' },
      prestige_estate: { th: 'รายได้กล่องส่งของทั้งหมด +10%', en: '+10% total shipping bin income' },
    };
    const body = PRESTIGE_PROJECTS.map(pr => {
      const owned = !!s.p50.prestige[pr.id];
      const afford = s.player.money >= pr.price;
      const ic = itemIconSrc(pr.id);
      const bDesc = bonusMap[pr.id] ? (th ? bonusMap[pr.id].th : bonusMap[pr.id].en) : '';
      return `<div class="row">
        ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
        <div class="grow">
          <b>${esc(itemName(pr.id))}</b>
          <div class="sub">${pr.price.toLocaleString()} ${unit} · +${pr.score.toLocaleString()} ${th ? 'คะแนน' : 'score'}</div>
          ${bDesc ? `<div class="sub">${esc(bDesc)}</div>` : ''}
        </div>
        <button type="button" class="btn small ${owned ? '' : 'gold'}" data-pr="${esc(String(pr.id))}" ${owned || !afford ? 'disabled' : ''}>${owned ? esc(t('prestige_owned')) : esc(t('prestige_btn'))}</button>
      </div>`;
    }).join('');
    const p = this.d.ui.modal({ title: t('prestige_title'), body, wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-pr]').forEach(b =>
      b.addEventListener('click', () => {
        const id = b.dataset.pr as (typeof PRESTIGE_PROJECTS)[number]['id'];
        const pr = PRESTIGE_PROJECTS.find(x => x.id === id);
        if (!pr) return;
        const bDesc = bonusMap[pr.id] ? (th ? bonusMap[pr.id].th : bonusMap[pr.id].en) : '';
        const cp = this.d.ui.modal({
          title: th ? 'ยืนยันโครงการเชิดชูฟาร์ม' : 'Confirm Prestige Project',
          body: `<p class="note"><b>${esc(itemName(pr.id))}</b></p>
            <div class="row"><span class="grow">${th ? 'ค่าใช้จ่าย' : 'Cost'}</span><b>${pr.price.toLocaleString()} ${unit}</b></div>
            <div class="row"><span class="grow">${th ? 'คะแนนฟาร์ม' : 'Farm Score'}</span><b>+${pr.score.toLocaleString()}</b></div>
            ${bDesc ? `<div class="row"><span class="grow">${th ? 'โบนัสถาวร' : 'Passive Bonus'}</span><b>${esc(bDesc)}</b></div>` : ''}`,
          foot: `<button type="button" class="btn small" id="prCancel">${th ? 'ยกเลิก' : 'Cancel'}</button><button type="button" class="btn gold" id="prConfirm">${th ? 'ยืนยันสนับสนุน' : 'Confirm'}</button>`,
          hideMoney: true,
        });
        cp?.querySelector('#prCancel')?.addEventListener('click', () => this.openPrestige());
        cp?.querySelector('#prConfirm')?.addEventListener('click', () => {
          const r = buyPrestige(s, id);
          if (r.ok) this.d.ui.toast(t('prestige_done', { name: itemName(id), score: Number(r.score ?? 0).toLocaleString() }), 'good', itemIconSrc(id));
          else this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
          this.d.afterAction();
          this.openPrestige();
        });
      })
    );
  }

  /** 3-channel House TV Menu: TV Shopping / Arrange House / Tomorrow's Weather. */
  openTvMenu(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const inHouse = !this.d.getCurrentRoom || this.d.getCurrentRoom() === 'house';
    const body = `
      <p class="note">${th ? 'เลือกช่องรายการที่ต้องการรับชม' : 'Choose a TV channel:'}</p>
      <div class="row">
        <div class="grow"><b>${th ? 'ช่อง 1 · ทีวีช็อปปิ้ง' : 'Ch.1 · TV Shopping'}</b><div class="sub">${th ? 'สั่งซื้อเครื่องใช้ไฟฟ้า จักรยาน และของแต่งบ้าน' : 'Order appliances, bicycle & decorations'}</div></div>
        <button type="button" class="btn small pink" id="tvChShop">${th ? 'เปิดดู' : 'Watch'}</button>
      </div>
      <div class="row">
        <div class="grow"><b>${th ? 'ช่อง 2 · จัดแต่งบ้าน' : 'Ch.2 · Arrange House'}</b><div class="sub">${th ? 'ย้ายและจัดวางเฟอร์นิเจอร์ในบ้านได้อิสระ' : 'Move and arrange furniture inside your house'}</div></div>
        <button type="button" class="btn small gold" id="tvChArrange" ${inHouse ? '' : 'disabled'}>${th ? 'จัดบ้าน' : 'Arrange'}</button>
      </div>
      <div class="row">
        <div class="grow"><b>${th ? 'ช่อง 3 · พยากรณ์อากาศวันพรุ่งนี้' : "Ch.3 · Tomorrow's Weather"}</b><div class="sub">${th ? 'ตรวจดูสภาพอากาศวันพรุ่งนี้เพื่อวางแผนฟาร์ม' : 'Check tomorrow’s forecast to plan ahead'}</div></div>
        <button type="button" class="btn small sky" id="tvChWeather">${th ? 'ดูพยากรณ์' : 'Forecast'}</button>
      </div>
    `;
    const p = this.d.ui.modal({ title: th ? 'ทีวีในบ้าน' : 'House TV', body });
    p?.querySelector('#tvChShop')?.addEventListener('click', () => this.openTvShop());
    p?.querySelector('#tvChArrange')?.addEventListener('click', () => {
      this.d.ui.closeModal();
      this.d.enterArrangeMode();
    });
    p?.querySelector('#tvChWeather')?.addEventListener('click', () => this.openTvWeather());
  }

  openTvWeather(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    s.luck.weatherForecastKnown = true;
    const tmw = s.weather.tomorrow;
    const wName = t(`weather.${tmw}`);
    const tips: Record<string, [string, string]> = {
      sunny: ['อากาศแจ่มใส เหมาะกับการปลูกผักและปล่อยไก่/วัวเดินเล่นกลางแจ้ง', 'Clear skies! Great day for crops and letting animals graze outdoors.'],
      rain: ['พรุ่งนี้ฝนตก ไม่ต้องรดน้ำแปลงผัก แต่อย่าลืมปิดประตูเล้าและโรงนา', 'Rain expected — crops auto-water, keep coop & barn doors closed!'],
      storm: ['พายุเข้า! ควรเก็บสัตว์เลี้ยงไว้ในเล้าและโรงนาเพื่อป้องกันการป่วย', 'Storm warning! Keep chickens and livestock safely indoors.'],
      snow: ['หิมะตก อากาศหนาวจัด ให้สัตว์อยู่ในร่มและเตรียมอาหารให้พร้อม', 'Snowy weather — keep animals indoors with plenty of feed and hay.'],
    };
    const [tipTh, tipEn] = tips[tmw] ?? tips.sunny;
    const p = this.d.ui.modal({
      title: th ? 'พยากรณ์อากาศวันพรุ่งนี้' : "Tomorrow's Weather",
      body: `
        <div class="stat"><span>${th ? 'สภาพอากาศพรุ่งนี้' : 'Tomorrow'}</span><b>${esc(wName)}</b></div>
        <p class="note">${esc(th ? tipTh : tipEn)}</p>
        <div class="btnrow"><button type="button" class="btn small" id="tvBack">${th ? '← กลับหน้าทีวี' : '← Back to TV'}</button></div>
      `,
      hideMoney: true,
    });
    this.d.afterAction();
    p?.querySelector('#tvBack')?.addEventListener('click', () => this.openTvMenu());
  }

  openTvShop(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const tvRows = Object.entries(TV_SHOP)
      .map(([id, d]) => {
        const owned = !!s.p42.owned[id as keyof typeof s.p42.owned];
        const ordered = s.p42.orders.some(o => o.id === id);
        const ic = itemIconSrc(`tv_${id}`);
        return `<div class="row">
          ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
          <div class="grow"><b>${esc(itemName(`tv_${id}`))}</b><div class="sub">${d.price.toLocaleString()} ${th ? 'บาท' : 'THB'}</div></div>
          <button type="button" class="btn small ${owned || ordered ? '' : 'pink'}" data-tv="${id}" ${owned || ordered ? 'disabled' : ''}>${owned ? (th ? 'มีแล้ว' : 'Owned') : ordered ? (th ? 'กำลังส่ง' : 'Ordered') : (th ? 'สั่งซื้อ' : 'Order')}</button>
        </div>`;
      })
      .join('');
    const decoRows = Object.entries(DECOS)
      .map(([id, d]) => {
        const ic = itemIconSrc(d.art) || itemIconSrc(id);
        return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(id))}</b><div class="sub">${d.price.toLocaleString()} ${th ? 'บาท' : 'THB'}</div></div><button type="button" class="btn small mint" data-deco="${id}">${th ? 'ซื้อ' : 'Buy'}</button></div>`;
      })
      .join('');
    const body = `${tvRows}<h3 class="book-h">${th ? 'ของแต่งฟาร์ม' : 'Decorations'}</h3>${decoRows}<div class="btnrow"><button type="button" class="btn small" id="tvBack">${th ? '← กลับหน้าทีวี' : '← Back to TV'}</button></div>`;
    const p = this.d.ui.modal({ title: th ? 'ทีวีช็อปปิ้ง' : 'TV Shopping', body, wide: true });
    p?.querySelector('#tvBack')?.addEventListener('click', () => this.openTvMenu());
    p?.querySelectorAll<HTMLButtonElement>('[data-tv]').forEach(b =>
      b.addEventListener('click', () => {
        const r = tvBuy(s, b.dataset.tv!);
        this.d.ui.toast(r.ok ? (th ? 'สั่งซื้อแล้ว! พรุ่งนี้พี่ส่งของจะนำมาส่ง' : 'Ordered! Courier delivers tomorrow') : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
        this.openTvShop();
      })
    );
    p?.querySelectorAll<HTMLButtonElement>('[data-deco]').forEach(b =>
      b.addEventListener('click', () => {
        const r = buyDeco(s, b.dataset.deco!);
        this.d.ui.toast(r.ok ? `${itemName(b.dataset.deco!)} ✓` : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
      })
    );
  }

  openKitchen(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const list = Object.keys(RECIPES)
      .filter(rid => s.recipes.includes(rid))
      .map(rid => {
        const ok = canCook(s, rid);
        const pv = previewCook(s, rid);
        const badge = !ok
          ? ''
          : pv.masterwork
            ? `<span class="tag gold">${esc(t('masterwork_tag'))}</span>`
            : pv.gourmet
              ? `<span class="tag gourmet">${esc(t('gourmet_tag'))}</span>`
              : pv.lossWarning
                ? `<span class="tag loss">${esc(t('cook_loss_warn'))}</span>`
                : '';
        const ic = itemIconSrc(`dish_${rid}`);
        const ingTxt = Object.entries(RECIPES[rid].ing).map(([ik, n]) => {
          const ingLbl = t(`ing.${ik}`);
          const label = ingLbl !== `ing.${ik}` ? ingLbl : itemName(ik);
          return `${label} ${ingCount(s, ik)}/${n}`;
        }).join(' · ');
        return `<div class="row">
          ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
          <div class="grow">
            <b>${esc(itemName(`dish_${rid}`))}</b>${badge}
            <div class="sub">${esc(ingTxt)}</div>
            <div class="sub">${t('cook_cost_lbl')} ${pv.cost} · ${t('cook_sell_lbl')} ${pv.expectedSell} · ${t('cook_profit_lbl')} ${pv.profit >= 0 ? '+' : ''}${pv.profit} ${th ? 'บาท' : 'THB'}</div>
          </div>
          <button type="button" class="btn small ${ok ? 'mint' : ''}" data-cook="${rid}" ${ok ? '' : 'disabled'}>${th ? 'ทำอาหาร' : 'Cook'}</button>
        </div>`;
      })
      .join('');
    const fishNote = `<p class="note">${th ? 'หมายเหตุ: ปลาทะเลลึกและปลาหายากระดับ 3 จะถูกปกป้องไม่ให้นำมาทำอาหารอัตโนมัติ' : 'Note: Deep-sea and Tier-3 rare fish are protected from automatic cooking.'}</p>`;
    const p = this.d.ui.modal({ title: th ? 'ครัวทำอาหาร' : 'Kitchen', body: fishNote + (list || `<div class="empty">${th ? 'ยังไม่มีสูตร' : 'No recipes yet'}</div>`), wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-cook]').forEach(b =>
      b.addEventListener('click', () => {
        const r = cook(s, b.dataset.cook!);
        if (r.ok) {
          const chestNote = r.where === 'chest' || r.where === 'overflow' ? ` (${t('sys.sent_to_chest')})` : '';
          this.d.ui.toast(`${itemName(String(r.key))}${r.bonus ? ' ×2!' : ''}${chestNote}`, 'good');
        } else {
          this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
        }
        this.d.afterAction();
        this.openKitchen();
      })
    );
  }

  openCraft(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const dayUnit = th ? ' วัน' : 'd';
    const tokLabel = (tok: string): string => {
      const k = t(`p34.tok.${tok}`);
      return k !== `p34.tok.${tok}` ? k : itemName(tok);
    };
    const sections = CRAFT_CATS.map(cat => {
      const catTitle = t(`p34.cats.${cat}`);
      const items = Object.entries(CRAFT)
        .filter(([, d]) => d.cat === cat)
        .map(([id, d]) => {
          const st = craftStatus(s, id);
          const ic = itemIconSrc(id);
          const ingTxt = Object.entries(d.ing).map(([tok, n]) => `${tokLabel(tok)}×${n}`).join(', ');
          return `<div class="row">
            ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
            <div class="grow"><b>${esc(itemName(id))}</b><div class="sub">${esc(ingTxt)}${d.money ? ` · ${d.money.toLocaleString()} ${th ? 'บาท' : 'THB'}` : ''}${d.days ? ` · ${d.days}${dayUnit}` : ''}</div></div>
            <button type="button" class="btn small ${st.ok ? 'gold' : ''}" data-craft="${id}" ${st.ok ? '' : 'disabled'}>${st.done ? (th ? 'เสร็จแล้ว' : 'Done') : (th ? 'คราฟต์' : 'Craft')}</button>
          </div>`;
        })
        .join('');
      return `<h3 class="book-h">${esc(catTitle !== `p34.cats.${cat}` ? catTitle : cat.toUpperCase())}</h3>${items}`;
    }).join('');
    const p = this.d.ui.modal({
      title: th ? 'โต๊ะคราฟต์' : 'Workbench',
      body: (s.p34.craftQ.length
        ? `<div class="equip34">${s.p34.craftQ.map(q => `<span class="chip">${esc(itemName(q.id))} · ${q.daysLeft}${dayUnit}</span>`).join('')}</div>`
        : '') + sections,
      wide: true,
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-craft]').forEach(b =>
      b.addEventListener('click', () => {
        const id = b.dataset.craft!;
        const r = craft(s, id, 'home');
        if (r.ok) {
          const suffix = r.queued
            ? ` (${r.queued}${dayUnit})`
            : r.where === 'chest' || r.where === 'overflow'
              ? ` (${t('sys.sent_to_chest')})`
              : '';
          this.d.ui.toast(`${itemName(id)} ✓${suffix}`, 'good');
        } else {
          this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
        }
        this.d.afterAction();
        this.openCraft();
      })
    );
  }

  openRecipeShop(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    // R4-A09-N1 fix: Maprang's Restaurant sells BOTH ready-to-eat stamina meals AND cooking recipes!
    const mealsHtml = restaurantMeals(s)
      .map(m => {
        const ic = itemIconSrc(`dish_${m.id}`);
        return `<div class="row">
          ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
          <div class="grow"><b>${esc(itemName(`dish_${m.id}`))}</b><div class="sub">${m.price.toLocaleString()} ${unit} · +${m.stamina} ⚡</div></div>
          <button type="button" class="btn small mint" data-meal="${esc(String(m.id))}">${th ? 'ทานเลย' : 'Eat'}</button>
        </div>`;
      })
      .join('');
    const list = recipeShop(s);
    const recipesHtml = list.length
      ? list
          .map(r => {
            const ic = itemIconSrc(`dish_${r.id}`);
            return `<div class="row">
              ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
              <div class="grow"><b>${esc(itemName(`dish_${r.id}`))}</b><div class="sub">${r.price.toLocaleString()} ${unit}</div></div>
              <button type="button" class="btn small pink" data-br="${esc(String(r.id))}">${th ? 'ซื้อสูตร' : 'Buy'}</button>
            </div>`;
          })
          .join('')
      : `<div class="empty">${th ? 'มีสูตรอาหารครบแล้ว!' : 'All recipes owned!'}</div>`;
    const body = `
      <h3 class="book-h">${esc(t('restaurant_meals_title'))}</h3>
      ${mealsHtml}
      <h3 class="book-h">${th ? 'ซื้อสูตรอาหาร' : 'Buy Recipes'}</h3>
      ${recipesHtml}
    `;
    const p = this.d.ui.modal({ title: t('npc.cook'), body, wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-meal]').forEach(b =>
      b.addEventListener('click', () => {
        const mid = b.dataset.meal!;
        const r = buyRestaurantMeal(s, mid);
        if (r.ok) {
          this.d.sfx('cook');
          this.d.ui.toast(t('restaurant_eat_ok', { item: itemName(`dish_${mid}`), n: Number(r.gain ?? 0) }), 'good', itemIconSrc(`dish_${mid}`));
        } else {
          this.d.sfx('error');
          this.d.ui.toast(r.reason === 'full' ? (th ? 'พลังเต็มอยู่แล้ว!' : 'Stamina is already full!') : this.d.reasonText(r.reason), 'bad');
        }
        this.d.afterAction();
        this.openRecipeShop();
      })
    );
    p?.querySelectorAll<HTMLButtonElement>('[data-br]').forEach(b =>
      b.addEventListener('click', () => {
        const r = buyRecipe(s, b.dataset.br!);
        this.d.ui.toast(r.ok ? `${itemName(`dish_${b.dataset.br!}`)} ✓` : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
        this.openRecipeShop();
      })
    );
  }
}
