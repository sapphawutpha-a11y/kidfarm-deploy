/* Modular NPC, Festival, Contest, Smith, Fisher, Pet, Wild Spirit, Granary, Siamsi & BarnSite Modals (Phase 5.0).
 * Replaces dead/stub handlers in panels.ts with full v4.36 parity. */
import {
  BALANCE,
  NPCS,
  PETS,
  aliveAnimals,
  aliveChickens,
  allItems,
  befriend,
  buildContestStagePlan,
  buyBoatTicket,
  buyPet,
  calmSpirit,
  canBoardWithFisher,
  carriedChicken,
  chickenFestival,
  craftRing,
  enterContest,
  enterFestival,
  feedPet,
  feedSpirit,
  findFavItem,
  hasPrivateBoat,
  hearts,
  holdPet,
  inQuarrel,
  invCount,
  isChickenFestDay,
  isStarred,
  matchCat,
  parseEggKey,
  petOwned,
  petPet,
  petsUnlocked,
  putRice,
  sellCarried,
  sellFishToFisher,
  siamsi,
  spiritFoodOptions,
  spiritFortune,
  takeRice,
  todayContestCategory,
  upgradeInfo,
  upgradeTool,
  type ContestStagePlan,
  type GameState,
  type LivestockKind,
  type PetKind,
  type UpgradableToolId,
} from '../core';
import { itemIconSrc, SpriteCanvases, staticIconUrl } from '../assets';
import { isThai, itemName, t } from '../i18n';
import { esc } from './dom';
import { pxIcon } from './pixelIcons';
import type { UIManager } from './uiManager';

export interface NpcModalDeps {
  ui: UIManager;
  getState: () => GameState | null;
  npcAva: (id: string) => string;
  reasonText: (reason?: string) => string;
  afterAction: () => void;
  refreshWorld: () => void;
  sfx: (name: string) => void;
  spawnHeartAtPet?: (pk: PetKind) => void;
  onOpenFortune: () => void;
  onEnterContestStage?: (plan: ContestStagePlan) => void;
}

export class NpcModals {
  constructor(private d: NpcModalDeps) {}

  /** Central Village Plaza contest booth — opens today's active festival contest picker directly. */
  openPlazaFestivalBooth(): void {
    const s = this.d.getState();
    if (!s) return;
    const cat = todayContestCategory(s);
    if (cat === 'egg') this.openEggFestival();
    else if (cat === 'chicken') this.openChickenContestPicker();
    else if (cat === 'cow') this.openLivestockContest('cow');
    else if (cat === 'sheep') this.openLivestockContest('sheep');
  }

  /** Chicken Contest picker at Village Plaza (supports carried chicken OR picking any eligible adult/elder chicken). */
  openChickenContestPicker(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const list = aliveChickens(s).filter(c => (c.stage === 'adult' || c.stage === 'elder') && !c.sick);
    const body = list.length
      ? list.map(c => `<div class="row"><div class="grow"><b>${esc(c.name)}</b> (${esc(t(`breeds.${c.breed}`))}) ${this.d.ui.heartsHTML(c.aff)}<div class="sub">HP ${c.health}%</div></div><button type="button" class="btn small gold" data-ckf="${esc(String(c.id))}">${th ? 'ส่งเข้าประกวด' : 'Enter'}</button></div>`).join('')
      : `<p class="empty">${th ? 'ไม่มีไก่โตเต็มวัยที่แข็งแรงสำหรับเข้าประกวด' : 'No eligible adult healthy chickens'}</p>`;
    const p = this.d.ui.modal({ title: t('p42.fest_chicken'), body });
    p?.querySelectorAll<HTMLButtonElement>('[data-ckf]').forEach(b =>
      b.addEventListener('click', () => {
        const cid = Number(b.dataset.ckf ?? 0);
        const ck = list.find(x => x.id === cid);
        if (!ck) return;
        const prevCarry = s.player.carrying;
        s.player.carrying = ck.id;
        const r = chickenFestival(s);
        s.player.carrying = prevCarry;
        this.d.ui.closeModal();
        if (!r.ok) {
          this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
          return;
        }
        const spriteKey = ck.sex === 'rooster' ? `roo_${ck.breed}_0` : `hen_${ck.breed}_0`;
        const prize = r.win ? Number(r.prize ?? BALANCE.CHICKEN_FEST_PRIZE) : 0;
        const plan = buildContestStagePlan({
          category: 'chicken',
          playerEntryName: ck.name,
          playerSpriteKey: spriteKey,
          outcome: r.win ? 'gold' : 'lose',
          prize,
          qualityHint: hearts(ck),
        });
        this.d.afterAction();
        if (this.d.onEnterContestStage) {
          this.d.onEnterContestStage(plan);
        } else if (r.win) {
          this.d.sfx('win');
          this.d.ui.dialog([th ? `${String(r.name)} ชนะเลิศประกวดไก่! ได้รับรางวัล ${prize.toLocaleString()} บาท!` : `${String(r.name)} won the Chicken Festival! +${prize.toLocaleString()} THB!`], { portrait: this.d.npcAva('pha'), name: t('npc.pha') });
        } else {
          this.d.ui.dialog([th ? `${String(r.name)} ยังไม่ชนะ (${String(r.hearts ?? 0)} หัวใจ) วันนี้ลองพาตัวอื่นมาแข่งใหม่ได้นะ!` : `${String(r.name)} did not win (${String(r.hearts ?? 0)} hearts). You can try another chicken today!`], { portrait: this.d.npcAva('pha'), name: t('npc.pha') });
        }
      })
    );
  }

