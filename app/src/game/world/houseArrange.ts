/* House Furniture Arrange Mode (Phase 4.30 / 5.0 UX overhaul).
 * Canonical v4.36 schema: s.p42.furnPos[houseLv][id] = [lx, ly], s.p42.furnDir[houseLv][id] = dir.
 * Calls ui.setArrangeMode(true/false) so clock pauses via ui.isBlocking()!
 * Clean 2-tier cozy bar: icon-pill picker (incl. wall calendar) + direct room drag + compact D-pad + 1-tap Rotate. */
import type { FurnDir, GameState } from '../../core';
import { staticIconUrl } from '../../assets';
import { isThai } from '../../i18n';
import { $, type UIManager } from '../../ui';
import { CALENDAR_DIRS, canPlaceFurnLocal, clampFurnLocal, getFurnDir, getFurnLocalPos, inferCalendarWallDir, isFurnOwned } from './houseFurniture';
import { TS, type WorldMap } from './map';
import { HOUSE423 } from './roomZones';

const FURN_KEYS = ['calendar', 'workbench', 'diary', 'rug', 'lamp', 'fan', 'aquarium', 'radio', 'rice_cooker'] as const;
const DIRS: readonly FurnDir[] = ['front', 'right', 'back', 'left'];
const DIR_LABELS: Record<FurnDir, [string, string]> = {
  front: ['หน้า', 'Front'],
  right: ['ขวา', 'Right'],
  back: ['หลัง', 'Back'],
  left: ['ซ้าย', 'Left'],
};

const LABELS: Record<string, [string, string]> = {
  calendar: ['ปฏิทิน', 'Calendar'],
  rug: ['พรม', 'Rug'],
  lamp: ['โคมไฟ', 'Lamp'],
  fan: ['พัดลม', 'Fan'],
  aquarium: ['ตู้ปลา', 'Aquarium'],
  radio: ['วิทยุ', 'Radio'],
  rice_cooker: ['หม้อหุงข้าว', 'Rice Cooker'],
  workbench: ['โต๊ะช่าง', 'Workbench'],
  diary: ['ไดอารี่', 'Diary'],
};

function furnThumb(id: string): string {
  const keys =
    id === 'calendar'
      ? ['deco423_wall_calendar', 'board_calendar']
      : id === 'workbench'
        ? ['deco423_workbench', 'h_workbench']
        : id === 'diary'
          ? ['deco423_diary', 'h_diary']
          : [`deco423_${id}`, `icon_shop_${id}`];
  for (const k of keys) {
    const src = staticIconUrl(k);
    if (src) return src;
  }
  return '';
}

export class HouseArrangeController {
  public active = false;
  public selected: string = 'workbench';
  private holdTimer: number | null = null;
  private lastDragToastAt = 0;
  private globalHoldOff: Array<() => void> = [];

  constructor(
    private ui: UIManager,
    private map: WorldMap,
    private getState: () => GameState | null,
    private onChanged: () => void,
    private onCameraShift: (offsetY: number, active: boolean) => void
  ) {}

  ownedIds(s: GameState): string[] {
    const lv = this.currentLevel(s);
    const slots = HOUSE423[lv].slots423 ?? {};
    return FURN_KEYS.filter(id => slots[id] && isFurnOwned(s, id, slots[id]));
  }

  enter(preselectId?: string): void {
    const s = this.getState();
    if (!s) return;
    const owned = this.ownedIds(s);
    if (preselectId && owned.includes(preselectId)) this.selected = preselectId;
    else if (!owned.includes(this.selected)) this.selected = owned[0] ?? 'workbench';
    this.active = true;
    this.bindGlobalHoldStop();
    this.ui.closeModal();
    this.ui.setArrangeMode(true);
    this.onCameraShift(24, true);
    this.renderBar();
  }

  private bindGlobalHoldStop(): void {
    this.unbindGlobalHoldStop();
    const onStop = () => this.stopHold();
    const onVis = () => { if (document.hidden) this.stopHold(); };
    window.addEventListener('blur', onStop);
    window.addEventListener('pointerup', onStop);
    window.addEventListener('pointercancel', onStop);
    document.addEventListener('visibilitychange', onVis);
    this.globalHoldOff.push(
      () => window.removeEventListener('blur', onStop),
      () => window.removeEventListener('pointerup', onStop),
      () => window.removeEventListener('pointercancel', onStop),
      () => document.removeEventListener('visibilitychange', onVis)
    );
  }

  private unbindGlobalHoldStop(): void {
    for (const off of this.globalHoldOff.splice(0)) off();
  }

  exit(): void {
    this.stopHold();
    this.unbindGlobalHoldStop();
    if (!this.active) return;
    this.active = false;
    this.ui.setArrangeMode(false);
    this.onCameraShift(0, false);
    this.onChanged();
  }

