/* Multi-Level Room Zones (Phase 4.19b / 4.23 parity).
 * Exact coordinates ported from v4.36-baseline js/game/game13.js & js/game/game18.js:
 *  - coop  Lv1 -> Lv2 (16) -> Lv3 (24): interior_coop418 / interior_coop16 / interior_coop24
 *  - barn  Lv1 -> Lv2 (8)             : interior_barn    / interior_barn8
 *  - house Lv1 -> Lv2                 : interior_house1v3 / interior_house2v3
 */
import type { GameState } from '../../core';
import type { DoorTarget, InteractObj, RoomRect, WorldMap } from './map';

const R = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => {
  const o: Array<[number, number]> = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) o.push([x, y]);
  return o;
};

export interface FurnSlotSpec {
  at: [number, number];
  localAt: [number, number];
  w: number;
  solid: Array<[number, number]>;
  hasSolid: boolean;
  floor: boolean;
  top: boolean;
  alwaysOwned: boolean;
}

export interface HousePropSpec {
  key: string;
  at: [number, number];
  w: number;
  wall: boolean;
}

export interface RoomZoneSpec {
  room: 'coop' | 'barn' | 'house';
  tex: string;
  img: { x0: number; y0: number; w: number; h: number };
  rect: RoomRect;
  open: Array<[number, number, number, number]>;
  block: Array<[number, number]>;
  acts: Array<[string, Array<[number, number]>, boolean?]>;
  doors: Array<[number, number]>;
  exit: [number, number];
  arrive: [number, number];
  spawn?: [number, number];
  spouse?: [number, number];
  area?: { x0: number; y0: number; x1: number; y1: number };
  troughPx?: Array<[number, number, number, number]>;
  barnTroughPx?: [number, number, number, number];
  swPx?: [number, number];
  mill?: [number, number];
  incubator?: [number, number];
  doorToggle?: [number, number];
  sign?: [number, number];
  nestSpots?: Array<[number, number]>;
  deco?: Record<string, [number, number]>;
  slots423?: Record<string, FurnSlotSpec>;
  props423?: Record<string, HousePropSpec>;
}

export interface RoomLevels {
  coop: 1 | 2 | 3;
  barn: 1 | 2;
  house: 1 | 2;
}

export interface Base419Snapshot {
  rooms: Record<'coop' | 'barn' | 'house', RoomRect>;
  coopFloor: RoomRect & { room: string };
  barnFloor: RoomRect & { room: string };
  coopLayout: WorldMap['coopLayout'];
  spawn: { x: number; y: number; room: string };
  spouse: [number, number] | null;
  doorTo: Record<string, [number, number]>;
}

interface RawHouseSlot {
  at: [number, number];
  w: number;
  solid?: Array<[number, number]>;
  floor?: boolean;
  top?: boolean;
  alwaysOwned?: boolean;
}

interface RawHouseProp {
  key: string;
  at: [number, number];
  w: number;
  wall?: boolean;
}

function makeHouseZone(
  ox: number,
  oy: number,
  z: {
    tex: string;
    w: number;
    h: number;
    open: Array<[number, number, number, number]>;
    block: Array<[number, number]>;
    acts: Array<[string, Array<[number, number]>, boolean?]>;
    doors: Array<[number, number]>;
    arrive: [number, number];
    spawn: [number, number];
    spouse: [number, number];
    slots: Record<string, RawHouseSlot>;
    props: Record<string, RawHouseProp>;
  }
): RoomZoneSpec {
  const P = ([x, y]: [number, number]): [number, number] => [x + ox, y + oy];
  const deco: Record<string, [number, number]> = {};
  const slots423: Record<string, FurnSlotSpec> = {};
  const props423: Record<string, HousePropSpec> = {};
  for (const [id, v] of Object.entries(z.slots)) {
    deco[id] = [v.at[0] + ox, v.at[1] + oy];
    slots423[id] = {
      at: [v.at[0] + ox, v.at[1] + oy],
      localAt: [v.at[0], v.at[1]],
      w: v.w,
      solid: (v.solid ?? []).map(P),
      hasSolid: !!(v.solid && v.solid.length),
      floor: !!v.floor,
      top: !!v.top,
      alwaysOwned: !!v.alwaysOwned,
    };
  }
  for (const [id, v] of Object.entries(z.props)) {
    props423[id] = { key: v.key, at: [v.at[0] + ox, v.at[1] + oy], w: v.w, wall: !!v.wall };
  }
  return {
    room: 'house',
    tex: z.tex,
    img: { x0: ox, y0: oy, w: z.w, h: z.h },
    rect: { x0: ox, y0: oy, x1: ox + z.w - 1, y1: oy + z.h - 1 },
    open: z.open.map(([a, b, c, d]) => [a + ox, b + oy, c + ox, d + oy]),
    block: z.block.map(P),
    acts: z.acts.map(([k, cells, ix]) => [k, cells.map(P), ix]),
    doors: z.doors.map(P),
    exit: [5, 5],
    arrive: P(z.arrive),
    spawn: P(z.spawn),
    spouse: P(z.spouse),
    deco,
    slots423,
    props423,
  };
}

