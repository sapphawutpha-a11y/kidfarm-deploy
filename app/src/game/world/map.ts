/* World Tilemap, Interiors & BFS Pathing (Phase 5.0).
 * Fixes Phase 4.36:
 *   #18 House Lv2 default lamp slot shifted clear of bed/pillow R(16,7,18,9) -> [14.0, 9.8]
 *   #20 isWater() and nearestWalkable() helpers shared by player, NPCs, spirits, and pets. */
import { BALANCE, PASTURE2 } from '../../core';
import { ROOM_PROFILES } from './roomProfiles';
import { carveAllZones, type Base419Snapshot } from './roomZones';

export const TS = 16;
export const MAP_W = 80;
export const MAP_H = 120;

export interface DoorTarget {
  to: [number, number];
  room: string;
}

export interface DecorItem {
  key: string;
  x: number;
  y: number;
  anchorBottom?: boolean;
  flat?: boolean;
  front?: boolean;
  spouseOnly?: boolean;
}

export interface InteractObj {
  type: string;
  npc?: string;
  room?: string;
  i?: number;
  idx?: number;
  x?: number;
  y?: number;
}

export interface RoomRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  outdoor?: boolean;
}

export interface FurnSlotDef {
  at: [number, number];
  localAt: [number, number];
  w: number;
  solid: Array<[number, number]>;
  hasSolid: boolean;
  floor: boolean;
  top: boolean;
  alwaysOwned: boolean;
}

export interface HouseZoneDef {
  tex: string;
  x0: number;
  y0: number;
  w: number;
  h: number;
  arrive: [number, number];
  spawn: [number, number];
  spouse: [number, number];
  doors: Array<[number, number]>;
  slots: Record<string, FurnSlotDef>;
}

export interface WorldMap {
  TS: number;
  W: number;
  H: number;
  ground: string[][];
  solid: boolean[][];
  water: Array<Array<string | null>>;
  npcOnly: boolean[][];
  decor: DecorItem[];
  interact: Record<string, InteractObj>;
  doors: Record<string, DoorTarget>;
  fieldTiles: Set<string>;
  field2Tiles: Array<[number, number]>;
  rooms: Record<string, RoomRect>;
  areas: Record<string, RoomRect & { room: string }>;
  spots: Record<string, [number, number]>;
  wildSpots: Array<[number, number]>;
  forageSpots: Array<[number, number]>;
  orchardSpots: Array<[number, number]>;
  mineCells: Array<[number, number]>;
  chopTrees: Array<{ x: number; y: number; key: string }>;
  spawn: { x: number; y: number; room: string };
  interiors: Record<string, { x0: number; y0: number; w: number; h: number; tex?: string }>;
  houseZones: Record<1 | 2, HouseZoneDef>;
  coopLayout: {
    trough: Array<[number, number]>;
    nests: Array<[number, number]>;
    nestSpots: Array<[number, number]>;
    incubator: [number, number];
    mill: [number, number];
    doorToggle: [number, number];
    sign: [number, number];
    floor: { x0: number; y0: number; x1: number; y1: number };
    troughArt: { x: number; y: number; w: number; h: number };
    troughArts?: Array<{ x: number; y: number; w: number; h: number }>;
    sw?: [number, number];
    level?: number;
  };
  barnTroughArt?: { x: number; y: number; w: number; h: number };
  base419?: Base419Snapshot;
  lvl419?: { coop: number; barn: number; house: number };
  beachCells: Array<[number, number]>;
}

const R = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => {
  const o: Array<[number, number]> = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) o.push([x, y]);
  return o;
};

