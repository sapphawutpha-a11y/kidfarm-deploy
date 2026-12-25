import type { NotifEntry } from './dom';

export interface ParsedNotifDelta {
  /** Message text without a trailing "+N" gain suffix. */
  base: string;
  /** Positive integer delta if the message ends with "+N", otherwise null. */
  delta: number | null;
}

const TRAILING_PLUS_RE = /^(.+?)\s*\+(\d+)$/;

/**
 * Extracts a trailing "+N" numeric gain from a notification message.
 * Examples:
 * - "นมสด เกรด C +1" -> { base: "นมสด เกรด C", delta: 1 }
 * - "ขึ้นขี่จักรยานแล้ว!" -> { base: "ขึ้นขี่จักรยานแล้ว!", delta: null }
 */
export function parseNotifDelta(msg: string): ParsedNotifDelta {
  const trimmed = msg.trim();
  const match = trimmed.match(TRAILING_PLUS_RE);
  if (match) {
    const delta = Number(match[2]);
    if (Number.isFinite(delta) && delta > 0) {
      return { base: match[1].trim(), delta };
    }
  }
  return { base: trimmed, delta: null };
}

export type IncomingNotif = Omit<NotifEntry, 'id' | 'baseMsg' | 'deltaSum' | 'count'>;

export interface CoalesceNotifResult {
  /** True when the incoming message merged into the latest notification entry. */
  merged: boolean;
  entry: NotifEntry;
}

/**
 * Inserts or coalesces a notification into the newest-first history list.
 *
 * When the newest entry has the same `kind`, `tab`, and base message:
 * - Messages with "+N" sum their deltas (e.g. "นมสด เกรด C +1" x3 -> "นมสด เกรด C +3").
 * - Messages without "+N" increment an occurrence suffix (e.g. "แจ้งเตือน (×2)").
 */
export function coalesceNotif(
  list: NotifEntry[],
  incoming: IncomingNotif,
  nextId: () => number,
  maxLen = 30,
): CoalesceNotifResult {
  const { base, delta } = parseNotifDelta(incoming.msg);
  const top = list[0];

  if (top && top.kind === incoming.kind && top.tab === incoming.tab) {
    const topParsed = top.baseMsg !== undefined
      ? { base: top.baseMsg, delta: top.deltaSum ?? null }
      : parseNotifDelta(top.msg);

    if (topParsed.base === base) {
      if (delta !== null && topParsed.delta !== null) {
        const nextDelta = topParsed.delta + delta;
        top.baseMsg = base;
        top.deltaSum = nextDelta;
        top.count = (top.count ?? 1) + 1;
        top.msg = `${base} +${nextDelta}`;
        top.time = incoming.time;
        if (incoming.icon) top.icon = incoming.icon;
        return { merged: true, entry: top };
      }
      if (delta === null && topParsed.delta === null) {
        const nextCount = (top.count ?? 1) + 1;
        top.baseMsg = base;
        top.count = nextCount;
        top.msg = `${base} (×${nextCount})`;
        top.time = incoming.time;
        if (incoming.icon) top.icon = incoming.icon;
        return { merged: true, entry: top };
      }
    }
  }

  const entry: NotifEntry = {
    id: nextId(),
    ...incoming,
    msg: delta !== null ? `${base} +${delta}` : base,
    baseMsg: base,
    ...(delta !== null ? { deltaSum: delta } : {}),
    count: 1,
  };
  list.unshift(entry);
  if (list.length > maxLen) list.length = maxLen;
  return { merged: false, entry };
}
