/* House v3 Furniture, Wall Calendar & Outdoor Props Renderer (Phase 4.23 / 4.30 parity).
 * Canonical v4.36 persistence schema:
 *   s.p42.furnPos[houseLv][id] = [localX, localY]
 *   s.p42.furnDir[houseLv][id] = 'front' | 'back' | 'left' | 'right'
 */
import type Phaser from 'phaser';
import { addImg, applyTex, getFrameSize, hasFrame } from '../../assets';
import { DECOS, petOwned, type FurnDir, type GameState, type TvItemId } from '../../core';
import { TS, type WorldMap } from './map';
import { HOUSE423, type FurnSlotSpec } from './roomZones';

const DIRS: readonly FurnDir[] = ['front', 'back', 'left', 'right'];
/** Valid wall-mounted orientations for the house calendar (back wall, right wall, left wall). */
export const CALENDAR_DIRS: readonly FurnDir[] = ['front', 'right', 'left'];

const CAL_SIDE_BAND = 2.35;

/** Infer the matching wall orientation for the wall calendar based on its local room coordinates. */
export function inferCalendarWallDir(lvl: 1 | 2, lx: number, _ly: number): FurnDir {
  const z = HOUSE423[lvl];
  if (lx <= CAL_SIDE_BAND) return 'left';
  if (lx >= z.img.w - CAL_SIDE_BAND) return 'right';
  return 'front';
}

export function isFurnOwned(s: GameState, id: string, sl: FurnSlotSpec): boolean {
  if (sl.alwaysOwned) return true;
  return !!s.p42.owned[id as TvItemId];
}

export function getFurnLocalPos(s: GameState, lvl: 1 | 2, id: string, sl: FurnSlotSpec): [number, number] {
  const saved = s.p42.furnPos?.[lvl]?.[id];
  if (Array.isArray(saved) && saved.length === 2 && Number.isFinite(saved[0]) && Number.isFinite(saved[1])) {
    return [saved[0], saved[1]];
  }
  return [sl.localAt[0], sl.localAt[1]];
}

export function getFurnDir(s: GameState, lvl: 1 | 2, id: string): FurnDir {
  const d = s.p42.furnDir?.[lvl]?.[id];
  return d && DIRS.includes(d) ? d : 'front';
}

export function clampFurnLocal(lvl: 1 | 2, sl: FurnSlotSpec, lx: number, ly: number, id?: string): [number, number] {
  const z = HOUSE423[lvl];
  if (id === 'calendar') {
    const cx = Math.max(0.85, Math.min(z.img.w - 0.85, lx));
    const onSideWall = cx <= CAL_SIDE_BAND || cx >= z.img.w - CAL_SIDE_BAND;
    const minY = 3.2;
    const maxY = onSideWall ? (lvl === 2 ? 12.2 : 9.4) : (lvl === 2 ? 5.6 : 4.8);
    const cy = Math.max(minY, Math.min(maxY, ly));
    return [Math.round(cx * 20) / 20, Math.round(cy * 20) / 20];
  }
  const minX = 1.25;
  const maxX = z.img.w - 1.15;
  const minY = sl.top ? 4.2 : 6.0;
  const maxY = sl.top ? (lvl === 2 ? 7.3 : 5.4) : z.img.h - 0.55;
  return [
    Math.round(Math.max(minX, Math.min(maxX, lx)) * 20) / 20,
    Math.round(Math.max(minY, Math.min(maxY, ly)) * 20) / 20,
  ];
}

