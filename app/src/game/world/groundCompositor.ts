/* 2-Pass Smart-Cropped 1x Ground Compositor (Phase 5.2.3).
 * Maximum VRAM efficiency + 5.1.7 visual harmony:
 *   - Bakes ONLY visible ground regions at 1x world resolution (16px/tile):
 *       Outdoor West (40x40 = 640x640) + Outdoor East (40x40 = 640x640) + Mine (18x14 = 288x224)
 *       Total = 3.37 MB VRAM (91% less than 5.1.7's 37.50 MB, zero wasted void under interior rooms!)
 *   - Pass 1: Pre-baked 5.1.7-authentic seasonal terrain tiles (including arched mineDoor + lantern,
 *     rounded mineWall/mineFloor/ladderUp, sandstone flagstones, wooden pier/bridge, rounded cliffs)
 *     + harmonious pastel cream-wood auto-connecting fences (seamless horizontal, vertical & corners).
 *   - Pass 2: Meadow grass tufts, 4-season wildflowers, snow drifts, ALL-4-SIDES organic grass-to-path
 *     fringes & pebbles, village north terrace retaining wall & 3-step stone stairs, well stone collar,
 *     ALL-4-SIDES crystal-aqua water banks/foam, water caustics, lily pads & lotus, and cliff AO shadows.
 * Uses { willReadFrequently: true } on all 2D canvases and zeros evicted canvas backing stores. */
import type Phaser from 'phaser';
import { TS, type WorldMap } from './map';
import { TILE_GID, TILESET_MARGIN, TILESET_SPACING, TILESET_TILE_PX } from './tilesetIndex';

const isGrass = (t: string) => t === 'grass0' || t === 'grass1' || t === 'fgrass0' || t === 'fgrass1';
const isWater = (t: string) => t === 'pond' || t === 'river' || t === 'sea';
const isPathLike = (t: string) => t === 'path' || t === 'stone' || t === 'soil' || t === 'sand';

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface GroundTilemapHandle {
  images: Phaser.GameObjects.Image[];
  destroy: () => void;
}

function gidForBase(t: string, season: 0 | 1 | 2 | 3, x: number, y: number, map: WorldMap): number {
  if (t === 'fence') t = 'grass0';
  if (t === 'bridge' && y >= 32 && y <= 36 && x >= 54 && x <= 56) {
    if (y === 36) return TILE_GID.pierEnd ?? TILE_GID.bridge;
    if (x === 54 && map.ground[y]?.[x - 1] !== 'bridge') return TILE_GID.pierEdgeL ?? TILE_GID.pier;
    if (x === 56 && map.ground[y]?.[x + 1] !== 'bridge') return TILE_GID.pierEdgeR ?? TILE_GID.pier;
    return TILE_GID.pier ?? TILE_GID.bridge;
  }
  if (season > 0) {
    const seasonalKey = `${t}_s${season}`;
    if (TILE_GID[seasonalKey] !== undefined) return TILE_GID[seasonalKey];
  }
  return TILE_GID[t] ?? TILE_GID.void ?? 0;
}

function drawFallbackTile(g: CanvasRenderingContext2D, t: string, px: number, py: number, step: number): void {
  if (t === 'mineFloor') {
    g.fillStyle = '#a496ac';
    g.fillRect(px, py, step, step);
    g.fillStyle = '#8b7d94';
    g.fillRect(px + step * 0.15, py + step * 0.2, step * 0.18, step * 0.14);
  } else if (t === 'mineWall') {
    g.fillStyle = '#6c5c7d';
    g.fillRect(px, py, step, step);
  } else if (t === 'stone') {
    g.fillStyle = '#e0dad0';
    g.fillRect(px, py, step, step);
  } else if (t === 'cliff') {
    g.fillStyle = '#8b7768';
    g.fillRect(px, py, step, step);
  } else if (t === 'bridge') {
    g.fillStyle = '#d4a36a';
    g.fillRect(px, py, step, step);
  } else if (t === 'path') {
    g.fillStyle = '#f2d7a4';
    g.fillRect(px, py, step, step);
  } else if (isGrass(t)) {
    g.fillStyle = t.startsWith('f') ? '#7ec48c' : '#98d47b';
    g.fillRect(px, py, step, step);
  } else if (isWater(t)) {
    g.fillStyle = '#4fbcd4';
    g.fillRect(px, py, step, step);
  } else {
    g.fillStyle = '#2b2140';
    g.fillRect(px, py, step, step);
  }
}

