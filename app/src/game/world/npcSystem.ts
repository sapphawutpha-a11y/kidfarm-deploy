/* Schedule-based NPC Manager with BFS Pathing (Phase 5.0).
 * Fixes Phase 4.36:
 *   #19 Smith shifted clear of wooden stool
 *   L1  Courier side idle uses standing pose (p_courier_2_0) rather than walking stride
 *   L4  Fisher WORK_OFF behind hut counter
 *   L5  Vet nudged down below ceiling beam */
import type Phaser from 'phaser';
import { CARP_JOBS, getVillageGathering, NPC_HOURS, NPC_IDS, NPCS, todayFestival, weekdayOf, type AllNpcId, type GameState } from '../../core';
import { addImg, applyTex, hasFrame, WALK_FRAMES } from '../../assets';
import { SHOP_LAYOUT_STD, SHOP_NPC_ROOM } from './interiors';
import { findPath, roomAt, TS, type WorldMap } from './map';

const NPC_SPEED = 42;
const INV_SCALE = 0.29; // (1 / ART_SCALE=4) * 1.16

/** Deprecated per-shop hack map — kept empty for API compatibility.
 * All 8 shopkeepers now stand behind their counters via SHOP_LAYOUT_STD in interiors.ts. */
export const WORK_OFF: Partial<Record<AllNpcId, readonly [number, number]>> = {};

/**
 * Returns true if an outdoor tile is safe for an NPC leisure stroll.
 * Explicitly excludes building doorway tiles (`map.doors`) so strolling NPCs
 * never walk into or hover inside closed shop entrances (Phase 5.11).
 */
export function isValidOutdoorStrollTile(map: WorldMap, sx: number, sy: number): boolean {
  if (sx < 2 || sx > 77 || sy < 2 || sy > 33) return false;
  if (map.solid[sy]?.[sx] || map.water[sy]?.[sx]) return false;
  if (roomAt(map, sx, sy) !== 'out') return false;
  if (map.doors[`${sx},${sy}`]) return false;
  return true;
}

/** Inverse lookup from shop room ID to its owning shopkeeper NPC ID (Phase 5.12). */
export const ROOM_SHOPKEEPER: Record<string, AllNpcId> = Object.fromEntries(
  Object.entries(SHOP_NPC_ROOM).map(([npcId, room]) => [room, npcId as AllNpcId])
);

/**
 * Finds the outdoor doorway tile (`y < 40`) in `map.doors` leading into `room`.
 * Used so outdoor NPCs physically walk to their shop door at opening time instead of warping.
 */
export function findShopDoorTile(map: WorldMap, room: string): [number, number] | null {
  for (const [key, door] of Object.entries(map.doors)) {
    if (door.room !== room) continue;
    const [x, y] = key.split(',').map(Number);
    if (y < 40) return [x, y];
  }
  return null;
}

export interface NpcTarget {
  spot: [number, number];
  phase: 'work' | 'leisure' | 'sleep' | 'home';
  hidden?: boolean;
  onSite?: boolean;
}

function parseHour(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) + (m || 0) / 60;
}

