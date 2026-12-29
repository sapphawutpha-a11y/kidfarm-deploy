/* World Interaction & Object Dispatch Handler (Phase 5.0).
 * Extracted from GameController to keep action/tool/object dispatch modular and readable. */
import {
  CROPS,
  aliveChickens,
  animalHearts,
  brushAnimal,
  carriedChicken,
  carriedPet,
  chop,
  claimHighHeartPetGift,
  cleanCoop,
  clearWilted,
  collectNest,
  cutGrass,
  digAt,
  feedPet,
  fillBarnTrough,
  fillTrough,
  getField,
  giveMedicine,
  harvest,
  collectMachine,
  harvestAnimal,
  type MachineKind,
  readyMachineItems,
  hearts,
  maxStamina,
  medicateAnimal,
  nextFestival,
  petAnimal,
  petChicken,
  petOwned,
  petPet,
  pickForage,
  pickUp,
  pickUpPet,
  plant,
  plantGrass,
  putDown,
  putDownPet,
  rockDrop,
  rockHits,
  rollFish,
  till,
  toolArea,
  toolBusy,
  totalFeed,
  useStamina,
  veinDrop,
  water,
  type AllNpcId,
  type CropId,
  type GameState,
  type MineRock,
  type PetKind,
} from '../../core';
import { itemIconSrc } from '../../assets';
import { itemName, t, tList } from '../../i18n';
import type { ActivityPanels, PanelRenderer, UIManager } from '../../ui';
import type { AudioManager } from '../audio/audio';
import { isSolid, isWater } from '../world/map';
import { ROOM_PROFILES } from '../world/roomProfiles';
import type { WorldActionTarget, WorldScene } from '../world/WorldScene';

export interface InteractionHost {
  getState: () => GameState | null;
  getScene: () => WorldScene | null;
  getTools: () => readonly string[];
  getToolIdx: () => number;
  getSeedType: () => CropId;
  ui: UIManager;
  audio: AudioManager;
  panels: PanelRenderer;
  activity: ActivityPanels;
  after: (refreshWorld: boolean) => void;
}

export class InteractionHandler {
  private lastPickupAt = 0;
  private pickupCombo = 0;

  constructor(private h: InteractionHost) {}

  private nextPickupCombo(): number {
    const now = Date.now();
    if (now - this.lastPickupAt < 650) {
      this.pickupCombo = Math.min(7, this.pickupCombo + 1);
    } else {
      this.pickupCombo = 0;
    }
    this.lastPickupAt = now;
    return this.pickupCombo;
  }