export const HOUSE423: Record<1 | 2, RoomZoneSpec> = {
  1: makeHouseZone(2, 100, {
    tex: 'interior_house1v3',
    w: 16,
    h: 12,
    open: [[3, 6, 13, 6], [1, 7, 13, 11]],
    block: [[1, 7], [1, 8], [1, 9], [2, 9]],
    acts: [
      ['kitchen', [[3, 5], [4, 5], [5, 5], [6, 5]]],
      ['fridge', [[7, 5]]],
      ['storage', [[8, 5], [9, 5]]],
      ['calendar', [[10, 5]]],
      ['bed', [[11, 5], [12, 5], [13, 5], [12, 6], [13, 6]]],
      ['tv', [[2, 7], [2, 8]]],
    ],
    doors: [[7, 11], [8, 11]],
    arrive: [7, 10],
    spawn: [10, 7],
    spouse: [11, 9],
    slots: {
      rice_cooker: { at: [4.85, 4.72], w: 0.62, top: true },
      radio: { at: [9.15, 4.92], w: 0.74, top: true },
      fan: { at: [10.1, 10.95], w: 0.86, solid: [[10, 10]] },
      lamp: { at: [11.35, 10.95], w: 0.8, solid: [[11, 10]] },
      aquarium: { at: [2.05, 10.85], w: 1.48, solid: [[1, 10], [2, 10]] },
      rug: { at: [7.8, 9.2], w: 3.2, floor: true },
      workbench: { at: [13.0, 10.65], w: 1.45, solid: [[13, 10]], alwaysOwned: true },
      diary: { at: [13.4, 8.0], w: 1.15, solid: [[13, 7]], alwaysOwned: true },
      calendar: { at: [8.65, 4.35], w: 0.92, top: true, alwaysOwned: true },
    },
    props: {},
  }),
  2: makeHouseZone(20, 100, {
    tex: 'interior_house2v3',
    w: 24,
    h: 16,
    open: [[5, 8, 15, 9], [19, 8, 19, 9], [4, 10, 20, 11], [2, 12, 21, 13], [1, 14, 22, 14]],
    block: ([[2, 12], [3, 12]] as Array<[number, number]>).concat(R(5, 10, 8, 12), [[9, 11]]),
    acts: [
      ['kitchen', [[4, 8], [4, 9], [5, 7], [6, 7], [7, 7], [8, 7]]],
      ['fridge', [[9, 7]]],
      ['storage', [[11, 7], [12, 7]]],
      ['calendar', [[13, 7], [14, 7]]],
      ['bed', R(16, 7, 18, 9)],
      ['tv', [[3, 10], [3, 11]]],
    ],
    doors: [[11, 15], [12, 15]],
    arrive: [11, 14],
    spawn: [15, 10],
    spouse: [17, 10],
    slots: {
      rice_cooker: { at: [7.6, 6.95], w: 0.62, top: true },
      radio: { at: [12.0, 6.72], w: 0.74, top: true },
      fan: { at: [18.4, 14.55], w: 0.9, solid: [[18, 13]] },
      lamp: { at: [14.0, 9.8], w: 0.8, solid: [[14, 9]] },
      aquarium: { at: [2.45, 14.35], w: 1.55, solid: [[1, 13], [2, 13]] },
      rug: { at: [13.8, 12.3], w: 3.4, floor: true },
      workbench: { at: [20.5, 13.7], w: 2.25, solid: [[20, 13], [21, 13]], alwaysOwned: true },
      diary: { at: [20.3, 10.7], w: 1.65, solid: [[20, 10]], alwaysOwned: true },
      calendar: { at: [14.6, 5.25], w: 0.96, top: true, alwaysOwned: true },
    },
    props: {},
  }),
};

