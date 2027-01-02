/* Central Game Controller (Phase 5.0).
 * Replaces legacy controller.js + game4..game18 monkey-patch chains with one strict TypeScript coordinator.
 * Fixes Phase 4.36:
 *   #1  Clock pauses cleanly during dialogue/modal via ui.isBlocking()
 *   #7  Clock pauses during Arrange Mode via ui.isBlocking()
 *   #23 Clock pauses on window blur/hidden via power.isPausedByFocus()
 *   L7  Debounces routine save() calls by 600ms (with saveNow() immediate flush on sleep/exit/context-loss). */
import Phaser from 'phaser';
import {
  BALANCE,
  CROPS,
  Cloud,
  LOCAL_SLOT,
  LocalAdapter,
  NPC_HOURS,
  NPCS,
  Prefs,
  TOOLS2,
  weekdayOf,
  autosaveDue,
  backupBeforeV3Migration,
  checkStory,
  chestLoot,
  consumeItem,
  createSaveManager,
  deserialize,
  serialize,
  endDay,
  enforceBag,
  enterFloor,
  listAutoBackups,
  loadCloudCacheRaw,
  loadLocalRaw,
  newGame,
  nextQuickTool,
  noteFloor,
  petOwned,
  pushAutoBackup,
  readAutoBackupRaw,
  refundTicketOrPay,
  resolveQuickTools,
  rockDrop,
  saveCloudCacheRaw,
  saveLocalRaw,
  summarizeJson,
  summarizeState,
  tick,
  toolBusy,
  veinDrop,
  type AllNpcId,
  type CropId,
  type GameState,
  type IslandId,
  type SaveManager,
  type SaveMode,
} from '../../core';
import { bootstrapArt, findPackSrc, iconDataUrl, itemIconSrc } from '../../assets';
import { getLang, isThai, itemName, setLang, t, tList } from '../../i18n';
import {
  $,
  ActivityPanels,
  PanelRenderer,
  SaveManagerModal,
  TitleScreen,
  UIManager,
  applyUiSkin,
  esc,
  type PanelActions,
  type PortraitInfo,
  type SaveOverview,
  type UIHostCallbacks,
} from '../../ui';
import { AudioManager, type FootstepSurface } from '../audio/audio';
import { InputManager } from '../input/input';
import { PowerManager } from '../power/power';
import { AdaptiveQualityController, type QualityPref } from '../power/quality';
import { maybeInstallQaHook } from '../qa/qaHook';
import { HouseArrangeController } from '../world/houseArrange';
import { canPlaceSprinklerAt, getSprinklerTile } from '../world/houseFurniture';
import { ChickenRaceScene } from '../world/ChickenRaceScene';
import { ContestStageScene } from '../world/ContestStageScene';
import { FishingScene } from '../world/FishingScene';
import { OverlayScene } from '../world/OverlayScene';
import { WorldScene, type WorldActionTarget } from '../world/WorldScene';
import { InteractionHandler } from './InteractionHandler';

const GAME_MIN_PER_SEC = (BALANCE.DAY_END_MIN - BALANCE.DAY_START_MIN) / BALANCE.REAL_SECONDS_PER_DAY;
const PORTRAIT_MAP: Partial<Record<string, string>> = {
  pha: 'yai_pha', vet: 'vet', fisher: 'fisher', smith: 'smith',
  cook: 'cook', teller: 'teller', phosop: 'phosop', spirit: 'spirits',
  carpenter: 'carpenter',
};

export class GameController {
  public s: GameState | null = null;
  public playing = false;
  public sleeping = false;
  public sprinklerMoveMode = false;
  public toolIdx = 0;
  public seedType: CropId = 'morning_glory';
  public tools: readonly string[] = TOOLS2;
  public saveIsDev = false;
  public pauseOnBlur = true;

  public ui = new UIManager();
  public audio = new AudioManager();
  public power = new PowerManager();
  public quality!: AdaptiveQualityController;
  public input = new InputManager();
  public panels!: PanelRenderer;
  public activity!: ActivityPanels;
  public saveManager!: SaveManagerModal;
  public title!: TitleScreen;
  public saver: SaveManager = createSaveManager(LocalAdapter);
  public activeSaveMode: SaveMode = 'local';

  protected game: Phaser.Game | null = null;
  protected scene: WorldScene | null = null;
  private fishingScene: FishingScene | null = null;
  public inFishingScene = false;
  private raceScene: ChickenRaceScene | null = null;
  public inRaceScene = false;
  private contestScene: ContestStageScene | null = null;
  public inContestScene = false;
  private webglLost = false;
  private arrange: HouseArrangeController | null = null;
  private interactions!: InteractionHandler;
  private lastHudMin = -1;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private passoutRafId: number | null = null;
  private boundCleanup: Array<() => void> = [];
  private pendingSave = false;
  private booting = false;
  private bootCbs: Array<() => void> = [];
  private lastCloudRaw: string | null = null;
  private lastCloudUser: string | null = null;
  private lastCloudUpdatedAt: string | null = null;
  private lastCloudRev = 0;