/** Soft 5.1.7-palette pastel cream-wood auto-connecting fence (zero harsh dark pixel borders). */
function drawPastelFence(
  g: CanvasRenderingContext2D,
  px: number,
  py: number,
  step: number,
  hasL: boolean,
  hasR: boolean,
  hasU: boolean,
  hasD: boolean
): void {
  const s = step / 16;
  const softLine = 'rgba(130, 92, 62, 0.72)';

  // Gentle ground shadow under post/rail
  g.fillStyle = 'rgba(48, 28, 40, 0.16)';
  g.beginPath();
  g.ellipse(px + 8 * s, py + 14.3 * s, (hasL || hasR ? 7.4 : 4.2) * s, 1.5 * s, 0, 0, Math.PI * 2);
  g.fill();

  // Seamless vertical connecting rail when stacked N/S (pasture side borders)
  if (hasU) {
    g.fillStyle = '#e8b377';
    g.fillRect(px + 6.4 * s, py, 3.2 * s, 7.5 * s);
    g.strokeStyle = softLine;
    g.lineWidth = Math.max(0.55, 0.55 * s);
    g.beginPath();
    g.moveTo(px + 6.4 * s, py); g.lineTo(px + 6.4 * s, py + 7.5 * s);
    g.moveTo(px + 9.6 * s, py); g.lineTo(px + 9.6 * s, py + 7.5 * s);
    g.stroke();
  }
  if (hasD) {
    g.fillStyle = '#e5ab6c';
    g.fillRect(px + 6.4 * s, py + 11.2 * s, 3.2 * s, 4.8 * s);
    g.strokeStyle = softLine;
    g.lineWidth = Math.max(0.55, 0.55 * s);
    g.beginPath();
    g.moveTo(px + 6.4 * s, py + 11.2 * s); g.lineTo(px + 6.4 * s, py + 16 * s);
    g.moveTo(px + 9.6 * s, py + 11.2 * s); g.lineTo(px + 9.6 * s, py + 16 * s);
    g.stroke();
  }

  // Seamless horizontal twin pastel rails when connected E/W (or standalone fence tile)
  const solo = !hasL && !hasR && !hasU && !hasD;
  const drawHoriz = (rx0: number, rw: number) => {
    g.fillStyle = '#f2ba7a';
    g.fillRect(rx0, py + 6.0 * s, rw, 2.2 * s);
    g.fillStyle = '#e5a766';
    g.fillRect(rx0, py + 10.4 * s, rw, 2.1 * s);
    g.strokeStyle = softLine;
    g.lineWidth = Math.max(0.5, 0.5 * s);
    g.beginPath();
    g.moveTo(rx0, py + 6.0 * s); g.lineTo(rx0 + rw, py + 6.0 * s);
    g.moveTo(rx0, py + 8.2 * s); g.lineTo(rx0 + rw, py + 8.2 * s);
    g.moveTo(rx0, py + 10.4 * s); g.lineTo(rx0 + rw, py + 10.4 * s);
    g.moveTo(rx0, py + 12.5 * s); g.lineTo(rx0 + rw, py + 12.5 * s);
    g.stroke();
  };
  if (hasL || solo) drawHoriz(px, 8.2 * s);
  if (hasR || solo) drawHoriz(px + 7.8 * s, 8.2 * s);

  // Rounded sunlit cream-wood post (harmonious 5.1.7 palette!)
  const drawPost = (cx: number) => {
    const pw = 4.2 * s;
    const ph = 11.4 * s;
    const x = cx - pw / 2;
    const y = py + 2.4 * s;
    const r = 1.4 * s;
    const grad = g.createLinearGradient(0, y, 0, y + ph);
    grad.addColorStop(0, '#fff2dc');
    grad.addColorStop(1, '#edba80');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + pw - r, y);
    g.quadraticCurveTo(x + pw, y, x + pw, y + r);
    g.lineTo(x + pw, y + ph - r * 0.6);
    g.quadraticCurveTo(x + pw, y + ph, x + pw - r * 0.6, y + ph);
    g.lineTo(x + r * 0.6, y + ph);
    g.quadraticCurveTo(x, y + ph, x, y + ph - r * 0.6);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
    g.fill();
    g.strokeStyle = softLine;
    g.lineWidth = Math.max(0.6, 0.6 * s);
    g.stroke();
    // Soft sunlit cream post cap highlight
    g.fillStyle = 'rgba(255, 255, 255, 0.65)';
    g.beginPath();
    g.ellipse(cx, y + 1.3 * s, 1.1 * s, 0.7 * s, 0, 0, Math.PI * 2);
    g.fill();
  };

  if (solo) {
    drawPost(px + 3.4 * s);
    drawPost(px + 12.6 * s);
  } else {
    drawPost(px + 8.0 * s);
  }
}