  select(id: string): void {
    const s = this.getState();
    if (!s || !this.ownedIds(s).includes(id)) return;
    this.selected = id;
    this.renderBar();
    this.onChanged();
  }

  dragToWorld(wx: number, wy: number): void {
    const s = this.getState();
    if (!s || !this.active) return;
    const lv = this.currentLevel(s);
    const z = HOUSE423[lv];
    const sl = this.getSlot(lv, this.selected);
    if (!sl) return;
    const lx = wx / TS - z.img.x0;
    const ly = wy / TS - z.img.y0;
    const [nx, ny] = clampFurnLocal(lv, sl, lx, ly, this.selected);
    if (!canPlaceFurnLocal(s, lv, this.selected, nx, ny)) {
      const now = Date.now();
      if (now - this.lastDragToastAt > 900) {
        this.lastDragToastAt = now;
        this.ui.toast(isThai() ? 'วางทับประตูหรือเฟอร์นิเจอร์อื่นไม่ได้' : 'Cannot overlap door or furniture', 'bad');
      }
      return;
    }
    this.commitSelectedPos(s, lv, nx, ny);
  }

  private commitSelectedPos(s: GameState, lv: 1 | 2, nx: number, ny: number): void {
    s.p42.furnPos = s.p42.furnPos ?? {};
    s.p42.furnPos[lv] = s.p42.furnPos[lv] ?? {};
    s.p42.furnPos[lv][this.selected] = [nx, ny];
    if (this.selected === 'calendar') {
      s.p42.furnDir = s.p42.furnDir ?? {};
      s.p42.furnDir[lv] = s.p42.furnDir[lv] ?? {};
      s.p42.furnDir[lv].calendar = inferCalendarWallDir(lv, nx, ny);
    }
    this.onChanged();
    this.renderBar();
  }

  private stopHold(): void {
    if (this.holdTimer !== null) {
      window.clearInterval(this.holdTimer);
      this.holdTimer = null;
    }
  }

  private currentLevel(s: GameState): 1 | 2 {
    return (this.map.lvl419?.house ?? ((s.p43.done.house ?? 0) >= 1 ? 2 : 1)) >= 2 ? 2 : 1;
  }

  private getSlot(lv: 1 | 2, id: string) {
    return HOUSE423[lv].slots423?.[id];
  }

  moveSelected(dx: number, dy: number): void {
    const s = this.getState();
    if (!s) return;
    const lv = this.currentLevel(s);
    const sl = this.getSlot(lv, this.selected);
    if (!sl) return;
    const [cx, cy] = getFurnLocalPos(s, lv, this.selected, sl);
    const [nx, ny] = clampFurnLocal(lv, sl, cx + dx, cy + dy, this.selected);
    if (nx === cx && ny === cy && (dx !== 0 || dy !== 0)) {
      this.ui.toast(isThai() ? 'ชนขอบห้องแล้ว' : 'Reached room boundary', 'bad');
      return;
    }
    if (!canPlaceFurnLocal(s, lv, this.selected, nx, ny)) {
      this.ui.toast(isThai() ? 'วางทับประตูหรือเฟอร์นิเจอร์อื่นไม่ได้' : 'Cannot overlap door or furniture', 'bad');
      return;
    }
    this.commitSelectedPos(s, lv, nx, ny);
  }

  setDir(dir: FurnDir): void {
    const s = this.getState();
    if (!s) return;
    const lv = this.currentLevel(s);
    s.p42.furnDir = s.p42.furnDir ?? {};
    s.p42.furnDir[lv] = s.p42.furnDir[lv] ?? {};
    s.p42.furnDir[lv][this.selected] = dir;
    this.onChanged();
    this.renderBar();
  }

  rotateSelected(): void {
    const s = this.getState();
    if (!s) return;
    const lv = this.currentLevel(s);
    const cur = getFurnDir(s, lv, this.selected);
    const pool = this.selected === 'calendar' ? CALENDAR_DIRS : DIRS;
    const idx = pool.indexOf(cur);
    const next = pool[(idx + 1) % pool.length];
    this.setDir(next);
  }

  resetSelected(): void {
    const s = this.getState();
    if (!s) return;
    const lv = this.currentLevel(s);
    const sl = this.getSlot(lv, this.selected);
    if (sl) {
      s.p42.furnPos = s.p42.furnPos ?? {};
      s.p42.furnPos[lv] = s.p42.furnPos[lv] ?? {};
      s.p42.furnPos[lv][this.selected] = [sl.localAt[0], sl.localAt[1]];
      s.p42.furnDir = s.p42.furnDir ?? {};
      s.p42.furnDir[lv] = s.p42.furnDir[lv] ?? {};
      s.p42.furnDir[lv][this.selected] = 'front';
    }
    this.onChanged();
    this.renderBar();
  }

