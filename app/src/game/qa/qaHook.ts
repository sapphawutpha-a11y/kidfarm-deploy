/* Opt-in ?qa=1 Inspector Hook (Phase 5.0).
 * ONLY mounted when URL contains `?qa` — zero overhead in production, zero window.MPG usage.
 * Powers 0-token visual/geometric/pathfinding/mobile QA in .agents/skills/kidfarm-qa/. */
import {
  Cloud,
  buildContestStagePlan,
  clearAutoBackups,
  deserialize,
  newGame,
  pushAutoBackup,
  saveCloudCacheRaw,
  saveLocalRaw,
  serialize,
  spawnWild,
  type AllNpcId,
  type GameState,
  type WeatherType,
} from '../../core';
import { setLang, type Lang } from '../../i18n';
import { findPath, isSolid, isWater, roomAt, TS } from '../world/map';
import type { GameController } from '../controller/GameController';
import type { WorldScene } from '../world/WorldScene';

export interface EntitySnap {
  kind: string;
  id: string;
  x: number;
  y: number;
  displayWidth: number;
  displayHeight: number;
  texture: string;
  room: string;
  scaleX: number;
  scaleY: number;
  inSolid: boolean;
  inWater: boolean;
  outOfBounds: boolean;
}

export interface BfsCheckItem {
  name: string;
  ok: boolean;
  steps: number;
}