export const ZONES419: Record<string, RoomZoneSpec> = {
  coop2: {
    room: 'coop',
    tex: 'interior_coop16',
    img: { x0: 2, y0: 82, w: 18, h: 13.5 },
    rect: { x0: 2, y0: 82, x1: 19, y1: 95 },
    open: [[4, 85, 17, 93]],
    block: [
      [9, 92], [9, 93], [12, 92], [12, 93], [4, 92], [4, 93], [5, 92], [5, 93], [6, 93],
      [16, 92], [16, 93], [17, 92], [17, 93], [7, 87], [13, 92],
    ],
    acts: [
      ['trough', R(8, 87, 8, 91), true],
      ['nest', [[4, 84], [5, 84], [6, 84], [8, 84], [9, 84], [10, 84], [12, 84], [13, 84], [14, 84]], true],
      ['incubator', [[17, 84], [18, 84]]],
      ['mill', [[15, 84], [16, 84]]],
      ['coopDoor', [[13, 93]]],
      ['coopSign', [[3, 90]]],
    ],
    doors: [[10, 94], [11, 94]],
    exit: [13, 5],
    arrive: [10, 91],
    area: { x0: 5, y0: 86, x1: 16, y1: 91 },
    troughPx: [[364, 297, 421, 566]],
    swPx: [641, 665],
    mill: [15, 84],
    incubator: [17, 84],
    doorToggle: [13, 93],
    sign: [3, 90],
    nestSpots: [
      [4.55, 84.92], [5.55, 84.92], [6.55, 84.92],
      [8.55, 84.92], [9.55, 84.92], [10.55, 84.92],
      [12.55, 84.92], [13.55, 84.92], [14.55, 84.92],
    ],
  },
  coop3: {
    room: 'coop',
    tex: 'interior_coop24',
    img: { x0: 23, y0: 82, w: 21 + 1 / 3, h: 16 },
    rect: { x0: 23, y0: 82, x1: 44, y1: 97 },
    open: [[27, 86, 39, 95]],
    block: [
      [31, 94], [31, 95], [32, 94], [32, 95], [27, 93], [27, 94], [27, 95], [28, 95],
      [38, 94], [38, 95], [39, 94], [39, 95], [28, 87], [33, 92], [27, 88], [27, 89],
    ],
    acts: [
      ['trough', R(29, 87, 29, 92).concat(R(37, 88, 37, 92)), true],
      ['nest', [[27, 85], [28, 85], [29, 85], [30, 85], [31, 85], [32, 85], [34, 85], [35, 85], [36, 85]], true],
      ['mill', [[37, 86], [38, 86]]],
      ['incubator', [[39, 86], [40, 86], [39, 87], [40, 87]]],
      ['coopDoor', [[35, 95], [35, 94]]],
      ['coopSign', [[26, 92]]],
    ],
    doors: [[33, 96], [34, 96]],
    exit: [13, 5],
    arrive: [33, 93],
    area: { x0: 28, y0: 88, x1: 38, y1: 93 },
    troughPx: [[301, 265, 345, 526], [679, 265, 723, 526]],
    swPx: [630, 642],
    mill: [37, 86],
    incubator: [39, 86],
    doorToggle: [35, 95],
    sign: [26, 92],
    nestSpots: [
      [27.38, 86.02], [28.35, 86.02], [29.32, 86.02],
      [30.88, 86.02], [31.85, 86.02], [32.82, 86.02],
      [34.3, 86.02], [35.12, 86.02], [35.95, 86.02], [36.82, 86.02],
    ],
  },
  barn2: {
    room: 'barn',
    tex: 'interior_barn8',
    img: { x0: 48, y0: 82, w: 16, h: 12 },
    rect: { x0: 48, y0: 82, x1: 63, y1: 93 },
    open: [[50, 86, 61, 91]],
    block: [[50, 87], [50, 88], [50, 89], [54, 91], [57, 91], [61, 87], [61, 88]],
    acts: [
      ['barnTrough', R(51, 85, 59, 85)],
      ['hayBox', [[50, 85], [49, 85]]],
      ['cheesePress', [[60, 86], [61, 86]]],
      ['spinWheel', [[61, 89], [61, 90]]],
      ['barnDoor', [[49, 91]]],
      ['barnSign', [[62, 91]]],
    ],
    doors: [[55, 92], [56, 92]],
    exit: [26, 6],
    arrive: [55, 89],
    area: { x0: 51, y0: 87, x1: 60, y1: 90 },
    barnTroughPx: [200, 198, 610, 224],
  },
  house1: HOUSE423[1],
  house2: HOUSE423[2],
};

