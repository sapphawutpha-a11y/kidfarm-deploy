/* Rice Spirit Squad Manager (Phase 5.0).
 * Fixes Phase 4.36 Bug #20: solidAt() checks map.water; leash-teleport ALWAYS uses nearestWalkable();
 * work/carry modes enable collision with an unstuck fallback timer so spirits never walk or warp onto water. */
import type Phaser from 'phaser';
import { addImg, applyTex, getFrameSize, hasFrame } from '../../assets';
import {
  BALANCE,
  SPIRIT_TYPES,
  SPIRITS,
  collectNest,
  getField,
  harvest,
  inQuarrel,
  spiritCanWork,
  spiritSpeedMult,
  spiritSwimCatch,
  spiritTrough,
  spiritWork,
  totalFeed,
  spiritXP,
  type GameState,
  type Spirit,
  type SpiritType,
} from '../../core';
import { itemName, t, tList } from '../../i18n';
import { isWater, nearestWalkable, roomAt, TS, type WorldMap } from './map';

const FOLLOW_SPEED = 95;
const WORK_SPEED = 60;
const THROW_RANGE = 6 * TS;
const WHISTLE_R = 6 * TS;
export const SPIRIT_WHISTLE_RANGE = WHISTLE_R;
const TASK_R = 3;
const INV_SCALE = 0.25;

interface WildVis {
  img: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Ellipse;
  bubble: Phaser.GameObjects.Ellipse;
  favIcon: Phaser.GameObjects.Image | null;
  baseY: number;
  ph: number;
}

interface SpiritEnt {
  id: number;
  img: Phaser.GameObjects.Image;
  mode: 'home' | 'follow' | 'fly' | 'idle' | 'work' | 'carry' | 'swim';
  task: { kind: string; x: number; y: number } | null;
  timer: number;
  swimTimer: number;
  stuckTimer: number;
  wetCooldown: number;
  anchor: [number, number] | null;
  anim: number;
  moving: boolean;
  lastX: number;
  lastY: number;
  flyTween?: Phaser.Tweens.Tween | null;
}

export class SpiritSystem {
  public ents = new Map<number, SpiritEnt>();
  public selType: SpiritType = 'hom';
  public selId: number | null = null;
  private whistleFx: Phaser.GameObjects.Arc;
  private wildSprites = new Map<number, WildVis>();

  constructor(
    private scene: Phaser.Scene,
    private map: WorldMap,
    private solidAt: (px: number, py: number) => boolean,
    private onToast: (msg: string, kind?: '' | 'good' | 'bad') => void,
    private onSfx: (name: string) => void,
    private onDirty: () => void,
    private onSpiritClick?: (id: number) => void
  ) {
    this.whistleFx = scene.add.circle(0, 0, 10).setStrokeStyle(2, 0xffffff, 0.9).setDepth(150000).setVisible(false);
  }

  private scaleForTex(texKey: string, stage = 0): number {
    const baseH = stage >= 2 ? 19 : stage === 1 ? 17.5 : 16;
    const targetH = texKey.endsWith('__swim') ? baseH * 0.85 : baseH;
    const sz = getFrameSize(this.scene, texKey);
    if (sz && sz.height > 0) return targetH / sz.height;
    return INV_SCALE;
  }

  private homePoint(id: number): [number, number] {
    const a = this.map.areas.spiritHome;
    const cols = Math.max(2, a.x1 - a.x0 + 1);
    const i = Math.abs(id * 3) % (cols * 2);
    const col = i % cols;
    const row = Math.floor(i / cols);
    return [(a.x0 + col * 1.35) * TS + 8, (a.y0 + row * 1.35) * TS + 14];
  }