  /** Real Egg Festival picker calling enterFestival(s, eggK) and launching live ContestStageScene. */
  openEggFestival(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const eggs = Object.entries(s.eggs).filter(([k, n]) => n > 0 && !isStarred(s, `egg:${k}`));
    const body = eggs.length
      ? eggs.map(([k, n]) => {
          const ic = itemIconSrc(`egg:${k}`);
          return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(`egg:${k}`))}</b> ×${n}</div><button type="button" class="btn small gold" data-fe="${esc(k)}">${th ? 'ส่งเข้าประกวด' : 'Enter'}</button></div>`;
        }).join('')
      : `<p class="empty">${th ? 'ไม่มีไข่ในกระเป๋า (หรือถูกล็อกดาว)' : 'No unstarred eggs in bag'}</p>`;
    const p = this.d.ui.modal({ title: t('p42.fest_egg'), body });
    p?.querySelectorAll<HTMLButtonElement>('[data-fe]').forEach(b =>
      b.addEventListener('click', () => {
        const eggKey = b.dataset.fe ?? '';
        const r = enterFestival(s, eggKey);
        this.d.ui.closeModal();
        if (!r.ok) {
          this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
          return;
        }
        const parsed = parseEggKey(eggKey);
        const grade = parsed?.grade ?? String(r.grade ?? 'C');
        const eggSprite = grade === 'S' ? 'eggS' : grade === 'A' ? 'eggA' : grade === 'B' ? 'eggB' : 'eggC';
        const prize = r.win ? Number(r.prize ?? BALANCE.FESTIVAL_PRIZE) : 0;
        const plan = buildContestStagePlan({
          category: 'egg',
          playerEntryName: itemName(`egg:${eggKey}`),
          playerSpriteKey: eggSprite,
          outcome: r.win ? 'gold' : 'lose',
          prize,
          bonusItem: r.win ? 'golden_egg' : undefined,
          qualityHint: grade === 'S' ? 9.6 : grade === 'A' ? 7.8 : grade === 'B' ? 6.5 : 5.5,
        });
        this.d.afterAction();
        if (this.d.onEnterContestStage) {
          this.d.onEnterContestStage(plan);
        } else if (r.win) {
          this.d.sfx('win');
          const wonPrize = prize.toLocaleString();
          this.d.ui.dialog(
            [th ? `ชนะเลิศประกวดไข่! ได้รับรางวัล ${wonPrize} บาท และไข่ทองคำ!` : `Won the Egg Festival! +${wonPrize} THB and a Golden Egg!`],
            { portrait: this.d.npcAva('pha'), name: t('npc.pha') }
          );
        } else {
          this.d.ui.dialog(
            [th ? `เกรด ${grade} ยังไม่ชนะเลิศนะ วันนี้ลองส่งไข่เกรด S มาลุ้นใหม่ได้อีก!` : `Grade ${grade} did not win yet. You can try again today with a Grade S egg!`],
            { portrait: this.d.npcAva('pha'), name: t('npc.pha') }
          );
        }
      })
    );
  }

  /** Chicken Festival / Sell carried chicken at Grandma Pha's counter. */
  openCarryToPha(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    // R6B-P3-17 fix: only show Chicken Contest entry button on actual Chicken Festival day!
    const canEnterFest = isChickenFestDay(s);
    const p = this.d.ui.modal({
      title: t('npc.pha'),
      body: `<p class="note">${
        canEnterFest
          ? (th ? 'กำลังอุ้มไก่อยู่ เลือกว่าจะส่งประกวดหรือขายให้ยายผา' : 'You are carrying a chicken. Enter the contest or sell it to Grandma Pha.')
          : (th ? 'กำลังอุ้มไก่อยู่ ต้องการขายไก่ตัวนี้ให้ยายผาไหม' : 'You are carrying a chicken. Would you like to sell it to Grandma Pha?')
      }</p>
        <div class="btnrow">
          ${canEnterFest ? `<button type="button" class="btn gold" id="cpFest">${esc(t('p42.fest_chicken'))}</button>` : ''}
          <button type="button" class="btn pink" id="cpSell">${th ? 'ขายไก่ตัวนี้' : 'Sell Carried Chicken'}</button>
        </div>`,
    });
    p?.querySelector('#cpFest')?.addEventListener('click', () => {
      const ck = carriedChicken(s);
      const r = chickenFestival(s);
      this.d.ui.closeModal();
      if (!r.ok) {
        this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
        return;
      }
      const prize = r.win ? Number(r.prize ?? BALANCE.CHICKEN_FEST_PRIZE) : 0;
      const spriteKey = ck ? (ck.sex === 'rooster' ? `roo_${ck.breed}_0` : `hen_${ck.breed}_0`) : 'hen_native_0';
      const plan = buildContestStagePlan({
        category: 'chicken',
        playerEntryName: String(r.name ?? ck?.name ?? ''),
        playerSpriteKey: spriteKey,
        outcome: r.win ? 'gold' : 'lose',
        prize,
        qualityHint: ck ? hearts(ck) : Number(r.hearts ?? 5),
      });
      this.d.afterAction();
      if (this.d.onEnterContestStage) {
        this.d.onEnterContestStage(plan);
      } else if (r.win) {
        this.d.sfx('win');
        const wonPrize = prize.toLocaleString();
        this.d.ui.dialog([th ? `${String(r.name)} ชนะเลิศประกวดไก่! ได้รับรางวัล ${wonPrize} บาท!` : `${String(r.name)} won the Chicken Festival! +${wonPrize} THB!`], { portrait: this.d.npcAva('pha'), name: t('npc.pha') });
      } else {
        this.d.ui.dialog([th ? `${String(r.name)} ยังไม่ชนะ (${String(r.hearts ?? 0)} หัวใจ) วันนี้ลองพาตัวอื่นมาแข่งใหม่ได้นะ!` : `${String(r.name)} did not win (${String(r.hearts ?? 0)} hearts). You can try another chicken today!`], { portrait: this.d.npcAva('pha'), name: t('npc.pha') });
      }
    });
    p?.querySelector('#cpSell')?.addEventListener('click', () => {
      const r = sellCarried(s);
      this.d.ui.closeModal();
      if (r.ok) {
        this.d.sfx('coin');
        this.d.ui.toast(`${th ? 'ขาย' : 'Sold'} ${String(r.name ?? '')} +${Number(r.price ?? 0).toLocaleString()} ${th ? 'บาท' : 'THB'}`, 'good');
      } else {
        this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
      }
      this.d.afterAction();
      this.d.refreshWorld();
    });
  }

  /** Real Livestock Contest picker calling enterContest(s, animal) and launching live ContestStageScene. */
  openLivestockContest(kind: LivestockKind): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const list = aliveAnimals(s).filter(a => a.kind === kind && a.stage !== 'baby');
    const body = list.length
      ? list.map(a => `<div class="row"><img class="ic" src="${itemIconSrc(`animal_${a.kind}`)}" alt=""><div class="grow"><b>${esc(a.name)}</b> ${this.d.ui.heartsHTML(a.aff)}<div class="sub">HP ${a.health}%</div></div><button type="button" class="btn small gold" data-ca="${esc(a.id)}">${th ? 'ส่งเข้าประกวด' : 'Enter'}</button></div>`).join('')
      : `<p class="empty">${th ? 'ไม่มีสัตว์โตเต็มวัยที่เข้าประกวดได้' : 'No eligible adult animals'}</p>`;
    const p = this.d.ui.modal({ title: t(kind === 'cow' ? 'p42.fest_cow' : 'p42.fest_sheep'), body });
    p?.querySelectorAll<HTMLButtonElement>('[data-ca]').forEach(b =>
      b.addEventListener('click', () => {
        const a = list.find(x => x.id === b.dataset.ca);
        if (!a) return;
        const r = enterContest(s, a);
        this.d.ui.closeModal();
        if (!r.ok) {
          this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
          return;
        }
        const outcome = r.result === 'gold' ? 'gold' : r.result === 'silver' ? 'silver' : 'lose';
        const prize = Number(r.prize ?? 0);
        const plan = buildContestStagePlan({
          category: kind,
          playerEntryName: a.name,
          playerSpriteKey: kind === 'cow' ? 'cow_0' : 'sheep_0',
          outcome,
          prize,
          bonusItem: outcome === 'gold' ? 'ribbon_gold' : outcome === 'silver' ? 'ribbon_silver' : undefined,
          qualityHint: Math.floor(a.aff / 100),
        });
        this.d.afterAction();
        if (this.d.onEnterContestStage) {
          this.d.onEnterContestStage(plan);
        } else {
          if (outcome === 'gold' || outcome === 'silver') this.d.sfx('win');
          this.d.ui.dialog([`${a.name}: ${String(r.result).toUpperCase()}${prize ? ` (+${prize.toLocaleString()} ${th ? 'บาท' : 'THB'})` : ''}`], { portrait: this.d.npcAva('rancher'), name: t('npc.rancher') });
        }
      })
    );
  }

  /** Smith Shop with ore icons/counts, active smith forging status, and Golden Rice Ring (hidden if married/engaged/has ring). */
  openSmithShop(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const unit = th ? 'บาท' : 'THB';
    const busyHtml = s.smith
      ? `<div class="confirm34">${esc(t('smith_busy', { tool: t(`tools.${s.smith.tool}`) }))}</div>`
      : '';
    const rows = (['hoe', 'can', 'rod', 'hammer'] as UpgradableToolId[]).map(tl => {
      const info = upgradeInfo(s, tl);
      // R6-A02-01 fix: always resolve tool_<id> icon for Lv0 hoe/can/rod/hammer!
      const ic = itemIconSrc(`tool_${tl}`) || itemIconSrc(tl);
      const oreIc = info ? itemIconSrc(info.ore) : '';
      const haveOre = info ? (s.inv[info.ore] ?? 0) : 0;
      const btn = info
        ? `<button type="button" class="btn small sky" data-upg="${tl}" ${s.smith ? 'disabled' : ''}>Lv${info.next} (${info.money.toLocaleString()} ${unit})</button>`
        : `<span class="tag gold">${esc(t('max_lv'))}</span>`;
      const sub = info
        ? `${oreIc ? `<img src="${oreIc}" alt="" style="width:14px;height:14px;vertical-align:middle"> ` : ''}${esc(itemName(info.ore))} ${haveOre}/${info.n}`
        : '';
      return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(t(`tools.${tl}`))} Lv${s.tools[tl]}</b><div class="sub">${sub}</div></div>${btn}</div>`;
    }).join('');

    const showRing = !s.spouse && !s.wedding && (s.inv.ring ?? 0) + (s.p34?.chest?.ring ?? 0) < 1;
    const ringRow = showRing
      ? `<div class="row"><img class="ic" src="${itemIconSrc('ring')}" alt=""><div class="grow"><b>${esc(itemName('ring'))}</b><div class="sub">${esc(itemName('ore_gold'))} ${s.inv.ore_gold ?? 0}/${BALANCE.RING_GOLD} · ${BALANCE.RING_MONEY.toLocaleString()} ${unit}</div></div><button type="button" class="btn small gold" id="smRing">${th ? 'ตีแหวน' : 'Forge'}</button></div>`
      : '';

    const p = this.d.ui.modal({ title: t('npc.smith'), body: `${busyHtml}${rows}${ringRow}`, wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-upg]').forEach(b =>
      b.addEventListener('click', () => {
        const tl = b.dataset.upg as UpgradableToolId;
        const r = upgradeTool(s, tl);
        this.d.sfx(r.ok ? 'coin' : 'error');
        this.d.ui.toast(r.ok ? t('smith_ok', { tool: t(`tools.${tl}`) }) : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
        this.openSmithShop();
      })
    );
    p?.querySelector('#smRing')?.addEventListener('click', () => {
      const r = craftRing(s);
      this.d.sfx(r.ok ? 'win' : 'error');
      this.d.ui.toast(r.ok ? t('ring_ok') : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad', itemIconSrc('ring'));
      this.d.afterAction();
      this.openSmithShop();
    });
  }

  /** Fisher Shop: list every unstarred fish stack with +10% price and Sell 1 / Sell All buttons. */
  openFishSeller(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const list = Object.entries(s.inv).filter(([k, n]) => k.startsWith('fish_') && n > 0 && !isStarred(s, k));
    const ticketIcon = itemIconSrc('boat_ticket');
    const boatOwned = hasPrivateBoat(s);
    const charterOk = canBoardWithFisher(s);
    const tickets = invCount(s, 'boat_ticket');
    const charterHtml = `
      <div class="row" style="background:rgba(120,200,235,0.14);border-radius:12px;padding:8px 10px;margin-bottom:10px;">
        ${ticketIcon ? `<img class="ic" src="${ticketIcon}" alt="">` : ''}
        <div class="grow">
          <b>${esc(t('deep_sea.buy_ticket', { price: String(BALANCE.DEEP_SEA.TICKET_PRICE) }))}</b>
          <div class="sub">${boatOwned ? (th ? 'คุณมีเรือส่วนตัวแล้ว ออกเรือฟรี 24 ชม. ที่ท่าเรือ!' : 'You own a Private Boat — sail free 24/7 at the pier!') : esc(t('deep_sea.ticket_owned', { n: String(tickets) }))}</div>
        </div>
        <button type="button" class="btn small gold" id="fBuyTicket" ${!charterOk.ok ? 'disabled' : ''}>${BALANCE.DEEP_SEA.TICKET_PRICE} ${th ? 'บาท' : 'THB'}</button>
      </div>
      <div class="sub" style="margin-bottom:8px;">${esc(t('deep_sea.need_boat_tip'))}</div>
    `;
    const body = charterHtml + (list.length
      ? list.map(([k, n]) => {
          const ic = itemIconSrc(k);
          return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(itemName(k))}</b> ×${n}<div class="sub">${th ? 'ราคาร้าน +10%' : 'Shop +10% bonus'}</div></div>
            <button type="button" class="btn small sky" data-fs1="${esc(k)}">×1</button>
            <button type="button" class="btn small gold" data-fsa="${esc(k)}">${th ? 'ทั้งหมด' : 'All'}</button></div>`;
        }).join('')
      : `<p class="empty">${th ? 'ไม่มีปลาที่ขายได้' : 'No unstarred fish'}</p>`);
    const p = this.d.ui.modal({ title: t('svc_fisher'), body });
    p?.querySelector('#fBuyTicket')?.addEventListener('click', () => {
      const r = buyBoatTicket(s);
      if (r.ok) {
        this.d.sfx('coin');
        this.d.ui.toast(th ? 'ซื้อตั๋วออกเรือแล้ว! ไปที่ท่าเรือชายหาดได้เลย' : 'Bought Boat Ticket! Head to the beach pier', 'good', ticketIcon);
      } else {
        this.d.sfx('error');
        this.d.ui.toast(r.reason === 'bagFull' ? t('p423.bag_full') : t('no_money'), 'bad');
      }
      this.d.afterAction();
      this.openFishSeller();
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-fs1]').forEach(b => b.addEventListener('click', () => {
      const r = sellFishToFisher(s, b.dataset.fs1 ?? '', 1);
      if (r.ok) { this.d.sfx('coin'); this.d.ui.toast(`+${Number(r.money ?? 0).toLocaleString()} ${th ? 'บาท' : 'THB'}`, 'good'); }
      this.d.afterAction();
      this.openFishSeller();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-fsa]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.fsa ?? '';
      const r = sellFishToFisher(s, k, s.inv[k] ?? 1);
      if (r.ok) { this.d.sfx('coin'); this.d.ui.toast(`+${Number(r.money ?? 0).toLocaleString()} ${th ? 'บาท' : 'THB'}`, 'good'); }
      this.d.afterAction();
      this.openFishSeller();
    }));
  }

  /** Pet Shop with petsUnlocked gate, sprites, descriptions, prices, Owned badge & re-render on buy. */
  openPetShop(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const unlocked = petsUnlocked(s);
    const gate = unlocked
      ? ''
      : `<p class="note">${esc(th ? `ปลดล็อกเมื่อมีความสัมพันธ์กับหมอแพร หรือมีไข่/เงินตามเงื่อนไข (ยังรับเลี้ยงไม่ได้)` : 'Pets unlock as your farm progresses.')}</p>`;
    const rows = (['cat', 'dog'] as PetKind[]).map(pk => {
      const owned = petOwned(s, pk);
      const price = PETS[pk].price;
      const ic = staticIconUrl(`pet_${pk}_sit`) || itemIconSrc(`pet_${pk}`) || SpriteCanvases[`pet_${pk}_sit`]?.toDataURL() || SpriteCanvases[pk === 'cat' ? 'critter_cat' : 'critter_dog']?.toDataURL() || '';
      const desc = pk === 'cat'
        ? (th ? 'แมวส้มอ้วนกลม เดินเล่นในฟาร์ม ชอบคาบของป่า/แร่มาฝากตอนเช้า' : 'Orange tabby that roams the farm and brings forage or ore each morning')
        : (th ? 'โกลเด้นรีทรีฟเวอร์ เดินเล่นในฟาร์ม ช่วยเฝ้าเล้าไก่และขุดของฝากตอนเช้า' : 'Golden Retriever that roams the farm, guards the coop, and digs gifts each morning');
      const right = owned
        ? `<span class="tag ok">${th ? 'มีแล้ว' : 'Owned'}</span>`
        : `<button type="button" class="btn small pink" data-bp="${pk}" ${unlocked ? '' : 'disabled'}>${price.toLocaleString()} ${th ? 'บาท' : 'THB'}</button>`;
      return `<div class="row">${ic ? `<img class="ic" src="${ic}" alt="">` : ''}<div class="grow"><b>${esc(t(`p42.pet_${pk}`))}</b><div class="sub">${esc(desc)}</div></div>${right}</div>`;
    }).join('');
    const p = this.d.ui.modal({ title: t('pets.btn'), body: `${gate}${rows}` });
    p?.querySelectorAll<HTMLButtonElement>('[data-bp]').forEach(b =>
      b.addEventListener('click', () => {
        const pk = b.dataset.bp as PetKind;
        const r = buyPet(s, pk);
        this.d.sfx(r.ok ? 'hatch' : 'error');
        this.d.ui.toast(r.ok ? (th ? `รับเลี้ยง${t(`p42.pet_${pk}`)}แล้ว!` : `Adopted ${t(`p42.pet_${pk}`)}!`) : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
        this.d.refreshWorld();
        this.openPetShop();
      })
    );
  }

  /** Item 7 fix: Docked Pet interaction card (Pet, Hold, Feed, hearts & happy %). */
  openPetCard(pk: PetKind): void {
    const s = this.d.getState();
    if (!s || !petOwned(s, pk)) return;
    const th = isThai();
    const pt = s.p42.pets[pk];
    const ic = staticIconUrl(`pet_${pk}_sit`) || SpriteCanvases[pk === 'cat' ? 'critter_cat__carry' : 'critter_dog__dig']?.toDataURL() || '';
    const foodCount = s.inv.food_pet ?? 0;
    const p = this.d.ui.modal({
      title: t(`p42.pet_${pk}`),
      dockBottom: true,
      body: `<div class="petmenu">
        ${ic ? `<img src="${ic}" alt="">` : ''}
        ${this.d.ui.heartsHTML(pt.aff)}
        <div class="sub" style="width:100%;text-align:center">${esc(t('p42.pet_stats', { h: pt.happy }))} · ${esc(t('p42.pet_hint'))}</div>
        <div class="pm-btns">
          <button type="button" class="btn pink" id="pmPet" ${pt.petted ? 'disabled' : ''}>${esc(t('p42.pet_btn'))}</button>
          <button type="button" class="btn sky" id="pmHold">${th ? 'อุ้ม' : 'Pick Up'}</button>
          <button type="button" class="btn mint" id="pmFeed" ${pt.fed ? 'disabled' : ''}>${esc(t('p42.feed_btn'))} (${foodCount})</button>
        </div>
      </div>`,
    });
    p?.querySelector('#pmPet')?.addEventListener('click', () => {
      const r = petPet(s, pk);
      if (r.ok) {
        this.d.sfx('cluck');
        this.d.spawnHeartAtPet?.(pk);
        this.d.ui.toast(`${t(`p42.pet_${pk}`)} ♥`, 'good');
      } else {
        this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
      }
      this.d.afterAction();
      this.openPetCard(pk);
    });
    p?.querySelector('#pmHold')?.addEventListener('click', () => {
      const r = holdPet(s, pk);
      this.d.ui.closeModal();
      if (r.ok) {
        this.d.sfx('cluck');
        if (r.hug) this.d.spawnHeartAtPet?.(pk);
        this.d.ui.toast(t(r.hug ? 'p422.pet_hug' : 'p422.pet_hug2', { name: t(`p42.pet_${pk}`) }), r.hug ? 'good' : '');
      }
      this.d.afterAction();
    });
    p?.querySelector('#pmFeed')?.addEventListener('click', () => {
      const r = feedPet(s, pk);
      if (r.ok) {
        this.d.sfx('cluck');
        this.d.spawnHeartAtPet?.(pk);
        this.d.ui.toast(th ? 'ให้อาหารแล้ว!' : 'Fed!', 'good');
      } else {
        this.d.ui.toast(t(`p42.pet_err.${r.reason ?? 'noFood'}`), 'bad');
      }
      this.d.afterAction();
      this.openPetCard(pk);
    });
  }

  /** Item 7 fix: Cozy Wild Spirit chat & befriend modal using findFavItem() (supports categories egg/fish/ore/dish + crops). */
  openWildSpirit(wid: number): void {
    const s = this.d.getState();
    if (!s) return;
    const w = s.wild.find(x => x.id === wid);
    if (!w) return;
    const th = isThai();
    const spName = t(`sp.${w.type}`);
    const spRole = t(`sp_role.${w.type}`);
    const ic = staticIconUrl(`sp_${w.type}_walk_0`) || staticIconUrl(`sp_${w.type}_0`) || SpriteCanvases[`sp_${w.type}_0_0`]?.toDataURL() || '';
    const favLabel = (fav: string): string => {
      if (fav === 'egg') return th ? 'ไข่ไก่ชนิดใดก็ได้' : 'Any Egg';
      if (fav === 'ore') return th ? 'แร่ชนิดใดก็ได้' : 'Any Ore';
      if (fav === 'fish') return th ? 'ปลาชนิดใดก็ได้' : 'Any Fish';
      if (fav === 'dish') return th ? 'อาหารปรุงสุกจานใดก็ได้' : 'Any Cooked Dish';
      return itemName(fav);
    };
    const favIcon = (fav: string): string => {
      if (fav === 'egg') return itemIconSrc('egg:native|C|0');
      if (fav === 'ore') return itemIconSrc('ore_copper');
      if (fav === 'fish') return itemIconSrc('fish_taphian');
      if (fav === 'dish') return itemIconSrc('dish_khao_khai_jiao');
      return itemIconSrc(fav);
    };
    const favHint = (fav: string): string => {
      if (fav === 'egg') return th ? 'เก็บได้จากรังไข่ในเล้าไก่' : 'Collect from chicken coop nests';
      if (fav === 'ore') return th ? 'ขุดหาได้จากหินในเหมืองทางตะวันออกเฉียงเหนือ' : 'Mine rocks in the northeast mine';
      if (fav === 'fish') return th ? 'ตกปลาได้ที่บ่อน้ำ แม่น้ำ หรือชายหาด' : 'Catch fish at the pond, river, or beach';
      if (fav === 'dish') return th ? 'ทำอาหารได้จากเตาครัวในบ้าน' : 'Cook any dish at your home kitchen';
      return th ? 'ซื้อเมล็ดที่ร้านยายผาแล้วปลูกในแปลงผักหน้าบ้าน' : "Buy seeds at Grandma Pha's shop and grow on your farm";
    };
    const favKey = findFavItem(s, w.fav);
    const matchingCount = allItems(s)
      .filter(([k]) => !isStarred(s, k) && matchCat(k, w.fav))
      .reduce((acc, [, q]) => acc + q, 0);
    const favName = favLabel(w.fav);
    const fIc = favKey ? itemIconSrc(favKey) : favIcon(w.fav);
    const fullSquad = s.spirits.length >= BALANCE.MAX_SPIRITS;
    const greetQuote = th
      ? `งุ้ย~ เจ้าของฟาร์มใจดีจัง! ถ้ามี “${favName}” มาฝาก ข้าจะไปช่วยงานที่ฟาร์มด้วยนะ!`
      : `Ooh~ You look friendly! Bring me “${favName}” and I'll come help on your farm!`;

    const p = this.d.ui.modal({
      title: spName,
      dockBottom: true,
      hideMoney: true,
      body: `<div class="npc-head">
        ${ic ? `<img src="${ic}" alt="" style="object-fit:contain;background:#fff7e6;">` : ''}
        <div class="grow">
          <b>${esc(spName)}</b><br>
          <span class="sub">${esc(spRole)}</span>
        </div>
      </div>
      <div class="npc-quote">“${esc(greetQuote)}”</div>
      <div class="sp-fav-row">
        ${fIc ? `<img class="ic" src="${fIc}" alt="">` : ''}
        <div class="grow">
          <b>${th ? 'ของที่อยากได้' : 'Favorite'}: ${esc(favName)}</b>
          <div class="sub">${
            fullSquad
              ? (th ? `มีภูติครบจำนวนสูงสุดแล้ว (${s.spirits.length}/${BALANCE.MAX_SPIRITS})` : `Spirit squad full (${s.spirits.length}/${BALANCE.MAX_SPIRITS})`)
              : favKey
                ? (th ? `มีพร้อมให้: ${itemName(favKey)} (รวม ${matchingCount} ชิ้น)` : `Ready to give: ${itemName(favKey)} (${matchingCount} total)`)
                : (th ? `ยังไม่มีในกระเป๋า · ${favHint(w.fav)}` : `None in bag · ${favHint(w.fav)}`)
          }</div>
        </div>
      </div>
      <div class="btnrow">
        <button type="button" class="btn sky" id="wsTalk">${th ? 'คุยเล่น' : 'Chat'}</button>
        <button type="button" class="btn gold" id="wsGive" ${favKey && !fullSquad ? '' : 'disabled'}>${
          favKey
            ? (th ? `ให้ ${itemName(favKey)} ชวนเป็นเพื่อน` : `Give ${itemName(favKey)} & Befriend`)
            : (th ? 'ชวนเป็นเพื่อน' : 'Befriend')
        }</button>
      </div>`,
    });
    p?.querySelector('#wsTalk')?.addEventListener('click', () => {
      const lines = th
        ? [
            `ข้าคือ${spName}! ความถนัดของข้าคือ: ${spRole}`,
            `ถ้าเอา “${favName}” มาให้ ข้าจะย้ายไปอยู่ที่ยุ้งข้าวแล้วคอยช่วยทำงานฟาร์มทุกวันเลย (${favHint(w.fav)})`,
          ]
        : [
            `I'm a ${spName}! My specialty: ${spRole}.`,
            `Bring me “${favName}” and I'll move into your granary and help on the farm! (${favHint(w.fav)})`,
          ];
      this.d.ui.dialog(lines, { portrait: ic || this.d.npcAva('phosop'), name: spName });
    });
    p?.querySelector('#wsGive')?.addEventListener('click', () => {
      if (!favKey) return;
      const r = befriend(s, wid, favKey);
      this.d.ui.closeModal();
      if (r.ok) {
        this.d.sfx('hatch');
        this.d.ui.toast(th ? `${spName} มาเป็นเพื่อนแล้ว!` : `${spName} joined your farm!`, 'good', ic);
        this.d.ui.dialog(
          [th ? `เย้! อร่อยจังเลย~ ข้าจะไปช่วยดูแลฟาร์มให้สุดฝีมือเลยนะ! (อย่าลืมเติมข้าวสารในยุ้งข้าวให้ด้วยล่ะ)` : `Yum! I'll help tend your farm with all my heart! (Remember to keep rice in the granary!)`],
          { portrait: ic || this.d.npcAva('phosop'), name: spName }
        );
      } else {
        this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
      }
      this.d.afterAction();
      this.d.refreshWorld();
    });
  }

  /** Owned Spirit interaction card (cozy header, quarrel calm option, talk dialog, food picker with icons, stage-2 spiritFortune). */
  openSpiritCard(sid: number): void {
    const s = this.d.getState();
    if (!s) return;
    const sp = s.spirits.find(x => x.id === sid);
    if (!sp) return;
    const th = isThai();
    const name = t(`sp.${sp.type}`);
    const role = t(`sp_role.${sp.type}`);
    const quarrel = inQuarrel(s, sp.id);
    const angryIc = quarrel ? (staticIconUrl(`sp_${sp.type}__angry`) || SpriteCanvases[`sp_${sp.type}__angry`]?.toDataURL() || '') : '';
    const ic = angryIc || staticIconUrl(`sp_${sp.type}_walk_0`) || staticIconUrl(`sp_${sp.type}_0`) || SpriteCanvases[`sp_${sp.type}_${sp.stage}_0`]?.toDataURL() || SpriteCanvases[`sp_${sp.type}_0_0`]?.toDataURL() || '';
    const foods = spiritFoodOptions(s, sp);
    const moodLine = quarrel
      ? (th ? 'ฮึ่ม! กำลังงอนอยู่นะ! เอาของอร่อยมาปลอบเลยนะ ไม่งั้นไม่ช่วยงานหรอก!' : "Hmph! I'm mad right now! Bring me a treat to calm me down!")
      : (sp.happy ?? 100) <= 25
        ? (th ? 'รู้สึกเหงาและเสียใจจัง... ดูแลและป้อนของอร่อยหน่อยนะ ไม่งั้นอาจหนีไป!' : "I'm feeling really sad... please care for me or I might leave!")
        : sp.en < 25
          ? (th ? 'เหนื่อยจังเลย... ขอขนมหรืออาหารอร่อยๆ เติมพลังหน่อยนะ' : "I'm tired... could I have a tasty snack?")
          : (th ? 'วันนี้พร้อมช่วยงานเต็มที่เลย! กดปุ่ม “เรียก” ให้ข้าเดินตามได้เลยนะ' : "Ready to help today! Press Call to bring me along!");
    const calmSection = quarrel
      ? foods.length
        ? `<div class="confirm34">${esc(t('p42.quarrel'))}</div>
           <div class="sub" style="margin:6px 0 4px;">${th ? 'เลือกของอร่อยเพื่อปลอบให้หายงอน' : 'Give a treat to calm down'}</div>
           <div class="pm-btns">${foods
             .slice(0, 4)
             .map(f => {
               const fic = itemIconSrc(f.key);
               return `<button type="button" class="btn small gold" data-sc="${esc(f.key)}" style="display:inline-flex;align-items:center;gap:4px;">${fic ? `<img src="${fic}" alt="" style="width:16px;height:16px;object-fit:contain;">` : ''}${th ? 'ปลอบด้วย' : 'Calm:'} ${esc(itemName(f.key))}</button>`;
             })
             .join('')}</div>`
        : `<div class="confirm34">${esc(t('p42.quarrel'))}<br><span class="sub">${th ? 'ต้องมีข้าว/ผัก/อาหารในกระเป๋าเพื่อปลอบ (หรือไปขอพรแม่โพสพ)' : 'Need rice/crops/dishes in bag to calm (or ask Mae Phosop)'}</span></div>`
      : '';
    const p = this.d.ui.modal({
      title: `${name} · Lv.${sp.stage + 1}${quarrel ? (th ? ' (งอน)' : ' (Angry)') : ''}`,
      dockBottom: true,
      hideMoney: true,
      body: `<div class="npc-head">
        ${ic ? `<img src="${ic}" alt="" style="object-fit:contain;background:#fff7e6;">` : ''}
        <div class="grow">
          <b>${esc(name)}</b> · Lv.${sp.stage + 1} ${quarrel ? `<span class="tag sick">${th ? 'กำลังงอน' : 'Quarrel'}</span>` : ''}<br>
          <span class="sub">${esc(role)}</span>
          <div class="sub">EN ${sp.en}/100 · ${pxIcon('heart', 'sm')} ${sp.happy}/100 · XP ${sp.xp}</div>
        </div>
      </div>
      <div class="npc-quote">“${esc(moodLine)}”</div>
      ${calmSection}
      <div class="btnrow">
        <button type="button" class="btn small sky" id="spTalk">${th ? 'คุยเล่น' : 'Chat'}</button>
        ${sp.stage >= 2 && !quarrel ? `<button type="button" class="btn small gold" id="spFort">${th ? 'ดูดวงภูติ' : 'Spirit Fortune'}</button>` : ''}
      </div>
      ${
        !quarrel
          ? foods.length
            ? `<div class="sub" style="margin:6px 0 4px;">${th ? 'ให้อาหารเติมพลัง' : 'Feed to restore energy'}</div>
               <div class="pm-btns">${foods
                 .slice(0, 4)
                 .map(f => {
                   const fic = itemIconSrc(f.key);
                   return `<button type="button" class="btn small mint" data-sf="${esc(f.key)}" style="display:inline-flex;align-items:center;gap:4px;">${fic ? `<img src="${fic}" alt="" style="width:16px;height:16px;object-fit:contain;">` : ''}${esc(itemName(f.key))} (+${f.gain})</button>`;
                 })
                 .join('')}</div>`
            : `<p class="note">${th ? 'ไม่มีของโปรดในกระเป๋า (ให้ข้าว/ผัก/อาหารปรุงสุกเพื่อเติมพลังได้)' : 'No spirit snacks in bag.'}</p>`
          : ''
      }`,
    });
    p?.querySelector('#spTalk')?.addEventListener('click', () => {
      const lines = quarrel
        ? th
          ? [moodLine, 'ถ้าให้ขนมหรือไปขอพรแม่โพสพ ข้าจะหายงอนแล้วกลับมาช่วยงานเหมือนเดิมนะ!']
          : [moodLine, 'Give me a snack or ask Mae Phosop for a blessing and I will calm down!']
        : th
          ? [moodLine, `เคล็ดลับ: กดปุ่ม “เรียก” เพื่อเรียกข้าตาม หรือเปิดเมนูสถานะ→ภูติเพื่อสั่งงานอัตโนมัติ (รดน้ำ/จับปลา) ได้นะ!`]
          : [moodLine, 'Tip: Tap Call to summon me, or open Status → Sprites to assign automatic chores!'];
      this.d.ui.dialog(lines, { portrait: ic || this.d.npcAva('phosop'), name });
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach(b => b.addEventListener('click', () => {
      const fk = b.dataset.sc ?? '';
      const r = calmSpirit(s, sp.id, fk);
      this.d.sfx(r.ok ? 'hatch' : 'error');
      this.d.ui.toast(
        r.ok ? t(r.done ? 'p42.calm_ok' : 'p42.calm_half') : t('p42.calm_fail'),
        r.ok ? 'good' : 'bad',
        r.ok ? itemIconSrc(fk) : undefined
      );
      this.d.afterAction();
      this.openSpiritCard(sid);
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-sf]').forEach(b => b.addEventListener('click', () => {
      const fk = b.dataset.sf ?? '';
      const r = feedSpirit(s, sp, fk);
      if (r.ok) {
        const enG = Number(r.gain ?? 0);
        const hpG = Number(r.happyGain ?? 0);
        const parts: string[] = [];
        if (enG > 0) parts.push(`+${enG}⚡`);
        if (hpG > 0) parts.push(`+${hpG}♥`);
        this.d.sfx('cluck');
        this.d.ui.toast(`${name} ${parts.join(' · ') || `+${hpG}♥`}`, 'good', itemIconSrc(fk));
      }
      this.d.afterAction();
      this.openSpiritCard(sid);
    }));
    p?.querySelector('#spFort')?.addEventListener('click', () => {
      const f = spiritFortune(s, sp);
      this.d.ui.closeModal();
      if (f.ok) {
        const lk = Number(f.luck ?? 0);
        const luckLabel =
          lk >= 2
            ? (th ? 'ดวงดีมาก! (+2) วันนี้โชคเข้าข้างสุดๆ' : 'Great Luck! (+2) Fortune shines today')
            : lk === 1
              ? (th ? 'ดวงดี (+1) โอกาสได้ของดีเพิ่มขึ้น' : 'Good Luck (+1) Better drops today')
              : lk === 0
                ? (th ? 'ดวงปานกลาง (0) วันสบายๆ ราบรื่น' : 'Neutral Luck (0) A steady day')
                : lk === -1
                  ? (th ? 'ดวงตกเล็กน้อย (-1) ระวังหน่อยนะ' : 'Slightly Unlucky (-1) Be careful')
                  : (th ? 'ดวงชง (-2) แนะนำพกเครื่องรางแก้ชง' : 'Bad Luck (-2) Consider a ward charm');
        this.d.ui.toast(luckLabel, lk >= 0 ? 'good' : '');
      } else {
        this.d.ui.toast(this.d.reasonText(f.reason), 'bad');
      }
      this.d.afterAction();
    });
  }

  /** R6-A03-04 fix: Granary modal with BOTH deposit (putRice) & withdraw (takeRice) + crisp .stat spacing. */
  openGranary(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const rice = s.inv.rice ?? 0;
    const starred = isStarred(s, 'rice');
    const p = this.d.ui.modal({
      title: th ? 'ยุ้งข้าวภูติ' : 'Spirit Granary',
      body: `<div class="stat"><span>${th ? 'ข้าวในยุ้ง' : 'Rice stored'}</span><b>${s.granary}/${BALANCE.GRANARY_MAX}</b></div>
        <div class="stat"><span>${th ? 'ข้าวในกระเป๋า' : 'Rice in bag'}</span><b>${rice}${starred ? ' ★' : ''}</b></div>
        <p class="note">${th ? 'ภูติข้าวจะกินข้าวจากยุ้งทุกคืน (ตัวละ 1 ถ้วย) หากข้าวหมดภูติจะหิวและงอน' : 'Spirits eat 1 cup/night from the granary.'}</p>
        <div class="sub" style="margin:6px 0 4px;">${th ? 'ฝากข้าวเข้ายุ้ง' : 'Deposit Rice'}</div>
        <div class="btnrow">
          <button type="button" class="btn small mint" data-pr="1" ${rice >= 1 && !starred && s.granary < BALANCE.GRANARY_MAX ? '' : 'disabled'}>+1</button>
          <button type="button" class="btn small sky" data-pr="5" ${rice >= 5 && !starred && s.granary < BALANCE.GRANARY_MAX ? '' : 'disabled'}>+5</button>
          <button type="button" class="btn small gold" data-pr="${rice}" ${rice > 0 && !starred && s.granary < BALANCE.GRANARY_MAX ? '' : 'disabled'}>${th ? 'ฝากทั้งหมด' : 'Deposit All'}</button>
        </div>
        <div class="sub" style="margin:8px 0 4px;">${esc(t('granary_take'))}</div>
        <div class="btnrow">
          <button type="button" class="btn small" data-tr="1" ${s.granary >= 1 ? '' : 'disabled'}>-1</button>
          <button type="button" class="btn small" data-tr="5" ${s.granary >= 5 ? '' : 'disabled'}>-5</button>
          <button type="button" class="btn small" data-tr="${s.granary}" ${s.granary > 0 ? '' : 'disabled'}>${th ? 'ถอนทั้งหมด' : 'Withdraw All'}</button>
        </div>`,
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-pr]').forEach(b => b.addEventListener('click', () => {
      const n = Number(b.dataset.pr ?? 0);
      const added = putRice(s, n);
      if (added > 0) {
        this.d.sfx('action');
        this.d.ui.toast(th ? `ใส่ข้าวเข้ายุ้ง +${added}` : `Stored +${added} rice`, 'good');
      } else if (starred) {
        this.d.ui.toast(t('starred_blocked'), 'bad');
      }
      this.d.afterAction();
      this.openGranary();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-tr]').forEach(b => b.addEventListener('click', () => {
      const n = Number(b.dataset.tr ?? 0);
      const r = takeRice(s, n);
      if (r.ok) {
        this.d.sfx('ui');
        this.d.ui.toast(th ? `ถอนข้าวคืนกระเป๋า ${r.n} ถ้วย` : `Withdrew ${r.n} rice`, 'good');
      } else {
        this.d.sfx('error');
        this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
      }
      this.d.afterAction();
      this.openGranary();
    }));
  }

  /** Real Siamsi Shrine modal calling siamsi(s) -> opens full Fortune Card. */
  openSiamsi(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const done = s.luck.siamsiDay === s.time.day;
    const p = this.d.ui.modal({
      title: th ? 'ศาลเซียมซี' : 'Siamsi Shrine',
      body: `<p class="note">${th ? `เขย่าเซียมซีเสี่ยงทายโชควันนี้ (${BALANCE.SIAMSI_PRICE} บาท)` : `Shake the Siamsi sticks (${BALANCE.SIAMSI_PRICE} THB)`}</p>
        <div class="btnrow">
          <button type="button" class="btn gold" id="ssShake" ${done ? 'disabled' : ''}>${done ? (th ? 'เขย่าไปแล้ววันนี้' : 'Already shaken today') : (th ? 'เขย่าเซียมซี!' : 'Shake Siamsi!')}</button>
          <button type="button" class="btn sky" id="ssView">${th ? 'ดูดวงวันนี้' : 'View Fortune'}</button>
        </div>`,
    });
    p?.querySelector('#ssShake')?.addEventListener('click', () => {
      const r = siamsi(s);
      if (r.ok) {
        this.d.sfx('win');
        this.d.ui.toast(`#${r.num}`, 'good');
        this.d.afterAction();
        this.d.onOpenFortune();
      } else {
        this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
      }
    });
    p?.querySelector('#ssView')?.addEventListener('click', () => this.d.onOpenFortune());
  }

  openBarnSite(): void {
    const s = this.d.getState();
    if (!s) return;
    const pr = s.p43.job;
    if (pr && pr.id === 'barn') {
      this.d.ui.toast(isThai() ? 'ช่างแก้วกำลังสร้างโรงนาอยู่!' : 'Carpenter Kaew is building the barn!', '');
      return;
    }
    this.d.ui.dialog([t('p419.barn_by_carp')], { name: t('npc.carpenter'), portrait: this.d.npcAva('carpenter') });
  }

  voidUnused(): void {
    void NPCS;
    void hearts;
  }
}