export function computeNpcTarget(id: AllNpcId, s: GameState, map: WorldMap): NpcTarget {
  const min = ((s.time.min % 1440) + 1440) % 1440;
  const h = min / 60;
  const wd = weekdayOf(s.time.day);
  const asleep = min >= 21 * 60 || min < 6 * 60;
  const storm = s.weather.today === 'rain' || s.weather.today === 'storm';

  // v6.7.0: On official Village Festival/Contest days (08:00-19:00, fair weather),
  // ALL 8 villagers gather around the central Village Plaza contest stage!
  if (!asleep && !storm && h >= 8 && h < 19 && todayFestival(s)) {
    const festSpots: Partial<Record<AllNpcId, [number, number]>> = {
      pha:       [43, 10],
      rancher:   [46, 10],
      cook:      [42, 12],
      vet:       [44, 12],
      smith:     [46, 12],
      carpenter: [43, 13],
      teller:    [45, 13],
      fisher:    [47, 11],
    };
    const fs = festSpots[id];
    if (fs) return { spot: fs, phase: 'leisure' };
  }

  const gathering = !asleep && !storm ? getVillageGathering(s) : null;
  if (gathering === 'friday_supper') {
    const fridaySpots: Partial<Record<AllNpcId, [number, number]>> = {
      cook: [38, 18],
      pha: [37, 19],
      vet: [39, 19],
      carpenter: [40, 19],
      smith: [36, 19],
    };
    const gs = fridaySpots[id];
    if (gs) return { spot: gs, phase: 'leisure' };
  }
  if (gathering === 'sunday_plaza') {
    const sundaySpots: Partial<Record<AllNpcId, [number, number]>> = {
      pha: [41, 12],
      cook: [43, 12],
      vet: [40, 12],
      rancher: [44, 12],
      carpenter: [42, 13],
    };
    const gs = sundaySpots[id];
    if (gs) return { spot: gs, phase: 'leisure' };
  }

  if (id === 'pha') {
    if (asleep) return { spot: map.spots.pha_home ?? map.spots.pha_work, phase: 'sleep' };
    if (h >= 8 && h < 18) return { spot: map.spots.pha_work, phase: 'work' };
    if (storm) return { spot: map.spots.pha_home ?? map.spots.pha_work, phase: 'home' };
    return { spot: map.spots.pha_leisure, phase: 'leisure' };
  }
  if (id === 'courier') {
    const home = map.spots.courier_home ?? [33, 11];
    const door = map.spots.courier_work ?? [5, 6];
    const [openStr, closeStr] = NPC_HOURS.courier ?? ['08:00', '17:00'];
    // Sheltered during rain/storm so nobody stands outdoors in the rain
    if (storm) return { spot: home, phase: 'home', hidden: true };
    const deliveryDuty = !!s.p45.courierToday && h >= 9 && h < 10;
    if (deliveryDuty) return { spot: door, phase: 'work', hidden: false };
    // Appears at village gate ONLY on Wednesdays (wd === 2) 08:00–17:00 in fair weather
    if (!asleep && wd === 2 && h >= parseHour(openStr) && h < parseHour(closeStr)) {
      return { spot: home, phase: 'leisure', hidden: false };
    }
    return { spot: home, phase: 'sleep', hidden: true };
  }
  if (id === 'phosop') {
    return { spot: map.spots.phosop_work, phase: 'work' };
  }

  const d = NPCS[id];
  const leisure = storm ? null : map.spots[d.leisure];
  const home = s.spouse === id ? map.spots.spouse_home : map.spots[d.home];
  const [openStr, closeStr] = NPC_HOURS[id] ?? ['09:00', '17:00'];
  if (asleep) return { spot: home, phase: 'sleep' };
  if (wd !== d.holiday && h >= parseHour(openStr) && h < parseHour(closeStr)) {
    if (id === 'carpenter' && !storm && s.p43.job && CARP_JOBS[s.p43.job.id]) {
      return { spot: [...CARP_JOBS[s.p43.job.id].site] as [number, number], phase: 'work', onSite: true };
    }
    return { spot: map.spots[d.work], phase: 'work' };
  }
  return { spot: leisure ?? home, phase: leisure ? 'leisure' : 'home' };
}

export interface NpcActor {
  id: AllNpcId;
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  zzz: Phaser.GameObjects.Text;
  tx: number;
  ty: number;
  path: Array<[number, number]>;
  goal: string;
  phase: 'work' | 'leisure' | 'sleep' | 'home';
  hidden: boolean;
  dir: number;
  anim: number;
  bobPh: number;
  idleTimer: number;
  hopBoost: number;
  talkLock: number;
  strollWait: number;
  /** Indoor work spot waiting for this NPC to finish walking to their shop door (Phase 5.12). */
  pendingIndoorSpot: [number, number] | null;
}

export class NpcManager {
  public list: NpcActor[] = [];

  constructor(
    private scene: Phaser.Scene,
    private map: WorldMap,
    private getCurrentRoom: () => string,
    private getRoomPlayerScale: () => number = () => 1
  ) {
    const ids: AllNpcId[] = ['pha', ...NPC_IDS];
    ids.forEach((id, idx) => {
      const shadow = scene.add.ellipse(0, 0, 12, 4.2, 0x241936, 0.28);
      const texKey = hasFrame(scene, `p_${id}_0_0`) ? `p_${id}_0_0` : 'p_f_0_0';
      const img = addImg(scene, 0, 0, texKey).setOrigin(0.5, 1).setScale(INV_SCALE);
      const zzz = scene.add
        .text(0, 0, 'Zzz', {
          fontFamily: 'Mitr, sans-serif',
          fontSize: '6px',
          color: '#fff8ee',
          backgroundColor: 'rgba(52,38,74,0.8)',
          padding: { x: 3, y: 1 },
          resolution: 4,
        })
        .setOrigin(0.5, 1)
        .setDepth(145000)
        .setVisible(false);
      this.list.push({
        id, img, shadow, zzz, tx: 0, ty: 0, path: [], goal: '', phase: 'home', hidden: false,
        dir: 0, anim: 0, bobPh: idx * 1.17, idleTimer: 1.8 + (idx % 4) * 0.9, hopBoost: 0, talkLock: 0, strollWait: 2 + idx * 0.7,
        pendingIndoorSpot: null,
      });
    });
  }