  sync(s: GameState): void {
    const ids = new Set(s.spirits.map(x => x.id));
    if (this.selId !== null && !ids.has(this.selId)) this.selId = null;
    for (const [id, e] of this.ents) {
      if (!ids.has(id)) {
        e.flyTween?.stop();
        e.img.destroy();
        this.ents.delete(id);
      }
    }
    for (const sp of s.spirits) {
      if (this.ents.has(sp.id)) continue;
      const [hx, hy] = this.homePoint(sp.id);
      const tk = `sp_${sp.type}_${sp.stage}_0`;
      const useKey = hasFrame(this.scene, tk) ? tk : hasFrame(this.scene, `sp_${sp.type}_walk_0`) ? `sp_${sp.type}_walk_0` : `sp_${sp.type}`;
      const img = addImg(this.scene, hx, hy, useKey).setOrigin(0.5, 1).setScale(this.scaleForTex(useKey, sp.stage));
      if (this.onSpiritClick) {
        const spId = sp.id;
        img.setInteractive({ useHandCursor: true });
        img.on('pointerdown', (_ptr: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
          ev?.stopPropagation?.();
          this.onSpiritClick?.(spId);
        });
      }
      this.ents.set(sp.id, {
        id: sp.id, img, mode: 'home', task: null, timer: 0, swimTimer: 18, stuckTimer: 0, wetCooldown: 0,
        anchor: null, anim: Math.random() * 3, moving: false, lastX: hx, lastY: hy,
      });
    }
    const wIds = new Set(s.wild.map(w => w.id));
    for (const [id, v] of this.wildSprites) {
      if (!wIds.has(id)) {
        v.img.destroy();
        v.glow.destroy();
        v.bubble.destroy();
        v.favIcon?.destroy();
        this.wildSprites.delete(id);
      }
    }
    const resolveFavTex = (fav: string): string => {
      const candidates =
        fav === 'egg'
          ? ['eggC', 'i_egg_C']
          : fav === 'ore'
            ? ['i_ore_copper', 'i_ore_gold', 'i_stone']
            : fav === 'fish'
              ? ['i_fish_taphian', 'i_fish_nil', 'i_fish_duk']
              : fav === 'dish'
                ? ['i_dish_khao_khai_jiao', 'i_dish_khao_pan', 'i_rice']
                : [fav, `i_${fav}`, `${fav}_2`, `crop_${fav}_2`];
      for (const k of candidates) {
        if (hasFrame(this.scene, k)) return k;
      }
      return hasFrame(this.scene, 'i_rice') ? 'i_rice' : '';
    };
    for (const w of s.wild) {
      const existing = this.wildSprites.get(w.id);
      if (existing) {
        if (!existing.favIcon) {
          const fk = resolveFavTex(w.fav);
          if (fk) {
            existing.favIcon = addImg(this.scene, existing.bubble.x, existing.bubble.y, fk).setDisplaySize(10, 10).setDepth(existing.bubble.depth + 1);
          }
        }
        continue;
      }
      const [tx, ty] = this.map.wildSpots[w.spot % this.map.wildSpots.length];
      const wx = tx * TS + 8;
      const wy = ty * TS + 14;
      const glow = this.scene.add.ellipse(wx, wy - 1, 16, 7, 0xfff0a0, 0.36).setDepth(wy - 2);
      const wKey = hasFrame(this.scene, `sp_${w.type}_walk_0`) ? `sp_${w.type}_walk_0` : `sp_${w.type}`;
      const img = addImg(this.scene, wx, wy, wKey).setOrigin(0.5, 1).setScale(this.scaleForTex(wKey, 0)).setDepth(wy);
      const bubble = this.scene.add.ellipse(wx, wy - 24, 15, 13, 0xffffff, 0.92).setStrokeStyle(1, 0x6b4d2e, 0.65).setDepth(wy + 1);
      const favKey = resolveFavTex(w.fav);
      const favIcon = favKey ? addImg(this.scene, wx, wy - 24, favKey).setDisplaySize(10, 10).setDepth(wy + 2) : null;
      this.wildSprites.set(w.id, { img, glow, bubble, favIcon, baseY: wy, ph: w.id * 1.1 });
    }
  }

