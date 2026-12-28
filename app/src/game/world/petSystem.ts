/* Pet (Golden Retriever & Orange Tabby Cat) World Critter Manager (Phase 5.1).
 * Dog & cat roam freely inside the farm yard (no following), support 4-frame walk + sit idle,
 * respect farm yard bounds (x: 2..30, y: 4..27) + map.water, and hide while carried overhead. */
import type Phaser from 'phaser';
import { addImg, applyTex, getFrameSize, hasFrame } from '../../assets';
import { petOwned, type GameState, type PetKind } from '../../core';
import { isWater, nearestWalkable, TS, type WorldMap } from './map';

interface PetEnt {
  kind: PetKind;
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  tx: number;
  ty: number;
  wait: number;
  stuck: number;
  anim: number;
}

export class PetSystem {
  private ents = new Map<PetKind, PetEnt>();

  constructor(private scene: Phaser.Scene, private map: WorldMap, private solidAt: (px: number, py: number) => boolean) {}

  private scaleFor(texKey: string, kind: PetKind): number {
    // R4-A05-N1 fix: compensate walk frame shorter sprite bbox so sit->walk never shrinks
    const isWalk = texKey.includes('_walk_');
    const targetH = kind === 'dog' ? (isWalk ? 25.5 : 17) : isWalk ? 16.5 : 14;
    const sz = getFrameSize(this.scene, texKey);
    if (sz && sz.height > 0) return targetH / sz.height;
    return kind === 'dog' ? 0.14 : 0.12;
  }

  /** R6-A04-07 & R8-P1-05 fix: keep pets off Granary (Spirit House) roof canopy (8..10, 6..8) & building canopies. */
  private isForbiddenPetTile(tx: number, ty: number): boolean {
    if (tx >= 8 && tx <= 10 && ty >= 6 && ty <= 8) return true; // Granary roof overhang & base
    if (tx >= 3 && tx <= 6 && ty >= 2 && ty <= 4) return true; // House roof
    if (tx >= 11 && tx <= 15 && ty >= 2 && ty <= 4) return true; // Coop roof
    if (tx >= 24 && tx <= 28 && ty >= 3 && ty <= 5) return true; // Barn roof
    return false;
  }

  private idleTex(kind: PetKind): string {
    const sit = `pet_${kind}_sit`;
    if (hasFrame(this.scene, sit)) return sit;
    if (hasFrame(this.scene, `critter_${kind}`)) return `critter_${kind}`;
    return hasFrame(this.scene, 'critter_cat__carry') ? 'critter_cat__carry' : 'hen_native_0';
  }

  sync(s: GameState): void {
    for (const kind of ['cat', 'dog'] as const) {
      const owned = petOwned(s, kind);
      if (owned && !this.ents.has(kind)) {
        const homeTile: [number, number] = kind === 'dog' ? [7, 7] : [6, 6];
        const [wx, wy] = nearestWalkable(this.map, homeTile[0], homeTile[1]);
        const tex = this.idleTex(kind);
        const shadow = this.scene.add.ellipse(wx * TS + 8, wy * TS + 13, kind === 'dog' ? 11.5 : 9.5, 3.4, 0x241936, 0.28);
        const img = addImg(this.scene, wx * TS + 8, wy * TS + 14, tex).setOrigin(0.5, 1).setScale(this.scaleFor(tex, kind));
        this.ents.set(kind, { kind, img, shadow, tx: wx * TS + 8, ty: wy * TS + 14, wait: 2, stuck: 0, anim: 0 });
      } else if (!owned && this.ents.has(kind)) {
        const e = this.ents.get(kind)!;
        e.img.destroy();
        e.shadow.destroy();
        this.ents.delete(kind);
      }
    }
  }

  placeAt(kind: PetKind, px: number, py: number): void {
    const e = this.ents.get(kind);
    if (!e) return;
    e.img.setPosition(px, py).setVisible(true);
    e.shadow.setPosition(px, py - 1).setVisible(true);
    e.tx = px;
    e.ty = py;
    e.wait = 1.8;
    e.stuck = 0;
    e.anim = 0;
    const tex = this.idleTex(kind);
    if (applyTex(this.scene, e.img, tex)) {
      e.img.setScale(this.scaleFor(tex, kind));
    }
  }

  at(px: number, py: number, room: string): PetKind | null {
    if (room !== 'out') return null;
    for (const e of this.ents.values()) {
      if (!e.img.visible) continue;
      if (Math.hypot(e.img.x - px, e.img.y - 6 - py) < 16) return e.kind;
    }
    return null;
  }

  getBellEntries(): Array<{ kind: PetKind; sp: Phaser.GameObjects.Image }> {
    return [...this.ents.values()].filter(e => e.img.visible).map(e => ({ kind: e.kind, sp: e.img }));
  }