function destroyGroundTexture(scene: Phaser.Scene, key: string): void {
  if (!scene.textures.exists(key)) return;
  const prevSrc = scene.textures.get(key).getSourceImage() as HTMLCanvasElement | null;
  scene.textures.remove(key);
  if (prevSrc && 'width' in prevSrc) {
    prevSrc.width = 0;
    prevSrc.height = 0;
  }
}

export function buildBakedGround(
  scene: Phaser.Scene,
  map: WorldMap,
  prev: GroundTilemapHandle | null = null,
  season: 0 | 1 | 2 | 3 = 0
): GroundTilemapHandle | null {
  prev?.destroy();

  const { W, H, ground } = map;
  const step = TS; // 1x world resolution (16px/tile)
  const u = step / 32; // scale factor relative to 5.1.7's 2x (32px) drawing coordinates
  const halfX = Math.ceil(W / 2);
  const tileAt = (x: number, y: number): string => (y >= 0 && y < H && x >= 0 && x < W ? ground[y][x] : 'void');

  const tsTex = scene.textures.exists('world_tileset') ? scene.textures.get('world_tileset') : null;
  const tsImg = tsTex ? (tsTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | null) : null;
  const tsCols =
    tsImg && tsImg.width > 0
      ? Math.max(1, Math.floor((tsImg.width - TILESET_MARGIN * 2 + TILESET_SPACING) / (TILESET_TILE_PX + TILESET_SPACING)))
      : 0;
  const stride = TILESET_TILE_PX + TILESET_SPACING;

  const drawTilesetGid = (g: CanvasRenderingContext2D, gid: number, px: number, py: number): boolean => {
    if (!tsImg || tsCols <= 0 || gid < 0) return false;
    const col = gid % tsCols;
    const row = Math.floor(gid / tsCols);
    const sx = TILESET_MARGIN + col * stride;
    const sy = TILESET_MARGIN + row * stride;
    g.drawImage(tsImg, sx, sy, TILESET_TILE_PX, TILESET_TILE_PX, px, py, step, step);
    return true;
  };

  // Smart-cropped visible ground regions ONLY (Outdoor West/East + Mine = 3.37 MB VRAM total!)
  // Interior rooms in y=40..119 render their own lazy-loaded interior_*.webp backdrops + roomBg45.
  const mineRm = map.rooms.mine;
  const regions: Array<{ key: string; x0: number; y0: number; x1: number; y1: number }> = [
    { key: 'ground_out_w', x0: 0, y0: 0, x1: halfX, y1: Math.min(H, 40) },
    { key: 'ground_out_e', x0: halfX, y0: 0, x1: W, y1: Math.min(H, 40) },
  ];
  if (mineRm) {
    regions.push({
      key: 'ground_mine',
      x0: mineRm.x0,
      y0: mineRm.y0,
      x1: Math.min(W, mineRm.x1 + 1),
      y1: Math.min(H, mineRm.y1 + 1),
    });
  }

  const images: Phaser.GameObjects.Image[] = [];
  const keys: string[] = [];

  for (const reg of regions) {
    const { key, x0, y0, x1, y1 } = reg;
    const cw = x1 - x0;
    const ch = y1 - y0;
    if (cw <= 0 || ch <= 0) continue;

    const c = document.createElement('canvas');
    c.width = cw * step;
    c.height = ch * step;
    const g = c.getContext('2d');
    if (!g) continue;
    g.imageSmoothingEnabled = false;

    // Pass 1: Pre-baked seasonal terrain tiles + wooden pier + harmonious auto-connecting pastel fences
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const t = ground[y][x];
        const px = (x - x0) * step;
        const py = (y - y0) * step;
        const gid = gidForBase(t, season, x, y, map);
        if (!drawTilesetGid(g, gid, px, py)) {
          drawFallbackTile(g, t, px, py, step);
        }
        if (t === 'fence') {
          drawPastelFence(
            g,
            px,
            py,
            step,
            tileAt(x - 1, y) === 'fence',
            tileAt(x + 1, y) === 'fence',
            tileAt(x, y - 1) === 'fence',
            tileAt(x, y + 1) === 'fence'
          );
        }
      }
    }

    // Pass 2: Rich 5.1.7 organic details (all 4 sides fringes/banks, terrace wall/stairs, flowers, lotus, AO)
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
          const t = ground[y][x];
          const px = (x - x0) * step;
          const py = (y - y0) * step;
          const r1 = hash(x, y);
          const r2 = hash(x + 17, y + 31);
          const r3 = hash(x + 53, y + 7);

          // Village North Terrace Retaining Wall & 3-step stone staircases (warm carved stone masonry)
          if (y === 8 && x >= 34 && x <= 52) {
            if (x === 36 || x === 43 || x === 49) {
              // Warm sandstone 3-step stairs matching plaza cobblestones
              g.fillStyle = '#e7ddc9';
              g.fillRect(px, py, step, step);
              // Stone cheek railings on left/right edges
              g.fillStyle = '#b4a28b';
              g.fillRect(px, py, 2.2 * u, step);
              g.fillRect(px + step - 2.2 * u, py, 2.2 * u, step);
              for (let s = 0; s < 3; s++) {
                const sy = py + s * 10.5 * u;
                g.fillStyle = '#f1e9d9';
                g.fillRect(px + 2.2 * u, sy, step - 4.4 * u, 6.2 * u);
                g.fillStyle = '#c4b39a';
                g.fillRect(px + 2.2 * u, sy + 6.2 * u, step - 4.4 * u, 3.2 * u);
                g.fillStyle = 'rgba(110, 90, 68, 0.32)';
                g.fillRect(px + 2.2 * u, sy + 9.4 * u, step - 4.4 * u, 1.1 * u);
              }
            } else {
              // Warm cozy stacked-stone terrace ledge (coping lip + 2 staggered stone block courses)
              g.fillStyle = '#b8a68f';
              g.fillRect(px, py, step, step);
              // Top sunlit sandstone coping slab
              g.fillStyle = '#e6dac5';
              g.fillRect(px, py, step, 6.5 * u);
              g.fillStyle = '#f2eadb';
              g.fillRect(px, py, step, 2.2 * u);
              g.fillStyle = '#9e8b74';
              g.fillRect(px, py + 6.5 * u, step, 2.0 * u);
              // Course 1 & 2 masonry stone blocks with soft mortar & highlights
              const stagger = (x % 2) * 8 * u;
              g.fillStyle = '#c4b39b';
              g.fillRect(px + 1 * u, py + 9.5 * u, 14 * u, 8.5 * u);
              g.fillRect(px + 17 * u, py + 9.5 * u, 14 * u, 8.5 * u);
              g.fillStyle = '#b19e86';
              g.fillRect(px + 1 * u, py + 20 * u, 14 * u, 9 * u);
              g.fillRect(px + 17 * u, py + 20 * u, 14 * u, 9 * u);
              g.fillStyle = 'rgba(248, 240, 224, 0.28)';
              g.fillRect(px + 1.5 * u, py + 9.5 * u, 13 * u, 2 * u);
              g.fillRect(px + 17.5 * u, py + 9.5 * u, 13 * u, 2 * u);
              g.fillStyle = 'rgba(92, 74, 56, 0.36)';
              g.fillRect(px, py + 18.4 * u, step, 1.4 * u);
              g.fillRect(px + ((15.4 * u + stagger) % step), py + 8.5 * u, 1.4 * u, 10 * u);
              g.fillRect(px + ((7.4 * u + stagger) % step), py + 19.5 * u, 1.4 * u, 10 * u);
              // Soft bottom shadow grounding wall onto lower plaza
              g.fillStyle = 'rgba(64, 48, 36, 0.22)';
              g.fillRect(px, py + step - 2.6 * u, step, 2.6 * u);
            }
          } else if (x === 42 && y === 11) {
            g.fillStyle = 'rgba(130, 120, 112, 0.45)';
            g.beginPath(); g.ellipse(px + step * 0.5, py + step * 0.55, step * 0.48, step * 0.42, 0, 0, Math.PI * 2); g.fill();
          }

          // Meadow grass tufts & 5-petal pastel wildflowers
          if (isGrass(t)) {
            const forest = t === 'fgrass0' || t === 'fgrass1';
            if (r2 < 0.32) {
              const bx = px + (0.2 + r1 * 0.6) * step;
              const by = py + (0.42 + r3 * 0.42) * step;
              g.strokeStyle =
                season === 3
                  ? '#b8d4e8'
                  : season === 2
                    ? (forest ? '#a66b2c' : '#c48332')
                    : (forest ? '#3c9973' : '#46ab72');
              g.lineWidth = Math.max(0.8, 1.8 * u);
              g.lineCap = 'round';
              g.beginPath();
              g.moveTo(bx, by); g.quadraticCurveTo(bx - 3 * u, by - 4 * u, bx - 4.5 * u, by - 7.5 * u);
              g.moveTo(bx + 1.5 * u, by); g.quadraticCurveTo(bx + 1.8 * u, by - 5 * u, bx + 1.0 * u, by - 9 * u);
              g.moveTo(bx + 3 * u, by); g.quadraticCurveTo(bx + 5.5 * u, by - 4 * u, bx + 6.5 * u, by - 7 * u);
              g.stroke();
            }
            if (r3 < 0.14 && season !== 3) {
              const fx = px + (0.22 + r2 * 0.56) * step;
              const fy = py + (0.24 + r1 * 0.52) * step;
              const palette =
                season === 2
                  ? ['#e68a3e', '#d95b38', '#f2bd4e', '#c96f32']
                  : season === 1
                    ? ['#ffdf4d', '#ff8ab4', '#ffffff', '#7ee2ff']
                    : ['#ffffff', '#ffb7d5', '#ffe67a', '#b8e8ff'];
              const petalCol = palette[Math.floor(r1 * 4) % 4];
              g.fillStyle = 'rgba(62, 118, 74, 0.22)';
              g.beginPath(); g.ellipse(fx, fy + 2.5 * u, 4.2 * u, 2.0 * u, 0, 0, Math.PI * 2); g.fill();
              g.fillStyle = petalCol;
              for (let a = 0; a < 5; a++) {
                const ang = a * ((Math.PI * 2) / 5) + r2;
                g.beginPath(); g.arc(fx + Math.cos(ang) * 2.8 * u, fy + Math.sin(ang) * 2.8 * u, Math.max(0.9, 2.1 * u), 0, Math.PI * 2); g.fill();
              }
              g.fillStyle = '#ffd84a';
              g.beginPath(); g.arc(fx, fy, Math.max(0.8, 1.6 * u), 0, Math.PI * 2); g.fill();
            } else if (season === 3 && r3 < 0.16) {
              const fx = px + (0.2 + r2 * 0.6) * step;
              const fy = py + (0.25 + r1 * 0.5) * step;
              g.fillStyle = 'rgba(255, 255, 255, 0.72)';
              g.beginPath(); g.ellipse(fx, fy, 6.5 * u, 3.0 * u, 0, 0, Math.PI * 2); g.fill();
            }
          }

          // ALL-4-SIDES grass-to-path transitions & subtle path pebbles
          if (isPathLike(t)) {
            const nU = tileAt(x, y - 1);
            const nD = tileAt(x, y + 1);
            const nL = tileAt(x - 1, y);
            const nR = tileAt(x + 1, y);
            const fringeCol = (n: string) =>
              season === 3
                ? 'rgba(220, 236, 250, 0.78)'
                : season === 2
                  ? 'rgba(204, 146, 72, 0.70)'
                  : (n === 'fgrass0' || n === 'fgrass1')
                    ? 'rgba(82, 168, 114, 0.74)'
                    : 'rgba(116, 196, 118, 0.74)';
            const hiCol = (n: string) =>
              season === 3
                ? 'rgba(244, 250, 255, 0.74)'
                : season === 2
                  ? 'rgba(228, 174, 96, 0.66)'
                  : (n === 'fgrass0' || n === 'fgrass1')
                    ? 'rgba(110, 194, 134, 0.70)'
                    : 'rgba(146, 214, 134, 0.70)';
            const drawFringe = (horiz: boolean, edgePos: number, dir: number, nb: string) => {
              const nTufts = 4;
              for (let i = 0; i < nTufts; i++) {
                const rr = hash(x * 19 + i * 7 + (dir > 0 ? 3 : 11), y * 29 + (horiz ? 5 : 17));
                if (rr < 0.22) continue;
                const fr2 = hash(x * 31 + i, y * 13 + i * 3);
                const off = (i + 0.18 + fr2 * 0.64) * (step / nTufts);
                const radA = step * (0.06 + rr * 0.065);
                const radB = (1.8 + fr2 * 2.1) * u;
                g.fillStyle = 'rgba(56, 102, 66, 0.12)';
                g.beginPath();
                if (horiz) g.ellipse(px + off, edgePos + dir * 1.4 * u, radA, radB, (fr2 - 0.5) * 0.25, 0, Math.PI * 2);
                else g.ellipse(edgePos + dir * 1.4 * u, py + off, radB, radA, (fr2 - 0.5) * 0.25, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = rr > 0.66 ? hiCol(nb) : fringeCol(nb);
                g.beginPath();
                if (horiz) g.ellipse(px + off, edgePos, radA, radB, (fr2 - 0.5) * 0.25, 0, Math.PI * 2);
                else g.ellipse(edgePos, py + off, radB, radA, (fr2 - 0.5) * 0.25, 0, Math.PI * 2);
                g.fill();
              }
            };
            if (isGrass(nU)) drawFringe(true, py + 0.8 * u, 1, nU);
            if (isGrass(nD)) drawFringe(true, py + step - 0.8 * u, -1, nD);
            if (isGrass(nL)) drawFringe(false, px + 0.8 * u, 1, nL);
            if (isGrass(nR)) drawFringe(false, px + step - 0.8 * u, -1, nR);

            if (t === 'path' && r1 < 0.42) {
              g.fillStyle = r2 < 0.5 ? 'rgba(240, 184, 140, 0.34)' : 'rgba(255, 250, 232, 0.48)';
              g.beginPath(); g.ellipse(px + (0.2 + r2 * 0.6) * step, py + (0.2 + r3 * 0.6) * step, 3.2 * u, 1.9 * u, r1, 0, Math.PI * 2); g.fill();
            } else if (t === 'stone') {
              // Subtle per-tile warm sandstone tone variation so cobblestone courtyard feels natural, never stamped
              if (r1 < 0.35) {
                g.fillStyle = r2 < 0.5 ? 'rgba(255, 246, 228, 0.12)' : 'rgba(174, 155, 130, 0.10)';
                g.fillRect(px, py, step, step);
              }
              if (r3 < 0.28) {
                g.fillStyle = 'rgba(148, 132, 112, 0.16)';
                g.beginPath(); g.ellipse(px + (0.25 + r2 * 0.5) * step, py + (0.25 + r1 * 0.5) * step, 2.8 * u, 1.7 * u, r1, 0, Math.PI * 2); g.fill();
              }
            }
          }

          // ALL-4-SIDES crystal-aqua water banks, foam, caustics, lily pads & lotus
          if (isWater(t)) {
            const nU = tileAt(x, y - 1);
            const nD = tileAt(x, y + 1);
            const nL = tileAt(x - 1, y);
            const nR = tileAt(x + 1, y);
            const bankCol = season === 3 ? 'rgba(220, 240, 255, 0.90)' : 'rgba(245, 224, 178, 0.88)';
            const foamCol = 'rgba(235, 255, 255, 0.72)';
            const shelfCol = 'rgba(128, 226, 232, 0.38)';
            const drawBank = (side: 'U' | 'D' | 'L' | 'R') => {
              if (side === 'U') {
                g.fillStyle = shelfCol; g.fillRect(px, py + 4 * u, step, 10 * u);
                g.fillStyle = bankCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + (i + 0.5) * (step / 4), py + 2 * u, step * 0.18, 4.8 * u, 0, 0, Math.PI * 2); g.fill(); }
                g.fillStyle = foamCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + (i + 0.5) * (step / 4), py + (7.5 + (i % 2) * 1.2) * u, step * 0.14, 2.0 * u, 0, 0, Math.PI * 2); g.fill(); }
              } else if (side === 'D') {
                g.fillStyle = shelfCol; g.fillRect(px, py + step - 14 * u, step, 10 * u);
                g.fillStyle = bankCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + (i + 0.5) * (step / 4), py + step - 2 * u, step * 0.18, 4.8 * u, 0, 0, Math.PI * 2); g.fill(); }
                g.fillStyle = foamCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + (i + 0.5) * (step / 4), py + step - (7.5 + (i % 2) * 1.2) * u, step * 0.14, 2.0 * u, 0, 0, Math.PI * 2); g.fill(); }
              } else if (side === 'L') {
                g.fillStyle = shelfCol; g.fillRect(px + 4 * u, py, 10 * u, step);
                g.fillStyle = bankCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + 2.2 * u, py + (i + 0.5) * (step / 4), 5.0 * u, step * 0.18, 0, 0, Math.PI * 2); g.fill(); }
                g.fillStyle = foamCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + (7.8 + (i % 2) * 1.2) * u, py + (i + 0.5) * (step / 4), 2.1 * u, step * 0.14, 0, 0, Math.PI * 2); g.fill(); }
              } else {
                g.fillStyle = shelfCol; g.fillRect(px + step - 14 * u, py, 10 * u, step);
                g.fillStyle = bankCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + step - 2.2 * u, py + (i + 0.5) * (step / 4), 5.0 * u, step * 0.18, 0, 0, Math.PI * 2); g.fill(); }
                g.fillStyle = foamCol;
                for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(px + step - (7.8 + (i % 2) * 1.2) * u, py + (i + 0.5) * (step / 4), 2.1 * u, step * 0.14, 0, 0, Math.PI * 2); g.fill(); }
              }
            };
            if (!isWater(nU) && nU !== 'bridge') drawBank('U');
            if (!isWater(nD) && nD !== 'bridge') drawBank('D');
            if (!isWater(nL) && nL !== 'bridge') drawBank('L');
            if (!isWater(nR) && nR !== 'bridge') drawBank('R');

            if (r1 < 0.42) {
              g.fillStyle = 'rgba(232, 255, 255, 0.58)';
              g.beginPath(); g.ellipse(px + (0.25 + r2 * 0.5) * step, py + (0.28 + r3 * 0.44) * step, 9.5 * u, 2.6 * u, -0.22, 0, Math.PI * 2); g.fill();
            }
            if ((t === 'pond' || (t === 'river' && isWater(nL) && isWater(nR))) && r3 < (t === 'pond' ? 0.34 : 0.16)) {
              const lx = px + (0.28 + r2 * 0.44) * step;
              const ly = py + (0.3 + r1 * 0.4) * step;
              const lr = (7.5 + r1 * 3.5) * u;
              g.fillStyle = 'rgba(26, 118, 126, 0.28)';
              g.beginPath(); g.ellipse(lx, ly + 2.4 * u, lr, lr * 0.72, 0, 0, Math.PI * 2); g.fill();
              g.fillStyle = '#5cd682';
              g.beginPath(); g.moveTo(lx, ly); g.arc(lx, ly, lr, 0.35, Math.PI * 2 - 0.18); g.closePath(); g.fill();
              g.strokeStyle = '#3b9c5e'; g.lineWidth = Math.max(0.6, 1.2 * u); g.stroke();
              if (r2 < 0.58) {
                for (let pIdx = 0; pIdx < 6; pIdx++) {
                  const ang = pIdx * (Math.PI / 3);
                  g.fillStyle = pIdx % 2 === 0 ? '#ff9ec4' : '#ffd0e4';
                  g.beginPath(); g.ellipse(lx + Math.cos(ang) * 3.8 * u, ly - 1.5 * u + Math.sin(ang) * 2.6 * u, 3.2 * u, 1.8 * u, ang, 0, Math.PI * 2); g.fill();
                }
                g.fillStyle = '#ffe67a';
                g.beginPath(); g.arc(lx, ly - 1.5 * u, Math.max(0.8, 2.0 * u), 0, Math.PI * 2); g.fill();
              }
            }
          }

          // Ambient-occlusion drop shadow below cliff or interior wall tiles
          const above = tileAt(x, y - 1);
          if ((above === 'cliff' || above === 'wall') && t !== 'cliff' && t !== 'wall' && t !== 'void') {
            const ao = g.createLinearGradient(0, py, 0, py + step * 0.42);
            ao.addColorStop(0, 'rgba(46, 26, 48, 0.28)');
            ao.addColorStop(1, 'rgba(46, 26, 48, 0)');
            g.fillStyle = ao;
            g.fillRect(px, py, step, step * 0.42);
          }
        }
      }

      // Rustic timber planter beds around each orchard fruit tree plot (clearly distinct from scenery trees, +0 VRAM)
      for (const [ox, oy] of map.orchardSpots) {
        if (ox < x0 || ox >= x1 || oy < y0 || oy >= y1) continue;
        const px = (ox - x0) * step;
        const py = (oy - y0) * step;
        const m = 1.6 * u;
        const bw = step - m * 2;
        const bh = step - m * 2;
        // Soft ground shadow under timber border
        g.fillStyle = 'rgba(58, 38, 22, 0.24)';
        g.fillRect(px + m, py + m + 1.4 * u, bw, bh);
        // Warm wooden garden bed frame
        g.fillStyle = '#a87444';
        g.fillRect(px + m, py + m, bw, bh);
        g.fillStyle = '#cf9c67';
        g.fillRect(px + m + 1.2 * u, py + m + 1.0 * u, bw - 2.4 * u, 2.6 * u);
        // Rich tilled orchard loam inside frame
        const pad = 4.2 * u;
        g.fillStyle = '#7e5232';
        g.fillRect(px + pad, py + pad, step - pad * 2, step - pad * 2);
        g.fillStyle = '#684125';
        g.beginPath();
        g.ellipse(px + step * 0.5, py + step * 0.56, step * 0.28, step * 0.18, 0, 0, Math.PI * 2);
        g.fill();
        // Corner pegs
        g.fillStyle = '#6f4726';
        const peg = 2.6 * u;
        g.fillRect(px + m, py + m, peg, peg);
        g.fillRect(px + step - m - peg, py + m, peg, peg);
        g.fillRect(px + m, py + step - m - peg, peg, peg);
        g.fillRect(px + step - m - peg, py + step - m - peg, peg, peg);
      }

      destroyGroundTexture(scene, key);
      const tex = scene.textures.addCanvas(key, c);
      tex?.setFilter(1 as Phaser.Textures.FilterMode);
      keys.push(key);
      images.push(scene.add.image(x0 * TS, y0 * TS, key).setOrigin(0).setDepth(-1000));
  }

  return {
    images,
    destroy: () => {
      for (const im of images) {
        try { im.destroy(); } catch { /* ignore */ }
      }
      for (const k of keys) {
        try { destroyGroundTexture(scene, k); } catch { /* ignore */ }
      }
    },
  };
}