  init(): void {
    this.pauseOnBlur = Prefs.get('pauseOnBlur');
    this.activeSaveMode = Prefs.get('activeSaveMode') === 'cloud' && Cloud.user ? 'cloud' : 'local';
    const savedQuality = (Prefs.get('quality') ?? 'auto') as QualityPref;
    this.quality = new AdaptiveQualityController({ isMobile: this.power.isMobile, pref: savedQuality });
    this.quality.onChange(prof => {
      this.power.setMaxFpsOverride(this.inFishingScene ? prof.fishingFpsCap : prof.worldFpsCap);
      this.scene?.overlay?.setQuality({ particleScale: prof.particleScale, sunbeams: prof.sunbeams });
      this.fishingScene?.setQuality({ waterLayers: prof.waterLayers, particleScale: prof.particleScale });
    });
    try {
      const savedLang = localStorage.getItem('mae-ploy-chicken-v2:lang');
      if (savedLang === 'th' || savedLang === 'en') setLang(savedLang);
    } catch {
      // ignore
    }

    const panelAct: PanelActions = {
      getState: () => this.s,
      save: silent => this.save(silent),
      exportSave: () => this.exportSave(),
      importSave: () => this.pickImport(st => this.resume(st), this.activeSaveMode),
      returnToTitle: () => this.returnToTitle(),
      refreshWorld: () => { if (this.s) this.scene?.refreshWorld(this.s); },
      sleep: () => this.sleep(false),
      startRace: () => this.activity.openRace(),
      startArena: () => this.activity.openArena(),
      enterArrangeMode: preselectId => this.enterArrange(preselectId),
      onToolSelected: idx => this.selectTool(idx),
      onCycleSeed: () => this.cycleSeed(),
      onSelectSeed: crop => this.selectSeed(crop),
      getSeedType: () => this.seedType,
      getTools: () => this.tools,
      getToolIdx: () => this.toolIdx,
      setAudio: (music, sfx) => { this.audio.setMusic(music); this.audio.setSfx(sfx); },
      setBatterySaver: on => this.power.setMode(on ? 'auto' : 'off'),
      isBatterySaver: () => this.power.mode === 'auto',
      setQualityPref: pref => {
        Prefs.set('quality', pref);
        const prof = this.quality.setPref(pref);
        this.power.setMaxFpsOverride(this.inFishingScene ? prof.fishingFpsCap : prof.worldFpsCap);
        this.scene?.overlay?.setQuality({ particleScale: prof.particleScale, sunbeams: prof.sunbeams });
        this.fishingScene?.setQuality({ waterLayers: prof.waterLayers, particleScale: prof.particleScale });
      },
      getQualityPref: () => this.quality.pref,
      getQualityTier: () => this.quality.getTier(),
      setPauseOnBlur: on => {
        this.pauseOnBlur = on;
        Prefs.set('pauseOnBlur', on);
      },
      isPauseOnBlur: () => this.pauseOnBlur,
      onCloudChanged: () => {
        if (!Cloud.user) {
          this.lastCloudRaw = null;
          this.lastCloudUser = null;
          this.lastCloudUpdatedAt = null;
          this.lastCloudRev = 0;
          if (this.activeSaveMode === 'cloud') this.setActiveSaveMode('local');
        }
        this.title.refreshIfVisible();
      },
      onContinueFromTitle: () => this.continueFromTitle(),
      getActiveSaveMode: () => this.activeSaveMode,
      openSaveManager: refresh => this.openSaveManager(refresh),
      getNpcPortrait: id => this.portrait(id).portrait,
      getCurrentRoom: () => this.scene?.room ?? 'house',
      isNpcAtWork: id => !!this.scene?.npcs.atWork(id),
      openChickenCard: cid => this.activity.openChickenCard(cid),
      openAnimalCard: aid => this.activity.openAnimalCard(aid),
      afterAction: () => this.after(true),
      sfx: n => this.audio.sfx(n),
      onSpiritJobChanged: (id, job) => { this.scene?.spirits.moveForJob(id, job); },
      onSelectSpiritToThrow: id => { if (this.s) { this.scene?.spirits.selectById(this.s, id); this.ui.refreshSquad(); } },
      onUseBomb: () => this.useMineBomb(),
      onUseLadder: newFloor => {
        if (this.s && this.scene) {
          enterFloor(this.s, newFloor);
          noteFloor(this.s, newFloor);
          this.scene.enterMineFloor(this.s, newFloor);
          this.ui.toast(t('sys.mine_floor', { n: newFloor }), 'good', itemIconSrc('ladder'));
          this.ui.refreshHUD();
          this.after(true);
        }
      },
      getMineFloor: () => this.scene?.mineFloor ?? 1,
      hasBicycle: () => !!this.s?.p42?.owned?.bicycle,
      spawnHeartAtPet: pk => {
        const pos = this.scene?.pets.getPos(pk);
        if (pos) this.scene?.fx.spawnHeart(pos.x, pos.y - 12);
      },
      startSprinklerMove: () => this.startSprinklerMove(),
      canPlaceSprinkler: (tx, ty) => {
        if (!this.s || !this.scene) return false;
        const [curSx, curSy] = getSprinklerTile(this.s);
        return canPlaceSprinklerAt(this.scene.map, this.s, tx, ty, [Math.floor(curSx), Math.floor(curSy)]);
      },
      onEnterContestStage: plan => this.enterContestStage(plan),
    };
    this.panels = new PanelRenderer(this.ui, panelAct);
    this.activity = new ActivityPanels(this.ui, {
      getState: () => this.s,
      afterAction: () => this.after(true),
      refreshWorld: () => { if (this.s) this.scene?.refreshWorld(this.s); },
      saveNow: () => this.saveNow(true, true),
      sfx: name => this.audio.sfx(name),
      onFishingPhase: phase => {
        if (!this.scene) return;
        if (phase === 'stop') this.scene.stopFishingVisual();
        else this.scene.fx.setFishingState(phase);
      },
      setModalActionHook: fn => { this.input.onModalAction = fn; },
      onEnterDeepSea: (island, hasBoat, charter) => this.enterFishingSpot(island, hasBoat, charter),
      canEnterChickenRace: () => this.canEnterChickenRace(),
      onEnterChickenRace: (cid, tierIdx, youSpd, aiSpds) => this.enterChickenRace(cid, tierIdx, youSpd, aiSpds),
      onEnterContestStage: plan => this.enterContestStage(plan),
    });
    this.saveManager = new SaveManagerModal(this.ui, {
      getSaveOverview: refresh => this.getSaveOverview(refresh),
      copyLocalToCloud: () => this.copyLocalToCloud(),
      copyCloudToLocal: () => this.copyCloudToLocal(),
      restoreBackup: (id, target) => this.restoreBackup(id, target),
      exportSlot: target => this.exportSlot(target),
      importToSlot: target => {
        this.pickImport(st => {
          if (this.playing && this.activeSaveMode === target) {
            this.resume(st);
          } else {
            this.title.refreshIfVisible();
            void this.saveManager.open(false);
          }
        }, target);
      },
      openAccount: mode => this.panels.openAccount(mode),
    });
    this.interactions = new InteractionHandler({
      getState: () => this.s,
      getScene: () => this.scene,
      getTools: () => this.tools,
      getToolIdx: () => this.toolIdx,
      getSeedType: () => this.seedType,
      ui: this.ui,
      audio: this.audio,
      panels: this.panels,
      activity: this.activity,
      after: refreshWorld => this.after(refreshWorld),
    });

    const host: UIHostCallbacks = {
      getState: () => this.s,
      getToolIdx: () => this.toolIdx,
      getTools: () => this.tools,
      getSeedType: () => this.seedType,
      getFloor: () => (this.scene?.room === 'mine' ? this.scene.mineFloor : null),
      getSpiritCounts: () => (this.s && this.scene ? this.scene.spirits.counts(this.s) : null),
      hasCallableSpiritNearby: () => !!this.scene?.hasCallableSpiritNearby(),
      isTouch: () => this.input.isTouch(),
      isSprinting: () => this.input.isSprinting(),
      isRidingBike: () => !!this.scene?.ridingBike,
      selectTool: i => this.selectTool(i),
      cycleSeed: () => this.cycleSeed(),
      openInventory: () => this.panels.openInventory(),
      openCompendium: () => this.panels.openCompendium(),
      openMenu: () => this.panels.openMenu(),
      openGuide: () => this.panels.openGuide(),
      openFortune: () => this.panels.openFortune(),
      openCalendar: () => this.panels.openCalendar(),
      openQuests: () => this.panels.openQuests(),
      openStatus: tab => this.panels.openStatus(tab),
      openAccount: mode => this.panels.openAccount(mode),
      openToolsPanel: tab => this.panels.openToolsPanel(tab ?? 'act'),
      onAction: () => this.input.pressAction(),
      onWhistle: () => this.input.cmd('whistle'),
      onThrow: () => this.input.cmd('throw'),
      onCycleSpirit: () => this.input.cmd('cycle'),
      onToggleBike: () => this.toggleBike(),
      onQuickSlot: () => this.executeQuickSlot(),
      onStartNew: opts => this.startNew(opts),
      onResume: st => this.resume(st),
      onContinueFromTitle: () => this.continueFromTitle(),
      onContinueLocal: () => this.continueLocal(),
      onContinueCloud: () => this.continueCloud(),
      getSaveOverview: refresh => this.getSaveOverview(refresh),
      openSaveManager: refresh => this.openSaveManager(refresh),
      openNewGameTarget: async onPicked => {
        const ov = await this.getSaveOverview(true);
        this.saveManager.openNewGameTargetModal(ov, onPicked);
      },
      onImport: cb => this.pickImport(cb, 'local'),
      onExitArrange: () => { this.arrange?.exit(); this.input.consumeAction(); },
      loadSave: () => this.loadLocalSave(),
      unlockAudio: () => this.audio.unlock(),
      sfx: name => this.audio.sfx(name),
      getCloudInfo: () => ({ available: Cloud.available, user: Cloud.user }),
      reconcileCloud: local => this.reconcileCloud(local),
      isDevSave: () => this.saveIsDev,
      onToggleSprint: on => { this.input.sprinting = on; },
      onAnalog: (x, y, active) => { this.input.analog.x = x; this.input.analog.y = y; this.input.analog.active = active; },
      getCurrentRoom: () => this.scene?.room ?? 'house',
      isArrangeMode: () => this.ui.arrangeMode,
      onEnterArrange: () => this.enterArrange(),
      onOpenSpiritCard: id => this.panels.npcModals.openSpiritCard(id),
    };

    this.ui.init(host);
    this.title = new TitleScreen(this.ui, host);
    this.input.attach({
      ui: this.ui,
      isPlaying: () => this.playing,
      isRidingBike: () => !!this.scene?.ridingBike,
      unlockAudio: () => this.audio.unlock(),
      onExitArrange: () => { this.arrange?.exit(); this.input.consumeAction(); },
      onOpenMenu: () => this.panels.openMenu(),
      onOpenInventory: () => this.panels.openInventory(),
      onSelectTool: i => this.selectTool(i),
      onCycleSeed: () => this.cycleSeed(),
      onToggleBike: () => this.toggleBike(),
      getToolCount: () => this.tools.length,
      getToolIdx: () => this.toolIdx,
      isSeedToolAt: i => this.tools[i] === 'seed',
      isSprinklerMoveMode: () => this.sprinklerMoveMode,
      onCancelSprinklerMove: () => this.cancelSprinklerMove(),
      isFishingActive: () => this.inFishingScene || this.inRaceScene || this.inContestScene,
    });
    this.power.attach({
      getGame: () => this.game,
      isBusy: () => this.sleeping || !!(this.scene && this.input.dir().x !== 0) || !!(this.scene && this.input.dir().y !== 0),
      isTitleVisible: () => this.ui.isTitleVisible(),
      isBlockingUI: () => this.ui.isBlocking(),
      isFishingActive: () => this.inFishingScene || this.inRaceScene || this.inContestScene,
    });

    const onBeforeUnload = () => {
      if (this.pendingSave && this.s) void this.saveNow(true);
    };
    const onPageHide = () => {
      if (this.s) void this.saveNow(true);
    };
    const onVisChange = () => {
      if (!document.hidden) this.quality?.resetWarmup();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    // R2-P2-22 fix: reset quality warmup on tab return so GC/resume frame spikes never falsely downgrade tier
    document.addEventListener('visibilitychange', onVisChange);
    this.boundCleanup.push(
      () => window.removeEventListener('beforeunload', onBeforeUnload),
      () => window.removeEventListener('pagehide', onPageHide),
      () => document.removeEventListener('visibilitychange', onVisChange)
    );
    Cloud.onStorageError = () => {
      this.ui.toast(t('sys.storage_full_cloud'), 'bad');
    };
    Cloud.onExternalChange = () => {
      this.ui.toast(t('sys.tab_conflict'), 'bad');
    };
    Cloud.onSyncError = err => {
      this.ui.toast(
        err === 'auth_expired' ? t('sys.session_expired') : t('sys.cloud_sync_fail'),
        'bad'
      );
    };
    Cloud.onPushSuccess = (json, user) => {
      if (Cloud.user !== user) return;
      if (!saveCloudCacheRaw(user, json)) {
        this.ui.toast(t('sys.storage_full_save'), 'bad');
      }
      this.lastCloudRev = Cloud.rev;
      this.lastCloudRaw = json;
      this.lastCloudUser = user;
      this.lastCloudUpdatedAt = new Date().toISOString();
    };
    Cloud.onConflict = () => {
      // R6B-P1-01 fix: never hijack an active modal or trigger saveNow(true) 409 loop;
      // pause auto-sync and show a non-intrusive toast with an inline button to open Save Manager when ready.
      this.ui.toast(t('save_mgr.cloud_conflict_toast'), 'bad', undefined, {
        label: t('save_mgr.btn'),
        onClick: () => void this.openSaveManager(true, { skipSave: true }),
      });
    };
    if (import.meta.env.DEV) {
      maybeInstallQaHook(this);
    }
  }

  private lastLocalCorrupt = false;
  private checkedCorruptBoot = false;

  /** R5-P2-06 + R7-P3-05 fix: detect corrupt slot1 on startup, preserve it once (only remove slot1 if backup succeeded), and auto-open Save Recovery modal. */
  async checkCorruptLocalOnBoot(): Promise<boolean> {
    if (this.checkedCorruptBoot || this.playing) return false;
    this.checkedCorruptBoot = true;
    const raw = loadLocalRaw();
    if (!raw) return false;
    try {
      deserialize(raw);
      return false;
    } catch {
      this.lastLocalCorrupt = true;
      const bakKey = await this.saver.backupCorrupt('slot1');
      if (bakKey) await this.saver.remove('slot1');
      this.ui.toast(t('save_corrupt_backup'), 'bad');
      this.title.refreshIfVisible();
      this.openCorruptRecoveryModal();
      return true;
    }
  }

  setActiveSaveMode(mode: SaveMode): void {
    const effective: SaveMode = mode === 'cloud' && Cloud.user ? 'cloud' : 'local';
    this.activeSaveMode = effective;
    Prefs.set('activeSaveMode', effective);
  }

  async loadLocalSave(): Promise<GameState | null> {
    this.lastLocalCorrupt = false;
    try {
      const raw = loadLocalRaw();
      if (raw) backupBeforeV3Migration(raw, 'local');
      const save = await this.saver.load();
      this.saveIsDev = !!(save?.p41?.dev);
      return save;
    } catch {
      // R5-A09-02 / R1-P1-08 / R3-P2-08 / R7-P3-05 fix: preserve corrupt save in backup slot ONCE; only clear slot1 if backup succeeded!
      this.lastLocalCorrupt = true;
      const bakKey = await this.saver.backupCorrupt('slot1');
      if (bakKey) await this.saver.remove('slot1');
      this.ui.toast(t('save_corrupt_backup'), 'bad');
      return null;
    }
  }

  async getSaveOverview(refreshCloud = false): Promise<SaveOverview> {
    const localRaw = loadLocalRaw();
    let localSummary = summarizeJson(localRaw);
    if (this.playing && this.s && this.activeSaveMode === 'local') {
      localSummary = summarizeState(this.s, localSummary?.savedAt ?? new Date().toISOString());
    }

    const user = Cloud.user;
    let cloudSummary = null;
    let cloudSource: 'remote' | 'cache' | 'none' | 'offline' = 'none';
    let cloudUpdatedAt: string | null = null;

    if (user) {
      const cacheRaw = loadCloudCacheRaw(user);
      if (refreshCloud) {
        const expectedEpoch = Cloud.epoch;
        const expectedUser = user;
        try {
          const r = await Cloud.pull();
          if (Cloud.epoch === expectedEpoch && Cloud.user === expectedUser) {
            if (r.ok) {
              if (typeof r.rev === 'number' && Number.isFinite(r.rev)) {
                this.lastCloudRev = r.rev;
                if (!Cloud.pending) Cloud.setRev(r.rev);
              }
              this.lastCloudUser = user;
              this.lastCloudUpdatedAt = r.updatedAt ?? null;
              cloudUpdatedAt = this.lastCloudUpdatedAt;
              if (r.data) {
                this.lastCloudRaw = r.data;
                cloudSummary = summarizeJson(r.data);
                cloudSource = 'remote';
              } else if (cacheRaw) {
                this.lastCloudRaw = null;
                cloudSummary = summarizeJson(cacheRaw);
                cloudSource = 'cache';
              } else {
                this.lastCloudRaw = null;
                cloudSummary = null;
                cloudSource = 'none';
              }
            } else {
              cloudSource = 'offline';
              const fallback = cacheRaw ?? (this.lastCloudUser === user ? this.lastCloudRaw : null);
              cloudSummary = summarizeJson(fallback);
              cloudUpdatedAt = this.lastCloudUser === user ? this.lastCloudUpdatedAt : null;
            }
          }
        } catch {
          cloudSource = 'offline';
          const fallback = cacheRaw ?? (this.lastCloudUser === user ? this.lastCloudRaw : null);
          cloudSummary = summarizeJson(fallback);
        }
      } else {
        const memRaw = this.lastCloudUser === user ? this.lastCloudRaw : null;
        if (memRaw) {
          cloudSummary = summarizeJson(memRaw);
          cloudSource = 'remote';
          cloudUpdatedAt = this.lastCloudUpdatedAt;
        } else if (cacheRaw) {
          cloudSummary = summarizeJson(cacheRaw);
          cloudSource = 'cache';
        }
      }
      if (this.playing && this.s && this.activeSaveMode === 'cloud') {
        cloudSummary = summarizeState(this.s, cloudUpdatedAt ?? cloudSummary?.savedAt ?? new Date().toISOString());
      }
    }

    return {
      activeMode: this.activeSaveMode,
      playing: this.playing,
      cloudAvailable: Cloud.available,
      cloudUser: user,
      local: localSummary,
      cloud: cloudSummary,
      cloudSource,
      cloudUpdatedAt,
      backups: listAutoBackups(),
    };
  }

  async openSaveManager(refreshCloud = true, opts?: { skipSave?: boolean }): Promise<void> {
    if (!opts?.skipSave && !Cloud.pausedByConflict && this.playing && this.s) {
      await this.saveNow(true);
    }
    await this.saveManager.open(refreshCloud);
  }

  async copyLocalToCloud(): Promise<boolean> {
    if (!Cloud.user) return false;
    const localRaw = loadLocalRaw();
    if (!localRaw) return false;
    const user = Cloud.user;
    const expectedEpoch = Cloud.epoch;
    if (Cloud.pausedByTab) {
      this.ui.toast(t('sys.import_cloud_paused'), 'bad');
      return false;
    }
    let prevCloudRaw: string | null = loadCloudCacheRaw(user);
    let remote: Awaited<ReturnType<typeof Cloud.pull>> | null = null;
    try {
      remote = await Cloud.pull();
    } catch {
      remote = null;
    }
    if (Cloud.pausedByTab) {
      this.ui.toast(t('sys.import_cloud_paused'), 'bad');
      return false;
    }
    if (Cloud.epoch !== expectedEpoch || Cloud.user !== user) return false;
    if (!remote || !remote.ok) {
      this.ui.toast(t('sys.cloud_sync_fail'), 'bad');
      return false;
    }
    if (typeof remote.rev === 'number' && Number.isFinite(remote.rev)) {
      Cloud.setRev(remote.rev);
      this.lastCloudRev = Cloud.rev;
    }
    if (remote.data) prevCloudRaw = remote.data;
    if (prevCloudRaw) pushAutoBackup(prevCloudRaw, 'cloud', 'copy_to_cloud');
    // R6B-P2-13 / R6B-P1-01 / R7-P2-02 fix: push FIRST, never mutate cloud_cache or return success on ANY failure (409/500/401/offline)!
    const res = await Cloud.push(localRaw, Cloud.rev);
    if (res.aborted) return false;
    if (res.conflict) {
      Cloud.pausedByConflict = true;
      this.ui.toast(t('save_mgr.cloud_conflict_toast'), 'bad');
      return false;
    }
    if (!res.ok) {
      this.ui.toast(res.status === 401 ? t('sys.session_expired') : t('sys.cloud_sync_fail'), 'bad');
      return false;
    }
    this.lastCloudRev = Cloud.rev;
    if (this.playing && this.activeSaveMode === 'cloud') {
      try {
        this.resume(deserialize(localRaw));
      } catch {
        /* ignore */
      }
    }
    this.title.refreshIfVisible();
    return true;
  }

  async copyCloudToLocal(): Promise<boolean> {
    if (!Cloud.user) return false;
    const user = Cloud.user;
    const expectedEpoch = Cloud.epoch;
    let cloudRaw: string | null = null;
    try {
      const remote = await Cloud.pull();
      if (Cloud.epoch !== expectedEpoch || Cloud.user !== user) return false;
      if (remote.ok && remote.data) {
        if (typeof remote.rev === 'number' && Number.isFinite(remote.rev)) {
          Cloud.setRev(remote.rev);
          this.lastCloudRev = Cloud.rev;
        }
        cloudRaw = remote.data;
        this.lastCloudRaw = remote.data;
        this.lastCloudUser = user;
        this.lastCloudUpdatedAt = remote.updatedAt ?? null;
      }
    } catch {
      /* fall back to cached cloud save */
    }
    if (!cloudRaw) {
      cloudRaw = (this.lastCloudUser === user ? this.lastCloudRaw : null) ?? loadCloudCacheRaw(user);
    }
    if (!cloudRaw) return false;
    let parsed: GameState;
    try {
      parsed = deserialize(cloudRaw);
    } catch {
      this.ui.toast(t('import_fail'), 'bad');
      return false;
    }
    const prevLocal = loadLocalRaw();
    if (prevLocal) pushAutoBackup(prevLocal, 'local', 'copy_to_local');
    if (!saveLocalRaw(cloudRaw)) {
      this.ui.toast(t('sys.storage_full_save'), 'bad');
      return false;
    }
    if (this.playing && this.activeSaveMode === 'local') {
      this.resume(parsed);
    }
    this.title.refreshIfVisible();
    return true;
  }

  async restoreBackup(backupId: string, target: SaveMode): Promise<boolean> {
    const raw = readAutoBackupRaw(backupId);
    if (!raw) return false;
    let parsed: GameState;
    try {
      parsed = deserialize(raw);
    } catch {
      this.ui.toast(t('import_fail'), 'bad');
      return false;
    }
    if (target === 'local') {
      const prevLocal = loadLocalRaw();
      if (prevLocal) pushAutoBackup(prevLocal, 'local', 'restore');
      if (!saveLocalRaw(raw)) {
        this.ui.toast(t('sys.storage_full_save'), 'bad');
        return false;
      }
      if (this.playing && this.activeSaveMode === 'local') {
        this.resume(parsed);
      }
      this.title.refreshIfVisible();
      return true;
    }
    if (!Cloud.user) return false;
    const user = Cloud.user;
    const expectedEpoch = Cloud.epoch;
    if (Cloud.pausedByTab) {
      this.ui.toast(t('sys.import_cloud_paused'), 'bad');
      return false;
    }
    let prevCloudRaw: string | null = loadCloudCacheRaw(user);
    let remote: Awaited<ReturnType<typeof Cloud.pull>> | null = null;
    try {
      remote = await Cloud.pull();
    } catch {
      remote = null;
    }
    if (Cloud.pausedByTab) {
      this.ui.toast(t('sys.import_cloud_paused'), 'bad');
      return false;
    }
    if (Cloud.epoch !== expectedEpoch || Cloud.user !== user) return false;
    if (!remote || !remote.ok) {
      this.ui.toast(t('sys.cloud_sync_fail'), 'bad');
      return false;
    }
    if (typeof remote.rev === 'number' && Number.isFinite(remote.rev)) {
      Cloud.setRev(remote.rev);
      this.lastCloudRev = Cloud.rev;
    }
    if (remote.data) prevCloudRaw = remote.data;
    if (prevCloudRaw) pushAutoBackup(prevCloudRaw, 'cloud', 'restore');
    // R6B-P2-13 / R6B-P1-01 / R7-P2-02 fix: push FIRST, never mutate cloud_cache or return success on ANY failure (409/500/401/offline)!
    const res = await Cloud.push(raw, Cloud.rev);
    if (res.aborted) return false;
    if (res.conflict) {
      Cloud.pausedByConflict = true;
      this.ui.toast(t('save_mgr.cloud_conflict_toast'), 'bad');
      return false;
    }
    if (!res.ok) {
      this.ui.toast(res.status === 401 ? t('sys.session_expired') : t('sys.cloud_sync_fail'), 'bad');
      return false;
    }
    this.lastCloudRev = Cloud.rev;
    if (this.playing && this.activeSaveMode === 'cloud') {
      this.resume(parsed);
    }
    this.title.refreshIfVisible();
    return true;
  }

  async exportSlot(target: SaveMode): Promise<void> {
    if (this.playing && this.s && this.activeSaveMode === target) {
      await this.saveNow(true);
      this.saver.exportFile(this.s);
      return;
    }
    let raw: string | null = null;
    if (target === 'local') {
      raw = loadLocalRaw();
    } else if (Cloud.user) {
      raw = (this.lastCloudUser === Cloud.user ? this.lastCloudRaw : null) ?? loadCloudCacheRaw(Cloud.user);
      if (!raw) {
        try {
          const r = await Cloud.pull();
          if (r.ok && r.data) raw = r.data;
        } catch {
          /* ignore */
        }
      }
    }
    if (!raw) return;
    try {
      this.saver.exportFile(deserialize(raw));
    } catch {
      this.ui.toast(t('import_fail'), 'bad');
    }
  }

  private openCorruptRecoveryModal(): void {
    const th = isThai();
    const hasCloud = !!Cloud.user;
    const backups = listAutoBackups();
    const latestBackup = backups[0] ?? null;
    const latestNote = latestBackup
      ? `<p class="note">${esc(t('sys.corrupt_latest_backup', {
          name: latestBackup.summary.name || (th ? 'ฟาร์ม' : 'Farm'),
          day: String(latestBackup.summary.day),
        }))}</p>`
      : '';
    const body = `<p class="note">${esc(t('sys.corrupt_recovery_desc'))}</p>${latestNote}`;
    // R7-P3-07 fix: compact .btn.small + wide modal so all recovery actions fit cleanly on 1 row on desktop
    const foot = `<div class="btnrow">
      ${latestBackup ? `<button type="button" class="btn small gold" id="recLatest">${esc(t('sys.corrupt_restore_latest'))}</button>` : ''}
      ${backups.length > 0 ? `<button type="button" class="btn small mint" id="recMgr">${esc(t('save_mgr.btn'))}</button>` : ''}
      ${hasCloud ? `<button type="button" class="btn small mint" id="recCloud">${esc(t('save_mgr.continue_cloud'))}</button>` : ''}
      <button type="button" class="btn small sky" id="recImport">${esc(t('import'))}</button>
      <button type="button" class="btn small pink" id="recNew">${esc(t('new_game'))}</button>
    </div>`;
    const p = this.ui.modal({
      title: t('sys.corrupt_recovery_title'),
      body,
      foot,
      wide: true,
      hideMoney: true,
    });
    p?.querySelector('#recLatest')?.addEventListener('click', () => {
      if (!latestBackup) return;
      void (async () => {
        const ok = await this.restoreBackup(latestBackup.id, 'local');
        if (!ok) return;
        this.ui.closeModal(true);
        this.lastLocalCorrupt = false;
        // R8-P3-04 fix: toast AFTER continueLocal() finishes resume()/teardownSession() so it is not wiped immediately
        await this.continueLocal();
        if (this.s && !this.lastLocalCorrupt) {
          this.ui.toast(t('save_mgr.restored_local'), 'good');
        }
      })();
    });
    p?.querySelector('#recMgr')?.addEventListener('click', () => {
      this.ui.closeModal(true);
      this.lastLocalCorrupt = false;
      void this.openSaveManager(true, { skipSave: true });
    });
    p?.querySelector('#recCloud')?.addEventListener('click', () => {
      this.ui.closeModal(true);
      this.lastLocalCorrupt = false;
      void this.continueCloud();
    });
    p?.querySelector('#recImport')?.addEventListener('click', () => {
      this.ui.closeModal(true);
      this.lastLocalCorrupt = false;
      this.pickImport(st => {
        $('#title')?.classList.add('hidden');
        this.setActiveSaveMode('local');
        this.resume(st);
      }, 'local');
    });
    p?.querySelector('#recNew')?.addEventListener('click', () => {
      this.ui.closeModal(true);
      this.lastLocalCorrupt = false;
      this.title.charSelect('f', 'local');
    });
  }

  /** Continue strictly from Local (slot1). Never touches or pulls Cloud. */
  async continueLocal(): Promise<void> {
    this.audio.unlock();
    const local = await this.loadLocalSave();
    const titleEl = $('#title');
    if (this.lastLocalCorrupt) {
      this.title.refreshIfVisible();
      this.openCorruptRecoveryModal();
      return;
    }
    if (!local) {
      this.ui.toast(t('sys.no_local_save'), 'bad');
      this.title.refreshIfVisible();
      return;
    }
    this.setActiveSaveMode('local');
    titleEl?.classList.add('hidden');
    this.resume(local);
  }

  /** Continue strictly from Cloud (with per-account offline cache). Never touches Local (slot1). */
  async continueCloud(): Promise<void> {
    this.audio.unlock();
    if (!Cloud.user) {
      this.ui.toast(t('sys.sign_in_cloud_first'), 'bad');
      return;
    }
    const user = Cloud.user;
    const expectedEpoch = Cloud.epoch;
    const titleEl = $('#title');
    const cacheRaw = loadCloudCacheRaw(user);

    try {
      const remote = await Cloud.pull();
      if (Cloud.epoch !== expectedEpoch || Cloud.user !== user) return;
      if (remote.ok && remote.data) {
        if (typeof remote.rev === 'number' && Number.isFinite(remote.rev)) Cloud.setRev(remote.rev);
        Cloud.clearConflictPause();
        if (cacheRaw && cacheRaw !== remote.data) {
          pushAutoBackup(cacheRaw, 'cloud', 'cloud_sync');
        }
        backupBeforeV3Migration(remote.data, 'cloud');
        const st = deserialize(remote.data);
        saveCloudCacheRaw(user, remote.data);
        this.lastCloudRaw = remote.data;
        this.lastCloudUser = user;
        this.lastCloudUpdatedAt = remote.updatedAt ?? null;
        this.setActiveSaveMode('cloud');
        titleEl?.classList.add('hidden');
        this.resume(st);
        return;
      }
      if (!remote.ok && cacheRaw) {
        backupBeforeV3Migration(cacheRaw, 'cloud');
        const st = deserialize(cacheRaw);
        this.setActiveSaveMode('cloud');
        titleEl?.classList.add('hidden');
        this.ui.toast(t('sys.offline_cloud_cache'), '');
        this.resume(st);
        return;
      }
      if (remote.ok && !remote.data && cacheRaw) {
        backupBeforeV3Migration(cacheRaw, 'cloud');
        const st = deserialize(cacheRaw);
        this.setActiveSaveMode('cloud');
        Cloud.queue(cacheRaw);
        titleEl?.classList.add('hidden');
        this.resume(st);
        return;
      }
    } catch {
      if (cacheRaw) {
        try {
          backupBeforeV3Migration(cacheRaw, 'cloud');
          const st = deserialize(cacheRaw);
          this.setActiveSaveMode('cloud');
          titleEl?.classList.add('hidden');
          this.resume(st);
          return;
        } catch {
          /* fall through */
        }
      }
    }
    this.ui.toast(t('sys.no_cloud_save'), 'bad');
    this.title.refreshIfVisible();
  }

  async continueFromTitle(): Promise<void> {
    if (this.activeSaveMode === 'cloud' && Cloud.user) {
      await this.continueCloud();
    } else {
      await this.continueLocal();
    }
  }

  /** Retained for backwards compatibility with UIHostCallbacks; never auto-overwrites either slot. */
  async reconcileCloud(localSave: GameState): Promise<GameState | null> {
    return localSave;
  }

  portrait(who: string): PortraitInfo {
    const file = PORTRAIT_MAP[who];
    if (file) return { portrait: `assets/portraits/${file}.jpg`, name: who === 'spirit' ? t('squad') : t(`npc.${who}`) };
    const packPortrait = findPackSrc(`portrait_${who}`);
    if (packPortrait) return { portrait: packPortrait, name: t(`npc.${who}`) };
    if (who === 'rancher' || who === 'courier') {
      const spriteSrc = findPackSrc(`p_${who}__front`) || iconDataUrl(`p_${who}_0_0`) || iconDataUrl('p_carpenter_0_0') || 'assets/portraits/carpenter.jpg';
      return { portrait: spriteSrc, name: t(`npc.${who}`) };
    }
    const g = this.s?.player.gender === 'm' ? 'm' : 'f';
    return { portrait: `assets/portraits/player_${g}.jpg`, name: this.s?.player.name ?? '' };
  }

  startNew(opts: { name: string; gender: 'f' | 'm'; lang: 'th' | 'en'; target?: SaveMode }): void {
    const target: SaveMode = opts.target === 'cloud' && Cloud.user ? 'cloud' : 'local';
    // Phase 5.2.10: Auto-Backup existing save in the chosen target BEFORE replacing it!
    if (target === 'local') {
      const prev = loadLocalRaw();
      if (prev) pushAutoBackup(prev, 'local', 'new_game');
    } else if (Cloud.user) {
      const prev = (this.lastCloudUser === Cloud.user ? this.lastCloudRaw : null) ?? loadCloudCacheRaw(Cloud.user);
      if (prev) pushAutoBackup(prev, 'cloud', 'new_game');
    }
    this.setActiveSaveMode(target);
    this.s = newGame({ name: opts.name, gender: opts.gender, lang: opts.lang });
    this.begin(true);
  }

  resume(state: GameState): void {
    this.s = state;
    this.begin(false);
  }

  /** R5-A10-01 / R3-P3-07 fix: full session teardown preventing leaked timers, rAFs, modals, arrange mode, BGM, or inputs. */
  private teardownSession(): void {
    if (this.passoutRafId !== null) {
      cancelAnimationFrame(this.passoutRafId);
      this.passoutRafId = null;
    }
    if (this.inFishingScene) this.exitFishingSpot();
    if (this.inRaceScene) this.exitChickenRace(false);
    if (this.inContestScene) this.exitContestStage();
    this.audio.stopSeaAmbiance();
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.sleeping = false;
    this.cancelSprinklerMove();
    this.arrange?.exit();
    this.ui.closeModal(true);
    this.ui.closeDialog();
    this.ui.setHub(false);
    this.ui.setNotifOpen(false);
    this.ui.setSpBoxOpen(false);
    this.ui.closeToolbar();
    // R6A-P3-12 fix: clear stale toasts when tearing down a session
    const tb = $('#toasts');
    if (tb) tb.innerHTML = '';
    this.scene?.stopFishingVisual();
    this.input.clear();
  }

  private begin(isNew: boolean): void {
    if (!this.s) return;
    this.teardownSession();
    setLang(this.s.lang);
    this.s.settings.music = Boolean(Prefs.get('music') ?? this.s.settings.music);
    this.s.settings.sfx = Boolean(Prefs.get('sfx') ?? this.s.settings.sfx);
    this.audio.setMusic(this.s.settings.music);
    this.audio.setSfx(this.s.settings.sfx);
    this.audio.music('day');
    this.playing = true;
    this.syncTools();
    this.toolIdx = 0;
    this.lastHudMin = -1;

    this.bootPhaser(() => {
      if (!this.s || !this.scene) return;
      this.arrange = new HouseArrangeController(
        this.ui,
        this.scene.map,
        () => this.s,
        () => { if (this.s) { this.scene?.refreshWorld(this.s); void this.save(true); } },
        (offsetY, wide) => this.scene?.setCameraShiftY(offsetY, wide)
      );
      this.scene.loadState(this.s);
      $('#title')?.classList.add('hidden');
      this.ui.showHUD(true);
      this.syncTools();
      this.ui.refreshHUD();
      if (isNew || !this.s.story.introDone) {
        const henName = this.s.chickens[0]?.name ?? '';
        const lines = tList('pha.intro').map(l => l.replace('{hen}', henName));
        this.ui.dialog(lines, this.portrait('pha'), () => {
          if (!this.s) return;
          this.s.story.introDone = true;
          void this.saveNow(true);
          this.ui.toast(t(this.input.isTouch() ? 'help_touch' : 'help'));
        });
      }
    });
  }

  private bootPhaser(onReady: () => void): void {
    if (this.scene?.ready) {
      onReady();
      return;
    }
    this.bootCbs.push(onReady);
    if (this.booting || this.game) return;
    this.booting = true;
    void bootstrapArt()
      .catch(err => console.error('art load failed', err))
      .then(() => {
        applyUiSkin();
        if (this.game) return;
        const worldScene = new WorldScene();
        worldScene.hooks = {
          getState: () => this.s,
          getDir: () => this.input.dir(),
          isSprinting: () => this.input.isSprinting(),
          isBlockingUI: () => this.ui.isBlocking(),
          consumeAction: () => this.input.consumeAction(),
          consumeCmd: () => this.input.consumeCmd(),
          onUpdate: dt => this.update(dt),
          onInteract: tgt => this.interact(tgt),
          onDoorEntered: room => this.onDoorEntered(room),
          onDoorFade: apply => this.ui.fadeIris(apply),
          onToast: (m, k, ic) => this.ui.toast(m, k, ic),
          onSfx: n => this.audio.sfx(n),
          onFootstep: run => this.audio.footstep(run, this.detectFootstepSurface()),
          onEmergencySave: () => { if (this.s) void this.saveNow(true); },
          onReady: () => {
            this.scene = worldScene;
            this.booting = false;
            this.scene.syncArtTextures();
            this.ui.refreshHUD();
            const cbs = this.bootCbs.splice(0);
            for (const cb of cbs) cb();
          },
          onCycleSpirit: () => this.ui.refreshSquad(),
          onNearCallableSpiritChange: near => this.ui.setWhistleNearby(near),
          onDirty: () => this.after(true),
          onMineLadderDown: next => {
            if (!this.s || !this.scene) return;
            enterFloor(this.s, next);
            noteFloor(this.s, next);
            this.scene.enterMineFloor(this.s, next);
            this.ui.refreshHUD();
            this.ui.toast(t('sys.mine_floor', { n: next }), 'good', itemIconSrc('ladder') || undefined);
          },
          onMineChest: () => {
            if (!this.s || !this.scene) return;
            const loot = chestLoot(this.s, this.scene.mineFloor);
            const th = isThai();
            const baseTxt = loot.money ? `+${loot.money.toLocaleString()} ${th ? 'บาท' : 'THB'}` : itemName(String(loot.key ?? ''));
            const txt =
              loot.where === 'chest'
                ? t('bag_chest_moved', { item: baseTxt })
                : loot.where === 'overflow'
                  ? `${baseTxt} (${th ? 'เก็บสำรองไว้แล้ว' : 'saved in overflow'})`
                  : baseTxt;
            this.audio.sfx('win');
            this.ui.toast(txt, 'good', loot.money ? itemIconSrc('coin') : itemIconSrc(String(loot.key ?? '')) || undefined);
            this.after(true);
          },
          onLeverClick: actionType => this.interactions.onObject({ type: actionType }),
          onSpiritClick: id => {
            if (!this.ui.isBlocking() && !this.sprinklerMoveMode && !this.arrange?.active) {
              this.panels.npcModals.openSpiritCard(id);
            }
          },
          onMineLiftPrompt: () => {
            if (!this.s || !this.scene) return;
            this.activity.openMineLift(f => {
              if (!this.s || !this.scene) return;
              if (f === 0) {
                this.audio.sfx('door');
                this.scene.teleportTo(this.s, 'out', 72, 4);
                this.ui.refreshHUD();
                return;
              }
              enterFloor(this.s, f);
              noteFloor(this.s, f);
              this.scene.enterMineFloor(this.s, f);
              this.ui.refreshHUD();
            }, this.scene.mineFloor);
          },
          getArrangeState: () =>
            this.arrange?.active
              ? {
                  active: true,
                  selected: this.arrange.selected,
                  onSelect: id => this.arrange?.select(id),
                  onDrag: (wx, wy) => this.arrange?.dragToWorld(wx, wy),
                }
              : null,
          getActiveTool: () => this.tools[this.toolIdx] ?? 'hand',
          isSprinklerMoveMode: () => this.sprinklerMoveMode,
        };
        const initialProf = this.quality.getProfile();
        this.power.setMaxFpsOverride(initialProf.worldFpsCap);
        const fishingScene = new FishingScene();
        this.fishingScene = fishingScene;
        const raceScene = new ChickenRaceScene();
        this.raceScene = raceScene;
        const contestScene = new ContestStageScene();
        this.contestScene = contestScene;
        this.game = new Phaser.Game({
          type: /[?&]canvas\b/.test(window.location.search) ? Phaser.CANVAS : Phaser.AUTO,
          parent: 'game',
          pixelArt: false,
          antialias: true,
          roundPixels: false,
          backgroundColor: '#2b2140',
          audio: { noAudio: true },
          render: {
            powerPreference: 'default',
            antialiasGL: true,
            roundPixels: false,
            clearBeforeRender: true,
          },
          scale: {
            mode: Phaser.Scale.RESIZE,
            width: window.innerWidth,
            height: window.innerHeight,
          },
          fps: { limit: 0 },
          scene: [worldScene, OverlayScene, fishingScene, raceScene, contestScene],
        });
        // Apply initial quality to OverlayScene once ready & handle WebGL context loss/restore
        this.game.events.once(Phaser.Core.Events.READY, () => {
          const ov = this.scene?.overlay;
          ov?.setQuality({ particleScale: initialProf.particleScale, sunbeams: initialProf.sunbeams });
          const rend = this.game?.renderer;
          if (rend && 'on' in rend) {
            rend.on(Phaser.Renderer.Events.LOSE_WEBGL, () => {
              this.webglLost = true;
              if (this.s) void this.saveNow(true);
            });
            rend.on(Phaser.Renderer.Events.RESTORE_WEBGL, () => {
              this.webglLost = false;
              if (this.scene && this.s && !this.inFishingScene && !this.inRaceScene && !this.inContestScene) {
                this.scene.interiors?.syncActiveRoom(this.scene.room);
                this.scene.refreshWorld(this.s);
              }
            });
          }
        });
      });
  }

  private detectFootstepSurface(): FootstepSurface {
    const sc = this.scene;
    if (!sc) return 'grass';
    if (sc.room === 'mine') return 'stone';
    if (sc.room !== 'out') return 'wood';
    const tx = Math.floor(sc.playerPos.x / 16);
    const ty = Math.floor(sc.playerPos.y / 16);
    const tile = sc.map.ground[ty]?.[tx];
    if (tile === 'bridge' || tile === 'dock') return 'bridge';
    if (tile === 'sand') return 'sand';
    if (tile === 'path' || tile === 'plaza' || tile === 'stone') return 'stone';
    return 'grass';
  }

  private syncAmbient(): void {
    if (!this.s) return;
    this.audio.setAmbientContext({
      room: this.scene?.room ?? 'house',
      hour: Math.floor((((this.s.time.min % 1440) + 1440) % 1440) / 60),
      weather: this.s.weather.today,
    });
  }

  private onDoorEntered(room: string): void {
    if (room !== 'out' && this.sprinklerMoveMode) this.cancelSprinklerMove();
    while (this.ui.hasDialog()) this.ui.advanceDialog();
    this.syncAmbient();
    if (room === 'mine') {
      this.audio.music('mine');
      if (this.s) {
        enterFloor(this.s, this.scene?.mineFloor ?? 1);
        noteFloor(this.s, this.scene?.mineFloor ?? 1);
      }
      this.ui.refreshHUD();
    } else if (room === 'out') {
      const night = (this.s?.time.min ?? 360) >= 19 * 60;
      this.audio.music(night ? 'night' : 'day');
    } else {
      this.audio.music('shop');
      // Friendly holiday / closed-hours sign toast when entering an empty shop
      if (this.s) {
        const shopNpc: Record<string, AllNpcId> = {
          shop: 'pha', clinic: 'vet', smithy: 'smith', restaurant: 'cook',
          tent: 'teller', hut: 'fisher', carpenter: 'carpenter', rancher: 'rancher',
        };
        const nid = shopNpc[room];
        if (nid) {
          const hrs = NPC_HOURS[nid];
          const wd = weekdayOf(this.s.time.day);
          const min = ((this.s.time.min % 1440) + 1440) % 1440;
          const h = min / 60;
          const [oh, om] = hrs[0].split(':').map(Number);
          const [ch, cm] = hrs[1].split(':').map(Number);
          const openH = (oh || 0) + (om || 0) / 60;
          const closeH = (ch || 0) + (cm || 0) / 60;
          const holiday = nid !== 'pha' && NPCS[nid].holiday === wd;
          const th = isThai();
          if (holiday) {
            this.ui.toast(th ? `วันนี้วันหยุดร้าน (เปิด ${hrs[0]}–${hrs[1]})` : `Closed for weekly holiday (${hrs[0]}–${hrs[1]})`);
          } else if (h < openH || h >= closeH) {
            this.ui.toast(th ? `ร้านปิดชั่วคราว (เปิด ${hrs[0]}–${hrs[1]})` : `Shop closed (${hrs[0]}–${hrs[1]})`);
          } else if (nid === 'carpenter' && this.s.p43.job) {
            this.ui.toast(th ? 'ช่างไม้ออกไปก่อสร้างที่ฟาร์มของคุณ (ไปคุยที่หน้างานได้)' : 'Carpenter is working on-site at your farm');
          }
        }
      }
    }
    this.ui.refreshHUD();
    this.ui.refreshBikeButton();
  }

  executeQuickSlot(): void {
    const s = this.s;
    if (!s || this.sprinklerMoveMode) return;
    const curTool = this.tools[this.toolIdx] ?? 'hand';
    const nextId = nextQuickTool(s, this.tools, curTool);
    const nextIdx = this.tools.indexOf(nextId);
    if (nextIdx >= 0) {
      this.toolIdx = nextIdx;
      this.audio.sfx('ui');
      this.ui.refreshToolbar();
      this.ui.refreshQuickSlot();
      const th = isThai();
      const quickList = resolveQuickTools(s, this.tools);
      const pos = quickList.indexOf(nextId);
      const name =
        nextId === 'hand'
          ? (th ? 'ลูบ' : 'Pet')
          : nextId === 'hold'
            ? (th ? 'อุ้ม' : 'Hold')
            : nextId === 'seed'
              ? `${t('tools.seed')} · ${itemName(`crop_${this.seedType}`)}`
              : t(`tools.${nextId}`);
      this.ui.flashToolName(pos >= 0 ? `${name} (${pos + 1}/${quickList.length})` : name);
    }
  }

  /** v5.2.10: debounce routine save() and defer to idle slice so iOS walking frames never stutter on JSON.stringify/localStorage. */
  async save(silent = false): Promise<void> {
    if (!this.s) return;
    this.pendingSave = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      const run = () => { void this.saveNow(silent); };
      const ric = (globalThis as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
      if (typeof ric === 'function') ric(run, { timeout: 600 });
      else run();
    }, 1200);
  }

