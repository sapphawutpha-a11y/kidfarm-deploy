/* Strict DOM UI Manager — Phase 5.0 (exact Phase 4.36 HUD / Hub / Quick-Slot / Bike-in-Run fidelity).
 * Preserves Phase 4.36 QA fixes:
 *   #1  dialogState is strictly typed; isBlocking() checks dialogState.lines.length > 0
 *   #6  hasDialog() + advanceDialog() cleanly invoked on Escape
 *   #7  setArrangeMode(true/false) pauses clock via isBlocking()
 *   #16 dialog() silently closes any open #modal & popovers before showing dialogue
 *   #21 #hubPop and #notifPop are mounted as top-level siblings under #ui (no z-index trap)
 *   L8  subscribes to onLangChange() and refreshes HUD, toolbar, and labels immediately
 *   L9  closeToolbar() exposed for Escape handling. */
import { calendar, carriedChicken, maxStamina, nextQuickTool, resolveQuickTools, toolBusy, totalFeed, weekdayOf } from '../core';
import { itemIconSrc, SpriteCanvases, staticIconUrl } from '../assets';
import { isThai, onLangChange, t, tList, weekdayShort } from '../i18n';
import { $, esc, type DialogState, type ModalOptions, type NotifEntry, type PortraitInfo, type UIHostCallbacks } from './dom';
import { coalesceNotif } from './notifUtils';
import { pxIcon } from './pixelIcons';

export const APP_VERSION = 'v6.13.0';

const SVG_LUCK =
  '<svg class="luck-ic" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><circle cx="10" cy="8.5" r="5.5" fill="#d9c2ff" stroke="currentColor" stroke-width="1.6"/><path d="M8 6.5a2.4 2.4 0 0 1 2.2-1.2" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/><path d="M6.2 14.5h7.6l1 2.5H5.2z" fill="#b47a44" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const SVG_RUN =
  '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M11.5 2 5 11h5l-1.5 7L15 9h-5z" fill="currentColor" stroke="#3a2214" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const TOAST_INFO_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='10' fill='%23ffe699' stroke='%235a381d' stroke-width='2'/%3E%3Cpath d='M12 10.5v6M12 7.5v.3' stroke='%235a381d' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E";
const TOAST_OK_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='10' fill='%239ee69a' stroke='%23245c2a' stroke-width='2'/%3E%3Cpath d='M7.5 12.2l3 3 6-6.2' fill='none' stroke='%23245c2a' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E";
const TOAST_BAD_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='10' fill='%23ffb3ab' stroke='%238a2c2a' stroke-width='2'/%3E%3Cpath d='M12 7v6M12 16.5v.3' stroke='%238a2c2a' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E";
const SVG_BELL =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9z" fill="#f7d57c" stroke="#3a2214" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 19a2 2 0 0 0 4 0" fill="none" stroke="#3a2214" stroke-width="1.8" stroke-linecap="round"/></svg>';
const SVG_BROOM =
  '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M15 3l6 6-7.5 7.5-6-6z" fill="#d99a56" stroke="#3a2214" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.5 10.5L3 18l3 3 7.5-4.5z" fill="#f5d27a" stroke="#3a2214" stroke-width="1.6" stroke-linejoin="round"/></svg>';

// Fallback outline SVGs (used only when staticIconUrl is unavailable in headless tests)
const HUB_SVG = {
  people:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6" fill="#f5c6a5" stroke="#3a2214" stroke-width="1.6"/><path d="M5.5 19.5c.8-3.5 3.1-5.5 6.5-5.5s5.7 2 6.5 5.5" fill="#b8533d" stroke="#3a2214" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  animals:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><ellipse cx="12" cy="14" rx="6.2" ry="5.2" fill="#f6d699" stroke="#3a2214" stroke-width="1.6"/><circle cx="15.5" cy="9.2" r="3.1" fill="#f6d699" stroke="#3a2214" stroke-width="1.6"/><path d="M18.3 9.2l2.1.7-2.1 1" fill="#e58d3e" stroke="#3a2214" stroke-width="1.3" stroke-linejoin="round"/><path d="M14.2 6.3c0-1.2 1.2-1.8 1.9-1 .6-.6 1.6 0 1.4 1" fill="#b8533d" stroke="#3a2214" stroke-width="1.2" stroke-linecap="round"/><circle cx="16.4" cy="8.8" r="0.8" fill="#3a2214"/></svg>',
  spirits:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 7c3.6 0 5.6 3.2 5.6 7 0 3.3-2.3 5.5-5.6 5.5S6.4 17.3 6.4 14c0-3.8 2-7 5.6-7z" fill="#fffdf6" stroke="#3a2214" stroke-width="1.6"/><path d="M12 7V4.3m0 0c-1.8-.3-2.6-1.2-2.2-2 1-.3 2.1.3 2.2 2zm0 0c1.8-.3 2.6-1.2 2.2-2-1-.3-2.1.3-2.2 2z" fill="#88c97a" stroke="#3a2214" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10.2" cy="12.6" r="0.9" fill="#3a2214"/><circle cx="13.8" cy="12.6" r="0.9" fill="#3a2214"/></svg>',
  bag:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2z" fill="#e6ba78" stroke="#3a2214" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="#3a2214" stroke-width="1.6"/></svg>',
  album:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 5.5C3 4.7 3.7 4 4.5 4H10c1.1 0 2 .9 2 2v14c0-.8-.7-1.5-1.5-1.5h-6C3.7 18.5 3 17.8 3 17z" fill="#e6c79c" stroke="#3a2214" stroke-width="1.6"/><path d="M21 5.5c0-.8-.7-1.5-1.5-1.5H14c-1.1 0-2 .9-2 2v14c0-.8.7-1.5 1.5-1.5h6c.8 0 1.5-.7 1.5-1.5z" fill="#dce7ef" stroke="#3a2214" stroke-width="1.6"/></svg>',
  guide:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#dcecd2" stroke="#3a2214" stroke-width="1.6"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.7 1c0 1.5-2.3 1.9-2.3 3.4M12 17.2v.2" fill="none" stroke="#3a2214" stroke-width="1.9" stroke-linecap="round"/></svg>',
  settings:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M10.2 2.8h3.6l.6 2.3a7.1 7.1 0 0 1 1.7.7l2-1.2 2.5 2.5-1.2 2c.3.5.5 1.1.7 1.7l2.3.6v3.6l-2.3.6a7.1 7.1 0 0 1-.7 1.7l1.2 2-2.5 2.5-2-1.2a7.1 7.1 0 0 1-1.7.7l-.6 2.3h-3.6l-.6-2.3a7.1 7.1 0 0 1-1.7-.7l-2 1.2-2.5-2.5 1.2-2a7.1 7.1 0 0 1-.7-1.7l-2.3-.6v-3.6l2.3-.6c.2-.6.4-1.2.7-1.7l-1.2-2 2.5-2.5 2 1.2c.5-.3 1.1-.5 1.7-.7z" fill="#d8cbb6" stroke="#3a2214" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="#fff6e0" stroke="#3a2214" stroke-width="1.5"/></svg>',
  arrange:
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" fill="#f5d59c" stroke="#3a2214" stroke-width="1.6" stroke-linejoin="round"/><rect x="8.5" y="13" width="7" height="5" rx="1" fill="#c97d4d" stroke="#3a2214" stroke-width="1.4"/></svg>',
  grid:
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" fill="currentColor"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" fill="currentColor"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" fill="currentColor"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" fill="currentColor"/></svg>',
};

/** Zero-extra-RAM painterly WebP icon renderer for #hubPop (reuses existing STATIC_ICONS assets). */
function hubIconImg(key: string, fallbackSvg: string): string {
  const url = staticIconUrl(key);
  return url ? `<img class="hub-ic" src="${url}" alt="">` : fallbackSvg;
}

const QUICK_PET_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cpath d='M32 56C6 38 4 18 18 11c9-4 14 3 14 7 0-4 5-11 14-7 14 7 12 27-14 45z' fill='%23d46258' stroke='%233a2214' stroke-width='4' stroke-linejoin='round'/%3E%3Cellipse cx='21' cy='21' rx='5' ry='3.5' fill='rgba(255,248,236,0.72)' transform='rotate(-30 21 21)'/%3E%3C/svg%3E";

