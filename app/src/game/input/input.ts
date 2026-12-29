/* Unified Keyboard + Touch Analog Joystick + Escape Priority Manager (Phase 5.0).
 * Fixes Phase 4.36:
 *   #2  isSprinting() returns false while ridingBike === true
 *   #6  Escape advances dialogue cleanly when no modal/popover/toolbar/arrange mode is open
 *   L9  Escape closes #toolbar before opening Menu */
import type { UIManager } from '../../ui';

export interface InputHost {
  ui: UIManager;
  isPlaying: () => boolean;
  isRidingBike: () => boolean;
  unlockAudio: () => void;
  onExitArrange: () => void;
  onOpenMenu: () => void;
  onOpenInventory: () => void;
  onSelectTool: (idx: number) => void;
  onCycleSeed: () => void;
  onToggleBike: () => void;
  getToolCount: () => number;
  getToolIdx: () => number;
  isSeedToolAt: (idx: number) => boolean;
  isSprinklerMoveMode?: () => boolean;
  onCancelSprinklerMove?: () => void;
  isFishingActive?: () => boolean;
}

export class InputManager {
  public keys: Record<string, boolean> = {};
  public analog = { x: 0, y: 0, active: false };
  public sprinting = false;
  private actionQueued = false;
  private cmdQueue: string[] = [];
  private touchFlag: boolean | null = null;
  private host: InputHost | null = null;
  private boundCleanup: Array<() => void> = [];