  /** Relocate a spirit when player changes its job in Status panel. */
  moveForJob(id: number, job: 'none' | 'water' | 'fish'): void {
    const e = this.ents.get(id);
    if (!e) return;
    e.flyTween?.stop();
    e.task = null;
    if (job === 'fish') {
      e.img.setPosition((14 + (id % 4)) * TS + 8, 14.5 * TS);
      e.mode = 'swim';
      e.swimTimer = 18;
    } else if (job === 'water') {
      const [hx, hy] = this.homePoint(id);
      e.img.setPosition(hx, hy);
      e.anchor = [Math.floor(hx / TS), Math.floor(hy / TS)];
      e.mode = 'idle';
      e.timer = 0.2;
    } else {
      e.mode = 'follow';
    }
  }

  berryFollowing(s: GameState): boolean {
    return this.followers(s, 'berry').length > 0;
  }

  recallFromRoom(room: string): void {
    for (const e of this.ents.values()) {
      if (roomAt(this.map, Math.floor(e.img.x / TS), Math.floor((e.img.y - 2) / TS)) === room) {
        const [hx, hy] = this.homePoint(e.id);
        e.flyTween?.stop();
        e.img.setPosition(hx, hy).setAngle(0);
        e.mode = 'home';
        e.task = null;
      }
    }
  }