/** R5-P2 #18 fix: validate that furniture doesn't block doorway, static props, or stack on other solid furniture. */
export function canPlaceFurnLocal(s: GameState, lvl: 1 | 2, id: string, lx: number, ly: number): boolean {
  const z = HOUSE423[lvl];
  const sl = z.slots423?.[id];
  if (!sl) return false;
  const wx = z.img.x0 + lx;
  const wy = z.img.y0 + ly;
  const tx = Math.floor(wx);
  const ty = Math.floor(wy - 0.35);

  // Wall-mounted calendar stays in inverted-U wall band (back wall or left/right side walls) and avoids top-item overlap
  if (id === 'calendar') {
    const onSideWall = lx <= CAL_SIDE_BAND || lx >= z.img.w - CAL_SIDE_BAND;
    const wallMaxY = onSideWall ? (lvl === 2 ? 12.2 : 9.4) : (lvl === 2 ? 5.6 : 4.8);
    if (ly < 3.2 || ly > wallMaxY) return false;
    for (const [otherId, otherSl] of Object.entries(z.slots423 ?? {})) {
      if (otherId === id || !otherSl.top) continue;
      if (!isFurnOwned(s, otherId, otherSl)) continue;
      const [ox, oy] = getFurnLocalPos(s, lvl, otherId, otherSl);
      if (Math.hypot(lx - ox, ly - oy) < 0.9) return false;
    }
    return true;
  }

  // Never block exit doorway or arrival tile
  for (const [dx, dy] of [...z.doors, z.arrive]) {
    if (!sl.floor && Math.hypot(wx - (dx + 0.5), wy - (dy + 0.5)) < 1.25) return false;
  }

  // P2-03 fix: tabletop items (radio, rice_cooker) must stay on counter/table band and never overlap other tabletop items
  if (sl.top) {
    const topMaxY = lvl === 2 ? 7.3 : 5.4;
    if (ly < 4.2 || ly > topMaxY) return false;
    for (const [otherId, otherSl] of Object.entries(z.slots423 ?? {})) {
      if (otherId === id || !otherSl.top) continue;
      if (!isFurnOwned(s, otherId, otherSl)) continue;
      const [ox, oy] = getFurnLocalPos(s, lvl, otherId, otherSl);
      if (Math.hypot(lx - ox, ly - oy) < 0.85) return false;
    }
    return true;
  }

  // Never overlap static room interactive props (bed, kitchen, fridge, storage, tv)
  if (!sl.floor) {
    for (const [actType, cells] of z.acts) {
      if (actType === 'calendar') continue;
      for (const [ax, ay] of cells) {
        if (ax === tx && ay === ty) return false;
      }
    }
    // Never overlap other owned solid furniture
    for (const [otherId, otherSl] of Object.entries(z.slots423 ?? {})) {
      if (otherId === id || otherId === 'calendar' || otherSl.floor || otherSl.top) continue;
      if (!isFurnOwned(s, otherId, otherSl)) continue;
      const [ox, oy] = getFurnLocalPos(s, lvl, otherId, otherSl);
      if (Math.hypot(lx - ox, ly - oy) < 0.85) return false;
    }
  }
  return true;
}

export const DEFAULT_SPRINKLER_TILE: readonly [number, number] = [12.5, 16.5];

export function getSprinklerTile(s: GameState): [number, number] {
  const saved = s.p42?.sprinklerPos;
  if (Array.isArray(saved) && saved.length === 2 && Number.isFinite(saved[0]) && Number.isFinite(saved[1])) {
    return [saved[0], saved[1]];
  }
  return [DEFAULT_SPRINKLER_TILE[0], DEFAULT_SPRINKLER_TILE[1]];
}

const SPRINKLER_BLOCKED_SPOTS = new Set(['5,5', '5,6', '13,5', '19,17', '25,18', '26,6', '22,17', '29,17']);

/** Validates whether the outdoor sprinkler can be placed on tile (tx, ty) in the farm west zone. */
export function canPlaceSprinklerAt(
  map: WorldMap,
  s: GameState,
  tx: number,
  ty: number,
  ignoreTile?: readonly [number, number] | null
): boolean {
  // R4-P2-08 fix: restrict strictly to the farm west zone (x=1..19, y=3..30) — never pasture2, village, or NPC yards
  if (tx < 1 || tx > 19 || ty < 3 || ty > 30) return false;
  if (map.water[ty]?.[tx]) return false;
  const k = `${tx},${ty}`;
  if (map.doors[k] || SPRINKLER_BLOCKED_SPOTS.has(k)) return false;
  // R4-P1-01 fix: block outdoor door exit aprons ([dx, dy+1] directly south of any outdoor door)
  if (map.doors[`${tx},${ty - 1}`]) return false;
  const inter = map.interact[k];
  if (inter && inter.type !== 'sprinkler') return false;
  // R6B-P3-12 fix: disallow placing sprinkler on crops OR already-tilled soil (any FieldTile entry)
  if (s.fields[k]) return false;
  const isSelf = !!ignoreTile && ignoreTile[0] === tx && ignoreTile[1] === ty;
  if (!isSelf && map.solid[ty]?.[tx]) return false;
  return true;
}

