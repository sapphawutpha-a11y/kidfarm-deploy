/* Modular Status, Quests, Compendium, Diary, Guide, Fortune, Calendar, Tools, Settings, Cloud & Dev Modals (Phase 5.0).
 * Strict layer compliance: imports only src/core, src/i18n, src/assets, and sibling src/ui helpers. */
import {
  BALANCE,
  CROPS,
  DEFAULT_QUICK_TOOLS,
  MAX_QUICK_TOOLS,
  totalFeed,
  CHAPTERS,
  Cloud,
  COLLECTION_MILESTONES,
  COLLECTION_TABS,
  NPC_IDS,
  NPCS,
  Prefs,
  TOOLS2,
  aliveAnimals,
  aliveChickens,
  barnReady,
  calendar,
  calmSpirit,
  chickenStatus,
  claimCollectionReward,
  collectionStats,
  deliverQuest,
  devRun,
  farmRank,
  farmScore,
  feedPet,
  feedSpirit,
  festivals,
  getDevHelp,
  hearts,
  holdPet,
  itemSellValue,
  maxStamina,
  moveSpiritOrder,
  orderedSpirits,
  petOwned,
  petPet,
  questHave,
  resolveQuickTools,
  setJob,
  spiritFoodOptions,
  weekdayOf,
  type AllNpcId,
  type GameState,
  type NpcId,
  type PetKind,
} from '../core';
import { itemIconSrc, SpriteCanvases, staticIconUrl } from '../assets';
import { getLang, isThai, itemName, setLang, t, tList, weekdayName } from '../i18n';
import { esc } from './dom';
import { GUIDE_TABS, buildEncyclopedia, craftBookHTML, describeCompItem } from './guideData';
import { pxIcon } from './pixelIcons';
import { APP_VERSION, type UIManager } from './uiManager';

const LOCK_SVG =
  '<svg class="lk" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.2" width="8" height="5.8" rx="1.6" fill="currentColor"/><path d="M4 5.2V3.8a2 2 0 0 1 4 0v1.4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';

export interface InfoPanelDeps {
  ui: UIManager;
  getState: () => GameState | null;
  npcAva: (id: string) => string;
  reasonText: (reason?: string) => string;
  afterAction: () => void;
  save: (silent?: boolean) => Promise<void>;
  exportSave: () => void;
  importSave: () => void;
  returnToTitle: () => void;
  confirmSleep: () => void;
  openPrestige: () => void;
  openCraft: () => void;
  openChickenCard?: (id: number) => void;
  openAnimalCard?: (id: string) => void;
  onSpiritJobChanged?: (id: number, job: 'none' | 'water' | 'fish') => void;
  onSelectSpiritToThrow?: (id: number) => void;
  getTools: () => readonly string[];
  getToolIdx: () => number;
  getSeedType: () => string;
  onToolSelected: (idx: number) => void;
  onCycleSeed: () => void;
  onSelectSeed?: (crop: string) => void;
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
}

export class InfoPanels {
  private lastMenuDevTaps = 0;

  constructor(private d: InfoPanelDeps) {}