export function toZoneTile(z: RoomZoneSpec, px: number, py: number): [number, number] {
  return [z.img.x0 + (px * z.img.w) / 1024, z.img.y0 + (py * z.img.h) / 768];
}

export function roomLevels(s: GameState): RoomLevels {
  const cap = s.coop?.capacity ?? 8;
  const barnCap = s.ranch?.cap ?? 4;
  return {
    coop: cap >= 24 ? 3 : cap >= 16 ? 2 : 1,
    barn: barnCap >= 8 || (s.p43?.done?.barn2 ?? 0) >= 1 ? 2 : 1,
    house: (s.p43?.done?.house ?? 0) >= 1 ? 2 : 1,
  };
}

export function carveAllZones(map: WorldMap): void {
  const NEW_H = 118;
  while (map.solid.length < NEW_H) {
    map.solid.push(new Array<boolean>(map.W).fill(true));
    map.ground.push(new Array<string>(map.W).fill('void'));
    map.water.push(new Array<string | null>(map.W).fill(null));
    map.npcOnly.push(new Array<boolean>(map.W).fill(false));
  }
  if (map.H < NEW_H) map.H = NEW_H;

  for (const z of Object.values(ZONES419)) {
    for (const [x0, y0, x1, y1] of z.open) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (map.solid[y]) map.solid[y][x] = false;
        }
      }
    }
    for (const [x, y] of z.block) {
      if (map.solid[y]) map.solid[y][x] = true;
    }
    for (const [type, cells, indexed] of z.acts) {
      cells.forEach(([x, y], i) => {
        if (map.solid[y]) map.solid[y][x] = true;
        const obj: InteractObj = indexed ? { type, i: type === 'nest' ? i % 3 : i } : { type };
        map.interact[`${x},${y}`] = obj;
      });
    }
    for (const [x, y] of z.doors) {
      if (map.solid[y]) map.solid[y][x] = false;
      const door: DoorTarget = { to: [z.exit[0], z.exit[1]], room: 'out' };
      map.doors[`${x},${y}`] = door;
    }
  }

  // Ensure level-1 coop sign is reachable
  if (map.interact['19,46']?.type === 'coopSign' && !map.interact['20,46']) {
    map.interact['20,46'] = { type: 'coopSign' };
  }

  const doorTo: Record<string, [number, number]> = {};
  for (const [k, d] of Object.entries(map.doors)) {
    const [, yStr] = k.split(',');
    if (Number(yStr) < 40 && (d.room === 'coop' || d.room === 'barn' || d.room === 'house')) {
      doorTo[k] = [d.to[0], d.to[1]];
    }
  }

  map.base419 = {
    rooms: {
      coop: { ...map.rooms.coop },
      barn: { ...map.rooms.barn },
      house: { ...map.rooms.house },
    },
    coopFloor: { ...map.areas.coopFloor },
    barnFloor: { ...map.areas.barnFloor },
    coopLayout: JSON.parse(JSON.stringify(map.coopLayout)) as WorldMap['coopLayout'],
    spawn: { ...map.spawn },
    spouse: map.spots.spouse_home ? [map.spots.spouse_home[0], map.spots.spouse_home[1]] : null,
    doorTo,
  };
  // House Lv1 uses HOUSE423[1] -> start at 0 so applyRoomLevels switches to HOUSE423[1] immediately
  map.lvl419 = { coop: 1, barn: 1, house: 0 };
}