export function buildWorldMap(): WorldMap {
  const W = MAP_W;
  const H = MAP_H;
  const ground: string[][] = [];
  const solid: boolean[][] = [];
  const water: Array<Array<string | null>> = [];
  const npcOnly: boolean[][] = [];
  for (let y = 0; y < H; y++) {
    ground.push(new Array<string>(W).fill('void'));
    solid.push(new Array<boolean>(W).fill(y >= 40));
    water.push(new Array<string | null>(W).fill(null));
    npcOnly.push(new Array<boolean>(W).fill(false));
  }

  const decor: DecorItem[] = [];
  const interact: Record<string, InteractObj> = {};
  const doors: Record<string, DoorTarget> = {};
  const fieldTiles = new Set<string>();
  const reserved = new Set<string>();
  const k = (x: number, y: number) => `${x},${y}`;
  const set = (x: number, y: number, t: string, s?: boolean) => {
    ground[y][x] = t;
    if (s !== undefined) solid[y][x] = s;
  };
  const fill = (x0: number, y0: number, x1: number, y1: number, t: string, s: boolean) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t, s);
  };
  const addDecor = (key: string, tx: number, ty: number, o?: Partial<DecorItem>) => {
    decor.push({ key, x: tx * TS, y: ty * TS, ...o });
  };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const path = (x0: number, y0: number, x1: number, y1: number, t = 'path') => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      set(x, y, t, false);
      reserved.add(k(x, y));
    }
  };
  const free = (x: number, y: number) => !solid[y][x] && !reserved.has(k(x, y)) && !fieldTiles.has(k(x, y));
  const solidObj = (key: string | null, x: number, y: number, type?: string, o?: Partial<InteractObj>) => {
    solid[y][x] = true;
    if (type) interact[k(x, y)] = { type, ...o };
    if (key) addDecor(key, x, y + 1, { anchorBottom: true });
  };

  // ---------- Outdoor 80×40 ----------
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < W; x++) {
      const forest = x >= 57;
      set(x, y, forest ? (rnd() < 0.1 ? 'fgrass1' : 'fgrass0') : (rnd() < 0.08 ? 'grass1' : 'grass0'), false);
    }
  }
  for (let x = 0; x < W; x++) solid[0][x] = true;
  for (let y = 0; y < 40; y++) {
    solid[y][0] = true;
    solid[y][79] = true;
  }
  for (let y = 34; y < 40; y++) for (let x = 0; x < W; x++) { set(x, y, 'sea', true); water[y][x] = 'sea'; }
  const beachCells: Array<[number, number]> = [];
  for (let y = 31; y <= 33; y++) {
    for (let x = 1; x < 79; x++) {
      set(x, y, 'sand', false);
      const isPalmTile =
        (y === 31 && (x === 12 || x === 40 || x === 64)) ||
        (y === 32 && x === 75);
      if (x >= 4 && x <= 75 && y >= 31 && y <= 32 && (x < 54 || x > 56) && !isPalmTile) beachCells.push([x, y]);
    }
  }
  // ---------- Organic Meandering Thai River + Mini Sandbar Island ----------
  for (let y = 0; y <= 33; y++) {
    let rx0 = 54;
    let rx1 = 56;
    if (y <= 3) { rx0 = 53; rx1 = 55; }
    else if (y >= 14 && y <= 15) { rx0 = 53; rx1 = 55; }
    else if (y >= 16 && y <= 19) { rx0 = 52; rx1 = 54; }
    else if (y >= 20 && y <= 21) { rx0 = 53; rx1 = 55; }
    else if (y >= 22 && y <= 29) { rx0 = 53; rx1 = 57; }
    for (let x = rx0; x <= rx1; x++) {
      set(x, y, 'river', true);
      water[y][x] = 'river';
    }
  }
  // Scenic sandy river islet inside the wide southern river bend (y=25..26, x=55)
  for (const iy of [25, 26]) {
    set(55, iy, 'sand', true);
    water[iy][55] = null;
  }
  addDecor('thai_banana', 54.6, 26.8, { anchorBottom: true });

  // Phase 5.2 Deep-Sea Wooden Pier (walkable bridge connecting beach to sea fishing charter/private boat)
  for (let y = 32; y <= 36; y++) {
    for (let x = 54; x <= 56; x++) {
      set(x, y, 'bridge', false);
      water[y][x] = null;
      reserved.add(k(x, y));
    }
  }
  for (const x of [54, 55, 56]) {
    interact[k(x, 36)] = { type: 'pier' };
    interact[k(x, 37)] = { type: 'pier' };
  }
  // Organic Thai Countryside Border Trees (ZERO Sakura — Ratchaphruek, Flamboyant, Bamboo, Banana & Shade Trees)
  for (let x = 1; x < 52; x += 3) {
    const jitter = (x * 7) % 2;
    const tk =
      x % 9 === 1 ? 'thai_ratchaphruek'
        : x % 12 === 4 ? 'thai_flamboyant'
          : x % 15 === 7 ? 'thai_bamboo'
            : 'tree';
    addDecor(tk, x - 0.5 + jitter * 0.35, 1.15, { anchorBottom: true });
  }
  for (let y = 2; y <= 29; y += 3) {
    const tk =
      y % 9 === 2 ? 'thai_ratchaphruek'
        : y % 9 === 5 ? 'thai_banana'
          : 'tree';
    addDecor(tk, -0.55, y + 1, { anchorBottom: true });
  }
  for (let y = 0; y <= 3; y++) for (let x = 64; x <= 78; x++) set(x, y, 'cliff', true);

  // ---------- Organic Curved Village & Forest Paths ----------
  // West farm lane gently curves south past the yard & coop toward the village plaza
  path(2, 10, 13, 10);
  path(11, 11, 21, 11);
  path(19, 12, 29, 12);
  path(27, 11, 30, 11);
  path(5, 5, 5, 10);
  path(13, 5, 13, 10);
  path(20, 9, 20, 11);
  path(26, 12, 26, 30);
  path(34, 7, 52, 7, 'stone');
  for (let x = 34; x <= 52; x++) {
    const stair = x === 36 || x === 43 || x === 49;
    set(x, 8, 'stone', !stair);
    reserved.add(k(x, 8));
  }
  // Village Plaza around Grand Rain Tree (ต้นก้ามปูกลางลาน)
  path(30, 9, 53, 13, 'stone');
  path(30, 11, 40, 11);
  path(40, 10, 44, 10);
  path(40, 12, 44, 12);
  path(45, 11, 53, 11);
  path(36, 14, 36, 14, 'stone');
  path(42, 14, 42, 17, 'stone');
  path(48, 14, 48, 14, 'stone');
  path(33, 18, 50, 19, 'stone');
  path(72, 4, 72, 10);
  for (let y = 10; y <= 12; y++) for (let x = 54; x <= 56; x++) { set(x, y, 'bridge', false); water[y][x] = null; reserved.add(k(x, y)); }
  // Curving East Forest trails toward Mine & Shrine of Mae Phosop
  path(57, 11, 61, 11);
  path(60, 10, 66, 10);
  path(65, 11, 70, 11);
  path(69, 10, 74, 10);
  path(66, 11, 66, 15);
  path(65, 15, 65, 20);
  path(66, 20, 66, 25);
  path(59, 12, 59, 12);
  path(57, 12, 57, 20);

  // ---------- Buildings ----------
  const building = (key: string, x0: number, y0: number, w: number, doorX: number, door: DoorTarget) => {
    for (let y = y0; y < y0 + 3; y++) for (let x = x0; x < x0 + w; x++) solid[y][x] = true;
    solid[y0 + 2][doorX] = false;
    doors[k(doorX, y0 + 2)] = door;
    addDecor(key, x0, y0 + 3, { anchorBottom: true });
  };
  building('house', 3, 2, 4, 5, { to: [7, 50], room: 'house' });
  building('coop', 11, 2, 5, 13, { to: [25, 50], room: 'coop' });
  building('shop', 34, 4, 5, 36, { to: [41, 49], room: 'shop' });
  building('clinic', 41, 4, 5, 43, { to: [6, 63], room: 'clinic' });
  building('smithy', 47, 4, 5, 49, { to: [21, 64], room: 'smithy' });
  building('restaurant', 34, 15, 5, 36, { to: [36, 64], room: 'restaurant' });
  building('tent', 41, 15, 4, 42, { to: [51, 64], room: 'tent' });
  building('hut', 58, 13, 4, 59, { to: [66, 64], room: 'hut' });
  building('barn', 24, 3, 5, 26, { to: [72, 49], room: 'barn' });
  for (const x of [24, 25, 27, 28]) interact[k(x, 5)] = { type: 'barnSite' };
  building('p_carpenter_house', 27, 14, 5, 29, { to: [6, 75], room: 'carpenter' });
  path(26, 17, 32, 18);
  building('p_rancher_house', 20, 14, 5, 22, { to: [21, 76], room: 'rancher' });
  path(21, 17, 26, 17);
  path(22, 18, 25, 18);
  for (let x = 20; x <= 24; x++) { solid[13][x] = true; reserved.add(k(x, 13)); }
  for (let x = 27; x <= 31; x++) { solid[13][x] = true; reserved.add(k(x, 13)); }
  for (let x = 26; x <= 33; x++) reserved.add(k(x, 19));
  for (let y = 14; y <= 16; y++) for (let x = 20; x <= 24; x++) reserved.add(k(x, y));

  // Shrines & Rooster Arena
  for (let y = 15; y <= 17; y++) for (let x = 47; x <= 49; x++) solid[y][x] = true;
  addDecor('shrineSiamsi', 47, 18, { anchorBottom: true });
  interact[k(48, 17)] = { type: 'siamsi' };
  for (let y = 22; y <= 24; y++) for (let x = 65; x <= 67; x++) solid[y][x] = true;
  addDecor('shrinePhosop', 65, 25, { anchorBottom: true });
  interact[k(65, 24)] = { type: 'phosopShrine' };
  interact[k(66, 24)] = { type: 'phosopShrine' };
  interact[k(67, 24)] = { type: 'phosopShrine' };
  path(36, 20, 36, 25);
  path(34, 25, 38, 25, 'stone');
  for (let y = 22; y <= 24; y++) for (let x = 34; x <= 38; x++) solid[y][x] = true;
  addDecor('arena', 34, 25, { anchorBottom: true });
  interact[k(35, 24)] = { type: 'arena' };
  interact[k(36, 24)] = { type: 'arena' };
  interact[k(37, 24)] = { type: 'arena' };
  set(72, 3, 'mineDoor', false);
  doors[k(72, 3)] = { to: [51, 45], room: 'mine' };
  solid[8][51] = true;

  // ---------- Farm & Thai Village Storytelling Props ----------
  solidObj('bin', 7, 4, 'bin');
  solidObj('flowerPot', 2, 4);
  solidObj('granary', 9, 8, 'granary');
  // Thai props around Mae Ploy's homestead (100% non-blocking)
  solidObj('thai_dragon_jar', 2, 5);
  solidObj('thai_clothesline', 1, 7);
  solidObj('thai_herb_pots', 3, 5);
  solidObj('thai_coop_basket', 10, 5);
  solidObj('thai_coop_basket', 16, 6);
  solidObj('thai_bamboo_bench', 12, 9, 'bambooBench');
  const P = { x0: 17, y0: 2, x1: 29, y1: 9 };
  for (let x = P.x0; x <= P.x1; x++) { set(x, P.y0, 'fence', true); set(x, P.y1, 'fence', true); }
  for (let y = P.y0; y <= P.y1; y++) { set(P.x0, y, 'fence', true); set(P.x1, y, 'fence', true); }
  set(20, P.y1, 'path', false);
  reserved.add(k(20, P.y1));
  set(17, 4, 'path', false);
  set(16, 4, 'path', false);
  solid[4][16] = false;
  // 10x10 base crop field (100 tiles; preserves all legacy 3..10 x 13..20 coordinates)
  for (let y = 13; y <= 22; y++) for (let x = 2; x <= 11; x++) { set(x, y, 'soil', false); fieldTiles.add(k(x, y)); }
  solidObj('sign', 2, 12, 'signField');
  fill(14, 15, 18, 18, 'pond', true);
  for (let y = 15; y <= 18; y++) for (let x = 14; x <= 18; x++) water[y][x] = 'pond';
  solidObj('well', 12, 14);
  solidObj('sign', 32, 9, 'signVillage');
  // Central Village Plaza contest booth (active & decorated on official festival days)
  interact[k(44, 9)] = { type: 'festivalBooth' };
  interact[k(45, 9)] = { type: 'festivalBooth' };
  interact[k(44, 10)] = { type: 'festivalBooth' };
  interact[k(45, 10)] = { type: 'festivalBooth' };

  // Ranch Pasture 2
  const P2 = PASTURE2;
  for (let x = P2.x0 - 1; x <= P2.x1 + 1; x++) { set(x, P2.y0 - 1, 'fence', true); set(x, P2.y1 + 1, 'fence', true); }
  for (let y = P2.y0 - 1; y <= P2.y1 + 1; y++) { set(P2.x0 - 1, y, 'fence', true); set(P2.x1 + 1, y, 'fence', true); }
  set(P2.x0 - 1, P2.y0, 'path', false);
  reserved.add(k(P2.x0 - 1, P2.y0));
  for (let y = P2.y0; y <= P2.y1; y++) for (let x = P2.x0; x <= P2.x1; x++) {
    reserved.add(k(x, y));
    interact[k(x, y)] = { type: 'pasture', x, y };
  }

  // Grand Rain Tree (ต้นก้ามปูใหญ่กลางลานหมู่บ้าน) + Interactive Bamboo Bench + Village Well
  solid[11][42] = true;
  addDecor('thai_raintree', 41.35, 12.1, { anchorBottom: true });
  solidObj('thai_bamboo_bench', 44, 11, 'bambooBench');
  solidObj('well', 33, 12);
  // Village shopfront Thai storytelling props (Maprang's soup pot, herb pots, clinic dragon jar, shrine marigold garlands)
  solidObj('thai_dragon_jar', 40, 6);
  solidObj('thai_herb_pots', 33, 17);
  solidObj('thai_soup_pot', 38, 17);
  solidObj('thai_dragon_jar', 39, 17);
  solidObj('thai_garland_stand', 46, 17);
  solidObj('thai_garland_stand', 64, 24);
  solidObj('thai_garland_stand', 68, 24);
  for (const [fx, fy] of [[35, 9], [40, 9], [46, 9], [51, 9], [39, 14], [45, 14]]) solidObj('flowerPot', fx, fy);

  // Dedicated Fenced Orchard Zone (6 fruit tree plots flanking an unobstructed central garden boulevard)
  const ORCH = { x0: 13, y0: 20, x1: 21, y1: 26 };
  for (let x = ORCH.x0; x <= ORCH.x1; x++) {
    set(x, ORCH.y0, 'fence', true);
    set(x, ORCH.y1, 'fence', true);
    reserved.add(k(x, ORCH.y0));
    reserved.add(k(x, ORCH.y1));
  }
  for (let y = ORCH.y0; y <= ORCH.y1; y++) {
    set(ORCH.x0, y, 'fence', true);
    set(ORCH.x1, y, 'fence', true);
    reserved.add(k(ORCH.x0, y));
    reserved.add(k(ORCH.x1, y));
  }
  // Wide unobstructed 3-tile north & south gates (x=16..18) + central paved walkway (ZERO trees blocking entrance!)
  for (const gx of [16, 17, 18]) {
    set(gx, ORCH.y0, 'path', false);
    set(gx, ORCH.y1, 'path', false);
    reserved.add(k(gx, ORCH.y0));
    reserved.add(k(gx, ORCH.y1));
  }
  for (let y = ORCH.y0; y <= ORCH.y1; y++) {
    set(17, y, 'path', false);
    reserved.add(k(17, y));
  }
  for (const gy of [21, 23, 25]) {
    for (const gx of [15, 16, 18, 19]) {
      set(gx, gy, 'path', false);
      reserved.add(k(gx, gy));
    }
  }
  solidObj('sign', 15, 19, 'signOrchard');

  const put = (key: string, x: number, y: number, big?: boolean) => {
    if (!free(x, y)) return;
    solid[y][x] = true;
    addDecor(key, big ? x - 0.5 : x, y + 1, { anchorBottom: true });
  };
  for (const [x, y] of [[31, 6], [20, 27], [34, 20], [45, 27]]) put('bushFlower', x, y);
  [[24, 22], [29, 14], [40, 20], [32, 22], [50, 21], [6, 29]].forEach(([x, y], idx) =>
    put(idx % 2 === 0 ? 'bushFlower' : 'bush', x, y)
  );
  // Thai Accent Trees across Village & Riverbank (Golden Shower, Flamboyant, Bamboo & Banana)
  const villageTrees: Array<[number, number, string]> = [
    [30, 17, 'thai_ratchaphruek'],
    [39, 26, 'thai_flamboyant'],
    [46, 26, 'thai_ratchaphruek'],
    [32, 3, 'thai_flamboyant'],
    [39, 2, 'thai_ratchaphruek'],
    [46, 2, 'tree'],
    [52, 2, 'thai_bamboo'],
    [12, 28, 'thai_banana'],
    [50, 16, 'thai_bamboo'],
    [51, 24, 'thai_banana'],
    [58, 22, 'thai_bamboo'],
    [59, 27, 'thai_banana'],
  ];
  for (const [x, y, tk] of villageTrees) put(tk, x, y, true);
  put('palm', 12, 31, true);
  put('palm', 40, 31, true);
  put('palm', 64, 31, true);
  put('palm', 75, 32, true);
  const palmXs = [12, 40, 64, 75];
  for (let x = 4; x < 78; x += 7) {
    const xx = x + Math.floor(rnd() * 3);
    if (palmXs.some(px => Math.abs(px - xx) <= 1)) continue;
    if (free(xx, 31) && free(xx, 32)) addDecor('thai_beach_shell', xx, 32, { anchorBottom: true, flat: true });
  }

  // 6 fruit tree plots neatly flanking left (x=14) and right (x=20) of the wide central walkway (indices 0..5 save-compatible!)
  const orchardSpots: Array<[number, number]> = [[14, 21], [20, 21], [14, 23], [20, 23], [14, 25], [20, 25]];
  orchardSpots.forEach(([ox, oy], idx) => {
    set(ox, oy, 'soil', true);
    reserved.add(k(ox, oy));
    interact[k(ox, oy)] = { type: 'orchard', idx };
  });

  const wildSpots: Array<[number, number]> = [[60, 6], [63, 8], [69, 7], [76, 8], [61, 19], [70, 16], [75, 19], [62, 27], [71, 27], [77, 25]];
  const clear = new Set<string>();
  const chopTrees: Array<{ x: number; y: number; key: string }> = [];
  for (const [x, y] of wildSpots) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) clear.add(k(x + dx, y + dy));
  for (const [x, y] of [[60, 26], [64, 15], [73, 13], [68, 21]]) clear.add(k(x, y));
  for (let dy = -1; dy <= 3; dy++) for (let dx = -2; dx <= 3; dx++) clear.add(k(66 + dx, 24 + dy));
  for (let y = 5; y <= 29; y += 2) {
    for (let x = 58; x <= 78; x += 2) {
      const xx = x + (rnd() < 0.5 ? 0 : 1);
      const yy = y + (rnd() < 0.5 ? 0 : 1);
      if (yy > 29 || xx > 78 || clear.has(k(xx, yy)) || !free(xx, yy) || rnd() < 0.35) continue;
      if (Math.abs(xx - 66) <= 1 && yy >= 12 && yy <= 26) continue;
      if (Math.abs(yy - 11) <= 1 || (Math.abs(xx - 72) <= 1 && yy <= 11) || (xx <= 62 && yy >= 12 && yy <= 21)) continue;
      const rF = rnd();
      const tk = rF < 0.56 ? 'treeDark' : rF < 0.74 ? 'thai_bamboo' : rF < 0.86 ? 'thai_ratchaphruek' : 'bushFlower';
      if (free(xx, yy) && tk !== 'bushFlower') chopTrees.push({ x: xx, y: yy, key: tk });
      put(tk, xx, yy, true);
    }
  }
  for (let x = 58; x < 79; x += 2) if (Math.abs(x - 72) > 2) addDecor('treeDark', x - 0.5, 4.1, { anchorBottom: true });
  void BALANCE.WILD_SPOTS;

  // ---------- Interiors ----------
  const room = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { ground[y][x] = 'void'; solid[y][x] = true; }
  };
  const open = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) solid[y][x] = false;
  };
  const openNpc = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { solid[y][x] = false; npcOnly[y][x] = true; }
  };
  const block = (cells: Array<[number, number]>) => {
    for (const [x, y] of cells) solid[y][x] = true;
  };
  const act = (cells: Array<[number, number]>, o: InteractObj) => {
    for (const [x, y] of cells) { solid[y][x] = true; interact[k(x, y)] = { ...o }; }
  };

  // House Lv1 (base room 1..13, 42..51) — R6-A08-01 fix: calendar at (5,45) reachable from (5,46), never blocked by diary (9,45)!
  room(1, 42, 13, 51);
  open(4, 46, 11, 50);
  block([[3, 49], [3, 50], [12, 46], [12, 47], [12, 48], [12, 49], [12, 50]]);
  act([[10, 45], [11, 45], [10, 46], [11, 46], [10, 47], [11, 47]], { type: 'bed' });
  act([[3, 45], [4, 45], [3, 46], [4, 46]], { type: 'kitchen' });
  act([[3, 47], [3, 48]], { type: 'decobox' });
  act([[4, 49]], { type: 'tv' });
  act([[5, 45]], { type: 'calendar' });
  act([[6, 45]], { type: 'fridge' });
  act([[7, 45]], { type: 'storage' });
  act([[8, 45]], { type: 'workbench' });
  act([[9, 45]], { type: 'diary' });
  for (const x of [7, 8]) { solid[51][x] = false; doors[k(x, 51)] = { to: [5, 5], room: 'out' }; }

  // Coop
  room(15, 42, 34, 52);
  open(20, 46, 30, 50);
  open(24, 51, 25, 51);
  block([[20, 46], [20, 47], [20, 48], [20, 49], [20, 50], [21, 50], [30, 47], [30, 48], [30, 49], [30, 50]]);
  const coopLayout = {
    trough: [[23, 47], [23, 48], [23, 49], [23, 50]] as Array<[number, number]>,
    nests: [[21, 45], [22, 45], [24, 45], [25, 45], [26, 45]] as Array<[number, number]>,
    nestSpots: [[20.85, 44.78], [21.45, 44.78], [22.05, 44.78], [22.65, 44.78], [24.12, 44.78], [24.72, 44.78], [25.32, 44.78], [25.92, 44.78]] as Array<[number, number]>,
    incubator: [29, 45] as [number, number],
    mill: [27, 45] as [number, number],
    doorToggle: [26, 49] as [number, number],
    sign: [19, 46] as [number, number],
    floor: { x0: 21, y0: 46, x1: 28, y1: 48 },
    troughArt: { x: 22.74, y: 47.62, w: 0.72, h: 2.34 },
  };
  coopLayout.trough.forEach(([x, y], i) => act([[x, y]], { type: 'trough', i }));
  coopLayout.nests.forEach(([x, y], i) => act([[x, y]], { type: 'nest', i: i % 3 }));
  act([coopLayout.incubator, [30, 45]], { type: 'incubator' });
  act([coopLayout.mill, [28, 45]], { type: 'mill' });
  act([coopLayout.doorToggle, [26, 50], [26, 51]], { type: 'coopDoor' });
  act([coopLayout.sign], { type: 'coopSign' });
  for (const x of [24, 25]) { solid[52][x] = false; doors[k(x, 52)] = { to: [13, 5], room: 'out' }; }

  // 8 Distinct NPC Shop Interiors (each applies its own ROOM_PROFILES floor silhouette & craft inspect prop)
  const buildStdShop = (roomName: string, x0: number, y0: number, counterObj: InteractObj, doorTo: [number, number]) => {
    room(x0, y0, x0 + 11, y0 + 8);
    open(x0 + 1, y0 + 5, x0 + 10, y0 + 6);
    open(x0 + 5, y0 + 7, x0 + 6, y0 + 7);
    openNpc(x0 + 1, y0 + 3, x0 + 10, y0 + 3);
    openNpc(x0 + 1, y0 + 4, x0 + 1, y0 + 4);
    openNpc(x0 + 10, y0 + 4, x0 + 10, y0 + 4);
    const counterCells: Array<[number, number]> = [];
    for (let x = x0 + 2; x <= x0 + 9; x++) counterCells.push([x, y0 + 4]);
    act(counterCells, counterObj);
    const prof = ROOM_PROFILES[roomName];
    if (prof) {
      for (const [dx, dy] of prof.blockedFixtures) {
        solid[y0 + dy][x0 + dx] = true;
      }
      for (const [dx, dy] of prof.blockedFixtures) {
        const fx = x0 + dx;
        const fy = y0 + dy;
        const hasWalkableNeighbor = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => {
          const nx = fx + ox;
          const ny = fy + oy;
          return nx >= 0 && ny >= 0 && nx < W && ny < H && !solid[ny][nx] && !npcOnly[ny][nx];
        });
        if (hasWalkableNeighbor) act([[fx, fy]], { type: 'shopInspect', room: roomName });
      }
      const [ix, iy] = prof.inspectOffset;
      act([[x0 + ix, y0 + iy]], { type: 'shopInspect', room: roomName });
    }
    for (const x of [x0 + 5, x0 + 6]) { solid[y0 + 8][x] = false; doors[k(x, y0 + 8)] = { to: doorTo, room: 'out' }; }
  };

  buildStdShop('shop', 36, 42, { type: 'counter' }, [36, 7]);

  // Mine
  fill(49, 42, 66, 42, 'mineWall', true);
  fill(50, 43, 65, 54, 'mineFloor', false);
  for (let y = 43; y <= 55; y++) { set(49, y, 'mineWall', true); set(66, y, 'mineWall', true); }
  fill(49, 55, 66, 55, 'mineWall', true);
  set(51, 43, 'ladderUp', false);
  doors[k(51, 43)] = { to: [72, 4], room: 'out' };
  const mineCells: Array<[number, number]> = [];
  for (let y = 43; y <= 54; y++) for (let x = 50; x <= 65; x++) if (!(x <= 53 && y <= 46)) mineCells.push([x, y]);

  buildStdShop('clinic',     1,  57, { type: 'npcCounter', npc: 'vet' },    [43, 7]);
  buildStdShop('smithy',     16, 57, { type: 'npcCounter', npc: 'smith' },  [49, 7]);
  buildStdShop('restaurant', 31, 57, { type: 'npcCounter', npc: 'cook' },   [36, 18]);
  buildStdShop('tent',       46, 57, { type: 'npcCounter', npc: 'teller' }, [42, 18]);

  room(67, 42, 78, 50);
  open(68, 46, 77, 49);
  solid[45][75] = false;
  act([[69, 45], [70, 45], [71, 45], [72, 45], [73, 45], [74, 45]], { type: 'barnTrough' });
  act([[68, 45]], { type: 'hayBox' });
  act([[76, 45], [77, 45]], { type: 'cheesePress' });
  act([[77, 47], [77, 48]], { type: 'spinWheel' });
  act([[68, 49]], { type: 'barnDoor' });
  act([[76, 49]], { type: 'shopInspect', room: 'barn' });
  act([[77, 49]], { type: 'barnSign' });
  for (const x of [72, 73]) { solid[50][x] = false; doors[k(x, 50)] = { to: [26, 6], room: 'out' }; }

  buildStdShop('hut',       61, 57, { type: 'npcCounter', npc: 'fisher' }, [59, 16]);
  buildStdShop('carpenter', 1,  69, { type: 'carpenter' },                 [29, 17]);
  buildStdShop('rancher',   16, 69, { type: 'rancher' },                   [22, 17]);

  // House Lv2 Zone (with Bug #18 fix: lamp shifted off bed/pillow R(16,7,18,9) -> [14.0, 9.8])
  const buildHouseZone = (ox: number, oy: number, tex: string, w: number, h: number, rawSlots: Record<string, { at: [number, number]; w: number; solid?: Array<[number, number]>; floor?: boolean; top?: boolean; alwaysOwned?: boolean }>, bedCells: Array<[number, number]>, arrive: [number, number], spawn: [number, number], spouse: [number, number], doorXs: number[]): HouseZoneDef => {
    const slots: Record<string, FurnSlotDef> = {};
    for (const [id, v] of Object.entries(rawSlots)) {
      slots[id] = {
        at: [v.at[0] + ox, v.at[1] + oy],
        localAt: [v.at[0], v.at[1]],
        w: v.w,
        solid: (v.solid ?? []).map(([sx, sy]) => [sx + ox, sy + oy]),
        hasSolid: !!(v.solid && v.solid.length),
        floor: !!v.floor,
        top: !!v.top,
        alwaysOwned: !!v.alwaysOwned,
      };
    }
    void bedCells;
    return {
      tex, x0: ox, y0: oy, w, h,
      arrive: [arrive[0] + ox, arrive[1] + oy],
      spawn: [spawn[0] + ox, spawn[1] + oy],
      spouse: [spouse[0] + ox, spouse[1] + oy],
      doors: doorXs.map(dx => [dx + ox, oy + h - 1]),
      slots,
    };
  };

  const H1 = buildHouseZone(
    2, 100, 'interior_house1v3', 16, 12,
    {
      rice_cooker: { at: [4.8, 5.2], w: 0.62, top: true },
      radio: { at: [8.8, 5.1], w: 0.72, top: true },
      fan: { at: [12.4, 10.6], w: 0.85, solid: [[12, 10]] },
      lamp: { at: [11.35, 10.95], w: 0.8, solid: [[11, 10]] },
      aquarium: { at: [3.2, 10.6], w: 1.4, solid: [[2, 10], [3, 10]] },
      rug: { at: [7.8, 9.2], w: 3.2, floor: true },
      workbench: { at: [13.0, 10.65], w: 1.45, solid: [[13, 10]], alwaysOwned: true },
      diary: { at: [13.4, 8.0], w: 1.15, solid: [[13, 7]], alwaysOwned: true },
    },
    [[11, 5], [12, 5], [13, 5]],
    [7, 10], [9, 8], [11, 8], [7, 8]
  );

  const H2 = buildHouseZone(
    20, 100, 'interior_house2v3', 24, 16,
    {
      rice_cooker: { at: [7.6, 6.95], w: 0.62, top: true },
      radio: { at: [12.0, 6.72], w: 0.74, top: true },
      fan: { at: [18.4, 14.55], w: 0.9, solid: [[18, 13]] },
      // Bug #18 fix: moved from [15.2, 8.95] (overlapping bed R(16,7,18,9)) to open floor [14.0, 9.8]
      lamp: { at: [14.0, 9.8], w: 0.8, solid: [[14, 9]] },
      aquarium: { at: [2.45, 14.35], w: 1.55, solid: [[1, 13], [2, 13]] },
      rug: { at: [13.8, 12.3], w: 3.4, floor: true },
      workbench: { at: [20.5, 13.7], w: 2.25, solid: [[20, 13], [21, 13]], alwaysOwned: true },
      diary: { at: [20.3, 10.7], w: 1.65, solid: [[20, 10]], alwaysOwned: true },
    },
    R(16, 7, 18, 9),
    [11, 14], [15, 10], [17, 10], [11, 12]
  );

  const rooms: Record<string, RoomRect> = {
    out: { x0: 0, y0: 0, x1: 79, y1: 39, outdoor: true },
    house: { x0: 1, y0: 42, x1: 13, y1: 51 },
    coop: { x0: 18, y0: 42, x1: 31, y1: 52 },
    shop: { x0: 36, y0: 42, x1: 47, y1: 50 },
    mine: { x0: 49, y0: 42, x1: 66, y1: 55 },
    clinic: { x0: 1, y0: 57, x1: 12, y1: 65 },
    smithy: { x0: 16, y0: 57, x1: 27, y1: 65 },
    restaurant: { x0: 31, y0: 57, x1: 42, y1: 65 },
    tent: { x0: 46, y0: 57, x1: 57, y1: 65 },
    hut: { x0: 61, y0: 57, x1: 72, y1: 65 },
    barn: { x0: 67, y0: 42, x1: 78, y1: 50 },
    carpenter: { x0: 1, y0: 69, x1: 12, y1: 77 },
    rancher: { x0: 16, y0: 69, x1: 27, y1: 77 },
  };
  const areas: Record<string, RoomRect & { room: string }> = {
    coopFloor: { x0: 21, y0: 46, x1: 28, y1: 48, room: 'coop' },
    pasture: { x0: 18, y0: 3, x1: 28, y1: 8, room: 'out' },
    spiritHome: { x0: 8, y0: 9, x1: 11, y1: 10, room: 'out' },
    barnFloor: { x0: 69, y0: 46, x1: 76, y1: 48, room: 'barn' },
    pasture2: { x0: PASTURE2.x0, y0: PASTURE2.y0, x1: PASTURE2.x1, y1: PASTURE2.y1, room: 'out' },
  };
  const spots: Record<string, [number, number]> = {
    pha_work: [42, 45], pha_home: [38, 45], pha_leisure: [38, 12],
    vet_work: [6, 60], vet_home: [9, 60],
    smith_work: [21, 60], smith_home: [18, 60],
    cook_work: [36, 60], cook_home: [40, 60],
    teller_work: [51, 60], teller_home: [48, 60],
    fisher_work: [66, 60], fisher_home: [63, 60],
    phosop_work: [68, 25],
    plaza: [40, 11], plaza2: [46, 12], beach: [30, 32], pond: [19, 17], shrine: [50, 19],
    rancher_work: [21, 72], rancher_home: [24, 72], rancher_leisure: [25, 18],
    carp_work: [6, 72], carp_home: [9, 72], carp_leisure: [31, 19],
    courier_work: [5, 6], courier_home: [33, 11],
    spouse_home: [9, 48],
  };
  const interiors: WorldMap['interiors'] = {
    house: { x0: 1, y0: 42, w: 13, h: 10 },
    coop: { x0: 17 + 2 / 3, y0: 42, w: 14 + 2 / 3, h: 11 },
    shop: { x0: 36, y0: 42, w: 12, h: 9 },
    clinic: { x0: 1, y0: 57, w: 12, h: 9 },
    smithy: { x0: 16, y0: 57, w: 12, h: 9 },
    restaurant: { x0: 31, y0: 57, w: 12, h: 9 },
    tent: { x0: 46, y0: 57, w: 12, h: 9 },
    hut: { x0: 61, y0: 57, w: 12, h: 9 },
    barn: { x0: 67, y0: 42, w: 12, h: 9 },
    carpenter: { x0: 1, y0: 69, w: 12, h: 9, tex: 'interior_carpenter' },
    rancher: { x0: 16, y0: 69, w: 12, h: 9, tex: 'interior_rancher' },
  };
  const forageSpots: Array<[number, number]> = [
    [59, 6], [62, 10], [68, 8], [75, 10], [60, 17], [63, 21], [69, 18],
    [74, 17], [60, 26], [64, 28], [70, 26], [76, 24], [8, 28], [23, 24],
  ];
  for (const [fx, fy] of forageSpots) solid[fy][fx] = false;
  const field2Tiles: Array<[number, number]> = [];
  for (let y = 23; y <= 26; y++) for (let x = 3; x <= 10; x++) field2Tiles.push([x, y]);

  const map: WorldMap = {
    TS, W, H, ground, solid, water, npcOnly, decor, interact, doors, fieldTiles, field2Tiles,
    rooms, areas, spots, wildSpots, forageSpots, orchardSpots, mineCells, chopTrees,
    spawn: { x: 8, y: 48, room: 'house' },
    interiors,
    houseZones: { 1: H1, 2: H2 },
    coopLayout,
    barnTroughArt: { x: 69.25, y: 45.22, w: 5.45, h: 0.34 },
    beachCells,
  };
  carveAllZones(map);
  return map;
}