export class HouseFurnitureRenderer {
  private furnSprites = new Map<string, Phaser.GameObjects.Image>();
  private furnShadows = new Map<string, Phaser.GameObjects.Ellipse>();
  private wallProps = new Map<string, Phaser.GameObjects.Image>();
  private outdoorProps = new Map<string, Phaser.GameObjects.Image>();
  private placedDecos: Phaser.GameObjects.Image[] = [];
  private placedDecoKey = '';
  private solidCells: Array<[number, number]> = [];
  private lastSprinklerKey: string | null = null;
  private lastSprinklerSolid: [number, number] | null = null;

  constructor(private scene: Phaser.Scene, private map: WorldMap) {}

  get visibleFurnitureCount(): number {
    let n = 0;
    for (const im of this.furnSprites.values()) if (im.visible) n++;
    return n;
  }

  get calendarVisible(): boolean {
    if (this.furnSprites.get('calendar')?.visible) return true;
    for (const [k, im] of this.wallProps) {
      if (k.endsWith(':calendar') && im.visible) return true;
    }
    return false;
  }

  getSprite(id: string): Phaser.GameObjects.Image | null {
    return this.furnSprites.get(id) ?? null;
  }

  /** v4.36 game18.js:647: find nearby movable furniture item (incl. workbench & diary) when interacting. */
  findNearbyFurn(s: GameState, tx: number, ty: number): string | null {
    const lvl: 1 | 2 = (this.map.lvl419?.house ?? 1) >= 2 ? 2 : 1;
    const z = HOUSE423[lvl];
    const slots = z.slots423 ?? {};
    let best: string | null = null;
    let bestD = 1.65;
    for (const [id, sl] of Object.entries(slots)) {
      if (!isFurnOwned(s, id, sl)) continue;
      const [lx, ly] = getFurnLocalPos(s, lvl, id, sl);
      const cx = z.img.x0 + lx;
      const cy = z.img.y0 + ly - 0.5;
      const d = Math.hypot(cx - (tx + 0.5), cy - (ty + 0.5));
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  }

  getHouseInteractIds(s: GameState): string[] {
    const lvl: 1 | 2 = (this.map.lvl419?.house ?? 1) >= 2 ? 2 : 1;
    const z = HOUSE423[lvl];
    return Object.entries(z.slots423 ?? {})
      .filter(([id, sl]) => isFurnOwned(s, id, sl))
      .map(([id]) => id);
  }

  private fitWidth(im: Phaser.GameObjects.Image, wTiles: number): Phaser.GameObjects.Image {
    if (im.width > 0) im.setScale((wTiles * TS) / im.width);
    return im;
  }

  private applyVisual(im: Phaser.GameObjects.Image, id: string, sl: FurnSlotSpec, dir: FurnDir): void {
    const fallback = id === 'workbench'
      ? 'h_workbench'
      : id === 'diary'
        ? 'h_diary'
        : id === 'calendar'
          ? (hasFrame(this.scene, 'deco423_wall_calendar') ? 'deco423_wall_calendar' : 'board_calendar')
          : `deco423_${id}`;
    const frontKey = hasFrame(this.scene, `deco423_${id}`) ? `deco423_${id}` : fallback;
    const backKey = `deco423_${id}_back`;
    const sideKey = id === 'calendar' ? 'deco423_wall_calendar_side' : `deco423_${id}_side`;
    let texKey = frontKey;
    let flipX = false;
    let flipY = false;

    if (id === 'calendar') {
      if ((dir === 'right' || dir === 'left') && hasFrame(this.scene, sideKey)) {
        texKey = sideKey;
        flipX = dir === 'left';
      }
    } else if (dir === 'back') {
      if (hasFrame(this.scene, backKey)) texKey = backKey;
      else {
        texKey = frontKey;
        flipX = !sl.floor;
        flipY = sl.floor;
      }
    } else if (dir === 'right') {
      if (hasFrame(this.scene, sideKey)) texKey = sideKey;
    } else if (dir === 'left') {
      if (hasFrame(this.scene, sideKey)) {
        texKey = sideKey;
        flipX = true;
      } else {
        flipX = true;
      }
    }

    applyTex(this.scene, im, texKey);
    im.setFlip(flipX, flipY);
    // Subtle visual distinction when directional art lacks _back/_side variants (P3)
    const lacksDirTex =
      (dir === 'back' && !hasFrame(this.scene, backKey)) ||
      ((dir === 'left' || dir === 'right') && !hasFrame(this.scene, sideKey));
    if (id !== 'calendar' && lacksDirTex && dir === 'back') im.setTint(0xe8e2d8);
    else im.clearTint();

    const fSz = getFrameSize(this.scene, frontKey);
    const curSz = getFrameSize(this.scene, texKey);
    if (fSz && fSz.width && fSz.height && curSz && curSz.height) {
      const targetH = sl.w * TS * (fSz.height / fSz.width);
      const sc = targetH / curSz.height;
      if (sl.floor && (dir === 'left' || dir === 'right')) im.setScale(sc * 0.92, sc * 1.04);
      else im.setScale(sc);
    } else {
      this.fitWidth(im, sl.w);
    }
  }

  refresh(s: GameState, playerX: number, playerY: number, room: string): void {
    const lvl: 1 | 2 = (this.map.lvl419?.house ?? 1) >= 2 ? 2 : 1;
    const z = HOUSE423[lvl];
    const slots = z.slots423 ?? {};
    const props = z.props423 ?? {};

    // Clear previous dynamic furniture solid tiles
    for (const [sx, sy] of this.solidCells) {
      if (this.map.solid[sy]) this.map.solid[sy][sx] = false;
    }
    this.solidCells = [];

    // Hide wall props from inactive house levels, show active house level props (e.g. wall calendar)
    for (const [k, im] of this.wallProps) {
      im.setVisible(k.startsWith(`${z.tex}:`));
    }
    for (const [id, v] of Object.entries(props)) {
      const k = `${z.tex}:${id}`;
      let im = this.wallProps.get(k);
      if (!im && hasFrame(this.scene, v.key)) {
        const depth = v.wall ? v.at[1] * TS - 20 : v.at[1] * TS - 1;
        im = this.fitWidth(
          addImg(this.scene, v.at[0] * TS, v.at[1] * TS, v.key).setOrigin(0.5, 1).setDepth(depth),
          v.w
        );
        this.wallProps.set(k, im);
      }
      if (im) im.setVisible(room === 'house');
    }

    // Also clear default solid footprints on both house zones before re-applying owned furniture
    for (const hz of [HOUSE423[1], HOUSE423[2]]) {
      for (const sl of Object.values(hz.slots423 ?? {})) {
        for (const [sx, sy] of sl.solid) {
          if (this.map.solid[sy]) this.map.solid[sy][sx] = false;
        }
      }
    }

    const doorSet = new Set(z.doors.map(([x, y]) => `${x},${y}`));
    doorSet.add(`${z.arrive[0]},${z.arrive[1]}`);
    const ptx = Math.floor(playerX / TS);
    const pty = Math.floor((playerY - 2) / TS);

    for (const [id, sl] of Object.entries(slots)) {
      const own = isFurnOwned(s, id, sl);
      let im = this.furnSprites.get(id);
      if (!im) {
        const key = hasFrame(this.scene, `deco423_${id}`)
          ? `deco423_${id}`
          : id === 'workbench'
            ? 'h_workbench'
            : id === 'diary'
              ? 'h_diary'
              : id === 'calendar'
                ? (hasFrame(this.scene, 'deco423_wall_calendar') ? 'deco423_wall_calendar' : 'board_calendar')
                : '';
        if (!key || !hasFrame(this.scene, key)) continue;
        im = addImg(this.scene, 0, 0, key).setOrigin(0.5, 1);
        this.furnSprites.set(id, im);
      }

      const dir = getFurnDir(s, lvl, id);
      this.applyVisual(im, id, sl, dir);
      let [lx, ly] = getFurnLocalPos(s, lvl, id, sl);
      // Sanitize invalid/overlapping saved positions on load/refresh (R5-P2 #18)
      if (own && !canPlaceFurnLocal(s, lvl, id, lx, ly)) {
        lx = sl.localAt[0];
        ly = sl.localAt[1];
        if (s.p42.furnPos?.[lvl]) s.p42.furnPos[lvl][id] = [lx, ly];
      }
      const wx = z.img.x0 + lx;
      const wy = z.img.y0 + ly;
      im.setOrigin(0.5, 1)
        .setPosition(wx * TS, wy * TS)
        .setDepth(sl.floor ? -900 : wy * TS + (sl.top ? 0.6 : 0))
        .setVisible(own && room === 'house');

      if (id === 'workbench' || id === 'diary') {
        let sh = this.furnShadows.get(id);
        if (!sh) {
          sh = this.scene.add.ellipse(0, 0, 16, 6, 0x2a180d, 0.24);
          this.furnShadows.set(id, sh);
        }
        sh.setPosition(wx * TS, wy * TS - 1)
          .setSize(Math.max(12, im.displayWidth * 0.86), Math.max(5, im.displayWidth * 0.28))
          .setDepth(wy * TS - 1.5)
          .setVisible(own && room === 'house');
      }

      if (own && sl.hasSolid) {
        const tx = Math.floor(wx);
        const ty = Math.floor(wy - 0.55);
        const sideNarrow = (dir === 'left' || dir === 'right') && sl.w >= 1.4;
        const cells: Array<[number, number]> =
          sl.w >= 1.4 && !sideNarrow ? [[tx - 1, ty], [tx, ty]] : [[tx, ty]];
        for (const [cx, cy] of cells) {
          if (doorSet.has(`${cx},${cy}`)) continue;
          if (cx === ptx && cy === pty) continue;
          if (
            this.map.solid[cy] &&
            cx >= z.img.x0 + 1 &&
            cx <= z.img.x0 + z.img.w - 2 &&
            cy >= z.img.y0 + 5 &&
            cy <= z.img.y0 + z.img.h - 2
          ) {
            this.map.solid[cy][cx] = true;
            this.solidCells.push([cx, cy]);
          }
        }
      }
    }

    // Outdoor TV props (scarecrow, sprinkler) + interactive Pet bowl & ball
    const hasPet = petOwned(s, 'cat') || petOwned(s, 'dog');
    const bowlFilled = (petOwned(s, 'dog') && s.p42.pets.dog.fed) || (petOwned(s, 'cat') && s.p42.pets.cat.fed);
    const bowlTex = !bowlFilled && hasFrame(this.scene, 'pet_bowl_empty') ? 'pet_bowl_empty' : 'p_pet_bowl';
    if (hasPet) {
      this.map.interact['6,6'] = { type: 'petBowl' };
      if (this.map.solid[6]) this.map.solid[6][6] = true;
    } else {
      if (this.map.interact['6,6']?.type === 'petBowl') delete this.map.interact['6,6'];
      if (this.map.solid[6]) this.map.solid[6][6] = false;
    }
    // Clear previous sprinkler interact & solid spot, then register current so player can interact reliably from all 4 sides
    if (this.lastSprinklerKey && this.map.interact[this.lastSprinklerKey]?.type === 'sprinkler') {
      delete this.map.interact[this.lastSprinklerKey];
      this.lastSprinklerKey = null;
    }
    if (this.lastSprinklerSolid) {
      const [lsx, lsy] = this.lastSprinklerSolid;
      if (this.map.solid[lsy]) this.map.solid[lsy][lsx] = false;
      this.lastSprinklerSolid = null;
    }
    const [spTx, spTy] = getSprinklerTile(s);
    if (s.p42.owned.sprinkler) {
      const sx = Math.floor(spTx);
      const sy = Math.floor(spTy);
      const sk = `${sx},${sy}`;
      this.map.interact[sk] = { type: 'sprinkler' };
      this.lastSprinklerKey = sk;
      if (this.map.solid[sy] && !this.map.solid[sy][sx]) {
        this.map.solid[sy][sx] = true;
        this.lastSprinklerSolid = [sx, sy];
      }
    }
    const OUT_PROPS: Array<{ id: string; tex: string; x: number; y: number; wTiles: number; show: boolean }> = [
      { id: 'scarecrow', tex: 'p_scarecrow', x: 7.5 * TS, y: 12.2 * TS, wTiles: 1.05, show: !!s.p42.owned.scarecrow },
      { id: 'sprinkler', tex: 'p_sprinkler', x: spTx * TS, y: spTy * TS, wTiles: 0.9, show: !!s.p42.owned.sprinkler },
      { id: 'pet_bowl', tex: bowlTex, x: 6.5 * TS, y: 6.85 * TS, wTiles: 0.72, show: hasPet },
      { id: 'pet_ball', tex: 'p_petball', x: 10.6 * TS, y: 6.6 * TS, wTiles: 0.52, show: !!s.p42.owned.ball },
    ];
    for (const op of OUT_PROPS) {
      let im = this.outdoorProps.get(op.id);
      if (!im && hasFrame(this.scene, op.tex)) {
        im = this.fitWidth(
          addImg(this.scene, op.x, op.y, op.tex).setOrigin(0.5, 1).setDepth(op.y),
          op.wTiles
        );
        this.outdoorProps.set(op.id, im);
      } else if (im) {
        if (applyTex(this.scene, im, op.tex)) {
          this.fitWidth(im, op.wTiles);
        }
        im.setPosition(op.x, op.y).setDepth(op.y);
      }
      if (im) im.setVisible(room === 'out' && op.show);
    }

    // Outdoor placed decorations (s.p3.deco[]) — resolve DECOS[id].art & mark tiles solid!
    const decos = s.p3?.deco ?? [];
    const dk = decos.map(d => `${d.id}@${d.x},${d.y}`).join(';');
    if (dk !== this.placedDecoKey) {
      this.placedDecoKey = dk;
      for (const im of this.placedDecos) im.destroy();
      this.placedDecos = [];
      for (const d of decos) {
        const def = DECOS[d.id];
        const artKey = def?.art ?? d.id;
        const key = hasFrame(this.scene, artKey)
          ? artKey
          : hasFrame(this.scene, d.id)
            ? d.id
            : '';
        if (!key) continue;
        const sz = getFrameSize(this.scene, key);
        const sc = ((def?.scale ?? 1) * TS) / Math.max(1, sz?.width || 64);
        const im = addImg(this.scene, d.x * TS + 8, (d.y + 1) * TS, key)
          .setOrigin(0.5, 1)
          .setScale(sc)
          .setDepth((d.y + 1) * TS);
        this.placedDecos.push(im);
        if (this.map.solid[d.y]) this.map.solid[d.y][d.x] = true;
      }
    }
    for (const im of this.placedDecos) im.setVisible(room === 'out');
  }

  destroy(): void {
    for (const im of this.furnSprites.values()) im.destroy();
    for (const sh of this.furnShadows.values()) sh.destroy();
    for (const im of this.wallProps.values()) im.destroy();
    for (const im of this.outdoorProps.values()) im.destroy();
    for (const im of this.placedDecos) im.destroy();
    this.furnSprites.clear();
    this.furnShadows.clear();
    this.wallProps.clear();
    this.outdoorProps.clear();
    this.placedDecos = [];
  }
}
