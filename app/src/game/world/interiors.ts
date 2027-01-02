/* Interior Foreground Counter Layers & Incubator Visuals (Phase 5.2 Lazy-Load Refactor).
 * - Loads ONLY the active room's backdrop (and *_front.webp for shops) on demand from public/assets/interiors/.
 * - Unloads all inactive interior textures via textures.remove() (zeroing any HTMLCanvasElement backing store)
 *   saving ~80–86 MB of WebGL VRAM while outdoors, in the mine, or at sea.
 * - Keeps Bug #17 incubator dedup & STD canonical 4:3 shop counter depth slices intact. */
import type Phaser from 'phaser';
import type { AllNpcId, GameState } from '../../core';
import {
  type BackdropRectTiles,
  cleanupIncubatorDialTextures,
  computeStopwatchBlink,
  ensureIncubatorDialTexture,
  resolveIncubatorDialLayout,
  summarizeIncubatorDial,
} from './incubatorDial';
import { TS, type WorldMap } from './map';
import { HOUSE423, ZONES419 } from './roomZones';

/** Canonical normalized coordinates matching public/assets/interiors/<room>.webp (1024x768, 4:3).
 * Measured from master template ink outlines: wallFloor=0.359, cntTop=0.440, cntLip=0.497, cntBase=0.578.
 * Invariant: counterBackY < npcFeetY < depth < playerMinY. */
export const SHOP_LAYOUT_STD = {
  counterX0: 0.180,
  counterX1: 0.820,
  counterBackRelY: 0.440,
  counterLipRelY: 0.497,
  counterBaseRelY: 0.578,
  npcStandRelX: 0.500,
  npcFeetRelY: 0.530,
  depthRelY: 0.562,
} as const;

export const SHOP_ROOMS = ['shop', 'clinic', 'smithy', 'restaurant', 'tent', 'hut', 'carpenter', 'rancher'] as const;

export const SHOP_NPC_ROOM: Partial<Record<AllNpcId, string>> = {
  pha: 'shop',
  vet: 'clinic',
  smith: 'smithy',
  cook: 'restaurant',
  teller: 'tent',
  fisher: 'hut',
  carpenter: 'carpenter',
  rancher: 'rancher',
};

interface CounterSliceDef {
  room: string;
  tex: string;
  x0: number;
  y0: number;
  w: number;
  h: number;
  depth: number;
}