  resetAll(): void {
    const s = this.getState();
    if (!s) return;
    const lv = this.currentLevel(s);
    const slots = HOUSE423[lv].slots423 ?? {};
    s.p42.furnPos = s.p42.furnPos ?? {};
    s.p42.furnPos[lv] = {};
    s.p42.furnDir = s.p42.furnDir ?? {};
    s.p42.furnDir[lv] = {};
    for (const [id, sl] of Object.entries(slots)) {
      s.p42.furnPos[lv][id] = [sl.localAt[0], sl.localAt[1]];
      s.p42.furnDir[lv][id] = 'front';
    }
    this.onChanged();
    this.renderBar();
  }

  private renderBar(): void {
    const s = this.getState();
    if (!s) return;
    const th = isThai();
    const lv = this.currentLevel(s);
    const nm = $('#furnName430');
    const hint = $('#furnHint430');
    const btns = $('#furnBtns430');
    if (nm) {
      const lbl = LABELS[this.selected];
      nm.textContent = lbl ? (th ? lbl[0] : lbl[1]) : this.selected;
    }
    if (hint) {
      hint.textContent = th ? 'แตะ/ลากในห้องเพื่อวาง' : 'Tap or drag in room';
    }
    if (!btns) return;
    const owned = this.ownedIds(s);
    const curDir = getFurnDir(s, lv, this.selected);
    const calDirLabels: Record<FurnDir, [string, string]> = {
      front: ['ผนังหลัง', 'Back Wall'],
      right: ['ผนังขวา', 'Right Wall'],
      left: ['ผนังซ้าย', 'Left Wall'],
      back: ['ผนังหลัง', 'Back Wall'],
    };
    const dirTxt =
      this.selected === 'calendar'
        ? (th ? calDirLabels[curDir][0] : calDirLabels[curDir][1])
        : (th ? DIR_LABELS[curDir][0] : DIR_LABELS[curDir][1]);
    const pills = owned
      .map(id => {
        const thm = furnThumb(id);
        const lbl = LABELS[id] ? (th ? LABELS[id][0] : LABELS[id][1]) : id;
        return `<button type="button" class="fa-pill ${id === this.selected ? 'on' : ''}" data-pick="${id}">
          ${thm ? `<img src="${thm}" alt="">` : ''}<span>${lbl}</span>
        </button>`;
      })
      .join('');
    const canRot = true;
    btns.innerHTML = `
      <div class="fa-strip">${pills}</div>
      <div class="fa-controls">
        <div class="fa-dpad">
          <button type="button" class="btn small fa-mv" data-mv="-0.35,0" aria-label="left">◀</button>
          <button type="button" class="btn small fa-mv" data-mv="0,-0.35" aria-label="up">▲</button>
          <button type="button" class="btn small fa-mv" data-mv="0,0.35" aria-label="down">▼</button>
          <button type="button" class="btn small fa-mv" data-mv="0.35,0" aria-label="right">▶</button>
        </div>
        <div class="fa-actions">
          ${canRot ? `<button type="button" class="btn small sky" id="faRot">↻ ${th ? 'หมุน' : 'Rotate'} (${dirTxt})</button>` : ''}
          <button type="button" class="btn small" id="faReset">${th ? 'รีเซ็ตชิ้นนี้' : 'Reset'}</button>
          <button type="button" class="btn small" id="faResetAll">${th ? 'รีเซ็ตทั้งหมด' : 'Reset All'}</button>
          <button type="button" class="btn small pink" id="faDone">${th ? 'เสร็จ' : 'Done'}</button>
        </div>
      </div>
    `;
    btns.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(b => {
      b.addEventListener('click', () => {
        this.selected = b.dataset.pick ?? this.selected;
        this.renderBar();
        this.onChanged();
      });
    });
    btns.querySelectorAll<HTMLButtonElement>('[data-mv]').forEach(b => {
      const doStep = () => {
        const [dx, dy] = (b.dataset.mv ?? '0,0').split(',').map(Number);
        this.moveSelected(dx, dy);
      };
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        doStep();
        this.stopHold();
        this.holdTimer = window.setInterval(doStep, 120);
      });
      b.addEventListener('pointerup', () => this.stopHold());
      b.addEventListener('pointercancel', () => this.stopHold());
      b.addEventListener('pointerleave', () => this.stopHold());
      b.addEventListener('lostpointercapture', () => this.stopHold());
    });
    btns.querySelector('#faRot')?.addEventListener('click', () => this.rotateSelected());
    btns.querySelector('#faReset')?.addEventListener('click', () => this.resetSelected());
    btns.querySelector('#faResetAll')?.addEventListener('click', () => this.resetAll());
    btns.querySelector('#faDone')?.addEventListener('click', () => this.exit());
  }
}