  /**
   * Returns true if the shopkeeper for `room` is physically inside the shop on duty
   * (not still commuting along the village road). Non-shop rooms always return true.
   */
  isShopkeeperOnDuty(room: string): boolean {
    const ownerId = ROOM_SHOPKEEPER[room];
    if (!ownerId) return true;
    const n = this.list.find(x => x.id === ownerId);
    if (!n) return true;
    return n.phase === 'work' && !n.hidden && !n.pendingIndoorSpot && roomAt(this.map, n.tx, n.ty) === room;
  }

  /** Returns canonical behind-counter world position when NPC is on duty inside their own shop. */
  private shopCounterPos(n: NpcActor): [number, number] | null {
    if (n.phase !== 'work' || n.path.length) return null;
    const shopRoom = SHOP_NPC_ROOM[n.id];
    if (!shopRoom) return null;
    if (roomAt(this.map, n.tx, n.ty) !== shopRoom) return null;
    const info = this.map.interiors[shopRoom];
    if (!info) return null;
    return [
      (info.x0 + info.w * SHOP_LAYOUT_STD.npcStandRelX) * TS,
      (info.y0 + info.h * SHOP_LAYOUT_STD.npcFeetRelY) * TS,
    ];
  }

  reset(s: GameState): void {
    const pRoom = this.getCurrentRoom();
    for (const n of this.list) {
      const tg = computeNpcTarget(n.id, s, this.map);
      n.tx = tg.spot[0];
      n.ty = tg.spot[1];
      n.goal = tg.spot.join(',');
      n.path = [];
      n.pendingIndoorSpot = null;
      n.phase = tg.phase;
      n.hidden = !!tg.hidden;
      n.dir = 0;
      n.img.flipX = false;
      n.img.angle = 0;
      n.img.setOrigin(0.5, 1).setScale(INV_SCALE);
      const cp = this.shopCounterPos(n);
      if (cp) {
        n.img.setPosition(cp[0], cp[1]);
      } else {
        n.img.setPosition(n.tx * TS + 8, n.ty * TS + 14);
      }
      n.shadow.setPosition(n.img.x, n.img.y - 1).setVisible(!n.hidden && !cp).setDepth(n.img.y - 2);
      n.zzz.setPosition(n.img.x + 6, n.img.y - 26).setVisible(n.phase === 'sleep' && roomAt(this.map, n.tx, n.ty) === pRoom);
    }
  }