export function applyRoomLevel(map: WorldMap, room: 'coop' | 'barn' | 'house', lvl: number): boolean {
  if (!map.base419 || !map.lvl419 || map.lvl419[room] === lvl) return false;
  const B = map.base419;
  const z = ZONES419[`${room}${lvl}`] ?? null;
  if (lvl > 1 && !z) return false;

  map.lvl419[room] = lvl;
  map.rooms[room] = z ? { ...z.rect } : { ...B.rooms[room] };
  for (const [k, to] of Object.entries(B.doorTo)) {
    if (map.doors[k]?.room === room) {
      map.doors[k].to = z ? [z.arrive[0], z.arrive[1]] : [to[0], to[1]];
    }
  }

  if (room === 'coop') {
    if (z && z.area) {
      map.areas.coopFloor = { ...z.area, room: 'coop' };
      const trAct = z.acts.find(a => a[0] === 'trough');
      const neAct = z.acts.find(a => a[0] === 'nest');
      const troughs = (z.troughPx ?? []).map(([a, b, c, d]) => {
        const [x, y] = toZoneTile(z, a, b);
        const [x1, y1] = toZoneTile(z, c, d);
        return { x, y, w: x1 - x, h: y1 - y };
      });
      map.coopLayout = {
        trough: (trAct?.[1] ?? []).map(c => [c[0], c[1]]),
        nests: (neAct?.[1] ?? []).map(c => [c[0], c[1]]),
        nestSpots: (z.nestSpots ?? []).map(c => [c[0], c[1]]),
        incubator: z.incubator ? [z.incubator[0], z.incubator[1]] : B.coopLayout.incubator,
        mill: z.mill ? [z.mill[0], z.mill[1]] : B.coopLayout.mill,
        doorToggle: z.doorToggle ? [z.doorToggle[0], z.doorToggle[1]] : B.coopLayout.doorToggle,
        sign: z.sign ? [z.sign[0], z.sign[1]] : B.coopLayout.sign,
        floor: { ...z.area },
        troughArt: troughs[0] ?? B.coopLayout.troughArt,
        troughArts: troughs,
        sw: z.swPx ? toZoneTile(z, z.swPx[0], z.swPx[1]) : undefined,
        level: lvl,
      };
    } else {
      map.areas.coopFloor = { ...B.coopFloor };
      map.coopLayout = JSON.parse(JSON.stringify(B.coopLayout)) as WorldMap['coopLayout'];
    }
  } else if (room === 'barn') {
    if (z && z.area) {
      map.areas.barnFloor = { ...z.area, room: 'barn' };
      if (z.barnTroughPx) {
        const [a, b, c, d] = z.barnTroughPx;
        const [x, y] = toZoneTile(z, a, b);
        const [x1, y1] = toZoneTile(z, c, d);
        map.barnTroughArt = { x, y, w: x1 - x, h: y1 - y };
      }
    } else {
      map.areas.barnFloor = { ...B.barnFloor };
      delete map.barnTroughArt;
    }
  } else if (room === 'house') {
    map.spawn = z?.spawn ? { x: z.spawn[0], y: z.spawn[1], room: 'house' } : { ...B.spawn };
    if (z?.spouse) map.spots.spouse_home = [z.spouse[0], z.spouse[1]];
    else if (B.spouse) map.spots.spouse_home = [B.spouse[0], B.spouse[1]];
  }
  return true;
}

export function applyRoomLevelsToMap(map: WorldMap, s: GameState): Array<'coop' | 'barn' | 'house'> {
  const lvls = roomLevels(s);
  const changed: Array<'coop' | 'barn' | 'house'> = [];
  for (const room of ['coop', 'barn', 'house'] as const) {
    if (applyRoomLevel(map, room, lvls[room])) changed.push(room);
  }
  return changed;
}
