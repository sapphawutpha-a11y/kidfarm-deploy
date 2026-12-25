import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  addAnimal,
  aliveAnimals,
  buy,
  buyPet,
  buyRecipe,
  contestDay,
  devRun,
  digAt,
  digSpots,
  endDay,
  enterContest,
  feedPet,
  moveSpiritOrder,
  newGame,
  noteFloor,
  orderedSpirits,
  petPet,
  recipeShop,
  rideLift,
  setJob,
  spiritFishOnce,
  spiritWaterOnce,
  tvBuy,
  useLadder,
} from '../../src/core';

const fresh = (seed = 9) => {
  const s = newGame({ seed, name: 'T', gender: 'f', lang: 'th' });
  s.player.money = 1_000_000;
  return s;
};

describe('Ranch, TV Shop, Spirits, Mine & Pets (Vitest)', () => {
  it('TV order delivers next morning and sets courierToday', () => {
    const s = fresh();
    expect(tvBuy(s, 'bicycle').ok).toBe(true);
    expect(tvBuy(s, 'bicycle').reason).toBe('owned');
    expect(s.p42.owned.bicycle).toBeFalsy();
    endDay(s);
    expect(s.p42.owned.bicycle).toBe(true);
    expect(s.p45.courierToday).toBe(true);
    endDay(s);
    expect(s.p45.courierToday).toBe(false);
  });

  it('recipes bought from Maprang cannot be bought twice', () => {
    const s = fresh();
    const list = recipeShop(s);
    expect(list.length).toBeGreaterThan(0);
    expect(buyRecipe(s, list[0].id).ok).toBe(true);
    expect(buyRecipe(s, list[0].id).reason).toBe('owned');
  });

  it('cow contest runs on Spring 20 once per year', () => {
    const s = fresh();
    devRun(s, 'barn');
    const cow = addAnimal(s, 'cow', { aff: 1000, health: 100 });
    expect(enterContest(s, cow).reason).toBe('notToday');
    s.time.day = BALANCE.P42.CONTEST.cow.season * 28 + BALANCE.P42.CONTEST.cow.date;
    expect(contestDay(s, 'cow')).toBe(true);
    s.luck.today = 2;
    const res = enterContest(s, cow);
    expect(res.ok).toBe(true);
    expect(res.result).toBe('gold');
    expect(cow.gradeBonus).toBe(1);
    expect(enterContest(s, cow).reason).toBe('already');
  });

  it('spirit throw order & auto-jobs grant XP', () => {
    const s = fresh();
    devRun(s, 'spirit hom 1');
    devRun(s, 'spirit berry 1');
    const [a, b] = s.spirits.map(x => x.id);
    expect(moveSpiritOrder(s, b, -1).ok).toBe(true);
    expect(orderedSpirits(s).map(x => x.id)).toEqual([b, a]);

    expect(setJob(s, a, 'fish').reason).toBe('fishBerry');
    expect(setJob(s, b, 'fish').ok).toBe(true);
    const berry = s.spirits.find(x => x.id === b)!;
    berry.en = 100;
    spiritFishOnce(s, berry);
    expect(berry.en).toBe(90);

    s.fields['3,13'] = { watered: false, crop: { type: 'morning_glory', age: 0, ripe: false, harvests: 0 } };
    const hom = s.spirits.find(x => x.id === a)!;
    expect(spiritWaterOnce(s, hom)).toBe('water');
    expect(hom.xp).toBeGreaterThanOrEqual(1);
  });

  it('mine checkpoints, lift, ladder, and beach digging work', () => {
    const s = fresh();
    expect(noteFloor(s, 5)).toBe(true);
    expect(noteFloor(s, 6)).toBe(false);
    expect(rideLift(s, 5).ok).toBe(true);
    expect(rideLift(s, 10).reason).toBe('locked');
    s.inv.ladder = 2;
    expect(useLadder(s, 8).to).toBe(10);
    expect(useLadder(s, 2).reason).toBe('today');

    const cells: Array<[number, number]> = [];
    for (let x = 1; x < 30; x++) cells.push([x, 32]);
    const spots = digSpots(s, cells);
    expect(spots.length).toBeGreaterThanOrEqual(6);
    expect(digAt(s, spots[0].x, spots[0].y).ok).toBe(true);
  });

  it('pets unlock on day 3 and respond to pet/feed', () => {
    const s = fresh();
    s.time.day = 3;
    expect(buyPet(s, 'cat').ok).toBe(true);
    expect(petPet(s, 'cat').ok).toBe(true);
    expect(petPet(s, 'cat').reason).toBe('already');
    expect(feedPet(s, 'cat').reason).toBe('noFood');
    expect(buy(s, 'food_cat', 1).ok).toBe(true);
    expect(feedPet(s, 'cat').ok).toBe(true);
    expect(aliveAnimals(s).length).toBe(0);
  });
});