  at(px: number, py: number, room: string): SpiritEnt | null {
    let best: SpiritEnt | null = null;
    let bd = 22;
    for (const e of this.ents.values()) {
      if (e.mode === 'fly') continue;
      if (roomAt(this.map, Math.floor(e.img.x / TS), Math.floor((e.img.y - 2) / TS)) !== room) continue;
      const d = Math.hypot(e.img.x - px, e.img.y - 6 - py);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  getWildPositions(): Array<{ x: number; y: number }> {
    return [...this.wildSprites.values()].map(v => ({ x: v.img.x, y: v.baseY }));
  }

  allHome(): void {
    for (const e of this.ents.values()) {
      const [hx, hy] = this.homePoint(e.id);
      e.flyTween?.stop();
      e.flyTween = null;
      e.img.setPosition(hx, hy).setAngle(0);
      e.mode = 'home';
      e.task = null;
      e.stuckTimer = 0;
    }
  }

  private spOf(s: GameState, id: number): Spirit | undefined {
    return s.spirits.find(x => x.id === id);
  }

  followers(s: GameState, type?: SpiritType): SpiritEnt[] {
    const order = s.p45.spiritOrder ?? [];
    const rank = new Map(order.map((id, i) => [id, i]));
    return [...this.ents.values()]
      .filter(e => e.mode === 'follow' && (!type || this.spOf(s, e.id)?.type === type))
      .sort((a, b) => (rank.get(a.id) ?? a.id) - (rank.get(b.id) ?? b.id));
  }

  counts(s: GameState): { selType: SpiritType; counts: Record<string, { f: number; all: number }> } {
    const out: Record<string, { f: number; all: number }> = {};
    for (const ty of SPIRIT_TYPES) out[ty] = { f: 0, all: 0 };
    for (const e of this.ents.values()) {
      const sp = this.spOf(s, e.id);
      if (!sp || !out[sp.type]) continue;
      out[sp.type].all++;
      if (e.mode === 'follow') out[sp.type].f++;
    }
    return { selType: this.selType, counts: out };
  }

  cycleType(s: GameState): SpiritType {
    const c = this.counts(s).counts;
    const i = SPIRIT_TYPES.indexOf(this.selType);
    for (let k = 1; k <= SPIRIT_TYPES.length; k++) {
      const ty = SPIRIT_TYPES[(i + k) % SPIRIT_TYPES.length];
      if (c[ty].f > 0) { this.selType = ty; return ty; }
    }
    this.selType = SPIRIT_TYPES[(i + 1) % SPIRIT_TYPES.length];
    return this.selType;
  }

  selectById(s: GameState, id: number): void {
    const sp = this.spOf(s, id);
    if (!sp || !SPIRIT_TYPES.includes(sp.type)) return;
    this.selType = sp.type;
    const order = (s.p45.spiritOrder ?? []).filter(x => x !== id);
    s.p45.spiritOrder = [id, ...order];
  }

  hasCallableNearby(px: number, py: number, room: string, radius = WHISTLE_R): boolean {
    const r2 = radius * radius;
    for (const e of this.ents.values()) {
      if (e.mode === 'follow' || e.mode === 'fly') continue;
      if (roomAt(this.map, Math.floor(e.img.x / TS), Math.floor((e.img.y - 2) / TS)) !== room) continue;
      const dx = e.img.x - px;
      const dy = e.img.y - py;
      if (dx * dx + dy * dy <= r2) return true;
    }
    return false;
  }

  whistle(px: number, py: number, room: string): number {
    let n = 0;
    for (const e of this.ents.values()) {
      if (e.mode === 'follow' || e.mode === 'fly') continue;
      if (roomAt(this.map, Math.floor(e.img.x / TS), Math.floor((e.img.y - 2) / TS)) !== room) continue;
      if (Math.hypot(e.img.x - px, e.img.y - py) > WHISTLE_R) continue;
      e.mode = 'follow';
      e.task = null;
      e.stuckTimer = 0;
      n++;
    }
    this.whistleFx.setPosition(px, py - 6).setRadius(8).setVisible(true).setAlpha(1);
    this.scene.tweens.add({ targets: this.whistleFx, radius: WHISTLE_R, alpha: 0, duration: 450, onComplete: () => this.whistleFx.setVisible(false) });
    this.onSfx('whistle');
    return n;
  }

  throwTo(s: GameState, px: number, py: number, wx: number, wy: number, room: string): boolean {
    let list = this.selId != null
      ? this.followers(s).filter(e => e.id === this.selId)
      : this.followers(s, this.selType);
    if (!list.length) {
      list = this.followers(s);
      if (list.length) {
        const sp = this.spOf(s, list[0].id);
        if (sp) this.selType = sp.type;
      }
    }
    if (!list.length) return false;
    this.selId = null;
    let dx = wx - px;
    let dy = wy - (py - 4);
    const d = Math.hypot(dx, dy) || 1;
    if (d > THROW_RANGE) { dx *= THROW_RANGE / d; dy *= THROW_RANGE / d; }
    const rm = this.map.rooms[room] ?? this.map.rooms.out;
    const tx = Math.max(rm.x0 * TS + 4, Math.min((rm.x1 + 1) * TS - 4, px + dx));
    const ty = Math.max(rm.y0 * TS + 18, Math.min((rm.y1 + 1) * TS - 2, py - 4 + dy));
    const e = list[0];
    const spLand = this.spOf(s, e.id);
    e.mode = 'fly';
    e.task = null;
    e.flyTween?.stop();
    const sx = px;
    const sy = py - 10;
    const o = { t: 0 };
    e.flyTween = this.scene.tweens.add({
      targets: o, t: 1, duration: 360 + Math.min(d, THROW_RANGE) * 1.1, ease: 'Linear',
      onUpdate: () => {
        e.img.x = sx + (tx - sx) * o.t;
        e.img.y = sy + (ty - sy) * o.t - Math.sin(o.t * Math.PI) * (18 + d * 0.14);
        e.img.angle = o.t * 360;
      },
      onComplete: () => {
        e.img.angle = 0;
        const ltx = Math.floor(tx / TS);
        const lty = Math.floor((ty - 2) / TS);
        // Check water BEFORE nearestWalkable so Riceberry swims & others splash back!
        if (isWater(this.map, ltx, lty)) {
          if (spLand?.type === 'berry') {
            e.img.setPosition(ltx * TS + 8, lty * TS + 14);
            e.mode = 'swim';
            e.swimTimer = 18;
            this.onSfx('splash');
            return;
          }
          const spName = t(`sp.${spLand?.type ?? 'hom'}`);
          if (spLand && e.wetCooldown <= 0) {
            if (spLand.happy > BALANCE.SPIRIT_ENERGY.WET_HAPPY_FLOOR) {
              spLand.happy = Math.max(
                BALANCE.SPIRIT_ENERGY.WET_HAPPY_FLOOR,
                spLand.happy - BALANCE.SPIRIT_ENERGY.WET_HAPPY_PENALTY
              );
            }
            e.wetCooldown = BALANCE.SPIRIT_ENERGY.WET_COOLDOWN_SEC;
          }
          const [fx, fy] = nearestWalkable(this.map, ltx, lty);
          e.img.setPosition(fx * TS + 8, fy * TS + 14);
          e.mode = 'follow';
          this.onSfx('splash');
          this.onToast(t('spirit_wet', { type: spName }), 'bad');
          this.onDirty();
          return;
        }
        const [fx, fy] = nearestWalkable(this.map, ltx, lty);
        e.img.setPosition(fx * TS + 8, fy * TS + 14);
        e.anchor = [fx, fy];
        e.mode = 'idle';
        e.timer = 0.2;
      },
    });
    this.onSfx('throw');
    return true;
  }

  private blocked(px: number, py: number): boolean {
    const tx = Math.floor(px / TS);
    const ty = Math.floor(py / TS);
    return isWater(this.map, tx, ty) || this.solidAt(px, py);
  }

  /** Bug #20 fix: safe collision move with unstuck fallback onto nearestWalkable(). */
  private moveTo(e: SpiritEnt, gx: number, gy: number, speed: number, dt: number, stopAt = 2): boolean {
    const dx = gx - e.img.x;
    const dy = gy - e.img.y;
    const d = Math.hypot(dx, dy);
    if (d <= stopAt) {
      e.stuckTimer = 0;
      return true;
    }
    const st = Math.min(d, speed * dt);
    const nx = e.img.x + (dx / d) * st;
    const ny = e.img.y + (dy / d) * st;
    if (!this.blocked(nx, ny - 2)) {
      e.img.x = nx;
      e.img.y = ny;
      e.stuckTimer = 0;
    } else if (!this.blocked(nx, e.img.y - 2)) {
      e.img.x = nx;
      e.stuckTimer = 0;
    } else if (!this.blocked(e.img.x, ny - 2)) {
      e.img.y = ny;
      e.stuckTimer = 0;
    } else {
      e.stuckTimer += dt;
      if (e.stuckTimer > 1.2) {
        const [wx, wy] = nearestWalkable(this.map, Math.floor(gx / TS), Math.floor(gy / TS));
        e.img.setPosition(wx * TS + 8, wy * TS + 14);
        e.stuckTimer = 0;
        return true;
      }
    }
    e.img.flipX = dx < 0;
    return false;
  }

  teleportFollowers(s: GameState, px: number, py: number): void {
    const [bx, by] = nearestWalkable(this.map, Math.floor(px / TS), Math.floor((py - 2) / TS));
    const offs = [[0, -10], [-12, -8], [12, -8], [-14, 0], [14, 0], [-8, -16], [8, -16]];
    this.followers(s).forEach((e, i) => {
      const o = offs[i % offs.length];
      const cx = px + o[0];
      const cy = py + o[1];
      if (!this.blocked(cx, cy - 2)) {
        e.img.setPosition(cx, cy);
      } else {
        e.img.setPosition(bx * TS + 8, by * TS + 14);
      }
    });
  }

  wildAt(px: number, py: number): number | null {
    let bestId: number | null = null;
    let bd = 22;
    for (const [id, v] of this.wildSprites) {
      const d = Math.hypot(v.img.x - px, v.img.y - 6 - py);
      if (d < bd) { bd = d; bestId = id; }
    }
    return bestId;
  }

  update(dt: number, s: GameState, px: number, py: number, faceX: number, faceY: number): void {
    // Animate wild spirits (hop + glow pulse + 2-frame bob)
    const nowSec = (this.scene.time?.now ?? 0) / 1000;
    for (const [wid, v] of this.wildSprites) {
      const w = s.wild.find(x => x.id === wid);
      if (!w) continue;
      const hop = Math.abs(Math.sin(nowSec * 3.2 + v.ph)) * 2.4;
      v.img.setY(v.baseY - hop);
      v.bubble.setY(v.baseY - 24 - Math.sin(nowSec * 2.4 + v.ph) * 1.4);
      v.favIcon?.setY(v.bubble.y);
      v.glow.setAlpha(0.28 + Math.sin(nowSec * 3 + v.ph) * 0.1);
      const wf = `sp_${w.type}_walk_${Math.floor(nowSec * 2 + v.ph) % 2}`;
      const tk = hasFrame(this.scene, wf) ? wf : `sp_${w.type}`;
      applyTex(this.scene, v.img, tk);
    }

    const fol = this.followers(s);
    fol.forEach((e, i) => {
      // Phase 6.6.0: give comfortable trailing room (~1.6 tiles behind) so following spirits never crowd feet during tool use
      const back = 26 + i * 14;
      const side = (i % 2 ? 1 : -1) * (6 + Math.min(8, i * 2));
      const gx = px - faceX * back + (faceY ? side : 0);
      const gy = py - faceY * back + (faceX ? side * 0.7 : 0) + 1;
      this.moveTo(e, gx, gy, FOLLOW_SPEED, dt, 5);
      if (Math.hypot(e.img.x - px, e.img.y - py) > 160) {
        const [wx, wy] = nearestWalkable(this.map, Math.floor((px - faceX * 24) / TS), Math.floor((py - faceY * 24) / TS));
        e.img.setPosition(wx * TS + 8, wy * TS + 14);
      }
    });

    const taken = new Set<string>();
    for (const e of this.ents.values()) {
      if (e.task) taken.add(`${e.task.kind}:${e.task.x},${e.task.y}`);
    }

    for (const e of this.ents.values()) {
      const sp = this.spOf(s, e.id);
      if (!sp) continue;
      if (e.wetCooldown > 0) e.wetCooldown = Math.max(0, e.wetCooldown - dt);
      const tired = !spiritCanWork(sp, s);
      const quarrel = inQuarrel(s, sp.id);
      e.anim += dt * (quarrel ? 5.5 : e.mode === 'follow' || e.task ? 8 : 2.2);

      if (e.mode === 'swim') {
        e.img.setAlpha(0.8);
        e.swimTimer -= dt;
        if (e.swimTimer <= 0) {
          e.swimTimer = 18;
          // P1-04 fix: skip realtime swim catch when berry spirit already has background auto-job 'fish' (prevents 2x double-fishing)
          if (sp.type === 'berry' && !tired && !quarrel && s.p42.jobs[String(sp.id)] !== 'fish') {
            const tx = Math.floor(e.img.x / TS);
            const ty = Math.floor(e.img.y / TS);
            const rawW = this.map.water[ty]?.[tx];
            const wKind: 'pond' | 'river' | 'sea' = rawW === 'river' || rawW === 'sea' ? rawW : 'pond';
            const fishId = spiritSwimCatch(s, wKind, sp);
            if (fishId) {
              this.onToast(t('p42.sp_fish_got', { item: itemName(`fish_${fishId}`) }), 'good');
              this.onSfx('coin');
              this.onDirty();
            }
          }
        }
      } else {
        e.img.setAlpha(1);
      }

      // Quarantine/tired tint handled dynamically with sprite texture selection below

      if (e.mode === 'idle') {
        e.timer -= dt;
        if (e.timer <= 0) {
          e.timer = 0.7;
          if (!tired && !quarrel && e.anchor) {
            const [ax, ay] = e.anchor;
            const jobs = SPIRITS[sp.type].jobs;
            const room = roomAt(this.map, ax, ay);
            if (room === 'out') {
              const cand: Array<{ kind: string; x: number; y: number; d: number }> = [];
              for (const k of this.map.fieldTiles) {
                const [fx, fy] = k.split(',').map(Number);
                if (Math.abs(fx - ax) > TASK_R || Math.abs(fy - ay) > TASK_R) continue;
                const f = getField(s, fx, fy);
                if (!f) continue;
                const dist = Math.hypot(fx - ax, fy - ay);
                if (jobs.includes('harvest') && f.crop?.ripe && !f.crop.wilted && !taken.has(`harvest:${fx},${fy}`)) {
                  cand.push({ kind: 'harvest', x: fx, y: fy, d: dist });
                } else if (
                  jobs.includes('water') &&
                  s.weather.today !== 'rain' &&
                  s.weather.today !== 'storm' &&
                  f.crop &&
                  !f.crop.ripe &&
                  !f.crop.wilted &&
                  !f.watered &&
                  !taken.has(`water:${fx},${fy}`)
                ) {
                  cand.push({ kind: 'water', x: fx, y: fy, d: dist });
                }
              }
              cand.sort((a, b) => a.d - b.d);
              if (cand.length) {
                e.task = { kind: cand[0].kind, x: cand[0].x, y: cand[0].y };
                taken.add(`${e.task.kind}:${e.task.x},${e.task.y}`);
                e.mode = 'work';
              }
            } else if (room === 'coop') {
              const aliveCk = s.chickens.filter(c => c.alive).length;
              const txTrough = this.map.coopLayout.trough[0][0] + 1;
              const tyTrough = this.map.coopLayout.trough[0][1];
              const troughKey = `trough:${txTrough},${tyTrough}`;
              const txNest = this.map.coopLayout.nests[0][0];
              const tyNest = this.map.coopLayout.nests[0][1] + 1;
              const nestKey = `nest:${txNest},${tyNest}`;
              if (jobs.includes('trough') && totalFeed(s) > 0 && s.coop.trough < aliveCk && !taken.has(troughKey)) {
                e.task = { kind: 'trough', x: txTrough, y: tyTrough };
                taken.add(troughKey);
                e.mode = 'work';
              } else if (jobs.includes('nest') && s.nest.length && !taken.has(nestKey)) {
                e.task = { kind: 'nest', x: txNest, y: tyNest };
                taken.add(nestKey);
                e.mode = 'work';
              }
            }
          }
        }
      } else if (e.mode === 'work' && e.task) {
        const arrived = this.moveTo(e, e.task.x * TS + 8, e.task.y * TS + 14, WORK_SPEED, dt, 8);
        if (arrived) {
          e.timer += dt;
          const spd = (1 + 0.3 * sp.stage) * spiritSpeedMult(sp) * (sp.type === 'berry' && e.task.kind === 'water' ? 1.6 : 1);
          if (e.timer >= 1.4 / spd) {
            let ok = false;
            let clearedWilted = false;
            if (e.task.kind === 'harvest') {
              const hr = harvest(s, e.task.x, e.task.y);
              ok = hr.ok;
              clearedWilted = !!hr.clearedWilted;
            } else if (e.task.kind === 'water') {
              const f = getField(s, e.task.x, e.task.y);
              if (f && f.crop && !f.crop.ripe && !f.crop.wilted && !f.watered && s.weather.today !== 'rain' && s.weather.today !== 'storm') {
                f.watered = true;
                ok = true;
              }
            } else if (e.task.kind === 'trough') ok = spiritTrough(s);
            else if (e.task.kind === 'nest') ok = collectNest(s) > 0;
            if (ok && !clearedWilted) {
              spiritWork(s, sp, e.task.kind);
              if (spiritXP(s, sp.id, 1)) {
                this.onSfx('hatch');
                const stageLbl = tList('sp_stage')[sp.stage] ?? String(sp.stage + 1);
                this.onToast(t('spirit_grow', { type: t(`sp.${sp.type}`), stage: stageLbl }), 'good');
              }
              this.onDirty();
            }
            e.task = null;
            e.mode = 'idle';
            e.timer = 0.2;
          }
        }
      }
      const movedDist = Math.hypot(e.img.x - e.lastX, e.img.y - e.lastY);
      e.moving = e.mode !== 'fly' && e.mode !== 'swim' && movedDist > 0.12;
      e.lastX = e.img.x;
      e.lastY = e.img.y;

      const frame = e.moving || quarrel || tired ? Math.floor(e.anim) % 2 : 0;
      const swimKey = `sp_${sp.type}__swim`;
      const angryAnimKey = `sp_${sp.type}_angry_${frame}`;
      const angryKey = hasFrame(this.scene, angryAnimKey) ? angryAnimKey : `sp_${sp.type}__angry`;
      const tiredAnimKey = `sp_${sp.type}_tired_${frame}`;
      const tiredKey = hasFrame(this.scene, tiredAnimKey) ? tiredAnimKey : `sp_${sp.type}__tired`;
      const useAngry = quarrel && hasFrame(this.scene, angryKey);
      const useTired = !useAngry && tired && hasFrame(this.scene, tiredKey);
      const walkKey = hasFrame(this.scene, `sp_${sp.type}_walk_${frame}`) ? `sp_${sp.type}_walk_${frame}` : `sp_${sp.type}`;
      const tk = e.mode === 'swim' && hasFrame(this.scene, swimKey)
        ? swimKey
        : useAngry
          ? angryKey
          : useTired
            ? tiredKey
            : walkKey;
      if (e.mode !== 'fly' && hasFrame(this.scene, tk)) {
        applyTex(this.scene, e.img, tk);
        const baseScale = this.scaleForTex(tk, sp.stage);
        if (e.moving) {
          const stride = Math.sin(e.anim * Math.PI);
          const hop = Math.abs(stride);
          e.img.setScale(baseScale * (1 - hop * 0.04), baseScale * (1 + hop * 0.05));
          e.img.setOrigin(0.5, 1 + hop * 0.09);
          e.img.setAngle(quarrel ? stride * 5.5 : stride * 4.8);
        } else {
          const breath = Math.sin(nowSec * 2.6 + e.id * 1.1);
          e.img.setScale(baseScale * (1 - breath * 0.016), baseScale * (1 + breath * 0.02));
          e.img.setOrigin(0.5, 1);
          e.img.setAngle(quarrel ? Math.sin(e.anim * Math.PI) * 3.5 : 0);
        }
      }
      if (quarrel) {
        e.img.clearTint();
      } else if (tired && !useTired) {
        e.img.setTint(0xd8d6ea);
      } else {
        e.img.clearTint();
      }
      e.img.setDepth(e.mode === 'fly' ? 120000 : e.img.y);
    }

    // Pairwise separation so spirits (especially quarreling/home pairs) never stack on top of each other
    const active = [...this.ents.values()].filter(e => e.mode !== 'fly' && e.img.visible);
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        const ra = roomAt(this.map, Math.floor(a.img.x / TS), Math.floor((a.img.y - 2) / TS));
        const rb = roomAt(this.map, Math.floor(b.img.x / TS), Math.floor((b.img.y - 2) / TS));
        if (ra !== rb) continue;
        const dx = b.img.x - a.img.x;
        const dy = b.img.y - a.img.y;
        const d = Math.hypot(dx, dy);
        if (d < 18) {
          const nx = d > 0.1 ? dx / d : 1;
          const ny = d > 0.1 ? dy / d : 0;
          const push = (18 - d) * Math.min(1, dt * 8) * 0.5;
          if (!this.blocked(a.img.x - nx * push, a.img.y - ny * push - 2)) {
            a.img.x -= nx * push;
            a.img.y -= ny * push;
          }
          if (!this.blocked(b.img.x + nx * push, b.img.y + ny * push - 2)) {
            b.img.x += nx * push;
            b.img.y += ny * push;
          }
        }
      }
    }
  }
}
