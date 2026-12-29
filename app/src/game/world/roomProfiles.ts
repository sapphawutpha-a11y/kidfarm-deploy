/**
 * Distinct Architectural Profiles for All 9 Work & Shop Interiors (Phase 5.6.0).
 *
 * Breaks the identical cookie-cutter 12x9 box feel by giving every shop/work room:
 *  - A unique walkable floor silhouette (custom blocked display/craft nooks)
 *  - A unique interactive storytelling inspection point (`shopInspect`)
 *  - A tailored interior mood lighting tint (warm forge amber, candlelit indigo, sea breeze, etc.)
 *  - Separated NPC work vs. rest/home tiles so shopkeepers move naturally inside their rooms
 */
export interface RoomProfile {
  readonly room: string;
  readonly layoutStyle: string;
  /** Local offsets `[dx, dy]` inside the room's `12x9` origin `(x0, y0)` to block as craft fixtures. */
  readonly blockedFixtures: ReadonlyArray<readonly [number, number]>;
  /** Local offset `[dx, dy]` for the unique interactive storytelling inspect prop (adjacent to walkable floor). */
  readonly inspectOffset: readonly [number, number];
  /** Localization key (`inspect.room.<room>`) shown on the wooden sign plate when inspected. */
  readonly inspectKey: string;
  /** Subtle interior lighting atmosphere tint (applied in WorldScene when inside this room). */
  readonly moodTint: number;
  readonly moodAlpha: number;
}

export const ROOM_PROFILES: Readonly<Record<string, RoomProfile>> = {
  shop: {
    room: 'shop',
    layoutStyle: 'narrow_grocery_aisle',
    // Classic Thai grocery wooden shelf racks narrowing left & right aisles
    blockedFixtures: [[1, 5], [1, 6], [10, 6]],
    inspectOffset: [1, 5],
    inspectKey: 'inspect.room.shop',
    moodTint: 0xffe4b8,
    moodAlpha: 0.06,
  },
  clinic: {
    room: 'clinic',
    layoutStyle: 'herbal_apothecary',
    // Clean medical herb cabinet & exam table nook on right side
    blockedFixtures: [[10, 5], [10, 6], [2, 6]],
    inspectOffset: [10, 5],
    inspectKey: 'inspect.room.clinic',
    moodTint: 0xe4f8f2,
    moodAlpha: 0.05,
  },
  smithy: {
    room: 'smithy',
    layoutStyle: 'l_shaped_forge',
    // L-shaped open hall with coal pile & cooling barrel tucked into left corner
    blockedFixtures: [[1, 5], [2, 5], [1, 6], [2, 6]],
    inspectOffset: [2, 5],
    inspectKey: 'inspect.room.smithy',
    moodTint: 0xff8c42,
    moodAlpha: 0.11,
  },
  restaurant: {
    room: 'restaurant',
    layoutStyle: 'warm_spice_kitchen',
    // Cozy Thai dining table & spice condiment corner on left & right
    blockedFixtures: [[1, 6], [9, 6], [10, 6]],
    inspectOffset: [1, 6],
    inspectKey: 'inspect.room.restaurant',
    moodTint: 0xffc878,
    moodAlpha: 0.08,
  },
  tent: {
    room: 'tent',
    layoutStyle: 'octagonal_candlelit',
    // Octagonal beveled front corners & right incense brazier (keeps left NPC lane [1,5] open!)
    blockedFixtures: [[1, 6], [2, 6], [9, 6], [10, 5], [10, 6]],
    inspectOffset: [10, 5],
    inspectKey: 'inspect.room.tent',
    moodTint: 0x3b2668,
    moodAlpha: 0.16,
  },
  hut: {
    room: 'hut',
    layoutStyle: 'narrow_coastal_cabin',
    // Compact fisherman cabin with hanging nets & rope rack on right (keeps left NPC lane [1,5] open!)
    blockedFixtures: [[1, 6], [2, 6], [9, 6], [10, 5], [10, 6]],
    inspectOffset: [10, 5],
    inspectKey: 'inspect.room.hut',
    moodTint: 0x6db4ea,
    moodAlpha: 0.08,
  },
  carpenter: {
    room: 'carpenter',
    layoutStyle: 'teak_timber_workshop',
    // Stacked teak logs & sawhorse along right wall
    blockedFixtures: [[9, 5], [10, 5], [10, 6], [1, 6]],
    inspectOffset: [9, 5],
    inspectKey: 'inspect.room.carpenter',
    moodTint: 0xf0c456,
    moodAlpha: 0.06,
  },
  rancher: {
    room: 'rancher',
    layoutStyle: 'ranch_tack_room',
    // Hay bales & saddle rack framing left entrance
    blockedFixtures: [[1, 5], [2, 6], [10, 6]],
    inspectOffset: [1, 5],
    inspectKey: 'inspect.room.rancher',
    moodTint: 0xe8d4ad,
    moodAlpha: 0.06,
  },
  barn: {
    room: 'barn',
    layoutStyle: 'spacious_hayloft',
    // Barn uses custom livestock layout in map.ts; adds warm hayloft light & inspectable dairy corner
    blockedFixtures: [],
    inspectOffset: [76, 49],
    inspectKey: 'inspect.room.barn',
    moodTint: 0xffe0a8,
    moodAlpha: 0.05,
  },
};

export const DISTINCT_INTERIOR_ROOMS = Object.keys(ROOM_PROFILES);