export class UIManager {
  public dialogState: DialogState | null = null;
  public modalOpen = false;
  public arrangeMode = false;
  private onModalClose: (() => void) | null = null;
  private host: UIHostCallbacks | null = null;
  private notifs: NotifEntry[] = [];
  private nextNotifId = 1;
  private unreadNotifs = 0;
  private notifTab: 'all' | 'farm' | 'quest' | 'sys' = 'all';
  private unsubLang: (() => void) | null = null;
  private initialized = false;
  private fadeTimerIn: ReturnType<typeof setTimeout> | null = null;
  private fadeTimerOut: ReturnType<typeof setTimeout> | null = null;
  private sprinkCallbacks: { onPlace?: () => void; onCancel?: () => void } | null = null;

  init(host: UIHostCallbacks): void {
    this.host = host;
    const ui = $('#ui');
    if (!ui) return;

    ui.innerHTML = `
      <div id="hud" class="hidden">
        <div class="hud-left">
          <div class="card statpill" id="hStamPill">
            <span class="stam-ic" aria-hidden="true">${SVG_RUN}</span>
            <span class="stam" id="hStam"><i></i></span>
          </div>
          <button type="button" class="card squadpill hidden" id="hSquad" aria-label="sprites">
            <img id="hSquadImg" alt="">
            <span class="spbar"><i id="hSquadBar"></i></span>
            <span class="spn" id="hSquadN">0▾</span>
          </button>
          <button type="button" class="card cleanpill hidden" id="hCoopClean" aria-label="coop cleanliness">
            <span class="clean-ic" aria-hidden="true">${SVG_BROOM}</span>
            <span class="clean-bar"><i id="hCoopCleanBar"></i></span>
            <span class="clean-txt" id="hCoopCleanTxt">100%</span>
          </button>
          <span class="tag hidden" id="hGoalChip"></span>
        </div>
        <div class="hud-right">
          <div class="hud-time-row">
            <button type="button" class="luckpill hidden" id="hLuckBadge" aria-label="fortune"></button>
            <button type="button" class="card timepill" id="hTimeBtn">
              <span id="hTime">06:00</span>
              <span class="hud-date-chip" id="hDateTop"></span>
              <span class="wx" id="hWx"></span>
            </button>
          </div>
          <div class="hud-money-row">
            <span class="card moneypill" id="hMoneyPill"><img id="hCoinImg" alt=""><span id="hMoney">0</span></span>
            <button type="button" class="card bellbtn" id="hBell" aria-label="notifications">
              ${SVG_BELL}
              <span class="badge hidden" id="hBellN">0</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Bug #21 fix: #notifPop, #hubPop, and #spBox are direct children of #ui, NOT trapped inside #rightDock -->
      <div id="spBox" class="card hidden" role="dialog" aria-label="spirits"></div>
      <div id="notifPop" class="card hidden" role="dialog" aria-label="notifications"></div>
      <div id="hubPop" class="hidden" role="menu">
        <div class="hub-date" id="hDate"></div>
        <span class="luck hidden" id="hLuck"></span>
        <div class="hub-grid hub-grid-2">
          <button class="iconbtn" id="hStPeople" type="button">${hubIconImg('p_f_0_0', HUB_SVG.people)}<span class="hl" id="lblStPeople"></span></button>
          <button class="iconbtn" id="hStAnimals" type="button">${hubIconImg('hen_native_0', HUB_SVG.animals)}<span class="hl" id="lblStAnimals"></span></button>
          <button class="iconbtn" id="hStSpirits" type="button">${hubIconImg('sp_hom_walk_0', HUB_SVG.spirits)}<span class="hl" id="lblStSpirits"></span></button>
          <button class="iconbtn" id="hBag" type="button">${hubIconImg('icon_bag_1', HUB_SVG.bag)}<span class="hl" id="lblBag"></span></button>
          <button class="iconbtn" id="hAlbum" type="button">${hubIconImg('deco423_diary', HUB_SVG.album)}<span class="hl" id="lblAlbum"></span></button>
          <button class="iconbtn" id="hGuide" type="button">${hubIconImg('board_calendar', HUB_SVG.guide)}<span class="hl" id="lblGuide"></span></button>
          <button class="iconbtn hidden" id="hArrange" type="button">${hubIconImg('house', HUB_SVG.arrange)}<span class="hl" id="lblArrange"></span></button>
          <button class="iconbtn" id="hCal" type="button">${hubIconImg('deco423_wall_calendar', HUB_SVG.guide)}<span class="hl" id="lblCal"></span></button>
          <button class="iconbtn" id="hMenu" type="button">${hubIconImg('tool_hammer', HUB_SVG.settings)}<span class="hl" id="lblSettings"></span></button>
        </div>
      </div>

      <div id="toolbar" class="hidden" role="menu"></div>

      <div id="rightDock" class="hidden">
        <button type="button" id="hHub" aria-haspopup="true" aria-expanded="false">
          ${HUB_SVG.grid}
          <span id="hMenuLbl"></span>
        </button>
        <button type="button" id="tToolsToggle" aria-haspopup="true" aria-expanded="false" aria-label="tools">
          <img id="tCurToolImg" alt="">
          <img class="seed-sub hidden" id="tCurSeedSub" alt="">
          <span class="badge hidden" id="tCurToolN"></span>
        </button>
      </div>

      <div id="toolname" class="hidden"></div>

      <div id="dialog" class="hidden" role="dialog" aria-live="polite">
        <div class="portrait"></div>
        <div class="box"><div class="name"></div><div class="text"></div><div class="more">▼</div></div>
      </div>

      <div id="modal" class="hidden"></div>

      <div id="furnBar425" role="toolbar" aria-label="arrange furniture">
        <div class="furn-top"><span id="furnName430"></span><span id="furnHint430"></span></div>
        <div class="furn-btns" id="furnBtns430"></div>
      </div>

      <div id="sprinkBar" class="hidden" role="toolbar" aria-label="place sprinkler"></div>

      <div id="touch" class="hidden">
        <div id="joyZone" aria-hidden="true"></div>
        <div class="joy-base" id="joyBase" aria-label="analog joystick">
          <div class="joy-ring"></div>
          <div class="joy-arrows"><span>▲</span><span>▼</span><span>◀</span><span>▶</span></div>
          <div class="joy-knob" id="joyKnob"></div>
        </div>
        <button class="run-confirm" id="tRunConfirm" type="button" aria-label="sprint">${SVG_RUN}<img class="bike422" alt=""><span id="tRunLbl"></span></button>
        <button class="quick420" id="tSlot420" type="button" aria-label="swap tool"><span class="swap-ic" aria-hidden="true"><svg viewBox="0 0 16 16" width="11" height="11"><path d="M2.5 5.5h9.5m0 0L9.5 3m2.5 2.5L9.5 8M13.5 10.5H4m0 0L6.5 8M4 10.5L6.5 13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></span><img id="tSlotImg420" alt=""><img class="seed-sub hidden" id="tSlotSeed420" alt=""><span class="swap-cnt hidden" id="tSlotCnt420"></span><span class="swap-lbl" id="tSlotLbl420"></span></button>
        <button class="act" id="tAct" type="button" aria-label="action"><span id="tActLbl"></span></button>
        <button class="sbtn whis hidden" id="tWhis" type="button"></button>
        <button class="sbtn thr hidden" id="tThr" type="button"></button>
      </div>
      <!-- Legacy hidden bike button (bike merged back into long-press #tRunConfirm!) -->
      <button id="tBike420" class="hidden" type="button" aria-hidden="true"><img id="tBikeImg420" alt=""></button>

      <div id="signPlate" class="hidden" role="status"></div>
      <div id="save42" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 3h11l3 3v15H5z" fill="#f6cc5f" stroke="#3a2214" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="4" width="7" height="5" fill="#fff8ee" stroke="#3a2214" stroke-width="1.3"/><rect x="8" y="13" width="8" height="6" fill="#fff8ee" stroke="#3a2214" stroke-width="1.3"/></svg></div>
      <div id="fade"></div>
    `;

    this.bindEvents();
    this.bindTouch();
    this.unsubLang?.();
    this.unsubLang = onLangChange(() => {
      this.refreshHUD();
      this.refreshStaticLabels();
      if (this.sprinkCallbacks) {
        this.setSprinklerMoveMode(true, this.sprinkCallbacks.onPlace, this.sprinkCallbacks.onCancel);
      }
      const tb = $('#toasts');
      if (tb) tb.innerHTML = '';
    });
    this.refreshStaticLabels();
    this.initialized = true;
  }

