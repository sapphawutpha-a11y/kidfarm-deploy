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
import { isThai, itemName, t, tList } from '../../i18n';
import type { ActivityPanels, PanelRenderer, UIManager } from '../../ui';
import type { AudioManager } from '../audio/audio';
import { isSolid, isWater } from '../world/map';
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
  constructor(private h: InteractionHost) {}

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
        this.h.ui.toast(isThai() ? 'ไม่มีวัวหรือแกะอยู่แถวนี้' : 'No cows or sheep nearby');
      } else if (res.clean >= res.n) {
        this.h.ui.toast(isThai() ? 'วัวแกะทุกตัวแปรงขนสะอาดแล้ววันนี้ ✨' : 'All livestock brushed clean today ✨', 'good', itemIconSrc('tool_brush') || undefined);
      } else {
        this.h.ui.toast(
          isThai() ? `ยังไม่ได้แปรงขน ${res.n - res.clean}/${res.n} ตัว (ดูไอคอนเหนือหัว)` : `${res.n - res.clean}/${res.n} livestock still need brushing`,
          '',
          itemIconSrc('tool_brush') || undefined
        );
      }
      return;
    }

    // Animal bell can ring anywhere in coop, barn, or outdoors
    if (tool === 'bell' && tgt.type !== 'npc' && tgt.type !== 'obj') {
      const res = scene.ringBell();
      if (!res || res.n === 0) {
        this.h.ui.toast(isThai() ? 'ไม่มีสัตว์อยู่แถวนี้' : 'No animals nearby');
      } else if (res.loved >= res.n) {
        this.h.ui.toast(isThai() ? 'สัตว์ทุกตัวได้รับความรักวันนี้แล้ว ♥' : 'All animals loved today ♥', 'good');
      } else {
        this.h.ui.toast(isThai() ? `เรียกสัตว์ ${res.n - res.loved}/${res.n} ตัว` : `Summoned ${res.n - res.loved}/${res.n} animals`, 'good');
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
          this.h.audio.sfx('egg');
          const fk = String(r.key);
          this.h.ui.toast(
            r.where === 'chest' ? t('bag_chest_moved', { item: itemName(fk) }) : `${itemName(fk)} +1`,
            'good',
            itemIconSrc(fk)
          );
          this.h.after(true);
        } else if (r.reason === 'bagFull') {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('bag_and_chest_full'), 'bad');
        }
        return;
      }
      case 'dig': {
        if (tool !== 'hoe') {
          this.h.ui.toast(isThai() ? 'ต้องใช้จอบขุด' : 'Use a hoe to dig', 'bad');
          return;
        }
        // R5-P2 #15 fix: check blacksmith busy + tired + show actual treasure loot name & icon
        if (toolBusy(s, 'hoe')) {
          this.h.audio.sfx('error');
          this.h.ui.toast(isThai() ? 'จอบกำลังอัปเกรดอยู่ที่โรงตีเหล็ก' : 'Your hoe is being upgraded at the Smithy', 'bad');
          return;
        }
        const r = digAt(s, tgt.tx, tgt.ty);
        if (r.ok) {
          scene.playToolAnim('hoe', tgt.tx, tgt.ty);
          this.h.audio.sfx('pick');
          if (r.treasure) {
            const loot = r.loot as { money?: number; key?: string; n?: number } | undefined;
            const lootTxt = loot?.money
              ? `+${loot.money.toLocaleString()} ${isThai() ? 'บาท' : 'THB'}`
              : loot?.key
                ? `${itemName(loot.key)}${(loot.n ?? 1) > 1 ? ` ×${loot.n}` : ''}`
                : '';
            const iconKey = loot?.key ? loot.key : 'coin';
            this.h.ui.toast(
              `${isThai() ? 'เจอสมบัติชายหาด!' : 'Beach Treasure!'} ${lootTxt}`.trim(),
              'good',
              itemIconSrc(iconKey)
            );
          } else {
            const dk = String(r.key ?? 'coin');
            this.h.ui.toast(
              r.where === 'chest' ? t('bag_chest_moved', { item: itemName(dk) }) : itemName(dk),
              'good',
              itemIconSrc(dk)
            );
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
          this.h.ui.toast(isThai() ? 'ค้อนกำลังอัปเกรดอยู่ที่โรงตีเหล็ก' : 'Your hammer is being upgraded at the Smithy', 'bad');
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
        this.h.audio.sfx('pick');
        const broken = rk.hp >= rockHits(s, rk.type, 1);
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
            const baseMsg =
              drop.where === 'chest'
                ? t('bag_chest_moved', { item: `${itemName(drop.key)} ×${drop.n}` })
                : `${itemName(drop.key)} ×${drop.n}`;
            const msg = drop.partial
              ? `${baseMsg} (${isThai() ? 'กระเป๋าและหีบเต็ม แร่โบนัสบางส่วนหล่นหาย' : 'bag & chest full — bonus ore lost'})`
              : baseMsg;
            this.h.ui.toast(msg, drop.partial ? 'bad' : 'good', itemIconSrc(drop.key));
          }
        }
        return this.h.after(false);
      }
      case 'water': {
        if (tool !== 'rod' || !tgt.waterKind) return;
        if (toolBusy(s, 'rod')) {
          this.h.audio.sfx('error');
          this.h.ui.toast(isThai() ? 'เบ็ดตกปลากำลังอัปเกรดอยู่ที่โรงตีเหล็ก' : 'Your fishing rod is being upgraded at the Smithy', 'bad');
          return;
        }
        if (!useStamina(s, 'rod')) { this.h.ui.toast(t('tired'), 'bad'); return; }
        const fishId = rollFish(s, tgt.waterKind);
        if (!fishId) { this.h.ui.toast(isThai() ? 'ไม่มีปลาในเวลานี้' : 'No fish here', 'bad'); return; }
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
          this.h.ui.toast(isThai() ? 'ต้องใช้ขวานตัดไม้' : 'Use an axe to chop', 'bad');
          return;
        }
        scene.playToolAnim('axe', tgt.tx, tgt.ty);
        const r = chop(s, tgt.treeKey ?? `${tgt.tx},${tgt.ty}`);
        if (r.ok) {
          this.h.audio.sfx('pick');
          if (r.where === 'chest') this.h.ui.toast(t('bag_chest_moved', { item: itemName('log') }), 'good', itemIconSrc('log'));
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
          this.h.ui.toast(
            r.ok ? `${isThai() ? 'กวาดแล้ว' : 'Cleaned'} ${s.coop.clean}%` : t('already_clean'),
            r.ok ? 'good' : '',
            itemIconSrc('broom') || undefined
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
      if (r.ok) scene.fx.spawnHeart(cp.x, cp.y - 12);
      this.h.ui.toast(r.ok ? `${c.name} ♥` : (isThai() ? 'ไม่มียา/ไม่ป่วย' : 'Cannot medicate'), r.ok ? 'good' : 'bad', ckIc);
      return this.h.after(true);
    }
    if (tool === 'hold') {
      const r = pickUp(s, c);
      if (r.ok) {
        scene.playToolAnim('carry', tgt.tx, tgt.ty);
        if (r.hug) scene.fx.spawnHeart(cp.x, cp.y - 12);
        this.h.audio.sfx('cluck');
        this.h.ui.toast(isThai() ? (r.hug ? `อุ้ม ${c.name} ♥` : `กำลังอุ้ม ${c.name}`) : (r.hug ? `Hugged ${c.name} ♥` : `Carrying ${c.name}`), 'good', ckIc);
        this.h.after(true);
      }
      return;
    }
    const pr = petChicken(s, c);
    scene.playToolAnim('pet', tgt.tx, tgt.ty);
    this.h.audio.sfx('cluck');
    if (pr.ok) {
      scene.fx.spawnHeart(cp.x, cp.y - 12);
      this.h.ui.toast(`${c.name} ♥ (${hearts(c)}/10)`, 'good', ckIc);
    } else {
      scene.fx.fxBurst('fx_sparkle', cp.x, cp.y - 10, 4, 0.16);
      this.h.ui.toast(
        isThai() ? `${c.name} อารมณ์ดีแล้ววันนี้ ♥ (${hearts(c)}/10)` : `${c.name} is happy today ♥ (${hearts(c)}/10)`,
        '',
        ckIc
      );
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
      if (r.ok) scene.fx.spawnHeart(ap.x, ap.y - 16);
      this.h.ui.toast(r.ok ? `${a.name} ♥` : (isThai() ? 'ไม่มียา/ไม่ป่วย' : 'Cannot medicate'), r.ok ? 'good' : 'bad', anIc);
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
        this.h.ui.toast(
          isThai() ? `แปรงขน ${a.name} สะอาดวิ้ง! ♥ (${animalHearts(a)}/10)` : `Brushed ${a.name} sparkling clean! ♥`,
          'good',
          itemIconSrc('tool_brush') || anIc
        );
      } else {
        this.h.ui.toast(
          isThai() ? `${a.name} แปรงขนสะอาดแล้ววันนี้ ✨` : `${a.name} is already brushed today ✨`,
          '',
          itemIconSrc('tool_brush') || anIc
        );
      }
      return this.h.after(false);
    }
    if (tool === 'pail' || tool === 'shears') {
      const r = harvestAnimal(s, a, tool);
      scene.playToolAnim(tool, tgt.tx, tgt.ty);
      if (r.ok) {
        this.h.audio.sfx('egg');
        scene.fx.spawnHeart(ap.x, ap.y - 16);
        this.h.ui.toast(`${itemName(String(r.key ?? ''))} +1`, 'good', itemIconSrc(String(r.key ?? '')));
      } else {
        this.h.ui.toast(isThai() ? `${a.name} ยังไม่พร้อมเก็บผลผลิต` : `${a.name} is not ready yet`, '', anIc);
      }
      return this.h.after(true);
    }
    if (!a.pettedToday) {
      petAnimal(s, a);
      scene.playToolAnim('pet', tgt.tx, tgt.ty);
      scene.fx.spawnHeart(ap.x, ap.y - 16);
      this.h.audio.sfx('cluck');
      this.h.ui.toast(`${a.name} ♥ (${animalHearts(a)}/10)`, 'good', anIc);
      return this.h.after(false);
    }
    if (s.ranch.tools.brush && !a.brushedToday) {
      brushAnimal(s, a);
      scene.playToolAnim('brush', Math.floor(ap.x / 16), Math.floor((ap.y - 4) / 16));
      scene.fx.playBrushFx(ap.x, ap.y - 12);
      scene.fx.spawnHeart(ap.x, ap.y - 18);
      this.h.audio.sfx('till');
      this.h.ui.toast(
        isThai() ? `แปรงขน ${a.name} สะอาดวิ้ง! ✨` : `Brushed ${a.name} sparkling clean! ✨`,
        'good',
        itemIconSrc('tool_brush') || anIc
      );
      return this.h.after(false);
    }
    scene.playToolAnim('pet', tgt.tx, tgt.ty);
    scene.fx.fxBurst('fx_sparkle', ap.x, ap.y - 14, 4, 0.16);
    this.h.ui.toast(
      isThai()
        ? `${a.name} อารมณ์ดี ♥ (${animalHearts(a)}/10)${a.ready ? (a.kind === 'cow' ? ' · พร้อมรีดนม!' : ' · พร้อมตัดขน!') : ''}`
        : `${a.name} is happy ♥ (${animalHearts(a)}/10)${a.ready ? (a.kind === 'cow' ? ' · Ready to milk!' : ' · Ready to shear!') : ''}`,
      '',
      anIc
    );
    this.h.after(false);
  }

  private handlePet(s: GameState, scene: WorldScene, tgt: WorldActionTarget, tool: string): void {
    const pk = tgt.id as PetKind;
    const th = isThai();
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
      this.h.ui.toast(th ? 'กำลังอุ้มสัตว์ตัวอื่นอยู่' : 'Already carrying an animal', 'bad', pIc);
      return;
    }

    if (tool === 'food_pet') {
      const fr = feedPet(s, pk);
      if (fr.ok) {
        scene.playToolAnim('food_pet', tgt.tx, tgt.ty);
        scene.fx.spawnHeart(pp.x, pp.y - 12);
        this.h.audio.sfx('cluck');
        this.h.ui.toast(
          th ? `ป้อนอาหาร${pName}แล้ว! ♥` : `Fed ${pName}! ♥`,
          'good',
          itemIconSrc('food_pet') || pIc
        );
        return this.h.after(true);
      }
      this.h.audio.sfx('error');
      this.h.ui.toast(
        fr.reason === 'already'
          ? (th ? `${pName} กินอาหารวันนี้แล้ว ♥` : `${pName} already ate today ♥`)
          : fr.reason === 'starred'
            ? t('starred_blocked')
            : (th ? 'ไม่มีอาหารสัตว์เลี้ยง (ซื้อได้ที่คลินิกหมอแพร)' : "Out of pet food (buy at Dr. Prae's Clinic)"),
        fr.reason === 'already' ? '' : 'bad',
        itemIconSrc('food_pet') || pIc
      );
      return;
    }

    const pr = petPet(s, pk);
    if (pr.ok) {
      scene.playToolAnim('pet', tgt.tx, tgt.ty);
      scene.fx.spawnHeart(pp.x, pp.y - 12);
      this.h.audio.sfx('cluck');
      this.h.ui.toast(`${pName} ♥`, 'good', pIc);
      return this.h.after(false);
    }
    const pt = s.p42.pets[pk];
    scene.playToolAnim('pet', tgt.tx, tgt.ty);
    scene.fx.fxBurst('fx_sparkle', pp.x, pp.y - 10, 4, 0.16);
    this.h.ui.toast(
      th
        ? `${pName} ความสุข ${pt.happy}% · ${pt.fed ? 'อิ่มแล้ว' : 'ยังไม่กินข้าว'}`
        : `${pName} happiness ${pt.happy}% · ${pt.fed ? 'Fed' : 'Hungry'}`,
      '',
      pIc
    );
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
          isThai() ? 'เครื่องมือนี้กำลังอัปเกรดอยู่ที่โรงตีเหล็ก' : 'This tool is being upgraded at the Smithy',
          'bad'
        );
        return;
      }
      const area = toolArea(tool, s.tools[tool], tgt.tx, tgt.ty, scene.playerPos.faceX, scene.playerPos.faceY);
      const useful = area.filter(([fx, fy]) => {
        if (!scene.map.fieldTiles.has(`${fx},${fy}`)) return false;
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
        const th = isThai();
        const msg = r.reason === 'starred'
          ? t('starred_blocked')
          : r.reason === 'season'
            ? (th ? 'ปลูกผิดฤดู!' : 'Wrong season for this seed!')
            : r.reason === 'noSeed'
              ? (th ? 'ไม่มีเมล็ดพันธุ์นี้' : 'Out of seeds')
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
          this.h.audio.sfx('egg');
          const ck = `crop_${r.type}`;
          this.h.ui.toast(
            r.where === 'chest' ? t('bag_chest_moved', { item: itemName(ck) }) : `${t(`crops.${r.type}`)} +1`,
            'good',
            itemIconSrc(ck)
          );
          this.h.after(true);
        } else if (r.reason === 'bagFull') {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('bag_and_chest_full'), 'bad');
        }
      } else if (f?.crop) {
        const left = Math.max(1, CROPS[f.crop.type].days - f.crop.age);
        this.h.ui.toast(isThai() ? `${t(`crops.${f.crop.type}`)} · อีก ${left} วัน` : `${t(`crops.${f.crop.type}`)} · ${left}d left`);
      }
    }
  }

  onObject(o: { type: string; npc?: string; idx?: number; x?: number; y?: number }): void {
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
      case 'decobox': this.h.ui.toast(isThai() ? 'เฟอร์นิเจอร์ในบ้านจัดวางไว้เรียบร้อยแล้ว' : 'House furniture is neatly arranged'); return;
      case 'granary': this.h.panels.npcModals.openGranary(); return;
      case 'barnSite': this.h.panels.npcModals.openBarnSite(); return;
      case 'pier': this.h.activity.openPierModal(); return;
      case 'hayBox': this.h.ui.toast(`${isThai() ? 'หญ้าแห้งในยุ้ง' : 'Hay silo'}: ${s.ranch.hay}`); return;
      case 'petBowl': {
        const th = isThai();
        const curTool = tools[toolIdx] ?? 'hand';
        const targets: PetKind[] = (['dog', 'cat'] as PetKind[]).filter(k => petOwned(s, k));
        if (!targets.length) {
          this.h.ui.toast(th ? 'ยังไม่ได้รับเลี้ยงสัตว์เลี้ยง' : 'You do not own a pet yet', 'bad');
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
          this.h.ui.toast(
            th ? `เติมชามอาหารให้ ${fedNames.join(', ')} แล้ว! ♥` : `Filled bowl for ${fedNames.join(', ')}! ♥`,
            'good',
            itemIconSrc('food_pet')
          );
          this.h.after(true);
        } else if (starredFood) {
          this.h.audio.sfx('error');
          this.h.ui.toast(t('starred_blocked'), 'bad');
        } else if (missingFood) {
          this.h.audio.sfx('error');
          this.h.ui.toast(
            th ? 'ไม่มีอาหารสัตว์เลี้ยงในกระเป๋า (ซื้อได้ที่คลินิกหมอแพร)' : "No pet food in bag (buy at Dr. Prae's Clinic)",
            'bad'
          );
        } else {
          this.h.ui.toast(
            th ? 'ชามอาหารเต็มแล้ว น้องกินครบทุกตัววันนี้ ♥' : 'All pets are already fed today ♥'
          );
        }
        return;
      }
      case 'siamsi': this.h.panels.npcModals.openSiamsi(); return;
      case 'phosopShrine': this.h.panels.openNpc('phosop'); return;
      case 'arena': this.h.activity.openArenaHub(); return;
      case 'signField': this.h.ui.toast(isThai() ? 'แปลงผัก 10×10 · ใช้จอบ/บัว/เมล็ด เพื่อปลูกผัก' : '10×10 Crop Field · Use Hoe/Can/Seeds'); return;
      case 'signOrchard': this.h.ui.toast(isThai() ? 'สวนผลไม้ (6 หลุม) · ซื้อต้นกล้าที่ร้านยายภามาปลูกเก็บผลซ้ำได้' : 'Fruit Orchard (6 plots) · Buy saplings at Grandma Pha’s shop'); return;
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
          name: isThai() ? 'ป้ายประกาศหมู่บ้าน' : 'Village Notice',
          portrait: itemIconSrc('icon_festival') || itemIconSrc('board_calendar') || '',
        });
        return;
      }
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
          this.h.ui.toast(
            r.ok ? `${isThai() ? 'กวาดแล้ว' : 'Cleaned'} ${s.coop.clean}%` : t('already_clean'),
            r.ok ? 'good' : '',
            itemIconSrc('broom') || undefined
          );
        } else {
          scene.playToolAnim('feed');
          const n = fillTrough(s);
          this.h.audio.sfx(n ? 'action' : 'error');
          this.h.ui.toast(
            n ? `${isThai() ? 'เติมอาหาร' : 'Filled'} +${n}` : (isThai() ? 'รางเต็ม/อาหารหมด' : 'Full or no feed'),
            n ? 'good' : '',
            n ? itemIconSrc('feed') : undefined
          );
        }
        this.h.after(true);
        return;
      }
      case 'nest': {
        const n = collectNest(s);
        if (n) { this.h.audio.sfx('egg'); this.h.ui.toast(`${isThai() ? 'เก็บไข่' : 'Eggs'} +${n}`, 'good', itemIconSrc('egg:native|C|0')); }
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
        this.h.ui.toast(n ? `${isThai() ? 'เติมหญ้าแห้ง' : 'Added hay'} +${n}` : (isThai() ? 'รางเต็ม/หญ้าหมด' : 'Full or no hay'), n ? 'good' : '', n ? itemIconSrc('hay') : undefined);
        this.h.after(true);
        return;
      }
      case 'barnSign': this.h.activity.openRanch(); return;
      case 'coopSign': this.h.ui.toast(isThai() ? `เล้าไก่ · สะอาด ${s.coop.clean}% · ถังอาหาร ${totalFeed(s)} · ราง ${s.coop.trough}` : `Coop · Clean ${s.coop.clean}% · Feed ${totalFeed(s)} · Trough ${s.coop.trough}`); return;
      case 'orchard':
        this.h.panels.house.openOrchard(o.idx ?? 0);
        return;
      case 'pasture': {
        if (o.x === undefined || o.y === undefined) return;
        const r = tools[toolIdx] === 'seed' ? plantGrass(s, o.x, o.y) : cutGrass(s, o.x, o.y);
        if (r.ok) { this.h.audio.sfx('till'); this.h.after(true); }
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
    if (!s) return;
    const ready = readyMachineItems(s, kind);
    if (!ready.length) {
      this.h.activity.openMachine(kind);
      return;
    }
    const th = isThai();
    const res = collectMachine(s, kind);
    if (res.collected.length > 0) {
      this.h.audio.sfx('egg');
      const counts = new Map<string, number>();
      for (const k of res.collected) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (const [k, n] of counts) {
        this.h.ui.toast(`${itemName(k)} +${n}`, 'good', itemIconSrc(k));
      }
    }
    if (res.bagFull) {
      this.h.audio.sfx('error');
      this.h.ui.toast(
        res.collected.length > 0
          ? (th ? 'กระเป๋าเต็ม! ที่เหลือยังอยู่บนเครื่อง' : 'Bag full! Remaining items stay on machine')
          : (th ? 'กระเป๋าเต็ม! เคลียร์ช่องก่อนเก็บของจากเครื่อง' : 'Bag full! Clear space to collect'),
        'bad',
      );
    }
    this.h.after(true);
  }
}
