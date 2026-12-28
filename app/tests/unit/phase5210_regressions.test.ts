// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Cloud,
  LOCAL_SLOT,
  MAX_AUTO_BACKUPS,
  Prefs,
  SAVE_PREFIX,
  clearAutoBackups,
  cloudCacheSlot,
  deserialize,
  listAutoBackups,
  loadCloudCacheRaw,
  loadLocalRaw,
  newGame,
  pushAutoBackup,
  readAutoBackupRaw,
  saveCloudCacheRaw,
  saveLocalRaw,
  serialize,
  summarizeJson,
} from '../../src/core';
import { PowerManager } from '../../src/game/power/power';
import { AdaptiveQualityController } from '../../src/game/power/quality';
import { buildWorldMap, roomAt } from '../../src/game/world/map';
import { APP_VERSION, TitleScreen, UIManager, type UIHostCallbacks } from '../../src/ui';
import { setLang } from '../../src/i18n';

function createFakePhaserGame() {
  const sleep = vi.fn();
  const wake = vi.fn();
  const loop = { fpsLimit: 0, _limitRate: 0 };
  const game = { loop, loopSleep: sleep, loopWake: wake };
  return {
    game: Object.assign(game, {
      loop: Object.assign(loop, { sleep, wake }),
    }),
    loop,
  };
}