  facePoint(id: AllNpcId, px: number, py: number): void {
    const n = this.list.find(x => x.id === id);
    if (!n) return;
    const dx = px - n.img.x;
    const dy = py - n.img.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      n.dir = 2;
      n.img.flipX = dx < 0;
    } else {
      n.dir = dy < 0 ? 1 : 0;
      n.img.flipX = false;
    }
    n.hopBoost = 1.0;
    n.talkLock = 4.5;
    const tk = this.idleTexture(n);
    applyTex(this.scene, n.img, tk);
  }

  /** Always use normalized 72x96 p_<id>_<dir>_0 canvas (prevents 1.67x giant raw courier sprite). */
  private idleTexture(n: NpcActor): string {
    return `p_${n.id}_${n.dir}_0`;
  }

  update(dt: number, s: GameState, nowMs: number): void {
    const nowSec = nowMs / 1000;
    const pRoom = this.getCurrentRoom();
    for (const n of this.list) {
      const tg = computeNpcTarget(n.id, s, this.map);
      const g = tg.spot.join(',');
      if (tg.hidden && !n.hidden) {
        n.path = [];
        n.pendingIndoorSpot = null;
        n.phase = tg.phase;
        n.hidden = true;
      }
      if (g !== n.goal || n.phase !== tg.phase) {
        n.goal = g;
        n.phase = tg.phase;
        n.hidden = !!tg.hidden;
        n.strollWait = 3.5;
        // Phase 5.12: Outdoor shopkeepers physically walk to their shop doorway at opening time
        // instead of warping away; players cannot enter until the shopkeeper arrives inside.
        n.pendingIndoorSpot = null;
        const curRoom = roomAt(this.map, n.tx, n.ty);
        const dstRoom = roomAt(this.map, tg.spot[0], tg.spot[1]);
        const commuteToShopDoor = tg.phase === 'work' && dstRoom !== 'out' && curRoom === 'out';
        const snapIndoorWork = tg.phase === 'work' && dstRoom !== 'out' && curRoom !== 'out' && curRoom !== dstRoom;
        if (tg.phase === 'sleep' || snapIndoorWork) {
          n.path = [];
          n.tx = tg.spot[0];
          n.ty = tg.spot[1];
          const cp = this.shopCounterPos(n);
          n.img.setPosition(cp ? cp[0] : n.tx * TS + 8, cp ? cp[1] : n.ty * TS + 14);
        } else if (commuteToShopDoor) {
          const doorTile = findShopDoorTile(this.map, dstRoom);
          const doorPath = doorTile ? findPath(this.map, [n.tx, n.ty], doorTile) : null;
          if (doorTile && (doorPath || (n.tx === doorTile[0] && n.ty === doorTile[1]))) {
            n.path = doorPath ?? [];
            n.pendingIndoorSpot = [tg.spot[0], tg.spot[1]];
          } else {
            // Unreachable fallback so an NPC can never get permanently stuck
            n.path = [];
            n.tx = tg.spot[0];
            n.ty = tg.spot[1];
            const cp = this.shopCounterPos(n);
            n.img.setPosition(cp ? cp[0] : n.tx * TS + 8, cp ? cp[1] : n.ty * TS + 14);
          }
        } else {
          n.path = findPath(this.map, [n.tx, n.ty], tg.spot) ?? [];
          if (!n.path.length) {
            n.tx = tg.spot[0];
            n.ty = tg.spot[1];
            const cp = this.shopCounterPos(n);
            n.img.setPosition(cp ? cp[0] : n.tx * TS + 8, cp ? cp[1] : n.ty * TS + 14);
          }
        }
      } else if (n.phase === 'leisure' && !n.path.length && tg.phase === 'leisure') {
        n.strollWait -= dt;
        if (n.strollWait <= 0) {
          n.strollWait = 4.2 + Math.random() * 4.5;
          const sx = tg.spot[0] + Math.floor(Math.random() * 5) - 2;
          const sy = tg.spot[1] + Math.floor(Math.random() * 5) - 2;
          if (isValidOutdoorStrollTile(this.map, sx, sy)) {
            const sp = findPath(this.map, [n.tx, n.ty], [sx, sy]);
            if (sp && sp.length <= 8) n.path = sp;
          }
        }
      }

      let moving = false;
      if (n.path.length && dt > 0) {
        const [nx, ny] = n.path[0];
        const px = nx * TS + 8;
        const py = ny * TS + 14;
        if (Math.abs(nx - n.tx) + Math.abs(ny - n.ty) > 1) {
          n.img.setPosition(px, py);
          n.tx = nx;
          n.ty = ny;
          n.path.shift();
        } else {
          const dx = px - n.img.x;
          const dy = py - n.img.y;
          const dist = Math.hypot(dx, dy);
          const step = NPC_SPEED * dt;
          if (dist <= step) {
            n.img.setPosition(px, py);
            n.tx = nx;
            n.ty = ny;
            n.path.shift();
            moving = n.path.length > 0;
          } else {
            n.img.x += (dx / dist) * step;
            n.img.y += (dy / dist) * step;
            moving = true;
            if (Math.abs(dx) > Math.abs(dy)) { n.dir = 2; n.img.flipX = dx < 0; }
            else { n.dir = dy < 0 ? 1 : 0; n.img.flipX = false; }
          }
        }
      }
      let behindCounter = false;
      if (!n.path.length) {
        if (n.pendingIndoorSpot) {
          n.tx = n.pendingIndoorSpot[0];
          n.ty = n.pendingIndoorSpot[1];
          n.pendingIndoorSpot = null;
        }
        n.hidden = !!tg.hidden;
        const cp = this.shopCounterPos(n);
        if (cp) {
          behindCounter = true;
          n.img.setPosition(cp[0], cp[1]);
        }
      }
      if (n.talkLock > 0) n.talkLock = Math.max(0, n.talkLock - dt);
      if (n.hopBoost > 0) n.hopBoost = Math.max(0, n.hopBoost - dt * 3.4);

      let frame = 0;
      let hop = 0;
      const inHouse = pRoom === 'house' && roomAt(this.map, n.tx, n.ty) === 'house';
      const nMul = inHouse ? this.getRoomPlayerScale() : 1;
      if (moving) {
        n.anim += dt * 5.2;
        frame = 1 + (Math.floor(n.anim) % Math.max(1, WALK_FRAMES - 1));
        n.img.setScale(INV_SCALE * nMul, INV_SCALE * nMul).setOrigin(0.5, 1);
        n.img.angle = 0;
      } else {
        n.anim = 0;
        if (behindCounter && n.talkLock <= 0) {
          n.dir = 0;
          n.img.flipX = false;
        } else {
          n.idleTimer -= dt;
          if (n.idleTimer <= 0 && n.talkLock <= 0 && !n.hidden) {
            n.idleTimer = 2.8 + Math.random() * 3.2;
            const r = Math.random();
            if (r < 0.4) { n.dir = 0; n.img.flipX = false; }
            else if (r < 0.65) { n.dir = 2; n.img.flipX = false; }
            else if (r < 0.9) { n.dir = 2; n.img.flipX = true; }
            else { n.dir = 1; n.img.flipX = false; }
          }
        }
        const breath = Math.sin(nowSec * 2.8 + n.bobPh);
        const sway = Math.sin(nowSec * 1.4 + n.bobPh);
        const greetArc = Math.sin(n.hopBoost * Math.PI);
        hop = greetArc * 0.22;
        n.img.setScale(
          INV_SCALE * nMul * (1 - breath * 0.014 - greetArc * 0.02),
          INV_SCALE * nMul * (1 + breath * 0.018 + greetArc * 0.028)
        );
        n.img.setOrigin(0.5, 1 + greetArc * 0.03);
        n.img.angle = sway * 0.65;
      }

      const tk = moving ? `p_${n.id}_${n.dir}_${frame}` : this.idleTexture(n);
      applyTex(this.scene, n.img, tk);
      const npcRoom = roomAt(this.map, n.tx, n.ty);
      const hideSleepOut = n.phase === 'sleep' && npcRoom === 'out';
      const vis = !n.hidden && !hideSleepOut;
      n.img.setVisible(vis).setDepth(n.img.y);
      n.shadow.setPosition(n.img.x, n.img.y - 1).setVisible(vis && !behindCounter).setDepth(n.img.y - 1);
      n.shadow.setScale(1.12 - hop * 0.08, 1.12 - hop * 0.06);
      const sleeping = n.phase === 'sleep' && vis && npcRoom === pRoom;
      n.zzz.setVisible(sleeping);
      if (sleeping) n.zzz.setPosition(n.img.x + 6, n.img.y - 26 + Math.sin(nowSec * 2.2 + n.bobPh) * 1.5);
    }

    // Gentle pairwise separation for outdoor strolling NPCs so two villagers never stack on top of each other
    const freeNpcs = this.list.filter(
      n => !n.hidden && !n.path.length && !this.shopCounterPos(n) && roomAt(this.map, n.tx, n.ty) === 'out'
    );
    for (let i = 0; i < freeNpcs.length; i++) {
      for (let j = i + 1; j < freeNpcs.length; j++) {
        const a = freeNpcs[i];
        const b = freeNpcs[j];
        const dx = b.img.x - a.img.x;
        const dy = b.img.y - a.img.y;
        const d = Math.hypot(dx, dy);
        if (d < 15) {
          const nx = d > 0.1 ? dx / d : 1;
          const ny = d > 0.1 ? dy / d : 0;
          const push = (15 - d) * Math.min(1, dt * 6) * 0.5;
          const ax = a.img.x - nx * push;
          const ay = a.img.y - ny * push;
          const bx = b.img.x + nx * push;
          const by = b.img.y + ny * push;
          const atx = Math.floor(ax / TS);
          const aty = Math.floor((ay - 2) / TS);
          const btx = Math.floor(bx / TS);
          const bty = Math.floor((by - 2) / TS);
          if (!this.map.solid[aty]?.[atx] && !this.map.water[aty]?.[atx]) {
            a.img.x = ax;
            a.img.y = ay;
            a.shadow.setPosition(ax, ay - 1);
          }
          if (!this.map.solid[bty]?.[btx] && !this.map.water[bty]?.[btx]) {
            b.img.x = bx;
            b.img.y = by;
            b.shadow.setPosition(bx, by - 1);
          }
        }
      }
    }
  }

  atWork(id: AllNpcId): boolean {
    const n = this.list.find(x => x.id === id);
    if (!n || n.hidden) return false;
    return n.phase === 'work' && !n.path.length;
  }

  at(px: number, py: number): NpcActor | null {
    const room = this.getCurrentRoom();
    let best: NpcActor | null = null;
    let bd = 22;
    for (const n of this.list) {
      if (n.hidden) continue;
      if (roomAt(this.map, Math.floor(n.img.x / TS), Math.floor((n.img.y - 2) / TS)) !== room) continue;
      const d = Math.hypot(n.img.x - px, n.img.y - 6 - py);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
}