  interact(tgt: WorldActionTarget): void {
    const s = this.h.getState();
    const scene = this.h.getScene();
    if (!s || !scene) return;
    const tools = this.h.getTools();
    const tool = tools[this.h.getToolIdx()] ?? 'hand';

    // R14-BIKE-FISH: auto-dismount bicycle when pressing Action with any usable tool
    if (scene.ridingBike && tool !== 'hand') {
      scene.setRidingBike(false);
    }

    // Brush tool used in open barn/pasture scans & shows cleanliness badges over all cows/sheep (like Animal Bell)
    if (tool === 'brush' && tgt.type !== 'npc' && tgt.type !== 'obj' && tgt.type !== 'animal') {
      scene.playToolAnim('brush', tgt.tx, tgt.ty);
      const res = scene.showBrushStatus();
      if (!res || res.n === 0) {
        this.h.ui.toast(t('act.no_livestock_near'));
      } else if (res.clean >= res.n) {
        this.h.ui.toast(t('act.all_livestock_brushed'), 'good', itemIconSrc('tool_brush') || undefined);
      } else {
        this.h.ui.toast(
          t('act.livestock_need_brush', { n: res.n - res.clean, total: res.n }),
          '',
          itemIconSrc('tool_brush') || undefined,
        );
      }
      return;
    }

    // Animal bell can ring anywhere in coop, barn, or outdoors
    if (tool === 'bell' && tgt.type !== 'npc' && tgt.type !== 'obj') {
      const res = scene.ringBell();
      if (!res || res.n === 0) {
        this.h.ui.toast(t('act.no_animals_near'));
      } else if (res.loved >= res.n) {
        this.h.ui.toast(t('act.all_animals_loved'), 'good');
      } else {
        this.h.ui.toast(t('act.summon_animals', { n: res.n - res.loved, total: res.n }), 'good');
      }
      return;
    }

    // Putting down a carried chicken takes precedence on walkable coop/out ground
    if (carriedChicken(s) && tgt.type !== 'npc' && tgt.type !== 'obj') {
      if (scene.room !== 'coop' && scene.room !== 'out') {
        this.h.ui.toast(t('cant_here'), 'bad');
        return;
      }
      let dropTx = tgt.tx;
      let dropTy = tgt.ty;
      if (isSolid(scene.map, dropTx, dropTy) || isWater(scene.map, dropTx, dropTy)) {
        const ftx = Math.floor(scene.playerPos.x / 16);
        const fty = Math.floor((scene.playerPos.y - 2) / 16);
        if (isSolid(scene.map, ftx, fty) || isWater(scene.map, ftx, fty)) {
          this.h.ui.toast(t('cant_here'), 'bad');
          return;
        }
        dropTx = ftx;
        dropTy = fty;
      }
      const dropX = dropTx * 16 + 8;
      const dropY = dropTy * 16 + 14;
      const r = putDown(s, scene.room === 'coop' ? 'coop' : 'out', dropX, dropY);
      if (r.ok) {
        scene.playToolAnim('carry', dropTx, dropTy);
        this.h.audio.sfx('cluck');
        this.h.after(true);
      }
      return;
    }

    // Putting down a carried pet takes precedence on walkable outdoor ground
    const cpNow = carriedPet(s);
    if (cpNow && tgt.type !== 'npc' && tgt.type !== 'obj') {
      if (scene.room !== 'out') {
        this.h.ui.toast(t('cant_here'), 'bad');
        return;
      }
      let dropTx = tgt.tx;
      let dropTy = tgt.ty;
      if (isSolid(scene.map, dropTx, dropTy) || isWater(scene.map, dropTx, dropTy)) {
        const ftx = Math.floor(scene.playerPos.x / 16);
        const fty = Math.floor((scene.playerPos.y - 2) / 16);
        if (isSolid(scene.map, ftx, fty) || isWater(scene.map, ftx, fty)) {
          this.h.ui.toast(t('cant_here'), 'bad');
          return;
        }
        dropTx = ftx;
        dropTy = fty;
      }
      const dropX = dropTx * 16 + 8;
      const dropY = dropTy * 16 + 14;
      const r = putDownPet(s);
      if (r.ok) {
        scene.pets.placeAt(cpNow, dropX, dropY);
        scene.playToolAnim('carry', dropTx, dropTy);
        this.h.audio.sfx('cluck');
        this.h.after(true);
      }
      return;
    }

    switch (tgt.type) {
      case 'npc': {
        const id = tgt.id as AllNpcId;
        scene.npcs.facePoint(id, scene.playerPos.x, scene.playerPos.y);
        return this.h.panels.openNpc(id);
      }
      case 'wild':
        return this.h.panels.npcModals.openWildSpirit(Number(tgt.id));
      case 'spirit':
        return this.h.panels.npcModals.openSpiritCard(Number(tgt.id));
      case 'chicken':
        return this.handleChicken(s, scene, tgt, tool);
      case 'animal':
        return this.handleAnimal(s, scene, tgt, tool);
      case 'pet':
        return this.handlePet(s, scene, tgt, tool);
      case 'forage': {
        const r = pickForage(s, tgt.forageId ?? -1);
        if (r.ok) {
          scene.playToolAnim('forage', tgt.tx, tgt.ty);
          this.h.audio.sfx('egg', { combo: this.nextPickupCombo() });
          const fk = String(r.key);
          scene.fx.spawnItemPop(tgt.tx * 16 + 8, tgt.ty * 16 + 8, fk, scene.playerPos.x, scene.playerPos.y - 6);
          if (r.where === 'chest') {
            this.h.ui.toast(t('bag_chest_moved', { item: itemName(fk) }), 'good', itemIconSrc(fk));
          } else {
            this.h.ui.pushPickup(fk, itemName(fk), 1, itemIconSrc(fk));
          }
          this.h.after(true);
        } else if (r.reason === 'bagFull') {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('bag_and_chest_full'), 'bad');
        }
        return;
      }
      case 'dig': {
        if (tool !== 'hoe') {
          this.h.ui.toast(t('act.need_hoe'), 'bad');
          return;
        }
        // R5-P2 #15 fix: check blacksmith busy + tired + show actual treasure loot name & icon
        if (toolBusy(s, 'hoe')) {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('act.hoe_upgrading'), 'bad');
          return;
        }
        const r = digAt(s, tgt.tx, tgt.ty);
        if (r.ok) {
          scene.playToolAnim('hoe', tgt.tx, tgt.ty);
          this.h.audio.sfx('pick', { combo: this.nextPickupCombo() });
          if (r.treasure) {
            const loot = r.loot as { money?: number; key?: string; n?: number } | undefined;
            const lootTxt = loot?.money
              ? `+${loot.money.toLocaleString()} ${t('act.currency_unit')}`
              : loot?.key
                ? `${itemName(loot.key)}${(loot.n ?? 1) > 1 ? ` ×${loot.n}` : ''}`
                : '';
            const iconKey = loot?.key ? loot.key : 'coin';
            this.h.ui.toast(
              t('act.beach_treasure', { loot: lootTxt }).trim(),
              'good',
              itemIconSrc(iconKey)
            );
          } else {
            const dk = String(r.key ?? 'coin');
            scene.fx.spawnItemPop(tgt.tx * 16 + 8, tgt.ty * 16 + 8, dk, scene.playerPos.x, scene.playerPos.y - 6);
            if (r.where === 'chest') {
              this.h.ui.toast(t('bag_chest_moved', { item: itemName(dk) }), 'good', itemIconSrc(dk));
            } else {
              this.h.ui.pushPickup(dk, itemName(dk), 1, itemIconSrc(dk));
            }
          }
          this.h.after(true);
        } else if (r.reason === 'tired') {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('tired'), 'bad');
        } else if (r.reason === 'bagFull') {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('bag_and_chest_full'), 'bad');
        }
        return;
      }
      case 'rock': {
        if (tool !== 'hammer' || !tgt.rock) {
          this.h.ui.toast(t('tools.hammer'), 'bad');
          return;
        }
        // R5-P2 #11 fix: explicit feedback when hammer is at smithy or out of stamina
        if (toolBusy(s, 'hammer')) {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('act.hammer_upgrading'), 'bad');
          return;
        }
        if (!useStamina(s, 'hammer')) {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('tired'), 'bad');
          return;
        }
        const rk = tgt.rock as MineRock;
        rk.hp += 1;
        scene.playToolAnim('hammer', rk.x, rk.y);
        const broken = rk.hp >= rockHits(s, rk.type, 1);
        this.h.audio.sfx('pick', broken ? { combo: this.nextPickupCombo() } : undefined);
        scene.fx.rockHitFx(scene.getRockSprite(rk), rk.x * 16 + 8, rk.y * 16 + 12, broken);
        if (broken) {
          const drop = rk.rich
            ? veinDrop(s, rk.type, scene.mineFloor, rk.x, rk.y)
            : rockDrop(s, rk.type);
          if (drop.full) {
            rk.hp = Math.max(0, rk.hp - 1);
            this.h.audio.sfx('error');
            this.h.ui.toast(t('bag_and_chest_full'), 'bad');
          } else {
            scene.removeMineRock(rk);
            scene.fx.spawnItemPop(rk.x * 16 + 8, rk.y * 16 + 10, drop.key, scene.playerPos.x, scene.playerPos.y - 6);
            if (drop.where === 'chest' || drop.partial) {
              const baseMsg =
                drop.where === 'chest'
                  ? t('bag_chest_moved', { item: `${itemName(drop.key)} ×${drop.n}` })
                  : `${itemName(drop.key)} ×${drop.n}`;
              const msg = drop.partial ? t('act.mine_bonus_lost', { base: baseMsg }) : baseMsg;
              this.h.ui.toast(msg, drop.partial ? 'bad' : 'good', itemIconSrc(drop.key));
            } else {
              this.h.ui.pushPickup(drop.key, itemName(drop.key), drop.n, itemIconSrc(drop.key));
            }
          }
        }
        return this.h.after(false);
      }
      case 'water': {
        if (tool !== 'rod' || !tgt.waterKind) return;
        if (toolBusy(s, 'rod')) {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('sys.rod_upgrading'), 'bad');
          return;
        }
        if (!useStamina(s, 'rod')) { this.h.ui.toast(t('tired'), 'bad'); return; }
        const fishId = rollFish(s, tgt.waterKind);
        if (!fishId) { this.h.ui.toast(t('act.no_fish_now'), 'bad'); return; }
        scene.startFishingVisual();
        this.h.activity.openFishingGame(fishId, scene.spirits.berryFollowing(s), () => {
          this.h.getScene()?.stopFishingVisual();
          this.h.after(false);
        });
        return;
      }
      case 'field':
        return this.handleField(s, scene, tgt, tool);
      case 'tree': {
        if (tool !== 'axe') {
          this.h.ui.toast(t('act.need_axe'), 'bad');
          return;
        }
        scene.playToolAnim('axe', tgt.tx, tgt.ty);
        const r = chop(s, tgt.treeKey ?? `${tgt.tx},${tgt.ty}`);
        if (r.ok) {
          this.h.audio.sfx('chop', { combo: this.nextPickupCombo() });
          if (r.where === 'chest') {
            this.h.ui.toast(t('bag_chest_moved', { item: itemName('log') }), 'good', itemIconSrc('log'));
          } else if (r.felled) {
            scene.fx.spawnItemPop(tgt.tx * 16 + 8, tgt.ty * 16 + 8, 'log', scene.playerPos.x, scene.playerPos.y - 6);
            this.h.ui.pushPickup('log', itemName('log'), Number(r.logs ?? 1), itemIconSrc('log'));
          }
          this.h.after(true);
        } else if (r.reason === 'tired') this.h.ui.toast(t('tired'), 'bad');
        else if (r.reason === 'bagFull') this.h.ui.toast(t('bag_and_chest_full'), 'bad');
        return;
      }
      case 'obj': {
        if (tgt.obj) this.onObject(tgt.obj);
        return;
      }
      case 'none': {
        if (tool === 'broom' && scene.room === 'coop') {
          scene.playToolAnim('broom', tgt.tx, tgt.ty);
          const r = cleanCoop(s);
          this.h.audio.sfx(r.ok ? 'till' : 'error');
          if (r.ok) {
            scene.fx.materialBurst('feather', scene.playerPos.x, scene.playerPos.y - 4, 6);
            scene.fx.spawnFloatingText(scene.playerPos.x, scene.playerPos.y - 16, `${s.coop.clean}%`, '#8ef5a8');
          }
          this.h.ui.toast(
            r.ok ? t('act.coop_cleaned', { pct: s.coop.clean }) : t('already_clean'),
            r.ok ? 'good' : '',
            itemIconSrc('broom') || undefined,
          );
          return this.h.after(true);
        }
        if (scene.room === 'house') {
          const fid = scene.furniture.findNearbyFurn(s, tgt.tx, tgt.ty);
          if (fid === 'workbench') return this.h.panels.openCraft();
          if (fid === 'diary') return this.h.panels.openDiary();
          if (fid === 'calendar') return this.h.panels.openCalendar();
        }
        return;
      }
    }
  }

  private handleChicken(s: GameState, scene: WorldScene, tgt: WorldActionTarget, tool: string): void {
    const c = aliveChickens(s).find(x => x.id === tgt.id);
    if (!c) return;
    const cp = scene.getChickenPos(c.id) ?? { x: tgt.px, y: tgt.py };
    const ckIc = itemIconSrc(`${c.stage === 'chick' ? 'chick_' : c.sex === 'rooster' ? 'roo_' : 'hen_'}${c.breed}`) || itemIconSrc('hen_native_0');
    if (tool === 'medicine') {
      const r = giveMedicine(s, c);
      scene.playToolAnim('medicine', tgt.tx, tgt.ty);
      if (r.ok) {
        scene.fx.spawnHeart(cp.x, cp.y - 12);
        this.h.ui.toast(c.name, 'good', ckIc);
      } else {
        this.h.ui.toast(t('act.cant_medicate'), 'bad', ckIc);
      }
      return this.h.after(true);
    }
    if (tool === 'hold') {
      const r = pickUp(s, c);
      if (r.ok) {
        scene.playToolAnim('carry', tgt.tx, tgt.ty);
        if (r.hug) scene.fx.spawnHeart(cp.x, cp.y - 12);
        this.h.audio.sfx('cluck');
        this.h.ui.toast(t(r.hug ? 'act.hug_chicken' : 'act.carry_chicken', { name: c.name }), 'good', ckIc);
        this.h.after(true);
      }
      return;
    }
    const pr = petChicken(s, c);
    scene.playToolAnim('pet', tgt.tx, tgt.ty);
    this.h.audio.sfx('cluck');
    if (pr.ok) {
      scene.fx.spawnHeart(cp.x, cp.y - 12);
      this.h.ui.toast(t('act.pet_hearts_toast', { name: c.name, h: hearts(c) }), 'good', ckIc);
    } else {
      scene.fx.fxBurst('fx_sparkle', cp.x, cp.y - 10, 4, 0.16);
      this.h.ui.toast(t('act.chicken_happy', { name: c.name, h: hearts(c) }), '', ckIc);
    }
    this.h.after(false);
  }

  private handleAnimal(s: GameState, scene: WorldScene, tgt: WorldActionTarget, tool: string): void {
    const aid = String(tgt.id ?? '');
    const a = s.ranch.animals.find(x => x.id === aid && x.alive);
    if (!a) return;
    const ap = scene.getAnimalPos(aid) ?? { x: tgt.px, y: tgt.py };
    const anIc = itemIconSrc(`animal_${a.kind}`);
    if (tool === 'medicine') {
      const r = medicateAnimal(s, a);
      scene.playToolAnim('medicine', tgt.tx, tgt.ty);
      if (r.ok) {
        scene.fx.spawnHeart(ap.x, ap.y - 16);
        this.h.ui.toast(a.name, 'good', anIc);
      } else {
        this.h.ui.toast(t('act.cant_medicate'), 'bad', anIc);
      }
      return this.h.after(true);
    }
    if (tool === 'brush') {
      const r = brushAnimal(s, a);
      scene.playToolAnim('brush', Math.floor(ap.x / 16), Math.floor((ap.y - 4) / 16));
      scene.fx.playBrushFx(ap.x, ap.y - 12);
      scene.showBrushStatus();
      this.h.audio.sfx('till');
      if (r.ok) {
        scene.fx.spawnHeart(ap.x, ap.y - 18);
        this.h.ui.toast(t('act.animal_brushed', { name: a.name, h: animalHearts(a) }), 'good', itemIconSrc('tool_brush') || anIc);
      } else {
        this.h.ui.toast(t('act.animal_brushed_done', { name: a.name }), '', itemIconSrc('tool_brush') || anIc);
      }
      return this.h.after(false);
    }
    if (tool === 'pail' || tool === 'shears') {
      const r = harvestAnimal(s, a, tool);
      scene.playToolAnim(tool, tgt.tx, tgt.ty);
      if (r.ok) {
        this.h.audio.sfx('egg', { combo: this.nextPickupCombo() });
        scene.fx.spawnHeart(ap.x, ap.y - 16);
        const rk = String(r.key ?? '');
        scene.fx.spawnItemPop(ap.x, ap.y - 10, rk, scene.playerPos.x, scene.playerPos.y - 6);
        this.h.ui.pushPickup(rk, itemName(rk), 1, itemIconSrc(rk));
      } else {
        this.h.ui.toast(t('act.animal_not_ready', { name: a.name }), '', anIc);
      }
      return this.h.after(true);
    }
    if (!a.pettedToday) {
      petAnimal(s, a);
      scene.playToolAnim('pet', tgt.tx, tgt.ty);
      scene.fx.spawnHeart(ap.x, ap.y - 16);
      this.h.audio.sfx('cluck');
      this.h.ui.toast(t('act.pet_hearts_toast', { name: a.name, h: animalHearts(a) }), 'good', anIc);
      return this.h.after(false);
    }
    if (s.ranch.tools.brush && !a.brushedToday) {
      brushAnimal(s, a);
      scene.playToolAnim('brush', Math.floor(ap.x / 16), Math.floor((ap.y - 4) / 16));
      scene.fx.playBrushFx(ap.x, ap.y - 12);
      scene.fx.spawnHeart(ap.x, ap.y - 18);
      this.h.audio.sfx('till');
      this.h.ui.toast(t('act.animal_brushed_clean', { name: a.name }), 'good', itemIconSrc('tool_brush') || anIc);
      return this.h.after(false);
    }
    scene.playToolAnim('pet', tgt.tx, tgt.ty);
    scene.fx.fxBurst('fx_sparkle', ap.x, ap.y - 14, 4, 0.16);
    this.h.ui.toast(
      t(a.ready ? (a.kind === 'cow' ? 'act.animal_ready_milk' : 'act.animal_ready_shear') : 'act.animal_happy', { name: a.name, h: animalHearts(a) }),
      '',
      anIc,
    );
    this.h.after(false);
  }

  private handlePet(s: GameState, scene: WorldScene, tgt: WorldActionTarget, tool: string): void {
    const pk = tgt.id as PetKind;
    const pName = t(`p42.pet_${pk}`);
    const pIc = itemIconSrc(`pet_${pk}`);
    const pp = scene.pets.getPos(pk) ?? { x: tgt.px, y: tgt.py };

    if (tool === 'hold') {
      const r = pickUpPet(s, pk);
      if (r.ok) {
        scene.playToolAnim('carry', tgt.tx, tgt.ty);
        this.h.audio.sfx('cluck');
        if (r.hug) scene.fx.spawnHeart(pp.x, pp.y - 12);
        this.h.ui.toast(t(r.hug ? 'p422.pet_hug' : 'p422.pet_hug2', { name: pName }), r.hug ? 'good' : '', pIc);
        return this.h.after(true);
      }
      this.h.audio.sfx('error');
      this.h.ui.toast(t('act.already_carrying'), 'bad', pIc);
      return;
    }

    if (tool === 'food_pet') {
      const fr = feedPet(s, pk);
      if (fr.ok) {
        scene.playToolAnim('food_pet', tgt.tx, tgt.ty);
        scene.fx.spawnHeart(pp.x, pp.y - 12);
        this.h.audio.sfx('cluck');
        this.h.ui.toast(t('act.pet_fed', { name: pName }), 'good', itemIconSrc('food_pet') || pIc);
        return this.h.after(true);
      }
      this.h.audio.sfx('error');
      this.h.ui.toast(
        fr.reason === 'already'
          ? t('act.pet_fed_already', { name: pName })
          : fr.reason === 'starred'
            ? t('starred_blocked')
            : t('act.pet_no_food'),
        fr.reason === 'already' ? '' : 'bad',
        itemIconSrc('food_pet') || pIc
      );
      return;
    }

    const isEvening = (((s.time.min % 1440) + 1440) % 1440) >= 17 * 60;
    const pr = petPet(s, pk);
    if (isEvening) {
      const gift = claimHighHeartPetGift(s, pk);
      if (gift.ok && gift.item) {
        scene.playToolAnim('pet', tgt.tx, tgt.ty);
        scene.fx.spawnHeart(pp.x, pp.y - 12);
        scene.fx.spawnItemPop(pp.x, pp.y - 8, gift.item, scene.playerPos.x, scene.playerPos.y - 6);
        this.h.audio.sfx('win');
        this.h.ui.toast(
          t('act.pet_evening_gift', { name: pName, item: itemName(gift.item) }),
          'good',
          itemIconSrc(gift.item) || pIc,
        );
        return this.h.after(true);
      }
    }
    if (pr.ok) {
      scene.playToolAnim('pet', tgt.tx, tgt.ty);
      scene.fx.spawnHeart(pp.x, pp.y - 12);
      this.h.audio.sfx('cluck');
      this.h.ui.toast(pName, 'good', pIc);
      return this.h.after(false);
    }
    const pt = s.p42.pets[pk];
    scene.playToolAnim('pet', tgt.tx, tgt.ty);
    scene.fx.fxBurst('fx_sparkle', pp.x, pp.y - 10, 4, 0.16);
    this.h.ui.toast(t(pt.fed ? 'act.pet_status_fed' : 'act.pet_status_hungry', { name: pName, happy: pt.happy }), '', pIc);
    this.h.after(false);
  }

  private handleField(s: GameState, scene: WorldScene, tgt: WorldActionTarget, tool: string): void {
    // R6-A03-01: allow clearing wilted crops with hoe, hand, or hold
    const curField = getField(s, tgt.tx, tgt.ty);
    if (curField?.crop?.wilted && (tool === 'hoe' || tool === 'hand' || tool === 'hold')) {
      if (clearWilted(s, tgt.tx, tgt.ty).ok) {
        scene.playToolAnim(tool === 'hoe' ? 'hoe' : 'forage', tgt.tx, tgt.ty);
        this.h.audio.sfx('till');
        this.h.ui.toast(t('wilted_cleared'), 'good');
        return this.h.after(true);
      }
    }
    if (tool === 'hoe' || tool === 'can') {
      if (toolBusy(s, tool)) {
        this.h.audio.sfx('error');
        this.h.ui.toast(
          t('act.tool_upgrading'),
          'bad'
        );
        return;
      }
      const area = toolArea(tool, s.tools[tool], tgt.tx, tgt.ty, scene.playerPos.faceX, scene.playerPos.faceY);
      const spTile =
        tool === 'hoe' && s.p42.owned.sprinkler && s.p42.sprinklerPos
          ? [Math.floor(s.p42.sprinklerPos[0]), Math.floor(s.p42.sprinklerPos[1])]
          : null;
      const useful = area.filter(([fx, fy]) => {
        if (!scene.map.fieldTiles.has(`${fx},${fy}`)) return false;
        // R6B-P3-12 fix: upgraded hoe AoE must never till underneath a placed sprinkler!
        if (spTile && fx === spTile[0] && fy === spTile[1]) return false;
        const f = getField(s, fx, fy);
        return tool === 'hoe' ? !f || !!f.crop?.wilted : !!(f && !f.watered && !f.crop?.wilted);
      });
      if (!useful.length) {
        scene.playToolAnim(tool, tgt.tx, tgt.ty);
        return;
      }
      if (!useStamina(s, tool)) { this.h.ui.toast(t('tired'), 'bad'); return; }
      for (const [fx, fy] of useful) {
        if (tool === 'hoe') {
          const f = getField(s, fx, fy);
          if (f?.crop?.wilted) clearWilted(s, fx, fy);
          else till(s, fx, fy, true);
        } else water(s, fx, fy, true);
      }
      scene.playToolAnim(tool, tgt.tx, tgt.ty);
      this.h.audio.sfx(tool === 'hoe' ? 'till' : 'water');
      return this.h.after(true);
    }
    if (tool === 'seed') {
      scene.playToolAnim('seed', tgt.tx, tgt.ty);
      const r = plant(s, tgt.tx, tgt.ty, this.h.getSeedType());
      if (r.ok) { this.h.audio.sfx('action'); this.h.after(true); }
      else {
        const msg = r.reason === 'starred'
          ? t('starred_blocked')
          : r.reason === 'season'
            ? t('act.wrong_season')
            : r.reason === 'noSeed'
              ? t('act.no_seed')
              : r.reason === 'tired'
                ? t('tired')
                : t('cant_here');
        this.h.ui.toast(msg, 'bad');
      }
      return;
    }
    if (tool === 'hand' || tool === 'hold') {
      const f = getField(s, tgt.tx, tgt.ty);
      if (f?.crop?.ripe) {
        scene.playToolAnim('forage', tgt.tx, tgt.ty);
        const r = harvest(s, tgt.tx, tgt.ty);
        if (r.ok) {
          this.h.audio.sfx('egg', { combo: this.nextPickupCombo() });
          const ck = `crop_${r.type}`;
          const qty = r.bonus ? 2 : 1;
          scene.fx.spawnItemPop(tgt.tx * 16 + 8, tgt.ty * 16 + 8, ck, scene.playerPos.x, scene.playerPos.y - 6);
          if (r.where === 'chest') {
            const label = qty > 1 ? `${itemName(ck)} ×${qty}` : itemName(ck);
            this.h.ui.toast(t('bag_chest_moved', { item: label }), 'good', itemIconSrc(ck));
          } else {
            this.h.ui.pushPickup(ck, t(`crops.${r.type}`), qty, itemIconSrc(ck));
          }
          this.h.after(true);
        } else if (r.reason === 'bagFull') {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('bag_and_chest_full'), 'bad');
        }
      } else if (f?.crop) {
        const left = Math.max(1, CROPS[f.crop.type].days - f.crop.age);
        this.h.ui.toast(t('act.crop_days_left', { crop: t(`crops.${f.crop.type}`), days: left }));
      }
    }
  }

  onObject(o: { type: string; npc?: string; idx?: number; x?: number; y?: number; room?: string }): void {
    const s = this.h.getState();
    const scene = this.h.getScene();
    if (!s || !scene) return;
    const tools = this.h.getTools();
    const toolIdx = this.h.getToolIdx();
    switch (o.type) {
      case 'bed': this.h.panels.house.confirmSleep(); return;
      case 'bin': this.h.panels.house.openShip(); return;
      case 'kitchen': this.h.panels.openKitchen(); return;
      case 'fridge': this.h.panels.house.openFridge(); return;
      case 'storage': this.h.panels.openChest(); return;
      case 'workbench': this.h.panels.openCraft(); return;
      case 'tv': this.h.panels.openTvMenu(); return;
      case 'calendar': this.h.panels.openCalendar(); return;
      case 'diary': this.h.panels.openDiary(); return;
      case 'decobox': this.h.ui.toast(t('act.house_arranged')); return;
      case 'granary': this.h.panels.npcModals.openGranary(); return;
      case 'barnSite': this.h.panels.npcModals.openBarnSite(); return;
      case 'pier': this.h.activity.openPierModal(); return;
      case 'hayBox': this.h.ui.toast(t('act.hay_silo', { n: s.ranch.hay })); return;
      case 'petBowl': {
        const curTool = tools[toolIdx] ?? 'hand';
        const targets: PetKind[] = (['dog', 'cat'] as PetKind[]).filter(k => petOwned(s, k));
        if (!targets.length) {
          this.h.ui.toast(t('act.no_pet_owned'), 'bad');
          return;
        }
        const fedNames: string[] = [];
        let missingFood = false;
        let starredFood = false;
        for (const pk of targets) {
          const r = feedPet(s, pk);
          if (r.ok) {
            fedNames.push(t(`p42.pet_${pk}`));
            scene.pets.summon(pk, 6.2 * 16 + (pk === 'dog' ? 8 : -8), 6.2 * 16, 4.5);
          } else if (r.reason === 'starred') {
            starredFood = true;
          } else if (r.reason === 'noFood') {
            missingFood = true;
          }
        }
        if (fedNames.length > 0) {
          scene.playToolAnim(curTool === 'food_pet' ? 'food_pet' : 'feed', 6, 5);
          scene.fx.spawnHeart(6.2 * 16, 5.2 * 16);
          this.h.audio.sfx('action');
          this.h.ui.toast(t('act.bowl_filled', { names: fedNames.join(', ') }), 'good', itemIconSrc('food_pet'));
          this.h.after(true);
        } else if (starredFood) {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('starred_blocked'), 'bad');
        } else if (missingFood) {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('act.pet_no_food'), 'bad');
        } else {
          this.h.ui.toast(t('act.bowl_already_fed'));
        }
        return;
      }
      case 'siamsi': this.h.panels.npcModals.openSiamsi(); return;
      case 'phosopShrine': this.h.panels.openNpc('phosop'); return;
      case 'arena': this.h.activity.openArenaHub(); return;
      case 'signField':
        this.h.ui.showSignPlate(t('act.sign_field_title'), t('act.sign_field'));
        return;
      case 'signOrchard':
        this.h.ui.showSignPlate(t('act.sign_orchard_title'), t('act.sign_orchard'));
        return;
      case 'signVillage': {
        const nf = nextFestival(s.time.day);
        const fname = t(`p42.${nf.key}`);
        const label = fname !== `p42.${nf.key}` ? fname : t('festival');
        const season = tList('seasons')[nf.season] ?? '';
        const msg =
          nf.daysUntil === 0
            ? t('sign_village_fest_today', { name: label, season, date: nf.date })
            : nf.daysUntil === 1
              ? t('sign_village_fest_tomorrow', { name: label, season, date: nf.date })
              : t('sign_village_fest_next', { name: label, season, date: nf.date, days: nf.daysUntil });
        this.h.ui.dialog([msg], {
          name: t('act.sign_village_title'),
          portrait: itemIconSrc('icon_festival') || itemIconSrc('board_calendar') || '',
        });
        return;
      }
      case 'festivalBooth':
        this.h.panels.npcModals.openPlazaFestivalBooth();
        return;
      case 'counter':
        if (carriedChicken(s)) this.h.panels.npcModals.openCarryToPha();
        else this.h.panels.openNpc('pha');
        return;
      case 'carpenter': this.h.panels.openNpc('carpenter'); return;
      case 'rancher': this.h.panels.openNpc('rancher'); return;
      case 'npcCounter': if (o.npc) this.h.panels.openNpc(o.npc as AllNpcId); return;
      case 'incubator': this.h.activity.openIncubator(); return;
      case 'cheesePress': this.interactMachine('press'); return;
      case 'spinWheel': this.interactMachine('wheel'); return;
      case 'trough': {
        if (tools[toolIdx] === 'broom') {
          scene.playToolAnim('broom');
          const r = cleanCoop(s);
          this.h.audio.sfx(r.ok ? 'till' : 'error');
          if (r.ok) {
            scene.fx.materialBurst('feather', scene.playerPos.x, scene.playerPos.y - 4, 6);
            scene.fx.spawnFloatingText(scene.playerPos.x, scene.playerPos.y - 16, `${s.coop.clean}%`, '#8ef5a8');
          }
          this.h.ui.toast(
            r.ok ? t('act.coop_cleaned', { pct: s.coop.clean }) : t('already_clean'),
            r.ok ? 'good' : '',
            itemIconSrc('broom') || undefined,
          );
        } else {
          scene.playToolAnim('feed');
          const n = fillTrough(s);
          this.h.audio.sfx(n ? 'action' : 'error');
          this.h.ui.toast(
            n ? t('act.trough_filled', { n }) : t('act.trough_full_or_empty'),
            n ? 'good' : '',
            n ? itemIconSrc('feed') : undefined,
          );
        }
        this.h.after(true);
        return;
      }
      case 'nest': {
        const n = collectNest(s);
        if (n) {
          this.h.audio.sfx('egg', { combo: this.nextPickupCombo() });
          scene.fx.spawnItemPop(scene.playerPos.x, scene.playerPos.y - 10, 'egg', scene.playerPos.x, scene.playerPos.y - 4);
          this.h.ui.pushPickup('egg', t('act.egg_item'), n, itemIconSrc('egg:native|C|0'));
        }
        this.h.after(true);
        return;
      }
      case 'mill':
        this.h.panels.house.openMill();
        return;
      case 'sprinkler':
        this.h.panels.house.openSprinkler();
        return;
      case 'coopDoor':
        s.coop.doorOpen = !s.coop.doorOpen;
        this.h.audio.sfx('door');
        this.h.after(true);
        return;
      case 'barnDoor':
        s.ranch.doorOpen = !s.ranch.doorOpen;
        this.h.audio.sfx('door');
        this.h.after(true);
        return;
      case 'barnTrough': {
        scene.playToolAnim('feed');
        const n = fillBarnTrough(s);
        this.h.audio.sfx(n ? 'action' : 'error');
        this.h.ui.toast(
          n ? t('act.hay_filled', { n }) : t('act.hay_full_or_empty'),
          n ? 'good' : '',
          n ? itemIconSrc('hay') : undefined,
        );
        this.h.after(true);
        return;
      }
      case 'barnSign': this.h.activity.openRanch(); return;
      case 'coopSign':
        this.h.ui.showSignPlate(
          t('act.coop_sign_title'),
          t('act.coop_sign', { clean: s.coop.clean, feed: totalFeed(s), trough: s.coop.trough }),
        );
        return;
      case 'orchard':
        this.h.panels.house.openOrchard(o.idx ?? 0);
        return;
      case 'pasture': {
        if (o.x === undefined || o.y === undefined) return;
        const r = tools[toolIdx] === 'seed' ? plantGrass(s, o.x, o.y) : cutGrass(s, o.x, o.y);
        if (r.ok) { this.h.audio.sfx('till'); this.h.after(true); }
        return;
      }
      case 'bambooBench': {
        const rested = s.flags.benchRestDay === s.time.day;
        if (rested) {
          this.h.audio.sfx('ui');
          this.h.ui.showSignPlate(t('act.bench_title'), t('act.bench_rested'));
          return;
        }
        const mStam = maxStamina(s);
        const before = s.player.stamina;
        const gained = Math.min(12, Math.max(0, mStam - before));
        s.player.stamina = Math.min(mStam, before + 12);
        s.flags.benchRestDay = s.time.day;
        this.h.audio.sfx('win');
        scene.fx.spawnFloatingText(
          scene.playerPos.x,
          scene.playerPos.y - 16,
          gained > 0 ? `+${gained} ST` : t('act.bench_fresh'),
          '#9ef2a6',
        );
        this.h.ui.toast(t('act.bench_rest', { n: gained > 0 ? gained : 12 }), 'good');
        this.h.after(false);
        return;
      }
      case 'shopInspect': {
        const roomKey = o.room ?? scene.room;
        const prof = ROOM_PROFILES[roomKey];
        if (!prof) return;
        this.h.audio.sfx('ui');
        const bName = t(`signs.${roomKey}.title`);
        const title = bName !== `signs.${roomKey}.title` ? bName : t(`bld.${roomKey}`);
        this.h.ui.showSignPlate(title, t(prof.inspectKey));
        return;
      }
    }
  }

  /**
   * Collects finished goods directly from a barn processing machine when ready;
   * otherwise opens the machine modal to load ingredients or inspect progress.
   */
  private interactMachine(kind: MachineKind): void {
    const s = this.h.getState();
    const scene = this.h.getScene();
    if (!s) return;
    const ready = readyMachineItems(s, kind);
    if (!ready.length) {
      this.h.activity.openMachine(kind);
      return;
    }
    const res = collectMachine(s, kind);
    if (res.collected.length > 0) {
      this.h.audio.sfx('egg', { combo: this.nextPickupCombo() });
      const counts = new Map<string, number>();
      for (const k of res.collected) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (const [k, n] of counts) {
        if (scene) scene.fx.spawnItemPop(scene.playerPos.x, scene.playerPos.y - 10, k, scene.playerPos.x, scene.playerPos.y - 4);
        this.h.ui.pushPickup(k, itemName(k), n, itemIconSrc(k));
      }
    }
    if (res.bagFull) {
      this.h.audio.sfx('error');
      this.h.ui.toast(
        res.collected.length > 0
          ? t('act.machine_bag_full_some')
          : t('act.machine_bag_full_none'),
        'bad',
      );
    }
    this.h.after(true);
  }
}
