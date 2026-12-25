import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  collectMachine,
  calendar,
  chestCap,
  newGame,
  endDayRanch,
  process,
  processingMachineItems,
  readyMachineItems,
} from '../../src/core';
import type { NotifEntry } from '../../src/ui/dom';
import { coalesceNotif, parseNotifDelta } from '../../src/ui/notifUtils';

describe('Phase 5.10: Notification coalescing (Option 1A)', () => {
  it('parses trailing +N deltas cleanly', () => {
    expect(parseNotifDelta('นมสด เกรด C +1')).toEqual({ base: 'นมสด เกรด C', delta: 1 });
    expect(parseNotifDelta('เก็บไข่ +4')).toEqual({ base: 'เก็บไข่', delta: 4 });
    expect(parseNotifDelta('ขึ้นขี่จักรยานแล้ว!')).toEqual({ base: 'ขึ้นขี่จักรยานแล้ว!', delta: null });
  });

  it('coalesces 3 consecutive milk gains into a single +3 notification', () => {
    const list: NotifEntry[] = [];
    let seq = 1;
    const nextId = () => seq++;

    const r1 = coalesceNotif(list, { msg: 'นมสด เกรด C +1', kind: 'good', tab: 'farm', time: '06:15' }, nextId);
    const r2 = coalesceNotif(list, { msg: 'นมสด เกรด C +1', kind: 'good', tab: 'farm', time: '06:15' }, nextId);
    const r3 = coalesceNotif(list, { msg: 'นมสด เกรด C +1', kind: 'good', tab: 'farm', time: '06:16' }, nextId);

    expect(r1.merged).toBe(false);
    expect(r2.merged).toBe(true);
    expect(r3.merged).toBe(true);
    expect(list).toHaveLength(1);
    expect(list[0].msg).toBe('นมสด เกรด C +3');
    expect(list[0].time).toBe('06:16');
  });

  it('coalesces repeated non-numeric notifications with (×N) and keeps distinct entries separate', () => {
    const list: NotifEntry[] = [];
    let seq = 1;
    const nextId = () => seq++;

    coalesceNotif(list, { msg: 'ขึ้นขี่จักรยานแล้ว!', kind: 'good', tab: 'farm', time: '06:06' }, nextId);
    coalesceNotif(list, { msg: 'ขึ้นขี่จักรยานแล้ว!', kind: 'good', tab: 'farm', time: '06:07' }, nextId);
    coalesceNotif(list, { msg: 'นมสด เกรด C +2', kind: 'good', tab: 'farm', time: '06:10' }, nextId);
    coalesceNotif(list, { msg: 'นมสด เกรด C +1', kind: 'good', tab: 'farm', time: '06:11' }, nextId);

    expect(list).toHaveLength(2);
    expect(list[0].msg).toBe('นมสด เกรด C +3');
    expect(list[1].msg).toBe('ขึ้นขี่จักรยานแล้ว! (×2)');
  });
});

describe('Phase 5.10: Manual collection for barn processing machines (Option 2A)', () => {
  it('keeps finished cheese and yarn on the machine overnight instead of auto-granting', () => {
    const s = newGame();
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    s.time.day = 2;
    s.inv.milk_C = 2;
    s.inv.wool_B = 1;

    expect(process(s, 'milk_C').ok).toBe(true);
    expect(process(s, 'milk_C').ok).toBe(true);
    expect(process(s, 'wool_B').ok).toBe(true);

    const report1: Array<{ key: string; p: Record<string, string | number> }> = [];
    endDayRanch(s, report1, calendar(2), 'sunny', { L: 0, mult: 1 });

    // Not auto-granted into inventory
    expect(s.inv.cheese_C ?? 0).toBe(0);
    expect(s.inv.yarn_B ?? 0).toBe(0);

    // Waiting ready on the machines
    expect(readyMachineItems(s, 'press')).toHaveLength(2);
    expect(processingMachineItems(s, 'press')).toHaveLength(0);
    expect(readyMachineItems(s, 'wheel')).toHaveLength(1);
    expect(report1.filter(r => r.key === 'rpt_machine_done')).toHaveLength(3);

    // A second overnight tick does NOT duplicate reports or lose ready items
    const report2: Array<{ key: string; p: Record<string, string | number> }> = [];
    endDayRanch(s, report2, calendar(3), 'sunny', { L: 0, mult: 1 });
    expect(readyMachineItems(s, 'press')).toHaveLength(2);
    expect(report2.filter(r => r.key === 'rpt_machine_done')).toHaveLength(0);

    // Manual collection transfers items to inventory and clears ready queue
    const resPress = collectMachine(s, 'press');
    expect(resPress).toEqual({ ok: true, collected: ['cheese_C', 'cheese_C'], remaining: 0, bagFull: false });
    expect(s.inv.cheese_C).toBe(2);
    expect(readyMachineItems(s, 'press')).toHaveLength(0);
    expect(s.collection.discovered.cheese?.count).toBe(2);

    const resWheel = collectMachine(s, 'wheel');
    expect(resWheel).toEqual({ ok: true, collected: ['yarn_B'], remaining: 0, bagFull: false });
    expect(s.inv.yarn_B).toBe(1);
    expect(readyMachineItems(s, 'wheel')).toHaveLength(0);
  });

  it('preserves in-progress entries when collecting ready entries, and leaves items on machine if bag is full', () => {
    const s = newGame();
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    s.ranch.wheel = [
      { key: 'wool_A', days: 0 },
      { key: 'wool_C', days: 1 },
    ];

    // Fill all bag AND chest slots with distinct non-exempt items so yarn_A cannot be added
    s.inv = {};
    s.eggs = {};
    const cap = BALANCE.P34.BAG_LEVELS[s.p34.bagLv];
    for (let i = 0; i < cap; i++) {
      s.inv[`stone_${i}`] = 1;
    }
    const cCap = chestCap(s);
    for (let i = 0; i < cCap; i++) {
      s.p34.chest[`ore_${i}`] = 1;
    }

    const blocked = collectMachine(s, 'wheel');
    expect(blocked.ok).toBe(false);
    expect(blocked.bagFull).toBe(true);
    expect(blocked.remaining).toBe(1);
    expect(s.ranch.wheel).toHaveLength(2);

    // Free one slot and collect again: ready item is collected, in-progress item stays
    delete s.inv.stone_0;
    const okRes = collectMachine(s, 'wheel');
    expect(okRes).toEqual({ ok: true, collected: ['yarn_A'], remaining: 0, bagFull: false });
    expect(s.inv.yarn_A).toBe(1);
    expect(readyMachineItems(s, 'wheel')).toHaveLength(0);
    expect(processingMachineItems(s, 'wheel')).toHaveLength(1);
  });
});