  summon(kind: PetKind, tx: number, ty: number, sec: number): void {
    const e = this.ents.get(kind);
    if (!e) return;
    e.tx = Math.max(2 * TS + 8, Math.min(30 * TS + 8, tx));
    e.ty = Math.max(4 * TS + 14, Math.min(27 * TS + 14, ty));
    e.wait = sec;
  }

  getPos(kind: PetKind): { x: number; y: number } | null {
    const e = this.ents.get(kind);
    return e && e.img.visible ? { x: e.img.x, y: e.img.y } : null;
  }

  update(dt: number, room: string, carryingPet: PetKind | null = null): void {
    const nowSec = (this.scene.time?.now ?? 0) / 1000;
    for (const e of this.ents.values()) {
      const show = room === 'out' && carryingPet !== e.kind;
      e.img.setVisible(show);
      e.shadow.setVisible(show);
      if (!show) continue;

      const dx = e.tx - e.img.x;
      const dy = e.ty - e.img.y;
      const d = Math.hypot(dx, dy);

      if (d <= 2) {
        e.wait -= dt;
        if (e.wait <= 0) {
          e.wait = 2.6 + Math.random() * 4.2;
          const baseTx = e.kind === 'dog' ? 9 : 11;
          const baseTy = 8;
          const gx = Math.max(2, Math.min(30, baseTx + Math.floor(Math.random() * 7) - 3));
          const gy = Math.max(4, Math.min(27, baseTy + Math.floor(Math.random() * 7) - 3));
          const [wx, wy] = nearestWalkable(this.map, gx, gy);
          const cx = Math.max(2, Math.min(30, wx));
          const cy = Math.max(4, Math.min(27, wy));
          if (!this.isForbiddenPetTile(cx, cy)) {
            e.tx = cx * TS + 8;
            e.ty = cy * TS + 14;
          }
        }
      }

      const mdx = e.tx - e.img.x;
      const mdy = e.ty - e.img.y;
      const md = Math.hypot(mdx, mdy);
      if (md > 2) {
        const speed = md > 56 ? 46 : 28;
        const st = Math.min(md, speed * dt);
        const nx = e.img.x + (mdx / md) * st;
        const ny = e.img.y + (mdy / md) * st;
        const okAt = (cx: number, cy: number) => {
          const ctx = Math.floor(cx / TS);
          const cty = Math.floor((cy - 2) / TS);
          return (
            ctx >= 2 &&
            ctx <= 30 &&
            cty >= 4 &&
            cty <= 27 &&
            !this.isForbiddenPetTile(ctx, cty) &&
            !isWater(this.map, ctx, cty) &&
            !this.solidAt(cx, cy - 2) &&
            !this.solidAt(cx, cy - 7)
          );
        };
        if (okAt(nx, ny)) {
          e.img.x = nx;
          e.img.y = ny;
          e.stuck = 0;
        } else if (Math.abs(mdx) > 0.5 && okAt(nx, e.img.y)) {
          e.img.x = nx;
          e.stuck = 0;
        } else if (Math.abs(mdy) > 0.5 && okAt(e.img.x, ny)) {
          e.img.y = ny;
          e.stuck = 0;
        } else {
          e.stuck += dt;
          if (e.stuck > 0.9) {
            const [wx, wy] = nearestWalkable(
              this.map,
              Math.max(2, Math.min(30, Math.floor(e.img.x / TS))),
              Math.max(4, Math.min(27, Math.floor(e.img.y / TS)))
            );
            e.img.setPosition(wx * TS + 8, wy * TS + 14);
            e.tx = e.img.x;
            e.ty = e.img.y;
            e.stuck = 0;
          }
        }
        e.anim += dt * 7.5;
        const wf = `pet_${e.kind}_walk_${Math.floor(e.anim) % 4}`;
        const tex = hasFrame(this.scene, wf) ? wf : this.idleTex(e.kind);
        applyTex(this.scene, e.img, tex);
        const sc = this.scaleFor(tex, e.kind);
        e.img.setScale(sc, sc);
        e.img.flipX = mdx < 0;
        const hop = Math.abs(Math.sin(e.anim * Math.PI * 0.5)) * 0.8;
        e.img.setOrigin(0.5, 1 + hop * 0.015);
      } else {
        e.anim = 0;
        const tex = this.idleTex(e.kind);
        applyTex(this.scene, e.img, tex);
        const sc = this.scaleFor(tex, e.kind);
        const breath = Math.sin(nowSec * 2.4 + (e.kind === 'dog' ? 0 : 1.7)) * 0.015;
        e.img.setScale(sc * (1 - breath * 0.6), sc * (1 + breath));
        e.img.setOrigin(0.5, 1);
      }
      e.img.setDepth(e.img.y);
      e.shadow.setPosition(e.img.x, e.img.y - 1).setDepth(e.img.y - 1);
    }
  }
}