/** Standard counter definitions derived from a single geometry contract (zero per-shop crops or ellipseClip hacks). */
export const ALL_SHOP_COUNTERS: CounterSliceDef[] = [
  { room: 'shop',       tex: 'interior_shop',       x0: 36,         y0: 42, w: 12,         h: 9, depth: (42 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
  { room: 'clinic',     tex: 'interior_clinic',     x0: 1,          y0: 57, w: 12,         h: 9, depth: (57 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
  { room: 'smithy',     tex: 'interior_smithy',     x0: 16,         y0: 57, w: 12,         h: 9, depth: (57 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
  { room: 'restaurant', tex: 'interior_restaurant', x0: 31,         y0: 57, w: 12,         h: 9, depth: (57 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
  { room: 'tent',       tex: 'interior_tent',       x0: 46,         y0: 57, w: 12,         h: 9, depth: (57 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
  { room: 'hut',        tex: 'interior_hut',        x0: 61,         y0: 57, w: 12,         h: 9, depth: (57 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
  { room: 'carpenter',  tex: 'interior_carpenter',  x0: 1,          y0: 69, w: 12,         h: 9, depth: (69 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
  { room: 'rancher',    tex: 'interior_rancher',    x0: 16,         y0: 69, w: 12,         h: 9, depth: (69 + 9 * SHOP_LAYOUT_STD.depthRelY) * TS },
];

export interface RoomAssetSpec {
  texKey: string;
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  isFront?: boolean;
}

function getBaseUrl(): string {
  const baseUrl = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

function removeTextureSafe(scene: Phaser.Scene, key: string): void {
  if (!scene.textures?.exists(key)) return;
  try {
    const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement | HTMLImageElement | null;
    scene.textures.remove(key);
    if (src && typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement) {
      src.width = 0;
      src.height = 0;
    }
  } catch {
    // ignore if texture manager already torn down
  }
}

export class InteriorRenderer {
  private bgSprites = new Map<string, Phaser.GameObjects.Image>();
  private counterSlices = new Map<string, Phaser.GameObjects.Image>();
  private activeTexKeys = new Set<string>();
  private activeRoom = '';
  private loadEpoch = 0;
  private incDial: Phaser.GameObjects.Image | null = null;
  private incDialKey = '';
  private incWatchDot: Phaser.GameObjects.Arc | null = null;
  private legacyIncSprite: Phaser.GameObjects.Image | null = null;

  constructor(private scene: Phaser.Scene, private map: WorldMap) {}

  /** Resolves the exact interior WebP assets required for `room` at its current upgrade level. */
  resolveRoomAssets(room: string): RoomAssetSpec[] {
    if (!room || room === 'out' || room === 'mine') return [];
    const base = `${getBaseUrl()}assets/interiors/`;
    const out: RoomAssetSpec[] = [];

    if (room === 'house') {
      const lv = (this.map.lvl419?.house ?? 1) >= 2 ? 2 : 1;
      const z = HOUSE423[lv];
      const stem = z.tex.replace(/^interior_/, '');
      out.push({
        texKey: z.tex,
        url: `${base}${stem}.webp`,
        x: z.img.x0 * TS,
        y: z.img.y0 * TS,
        w: z.img.w * TS,
        h: z.img.h * TS,
        depth: -950,
      });
      return out;
    }

    if (room === 'coop') {
      const lv = this.map.coopLayout.level ?? this.map.lvl419?.coop ?? 1;
      if (lv >= 3) {
        const z = ZONES419.coop3;
        out.push({ texKey: z.tex, url: `${base}coop24.webp`, x: z.img.x0 * TS, y: z.img.y0 * TS, w: z.img.w * TS, h: z.img.h * TS, depth: -950 });
      } else if (lv === 2) {
        const z = ZONES419.coop2;
        out.push({ texKey: z.tex, url: `${base}coop16.webp`, x: z.img.x0 * TS, y: z.img.y0 * TS, w: z.img.w * TS, h: z.img.h * TS, depth: -950 });
      } else {
        const info = this.map.interiors.coop;
        if (info) {
          out.push({ texKey: 'interior_coop418', url: `${base}coop418.webp`, x: info.x0 * TS, y: info.y0 * TS, w: info.w * TS, h: info.h * TS, depth: -999 });
        }
      }
      return out;
    }

    if (room === 'barn') {
      const lv = this.map.lvl419?.barn ?? 1;
      if (lv >= 2) {
        const z = ZONES419.barn2;
        out.push({ texKey: z.tex, url: `${base}barn8.webp`, x: z.img.x0 * TS, y: z.img.y0 * TS, w: z.img.w * TS, h: z.img.h * TS, depth: -950 });
      } else {
        const info = this.map.interiors.barn;
        if (info) {
          out.push({ texKey: 'interior_barn', url: `${base}barn.webp`, x: info.x0 * TS, y: info.y0 * TS, w: info.w * TS, h: info.h * TS, depth: -999 });
        }
      }
      return out;
    }

    const info = this.map.interiors[room];
    if (info) {
      const texKey = info.tex ?? `interior_${room}`;
      out.push({
        texKey,
        url: `${base}${room}.webp`,
        x: info.x0 * TS,
        y: info.y0 * TS,
        w: info.w * TS,
        h: info.h * TS,
        depth: -999,
      });
    }
    const counter = ALL_SHOP_COUNTERS.find(c => c.room === room);
    if (counter) {
      out.push({
        texKey: `${counter.tex}_front`,
        url: `${base}${room}_front.webp`,
        x: counter.x0 * TS,
        y: counter.y0 * TS,
        w: counter.w * TS,
        h: counter.h * TS,
        depth: counter.depth,
        isFront: true,
      });
    }
    return out;
  }

  build(): void {
    this.ensureIncubatorObjects();
  }

  private ensureIncubatorObjects(): void {
    if (this.incDial && this.incWatchDot) return;
    const initLayout = this.getCoopDialLayout();
    const ipy = this.map.coopLayout.incubator[1] * TS + 10;
    const initSummary = summarizeIncubatorDial({ slots: 1, eggs: [] });
    const initKey = ensureIncubatorDialTexture(this.scene, initSummary);
    this.incDialKey = initKey;
    this.incDial = this.scene.add
      .image(initLayout.x, initLayout.y, initKey)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(initLayout.size, initLayout.height)
      .setAngle(initLayout.angle)
      .setDepth(ipy + 14)
      .setVisible(false);
    this.incWatchDot = this.scene.add
      .circle(initLayout.crownX, initLayout.crownY, initLayout.crownRadius, 0xffe46b, 1)
      .setStrokeStyle(0.32, 0xa84b10, 0.95)
      .setDepth(ipy + 16)
      .setVisible(false);
  }

  /** Lazily loads textures for `room` and immediately unloads all inactive interior textures from VRAM. */
  syncActiveRoom(room: string): void {
    this.activeRoom = room;
    const needed = this.resolveRoomAssets(room);
    const neededKeys = new Set(needed.map(a => a.texKey));
    const epoch = ++this.loadEpoch;

    // Destroy sprites whose textures are no longer needed and remove those textures from GPU VRAM
    for (const [key, im] of this.bgSprites.entries()) {
      if (!neededKeys.has(key)) {
        im.destroy();
        this.bgSprites.delete(key);
      }
    }
    for (const [rmKey, im] of this.counterSlices.entries()) {
      const stillNeeded = needed.some(a => a.isFront && rmKey === room);
      if (!stillNeeded) {
        im.destroy();
        this.counterSlices.delete(rmKey);
      }
    }
    for (const oldKey of Array.from(this.activeTexKeys)) {
      if (!neededKeys.has(oldKey)) {
        removeTextureSafe(this.scene, oldKey);
        this.activeTexKeys.delete(oldKey);
      }
    }

    // Mount or asynchronously fetch each needed asset for the active room
    for (const asset of needed) {
      const mount = () => {
        if (this.loadEpoch !== epoch || !this.scene.textures?.exists(asset.texKey)) return;
        this.activeTexKeys.add(asset.texKey);
        if (asset.isFront) {
          if (this.counterSlices.has(room)) return;
          const img = this.scene.add
            .image(asset.x, asset.y, asset.texKey)
            .setOrigin(0)
            .setDisplaySize(asset.w, asset.h)
            .setDepth(asset.depth);
          this.counterSlices.set(room, img);
        } else {
          if (this.bgSprites.has(asset.texKey)) return;
          const img = this.scene.add
            .image(asset.x, asset.y, asset.texKey)
            .setOrigin(0)
            .setDisplaySize(asset.w, asset.h)
            .setDepth(asset.depth);
          this.bgSprites.set(asset.texKey, img);
        }
      };

      if (this.scene.textures.exists(asset.texKey)) {
        mount();
        continue;
      }

      const imgEl = new Image();
      imgEl.decoding = 'async';
      imgEl.onload = () => {
        if (this.loadEpoch !== epoch || !this.scene?.textures) return;
        if (!this.scene.textures.exists(asset.texKey)) {
          this.scene.textures.addImage(asset.texKey, imgEl);
        }
        mount();
      };
      imgEl.onerror = () => {
        // Fallback for coop Lv1 legacy filename if coop418 missing
        if (asset.texKey === 'interior_coop418' && this.loadEpoch === epoch) {
          const fb = new Image();
          fb.onload = () => {
            if (this.loadEpoch !== epoch || !this.scene?.textures) return;
            if (!this.scene.textures.exists(asset.texKey)) {
              this.scene.textures.addImage(asset.texKey, fb);
            }
            mount();
          };
          fb.src = `${getBaseUrl()}assets/interiors/coop.webp`;
        }
      };
      imgEl.src = asset.url;
    }

    this.ensureIncubatorObjects();
  }

  /** Releases ALL interior textures from VRAM (called when launching FishingScene or tearing down). */
  unloadAll(): void {
    this.loadEpoch++;
    for (const im of this.bgSprites.values()) im.destroy();
    this.bgSprites.clear();
    for (const im of this.counterSlices.values()) im.destroy();
    this.counterSlices.clear();
    for (const key of Array.from(this.activeTexKeys)) {
      removeTextureSafe(this.scene, key);
      this.activeTexKeys.delete(key);
    }
    // R6B-P3-21 fix: destroy dial GameObjects BEFORE removing canvas textures so Phaser never reads a null frame!
    if (this.incDial) { this.incDial.destroy(); this.incDial = null; }
    if (this.incWatchDot) { this.incWatchDot.destroy(); this.incWatchDot = null; }
    this.incDialKey = '';
    cleanupIncubatorDialTextures(this.scene);
  }

  getActiveTextureKeys(): string[] {
    return Array.from(this.activeTexKeys);
  }

  /** Resolves the active coop backdrop rectangle & pixel-anchored incubator dial layout for Coop Lv1/Lv2/Lv3. */
  private getCoopDialLayout() {
    const lvl = this.map.coopLayout.level ?? 1;
    const imgRect: BackdropRectTiles =
      lvl >= 3
        ? ZONES419.coop3.img
        : lvl === 2
          ? ZONES419.coop2.img
          : this.map.interiors.coop;
    return resolveIncubatorDialLayout(lvl, imgRect, TS);
  }

  refreshTextures(): void {
    if (this.incDial) { this.incDial.destroy(); this.incDial = null; this.incDialKey = ''; }
    if (this.incWatchDot) { this.incWatchDot.destroy(); this.incWatchDot = null; }
    cleanupIncubatorDialTextures(this.scene);
    this.ensureIncubatorObjects();
    if (this.activeRoom) this.syncActiveRoom(this.activeRoom);
  }

  /** Returns the world-space counter bounding box (not the full transparent 1024x768 layer) for QA verification. */
  getCounterSliceInfo(room: string): { x: number; y: number; w: number; h: number; depth: number } | null {
    const img = this.counterSlices.get(room);
    const def = ALL_SHOP_COUNTERS.find(c => c.room === room);
    if (!img || !def) return null;
    return {
      x: (def.x0 + def.w * SHOP_LAYOUT_STD.counterX0) * TS,
      y: (def.y0 + def.h * SHOP_LAYOUT_STD.counterBackRelY) * TS,
      w: def.w * (SHOP_LAYOUT_STD.counterX1 - SHOP_LAYOUT_STD.counterX0) * TS,
      h: def.h * (SHOP_LAYOUT_STD.counterBaseRelY - SHOP_LAYOUT_STD.counterBackRelY) * TS,
      depth: img.depth,
    };
  }

  getCounterSliceEntries(): Array<{ room: string; x: number; y: number; w: number; h: number; depth: number }> {
    const out: Array<{ room: string; x: number; y: number; w: number; h: number; depth: number }> = [];
    for (const room of this.counterSlices.keys()) {
      const info = this.getCounterSliceInfo(room);
      if (info) out.push({ room, ...info });
    }
    return out;
  }

  /** Bug #17 fix: ensure any duplicate prop incubator is hidden on ALL coop levels (>= 1). */
  setLegacyIncubator(sprite: Phaser.GameObjects.Image | null): void {
    this.legacyIncSprite = sprite;
    if (this.legacyIncSprite) this.legacyIncSprite.setVisible(false);
  }

  updateIncubator(s: GameState | null, room: string, timeMs: number): void {
    // Always keep duplicate prop hidden across coop Lv1, Lv2, Lv3
    if (this.legacyIncSprite) this.legacyIncSprite.setVisible(false);

    const active = !!(s && room === 'coop' && s.incubator.length > 0);
    if (!active || !s) {
      if (this.incDial) this.incDial.setVisible(false);
      if (this.incWatchDot) this.incWatchDot.setVisible(false);
      return;
    }

    this.ensureIncubatorObjects();
    const layout = this.getCoopDialLayout();
    const ipy = this.map.coopLayout.incubator[1] * TS + 10;
    const summary = summarizeIncubatorDial({
      slots: s.coop.incubatorSlots,
      eggs: s.incubator,
    });
    const minDays = summary.minDays;
    const bobY = Math.sin(timeMs / 540) * 0.75;
    if (this.incDial) {
      if (this.incDialKey !== summary.textureKey || !this.scene.textures.exists(this.incDialKey)) {
        const texKey = ensureIncubatorDialTexture(this.scene, summary);
        this.incDial.setTexture(texKey);
        this.incDialKey = texKey;
        // R6B-P3-21 fix: remove superseded dial textures immediately so TextureManager never accumulates
        cleanupIncubatorDialTextures(this.scene, texKey);
      }
      this.incDial
        .setPosition(layout.x, layout.y + bobY)
        .setAngle(layout.angle)
        .setDisplaySize(layout.size, layout.height)
        .setDepth(ipy + 14)
        .setVisible(true);
    }
    // Crisp blinking indicator lamp anchored to the top-right wooden corner of the plaque
    const blink = computeStopwatchBlink(timeMs, minDays);
    if (this.incWatchDot) {
      this.incWatchDot
        .setPosition(layout.crownX, layout.crownY + bobY)
        .setRadius(layout.crownRadius)
        .setAlpha(blink.alpha)
        .setDepth(ipy + 16)
        .setVisible(minDays > 0);
    }
  }
}