  openStatus(tab: 'people' | 'animals' | 'spirits' = 'people'): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const maxSt = maxStamina(s);
    let content = '';
    if (tab === 'people') {
      const g = s.player.gender === 'm' ? 'm' : 'f';
      const luckTxt = s.luck?.known ? tList('luck')[s.luck.today + 2] ?? (th ? 'ยังไม่ทราบ' : 'Unknown') : (th ? 'ยังไม่ได้เสี่ยงเซียมซี' : 'Not checked');
      const score = farmScore(s);
      const rk = farmRank(score);
      const coinSrc = itemIconSrc('coin');
      const lvNames = tList('tool_lv');
      const stPct = Math.min(100, Math.round((Math.max(0, s.player.stamina) / Math.max(1, maxSt)) * 100));
      content = `<div class="st45-card">
          <img class="ava" src="assets/portraits/player_${g}.jpg" alt="">
          <div class="grow">
            <b>${esc(s.player.name)}</b> <span class="sub">(${esc(this.d.ui.dateText())})</span>
            <div class="sub">${esc(t('p45.stamina_fmt', { cur: Math.max(0, Math.round(s.player.stamina)), max: maxSt }))}, <span class="coin-inline">${coinSrc ? `<img class="coin-hdr" src="${coinSrc}" alt="">` : ''}${s.player.money.toLocaleString()}</span></div>
            <div class="bar"><i style="width:${stPct}%"></i></div>
            <div class="sub">${esc(t('p45.luck_today'))}: ${esc(luckTxt)}, ${score.toLocaleString()} pts (${esc(t(rk))})</div>
          </div>
        </div>
        <div class="st45-sec">${esc(t('p45.tools_head'))}</div>
        <div class="st45-tools">
          ${TOOLS2.filter(k => (s.tools as Record<string, number>)[k] != null)
            .map(k => {
              const ic = itemIconSrc(`tool_${k}`) || itemIconSrc(k);
              const lv = (s.tools as Record<string, number>)[k] ?? 0;
              return `<span class="chip">${ic ? `<img src="${ic}" alt="">` : ''}${esc(t(`tools.${k}`))} (${esc(lvNames[lv] ?? `Lv${lv}`)})</span>`;
            })
            .join('')}
          <span class="chip${s.p43?.axe ? ' gold' : ''}">${esc(t(s.p43?.axe ? 'p45.axe_yes' : 'p45.axe_no'))}</span>
        </div>
        ${(() => {
          const evals = Object.entries(s.story?.yearEval ?? {}).filter(([, v]) => v && typeof v === 'object') as Array<[string, { score: number; rank: string }]>;
          if (!evals.length) return '';
          return `<div class="st45-sec">${th ? 'ประวัติประเมินผลประจำปี' : 'Year-End Evaluations'}</div>` +
            evals.map(([yk, ev]) => `<div class="row"><b>${esc(yk.toUpperCase())}</b><div class="grow sub">${ev.score.toLocaleString()} pts (${esc(t(ev.rank))})</div></div>`).join('');
        })()}
        <div class="st45-sec">${esc(t('p45.villagers_head'))}</div>` +
        (['pha', ...NPC_IDS] as AllNpcId[])
          .map(id => {
            const npc = id === 'pha' ? null : NPCS[id as NpcId];
            const hol = npc && npc.holiday >= 0 ? `, ${weekdayName(npc.holiday, getLang())}` : '';
            const spTag = s.spouse === id ? ` <span class="tag gold">${esc(t('p45.spouse_tag'))}</span>` : '';
            return `<div class="row">
              <img class="npc-ava" src="${esc(this.d.npcAva(id))}" alt="">
              <div class="grow"><b>${esc(t(`npc.${id}`))}</b> <span class="sub">(${esc(t(`role.${id}`))})</span>${spTag}<div class="sub">${this.d.ui.heartsHTML(s.npc[id]?.aff ?? 0)}${esc(hol)}</div></div>
            </div>`;
          })
          .join('');
    } else if (tab === 'animals') {
      const chsList = aliveChickens(s);
      const chs = chsList.length
        ? chsList
            .map(c => {
              const st = chickenStatus(c);
              const icKey = `${c.stage === 'chick' ? 'chick_' : c.sex === 'rooster' ? 'roo_' : 'hen_'}${c.breed}`;
              const ic = itemIconSrc(icKey) || itemIconSrc(`hen_${c.breed}_0`);
              return `<div class="row" data-c="${esc(c.id)}" style="cursor:pointer">
                ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
                <div class="grow"><b>${esc(c.name)}</b> <span class="tag ${st === 'ok' ? '' : st}">${esc(t(`status.${st}`))}</span>
                <div class="sub">${esc(t(`breeds.${c.breed}`))}, ${esc(t(`stage.${c.stage}`))}, ${pxIcon('heart', 'sm')}${hearts(c)}, ${c.health}%</div></div>
              </div>`;
            })
            .join('')
        : `<p class="empty">${th ? 'ยังไม่มีรายการ' : 'None yet'}</p>`;

      let barnHtml = `<div class="st45-sec">${esc(t('p45.ranch_head'))}</div>`;
      if (barnReady(s)) {
        const ansList = aliveAnimals(s);
        barnHtml += `<p class="note">${ansList.length}/${s.ranch.cap}, ${esc(t(s.ranch.doorOpen ? 'p4.door_open' : 'p4.door_closed'))}</p>`;
        barnHtml += ansList.length
          ? ansList
              .map(a => {
                const ic = itemIconSrc(`animal_${a.kind}`);
                const stTag = a.stage === 'elder' ? `<span class="tag elder">${esc(t('p45.stage_elder'))}</span>` : '';
                const stLbl = a.stage === 'elder' ? t('p45.stage_elder') : t(`p4.stage.${a.stage}`);
                return `<div class="row" data-an="${esc(a.id)}" style="cursor:pointer">
                  ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
                  <div class="grow"><b>${esc(a.name)}</b> ${stTag}<div class="sub">${esc(t(`p4.kind.${a.kind}`))}, ${esc(stLbl)}, ${pxIcon('heart', 'sm')}${Math.floor(a.aff / 100)}, ${a.health}%</div></div>
                </div>`;
              })
              .join('')
          : `<p class="empty">${th ? 'ยังไม่มีรายการ' : 'None yet'}</p>`;
      } else {
        barnHtml += `<p class="note">${esc(t('p45.no_barn'))}</p>`;
      }

      const petsList = (['cat', 'dog'] as PetKind[]).filter(k => petOwned(s, k));
      const petsHtml = petsList.length
        ? `<div class="st45-sec">${esc(t('p45.pets_head'))}</div>` +
          petsList
            .map(k => {
              const pt = s.p42?.pets?.[k] ?? { aff: 0, happy: 100 };
              const ic = itemIconSrc(`pet_${k}`);
              return `<div class="row pet-row">
                ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
                <div class="grow"><b>${esc(t(`p42.pet_${k}`))}</b><div class="sub">${this.d.ui.heartsHTML(pt.aff)} (${esc(t('p45.happy_fmt', { n: pt.happy }))})</div></div>
                <div class="pet-row-btns">
                  <button type="button" class="btn small mint" data-pp="${k}">${th ? 'ลูบ' : 'Pet'}</button>
                  <button type="button" class="btn small sky" data-pf="${k}">${th ? 'อาหาร' : 'Feed'}</button>
                  <button type="button" class="btn small gold" data-ph="${k}">${th ? 'กอด' : 'Hug'}</button>
                </div>
              </div>`;
            })
            .join('')
        : '';

      content = `<div class="st45-sec">${esc(t('p45.chickens_head'))} (${chsList.length}/${s.coop.capacity}), ${esc(t('coop_clean', { n: s.coop.clean }))}, ${esc(t(s.coop.doorOpen ? 'door_open' : 'coop_door_closed'))}</div>${chs}${barnHtml}${petsHtml}`;
    } else {
      const list = orderedSpirits(s);
      const thr = BALANCE.SPIRIT_STAGE_XP;
      const q = s.p42?.quarrel;
      const quarrelHtml = q ? `<div class="confirm34">${esc(t('p42.quarrel'))}</div>` : '';
      content =
        `<p class="note">${esc(t('p45.order_hint'))}<br>${esc(t('p45.grow_hint'))}</p>${quarrelHtml}` +
        (list.length
          ? list
              .map((sp, idx) => {
                const job = s.p42.jobs[String(sp.id)] ?? '';
                const en = sp.en ?? 100;
                const happy = Math.max(0, Math.min(100, Math.round(sp.happy ?? 0)));
                const happyCls = happy <= 25 ? 'low' : happy < 50 ? 'warn' : '';
                const happyBadge =
                  happy <= 25
                    ? `<span class="sp45-badge low">${th ? 'เสี่ยงหนี!' : 'May leave!'}</span>`
                    : happy < 50
                      ? `<span class="sp45-badge warn">${th ? 'ต้อง ≥50 เพื่อโต' : 'Need ≥50 to grow'}</span>`
                      : '';
                const stg = Number.isFinite(sp.stage) ? sp.stage : 0;
                const nextXp = stg === 0 ? thr[1] : stg === 1 ? thr[2] : null;
                const xpPct = nextXp ? Math.min(100, Math.round(((sp.xp ?? 0) / nextXp) * 100)) : 100;
                const xpTxt = nextXp ? t('p45.xp_fmt', { x: sp.xp ?? 0, n: nextXp }) : t('p45.xp_max');
                const ic = itemIconSrc(`sp_${sp.type}_${stg}_0`) || itemIconSrc(`sp_${sp.type}_0_0`);
                return `<div class="sp45-card">
                  <div class="sp45-top">
                    <div class="st45-ord">
                      <button type="button" class="btn small" data-up="${esc(sp.id)}" ${idx === 0 ? 'disabled' : ''}>▲</button>
                      <button type="button" class="btn small" data-dn="${esc(sp.id)}" ${idx === list.length - 1 ? 'disabled' : ''}>▼</button>
                    </div>
                    <span class="sp-rank">#${idx + 1}</span>
                    ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
                    <div class="grow">
                      <b>${esc(t(`sp.${sp.type}`))}</b> <span class="sub">(${esc(tList('sp_stage')[stg] ?? `Lv${stg + 1}`)}, EN ${en}/100)</span>
                      <div class="sp45-stat-row">
                        <span class="sp45-happy-lbl ${happyCls}">${pxIcon('heart', 'sm')} ${happy}/100</span>
                        ${happyBadge}
                      </div>
                      <div class="hp45 ${happyCls}"><i style="width:${happy}%"></i></div>
                      <div class="xp45"><i style="width:${xpPct}%"></i></div>
                      <div class="sub">${esc(xpTxt)}</div>
                    </div>
                  </div>
                  <div class="sp45-acts">
                    <select data-job="${esc(sp.id)}">
                      <option value="">${esc(t('p42.job.none'))}</option>
                      <option value="water"${job === 'water' ? ' selected' : ''}>${esc(t('p42.job.water'))}</option>
                      ${sp.type === 'berry' ? `<option value="fish"${job === 'fish' ? ' selected' : ''}>${esc(t('p42.job.fish'))}</option>` : ''}
                    </select>
                    <button type="button" class="btn small mint" data-feedsp="${esc(sp.id)}">${th ? 'ให้ขนม' : 'Feed'}</button>
                    <button type="button" class="btn small sky" data-selsp="${esc(sp.id)}">${th ? 'เลือกโยน' : 'Pick'}</button>
                    ${q && (q.a === sp.id || q.b === sp.id) ? `<button type="button" class="btn small gold" data-calmsp="${esc(sp.id)}">${esc(t('p42.calm'))}</button>` : ''}
                  </div>
                </div>`;
              })
              .join('')
          : `<div class="empty">${th ? 'ยังไม่มีภูติข้าว' : 'No sprites yet'}</div>`);
    }
    const body = `<div class="tabs">
      <button type="button" class="btn small${tab === 'people' ? ' on' : ''}" data-st="people">${esc(t('p45.tab_people'))}</button>
      <button type="button" class="btn small${tab === 'animals' ? ' on' : ''}" data-st="animals">${esc(t('p45.tab_animals'))}</button>
      <button type="button" class="btn small${tab === 'spirits' ? ' on' : ''}" data-st="spirits">${esc(t('p45.tab_spirits'))}</button>
    </div>${content}`;
    const p = this.d.ui.modal({ title: t('hub.farm'), body, wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-st]').forEach(b => b.addEventListener('click', () => this.openStatus(b.dataset.st as typeof tab)));
    p?.querySelectorAll<HTMLElement>('[data-c]').forEach(r => r.addEventListener('click', () => { this.d.openChickenCard?.(Number(r.dataset.c)); }));
    p?.querySelectorAll<HTMLElement>('[data-an]').forEach(r => r.addEventListener('click', () => { this.d.openAnimalCard?.(r.dataset.an!); }));
    p?.querySelectorAll<HTMLButtonElement>('[data-up]').forEach(b => b.addEventListener('click', () => { moveSpiritOrder(s, Number(b.dataset.up), -1); this.openStatus('spirits'); }));
    p?.querySelectorAll<HTMLButtonElement>('[data-dn]').forEach(b => b.addEventListener('click', () => { moveSpiritOrder(s, Number(b.dataset.dn), 1); this.openStatus('spirits'); }));
    p?.querySelectorAll<HTMLSelectElement>('[data-job]').forEach(sel => sel.addEventListener('change', () => {
      const sid = Number(sel.dataset.job);
      const val = (sel.value || null) as 'water' | 'fish' | null;
      setJob(s, sid, val);
      this.d.onSpiritJobChanged?.(sid, val ?? 'none');
      this.d.afterAction();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-selsp]').forEach(b => b.addEventListener('click', () => {
      this.d.onSelectSpiritToThrow?.(Number(b.dataset.selsp));
      this.d.ui.toast(t('p42.selected'), 'good');
      this.d.ui.closeModal();
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-calmsp]').forEach(b => b.addEventListener('click', () => {
      const sp = s.spirits.find(x => x.id === Number(b.dataset.calmsp));
      if (!sp) return;
      const opts = spiritFoodOptions(s, sp);
      if (!opts.length) { this.d.ui.toast(t('p42.calm_fail'), 'bad'); return; }
      const r = calmSpirit(s, sp.id, opts[0].key);
      this.d.ui.toast(r.ok ? t(r.done ? 'p42.calm_ok' : 'p42.calm_half') : t('p42.calm_fail'), r.ok ? 'good' : 'bad');
      this.d.afterAction();
      this.openStatus('spirits');
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-feedsp]').forEach(b => b.addEventListener('click', () => {
      const sp = s.spirits.find(x => x.id === Number(b.dataset.feedsp));
      if (!sp) return;
      const opts = spiritFoodOptions(s, sp);
      if (!opts.length) { this.d.ui.toast(th ? 'ไม่มีอาหารให้ภูติ' : 'No spirit food available', 'bad'); return; }
      const r = feedSpirit(s, sp, opts[0].key);
      if (r.ok) {
        const enG = Number(r.gain ?? 0);
        const hpG = Number(r.happyGain ?? 0);
        const parts: string[] = [];
        if (enG > 0) parts.push(`+${enG} EN`);
        if (hpG > 0) parts.push(`+${hpG} ♥`);
        this.d.ui.toast(parts.join(', ') || `+${hpG} ♥`, 'good');
      } else {
        this.d.ui.toast(this.d.reasonText(r.reason), 'bad');
      }
      this.d.afterAction();
      this.openStatus('spirits');
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-pp]').forEach(b => b.addEventListener('click', () => {
      const r = petPet(s, b.dataset.pp as PetKind);
      const msg = !r.ok ? this.d.reasonText(r.reason) : r.gained === false ? t('sys.pet_already_loved') : (th ? 'ลูบแล้ว!' : 'Petted!');
      this.d.ui.toast(msg, !r.ok ? 'bad' : r.gained === false ? '' : 'good', itemIconSrc(`pet_${b.dataset.pp}`));
      this.d.afterAction();
      this.openStatus('animals');
    }));
    p?.querySelectorAll<HTMLButtonElement>('[data-pf]').forEach(b => b.addEventListener('click', () => { const r = feedPet(s, b.dataset.pf as PetKind); this.d.ui.toast(r.ok ? (th ? 'ให้อาหารแล้ว!' : 'Fed!') : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad', itemIconSrc(`pet_${b.dataset.pf}`)); this.d.afterAction(); this.openStatus('animals'); }));
    p?.querySelectorAll<HTMLButtonElement>('[data-ph]').forEach(b => b.addEventListener('click', () => {
      const r = holdPet(s, b.dataset.ph as PetKind);
      const msg = !r.ok ? this.d.reasonText(r.reason) : r.gained === false ? t('sys.pet_already_loved') : (th ? 'กอดแล้ว!' : 'Hugged!');
      this.d.ui.toast(msg, !r.ok ? 'bad' : r.gained === false ? '' : 'good', itemIconSrc(`pet_${b.dataset.ph}`));
      this.d.afterAction();
      this.openStatus('animals');
    }));
  }

  openQuests(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const catLabel = (c: string): string => {
      const k = t(`quest.cat.${c}`);
      return k !== `quest.cat.${c}` ? k : itemName(c);
    };
    const festMult = s.p50?.prestige?.prestige_festival ? 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT : 1;
    const qHtml = s.p3.quests.length
      ? s.p3.quests
          .map(q => {
            const have = questHave(s, q);
            const shownAff = Math.round(q.aff * festMult);
            return `<div class="row">
              <img class="npc-ava" src="${esc(this.d.npcAva(q.npc))}" alt="">
              <div class="grow">
                <b>${esc(t(`npc.${q.npc}`))}</b>: ${esc(catLabel(q.cat))} ×${q.qty}
                <div class="sub">${q.done ? (th ? 'ส่งเรียบร้อย' : 'Completed') : `${th ? 'มีอยู่' : 'Have'} ${Math.min(have, q.qty)}/${q.qty}`}, ${q.money.toLocaleString()} ${th ? 'บาท' : 'THB'}, +${shownAff} ${pxIcon('heart', 'sm')}</div>
              </div>
              <button type="button" class="btn small ${q.done ? '' : 'mint'}" data-q="${esc(String(q.id))}" ${q.done ? 'disabled' : ''}>${q.done ? '✓' : (th ? 'ส่ง' : 'Deliver')}</button>
            </div>`;
          })
          .join('')
      : `<div class="empty">${th ? 'ไม่มีคำขอวันนี้' : 'No requests today'}</div>`;
    const body = `<div class="btnrow"><button type="button" class="btn small sky" id="qStatus">${esc(t('hub.farm'))}</button><button type="button" class="btn small gold" id="qPrestige">${esc(t('prestige_title'))}</button></div><h3 class="book-h">${th ? 'คำขอหมู่บ้านวันนี้' : 'Daily Requests'}</h3>${qHtml}`;
    const p = this.d.ui.modal({ title: th ? 'สถานะ & คำขอ' : 'Status & Requests', body, wide: true });
    p?.querySelector('#qStatus')?.addEventListener('click', () => this.openStatus('people'));
    p?.querySelector('#qPrestige')?.addEventListener('click', () => this.d.openPrestige());
    p?.querySelectorAll<HTMLButtonElement>('[data-q]').forEach(b =>
      b.addEventListener('click', () => {
        const r = deliverQuest(s, Number(b.dataset.q));
        this.d.ui.toast(r.ok ? `+${r.money} ${th ? 'บาท' : 'THB'}` : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
        this.openQuests();
      })
    );
  }

  openCompendium(tabId?: string, selectedKey?: string): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const curTabId = tabId || COLLECTION_TABS[0].id;
    const isGoals = curTabId === 'goals';
    const st = collectionStats(s);
    const tab = COLLECTION_TABS.find(x => x.id === curTabId) ?? COLLECTION_TABS[0];
    let activeKey = selectedKey && tab.items.includes(selectedKey) ? selectedKey : tab.items[0];

    const tabsHtml =
      COLLECTION_TABS.map(tb => {
        const ts = st.byTab[tb.id] ?? { found: 0, total: tb.items.length };
        return `<button type="button" class="btn small${!isGoals && tb.id === tab.id ? ' on' : ''}" data-ct="${esc(tb.id)}">${esc(t(`comp_tabs.${tb.id}`))} <span class="comp-cnt">${ts.found}/${ts.total}</span></button>`;
      }).join('') +
      `<button type="button" class="btn small${isGoals ? ' on' : ''}" data-ct="goals">${th ? 'เป้าหมาย' : 'Goals'}</button>`;

    const renderDetail = (key: string): string => {
      const rec = s.collection.discovered[key];
      const ic = itemIconSrc(key) || staticIconUrl(key) || SpriteCanvases[key]?.toDataURL() || '';
      const info = describeCompItem(key, tab.id);
      const sellVal = key.startsWith('egg') ? 0 : itemSellValue(key);
      return `<div class="comp-detail ${rec ? 'found' : 'locked'}">
        <div class="comp-detail-art">${ic ? `<img src="${ic}" alt="">` : '?'}</div>
        <div class="comp-detail-info">
          <div class="comp-detail-head">
            <b>${rec ? esc(itemName(key)) : '???'}</b>
            <span class="comp-badge ${rec ? 'ok' : 'lock'}">${rec ? `✓ ${th ? 'ค้นพบแล้ว' : 'Found'}` : `${LOCK_SVG}${th ? 'ยังไม่เคยเก็บ' : 'Locked'}`}</span>
          </div>
          ${info.where ? `<div class="comp-detail-row">${th ? 'แหล่งที่พบ' : 'Where'}: <b>${esc(info.where)}</b> (${esc(info.season)})</div>` : ''}
          ${info.tip ? `<div class="comp-detail-row">${esc(info.tip)}</div>` : ''}
          ${rec ? `<div class="comp-detail-row">${th ? 'เก็บได้แล้ว' : 'Count'}: ×${rec.count}${sellVal > 0 ? ` (${sellVal.toLocaleString()} ${th ? 'บาท' : 'THB'})` : ''}</div>` : ''}
        </div>
      </div>`;
    };

    const score = farmScore(s);
    const goalsHtml = `<div class="sp45-card"><b>${esc(t('score'))}:</b> ${score.toLocaleString()}, <b>${esc(t('rank'))}:</b> ${esc(t(farmRank(score)))}</div>` +
      CHAPTERS.map((ch, i) => `<div class="goal ${i < s.story.chapter ? 'done' : i === s.story.chapter ? 'cur' : ''}"><b>${i + 1}. ${esc(tList(`ch.${ch.id}`)[0] ?? ch.id)}</b><div class="sub">${esc(tList(`ch.${ch.id}`)[1] ?? '')}</div></div>`).join('');

    const contentHtml = isGoals
      ? goalsHtml
      : `<div id="compDetail">${renderDetail(activeKey)}</div><div class="comp-grid">${tab.items.map(k => {
          const found = s.collection.discovered[k];
          const ic = itemIconSrc(k) || staticIconUrl(k) || SpriteCanvases[k]?.toDataURL() || '';
          return `<div class="comp-card ${found ? 'found' : 'locked'}${k === activeKey ? ' sel' : ''}" data-ck="${esc(k)}"><div class="comp-thumb">${ic ? `<img src="${ic}" alt="">` : '?'}</div><div class="comp-name">${found ? esc(itemName(k)) : '???'}</div><div class="comp-meta">${found ? `×${found.count}` : (th ? 'ยังไม่พบ' : 'Locked')}</div></div>`;
        }).join('')}</div>`;

    const body = `
      <div class="bagbar"><i style="width:${st.pct}%"></i><b>${st.found}/${st.total} (${st.pct}%)</b></div>
      <div class="btnrow">${COLLECTION_MILESTONES.map(m => {
        const claimed = s.collection.rewardsClaimed.includes(m.pct);
        const ready = !claimed && st.pct >= m.pct;
        return `<button type="button" class="btn small ${ready ? 'pink' : claimed ? 'mint' : 'gold'}" data-claim="${m.pct}" ${ready ? '' : 'disabled'}>${m.pct}% (${m.prize.toLocaleString()})</button>`;
      }).join('')}</div>
      <div class="tabs" style="margin-top:8px">${tabsHtml}</div>
      ${contentHtml}
    `;
    const p = this.d.ui.modal({ title: th ? 'สมุดภาพสะสม' : 'Compendium', body, wide: true });
    p?.querySelectorAll<HTMLButtonElement>('[data-ct]').forEach(b => b.addEventListener('click', () => this.openCompendium(b.dataset.ct!)));
    p?.querySelectorAll<HTMLElement>('[data-ck]').forEach(card =>
      card.addEventListener('click', () => {
        activeKey = card.dataset.ck ?? activeKey;
        p.querySelectorAll('.comp-card').forEach(x => x.classList.toggle('sel', x === card));
        const d = p.querySelector('#compDetail');
        if (d) d.innerHTML = renderDetail(activeKey);
      })
    );
    p?.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach(b =>
      b.addEventListener('click', () => {
        const r = claimCollectionReward(s, Number(b.dataset.claim));
        this.d.ui.toast(r.ok ? `+${r.prize} ${th ? 'บาท' : 'THB'}` : this.d.reasonText(r.reason), r.ok ? 'good' : 'bad');
        this.d.afterAction();
        this.openCompendium(curTabId, activeKey);
      })
    );
  }

  openDiary(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const score = farmScore(s);
    const body = `
      <div class="diary-grid">
        <div class="diary-stat"><span>${th ? 'คะแนนฟาร์ม' : 'Farm Score'}</span><b>${score.toLocaleString()}</b></div>
        <div class="diary-stat"><span>${th ? 'ระดับฟาร์ม' : 'Rank'}</span><b>${esc(t(farmRank(score)))}</b></div>
        <div class="diary-stat"><span>${th ? 'ไข่ที่ส่งขาย' : 'Eggs Shipped'}</span><b>${s.stats.eggsShipped}</b></div>
        <div class="diary-stat"><span>${th ? 'รายได้สะสม' : 'Total Earned'}</span><b>${s.stats.moneyEarned.toLocaleString()}</b></div>
      </div>
      <div class="btnrow">
        <button type="button" class="btn small pink" id="dSleep">${th ? 'เข้านอน' : 'Sleep'}</button>
        <button type="button" class="btn small mint" id="dSave">${th ? 'บันทึก' : 'Save'}</button>
      </div>
    `;
    const p = this.d.ui.modal({ title: th ? 'สมุดบันทึกฟาร์ม' : 'Farm Diary', body });
    p?.querySelector('#dSleep')?.addEventListener('click', () => { this.d.ui.closeModal(); this.d.confirmSleep(); });
    p?.querySelector('#dSave')?.addEventListener('click', () => void this.d.save(false));
  }

  /** Full Phase 4.36 11-tab searchable encyclopedia (reads NPCS holiday/courier hours dynamically). */
  openGuide(initialTab = 'controls', initialQuery = ''): void {
    const s = this.d.getState();
    let tab = initialTab;
    const secs = buildEncyclopedia();
    const tabLabel = (k: string) => (k === 'craftbook' ? t('p34.book') : t(`enc.tabs.${k}`));

    const renderBody = (activeTab: string, qStr: string): string => {
      const ql = qStr.trim().toLowerCase();
      if (ql) {
        const hits: string[] = [];
        for (const sec of secs) {
          const tag = t(`enc.tabs.${sec.tab}`);
          if (sec.kind === 'kv') {
            for (const [k, v] of sec.items) {
              if (`${k} ${v} ${sec.heading}`.toLowerCase().includes(ql)) {
                hits.push(`<div class="guide-hit"><span class="guide-hit-tag">${esc(tag)}</span><b>${esc(k)}:</b> ${esc(v)}</div>`);
              }
            }
          } else {
            for (const r of sec.rows) {
              if (`${r.join(' ')} ${sec.heading}`.toLowerCase().includes(ql)) {
                hits.push(`<div class="guide-hit"><span class="guide-hit-tag">${esc(tag)} / ${esc(sec.heading)}</span><br>${r.map(c => esc(c)).join(', ')}</div>`);
              }
            }
          }
        }
        return hits.length
          ? `<p class="note">${esc(t('enc.search_cnt', { n: hits.length, q: qStr.trim() }))}</p>${hits.join('')}`
          : `<p class="empty">${esc(t('enc.search_none', { q: qStr.trim() }))}</p>`;
      }
      if (activeTab === 'craftbook' && s) {
        return craftBookHTML(s) + `<div class="btnrow"><button type="button" class="btn small pink" data-go-craft>${esc(t('p34.craft'))}</button></div>`;
      }
      return secs
        .filter(x => x.tab === activeTab)
        .map(sec => {
          const h = `<div class="guide-sec-h">${esc(sec.heading)}</div>`;
          if (sec.kind === 'kv') {
            return h + `<div class="guide-kv">${sec.items.map(([k, v]) => `<div class="guide-kv-item"><b>${esc(k)}:</b> ${esc(v)}</div>`).join('')}</div>`;
          }
          return (
            h +
            `<div class="guide-table-wrap"><table class="guide-table"><thead><tr>${sec.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${sec.rows.map(r => `<tr>${r.map((c, i) => `<td>${i === 0 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
          );
        })
        .join('');
    };

    const tabsHtml = `<div class="tabs">${GUIDE_TABS.map(k => `<button type="button" class="btn small${k === tab ? ' on' : ''}" data-gtab="${k}">${esc(tabLabel(k))}</button>`).join('')}</div>`;
    const body = `<div class="guide-search-wrap"><input id="guideSearch" type="search" value="${esc(initialQuery)}" placeholder="${esc(t('enc.search_ph'))}"></div>${tabsHtml}<div id="guideContent">${renderBody(tab, initialQuery)}</div>`;
    const p = this.d.ui.modal({ title: t('guide.title'), body, wide: true });
    const contentEl = p?.querySelector('#guideContent');
    const searchEl = p?.querySelector('#guideSearch') as HTMLInputElement | null;
    const bindCraft = () => {
      contentEl?.querySelector('[data-go-craft]')?.addEventListener('click', () => this.d.openCraft());
    };
    bindCraft();
    p?.querySelectorAll<HTMLButtonElement>('[data-gtab]').forEach(b =>
      b.addEventListener('click', () => {
        tab = b.dataset.gtab ?? 'controls';
        if (searchEl) searchEl.value = '';
        p.querySelectorAll('[data-gtab]').forEach(x => x.classList.toggle('on', x === b));
        if (contentEl) contentEl.innerHTML = renderBody(tab, '');
        bindCraft();
      })
    );
    searchEl?.addEventListener('input', () => {
      if (contentEl) contentEl.innerHTML = renderBody(tab, searchEl.value);
      bindCraft();
    });
  }

  openFortune(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const lucks = tList('luck');
    const luckLabel = lucks[s.luck.today + 2] ?? '';
    const tomLabel = s.luck.forecastKnown ? (lucks[s.luck.tomorrow + 2] ?? '') : '';
    const hasWxTom = !!(s.luck.forecastKnown || s.luck.weatherForecastKnown);
    const wxTom = hasWxTom ? t(`weather.${s.weather.tomorrow}`) : '';
    const num = s.luck.siamsiNum;
    const body = `
      <div class="sp45-card">
        <b>${esc(t('luck_hud', { l: luckLabel }))}</b>
        ${num ? `<div class="sub">${th ? `เซียมซีเลขที่ #${num}` : `Siamsi Stick #${num}`}</div>` : ''}
        ${s.luck.siamsiBumped ? `<div class="sub">${pxIcon('sparkle', 'sm')} ${th ? 'พลังบุญช่วยหนุนดวง!' : 'Fortune boosted!'}</div>` : ''}
      </div>
      ${
        s.luck.forecastKnown
          ? `<div class="stat"><span>${th ? 'พยากรณ์พรุ่งนี้' : 'Tomorrow Forecast'}</span><b>${esc(wxTom)} (${esc(tomLabel)})</b></div>`
          : hasWxTom
            ? `<div class="stat"><span>${th ? 'พยากรณ์อากาศพรุ่งนี้ (ทีวี)' : 'Tomorrow Weather (TV)'}</span><b>${esc(wxTom)}</b></div><p class="note">${th ? 'ดูดวงกับหมอจัน (100฿) เพื่อรู้โชควันพรุ่งนี้' : 'Visit Jan (100฿) for tomorrow’s luck forecast.'}</p>`
            : `<p class="note">${th ? 'ดูดวงกับหมอจันเพื่อรู้พยากรณ์อากาศและโชควันพรุ่งนี้' : 'Visit Jan for tomorrow’s forecast.'}</p>`
      }
    `;
    this.d.ui.modal({ title: th ? 'ดวงวันนี้' : "Today's Fortune", body });
  }

  openCalendar(): void {
    const s = this.d.getState();
    if (!s) return;
    const cal = calendar(s.time.day);
    const festList = festivals(cal.year);
    const seasons = tList('seasons');
    const festIc = itemIconSrc('icon_festival');
    let body = `<div class="note" style="margin:0 0 8px;text-align:center;font-weight:600">${esc(t('p42.cal_today'))}: ${esc(this.d.ui.dateText())}</div>`;
    for (let se = 0; se < 4; se++) {
      body += `<h3 class="book-h">${esc(seasons[se] ?? '')}</h3><div class="cal42">`;
      for (let d = 1; d <= BALANCE.DAYS_PER_SEASON; d++) {
        const f = festList.find(x => x.season === se && x.date === d);
        const isToday = se === cal.season && d === cal.date;
        const fRaw = f ? t(`p42.${f.key}`) : '';
        const parenMatch = fRaw.match(/^(.*?)\s*(\([^)]+\))$/);
        const fLabelHtml = parenMatch
          ? `${esc(parenMatch[1])}<span class="cal-sub">${esc(parenMatch[2])}</span>`
          : esc(fRaw);
        body += `<div class="cd${isToday ? ' today' : ''}${f ? ' fest' : ''}" title="${esc(fRaw)}"><b>${d}</b>${f ? `${festIc ? `<img src="${festIc}" alt="">` : ''}<small>${fLabelHtml}</small>` : ''}</div>`;
      }
      body += '</div>';
    }
    const todayWd = weekdayOf(s.time.day);
    const wds = tList('weekday');
    const holRows = wds
      .map((wd, i) => {
        const who = (['pha', ...NPC_IDS] as AllNpcId[])
          .filter(id => id !== 'pha' && NPCS[id as NpcId]?.holiday === i)
          .map(id => t(`npc.${id}`));
        return `<div class="row hol419${i === todayWd ? ' today' : ''}"><b style="min-width:74px">${esc(wd)}${i === todayWd ? ` (${esc(t('p419.today'))})` : ''}</b><div class="grow sub">${esc(who.length ? who.join(', ') : t('p419.hol_none'))}</div></div>`;
      })
      .join('');
    body += `<h3 class="hol419h">${esc(t('p419.hol_title'))}</h3>${holRows}`;
    this.d.ui.modal({ title: t('p42.cal_title'), body, wide: true });
  }

  /** Single-page Tools & Quick-Swap modal (no tabs; top ON/OFF Edit Swap toggle). */
  openToolsPanel(initialMode: 'act' | 'slot' = 'act'): void {
    const s = this.d.getState();
    if (!s) return;
    let editMode = initialMode === 'slot';
    const render = () => {
      const th = isThai();
      const tools = this.d.getTools();
      const curIdx = this.d.getToolIdx();
      const curTool = tools[curIdx] ?? 'hand';
      const seedType = this.d.getSeedType();
      const quickList = resolveQuickTools(s, tools);
      const quickSet = new Set(quickList);

      const labelOf = (id: string): string =>
        id === 'hand' ? (th ? 'ลูบ' : 'Pet') : id === 'hold' ? (th ? 'อุ้ม' : 'Hold') : t(`tools.${id}`);

      const countOf = (id: string): number | null => {
        if (id === 'seed') return s.inv[`seed_${seedType}`] ?? 0;
        if (id === 'feed') return totalFeed(s);
        if (id === 'medicine' || id === 'food_pet') return s.inv[id] ?? 0;
        return null;
      };

      const iconFor = (id: string): string => {
        if (id === 'hold') return itemIconSrc('icon_hold423') || itemIconSrc('tool_hand');
        if (id === 'seed') return itemIconSrc(`crop_${seedType}`) || itemIconSrc('tool_seed');
        return itemIconSrc(`tool_${id}`) || itemIconSrc(id);
      };

      const renderToolCard = (id: string): string => {
        const ic = iconFor(id);
        const n = countOf(id);
        const pos = quickList.indexOf(id);
        const inQuick = pos >= 0;
        const isCurrent = id === curTool;
        const cls = editMode
          ? `tc422${inQuick ? ' pinned on' : ' unpinned'}${n === 0 ? ' empty' : ''}`
          : `tc422${isCurrent ? ' on' : ''}${inQuick ? ' pinned' : ''}${n === 0 ? ' empty' : ''}`;
        const attr = editMode ? `data-pin="${esc(id)}"` : `data-equip="${esc(id)}"`;
        const badgeHtml = inQuick
          ? `<em class="qnum">${pos + 1}</em>`
          : editMode
            ? '<em class="qnum qadd">+</em>'
            : '';
        return `<button type="button" class="${cls}" ${attr}>
          ${badgeHtml}
          ${ic ? `<img src="${ic}" alt="">` : ''}
          <span>${esc(labelOf(id))}</span>
          ${n !== null ? `<i>${n === 0 ? (th ? 'หมด' : '0') : n}</i>` : ''}
        </button>`;
      };

      const curIcon = iconFor(curTool);
      const curCount = countOf(curTool);
      const curBaseLabel = labelOf(curTool);
      const curLabel = curTool === 'seed' ? `${curBaseLabel} (${itemName(`crop_${seedType}`)})` : curBaseLabel;

      const topBar = `
        <div class="tools-top-bar">
          <div class="tools-cur-pill">
            ${curIcon ? `<img src="${curIcon}" alt="">` : ''}
            <span>${th ? `ถืออยู่: ${esc(curLabel)}` : `Equipped: ${esc(curLabel)}`}</span>
            ${curCount !== null ? `<i>${curCount === 0 ? (th ? 'หมด' : '0') : curCount}</i>` : ''}
          </div>
          <button type="button" id="btnSwapEdit" class="tools-edit-toggle${editMode ? ' on' : ''}" data-edit-toggle aria-pressed="${editMode ? 'true' : 'false'}">
            <span class="tools-sw" aria-hidden="true"><i></i></span>
            <span>${th ? 'โหมดจัดชุดสลับ' : 'Edit Swap'}</span>
            <b>${quickList.length}/${MAX_QUICK_TOOLS}</b>
          </button>
        </div>
      `;

      let drawerHtml = '';
      if (editMode) {
        const orderChips = quickList
          .map((id, idx) => {
            const ic = iconFor(id);
            return `<div class="qchip">
              <span class="qchip-n">${idx + 1}</span>
              ${ic ? `<img src="${ic}" alt="">` : ''}
              <span class="qchip-lbl">${esc(labelOf(id))}</span>
              ${idx > 0 ? `<button type="button" class="qchip-mv" data-qmv="${esc(id)}:-1" aria-label="move left">‹</button>` : ''}
              ${idx < quickList.length - 1 ? `<button type="button" class="qchip-mv" data-qmv="${esc(id)}:1" aria-label="move right">›</button>` : ''}
              ${quickList.length > 1 ? `<button type="button" class="qchip-rm" data-pin="${esc(id)}" aria-label="remove">×</button>` : ''}
            </div>`;
          })
          .join('');
        drawerHtml = `
          <div class="tools-swap-drawer">
            <div class="tsec-hd">
              <b>${th ? `ลำดับสลับด่วน (${quickList.length}/${MAX_QUICK_TOOLS})` : `Swap Order (${quickList.length}/${MAX_QUICK_TOOLS})`}</b>
              <button type="button" class="tsec-link" data-qreset>${th ? 'คืนค่าเริ่มต้น' : 'Reset'}</button>
            </div>
            <div class="qbar">${orderChips}</div>
            <p class="tools-edit-hint">${th ? 'แตะเครื่องมือด้านล่างเพื่อเพิ่มหรือถอดจากชุดสลับ (1 ถึง 9 ชิ้น)' : 'Tap any tool below to pin or unpin from Quick Swap (1 to 9 items)'}</p>
          </div>
        `;
      }

      const otherTools = tools.filter(id => !quickSet.has(id));
      const orderedTools = [...quickList, ...otherTools];
      const allGrid = orderedTools.map(renderToolCard).join('');

      const cropIds = Object.keys(CROPS);
      const ownedSeeds = cropIds.filter(cid => (s.inv[`seed_${cid}`] ?? 0) > 0);
      const shownSeeds = ownedSeeds.length ? ownedSeeds : [seedType];
      const seedStrip = shownSeeds
        .map(cid => {
          const cnt = s.inv[`seed_${cid}`] ?? 0;
          const ic = itemIconSrc(`crop_${cid}`) || itemIconSrc('tool_seed');
          const sel = cid === seedType && curTool === 'seed';
          return `<button type="button" class="seed-chip${sel ? ' on' : ''}${cnt === 0 ? ' empty' : ''}" data-seed="${esc(cid)}">
            ${ic ? `<img src="${ic}" alt="">` : ''}
            <span>${esc(itemName(`crop_${cid}`))}</span>
            <b>${cnt}</b>
          </button>`;
        })
        .join('');

      const body = `
        ${topBar}
        ${drawerHtml}
        <div class="tsec-hd">
          <b>${editMode ? (th ? 'เลือกเครื่องมือใส่ชุดสลับ' : 'Pick Tools for Quick Swap') : (th ? 'เครื่องมือทั้งหมด' : 'All Tools')}</b>
          <span class="tsec-meta">${editMode ? (th ? 'แตะเพื่อเพิ่มหรือถอด' : 'Tap to pin or unpin') : (th ? `ชุดสลับ ${quickList.length} ชิ้น` : `${quickList.length} in Quick Swap`)}</span>
        </div>
        <div class="grid422">${allGrid}</div>
        <div class="tools-seeds-sec">
          <div class="tsec-hd">
            <b>${th ? 'เมล็ดพันธุ์ในกระเป๋า' : 'Seeds in Bag'}</b>
            <span class="tsec-meta">${ownedSeeds.length ? (th ? `${ownedSeeds.length} ชนิด` : `${ownedSeeds.length} types`) : (th ? 'ยังไม่มีเมล็ด' : 'None')}</span>
          </div>
          <div class="seed-strip">${seedStrip}</div>
        </div>
        <p class="note">${th ? 'แตะปุ่มสลับข้างปุ่มใช้เพื่อวนเครื่องมือทีละชิ้น หรือเปิดโหมดจัดชุดสลับด้านบนเพื่อเลือกของที่ใช้บ่อย' : 'Tap Swap next to Use to cycle your set, or toggle Edit Swap above to customize.'}</p>
      `;

      const p = this.d.ui.modal({ title: th ? 'เครื่องมือ' : 'Tools', body, wide: true, hideMoney: true, preserveScroll: true });
      p?.classList.add('tools422');
      p?.classList.toggle('edit-mode', editMode);

      p?.querySelector<HTMLButtonElement>('[data-edit-toggle]')?.addEventListener('click', () => {
        editMode = !editMode;
        render();
      });
      p?.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.dataset.equip ?? '';
          const idx = tools.indexOf(id);
          if (idx < 0) return;
          if (idx === this.d.getToolIdx() && id === 'seed') {
            this.d.onCycleSeed();
            render();
            return;
          }
          this.d.onToolSelected(idx);
          this.d.ui.closeModal();
        })
      );
      p?.querySelectorAll<HTMLButtonElement>('[data-seed]').forEach(b =>
        b.addEventListener('click', () => {
          const cid = b.dataset.seed ?? '';
          if (!cid) return;
          if (this.d.onSelectSeed) this.d.onSelectSeed(cid);
          else {
            const si = tools.indexOf('seed');
            if (si >= 0) this.d.onToolSelected(si);
          }
          if (editMode) {
            render();
            return;
          }
          this.d.ui.closeModal();
        })
      );
      p?.querySelectorAll<HTMLButtonElement>('[data-pin]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.dataset.pin ?? '';
          if (!id) return;
          const next = quickList.slice();
          const pos = next.indexOf(id);
          if (pos >= 0) {
            if (next.length <= 1) {
              this.d.ui.toast(th ? 'ต้องมีของในชุดสลับอย่างน้อย 1 ชิ้น' : 'Keep at least 1 tool in Quick Swap', 'bad');
              return;
            }
            next.splice(pos, 1);
          } else {
            if (next.length >= MAX_QUICK_TOOLS) {
              this.d.ui.toast(th ? `เลือกได้สูงสุด ${MAX_QUICK_TOOLS} ชิ้น แตะชิ้นเดิมเพื่อนำออกก่อน` : `Max ${MAX_QUICK_TOOLS} tools, unpin one first`, 'bad');
              return;
            }
            next.push(id);
          }
          s.p420.quickTools = next;
          this.d.ui.refreshQuickSlot();
          this.d.afterAction();
          render();
        })
      );
      p?.querySelectorAll<HTMLButtonElement>('[data-qmv]').forEach(b =>
        b.addEventListener('click', () => {
          const [id, dirStr] = (b.dataset.qmv ?? '').split(':');
          const dir = Number(dirStr);
          const next = quickList.slice();
          const idx = next.indexOf(id);
          const swapIdx = idx + dir;
          if (idx < 0 || swapIdx < 0 || swapIdx >= next.length) return;
          [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
          s.p420.quickTools = next;
          this.d.ui.refreshQuickSlot();
          this.d.afterAction();
          render();
        })
      );
      p?.querySelector('[data-qreset]')?.addEventListener('click', () => {
        s.p420.quickTools = DEFAULT_QUICK_TOOLS.filter(id => tools.includes(id));
        this.d.ui.refreshQuickSlot();
        this.d.afterAction();
        render();
      });
    };
    render();
  }

  openMenu(): void {
    const s = this.d.getState();
    if (!s) return;
    const th = isThai();
    const lang = getLang();
    const musicOn = Prefs.get('music');
    const sfxOn = Prefs.get('sfx');
    const toastsOn = s.settings.toasts !== false;
    const batOn = this.d.isBatterySaver();
    const blurOn = this.d.isPauseOnBlur();
    const activeMode = this.d.getActiveSaveMode?.() ?? 'local';
    const body = `
      <div class="set42-row">
        <div class="grow">${esc(t('save_mgr.mode_label'))}</div>
        <span class="tag ${activeMode === 'cloud' ? 'sky' : 'mint'}">${esc(t(activeMode === 'cloud' ? 'save_mgr.mode_cloud' : 'save_mgr.mode_local'))}</span>
        <button type="button" class="btn small mint" id="sSaveMgr">${esc(t('save_mgr.btn'))}</button>
      </div>
      <div class="set42-row">
        <div class="grow">${esc(t('lang'))}</div>
        <button type="button" class="btn small${lang === 'th' ? ' on pink' : ''}" id="sLangTh">ไทย</button>
        <button type="button" class="btn small${lang === 'en' ? ' on pink' : ''}" id="sLangEn">EN</button>
      </div>
      <div class="set42-row">
        <div class="grow">${esc(t('music'))}</div>
        <button type="button" class="btn small" id="sMusic">${esc(t(musicOn ? 'on' : 'off'))}</button>
      </div>
      <div class="set42-row">
        <div class="grow">${esc(t('sfx'))}</div>
        <button type="button" class="btn small" id="sSfx">${esc(t(sfxOn ? 'on' : 'off'))}</button>
      </div>
      <div class="set42-row">
        <div class="grow">${esc(t('set_toasts'))}<div class="sub">${esc(t('set_toasts_sub'))}</div></div>
        <button type="button" class="btn small" id="sToasts">${esc(t(toastsOn ? 'on' : 'off'))}</button>
      </div>
      <div class="set42-row">
        <div class="grow">${th ? 'ประหยัดแบต / พักเวลาเมื่อพับจอ' : 'Battery Saver / Pause on Blur'}</div>
        <button type="button" class="btn small" id="sBat">${th ? 'แบต' : 'Bat'}: ${esc(t(batOn ? 'on' : 'off'))}</button>
        <button type="button" class="btn small" id="sBlur">${th ? 'พัก' : 'Pause'}: ${esc(t(blurOn ? 'on' : 'off'))}</button>
      </div>
      <div class="set42-row" style="flex-wrap:wrap;gap:6px;">
        <div class="grow" style="min-width:160px;">${esc(t('quality_label'))}<div class="sub">${esc(t('quality_tier_now', { tier: String(this.d.getQualityTier?.() ?? 3) }))}</div></div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          ${(['auto', 'high', 'medium', 'low', 'saver'] as const).map(q => {
            const cur = this.d.getQualityPref?.() ?? 'auto';
            return `<button type="button" class="btn small ${cur === q ? 'gold' : ''}" data-qual="${q}">${esc(t(`quality_${q}`))}</button>`;
          }).join('')}
        </div>
      </div>
      <div class="set42-acts">
        <button type="button" class="btn small mint" id="sSave">${esc(t('save'))}</button>
        <button type="button" class="btn small" id="sExport">${esc(t('export'))}</button>
        <button type="button" class="btn small" id="sImport">${esc(t('import'))}</button>
        <button type="button" class="btn small sky" id="sGuide">${esc(t('guide.open_btn'))}</button>
      </div>
      <div class="set42-acts">
        <button type="button" class="btn small" id="sAcct">${esc(t('p41.account'))}</button>
        <button type="button" class="btn small danger" id="sTitle">${esc(t('quit_title'))}</button>
      </div>
      <p class="note"><b>${esc(t('help_title'))}:</b> ${esc(t('help'))}</p>
      <div style="text-align:center;margin-top:4px;font-size:11.5px;color:var(--ink2)">
        <span id="sVer" role="button" tabindex="0">${APP_VERSION}</span>, ${th ? `วันที่ ${s.time.day} (${weekdayName(weekdayOf(s.time.day), 'th')})` : `Day ${s.time.day} (${weekdayName(weekdayOf(s.time.day), 'en')})`}
      </div>
    `;
    const p = this.d.ui.modal({ title: t('hub.menu'), body, hideMoney: true, wide: true });
    p?.querySelector('#sSaveMgr')?.addEventListener('click', () => void this.d.openSaveManager?.(true));
    p?.querySelector('#sSave')?.addEventListener('click', () => void this.d.save(false));
    p?.querySelector('#sExport')?.addEventListener('click', () => this.d.exportSave());
    p?.querySelector('#sImport')?.addEventListener('click', () => this.d.importSave());
    p?.querySelector('#sGuide')?.addEventListener('click', () => this.openGuide());
    p?.querySelector('#sLangTh')?.addEventListener('click', () => {
      s.lang = 'th';
      try { localStorage.setItem('mae-ploy-chicken-v2:lang', 'th'); } catch { /* ignore */ }
      setLang('th');
      this.d.afterAction();
      this.openMenu();
    });
    p?.querySelector('#sLangEn')?.addEventListener('click', () => {
      s.lang = 'en';
      try { localStorage.setItem('mae-ploy-chicken-v2:lang', 'en'); } catch { /* ignore */ }
      setLang('en');
      this.d.afterAction();
      this.openMenu();
    });
    p?.querySelector('#sMusic')?.addEventListener('click', () => {
      const next = !musicOn;
      s.settings.music = next;
      Prefs.set('music', next);
      this.d.setAudio(next, sfxOn);
      this.d.afterAction();
      this.openMenu();
    });
    p?.querySelector('#sSfx')?.addEventListener('click', () => {
      const next = !sfxOn;
      s.settings.sfx = next;
      Prefs.set('sfx', next);
      this.d.setAudio(musicOn, next);
      this.d.afterAction();
      this.openMenu();
    });
    p?.querySelector('#sToasts')?.addEventListener('click', () => {
      s.settings.toasts = !toastsOn;
      this.d.afterAction();
      this.openMenu();
    });
    p?.querySelector('#sBat')?.addEventListener('click', () => {
      this.d.setBatterySaver(!batOn);
      this.openMenu();
    });
    p?.querySelector('#sBlur')?.addEventListener('click', () => {
      this.d.setPauseOnBlur(!blurOn);
      this.openMenu();
    });
    p?.querySelectorAll<HTMLButtonElement>('[data-qual]').forEach(b => {
      b.addEventListener('click', () => {
        const q = (b.dataset.qual ?? 'auto') as 'auto' | 'high' | 'medium' | 'low' | 'saver';
        this.d.setQualityPref?.(q);
        this.openMenu();
      });
    });
    p?.querySelector('#sAcct')?.addEventListener('click', () => this.openAccount());
    p?.querySelector('#sTitle')?.addEventListener('click', () => { this.d.ui.closeModal(); this.d.returnToTitle(); });
    p?.querySelector('#sVer')?.addEventListener('click', () => {
      this.lastMenuDevTaps++;
      if (this.lastMenuDevTaps >= 5) {
        this.lastMenuDevTaps = 0;
        this.openDevConsole();
      }
    });
  }

  openAccount(mode: 'login' | 'register' = 'login'): void {
    const th = isThai();
    if (Cloud.user) {
      const lp = this.d.ui.modal({
        title: t('p34.acct_title'),
        body: `<p class="note">${esc(t('p34.acct_as', { u: Cloud.user }))}</p>
          <p class="note">${esc(t('save_mgr.independent_note'))}</p>
          <div class="btnrow">
            <button type="button" class="btn small mint" id="acSaveMgr">${esc(t('save_mgr.btn'))}</button>
            <button type="button" class="btn small danger" id="acLogout">${esc(t('p34.acct_logout'))}</button>
          </div>`,
        hideMoney: true,
      });
      lp?.querySelector('#acSaveMgr')?.addEventListener('click', () => {
        void this.d.openSaveManager?.(true);
      });
      lp?.querySelector('#acLogout')?.addEventListener('click', async () => { await Cloud.logout(); this.d.onCloudChanged(); this.d.ui.closeModal(); });
      return;
    }
    const tabBtn = (k: 'login' | 'register', label: string): string =>
      `<button type="button" class="btn small ${mode === k ? 'on' : ''}" data-tab="${k}" role="tab" aria-selected="${mode === k}">${esc(label)}</button>`;
    const body = `
      <div class="tabs" role="tablist">${tabBtn('login', t('p34.acct_login'))}${tabBtn('register', t('p34.acct_register'))}</div>
      <div class="field"><label for="acUser">${esc(t('p34.acct_user'))}</label><input id="acUser" type="text" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false"></div>
      <div class="field"><label for="acPass">${esc(t('p34.acct_pass'))}</label><input id="acPass" type="password" maxlength="72" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></div>
      <div class="btnrow"><button type="button" class="btn small ${mode === 'login' ? 'pink' : 'sky'}" id="acSubmit">${esc(mode === 'login' ? t('p34.acct_login') : t('p34.acct_register'))}</button></div>
      <p class="note">${esc(mode === 'login' ? t('p34.acct_hint_login') : t('p34.acct_hint_register'))}</p>`;
    const p = this.d.ui.modal({ title: t('p34.acct_title'), body, hideMoney: true });
    const userEl = p?.querySelector('#acUser') as HTMLInputElement | null;
    const passEl = p?.querySelector('#acPass') as HTMLInputElement | null;
    p?.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => {
      b.addEventListener('click', () => {
        const next = b.dataset.tab === 'register' ? 'register' : 'login';
        if (next === mode) return;
        const keepU = userEl?.value ?? '';
        this.openAccount(next);
        const nu = document.querySelector<HTMLInputElement>('#modal #acUser');
        if (nu) nu.value = keepU;
      });
    });
    const errMsg = (code?: string): string => {
      const map: Record<string, string> = {
        invalid_credentials: 'invalid', unauthorized: 'invalid', auth: 'invalid',
        username_taken: 'exists', rate_limited: 'rate_limited', locked: 'locked',
        exists: 'exists', bad_user: 'bad_user', bad_pass: 'bad_pass', invalid: 'invalid', network: 'network',
      };
      return t(`p34.acct_err.${map[code ?? ''] ?? 'server'}`);
    };
    const showRecovery = (code: string): void => {
      const rp = this.d.ui.modal({
        title: t('p45.recovery_title'),
        body: `<p class="note">${esc(t('p45.recovery_warn'))}</p><div class="field"><input id="acCode" type="text" readonly value="${esc(code)}"></div>`,
        foot: `<button type="button" class="btn small" id="acCopy">${esc(t('p45.recovery_copy'))}</button><button type="button" class="btn pink" data-ok>OK</button>`,
        hideMoney: true,
      });
      rp?.querySelector('#acCopy')?.addEventListener('click', () => {
        void navigator.clipboard?.writeText(code).then(() => this.d.ui.toast(t('p45.recovery_copied'), 'good'), () => undefined);
      });
      rp?.querySelector('[data-ok]')?.addEventListener('click', () => this.d.ui.closeModal());
    };
    const submitBtn = p?.querySelector('#acSubmit') as HTMLButtonElement | null;
    const submit = async (): Promise<void> => {
      if (submitBtn?.disabled) return;
      const u = (userEl?.value ?? '').trim().toLowerCase();
      const pw = passEl?.value ?? '';
      if (!u || !pw) {
        this.d.ui.toast(th ? 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' : 'Please enter username and password', 'bad');
        return;
      }
      if (!/^[a-z0-9_]{3,20}$/.test(u)) {
        this.d.ui.toast(t('p34.acct_err.bad_user'), 'bad');
        return;
      }
      if (pw.length < 8) {
        this.d.ui.toast(t('p34.acct_err.bad_pass'), 'bad');
        return;
      }
      if (submitBtn) submitBtn.disabled = true;
      const r = await Cloud.auth(mode, u, pw);
      if (submitBtn) submitBtn.disabled = false;
      if (!r.ok) {
        this.d.ui.toast(errMsg(r.error), 'bad');
        return;
      }
      this.d.ui.toast(`${u} ✓`, 'good');
      if (mode === 'register' && r.recoveryCode) {
        this.d.onCloudChanged();
        showRecovery(r.recoveryCode);
      } else {
        // Phase 5.2.10: refresh Title screen to show both independent Local & Cloud buttons (never auto-merge!).
        this.d.onCloudChanged();
        this.d.ui.closeModal();
      }
    };
    submitBtn?.addEventListener('click', () => void submit());
    passEl?.addEventListener('keydown', e => { if (e.key === 'Enter') void submit(); });
  }

  openDevConsole(): void {
    const s = this.d.getState();
    if (!s) return;
    const body = `
      <input class="devbox" id="devInp" type="text" placeholder="help">
      <div class="btnrow"><button type="button" class="btn small pink" id="devRun">Run</button></div>
      <div class="devlog" id="devOut">${esc(getDevHelp().join('\n'))}</div>
    `;
    const p = this.d.ui.modal({ title: 'DEV Console', body, wide: true, hideMoney: true });
    const run = () => {
      const inp = p?.querySelector('#devInp') as HTMLInputElement | null;
      const out = p?.querySelector('#devOut');
      if (!inp || !out) return;
      const r = devRun(s, inp.value);
      out.textContent = r.msg;
      if (r.changed) this.d.afterAction();
      inp.value = '';
    };
    p?.querySelector('#devRun')?.addEventListener('click', run);
    p?.querySelector('#devInp')?.addEventListener('keydown', e => {
      if ((e as KeyboardEvent).key === 'Enter') run();
    });
  }
}