export interface KidFarmQaApi {
  isReady: () => boolean;
  getRoom: () => string;
  getState: () => GameState | null;
  getTextureKeys: () => string[];
  teleport: (room: string, tx: number, ty: number) => boolean;
  setTime: (min: number) => void;
  setWeather: (w: WeatherType) => void;
  toggleBike: () => boolean;
  loadSaveJson: (json: string) => boolean;
  openModal: (name: string) => void;
  closeModal: () => void;
  openNotif: (on: boolean) => void;
  openHub: (on: boolean) => void;
  openToolbar: (on: boolean) => void;
  showDialog: (who: string, lines: string[]) => void;
  dismissDialog: () => void;
  triggerToast: (msg: string, kind?: '' | 'good' | 'bad') => void;
  setLang: (lang: Lang) => void;
  snapshotEntities: () => {
    room: string;
    zoom: number;
    roomRect: { x0: number; y0: number; x1: number; y1: number } | null;
    player: EntitySnap;
    npcs: EntitySnap[];
    chickens: EntitySnap[];
    animals: EntitySnap[];
    pets: EntitySnap[];
    spirits: EntitySnap[];
    counterSlices: Array<{ room: string; y: number; h: number; depth: number }>;
  };
  setRidingBike: (on: boolean) => boolean;
  tryDoor: (room: string) => { ok: boolean; reason?: string };
  clickLever: (room: 'coop' | 'barn') => boolean;
  openNpc: (id: string) => void;
  openTvMenu: () => void;
  setInputDir: (x: number, y: number) => void;
  syncRoomLevels: () => boolean;
  getDebugSnapshot: () => ReturnType<WorldScene['getDebugSnapshot']> | null;
  checkAllDoorsBfs: () => BfsCheckItem[];
  pressAction: () => void;
  selectToolByName: (name: string) => boolean;
  getTools: () => readonly string[];
  pulseSaveNow: () => void;
  getVisualTelemetry: () => ReturnType<WorldScene['getVisualTelemetry']> | null;
  getCounterSlices: () => Array<NonNullable<ReturnType<WorldScene['interiors']['getCounterSliceInfo']>>>;
  getNpcFeet: () => Array<{ id: string; room: string; x: number; y: number; displayH: number; texture: string; atWork: boolean; hidden: boolean }>;
  isBlockingUI: () => boolean;
  getArrangeActive: () => boolean;
  enterMineFloor: (floor: number) => boolean;
  setDay: (day: number) => void;
  syncTools: () => void;
  enterFishingSpot: (island: 'coral_bay' | 'deep_trench' | 'emerald_abyss', hasBoat?: boolean) => void;
  exitFishingSpot: () => void;
  fishingControl: (action: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3' | 'skill_vfx_1' | 'skill_vfx_2' | 'skill_vfx_3', fishId?: string) => boolean;
  enterChickenRace: (tierIdx?: number) => boolean;
  exitChickenRace: () => void;
  raceControl: (action: 'mid_turbo' | 'podium_win' | 'state') => unknown;
  enterContestStage: (category: 'egg' | 'chicken' | 'cow' | 'sheep', outcome?: 'gold' | 'silver' | 'lose') => boolean;
  exitContestStage: () => void;
  contestControl: (action: 'cheer' | 'judging' | 'result' | 'state') => unknown;
}

declare global {
  interface Window {
    __KIDFARM_QA__?: KidFarmQaApi;
  }
}

function getWorldScene(ctl: GameController): WorldScene | null {
  return (ctl as unknown as { scene: WorldScene | null }).scene;
}

export function maybeInstallQaHook(ctl: GameController): void {
  if (typeof window === 'undefined') return;
  if (!new URLSearchParams(window.location.search).has('qa')) return;

  const snapSprite = (
    sc: WorldScene,
    kind: string,
    id: string,
    img: { x: number; y: number; displayWidth: number; displayHeight: number; scaleX: number; scaleY: number; texture: { key: string } },
    room: string
  ): EntitySnap => {
    const tx = Math.floor(img.x / TS);
    const ty = Math.floor((img.y - 2) / TS);
    const rm = sc.map.rooms[room];
    const oob = rm ? tx < rm.x0 || tx > rm.x1 || ty < rm.y0 || ty > rm.y1 : false;
    return {
      kind,
      id,
      x: Math.round(img.x * 10) / 10,
      y: Math.round(img.y * 10) / 10,
      displayWidth: Math.round(img.displayWidth * 10) / 10,
      displayHeight: Math.round(img.displayHeight * 10) / 10,
      texture: img.texture.key,
      room,
      scaleX: Math.round(img.scaleX * 1000) / 1000,
      scaleY: Math.round(img.scaleY * 1000) / 1000,
      inSolid: isSolid(sc.map, tx, ty),
      inWater: isWater(sc.map, tx, ty),
      outOfBounds: oob,
    };
  };

  window.__KIDFARM_QA__ = {
    isReady: () => !!getWorldScene(ctl)?.ready,
    getRoom: () => getWorldScene(ctl)?.room ?? 'none',
    getState: () => ctl.s,
    getTextureKeys: () => {
      const sc = getWorldScene(ctl);
      return sc ? sc.textures.getTextureKeys() : [];
    },
    teleport: (room, tx, ty) => {
      const sc = getWorldScene(ctl);
      if (!sc || !ctl.s) return false;
      sc.teleportTo(ctl.s, room, Math.floor(tx), Math.floor(ty));
      return true;
    },
    setTime: min => {
      if (!ctl.s) return;
      ctl.s.time.min = min;
      getWorldScene(ctl)?.npcs.reset(ctl.s);
      ctl.ui.refreshHUD();
    },
    setWeather: w => {
      if (!ctl.s) return;
      ctl.s.weather.today = w;
      ctl.ui.refreshHUD();
    },
    toggleBike: () => {
      const sc = getWorldScene(ctl);
      return sc ? sc.toggleBike() : false;
    },
    setRidingBike: on => {
      const sc = getWorldScene(ctl);
      return sc ? sc.setRidingBike(on) : false;
    },
    tryDoor: room => {
      const sc = getWorldScene(ctl);
      return sc ? sc.tryDoor(room) : { ok: false, reason: 'no_scene' };
    },
    clickLever: room => {
      const sc = getWorldScene(ctl);
      if (!sc || !ctl.s) return false;
      if (room === 'coop') ctl.s.coop.doorOpen = !ctl.s.coop.doorOpen;
      else ctl.s.ranch.doorOpen = !ctl.s.ranch.doorOpen;
      sc.refreshWorld(ctl.s);
      ctl.ui.refreshHUD();
      return true;
    },
    openNpc: id => {
      ctl.panels.openNpc(id as AllNpcId);
    },
    openTvMenu: () => {
      ctl.panels.openTvMenu();
    },
    setInputDir: (x, y) => {
      ctl.input.analog.x = x;
      ctl.input.analog.y = y;
      ctl.input.analog.active = x !== 0 || y !== 0;
    },
    syncRoomLevels: () => {
      const sc = getWorldScene(ctl);
      if (!sc || !ctl.s) return false;
      return sc.syncRoomLevels(ctl.s);
    },
    getDebugSnapshot: () => {
      const sc = getWorldScene(ctl);
      return sc ? sc.getDebugSnapshot() : null;
    },
    loadSaveJson: json => {
      try {
        const st = deserialize(json);
        ctl.resume(st);
        return true;
      } catch {
        return false;
      }
    },
    openModal: name => {
      switch (name) {
        case 'menu': ctl.panels.openMenu(); break;
        case 'inventory': ctl.panels.openInventory(); break;
        case 'quests': ctl.panels.openQuests(); break;
        case 'compendium': ctl.panels.openCompendium(); break;
        case 'status':
        case 'status_people': ctl.panels.openStatus('people'); break;
        case 'status_animals': ctl.panels.openStatus('animals'); break;
        case 'status_spirits': ctl.panels.openStatus('spirits'); break;
        case 'guide': ctl.panels.openGuide('controls'); break;
        case 'guide_village': ctl.panels.openGuide('village'); break;
        case 'calendar': ctl.panels.openCalendar(); break;
        case 'shop': ctl.panels.openShop('pha'); break;
        case 'npc_pha': ctl.panels.openNpc('pha'); break;
        case 'npc_rancher': ctl.panels.openNpc('rancher'); break;
        case 'ranch': ctl.activity.openRanch(); break;
        case 'incubator': ctl.activity.openIncubator(); break;
        case 'kitchen': ctl.panels.openKitchen(); break;
        case 'craft': ctl.panels.openCraft(); break;
        case 'carpenter': ctl.panels.openCarpenter(); break;
        case 'prestige': ctl.panels.openPrestige(); break;
        case 'tv':
        case 'tv_menu': ctl.panels.openTvMenu(); break;
        case 'restaurant': ctl.panels.openNpc('cook'); break;
        case 'arena': ctl.activity.openArena(); break;
        case 'race': ctl.activity.openRace(); break;
        case 'tools': ctl.panels.openToolsPanel('act'); break;
        case 'tools_slot': ctl.panels.openToolsPanel('slot'); break;
        case 'chicken_card': {
          const cid = ctl.s?.chickens.find(c => c.alive)?.id;
          if (cid != null) ctl.activity.openChickenCard(cid);
          break;
        }
        case 'animal_card': {
          const aid = ctl.s?.ranch.animals.find(a => a.alive)?.id;
          if (aid != null) ctl.activity.openAnimalCard(aid);
          break;
        }
        case 'morning_report':
          ctl.activity.openMorningReport([
            { key: 'rpt_income', p: { money: 1450 } },
            { key: 'rpt_eggs', p: { n: 5 } },
            { key: 'rpt_feed_low', p: { need: 6 } },
            { key: 'rpt_animal_elder', p: { name: 'นมหวาน' } },
          ]);
          break;
        case 'fridge': ctl.panels.house.openFridge(); break;
        case 'chest': ctl.panels.openChest(); break;
        case 'wild_spirit': {
          if (ctl.s && !ctl.s.wild.length) spawnWild(ctl.s);
          const w0 = ctl.s?.wild?.[0];
          if (w0) ctl.panels.npcModals.openWildSpirit(w0.id);
          break;
        }
        case 'ship': ctl.panels.house.openShip(); break;
        case 'diary': ctl.panels.openDiary(); break;
        case 'arena_hub': ctl.activity.openArenaHub(); break;
        case 'granary': ctl.panels.npcModals.openGranary(); break;
        case 'siamsi': ctl.panels.npcModals.openSiamsi(); break;
        case 'sleep_confirm': ctl.panels.house.confirmSleep(); break;
        default: ctl.panels.openMenu(); break;
      }
    },
    closeModal: () => ctl.ui.closeModal(true),
    openNotif: on => ctl.ui.setNotifOpen(on),
    openHub: on => ctl.ui.setHub(on),
    openToolbar: on => ctl.ui.setToolbarOpen(on),
    showDialog: (who, lines) => ctl.ui.dialog(lines, ctl.portrait(who)),
    dismissDialog: () => {
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
    },
    triggerToast: (msg, kind = 'good') => ctl.ui.toast(msg, kind),
    setLang: lang => {
      if (ctl.s) ctl.s.lang = lang;
      setLang(lang);
      if (ctl.ui.modalOpen) ctl.ui.closeModal(true);
      ctl.ui.refreshHUD();
    },
    snapshotEntities: () => {
      const sc = getWorldScene(ctl);
      if (!sc) {
        return {
          room: 'none', zoom: 1, roomRect: null,
          player: { kind: 'player', id: 'player', x: 0, y: 0, displayWidth: 0, displayHeight: 0, texture: '', room: 'none', scaleX: 1, scaleY: 1, inSolid: false, inWater: false, outOfBounds: false },
          npcs: [], chickens: [], animals: [], pets: [], spirits: [], counterSlices: [],
        };
      }
      const priv = sc as unknown as {
        playerSprite: Phaser.GameObjects.Image;
        chickenSprites: Map<number, { img: Phaser.GameObjects.Image }>;
        animalSprites: Map<string, { img: Phaser.GameObjects.Image }>;
      };
      const petEnts = (sc.pets as unknown as { ents: Map<string, { img: Phaser.GameObjects.Image }> }).ents;
      const room = sc.room;
      const rm = sc.map.rooms[room] ?? null;

      const npcs = sc.npcs.list
        .filter(n => !n.hidden && n.img.visible)
        .map(n => {
          const r = roomAt(sc.map, Math.floor(n.img.x / TS), Math.floor((n.img.y - 2) / TS));
          return snapSprite(sc, 'npc', n.id, n.img, r);
        })
        .filter(n => n.room === room);

      const chickens: EntitySnap[] = [];
      for (const [cid, ent] of priv.chickenSprites) {
        if (ent.img.visible) chickens.push(snapSprite(sc, 'chicken', String(cid), ent.img, room));
      }
      const animals: EntitySnap[] = [];
      for (const [aid, ent] of priv.animalSprites) {
        if (ent.img.visible) animals.push(snapSprite(sc, 'animal', aid, ent.img, room));
      }
      const pets: EntitySnap[] = [];
      for (const [pk, ent] of petEnts) {
        if (ent.img.visible) pets.push(snapSprite(sc, 'pet', pk, ent.img, room));
      }
      const spirits: EntitySnap[] = [];
      for (const [sid, ent] of sc.spirits.ents) {
        if (ent.img.visible) {
          const r = roomAt(sc.map, Math.floor(ent.img.x / TS), Math.floor((ent.img.y - 2) / TS));
          if (r === room) spirits.push(snapSprite(sc, 'spirit', String(sid), ent.img, r));
        }
      }
      const sliceMap = (sc.interiors as unknown as { counterSlices: Map<string, Phaser.GameObjects.Image> }).counterSlices;
      const counterSlices: Array<{ room: string; y: number; h: number; depth: number }> = [];
      for (const [r, im] of sliceMap) {
        if (r === room) counterSlices.push({ room: r, y: im.y, h: im.displayHeight, depth: im.depth });
      }
      return {
        room,
        zoom: Math.round(sc.cameras.main.zoom * 100) / 100,
        roomRect: rm ? { x0: rm.x0, y0: rm.y0, x1: rm.x1, y1: rm.y1 } : null,
        player: snapSprite(sc, 'player', 'player', priv.playerSprite, room),
        npcs,
        chickens,
        animals,
        pets,
        spirits,
        counterSlices,
      };
    },
    checkAllDoorsBfs: () => {
      const sc = getWorldScene(ctl);
      if (!sc) return [];
      const m = sc.map;
      const checks: BfsCheckItem[] = [];
      const test = (name: string, from: [number, number], to: [number, number]) => {
        const p = findPath(m, from, to);
        checks.push({ name, ok: p !== null, steps: p ? p.length : -1 });
      };
      // Outdoor farm spawn -> key building doors & zones
      const farmOrigin: [number, number] = [5, 5];
      test('out:house->coop', farmOrigin, [13, 4]);
      test('out:house->barn', farmOrigin, [26, 5]);
      test('out:house->shop', farmOrigin, [36, 6]);
      test('out:house->clinic', farmOrigin, [43, 6]);
      test('out:house->smithy', farmOrigin, [49, 6]);
      test('out:house->restaurant', farmOrigin, [36, 17]);
      test('out:house->tent', farmOrigin, [42, 17]);
      test('out:house->hut', farmOrigin, [59, 15]);
      test('out:house->carpenter', farmOrigin, [29, 16]);
      test('out:house->rancher', farmOrigin, [22, 16]);
      test('out:house->mine', farmOrigin, [72, 3]);
      test('out:house->beach', farmOrigin, [30, 32]);
      test('out:house->shrinePhosop', farmOrigin, [66, 25]);
      test('out:house->arena', farmOrigin, [36, 25]);
      // Indoor spawn -> exit & main counter (uses live roomLevels!)
      const hLv = m.lvl419?.house ?? 1;
      const cLv = m.lvl419?.coop ?? 1;
      const bLv = m.lvl419?.barn ?? 1;
      test('in:shop->exit', [42, 48], [41, 50]);
      test('in:clinic->exit', [6, 63], [6, 65]);
      test('in:smithy->exit', [21, 64], [21, 65]);
      test('in:restaurant->exit', [36, 64], [36, 65]);
      test('in:tent->exit', [51, 64], [51, 65]);
      test('in:hut->exit', [66, 64], [66, 65]);
      test('in:carpenter->exit', [6, 75], [6, 77]);
      test('in:rancher->exit', [21, 76], [21, 77]);
      if (cLv >= 3) test('in:coop3->exit', [33, 95], [33, 96]);
      else if (cLv >= 2) test('in:coop2->exit', [10, 93], [10, 94]);
      else test('in:coop->exit', [25, 50], [24, 52]);
      if (bLv >= 2) test('in:barn2->exit', [55, 91], [55, 92]);
      else test('in:barn->exit', [72, 49], [72, 50]);
      if (hLv >= 2) test('in:house2->exit', [35, 110], [31, 115]);
      else test('in:house1->exit', [12, 107], [9, 111]);
      return checks;
    },
    pressAction: () => ctl.input.pressAction(),
    selectToolByName: name => {
      ctl.syncTools();
      const i = ctl.tools.indexOf(name);
      if (i < 0) return false;
      ctl.selectTool(i);
      return true;
    },
    getTools: () => ctl.tools,
    pulseSaveNow: () => ctl.ui.pulseSaved(),
    getVisualTelemetry: () => {
      const sc = getWorldScene(ctl);
      return sc ? sc.getVisualTelemetry() : null;
    },
    getCounterSlices: () => {
      const sc = getWorldScene(ctl);
      if (!sc) return [];
      const out: Array<NonNullable<ReturnType<WorldScene['interiors']['getCounterSliceInfo']>>> = [];
      for (const r of ['shop', 'clinic', 'smithy', 'restaurant', 'tent', 'hut', 'carpenter', 'rancher']) {
        const info = sc.interiors.getCounterSliceInfo(r);
        if (info) out.push(info);
      }
      return out;
    },
    getNpcFeet: () => {
      const sc = getWorldScene(ctl);
      if (!sc) return [];
      return sc.npcs.list.map(n => ({
        id: n.id,
        room: roomAt(sc.map, Math.floor(n.img.x / TS), Math.floor((n.img.y - 2) / TS)),
        x: Math.round(n.img.x * 10) / 10,
        y: Math.round(n.img.y * 10) / 10,
        displayH: Math.round(n.img.displayHeight * 10) / 10,
        texture: n.img.texture.key,
        atWork: sc.npcs.atWork(n.id),
        hidden: n.hidden,
      }));
    },
    isBlockingUI: () => ctl.ui.isBlocking(),
    getArrangeActive: () => ctl.ui.arrangeMode,
    enterMineFloor: floor => {
      const sc = getWorldScene(ctl);
      if (!sc || !ctl.s) return false;
      sc.enterMineFloor(ctl.s, floor);
      ctl.ui.refreshHUD();
      return true;
    },
    setDay: day => {
      if (!ctl.s) return;
      ctl.s.time.day = day;
      const sc = getWorldScene(ctl);
      if (sc) sc.npcs.reset(ctl.s);
      ctl.ui.refreshHUD();
    },
    syncTools: () => ctl.syncTools(),
    enterFishingSpot: (island, hasBoat = true) => ctl.enterFishingSpot(island, hasBoat),
    exitFishingSpot: () => ctl.exitFishingSpot(),
    fishingControl: (action, fishId) => {
      const fs = (ctl as unknown as { fishingScene?: { qaDebugControl?: (a: string, f?: string) => void } }).fishingScene;
      if (!fs?.qaDebugControl) return false;
      fs.qaDebugControl(action, fishId);
      return true;
    },
    enterChickenRace: (tierIdx = 0) => {
      if (!ctl.s) return false;
      const ck = ctl.s.chickens.find(c => c.alive && (c.stage === 'adult' || c.stage === 'elder') && !c.sick) ?? ctl.s.chickens.find(c => c.alive);
      if (!ck) return false;
      ctl.enterChickenRace(ck.id, tierIdx, 15.5, [13.2, 13.8, 14.4]);
      return true;
    },
    exitChickenRace: () => ctl.exitChickenRace(false),
    raceControl: action => {
      const rs = ctl.getRaceScene();
      if (!rs) return null;
      if (action === 'mid_turbo') { rs.qaForceMidRace(true); return rs.qaState(); }
      if (action === 'podium_win') { rs.qaForcePodium(1); return rs.qaState(); }
      return rs.qaState();
    },
    enterContestStage: (category, outcome = 'gold') => {
      const samples: Record<'egg' | 'chicken' | 'cow' | 'sheep', { name: string; sprite: string; prize: number; bonus?: 'golden_egg' | 'ribbon_gold' | 'ribbon_silver' }> = {
        egg:     { name: 'ไข่ไก่บ้านเกรด S', sprite: 'eggS', prize: outcome === 'gold' ? 3000 : 0, bonus: outcome === 'gold' ? 'golden_egg' : undefined },
        chicken: { name: 'ไข่มุก', sprite: 'hen_native_0', prize: outcome === 'gold' ? 2000 : 0 },
        cow:     { name: 'นมสด', sprite: 'cow_0', prize: outcome === 'gold' ? 3000 : outcome === 'silver' ? 1000 : 0, bonus: outcome === 'gold' ? 'ribbon_gold' : outcome === 'silver' ? 'ribbon_silver' : undefined },
        sheep:   { name: 'ปุยเมฆ', sprite: 'sheep_0', prize: outcome === 'gold' ? 3000 : outcome === 'silver' ? 1000 : 0, bonus: outcome === 'gold' ? 'ribbon_gold' : outcome === 'silver' ? 'ribbon_silver' : undefined },
      };
      const sp = samples[category];
      ctl.enterContestStage(
        buildContestStagePlan({
          category,
          playerEntryName: sp.name,
          playerSpriteKey: sp.sprite,
          outcome,
          prize: sp.prize,
          bonusItem: sp.bonus,
          qualityHint: outcome === 'gold' ? 9.5 : outcome === 'silver' ? 7.5 : 5.5,
        })
      );
      return true;
    },
    exitContestStage: () => ctl.exitContestStage(),
    contestControl: action => {
      const cs = ctl.getContestScene();
      if (!cs) return null;
      if (action === 'cheer' || action === 'judging' || action === 'result') {
        cs.qaSetPhase(action);
      }
      return cs.qaState();
    },
  };

  // Mount ?qa=1 navigation strip HIDDEN by default (toggle with F9; plus F6/F7/F8 hotkeys for clean zero-clutter visual QA!)
  if (typeof document !== 'undefined' && !document.getElementById('qaBar')) {
    const bar = document.createElement('div');
    bar.id = 'qaBar';
    bar.style.cssText = 'position:fixed;top:46px;right:10px;z-index:9999;display:none;gap:3px;background:rgba(20,14,32,0.86);padding:2px 5px;border-radius:999px;font-family:system-ui,sans-serif;font-size:10px;';
    const mk = (label: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'background:#ffe8b3;color:#3a2214;border:1px solid #3a2214;border-radius:999px;padding:1px 6px;font-size:10px;font-weight:700;cursor:pointer;';
      b.addEventListener('click', onClick);
      bar.appendChild(b);
    };
    const enterFish = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      // Give Lv3 Gold Rod in QA trigger so rod-level color theme is showcased clearly
      ctl.s.tools.rod = 3;
      api.enterFishingSpot('coral_bay', true);
    };
    const triggerCastAim = () => {
      const fs = (ctl as unknown as { fishingScene?: { qaDebugControl?: (a: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3') => void } }).fishingScene;
      fs?.qaDebugControl?.('cast_aim');
    };
    const triggerCastFly = () => {
      const fs = (ctl as unknown as { fishingScene?: { qaDebugControl?: (a: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3') => void } }).fishingScene;
      fs?.qaDebugControl?.('cast_fly');
    };
    const triggerThrash = () => {
      const fs = (ctl as unknown as { fishingScene?: { qaDebugControl?: (a: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3') => void } }).fishingScene;
      fs?.qaDebugControl?.('companions1');
      fs?.qaDebugControl?.('thrash');
      fs?.qaDebugControl?.('skills');
    };
    const triggerJump = () => {
      const fs = (ctl as unknown as { fishingScene?: { qaDebugControl?: (a: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3') => void } }).fishingScene;
      fs?.qaDebugControl?.('jump');
    };
    const triggerCatchCard = () => {
      const fs = (ctl as unknown as { fishingScene?: { qaDebugControl?: (a: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3') => void } }).fishingScene;
      fs?.qaDebugControl?.('catch_card');
    };
    const goVillageSouth = () => {
      const api = window.__KIDFARM_QA__;
      if (!api) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      api.setTime(660);
      api.teleport('out', 42, 19);
    };
    const goFarmCrops = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      api.setTime(660);
      // Plant side-by-side Stage 0 (sprout), Stage 1 (growing), Stage 2 (ripe), and Wilted crops on open farm dirt (y=17, clear of well)!
      ctl.s.fields['4,17'] = { watered: true, crop: { type: 'morning_glory', age: 0, ripe: false, harvests: 0 } };
      ctl.s.fields['5,17'] = { watered: true, crop: { type: 'morning_glory', age: 1, ripe: false, harvests: 0 } };
      ctl.s.fields['6,17'] = { watered: true, crop: { type: 'morning_glory', age: 3, ripe: true, harvests: 0 } };
      ctl.s.fields['7,17'] = { watered: true, crop: { type: 'corn', age: 0, ripe: false, harvests: 0 } };
      ctl.s.fields['8,17'] = { watered: true, crop: { type: 'corn', age: 3, ripe: false, harvests: 0 } };
      ctl.s.fields['9,17'] = { watered: true, crop: { type: 'corn', age: 6, ripe: true, harvests: 0 } };
      ctl.s.fields['10,17'] = { watered: false, crop: { type: 'pumpkin', age: 1, ripe: false, harvests: 0, wilted: true } };
      api.teleport('out', 7, 19);
      const sc = getWorldScene(ctl);
      if (sc) sc.refreshWorld(ctl.s);
    };
    const goVillagePlaza = () => {
      const api = window.__KIDFARM_QA__;
      if (!api) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      api.setTime(660); // 11:00 bright sunlit midday
      api.teleport('out', 44, 10);
    };
    const goPier = () => {
      const api = window.__KIDFARM_QA__;
      if (!api) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      api.setTime(660);
      api.teleport('out', 55, 34);
    };
    const goCoopEmpty = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      ctl.s.coop.trough = 0; // force empty trough to verify deco423_trough_empty!
      api.teleport('coop', 25, 48);
      const sc = getWorldScene(ctl);
      if (sc) sc.refreshWorld(ctl.s);
    };
    const goBarnReady = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      // Unlock barn & place ready cheese + ready yarn in machines so BOTH icon_cheese & icon_yarn badges show!
      ctl.s.ranch.built = true;
      ctl.s.ranch.press = [{ key: 'cheese_A', days: 0 }, { key: 'cheese_A', days: 0 }, { key: 'cheese_A', days: 0 }, { key: 'cheese_A', days: 0 }];
      ctl.s.ranch.wheel = [{ key: 'yarn_A', days: 0 }, { key: 'yarn_A', days: 0 }];
      api.teleport('barn', 74, 47);
      const sc = getWorldScene(ctl);
      if (sc) sc.refreshWorld(ctl.s);
    };
    const goCourierWed = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      api.setDay(4); // Wednesday (Day 1=Sun .. Day 4=Wed) -> Courier stands at village gate [33, 11]
      api.setWeather('sunny');
      api.setTime(660);
      api.teleport('out', 35, 11);
    };
    const goSlimSpirits = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      ctl.s.spirits = [
        { id: 1, type: 'hom', stage: 1, xp: 5, happy: 90, en: 100 },
        { id: 2, type: 'niao', stage: 1, xp: 5, happy: 90, en: 100 },
        { id: 3, type: 'berry', stage: 1, xp: 5, happy: 90, en: 100 },
      ];
      api.setWeather('sunny');
      api.setTime(660);
      const sc = getWorldScene(ctl);
      if (sc) {
        sc.spirits.sync(ctl.s);
        // Place 3 spirits neatly beside player on sunny farm grass
        const pts: Array<[number, number]> = [[8 * TS, 10 * TS], [10 * TS, 10 * TS], [12 * TS, 10 * TS]];
        [1, 2, 3].forEach((sid, idx) => {
          const ent = sc.spirits.ents.get(sid);
          if (ent) {
            ent.img.setPosition(pts[idx][0], pts[idx][1]);
            ent.mode = 'follow';
          }
        });
      }
      api.teleport('out', 10, 12);
    };
    const goOrchardAndField = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      ctl.cancelSprinklerMove();
      ctl.s.p42.owned.sprinkler = true;
      ctl.s.p42.sprinklerPos = [12.5, 16.5];
      ctl.s.orchard = [
        { type: 'mango', stage: 2, age: 8 },
        { type: 'mangosteen', stage: 1, age: 4 },
        { type: 'durian', stage: 2, age: 9 },
        { type: 'mango', stage: 0, age: 1 },
        { type: 'mangosteen', stage: 2, age: 8 },
        { type: 'durian', stage: 1, age: 5 },
      ];
      api.setWeather('sunny');
      api.setTime(660);
      api.teleport('out', 15, 22);
      getWorldScene(ctl)?.refreshWorld(ctl.s);
    };
    const goSprinklerMove = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      ctl.s.p42.owned.sprinkler = true;
      ctl.s.p42.sprinklerPos = [12.5, 16.5];
      api.setWeather('sunny');
      api.setTime(660);
      api.teleport('out', 10, 17);
      getWorldScene(ctl)?.refreshWorld(ctl.s);
      ctl.startSprinklerMove();
    };
    const goHouseLv2 = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      api.exitFishingSpot();
      ctl.cancelSprinklerMove();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      ctl.s.p43.done.house = 1;
      ctl.s.spirits = [
        { id: 1, type: 'hom', stage: 1, xp: 5, happy: 90, en: 100 },
        { id: 2, type: 'niao', stage: 1, xp: 5, happy: 90, en: 100 },
        { id: 3, type: 'berry', stage: 2, xp: 10, happy: 95, en: 100 },
      ];
      api.setWeather('sunny');
      api.setTime(600);
      const sc = getWorldScene(ctl);
      if (sc) {
        sc.spirits.sync(ctl.s);
        [1, 2, 3].forEach(sid => {
          const ent = sc.spirits.ents.get(sid);
          if (ent) ent.mode = 'follow';
        });
        sc.refreshWorld(ctl.s);
      }
      api.teleport('house', 35, 111);
      if (sc) sc.refreshWorld(ctl.s);
      ctl.ui.refreshHUD();
    };
    const goDeepTrenchRainJump = () => {
      const api = window.__KIDFARM_QA__;
      if (!api || !ctl.s) return;
      ctl.cancelSprinklerMove();
      while (ctl.ui.hasDialog()) ctl.ui.advanceDialog();
      api.closeModal();
      ctl.s.weather.today = 'rain';
      ctl.s.time.min = 18 * 60 + 25;
      ctl.s.tools.rod = 3;
      ctl.s.player.stamina = 100;
      ctl.s.spirits = [{ id: 1, type: 'berry', stage: 2, xp: 10, happy: 95, en: 100 }];
      const sc = getWorldScene(ctl);
      if (sc) {
        sc.spirits.sync(ctl.s);
        const ent = sc.spirits.ents.get(1);
        if (ent) ent.mode = 'follow';
      }
      api.enterFishingSpot('deep_trench');
      setTimeout(() => {
        triggerJump();
      }, 650);
    };
    const triggerFishingPassout = () => {
      if (!ctl.s) return;
      ctl.s.time.min = 26 * 60 + 5;
    };
    mk('Plaza', goVillagePlaza);
    mk('Pier', goPier);
    mk('Coop', goCoopEmpty);
    mk('Barn', goBarnReady);
    mk('Fish', enterFish);
    mk('Aim', triggerCastAim);
    mk('Fight', triggerThrash);
    mk('Jump', triggerJump);
    mk('Catch', triggerCatchCard);
    mk('×', () => { bar.style.display = 'none'; });
    document.body.appendChild(bar);

    const seedTwoSlotSaves = () => {
      const localSt = newGame({ name: 'ไนค์', gender: 'm', lang: 'th' });
      localSt.time.day = 42;
      localSt.player.money = 12450;
      const localJson = serialize(localSt);
      saveLocalRaw(localJson);

      const cloudSt = newGame({ name: 'พลอย', gender: 'f', lang: 'th' });
      cloudSt.time.day = 88;
      cloudSt.player.money = 54900;
      const cloudJson = serialize(cloudSt);
      Cloud.available = true;
      Cloud.user = 'sapphawut_qa';
      saveCloudCacheRaw('sapphawut_qa', cloudJson);

      clearAutoBackups();
      const bak1 = newGame({ name: 'ไนค์', gender: 'm', lang: 'th' });
      bak1.time.day = 35;
      bak1.player.money = 8200;
      pushAutoBackup(serialize(bak1), 'local', 'new_game');
      const bak2 = newGame({ name: 'พลอย', gender: 'f', lang: 'th' });
      bak2.time.day = 80;
      bak2.player.money = 47500;
      pushAutoBackup(serialize(bak2), 'cloud', 'copy_to_cloud');

      ctl.ui.closeModal(true);
      void ctl.title.show();
    };

    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.altKey && e.code === 'F9') {
        e.preventDefault();
        seedTwoSlotSaves();
      } else if (e.code === 'F9') {
        bar.style.display = bar.style.display === 'none' ? 'flex' : 'none';
      } else if (e.altKey && e.code === 'F2') {
        e.preventDefault();
        goOrchardAndField();
      } else if (e.altKey && e.code === 'F3') {
        e.preventDefault();
        goSprinklerMove();
      } else if (e.altKey && e.code === 'F4') {
        e.preventDefault();
        if (ctl.s) {
          ctl.s.inv.seed_morning_glory = 10;
          ctl.s.inv.seed_corn = 6;
          ctl.s.inv.seed_rice = 8;
        }
        ctl.panels.openToolsPanel('act');
      } else if (e.altKey && e.code === 'F5') {
        e.preventDefault();
        ctl.panels.openToolsPanel('slot');
      } else if (e.altKey && e.code === 'F6') {
        e.preventDefault();
        goHouseLv2();
      } else if (e.altKey && e.code === 'F7') {
        e.preventDefault();
        goDeepTrenchRainJump();
      } else if (e.altKey && e.code === 'F8') {
        e.preventDefault();
        triggerFishingPassout();
      } else if (e.code === 'F2') {
        e.preventDefault();
        if (e.shiftKey) goVillageSouth();
        else goVillagePlaza();
      } else if (e.code === 'F3') {
        e.preventDefault();
        if (e.shiftKey) goCourierWed();
        else goPier();
      } else if (e.code === 'F4') {
        e.preventDefault();
        if (e.shiftKey) goFarmCrops();
        else goCoopEmpty();
      } else if (e.code === 'F5') {
        e.preventDefault();
        if (e.shiftKey) goSlimSpirits();
        else goBarnReady();
      } else if (e.code === 'F6') {
        e.preventDefault();
        if (e.shiftKey) triggerCastFly();
        else enterFish();
      } else if (e.code === 'F7') {
        e.preventDefault();
        if (e.shiftKey) triggerCastAim();
        else triggerThrash();
      } else if (e.code === 'F8') {
        e.preventDefault();
        if (e.shiftKey) triggerCatchCard();
        else triggerJump();
      }
    });
  }
}
