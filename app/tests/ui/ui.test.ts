// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../../src/core';
import { setLang, t } from '../../src/i18n';
import { UIManager, type UIHostCallbacks } from '../../src/ui';

function makeHost(): UIHostCallbacks {
  const s = newGame({ seed: 1, name: 'Test', gender: 'f', lang: 'th' });
  return {
    getState: () => s,
    getToolIdx: () => 0,
    getTools: () => ['hand', 'hoe', 'can'],
    getSeedType: () => 'morning_glory',
    getFloor: () => null,
    getSpiritCounts: () => null,
    isTouch: () => false,
    isSprinting: () => false,
    isRidingBike: () => false,
    selectTool: vi.fn(),
    cycleSeed: vi.fn(),
    openInventory: vi.fn(),
    openCompendium: vi.fn(),
    openMenu: vi.fn(),
    openGuide: vi.fn(),
    openFortune: vi.fn(),
    openQuests: vi.fn(),
    openStatus: vi.fn(),
    openAccount: vi.fn(),
    openToolsPanel: vi.fn(),
    onAction: vi.fn(),
    onWhistle: vi.fn(),
    onThrow: vi.fn(),
    onCycleSpirit: vi.fn(),
    onToggleBike: vi.fn(),
    onQuickSlot: vi.fn(),
    onStartNew: vi.fn(),
    onResume: vi.fn(),
    onContinueFromTitle: vi.fn(async () => undefined),
    onImport: vi.fn(),
    onExitArrange: vi.fn(),
    loadSave: async () => null,
    unlockAudio: vi.fn(),
    sfx: vi.fn(),
    getCloudInfo: () => ({ available: false, user: null }),
    reconcileCloud: async local => local,
    isDevSave: () => false,
    onToggleSprint: vi.fn(),
    onAnalog: vi.fn(),
  };
}

describe('UIManager QA Regressions (DOM)', () => {
  let ui: UIManager;

  beforeEach(() => {
    document.body.innerHTML = `<div id="game"></div><div id="ui"></div><div id="title" class="hidden"></div>`;
    setLang('th');
    ui = new UIManager();
    ui.init(makeHost());
  });

  it('#1 & #6: dialog() pauses game via isBlocking() and advances cleanly', () => {
    expect(ui.isBlocking()).toBe(false);
    const onDone = vi.fn();
    ui.dialog(['Line 1', 'Line 2'], { portrait: '', name: 'Pha' }, onDone);
    expect(ui.hasDialog()).toBe(true);
    expect(ui.isBlocking()).toBe(true);
    ui.advanceDialog();
    expect(ui.hasDialog()).toBe(true);
    expect(ui.isBlocking()).toBe(true);
    ui.advanceDialog();
    expect(ui.hasDialog()).toBe(false);
    expect(ui.isBlocking()).toBe(false);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('#7: arrange mode pauses game clock via isBlocking()', () => {
    expect(ui.isBlocking()).toBe(false);
    ui.setArrangeMode(true);
    expect(ui.isBlocking()).toBe(true);
    expect(document.body.classList.contains('furn-edit-430')).toBe(true);
    ui.setArrangeMode(false);
    expect(ui.isBlocking()).toBe(false);
  });

  it('#16: dialog() closes an open modal first', () => {
    ui.modal({ title: 'Test Modal', body: '<p>Hello</p>' });
    expect(ui.modalOpen).toBe(true);
    ui.dialog(['Override!'], { portrait: '', name: 'NPC' });
    expect(ui.modalOpen).toBe(false);
    expect(ui.hasDialog()).toBe(true);
    expect(document.getElementById('modal')?.classList.contains('hidden')).toBe(true);
  });

  it('#21: #hubPop and #notifPop are direct siblings of #rightDock (no stacking trap)', () => {
    const uiRoot = document.getElementById('ui');
    const hubPop = document.getElementById('hubPop');
    const notifPop = document.getElementById('notifPop');
    expect(hubPop?.parentElement).toBe(uiRoot);
    expect(notifPop?.parentElement).toBe(uiRoot);
  });

  it('L8: setLang immediately refreshes HUD labels', () => {
    ui.showHUD(true);
    ui.refreshHUD();
    setLang('en');
    expect(document.getElementById('lblGuide')?.textContent).toBe('Guide');
    expect(document.getElementById('hMenuLbl')?.textContent).toBe(t('menu_btn'));
    setLang('th');
    expect(document.getElementById('lblGuide')?.textContent).toBe('คู่มือ');
  });

  it('L9: closeToolbar() hides #toolbar cleanly', () => {
    ui.setToolbarOpen(true);
    expect(ui.isToolbarOpen()).toBe(true);
    ui.closeToolbar();
    expect(ui.isToolbarOpen()).toBe(false);
  });
});