  attach(host: InputHost): void {
    this.destroy();
    this.host = host;
    const onKeyDown = (e: KeyboardEvent) => this.onKeyDown(e);
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
    };
    const onBlur = () => this.clear();
    const onVis = () => {
      if (document.hidden) this.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    this.boundCleanup.push(
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onBlur),
      () => document.removeEventListener('visibilitychange', onVis)
    );
    this.lockIosSafariZoom();
  }

  destroy(): void {
    for (const off of this.boundCleanup.splice(0)) off();
    this.host = null;
    this.clear();
  }

  /** Lock pinch-zoom and rapid-tap double-tap zoom on iOS Safari while keeping rapid button taps responsive. */
  private lockIosSafariZoom(): void {
    const prevent = (e: Event) => { e.preventDefault(); };
    const preventMultiTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    document.addEventListener('gesturestart', prevent, { passive: false });
    document.addEventListener('gesturechange', prevent, { passive: false });
    document.addEventListener('gestureend', prevent, { passive: false });
    document.addEventListener('dblclick', prevent, { passive: false });
    document.addEventListener('touchstart', preventMultiTouch, { passive: false });
    document.addEventListener('touchmove', preventMultiTouch, { passive: false });
    this.boundCleanup.push(
      () => document.removeEventListener('gesturestart', prevent),
      () => document.removeEventListener('gesturechange', prevent),
      () => document.removeEventListener('gestureend', prevent),
      () => document.removeEventListener('dblclick', prevent),
      () => document.removeEventListener('touchstart', preventMultiTouch),
      () => document.removeEventListener('touchmove', preventMultiTouch)
    );
  }

  private onKeyDown(e: KeyboardEvent): void {
    const h = this.host;
    if (!h) return;
    const target = e.target as HTMLElement | null;
    const inField = !!(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'));
    h.unlockAudio();

    if (e.code === 'Escape' && !e.repeat) {
      const ui = h.ui;
      // Strict Escape priority chain: #hubPop -> #notifPop -> #toolbar -> modal -> arrange -> sprinklerMove -> dialog -> Menu
      if (ui.isHubOpen()) { if (inField) target?.blur(); ui.setHub(false); return; }
      if (ui.isNotifOpen()) { if (inField) target?.blur(); ui.setNotifOpen(false); return; }
      if (ui.isSpBoxOpen()) { if (inField) target?.blur(); ui.setSpBoxOpen(false); return; }
      if (ui.isToolbarOpen()) { if (inField) target?.blur(); ui.closeToolbar(); return; }
      if (ui.modalOpen) { if (inField) target?.blur(); ui.closeModal(); return; }
      if (ui.arrangeMode) { if (inField) target?.blur(); h.onExitArrange(); return; }
      if (h.isSprinklerMoveMode?.()) { if (inField) target?.blur(); h.onCancelSprinklerMove?.(); return; }
      if (ui.hasDialog()) { ui.advanceDialog(); return; }
      // R6A-P2-01 fix: when FishingScene is active, FishingScene owns Escape (never open World Menu/Settings!)
      if (e.defaultPrevented || h.isFishingActive?.()) return;
      if (!inField && h.isPlaying()) h.onOpenMenu();
      return;
    }

    if (inField || !h.isPlaying()) return;
    this.keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;

    if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter' || e.code === 'KeyJ') {
      this.pressAction();
      return;
    }
    if (h.ui.isBlocking()) return;

    if (e.code === 'KeyI' || e.code === 'Tab' || e.code === 'KeyM') {
      e.preventDefault();
      if (e.code === 'KeyM') h.onOpenMenu();
      else h.onOpenInventory();
      return;
    }
    if (e.code === 'KeyB') { h.onToggleBike(); return; }
    if (e.code === 'KeyF' || e.code === 'KeyQ') { this.cmd('whistle'); return; }
    if (e.code === 'KeyT' || e.code === 'KeyR') { this.cmd('throw'); return; }
    if (e.code === 'KeyX') { this.cmd('cycle'); return; }
    if (e.code === 'KeyC') { h.onCycleSeed(); return; }
    if (/^Digit[1-9]$/.test(e.code)) {
      const i = Number(e.code.slice(5)) - 1;
      if (i < h.getToolCount()) {
        if (i === h.getToolIdx() && h.isSeedToolAt(i)) h.onCycleSeed();
        else h.onSelectTool(i);
      }
    }
  }

  cmd(c: string): void {
    if (this.host && !this.host.ui.isBlocking()) this.cmdQueue.push(c);
  }

  consumeCmd(): string | undefined {
    return this.cmdQueue.shift();
  }

  dir(): { x: number; y: number } {
    const k = this.keys;
    let x = 0;
    let y = 0;
    if (k.ArrowLeft || k.KeyA) x -= 1;
    if (k.ArrowRight || k.KeyD) x += 1;
    if (k.ArrowUp || k.KeyW) y -= 1;
    if (k.ArrowDown || k.KeyS) y += 1;
    if (!x && !y && this.analog.active) {
      x = this.analog.x;
      y = this.analog.y;
    }
    return { x, y };
  }

  /** Bug #2 fix: sprinting is disabled while actively riding the bicycle. */
  isSprinting(): boolean {
    if (this.host?.isRidingBike()) return false;
    return !!(this.keys.ShiftLeft || this.keys.ShiftRight || this.sprinting);
  }

  public onModalAction: (() => void) | null = null;

  pressAction(): void {
    const h = this.host;
    if (!h) return;
    if (h.ui.hasDialog()) {
      h.ui.advanceDialog();
      return;
    }
    if (h.ui.modalOpen) {
      this.onModalAction?.();
      return;
    }
    if (h.ui.isBlocking()) return;
    this.actionQueued = true;
  }

  consumeAction(): boolean {
    const a = this.actionQueued;
    this.actionQueued = false;
    return a;
  }

  isTouch(): boolean {
    if (this.touchFlag === null) {
      const q = window.location?.search ?? '';
      if (/[?&]touch\b/.test(q)) this.touchFlag = true;
      else if (/[?&]notouch\b/.test(q)) this.touchFlag = false;
      else this.touchFlag = (navigator.maxTouchPoints > 0) || window.matchMedia?.('(pointer: coarse)').matches || false;
    }
    return this.touchFlag;
  }

  clear(): void {
    for (const k of Object.keys(this.keys)) this.keys[k] = false;
    this.analog.x = 0;
    this.analog.y = 0;
    this.analog.active = false;
    this.sprinting = false;
    this.actionQueued = false;
    this.cmdQueue.length = 0;
  }
}
