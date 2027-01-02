/* Shared DOM helpers & UI interfaces. */
import type { GameState, SaveMode } from '../core';
import type { SaveOverview } from './saveManagerModal';

export function $(sel: string): HTMLElement | null {
  return document.querySelector(sel);
}

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c)
  );
}

export interface PortraitInfo {
  portrait: string;
  name: string;
}

export interface DialogState {
  lines: string[];
  who: PortraitInfo;
  onDone?: () => void;
}

export interface ModalOptions {
  title: string;
  body?: string;
  foot?: string;
  onClose?: () => void;
  wide?: boolean;
  dockBottom?: boolean;
  dockTop?: boolean;
  compact?: boolean;
  frameless?: boolean;
  hideMoney?: boolean;
  preserveScroll?: boolean;
}

export interface NotifEntry {
  id: number;
  msg: string;
  kind: 'info' | 'good' | 'bad' | 'quest';
  icon?: string;
  time: string;
  tab: 'all' | 'farm' | 'quest' | 'sys';
  /** Base message without trailing "+N" or "(×N)", used for coalescing consecutive duplicates. */
  baseMsg?: string;
  /** Accumulated "+N" numeric delta when the message uses "+N" format. */
  deltaSum?: number;
  /** Number of coalesced occurrences. */
  count?: number;
}

export interface UIHostCallbacks {
  getState: () => GameState | null;
  getToolIdx: () => number;
  getTools: () => readonly string[];
  getSeedType: () => string;
  getFloor: () => number | null;
  getSpiritCounts: () => { selType: string; counts: Record<string, { f: number; all: number }> } | null;
  hasCallableSpiritNearby?: () => boolean;
  isTouch: () => boolean;
  isSprinting: () => boolean;
  isRidingBike: () => boolean;
  selectTool: (idx: number) => void;
  cycleSeed: () => void;
  openInventory: () => void;
  openCompendium: () => void;
  openMenu: () => void;
  openGuide: () => void;
  openFortune: () => void;
  openCalendar?: () => void;
  openQuests: () => void;
  openStatus: (tab: 'people' | 'animals' | 'spirits') => void;
  openAccount: (mode?: 'login' | 'register') => void;
  openToolsPanel: (tab?: 'act' | 'slot') => void;
  onAction: () => void;
  onWhistle: () => void;
  onThrow: () => void;
  onCycleSpirit: () => void;
  onToggleBike: () => void;
  onQuickSlot: () => void;
  onStartNew: (opts: { name: string; gender: 'f' | 'm'; lang: 'th' | 'en'; target?: SaveMode }) => void;
  onResume: (state: GameState) => void;
  onContinueFromTitle: () => Promise<void>;
  onContinueLocal?: () => Promise<void>;
  onContinueCloud?: () => Promise<void>;
  getSaveOverview?: (refreshCloud?: boolean) => Promise<SaveOverview>;
  openSaveManager?: (refreshCloud?: boolean) => Promise<void>;
  openNewGameTarget?: (onPicked: (target: SaveMode) => void) => Promise<void>;
  onImport: (cb: (state: GameState) => void) => void;
  onExitArrange: () => void;
  loadSave: () => Promise<GameState | null>;
  unlockAudio: () => void;
  sfx: (name: string) => void;
  getCloudInfo: () => { available: boolean; user: string | null };
  reconcileCloud: (localSave: GameState) => Promise<GameState | null>;
  isDevSave: () => boolean;
  onToggleSprint: (on: boolean) => void;
  onAnalog: (x: number, y: number, active: boolean) => void;
  getCurrentRoom?: () => string;
  isArrangeMode?: () => boolean;
  onEnterArrange?: () => void;
  onOpenSpiritCard?: (id: number) => void;
}