describe('v5.2.10 Regressions — Native 60 FPS iOS Fix & Independent Local/Cloud Saves', () => {
  beforeEach(() => {
    localStorage.clear();
    clearAutoBackups();
    Cloud.user = null;
    Cloud.available = false;
    Cloud.rev = 0;
    Cloud.pending = null;
    Cloud.pausedByTab = false;
    setLang('th');
  });

  it('1. PowerManager runs native uncapped 60 FPS (fpsLimit=0) on both mobile and desktop without idle drop to 20 FPS', () => {
    const pm = new PowerManager({ isMobile: true });
    const { game, loop } = createFakePhaserGame();
    let blocking = false;
    let onTitle = false;
    pm.attach({
      getGame: () => game as never,
      isBusy: () => false,
      isTitleVisible: () => onTitle,
      isBlockingUI: () => blocking,
    });
    // Even without recent input (no 2.5s idle throttle to 20 FPS!)
    expect(pm.decide()).toBe(60);
    pm.tick();
    expect(loop.fpsLimit).toBe(0);
    expect(loop._limitRate).toBe(0);

    // Blocking modal drops to 30 FPS cleanly
    blocking = true;
    expect(pm.decide()).toBe(30);
    pm.tick();
    expect(loop.fpsLimit).toBe(31);

    // Title screen drops to 30 FPS
    blocking = false;
    onTitle = true;
    expect(pm.decide()).toBe(30);
  });

  it('2. AdaptiveQuality starts at Tier 3 (native 60 FPS, null cap) on mobile & desktop, and only caps to 30 in Tier 1/0', () => {
    const mob = new AdaptiveQualityController({ isMobile: true, pref: 'auto' });
    expect(mob.getTier()).toBe(3);
    expect(mob.getProfile().worldFpsCap).toBeNull();
    expect(mob.getProfile().fishingFpsCap).toBeNull();

    const med = mob.setPref('medium');
    expect(med.worldFpsCap).toBeNull();
    const low = mob.setPref('low');
    expect(low.worldFpsCap).toBe(30);
    const saver = mob.setPref('saver');
    expect(saver.worldFpsCap).toBe(30);
  });

  it('3. roomAt() zero-alloc fast path resolves outdoor and interior tiles accurately', () => {
    const map = buildWorldMap();
    expect(roomAt(map, 10, 10)).toBe('out');
    expect(roomAt(map, 30, 39)).toBe('out');
    for (const [roomId, r] of Object.entries(map.rooms)) {
      if (roomId === 'out') continue;
      expect(roomAt(map, r.x0 + 1, r.y0 + 1)).toBe(roomId);
    }
    expect(roomAt(map, 999, 999)).toBe('out');
  });

  it('4. Local (slot1) and Cloud cache (cloud_cache:<user>) are strictly isolated and summarizeJson works cleanly', () => {
    const localSt = newGame({ name: 'ไนค์', gender: 'm', lang: 'th' });
    localSt.time.day = 15;
    localSt.player.money = 3200;
    const localJson = serialize(localSt);

    const cloudSt = newGame({ name: 'พลอย', gender: 'f', lang: 'th' });
    cloudSt.time.day = 64;
    cloudSt.player.money = 28900;
    const cloudJson = serialize(cloudSt);

    saveLocalRaw(localJson);
    saveCloudCacheRaw('alice', cloudJson);

    expect(localStorage.getItem(SAVE_PREFIX + LOCAL_SLOT)).toBe(localJson);
    expect(localStorage.getItem(SAVE_PREFIX + cloudCacheSlot('alice'))).toBe(cloudJson);

    // Updating Cloud cache never touches Local slot1
    cloudSt.player.money = 31000;
    saveCloudCacheRaw('alice', serialize(cloudSt));
    const localAfter = deserialize(loadLocalRaw()!);
    expect(localAfter.player.name).toBe('ไนค์');
    expect(localAfter.player.money).toBe(3200);

    // Updating Local slot1 never touches Cloud cache
    localSt.player.money = 4500;
    saveLocalRaw(serialize(localSt));
    const cloudAfter = deserialize(loadCloudCacheRaw('alice')!);
    expect(cloudAfter.player.name).toBe('พลอย');
    expect(cloudAfter.player.money).toBe(31000);

    const sum = summarizeJson(loadLocalRaw());
    expect(sum).not.toBeNull();
    expect(sum?.name).toBe('ไนค์');
    expect(sum?.money).toBe(4500);
    expect(sum?.day).toBe(15);
  });

  it('5. Auto-Backup ring buffer keeps strictly the last 3 snapshots, restores cleanly, and survives Cloud.pruneBackups()', () => {
    const ids: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const st = newGame({ name: `Save${i}`, gender: 'm', lang: 'th' });
      st.time.day = i * 10;
      st.player.money = i * 1000;
      const meta = pushAutoBackup(serialize(st), i % 2 === 0 ? 'cloud' : 'local', 'new_game');
      expect(meta).not.toBeNull();
      ids.push(meta!.id);
    }

    const list = listAutoBackups();
    expect(list.length).toBe(MAX_AUTO_BACKUPS);
    expect(list.map(x => x.summary.name)).toEqual(['Save5', 'Save4', 'Save3']);

    // Oldest evicted payloads must be removed from localStorage
    expect(readAutoBackupRaw(ids[0])).toBeNull();
    expect(readAutoBackupRaw(ids[1])).toBeNull();

    // Newest payload restores cleanly
    const rawNewest = readAutoBackupRaw(list[0].id);
    expect(rawNewest).not.toBeNull();
    expect(deserialize(rawNewest!).player.name).toBe('Save5');

    // Legacy Cloud.pruneBackups must NOT delete backup_history
    for (let i = 0; i < 8; i++) {
      localStorage.setItem(`${SAVE_PREFIX}backup_legacy_${i}`, '{}');
    }
    Cloud.pruneBackups();
    expect(listAutoBackups().length).toBe(3);
  });

  it('6. TitleScreen shows 2 separate Continue buttons (Local & Cloud) with summaries when logged in + Save Manager button', async () => {
    document.body.innerHTML = `<div id="title"></div><div id="modal"></div><div id="toasts"></div>`;
    const localSt = newGame({ name: 'ไนค์', gender: 'm', lang: 'th' });
    localSt.time.day = 21;
    localSt.player.money = 5500;
    const cloudSt = newGame({ name: 'พลอย', gender: 'f', lang: 'th' });
    cloudSt.time.day = 45;
    cloudSt.player.money = 19800;

    const onContinueLocal = vi.fn(async () => undefined);
    const onContinueCloud = vi.fn(async () => undefined);
    const openSaveManager = vi.fn(async () => undefined);
    const openNewGameTarget = vi.fn(async () => undefined);

    const ui = new UIManager();
    const host: UIHostCallbacks = {
      getState: () => null,
      getToolIdx: () => 0,
      getTools: () => [],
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
      onContinueLocal,
      onContinueCloud,
      getSaveOverview: async () => ({
        activeMode: 'local',
        playing: false,
        cloudAvailable: true,
        cloudUser: 'tester',
        local: summarizeJson(serialize(localSt)),
        cloud: summarizeJson(serialize(cloudSt)),
        cloudSource: 'remote',
        cloudUpdatedAt: null,
        backups: [],
      }),
      openSaveManager,
      openNewGameTarget,
      onImport: vi.fn(),
      onExitArrange: vi.fn(),
      loadSave: async () => localSt,
      unlockAudio: vi.fn(),
      sfx: vi.fn(),
      getCloudInfo: () => ({ available: true, user: 'tester' }),
      reconcileCloud: async local => local,
      isDevSave: () => false,
      onToggleSprint: vi.fn(),
      onAnalog: vi.fn(),
    };
    ui.init(host);
    const title = new TitleScreen(ui, host);
    await title.show();

    const btnLocal = document.querySelector<HTMLButtonElement>('#tContinue');
    const btnCloud = document.querySelector<HTMLButtonElement>('#tContinueCloud');
    const btnMgr = document.querySelector<HTMLButtonElement>('#tSaveMgr');
    const btnNew = document.querySelector<HTMLButtonElement>('#tNew');

    expect(btnLocal).not.toBeNull();
    expect(btnCloud).not.toBeNull();
    expect(btnMgr).not.toBeNull();
    expect(btnLocal?.textContent).toContain('ไนค์');
    expect(btnLocal?.textContent).toContain('5,500');
    expect(btnCloud?.textContent).toContain('พลอย');
    expect(btnCloud?.textContent).toContain('19,800');
    expect(document.querySelector('#tVer')?.textContent).toBe(APP_VERSION);

    btnLocal?.click();
    expect(onContinueLocal).toHaveBeenCalledTimes(1);
    btnCloud?.click();
    expect(onContinueCloud).toHaveBeenCalledTimes(1);
    btnMgr?.click();
    expect(openSaveManager).toHaveBeenCalledTimes(1);
    btnNew?.click();
    expect(openNewGameTarget).toHaveBeenCalledTimes(1);

    // Prefs persists activeSaveMode cleanly
    Prefs.set('activeSaveMode', 'cloud');
    expect(Prefs.get('activeSaveMode')).toBe('cloud');
    Prefs.set('activeSaveMode', 'local');
  });
});