  syncTools(): void {
    const s = this.s;
    const base: string[] = [...TOOLS2, 'hold'];
    if (s) {
      if (s.ranch.tools.brush) base.push('brush');
      if (s.ranch.tools.pail) base.push('pail');
      if (s.ranch.tools.shears) base.push('shears');
      if (s.p43.axe) base.push('axe');
      if (s.p420.bell) base.push('bell');
      if (petOwned(s, 'dog') || petOwned(s, 'cat') || (s.inv.food_pet ?? 0) > 0) base.push('food_pet');
    }
    this.tools = base;
    if (this.toolIdx >= base.length) this.toolIdx = 0;
  }

  private useMineBomb(): void {
    const s = this.s;
    if (!s || !this.scene || this.scene.room !== 'mine') {
      this.ui.toast(t('sys.bomb_mine_only'), 'bad');
      return;
    }
    const cx = Math.floor(this.scene.playerPos.x / 16);
    const cy = Math.floor((this.scene.playerPos.y - 2) / 16);
    // R5-P2 #10 fix: never consume bomb if 0 rocks are in blast range!
    if (!this.scene.hasMineRocksInRange(cx, cy, 2)) {
      this.audio.sfx('error');
      this.ui.toast(t('bomb_no_rocks'), 'bad', itemIconSrc('bomb'));
      return;
    }
    // R6B-P3-03: gentle -2 stamina cost (Cozy balance, zero HP penalty)
    if (s.player.stamina < 2) {
      this.audio.sfx('error');
      this.ui.toast(t('tired'), 'bad', itemIconSrc('bomb'));
      return;
    }
    // R5-P2 #14 fix: enforce favorite-lock via consumeItem()
    const took = consumeItem(s, 'bomb', 1);
    if (!took.ok) {
      this.audio.sfx('error');
      this.ui.toast(
        took.reason === 'starred' ? t('starred_blocked') : t('sys.no_bombs'),
        'bad'
      );
      return;
    }
    s.player.stamina = Math.max(0, s.player.stamina - 2);
    const hit = this.scene.blastMineRocks(cx, cy, 2);
    this.audio.sfx('bomb');
    let count = 0;
    let toChest = 0;
    let toOverflow = 0;
    let firstDropKey = '';
    for (const rk of hit) {
      const drop = rk.rich
        ? veinDrop(s, rk.type, this.scene.mineFloor, rk.x, rk.y, true)
        : rockDrop(s, rk.type, true);
      if (!firstDropKey) firstDropKey = drop.key;
      count += drop.n;
      if (drop.where === 'chest') toChest += drop.n;
      else if (drop.where === 'overflow') toOverflow += drop.n;
    }
    const th = isThai();
    const extraNote = toOverflow > 0
      ? (th ? ` เก็บสำรอง ${toOverflow}` : ` (${toOverflow} to overflow)`)
      : toChest > 0
        ? (th ? ` ย้ายเข้าหีบ ${toChest}` : ` (${toChest} to chest)`)
        : '';
    this.ui.toast(
      (th ? `ระเบิดหิน ${hit.length} ก้อน (ได้แร่ ×${count})` : `Blasted ${hit.length} rocks (+${count} ores)`) + extraNote,
      'good',
      firstDropKey ? itemIconSrc(firstDropKey) : itemIconSrc('bomb')
    );
    this.after(true);
  }