export function roomAt(map: WorldMap, tx: number, ty: number): string {
  // Fast path: all outdoor world tiles live in y < 40 (avoids scanning indoor rects on 90% of calls!)
  if (ty < 40) return 'out';
  const rooms = map.rooms;
  for (const id in rooms) {
    if (id === 'out') continue;
    const r = rooms[id];
    if (tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1) return id;
  }
  return 'out';
}

export function isWater(map: WorldMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= map.W || ty >= map.H) return false;
  return !!map.water[ty]?.[tx];
}

export function isSolid(map: WorldMap, tx: number, ty: number, extraSolid?: Set<number>): boolean {
  if (tx < 0 || ty < 0 || tx >= map.W || ty >= map.H) return true;
  if (map.solid[ty][tx]) return true;
  if (map.water[ty][tx]) return true;
  return !!(extraSolid && extraSolid.has(ty * map.W + tx));
}

/** Bug #20 fix: nearest walkable non-water tile search used by player, spirits, and pets. */
export function nearestWalkable(map: WorldMap, tx: number, ty: number, maxR = 8, extraSolid?: Set<number>): [number, number] {
  if (!isSolid(map, tx, ty, extraSolid)) return [tx, ty];
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (!isSolid(map, nx, ny, extraSolid)) return [nx, ny];
      }
    }
  }
  return [tx, ty];
}