  private bindEvents(): void {
    $('#hStPeople')?.addEventListener('click', () => { this.setHub(false); this.host?.openStatus('people'); });
    $('#hStAnimals')?.addEventListener('click', () => { this.setHub(false); this.host?.openStatus('animals'); });
    $('#hStSpirits')?.addEventListener('click', () => { this.setHub(false); this.host?.openStatus('spirits'); });
    $('#hBag')?.addEventListener('click', () => { this.setHub(false); this.host?.openInventory(); });
    $('#hAlbum')?.addEventListener('click', () => { this.setHub(false); this.host?.openCompendium(); });
    $('#hGuide')?.addEventListener('click', () => { this.setHub(false); this.host?.openGuide(); });
    $('#hMenu')?.addEventListener('click', () => { this.setHub(false); this.host?.openMenu(); });
    $('#hCal')?.addEventListener('click', () => { this.setHub(false); this.host?.openCalendar?.(); });
    $('#hArrange')?.addEventListener('click', () => { this.setHub(false); this.host?.onEnterArrange?.(); });

    $('#hHub')?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.hasDialog()) return;
      this.setNotifOpen(false);
      this.setToolbarOpen(false);
      this.setHub(!this.isHubOpen());
    });
    $('#hBell')?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.hasDialog()) return;
      const opening = !this.isNotifOpen();
      if (opening && this.modalOpen) this.closeModal(true);
      this.setHub(false);
      this.setToolbarOpen(false);
      this.setNotifOpen(opening);
    });
    $('#tToolsToggle')?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.hasDialog()) return;
      this.setHub(false);
      this.setNotifOpen(false);
      this.host?.openToolsPanel('act');
    });
    $('#hTimeBtn')?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.hasDialog()) return;
      const s = this.host?.getState();
      if (!s) return;
      if (this.host?.openCalendar) this.host.openCalendar();
      else if (s.luck.known) this.host?.openFortune();
      else this.toast(`${this.dateText()} (${t(`weather.${s.weather.today}`)})`);
    });
    $('#hLuckBadge')?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.hasDialog()) return;
      this.host?.openFortune();
    });
    $('#hLuck')?.addEventListener('click', () => { this.setHub(false); this.host?.openFortune(); });
    $('#hSquad')?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.hasDialog()) return;
      this.setHub(false);
      this.setNotifOpen(false);
      this.setToolbarOpen(false);
      this.setSpBoxOpen(!this.isSpBoxOpen());
    });
    $('#hCoopClean')?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.hasDialog()) return;
      const s = this.host?.getState();
      if (!s) return;
      const cl = Math.round(s.coop.clean);
      const th = isThai();
      const hint = cl < 70
        ? (th ? `ความสะอาดเล้าไก่ ${cl}% · ใช้ไม้กวาดเพื่อทำความสะอาด!` : `Coop clean ${cl}% · Use the Broom to sweep!`)
        : (th ? `ความสะอาดเล้าไก่ ${cl}% · สะอาดดี` : `Coop clean ${cl}% · Nice and clean`);
      this.toast(hint, cl < 40 ? 'bad' : '', itemIconSrc('broom') || undefined);
    });
    $('#dialog')?.addEventListener('click', () => this.advanceDialog());
    $('#modal')?.addEventListener('click', e => {
      if ((e.target as HTMLElement)?.id === 'modal') this.closeModal();
    });

    document.addEventListener('pointerdown', e => {
      const target = e.target as HTMLElement | null;
      if (this.isHubOpen() && !target?.closest('#hubPop,#hHub')) this.setHub(false);
      if (this.isNotifOpen() && !target?.closest('#notifPop,#hBell')) this.setNotifOpen(false);
      if (this.isSpBoxOpen() && !target?.closest('#spBox,#hSquad')) this.setSpBoxOpen(false);
      if (this.isToolbarOpen() && !target?.closest('#toolbar,#tToolsToggle')) this.setToolbarOpen(false);
    });
  }

  private bindTouch(): void {
    const zone = $('#joyZone');
    const base = $('#joyBase');
    const knob = $('#joyKnob');
    const runBtn = $('#tRunConfirm');
    const slotBtn = $('#tSlot420');
    if (!zone || !base || !knob || !runBtn) return;

    let joyPtr: number | null = null;
    let originX = 0;
    let originY = 0;
    let atEdge = false;
    let bikeTimer: ReturnType<typeof setTimeout> | null = null;
    let bikeFired = false;

    const getMaxR = () => Math.max(16, ((base.clientWidth || 108) - (knob.clientWidth || 44)) / 2 - 2);
    const syncRun = () => {
      const spr = !!this.host?.isSprinting();
      const riding = !!this.host?.isRidingBike();
      runBtn.classList.toggle('ready', atEdge || spr);
      runBtn.classList.toggle('locked', spr);
      runBtn.classList.toggle('bike422on', riding);
      const bikeImg = runBtn.querySelector('img.bike422') as HTMLImageElement | null;
      if (bikeImg && (!bikeImg.getAttribute('src') || bikeImg.getAttribute('src')!.startsWith('data:image/svg'))) {
        const src = itemIconSrc('tv_bicycle') || itemIconSrc('bicycle');
        if (src) bikeImg.src = src;
      }
      const lbl = $('#tRunLbl');
      if (lbl) lbl.textContent = riding ? t('p422.run_bike') : spr ? t('run_locked') : t('run_btn');
    };
    const updateJoy = (cx: number, cy: number) => {
      const maxR = getMaxR();
      let dx = cx - originX;
      let dy = cy - originY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const mag = Math.min(1, dist / maxR);
      if (mag > 0.14) this.host?.onAnalog(dx / maxR, dy / maxR, true);
      else this.host?.onAnalog(0, 0, false);
      atEdge = dist >= maxR * 0.9;
      if (this.host?.isSprinting() && dist < maxR * 0.5) this.host.onToggleSprint(false);
      syncRun();
    };
    const resetJoy = () => {
      joyPtr = null;
      atEdge = false;
      base.classList.remove('active', 'floating');
      base.style.removeProperty('--jx');
      base.style.removeProperty('--jy');
      knob.style.transform = 'translate(0px, 0px)';
      this.host?.onAnalog(0, 0, false);
      this.host?.onToggleSprint(false);
      syncRun();
    };
    const startJoy = (e: PointerEvent, floating: boolean) => {
      if (joyPtr !== null) return;
      e.preventDefault();
      this.host?.unlockAudio();
      this.autoCollapseOnMove();
      joyPtr = e.pointerId;
      if (floating) {
        const pad = 66;
        originX = Math.max(pad, Math.min(window.innerWidth * 0.5 - 24, e.clientX));
        originY = Math.max(80, Math.min(window.innerHeight - 138, e.clientY));
        base.classList.add('floating');
        base.style.setProperty('--jx', `${originX}px`);
        base.style.setProperty('--jy', `${originY}px`);
      } else {
        const r = base.getBoundingClientRect();
        originX = r.left + r.width / 2;
        originY = r.top + r.height / 2;
      }
      base.classList.add('active');
      try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      updateJoy(e.clientX, e.clientY);
    };
    zone.addEventListener('pointerdown', e => startJoy(e, true));
    zone.addEventListener('pointermove', e => { if (joyPtr === e.pointerId) updateJoy(e.clientX, e.clientY); });
    zone.addEventListener('pointerup', e => { if (joyPtr === e.pointerId) resetJoy(); });
    zone.addEventListener('pointercancel', e => { if (joyPtr === e.pointerId) resetJoy(); });
    zone.addEventListener('lostpointercapture', e => { if (joyPtr === e.pointerId) resetJoy(); });
    base.addEventListener('pointerdown', e => startJoy(e, false));
    base.addEventListener('pointermove', e => { if (joyPtr === e.pointerId) updateJoy(e.clientX, e.clientY); });
    base.addEventListener('pointerup', e => { if (joyPtr === e.pointerId) resetJoy(); });
    base.addEventListener('pointercancel', e => { if (joyPtr === e.pointerId) resetJoy(); });
    base.addEventListener('lostpointercapture', e => { if (joyPtr === e.pointerId) resetJoy(); });
    window.addEventListener('blur', () => { if (joyPtr !== null) resetJoy(); });

    // 4.36 merged Run + Bicycle: tap = sprint toggle, long-press (0.5s) = toggle bicycle!
    runBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (this.isBlocking()) return;
      this.host?.unlockAudio();
      bikeFired = false;
      if (bikeTimer) clearTimeout(bikeTimer);
      bikeTimer = setTimeout(() => {
        bikeTimer = null;
        bikeFired = true;
        if (this.isBlocking()) return;
        this.host?.onToggleSprint(false);
        this.host?.onToggleBike();
        syncRun();
      }, 500);
    });
    const endRun = (cancel: boolean) => {
      if (bikeTimer) {
        clearTimeout(bikeTimer);
        bikeTimer = null;
        if (!cancel && !bikeFired && !this.isBlocking()) {
          this.host?.onToggleSprint(!this.host.isSprinting());
          this.host?.sfx('ui');
          syncRun();
        }
      }
    };
    runBtn.addEventListener('pointerup', () => endRun(false));
    runBtn.addEventListener('pointercancel', () => endRun(true));
    runBtn.addEventListener('pointerleave', () => endRun(true));

    // 4.36 Quick-slot button: tap = execute quick slot, long-press (0.5s) = open Tools modal on 'slot' tab!
    if (slotBtn) {
      let slotTimer: ReturnType<typeof setTimeout> | null = null;
      let slotLong = false;
      slotBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        if (this.isBlocking()) return;
        this.host?.unlockAudio();
        slotLong = false;
        if (slotTimer) clearTimeout(slotTimer);
        slotTimer = setTimeout(() => {
          slotTimer = null;
          slotLong = true;
          if (this.isBlocking()) return;
          this.host?.openToolsPanel('slot');
        }, 500);
      });
      const endSlot = (cancel: boolean) => {
        if (slotTimer) {
          clearTimeout(slotTimer);
          slotTimer = null;
          if (!cancel && !slotLong && !this.isBlocking()) this.host?.onQuickSlot();
        }
      };
      slotBtn.addEventListener('pointerup', () => endSlot(false));
      slotBtn.addEventListener('pointercancel', () => endSlot(true));
      slotBtn.addEventListener('pointerleave', () => endSlot(true));
    }

    $('#tAct')?.addEventListener('pointerdown', e => {
      e.preventDefault();
      this.host?.unlockAudio();
      this.host?.onAction();
    });
    $('#tWhis')?.addEventListener('pointerdown', e => { e.preventDefault(); this.host?.onWhistle(); });
    $('#tThr')?.addEventListener('pointerdown', e => { e.preventDefault(); this.host?.onThrow(); });
  }

  refreshStaticLabels(): void {
    const set = (id: string, txt: string) => { const el = $(id); if (el) el.textContent = txt; };
    const th = isThai();
    set('#hMenuLbl', t('menu_btn'));
    set('#tActLbl', th ? 'ใช้' : 'Use');
    set('#lblStPeople', th ? 'คน' : 'People');
    set('#lblStAnimals', th ? 'สัตว์' : 'Animals');
    set('#lblStSpirits', th ? 'ภูติ' : 'Spirits');
    set('#lblBag', t('hub.bag'));
    set('#lblAlbum', th ? 'สมุดภาพ' : 'Album');
    set('#lblGuide', th ? 'คู่มือ' : 'Guide');
    set('#lblCal', th ? 'ปฏิทิน' : 'Calendar');
    set('#lblSettings', t('hub.menu'));
    set('#lblArrange', th ? 'จัดแต่งบ้าน' : 'Arrange House');
    set('#tRunLbl', this.host?.isRidingBike() ? t('p422.run_bike') : t('run_btn'));
    const coin = $('#hCoinImg') as HTMLImageElement | null;
    if (coin) coin.src = itemIconSrc('coin');
    const bike = $('#tBikeImg420') as HTMLImageElement | null;
    const bikeIcon = itemIconSrc('tv_bicycle');
    if (bike && bikeIcon) bike.src = bikeIcon;
    const runBike = $('#tRunConfirm img.bike422') as HTMLImageElement | null;
    if (runBike && bikeIcon) runBike.src = bikeIcon;
    this.refreshQuickSlot();
  }

  showHUD(on: boolean): void {
    if (!on) document.body.classList.remove('fishing-mode');
    for (const id of ['#hud', '#rightDock', '#toolname']) {
      $(id)?.classList.toggle('hidden', !on);
    }
    this.showTouch(on && !!this.host?.isTouch());
    if (!on) {
      this.setHub(false);
      this.setNotifOpen(false);
      this.setSpBoxOpen(false);
      this.setToolbarOpen(false);
    }
  }

  /** Keeps native top-left (stamina+spirit) & top-right (clock+money+bell) #hud visible in FishingScene while hiding farm dock/touch controls. */
  setFishingHudMode(on: boolean): void {
    document.body.classList.toggle('fishing-mode', on);
    if (on) {
      $('#hud')?.classList.remove('hidden');
      $('#rightDock')?.classList.add('hidden');
      $('#toolname')?.classList.add('hidden');
      this.showTouch(false);
      this.setHub(false);
      this.setNotifOpen(false);
      this.setSpBoxOpen(false);
      this.setToolbarOpen(false);
      this.refreshHUD();
    } else {
      this.showHUD(true);
      this.refreshHUD();
    }
  }

  /** Hides World HUD, dock, and touch controls cleanly while full-screen mini scenes (e.g. ChickenRaceScene) run. */
  setMiniSceneHudMode(on: boolean): void {
    document.body.classList.toggle('mini-scene-mode', on);
    if (on) {
      $('#hud')?.classList.add('hidden');
      $('#rightDock')?.classList.add('hidden');
      $('#toolname')?.classList.add('hidden');
      this.showTouch(false);
      this.setHub(false);
      this.setNotifOpen(false);
      this.setSpBoxOpen(false);
      this.setToolbarOpen(false);
    } else {
      this.showHUD(true);
      this.refreshHUD();
    }
  }

  showTouch(on: boolean): void {
    $('#touch')?.classList.toggle('hidden', !on);
  }

  refreshHUD(): void {
    const s = this.host?.getState();
    if (!s || !this.initialized) return;
    const cal = calendar(s.time.day);
    const floor = this.host?.getFloor();
    const floorSfx = floor != null ? ` (${t('floor', { n: floor })})` : '';
    const dateStr = `${this.dateText()}${floorSfx}`;
    const hDate = $('#hDate');
    if (hDate) hDate.textContent = dateStr;
    const dtTop = $('#hDateTop');
    if (dtTop) dtTop.textContent = `${weekdayShort(weekdayOf(s.time.day))} ${cal.date}/${cal.season + 1}/${cal.year}${floorSfx}`;

    const luckNames = tList('luck');
    const lk = $('#hLuck');
    if (lk) {
      lk.classList.toggle('hidden', !s.luck.known);
      if (s.luck.known) {
        lk.textContent = t('luck_hud', { l: luckNames[s.luck.today + 2] ?? '' });
        lk.dataset.l = String(s.luck.today);
      }
    }
    const lkb = $('#hLuckBadge');
    if (lkb) {
      lkb.classList.toggle('hidden', !s.luck.known);
      if (s.luck.known) {
        lkb.innerHTML = `${SVG_LUCK}<span>${esc(luckNames[s.luck.today + 2] ?? '')}</span>`;
        lkb.dataset.l = String(s.luck.today);
      }
    }

    const m = ((s.time.min % 1440) + 1440) % 1440;
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(Math.floor((m % 60) / 10) * 10).padStart(2, '0');
    const hTime = $('#hTime');
    if (hTime) hTime.textContent = `${hh}:${mm}`;
    const wx = $('#hWx');
    if (wx) {
      const wxKey = s.weather.today === 'sunny' ? 'sunny' : s.weather.today;
      const wxTxt = t(`weather.${wxKey}`);
      wx.textContent = wxTxt !== `weather.${wxKey}` ? wxTxt : t('weather.sunny');
      wx.className = `wx ${wxKey}`;
    }
    const money = $('#hMoney');
    if (money) money.textContent = s.player.money.toLocaleString();

    const stam = $('#hStam');
    if (stam && stam.firstElementChild) {
      const mStam = Math.max(1, maxStamina(s));
      const pct = Math.max(0, Math.min(100, (s.player.stamina / mStam) * 100));
      (stam.firstElementChild as HTMLElement).style.width = `${pct}%`;
      stam.classList.toggle('low', s.player.stamina < Math.max(20, mStam * 0.25));
    }

    const chip = $('#hGoalChip');
    if (chip) {
      const cc = carriedChicken(s);
      if (cc) {
        chip.classList.remove('hidden');
        chip.textContent = `${t('carrying_hint')}: ${cc.name}`;
      } else {
        chip.classList.add('hidden');
      }
    }

    this.refreshStaticLabels();
    this.refreshToolbar();
    this.refreshSquad();
    this.refreshBikeButton();
    this.refreshQuickSlot();

    const cleanPill = $('#hCoopClean');
    if (cleanPill) {
      const inCoop = this.host?.getCurrentRoom?.() === 'coop';
      cleanPill.classList.toggle('hidden', !inCoop);
      if (inCoop) {
        const cl = Math.max(0, Math.min(100, Math.round(s.coop.clean)));
        cleanPill.classList.toggle('warn', cl < 70 && cl >= 40);
        cleanPill.classList.toggle('dirty', cl < 40);
        const bar = $('#hCoopCleanBar') as HTMLElement | null;
        if (bar) bar.style.width = `${cl}%`;
        const txt = $('#hCoopCleanTxt');
        if (txt) txt.textContent = cl < 40 ? `${cl}% !` : `${cl}%`;
      }
    }
  }

  dateText(): string {
    const s = this.host?.getState();
    if (!s) return '';
    const cal = calendar(s.time.day);
    const wds = tList('weekday');
    const seasons = tList('seasons');
    return t('date_fmt', {
      wd: wds[weekdayOf(s.time.day)] ?? '',
      year: cal.year,
      season: seasons[cal.season] ?? '',
      date: cal.date,
    });
  }

  refreshBikeButton(): void {
    const rb = $('#tRunConfirm');
    if (!rb) return;
    const riding = !!this.host?.isRidingBike();
    rb.classList.toggle('bike422on', riding);
    const bikeImg = rb.querySelector('img.bike422') as HTMLImageElement | null;
    if (bikeImg && (!bikeImg.getAttribute('src') || bikeImg.getAttribute('src')!.startsWith('data:image/svg'))) {
      const src = itemIconSrc('tv_bicycle') || itemIconSrc('bicycle');
      if (src) bikeImg.src = src;
    }
    const lbl = $('#tRunLbl');
    if (lbl) lbl.textContent = riding ? t('p422.run_bike') : this.host?.isSprinting() ? t('run_locked') : t('run_btn');
  }

  private toolNameTimer: ReturnType<typeof setTimeout> | null = null;

  flashToolName(label: string): void {
    const el = $('#toolname');
    if (!el) return;
    el.textContent = label;
    el.classList.remove('hidden');
    el.classList.add('show');
    if (this.toolNameTimer) clearTimeout(this.toolNameTimer);
    this.toolNameTimer = setTimeout(() => {
      this.toolNameTimer = null;
      el.classList.remove('show');
    }, 1150);
  }

  refreshQuickSlot(): void {
    const s = this.host?.getState();
    const img = $('#tSlotImg420') as HTMLImageElement | null;
    const seedSub = $('#tSlotSeed420') as HTMLImageElement | null;
    const cntEl = $('#tSlotCnt420');
    const lbl = $('#tSlotLbl420');
    if (!s || !img || !this.host) return;
    const tools = this.host.getTools();
    const curTool = tools[this.host.getToolIdx()] ?? 'hand';
    const quickList = resolveQuickTools(s, tools);
    const nextId = nextQuickTool(s, tools, curTool);
    const seedType = this.host.getSeedType() || 'morning_glory';

    const src =
      nextId === 'hold'
        ? itemIconSrc('icon_hold423') || itemIconSrc('tool_hand') || QUICK_PET_SVG
        : itemIconSrc(`tool_${nextId}`) || itemIconSrc(nextId) || QUICK_PET_SVG;
    img.src = src;

    if (seedSub) {
      const sSrc = nextId === 'seed' ? itemIconSrc(`crop_${seedType}`) : '';
      seedSub.classList.toggle('hidden', !sSrc);
      if (sSrc) seedSub.src = sSrc;
    }

    let cnt = '';
    if (nextId === 'feed') cnt = String(totalFeed(s));
    else if (nextId === 'medicine' || nextId === 'food_pet') cnt = String(s.inv[nextId] ?? 0);
    else if (nextId === 'seed') cnt = String(s.inv[`seed_${seedType}`] ?? 0);
    else if (quickList.length > 1) {
      const pos = quickList.indexOf(curTool);
      cnt = `${pos >= 0 ? pos + 1 : 1}/${quickList.length}`;
    }
    if (cntEl) {
      cntEl.classList.toggle('hidden', cnt === '');
      cntEl.textContent = cnt;
    }
    if (lbl) lbl.textContent = isThai() ? 'สลับ' : 'Swap';
  }

  private whistleNearby = false;

  setWhistleNearby(near: boolean): void {
    this.whistleNearby = near;
    const s = this.host?.getState();
    const inFishing = document.body.classList.contains('fishing-mode');
    const show = !inFishing && !!(s && s.spirits.length > 0) && near;
    $('#tWhis')?.classList.toggle('hidden', !show);
  }

  refreshSquad(): void {
    const s = this.host?.getState();
    const el = $('#hSquad');
    const inFishing = document.body.classList.contains('fishing-mode');
    const spInfo = this.host?.getSpiritCounts();
    const has = !inFishing && !!(s && s.spirits.length > 0 && spInfo);
    const near = this.host?.hasCallableSpiritNearby ? this.host.hasCallableSpiritNearby() : this.whistleNearby;
    this.whistleNearby = near;
    el?.classList.toggle('hidden', !has);
    $('#tWhis')?.classList.toggle('hidden', !has || !near);
    $('#tThr')?.classList.toggle('hidden', !has || !Object.values(spInfo?.counts ?? {}).some(c => c.f > 0));
    if (!has || !el || !spInfo) return;

    const selTy = spInfo.selType;
    const totalF = Object.values(spInfo.counts).reduce((sum, c) => sum + c.f, 0);
    const totalAll = Object.values(spInfo.counts).reduce((sum, c) => sum + c.all, 0);
    const totalEn = s.spirits.reduce((sum, sp) => sum + (sp.en ?? 100), 0);
    const avgEnPct = Math.max(0, Math.min(100, Math.round(totalEn / Math.max(1, totalAll))));
    const sqImg = $('#hSquadImg') as HTMLImageElement | null;
    if (sqImg) sqImg.src = staticIconUrl(`sp_${selTy}_walk_0`) || staticIconUrl(`sp_${selTy}_0`) || SpriteCanvases[`sp_${selTy}_0_0`]?.toDataURL() || '';
    const sqBar = $('#hSquadBar') as HTMLElement | null;
    if (sqBar) sqBar.style.width = `${avgEnPct}%`;
    const sqN = $('#hSquadN');
    if (sqN) sqN.textContent = `${totalF}/${totalAll}▾`;
    if (this.isSpBoxOpen()) this.renderSpBox();

    const tw = $('#tWhis');
    if (tw) {
      const whistleIcon = staticIconUrl('icon_spirit_whistle');
      tw.innerHTML = `${whistleIcon ? `<img src="${whistleIcon}" alt="">` : ''}<span>${esc(t('whistle'))}</span>`;
    }
    const tt = $('#tThr');
    if (tt) {
      const selIcon = staticIconUrl(`sp_${selTy}_walk_0`) || staticIconUrl(`sp_${selTy}_0`) || SpriteCanvases[`sp_${selTy}_0_0`]?.toDataURL() || '';
      tt.innerHTML = `${selIcon ? `<img src="${selIcon}" alt="">` : ''}<span>${esc(t('throw'))}</span>`;
    }
  }

  refreshToolbar(): void {
    const s = this.host?.getState();
    const tb = $('#toolbar');
    if (!s || !tb || !this.host) return;
    const tools = this.host.getTools();
    const toolIdx = this.host.getToolIdx();
    const seedType = this.host.getSeedType();

    tb.innerHTML = tools
      .map((tool, i) => {
        let n = '';
        if (tool === 'seed') n = String(s.inv[`seed_${seedType}`] ?? 0);
        if (tool === 'feed') n = String(totalFeed(s));
        else if (tool === 'medicine' || tool === 'food_pet') n = String(s.inv[tool] ?? 0);
        const empty = n === '0' ? ' empty422' : '';
        const icon = itemIconSrc(`tool_${tool}`) || itemIconSrc(tool);
        const seedSub = tool === 'seed' ? itemIconSrc(`crop_${seedType}`) : '';
        const lvNum = (s.tools as Record<string, number>)[tool] ?? 0;
        const lv = lvNum > 0 ? `<span class="lv l${lvNum}"></span>` : '';
        const busy = toolBusy(s, tool) ? ' busy' : '';
        return `<button type="button" class="slot${i === toolIdx ? ' sel' : ''}${busy}${empty}" data-i="${i}" aria-label="${esc(t(`tools.${tool}`))}"><span class="k">${i + 1}</span>${icon ? `<img src="${icon}" alt="">` : ''}${seedSub ? `<img class="seed-sub" src="${seedSub}" alt="">` : ''}${lv}<span class="n">${n}</span></button>`;
      })
      .join('');
    tb.querySelectorAll<HTMLButtonElement>('.slot').forEach(b => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        if (i === this.host!.getToolIdx() && this.host!.getTools()[i] === 'seed') this.host!.cycleSeed();
        else {
          this.host!.selectTool(i);
          this.setToolbarOpen(false);
        }
      });
    });

    const curTool = tools[toolIdx] ?? 'hand';
    const curImg = $('#tCurToolImg') as HTMLImageElement | null;
    if (curImg) {
      curImg.src = itemIconSrc(`tool_${curTool}`) || itemIconSrc(curTool) || QUICK_PET_SVG;
      curImg.alt = t(`tools.${curTool}`);
    }
    const curSeed = $('#tCurSeedSub') as HTMLImageElement | null;
    if (curSeed) {
      const sSrc = curTool === 'seed' ? itemIconSrc(`crop_${seedType}`) : '';
      curSeed.classList.toggle('hidden', !sSrc);
      if (sSrc) curSeed.src = sSrc;
    }
    const curN = $('#tCurToolN');
    if (curN) {
      let cn = '';
      if (curTool === 'seed') cn = String(s.inv[`seed_${seedType}`] ?? 0);
      else if (curTool === 'feed') cn = String(totalFeed(s));
      else if (curTool === 'medicine' || curTool === 'food_pet') cn = String(s.inv[curTool] ?? 0);
      curN.classList.toggle('hidden', cn === '');
      if (cn !== '') curN.textContent = cn;
    }
  }

  // ---------- Popovers (top-level siblings, never trapped in stacking contexts) ----------
  isHubOpen(): boolean {
    const hp = $('#hubPop');
    return !!(hp && !hp.classList.contains('hidden'));
  }

  setHub(open: boolean): void {
    const hp = $('#hubPop');
    if (open) {
      const inHouse = this.host?.getCurrentRoom?.() === 'house';
      $('#hArrange')?.classList.toggle('hidden', !inHouse);
      $('#hCal')?.classList.toggle('hidden', inHouse);
    }
    hp?.classList.toggle('hidden', !open);
    $('#hHub')?.setAttribute('aria-expanded', String(open));
    this.syncDrawerClass();
  }

  isNotifOpen(): boolean {
    const np = $('#notifPop');
    return !!(np && !np.classList.contains('hidden'));
  }

  setNotifOpen(open: boolean): void {
    const np = $('#notifPop');
    if (!np) return;
    np.classList.toggle('hidden', !open);
    if (open) {
      this.unreadNotifs = 0;
      this.updateBellBadge();
      this.renderNotifs();
    }
  }

  isToolbarOpen(): boolean {
    const tb = $('#toolbar');
    return !!(tb && !tb.classList.contains('hidden'));
  }

  setToolbarOpen(open: boolean): void {
    const tb = $('#toolbar');
    tb?.classList.toggle('hidden', !open);
    $('#tToolsToggle')?.setAttribute('aria-expanded', String(open));
    this.syncDrawerClass();
  }

  closeToolbar(): void {
    this.setToolbarOpen(false);
  }

  isSpBoxOpen(): boolean {
    const sb = $('#spBox');
    return !!(sb && !sb.classList.contains('hidden'));
  }

  setSpBoxOpen(open: boolean): void {
    const sb = $('#spBox');
    if (!sb) return;
    sb.classList.toggle('hidden', !open);
    if (open) this.renderSpBox();
  }

  private renderSpBox(): void {
    const sb = $('#spBox');
    const s = this.host?.getState();
    if (!sb || !s) return;
    const th = isThai();
    const rows = s.spirits
      .map(sp => {
        const ic = staticIconUrl(`sp_${sp.type}_walk_0`) || staticIconUrl(`sp_${sp.type}_0`) || SpriteCanvases[`sp_${sp.type}_0_0`]?.toDataURL() || '';
        const job = s.p42.jobs[String(sp.id)] ?? 'none';
        const en = Math.max(0, Math.min(100, Math.round(sp.en ?? 100)));
        const happy = Math.max(0, Math.min(100, Math.round(sp.happy ?? 0)));
        const hCls = happy <= 25 ? ' low' : happy < 50 ? ' warn' : '';
        return `<button type="button" class="spbox-row" data-spid="${esc(String(sp.id))}">
          ${ic ? `<img src="${ic}" alt="">` : ''}
          <div class="grow">
            <b>${esc(t(`sp.${sp.type}`))}</b> <small>Lv${(sp.stage ?? 0) + 1} · ${esc(t(`p42.job.${job}`))}</small>
            <div class="spbar"><i style="width:${en}%"></i></div>
          </div>
          <div class="spmeta">
            <span class="spen">⚡${en}</span>
            <span class="sphappy${hCls}">${pxIcon('heart', 'sm')}${happy}</span>
          </div>
        </button>`;
      })
      .join('');
    sb.innerHTML = `
      <div class="spbox-head">
        <b>${esc(t('squad'))} (${s.spirits.length})</b>
        <button type="button" class="btn small" data-spcycle>${th ? 'สลับชนิด' : 'Cycle'}</button>
      </div>
      ${rows || `<div class="empty">${th ? 'ยังไม่มีภูติ' : 'No spirits'}</div>`}
    `;
    sb.querySelector('[data-spcycle]')?.addEventListener('click', () => {
      this.host?.onCycleSpirit();
      this.renderSpBox();
    });
    sb.querySelectorAll<HTMLButtonElement>('[data-spid]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setSpBoxOpen(false);
        this.host?.onOpenSpiritCard?.(Number(btn.dataset.spid));
      });
    });
  }

  closePopovers(): void {
    this.setHub(false);
    this.setNotifOpen(false);
    this.setSpBoxOpen(false);
    this.setToolbarOpen(false);
    this.closeSignPlate();
  }

  autoCollapseOnMove(): void {
    this.closePopovers();
  }

  private syncDrawerClass(): void {
    document.body.classList.toggle('drawer-open', this.isHubOpen() || this.isToolbarOpen());
  }

  // ---------- Notifications ----------
  pushNotif(msg: string, kind: NotifEntry['kind'] = 'info', tab: NotifEntry['tab'] = 'farm', icon?: string): void {
    const s = this.host?.getState();
    const min = s ? ((s.time.min % 1440) + 1440) % 1440 : 360;
    const hh = String(Math.floor(min / 60)).padStart(2, '0');
    const mm = String(Math.floor(min % 60)).padStart(2, '0');
    const { merged } = coalesceNotif(
      this.notifs,
      { msg, kind, icon, time: `${hh}:${mm}`, tab },
      () => this.nextNotifId++,
      30,
    );
    if (!this.isNotifOpen()) {
      if (!merged) this.unreadNotifs++;
      else if (this.unreadNotifs === 0) this.unreadNotifs = 1;
      this.updateBellBadge();
    } else {
      this.renderNotifs();
    }
  }

  private updateBellBadge(): void {
    const b = $('#hBellN');
    if (!b) return;
    b.classList.toggle('hidden', this.unreadNotifs <= 0);
    b.textContent = String(Math.min(99, this.unreadNotifs));
  }

  renderNotifs(): void {
    const np = $('#notifPop');
    if (!np) return;
    const th = isThai();
    const tabs: Array<[NotifEntry['tab'], string]> = [
      ['all', th ? 'ทั้งหมด' : 'All'],
      ['farm', th ? 'ฟาร์ม' : 'Farm'],
      ['quest', th ? 'คำขอ' : 'Quests'],
      ['sys', th ? 'ระบบ' : 'System'],
    ];
    const items = this.notifs.filter(n => this.notifTab === 'all' || n.tab === this.notifTab);
    np.innerHTML = `
      <div class="np-head"><b>${th ? 'แจ้งเตือน' : 'Notifications'}</b><button type="button" class="btn small" data-clear>${th ? 'ล้าง' : 'Clear'}</button></div>
      <div class="np-tabs">${tabs.map(([id, lbl]) => `<button type="button" class="tab42${this.notifTab === id ? ' on' : ''}" data-tab="${id}">${esc(lbl)}</button>`).join('')}</div>
      ${items.length ? items.map(n => `<div class="np-row ${n.kind === 'bad' ? 'bad' : ''}">${n.icon ? `<img src="${n.icon}" alt="">` : '<span>•</span>'}<span>${esc(n.msg)}</span><small>${esc(n.time)}</small></div>`).join('') : `<div class="empty">${th ? 'ไม่มีแจ้งเตือนใหม่' : 'No notifications'}</div>`}
    `;
    np.querySelector('[data-clear]')?.addEventListener('click', () => {
      this.notifs = [];
      this.renderNotifs();
    });
    np.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.notifTab = (btn.dataset.tab as NotifEntry['tab']) ?? 'all';
        this.renderNotifs();
      });
    });
  }

  // ---------- Cozy Glass Toasts (Phase 4.36 p45.css fidelity: max 2, icon, close ×, deduplicated) ----------
  toast(
    msg: string,
    kind: '' | 'good' | 'bad' = '',
    icon?: string,
    action?: { label: string; onClick: () => void }
  ): void {
    const s = this.host?.getState();
    if (s?.settings?.toasts === false && kind !== 'bad') return;
    const ic =
      icon ||
      (kind === 'good' ? TOAST_OK_SVG : kind === 'bad' ? TOAST_BAD_SVG : TOAST_INFO_SVG);
    const box = $('#toasts');
    if (!box) return;
    const dur = action ? 8500 : kind === 'bad' ? 4500 : 3200;
    const kill = (el: HTMLElement & { _t?: ReturnType<typeof setTimeout> }) => {
      if (!el.isConnected) return;
      clearTimeout(el._t);
      el.classList.add('out');
      setTimeout(() => el.remove(), 180);
    };
    // Record into notification history BEFORE deduplicating the live toast so rapid repeated
    // gains (e.g. milking 3 cows in 3s) accurately sum in #notifPop instead of staying at +1.
    if (kind === 'bad' || kind === 'good') this.pushNotif(msg, kind, 'farm', ic);
    const existing = Array.from(box.children).find(el => (el as HTMLElement).dataset.msg === msg) as (HTMLElement & { _t?: ReturnType<typeof setTimeout>; _c?: number }) | undefined;
    if (existing && !action) {
      existing._c = (existing._c ?? 1) + 1;
      const cnt = existing.querySelector('.tcnt');
      if (cnt) {
        cnt.textContent = `×${existing._c}`;
        cnt.classList.remove('hidden');
      }
      clearTimeout(existing._t);
      existing._t = setTimeout(() => kill(existing), dur);
      return;
    }
    if (existing && action) existing.remove();
    const el = document.createElement('div') as HTMLElement & { _t?: ReturnType<typeof setTimeout>; _c?: number };
    el.className = `toast t34 ${kind}`;
    el.dataset.msg = msg;
    el._c = 1;
    el.setAttribute('role', 'status');
    el.innerHTML = `<img class="tic" src="${ic}" alt=""><span class="tmsg"></span>${
      action ? `<button type="button" class="btn small gold tact" style="margin-left:6px;padding:2px 8px;font-size:11px;white-space:nowrap;"></button>` : ''
    }<span class="tcnt hidden"></span><button type="button" class="tx" aria-label="close">×</button>`;
    el.querySelector('.tmsg')!.textContent = msg;
    if (action) {
      const actBtn = el.querySelector<HTMLButtonElement>('.tact');
      if (actBtn) {
        actBtn.textContent = action.label;
        actBtn.addEventListener('pointerdown', e => {
          e.stopPropagation();
          kill(el);
          action.onClick();
        });
      }
    }
    el.addEventListener('pointerdown', e => {
      e.stopPropagation();
      kill(el);
    });
    box.appendChild(el);
    while (box.children.length > 2) box.firstElementChild?.remove();
    el._t = setTimeout(() => kill(el), dur);
  }

  pulseSaved(): void {
    const el = $('#save42');
    if (!el) return;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  // ---------- Dialogue (Bugs #1, #6, #16) ----------
  hasDialog(): boolean {
    return !!(this.dialogState && this.dialogState.lines.length > 0);
  }

  dialog(lines: string[], who: PortraitInfo, onDone?: () => void): void {
    if (!lines.length) {
      onDone?.();
      return;
    }
    this.closePopovers();
    if (this.modalOpen) this.closeModal(true);

    this.dialogState = { lines: lines.slice(), who, onDone };
    const d = $('#dialog');
    if (d) {
      const p = d.querySelector('.portrait') as HTMLElement | null;
      const n = d.querySelector('.name') as HTMLElement | null;
      if (p) {
        p.style.backgroundImage = 'none';
        p.innerHTML = '';
        if (who.portrait) {
          const img = document.createElement('img');
          img.src = who.portrait;
          img.alt = who.name;
          img.onerror = () => {
            img.onerror = null;
            img.src = 'assets/portraits/yai_pha.jpg';
          };
          p.appendChild(img);
        }
      }
      if (n) n.textContent = who.name;
      d.classList.remove('hidden');
    }
    $('#ui')?.classList.add('dlg');
    this.showDialogLine();
  }

  closeDialog(): void {
    this.dialogState = null;
    $('#dialog')?.classList.add('hidden');
    $('#ui')?.classList.remove('dlg');
  }

  private showDialogLine(): void {
    const q = this.dialogState;
    if (!q) return;
    const textEl = $('#dialog .text');
    const moreEl = $('#dialog .more') as HTMLElement | null;
    if (textEl) textEl.textContent = q.lines[0] ?? '';
    if (moreEl) moreEl.style.visibility = q.lines.length > 1 ? 'visible' : 'hidden';
  }

  advanceDialog(): void {
    const q = this.dialogState;
    if (!q) return;
    this.host?.sfx('ui');
    q.lines.shift();
    if (q.lines.length > 0) {
      this.showDialogLine();
      return;
    }
    this.dialogState = null;
    $('#dialog')?.classList.add('hidden');
    $('#ui')?.classList.remove('dlg');
    q.onDone?.();
  }

  // ---------- Modal ----------
  modal(opts: ModalOptions): HTMLElement | null {
    this.closePopovers();
    if (this.hasDialog()) {
      this.closeDialog();
    }
    // R6-A10-01 fix: fire prior modal's onClose cleanup BEFORE overwriting when replacing an open modal!
    if (this.modalOpen && this.onModalClose) {
      const prevClose = this.onModalClose;
      this.onModalClose = null;
      prevClose();
    }
    const m = $('#modal');
    if (!m) return null;
    // Preserve scroll position when re-rendering the same modal (fixes Bag/Ship/Shop/Chest scroll jump to top!)
    const prevTitle = this.modalOpen ? m.querySelector('.panel > header h2')?.textContent : null;
    const prevScroll = this.modalOpen ? (m.querySelector('.panel .body')?.scrollTop ?? 0) : 0;
    const keepScroll = opts.preserveScroll ?? (prevTitle !== null && prevTitle === opts.title);

    m.classList.toggle('dock-bottom', !!opts.dockBottom);
    m.classList.toggle('dock-top', !!opts.dockTop);
    m.classList.toggle('compact-modal', !!opts.compact);
    m.classList.toggle('frameless-modal', !!opts.frameless);
    document.body.classList.add('modal-open');
    if (opts.frameless) {
      m.innerHTML = `<div class="frameless-wrap" role="dialog" aria-modal="true" aria-label="${esc(opts.title)}">${opts.body ?? ''}</div>`;
    } else {
      const s = this.host?.getState();
      const coinSrc = itemIconSrc('coin');
      const moneyChip =
        s && !opts.hideMoney
          ? `<div class="money420">${coinSrc ? `<img src="${coinSrc}" alt="">` : ''}<span>${s.player.money.toLocaleString()}</span></div>`
          : '';
      m.innerHTML = `<div class="panel${opts.wide ? ' wide' : ''}" role="dialog" aria-modal="true"><header class="h420"><h2>${esc(opts.title)}</h2><button type="button" class="btn small" data-close>${esc(t('close'))}</button></header>${moneyChip}<div class="body">${opts.body ?? ''}</div>${opts.foot ? `<div class="foot">${opts.foot}</div>` : ''}</div>`;
    }
    m.classList.remove('hidden');
    m.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    if (!opts.frameless && keepScroll && prevScroll > 0) {
      const nextBody = m.querySelector('.panel .body');
      if (nextBody) nextBody.scrollTop = prevScroll;
    }
    this.modalOpen = true;
    this.onModalClose = opts.onClose ?? null;
    return m.querySelector(opts.frameless ? '.frameless-wrap' : '.panel');
  }

  closeModal(silent = false): void {
    if (!this.modalOpen) {
      document.body.classList.remove('modal-open');
      return;
    }
    const m = $('#modal');
    // R6B-P2-05 fix: Escape key & backdrop click must NEVER bypass Race/Arena forfeit confirmation (1st OR 2nd press)!
    if (!silent && m) {
      const guard = m.querySelector<HTMLElement>('#rpExitWarn, #arExitWarn');
      if (guard) {
        if (guard.classList.contains('hidden')) {
          guard.classList.remove('hidden');
          this.host?.sfx('ui');
        }
        return;
      }
    }
    document.body.classList.remove('modal-open');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('dock-bottom', 'dock-top', 'compact-modal', 'frameless-modal');
      m.innerHTML = '';
    }
    this.modalOpen = false;
    const cb = this.onModalClose;
    this.onModalClose = null;
    if (!silent) this.host?.sfx('ui');
    cb?.();
  }

  // ---------- Arrange Mode (Bug #7 + R6-A01-02) ----------
  setArrangeMode(on: boolean): void {
    this.arrangeMode = on;
    document.body.classList.toggle('furn-edit-430', on);
    const bar = $('#furnBar425');
    if (bar) bar.style.display = on ? 'flex' : 'none';
    if (on) {
      // R13-ARRANGE-LAYER: ensure modal/dialog are closed even if setArrangeMode(true) is called programmatically
      if (this.modalOpen) this.closeModal(true);
      while (this.hasDialog()) this.advanceDialog();
      this.closePopovers();
      // R6-A01-02 fix: dismiss onboarding/lingering toasts so they don't overlap room floor during Arrange Mode
      const tb = $('#toasts');
      if (tb) tb.innerHTML = '';
    }
    this.refreshHUD();
  }

  setSprinklerMoveMode(on: boolean, onPlace?: () => void, onCancel?: () => void): void {
    const bar = $('#sprinkBar');
    if (!bar) return;
    bar.classList.toggle('hidden', !on);
    if (!on) {
      this.sprinkCallbacks = null;
      bar.innerHTML = '';
      return;
    }
    this.sprinkCallbacks = { onPlace, onCancel };
    const th = isThai();
    bar.innerHTML = `
      <span class="sp-msg">${th ? 'เดินไปจุดที่ต้องการวางสปริงเกลอร์' : 'Walk to a clear farm spot'}</span>
      <button type="button" class="btn small pink" id="spPlaceBtn">${th ? 'วางที่นี่' : 'Place Here'}</button>
      <button type="button" class="btn small" id="spCancelBtn">${th ? 'ยกเลิก' : 'Cancel'}</button>
    `;
    bar.querySelector('#spPlaceBtn')?.addEventListener('click', e => {
      e.stopPropagation();
      onPlace?.();
    });
    bar.querySelector('#spCancelBtn')?.addEventListener('click', e => {
      e.stopPropagation();
      onCancel?.();
    });
  }

  isTitleVisible(): boolean {
    const el = $('#title');
    return !!(el && !el.classList.contains('hidden'));
  }

  isFishingCatchOpen(): boolean {
    const el = $('#fCatchWrap');
    return !!(el && el.style.display !== 'none' && el.style.display !== '');
  }

  isBlocking(): boolean {
    return (
      this.modalOpen ||
      this.hasDialog() ||
      this.arrangeMode ||
      this.isTitleVisible() ||
      this.isNotifOpen() ||
      this.isHubOpen() ||
      this.isSpBoxOpen() ||
      this.isToolbarOpen() ||
      this.isFishingCatchOpen()
    );
  }

  heartsHTML(aff: number): string {
    const h = Math.floor(Math.max(0, Math.min(1000, aff)) / 100);
    const heartImg = pxIcon('heart');
    let out = '';
    for (let i = 0; i < 10; i++) out += i < h ? heartImg : `<span class="off">${heartImg}</span>`;
    return `<span class="hearts" aria-label="${h}/10">${out}</span>`;
  }

  private signTimer: ReturnType<typeof setTimeout> | null = null;

  /** Phase 5.4.0 Diegetic wooden sign plate at bottom center (replaces toast spam for world signs). */
  showSignPlate(title: string, body: string): void {
    const el = $('#signPlate');
    if (!el) {
      this.toast(body);
      return;
    }
    if (this.signTimer) { clearTimeout(this.signTimer); this.signTimer = null; }
    el.innerHTML = `<div class="sp-title">${esc(title)}</div><div class="sp-body">${esc(body)}</div>`;
    el.classList.remove('hidden');
    el.onclick = () => this.closeSignPlate();
    this.signTimer = setTimeout(() => this.closeSignPlate(), 4200);
  }

  closeSignPlate(): void {
    if (this.signTimer) { clearTimeout(this.signTimer); this.signTimer = null; }
    $('#signPlate')?.classList.add('hidden');
  }

  /** Phase 5.4.2 Batched item pickup notification merged cleanly inside top-right #toasts (never hidden behind D-pad). */
  pushPickup(key: string, label: string, qty = 1, icon?: string): void {
    const ic = icon || TOAST_OK_SVG;
    const s = this.host?.getState();
    this.pushNotif(`${label} +${qty}`, 'good', 'farm', ic);
    if (s?.settings?.toasts === false) return;
    const box = $('#toasts');
    if (!box) return;
    const dur = 3200;
    const kill = (el: HTMLElement & { _t?: ReturnType<typeof setTimeout> }) => {
      if (!el.isConnected) return;
      clearTimeout(el._t);
      el.classList.add('out');
      setTimeout(() => el.remove(), 180);
    };
    const existing = Array.from(box.children).find(
      el => (el as HTMLElement).dataset.pkey === key
    ) as (HTMLElement & { _t?: ReturnType<typeof setTimeout>; _c?: number }) | undefined;
    if (existing) {
      existing._c = (existing._c ?? 1) + qty;
      const tmsg = existing.querySelector('.tmsg');
      if (tmsg) tmsg.textContent = label;
      const cnt = existing.querySelector('.tcnt');
      if (cnt) {
        cnt.textContent = `×${existing._c}`;
        cnt.classList.remove('hidden');
      }
      clearTimeout(existing._t);
      existing._t = setTimeout(() => kill(existing), dur);
      return;
    }
    const el = document.createElement('div') as HTMLElement & { _t?: ReturnType<typeof setTimeout>; _c?: number };
    el.className = 'toast t34 good';
    el.dataset.pkey = key;
    el.dataset.msg = `${label} +${qty}`;
    el._c = qty;
    el.setAttribute('role', 'status');
    el.innerHTML = `<img class="tic" src="${ic}" alt=""><span class="tmsg"></span><span class="tcnt${qty > 1 ? '' : ' hidden'}">${qty > 1 ? `×${qty}` : ''}</span><button type="button" class="tx" aria-label="close">×</button>`;
    el.querySelector('.tmsg')!.textContent = qty > 1 ? label : `${label} +1`;
    el.addEventListener('pointerdown', e => {
      e.stopPropagation();
      kill(el);
    });
    box.appendChild(el);
    while (box.children.length > 2) box.firstElementChild?.remove();
    el._t = setTimeout(() => kill(el), dur);
  }

  private fadeTimerCleanup: ReturnType<typeof setTimeout> | null = null;

  fade(cb: () => void): void {
    const f = $('#fade');
    if (!f) { cb(); return; }
    if (this.fadeTimerIn) { clearTimeout(this.fadeTimerIn); this.fadeTimerIn = null; }
    if (this.fadeTimerOut) { clearTimeout(this.fadeTimerOut); this.fadeTimerOut = null; }
    if (this.fadeTimerCleanup) { clearTimeout(this.fadeTimerCleanup); this.fadeTimerCleanup = null; }
    f.classList.remove('door');
    f.classList.add('on');
    this.fadeTimerIn = setTimeout(() => {
      this.fadeTimerIn = null;
      try {
        cb();
      } finally {
        this.fadeTimerOut = setTimeout(() => {
          this.fadeTimerOut = null;
          f.classList.remove('on');
        }, 120);
      }
    }, 280);
  }

  /** Phase 5.4.2 Fast 140ms smooth full-screen cross-fade for entering/exiting doors (no black circle!). */
  fadeIris(cb: () => void): void {
    const f = $('#fade');
    if (!f) { cb(); return; }
    if (this.fadeTimerIn) { clearTimeout(this.fadeTimerIn); this.fadeTimerIn = null; }
    if (this.fadeTimerOut) { clearTimeout(this.fadeTimerOut); this.fadeTimerOut = null; }
    if (this.fadeTimerCleanup) { clearTimeout(this.fadeTimerCleanup); this.fadeTimerCleanup = null; }
    f.classList.add('door');
    void f.offsetWidth;
    f.classList.add('on');
    this.fadeTimerIn = setTimeout(() => {
      this.fadeTimerIn = null;
      try {
        cb();
      } finally {
        this.fadeTimerOut = setTimeout(() => {
          this.fadeTimerOut = null;
          f.classList.remove('on');
          this.fadeTimerCleanup = setTimeout(() => {
            this.fadeTimerCleanup = null;
            f.classList.remove('door');
          }, 160);
        }, 40);
      }
    }, 140);
  }
}