  async saveNow(silent = false, showIcon = false): Promise<void> {
    if (!this.s) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.pendingSave = false;
    try {
      const json = serialize(this.s);
      if (this.activeSaveMode === 'cloud' && Cloud.user) {
        // R6B-P2-13 / R9-P1-01 fix: only mutate cloud_cache & lastCloudRaw inside onPushSuccess when queued;
        // if Cloud.queue() rejects (paused by tab/conflict/auth), keep a local emergency cloud backup and warn!
        const queued = Cloud.queue(json);
        if (!queued) {
          saveCloudCacheRaw(Cloud.user, json);
          pushAutoBackup(json, 'cloud', 'cloud_sync');
          if (!silent) this.ui.toast(t('save_mgr.cloud_paused_fallback'), 'bad');
          return;
        }
      } else {
        // Phase 5.2.10: Local mode writes ONLY to Local slot1 (NEVER overwrites Cloud!)
        await this.saver.adapter.save(LOCAL_SLOT, json);
      }
      if (showIcon || !silent) this.ui.pulseSaved();
      if (!silent) this.ui.toast(t('saved'), 'good');
    } catch (e) {
      const isQuota =
        (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)) ||
        (e instanceof Error && /quota/i.test(e.message));
      const msg = isQuota
        ? t('sys.storage_full_save')
        : `Save failed: ${e instanceof Error ? e.message : String(e)}`;
      this.ui.toast(msg, 'bad');
    }
  }

  exportSave(): void {
    if (!this.s) return;
    void this.saveNow(true);
    this.saver.exportFile(this.s);
  }

  pickImport(onOk: (st: GameState) => void, target?: SaveMode): void {
    const dest: SaveMode = (target ?? (this.playing ? this.activeSaveMode : 'local')) === 'cloud' && Cloud.user ? 'cloud' : 'local';
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.addEventListener('change', async () => {
      const file = inp.files?.[0];
      if (!file) return;
      // P1-02 fix: cancel any pending debounced autosave BEFORE async import so stale state never overwrites
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
      }
      this.pendingSave = false;
      try {
        if (file.size > 2 * 1024 * 1024) throw new Error('too_large');
        const st = await this.saver.importFile(file);
        if (this.saveTimer) {
          clearTimeout(this.saveTimer);
          this.saveTimer = null;
        }
        this.pendingSave = false;
        const json = serialize(st);
        if (dest === 'cloud' && Cloud.user) {
          const user = Cloud.user;
          const expectedEpoch = Cloud.epoch;
          if (Cloud.pausedByTab) {
            this.ui.toast(t('sys.import_cloud_paused'), 'bad');
            return;
          }
          // R7-P2-03 fix: abort cloud import cleanly if Cloud.pull() fails instead of mutating cache with stale Cloud.rev!
          let prevCloud = (this.lastCloudUser === user ? this.lastCloudRaw : null) ?? loadCloudCacheRaw(user);
          let baseRev = this.lastCloudRev || Cloud.rev;
          let pullRes: Awaited<ReturnType<typeof Cloud.pull>> | null = null;
          try {
            pullRes = await Cloud.pull();
          } catch {
            pullRes = null;
          }
          if (Cloud.pausedByTab) {
            this.ui.toast(t('sys.import_cloud_paused'), 'bad');
            return;
          }
          if (Cloud.epoch !== expectedEpoch || Cloud.user !== user) {
            return;
          }
          if (!pullRes || !pullRes.ok) {
            this.ui.toast(t('sys.cloud_sync_fail'), 'bad');
            return;
          }
          if (typeof pullRes.rev === 'number' && Number.isFinite(pullRes.rev)) {
            baseRev = pullRes.rev;
            Cloud.setRev(pullRes.rev);
          }
          if (pullRes.data) prevCloud = pullRes.data;
          if (prevCloud) pushAutoBackup(prevCloud, 'cloud', 'import');
          // Push immediately and rely on Cloud.onPushSuccess for cloud_cache / lastCloudRaw updates
          const pushRes = await Cloud.push(json, baseRev);
          if (pushRes.aborted) return;
          if (pushRes.conflict) {
            Cloud.pausedByConflict = true;
            this.ui.toast(t('save_mgr.cloud_conflict_toast'), 'bad');
            return;
          }
          if (!pushRes.ok) {
            this.ui.toast(pushRes.status === 401 ? t('sys.session_expired') : t('sys.cloud_sync_fail'), 'bad');
            return;
          }
          this.ui.toast(t('save_mgr.imported_cloud'), 'good');
        } else {
          const prevLocal = loadLocalRaw();
          if (prevLocal) pushAutoBackup(prevLocal, 'local', 'import');
          await this.saver.adapter.save(LOCAL_SLOT, json);
          this.ui.toast(t('save_mgr.imported_local'), 'good');
        }
        onOk(st);
      } catch (e) {
        const code = e instanceof Error ? e.message : String(e);
        const name = e instanceof Error ? e.name : '';
        const th = isThai();
        const reasonMap: Record<string, string> = {
          bad_json: th ? 'ไฟล์ไม่ใช่รูปแบบ JSON ที่ถูกต้อง' : 'Invalid JSON file',
          not_a_save: th ? 'ไม่ใช่ไฟล์เซฟของเกมนี้' : 'Not a valid KidFarm save file',
          too_large: th ? 'ไฟล์เซฟใหญ่เกิน 2 MB' : 'Save file exceeds 2 MB limit',
          bad_version: th ? 'เวอร์ชันไฟล์เซฟไม่รองรับ' : 'Unsupported save version',
          newer_version: th ? 'ไฟล์เซฟมาจากเวอร์ชันที่ใหม่กว่า' : 'Save file is from a newer game version',
          phase1_save: th ? 'ไฟล์เซฟรุ่นเก่าไม่รองรับแล้ว' : 'Legacy Phase 1 save is not supported',
          bad_chickens: th ? 'ข้อมูลแม่ไก่ในเซฟไม่ถูกต้อง' : 'Corrupted chicken data in save',
          read_failed: th ? 'อ่านไฟล์ไม่สำเร็จ' : 'Failed to read file',
          QuotaExceededError: th ? 'พื้นที่จัดเก็บในเบราว์เซอร์เต็ม' : 'Browser storage quota exceeded',
        };
        const detail = reasonMap[code]
          ?? reasonMap[name]
          ?? (code.startsWith('missing_')
            ? (th ? `ไฟล์เซฟขาดข้อมูล (${code.slice(8)})` : `Save file missing field (${code.slice(8)})`)
            : (th ? 'ไฟล์เสียหายหรือไม่รองรับ' : 'File corrupted or unsupported'));
        this.ui.toast(`${t('import_fail')}: ${detail}`, 'bad');
      }
    });
    inp.click();
  }

  returnToTitle(): void {
    void this.saveNow(true);
    this.playing = false;
    this.teardownSession();
    this.audio.stopMusic();
    this.ui.showHUD(false);
    this.title.show();
  }

  /** Bugs #1, #7, #23 fix: Clock advances ONLY when playing, not sleeping, no blocking UI, and window focused! */
  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (!this.s || !this.playing || this.sleeping || this.webglLost) return;
    const blocking = this.ui.isBlocking();
    this.audio.setDucking(blocking);
    if (blocking) return;
    if (this.power.isPausedByFocus(this.pauseOnBlur)) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;

    const r = tick(this.s, dt * GAME_MIN_PER_SEC * (this.inFishingScene ? BALANCE.DEEP_SEA.TIME_SCALE : 1));
    if (r.events.spiritGrew.length) {
      const stages = tList('sp_stage');
      for (const g of r.events.spiritGrew) {
        this.ui.toast(
          t('spirit_grow', { type: t(`sp.${g.type}`), stage: stages[g.stage] ?? String(g.stage + 1) }),
          'good'
        );
      }
      this.audio.sfx('hatch');
      this.scene?.refreshWorld(this.s);
      this.ui.refreshHUD();
    }
    if (r.events.carpDone.length) {
      for (const jid of r.events.carpDone) {
        this.ui.toast(`${itemName(`carp_${jid}`)} ✓`, 'good');
      }
      this.audio.sfx('win');
      this.scene?.syncRoomLevels(this.s);
      this.scene?.refreshWorld(this.s);
      this.ui.refreshHUD();
    }
    const tenMin = Math.floor(this.s.time.min / 10);
    if (tenMin !== this.lastHudMin) {
      this.lastHudMin = tenMin;
      this.syncAmbient();
      this.ui.refreshHUD();
      if (autosaveDue(this.s)) void this.saveNow(true, true);
    }
    if (r.passout) {
      if (this.inFishingScene) {
        // R2-P1-01 / R3-P3-07 fix: stop FishingScene & wait 2 tracked rAF ticks so World wakes & renders before Morning Report opens!
        this.sleeping = true;
        this.exitFishingSpot();
        if (this.passoutRafId !== null) cancelAnimationFrame(this.passoutRafId);
        this.passoutRafId = requestAnimationFrame(() => {
          this.passoutRafId = requestAnimationFrame(() => {
            this.passoutRafId = null;
            if (!this.playing || !this.s) {
              this.sleeping = false;
              return;
            }
            this.sleeping = false;
            this.sleep(true);
          });
        });
        return;
      }
      this.sleep(true);
    }
    const workMs = typeof performance !== 'undefined' ? performance.now() - t0 : 0;
    if (!this.power.isLoopSleeping() && !this.ui.isBlocking()) {
      this.quality?.recordFrame(dt * 1000, workMs, this.power.getCurrentFps() || 30);
    }
  }

  /** Sleep World + Overlay and launch decoupled 2.5D Deep-Sea FishingScene (0 World CPU/GPU cost!). */
  enterFishingSpot(island: IslandId, hasBoat: boolean, charter?: { usedTicket?: boolean; paid?: number }): void {
    // R7-P1-01 fix: strictly one-shot refund closure so multiple load failures can NEVER double-refund charter/ticket!
    let refunded = false;
    const refund = () => {
      if (refunded) return;
      refunded = true;
      if (this.s && charter) {
        refundTicketOrPay(this.s, charter.usedTicket, charter.paid);
        this.ui.refreshHUD();
      }
    };
    if (!this.s || !this.game || this.inFishingScene) {
      refund();
      return;
    }
    // R1-P2-03 + R6A-P1-01 fix: block deep-sea fishing when player is exhausted (stamina <= 0) & refund charter
    if (this.s.player.stamina <= 0) {
      refund();
      this.audio.sfx('error');
      this.ui.toast(
        t('sys.out_of_stamina_sail'),
        'bad'
      );
      return;
    }
    // R2-P1-04 + R6A-P1-01 fix: block deep-sea fishing while rod is upgrading at Smithy & refund charter
    if (toolBusy(this.s, 'rod')) {
      refund();
      this.audio.sfx('error');
      this.ui.toast(
        t('sys.rod_upgrading'),
        'bad'
      );
      return;
    }
    // R4-P2-09 / R2-P2-02 / R2-P2-03 fix: cancel sprinkler move mode, dismount bicycle, close modals/dialogs, clear keys
    this.cancelSprinklerMove();
    if (this.scene?.ridingBike) {
      this.scene.toggleBike();
      this.ui.refreshBikeButton();
    }
    this.ui.closeModal(true);
    this.ui.closeDialog();
    this.input.clear();
    this.inFishingScene = true;
    this.scene?.interiors.unloadAll();
    this.game.scene.sleep('World');
    this.game.scene.sleep('Overlay');
    this.ui.setFishingHudMode(true);
    this.audio.startSeaAmbiance();
    const prof = this.quality.getProfile();
    this.power.setMaxFpsOverride(prof.fishingFpsCap);
    this.power.tick();
    this.quality.resetWarmup();
    // Only fishing-capable Riceberry ('berry') spirits actively following the player board the fishing boat!
    const companionSpirits = this.scene
      ? this.scene.spirits.followers(this.s, 'berry').slice(0, 3).map(e => {
          const sp = this.s!.spirits.find(x => x.id === e.id);
          return { id: e.id, type: 'berry' as const, stage: sp?.stage ?? 0 };
        })
      : [];
    this.game.scene.start('FishingScene', {
      island,
      hasBoat,
      companionSpirits,
      getState: () => this.s,
      getQuality: () => ({ waterLayers: this.quality.getProfile().waterLayers, particleScale: this.quality.getProfile().particleScale }),
      isBlocked: () => this.ui.isBlocking(),
      onHudSync: () => this.ui.refreshHUD(),
      onUpdate: (dtSec: number) => this.update(dtSec),
      onExit: () => this.exitFishingSpot(),
      onRefundCharter: refund,
      onSfx: (n: string) => this.audio.sfx(n),
      onToast: (m: string, k?: '' | 'good' | 'bad', ic?: string) => this.ui.toast(m, k, ic),
    });
  }

  exitFishingSpot(): void {
    if (!this.inFishingScene) return;
    this.inFishingScene = false;
    this.game?.scene.stop('FishingScene');
    this.audio.stopSeaAmbiance();
    this.game?.scene.wake('World');
    this.game?.scene.wake('Overlay');
    // R3-P1-02 fix: sync scale & camera zoom in case viewport/orientation changed while World was asleep
    this.game?.scale.resize(window.innerWidth, window.innerHeight);
    if (this.scene && this.s) {
      this.scene.fitZoom(undefined, true);
      this.scene.interiors.syncActiveRoom(this.scene.room);
      this.scene.refreshWorld(this.s);
    }
    const prof = this.quality.getProfile();
    this.power.setMaxFpsOverride(prof.worldFpsCap);
    this.power.tick();
    this.quality.resetWarmup();
    this.ui.setFishingHudMode(false);
    void this.saveNow(true);
  }

  /** Whether ChickenRaceScene can be launched safely right now without overlapping another mini-scene. */
  canEnterChickenRace(): boolean {
    return !!(this.s && this.game && !this.inFishingScene && !this.inRaceScene && !this.inContestScene);
  }

  /** Sleep World + Overlay and launch decoupled live 4-lane ChickenRaceScene (~0 MB extra RAM!). */
  enterChickenRace(cid: number, tierIdx: number, youSpd: number, aiSpds: number[]): boolean {
    if (!this.canEnterChickenRace() || !this.game) return false;
    this.cancelSprinklerMove();
    if (this.scene?.ridingBike) {
      this.scene.toggleBike();
      this.ui.refreshBikeButton();
    }
    this.ui.closeModal(true);
    this.ui.closeDialog();
    this.input.clear();
    this.inRaceScene = true;
    this.game.scene.sleep('World');
    this.game.scene.sleep('Overlay');
    this.ui.setMiniSceneHudMode(true);
    const prof = this.quality.getProfile();
    this.power.setMaxFpsOverride(prof.fishingFpsCap);
    this.power.tick();
    this.game.scene.start('ChickenRaceScene', {
      cid,
      tierIdx,
      youSpd,
      aiSpds,
      getState: () => this.s,
      onFinish: () => {
        this.after(true);
      },
      onExit: (reopenMenu?: boolean) => this.exitChickenRace(reopenMenu),
      onSfx: (n: string) => this.audio.sfx(n),
      onToast: (m: string, k?: '' | 'good' | 'bad', ic?: string) => this.ui.toast(m, k, ic),
    });
    return true;
  }

  exitChickenRace(reopenMenu = false): void {
    if (!this.inRaceScene) return;
    this.inRaceScene = false;
    this.game?.scene.stop('ChickenRaceScene');
    this.game?.scene.wake('World');
    this.game?.scene.wake('Overlay');
    this.game?.scale.resize(window.innerWidth, window.innerHeight);
    if (this.scene && this.s) {
      this.scene.fitZoom(undefined, true);
      this.scene.interiors.syncActiveRoom(this.scene.room);
      this.scene.refreshWorld(this.s);
    }
    const prof = this.quality.getProfile();
    this.power.setMaxFpsOverride(prof.worldFpsCap);
    this.power.tick();
    this.ui.setMiniSceneHudMode(false);
    void this.saveNow(true);
    if (reopenMenu) this.activity.openRace();
  }

  getRaceScene(): ChickenRaceScene | null {
    return this.raceScene;
  }

  /** Sleep World + Overlay and launch shared live Village ContestStageScene (~0 MB extra RAM!). */
  enterContestStage(plan: import('../../core').ContestStagePlan): void {
    if (!this.s || !this.game || this.inFishingScene || this.inRaceScene || this.inContestScene) return;
    this.cancelSprinklerMove();
    if (this.scene?.ridingBike) {
      this.scene.toggleBike();
      this.ui.refreshBikeButton();
    }
    this.ui.closeModal(true);
    this.ui.closeDialog();
    this.input.clear();
    this.inContestScene = true;
    this.game.scene.sleep('World');
    this.game.scene.sleep('Overlay');
    this.ui.setMiniSceneHudMode(true);
    const prof = this.quality.getProfile();
    this.power.setMaxFpsOverride(prof.fishingFpsCap);
    this.power.tick();
    this.game.scene.start('ContestStageScene', {
      plan,
      onExit: () => this.exitContestStage(),
      onSfx: (n: string) => this.audio.sfx(n),
    });
  }

  exitContestStage(): void {
    if (!this.inContestScene) return;
    this.inContestScene = false;
    this.game?.scene.stop('ContestStageScene');
    this.game?.scene.wake('World');
    this.game?.scene.wake('Overlay');
    this.game?.scale.resize(window.innerWidth, window.innerHeight);
    if (this.scene && this.s) {
      this.scene.fitZoom(undefined, true);
      this.scene.interiors.syncActiveRoom(this.scene.room);
      this.scene.refreshWorld(this.s);
    }
    const prof = this.quality.getProfile();
    this.power.setMaxFpsOverride(prof.worldFpsCap);
    this.power.tick();
    this.ui.setMiniSceneHudMode(false);
    void this.saveNow(true);
  }

  getContestScene(): ContestStageScene | null {
    return this.contestScene;
  }

  destroy(): void {
    this.teardownSession();
    for (const off of this.boundCleanup.splice(0)) off();
    this.input.destroy();
    this.power.destroy();
    this.audio.destroy();
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }

  selectTool(i: number): void {
    if (i < 0 || i >= this.tools.length) return;
    this.toolIdx = i;
    this.audio.sfx('ui');
    this.ui.refreshToolbar();
    this.ui.refreshQuickSlot();
  }

  cycleSeed(): void {
    const keys = Object.keys(CROPS) as CropId[];
    this.seedType = keys[(keys.indexOf(this.seedType) + 1) % keys.length];
    this.audio.sfx('ui');
    this.ui.refreshToolbar();
    this.ui.refreshQuickSlot();
  }

  selectSeed(crop: string): void {
    if (crop in CROPS) this.seedType = crop as CropId;
    const seedIdx = this.tools.indexOf('seed');
    if (seedIdx >= 0) this.toolIdx = seedIdx;
    this.audio.sfx('ui');
    this.ui.refreshToolbar();
    this.ui.refreshQuickSlot();
  }

  toggleBike(): void {
    // R4-P3-21 fix: block mounting bicycle while in sprinkler placement mode
    if (this.sprinklerMoveMode) return;
    this.scene?.toggleBike();
    this.ui.refreshBikeButton();
  }

  enterArrange(preselectId?: string): void {
    if (this.scene?.room !== 'house') {
      this.ui.toast(t('sys.arrange_house_only'), 'bad');
      return;
    }
    this.arrange?.enter(preselectId);
  }

  after(changed: boolean): void {
    if (!this.s) return;
    this.syncTools();
    const overflow = enforceBag(this.s);
    if (overflow.length) {
      this.ui.toast(t('sys.bag_overflow_chest', { n: overflow.length }));
    }
    this.ui.refreshHUD();
    if (changed) this.scene?.refreshWorld(this.s);
    const done = checkStory(this.s);
    if (done.length) {
      const lines = done.map(k => {
        const ch = t(`ch.${k}`);
        if (ch !== `ch.${k}`) return ch;
        const localized = t(`story.${k}`);
        return localized !== `story.${k}` ? localized : k;
      });
      this.ui.dialog(lines, this.portrait('pha'));
    }
    void this.save(true);
  }

  sleep(passedOut: boolean): void {
    if (!this.s || this.sleeping) return;
    this.sleeping = true;
    this.audio.sfx('sleep');
    this.ui.fade(() => {
      try {
        if (!this.s) return;
        const report = endDay(this.s, { passedOut });
        if (report.some(e => e.key === 'rpt_wedding')) this.audio.sfx('win');
        this.scene?.spirits.allHome();
        this.scene?.teleportTo(this.s, 'house', this.scene.map.spawn.x, this.scene.map.spawn.y);
        this.lastHudMin = -1;
        void this.saveNow(true, true);
        this.ui.refreshHUD();
        const festTodayRow = report.find(e => e.key === 'rpt_festival_today');
        const festTomorrowRow = report.find(e => e.key === 'rpt_festival_tomorrow');
        this.activity.openMorningReport(report, () => {
          if (festTodayRow) {
            const fk = String(festTodayRow.p?.fest ?? 'fest_egg');
            const fname = t(`p42.${fk}`);
            const label = fname !== `p42.${fk}` ? fname : t('festival');
            this.ui.toast(t('toast_festival_today', { name: label }), 'good', itemIconSrc('icon_festival') || undefined);
          } else if (festTomorrowRow) {
            const fk = String(festTomorrowRow.p?.fest ?? 'fest_egg');
            const fname = t(`p42.${fk}`);
            const label = fname !== `p42.${fk}` ? fname : t('festival');
            this.ui.toast(t('rpt_festival_tomorrow', { name: label }), 'good', itemIconSrc('icon_festival') || undefined);
          }
        });
      } finally {
        this.sleeping = false;
      }
    });
  }

  // ---------- Outdoor Free Sprinkler Placement Mode ----------
  startSprinklerMove(): void {
    if (!this.s || !this.scene || this.scene.room !== 'out' || !this.s.p42.owned.sprinkler) return;
    this.sprinklerMoveMode = true;
    this.ui.setSprinklerMoveMode(
      true,
      () => {
        if (!this.scene) return;
        const tgt = this.scene.targetTile();
        this.confirmSprinklerPlace(tgt.tx, tgt.ty);
      },
      () => this.cancelSprinklerMove()
    );
  }

  confirmSprinklerPlace(tx: number, ty: number): void {
    if (!this.s || !this.scene || !this.sprinklerMoveMode) return;
    const [curSx, curSy] = getSprinklerTile(this.s);
    if (!canPlaceSprinklerAt(this.scene.map, this.s, tx, ty, [Math.floor(curSx), Math.floor(curSy)])) {
      this.audio.sfx('error');
      this.ui.toast(t('sys.sprinkler_blocked'), 'bad');
      return;
    }
    this.s.p42.sprinklerPos = [tx + 0.5, ty + 0.85];
    this.sprinklerMoveMode = false;
    this.ui.setSprinklerMoveMode(false);
    this.audio.sfx('ui');
    this.ui.toast(t('sprinkler_moved'), 'good');
    this.after(true);
  }

  cancelSprinklerMove(): void {
    if (!this.sprinklerMoveMode) return;
    this.sprinklerMoveMode = false;
    this.ui.setSprinklerMoveMode(false);
  }

  // ---------- Unified World Interactions (delegated to InteractionHandler) ----------
  private interact(tgt: WorldActionTarget): void {
    if (this.sprinklerMoveMode) {
      this.confirmSprinklerPlace(tgt.tx, tgt.ty);
      return;
    }
    this.interactions.interact(tgt);
  }
}

export { getLang };