export function findPath(
  map: WorldMap,
  from: [number, number],
  to: [number, number],
  extraSolid?: Set<number>
): Array<[number, number]> | null {
  const { W, H } = map;
  const key = (x: number, y: number) => y * W + x;
  const start = key(from[0], from[1]);
  const goal = key(to[0], to[1]);
  if (start === goal) return [];
  const prev = new Int32Array(W * H).fill(-2);
  prev[start] = -1;
  const q: number[] = [start];
  let qi = 0;
  const walk = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H &&
    ((!map.solid[y][x] && !map.water[y][x]) || key(x, y) === goal) &&
    !(extraSolid && extraSolid.has(key(x, y)));

  while (qi < q.length) {
    const cur = q[qi++];
    if (cur === goal) break;
    const cx = cur % W;
    const cy = (cur / W) | 0;
    const nb: Array<[number, number]> = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
    const d = map.doors[`${cx},${cy}`];
    if (d) nb.push([d.to[0], d.to[1]]);
    for (const [nx, ny] of nb) {
      if (!walk(nx, ny)) continue;
      const nk = key(nx, ny);
      if (prev[nk] !== -2) continue;
      prev[nk] = cur;
      q.push(nk);
    }
  }
  if (prev[goal] === -2) return null;
  const out: Array<[number, number]> = [];
  let c = goal;
  while (c !== start) {
    out.push([c % W, (c / W) | 0]);
    c = prev[c];
  }
  return out.reverse();
}
