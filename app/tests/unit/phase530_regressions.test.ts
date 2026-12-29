import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AudioManager,
  MUSIC_LOWPASS_HZ,
  MUSIC_VOL_DUCKED,
  MUSIC_VOL_NORMAL,
  SFX_LOWPASS_HZ,
  pitchJitter,
  type FootstepSurface,
} from '../../src/game/audio/audio';
import { setLang, t } from '../../src/i18n';
import { TH } from '../../src/i18n/th';
import { APP_VERSION } from '../../src/ui';

function collectStrings(obj: unknown, out: string[] = []): string[] {
  if (typeof obj === 'string') {
    out.push(obj);
  } else if (Array.isArray(obj)) {
    for (const v of obj) collectStrings(v, out);
  } else if (obj && typeof obj === 'object') {
    for (const v of Object.values(obj)) collectStrings(v, out);
  }
  return out;
}

describe('v5.3.0 Phase 1 Regressions — Thai Copy Polish, WebAudio Foley/Ducking & DEV Gates', () => {
  it('1. APP_VERSION is v5.x and TH dictionary contains zero em-dashes (—)', () => {
    expect(APP_VERSION).toMatch(/^v[56]\.\d+\.\d+$/);
    const allThai = collectStrings(TH);
    const withEmDash = allThai.filter(s => s.includes('—'));
    expect(withEmDash).toEqual([]);
  });

  it('2. Centralized sys.* and act.* i18n keys resolve naturally in TH and EN without em-dashes', () => {
    const keys = [
      'sys.no_local_save',
      'sys.cloud_sync_fail',
      'sys.sprinkler_blocked',
      'act.sign_field',
      'act.sign_orchard',
      'act.pet_no_food',
      'act.animal_brushed_done',
    ];
    for (const lang of ['th', 'en'] as const) {
      setLang(lang);
      for (const k of keys) {
        const val = t(k, { name: 'น้องมอ', n: 3, total: 5, pct: 80, h: 5, happy: 80, crop: 'ข้าวโพด', days: 2, clean: 90, feed: 10, trough: 4, names: 'น้องมอม', base: 'แร่', loot: '500' });
        expect(val).not.toBe(k);
        expect(val).not.toContain('—');
      }
    }
    setLang('th');
  });

  it('3. AudioManager provides warm low-pass bounds, bounded pitchJitter, ducking, ambient context, and 5 footstep surfaces', () => {
    expect(SFX_LOWPASS_HZ).toBeGreaterThanOrEqual(2400);
    expect(SFX_LOWPASS_HZ).toBeLessThanOrEqual(3200);
    expect(MUSIC_LOWPASS_HZ).toBeGreaterThanOrEqual(2800);
    expect(MUSIC_VOL_DUCKED).toBeLessThan(MUSIC_VOL_NORMAL);

    // pitchJitter stays strictly within [1 - spread, 1 + spread]
    expect(pitchJitter(0.06, () => 0)).toBeCloseTo(0.94, 5);
    expect(pitchJitter(0.06, () => 0.5)).toBeCloseTo(1.0, 5);
    expect(pitchJitter(0.06, () => 1)).toBeCloseTo(1.06, 5);

    const audio = new AudioManager();
    expect(audio.isDucked()).toBe(false);
    audio.setDucking(true);
    expect(audio.isDucked()).toBe(true);
    audio.setDucking(false);
    expect(audio.isDucked()).toBe(false);

    audio.setAmbientContext({ room: 'out', hour: 8, weather: 'sun' });
    const surfaces: FootstepSurface[] = ['grass', 'stone', 'wood', 'bridge', 'sand'];
    for (const surf of surfaces) {
      audio.footstep(false, surf);
      audio.footstep(true, surf);
    }
    audio.sfx('egg', { combo: 3 });
    audio.sfx('splash');
    audio.sfx('till');
    audio.sfx('chop');
    audio.destroy();
  });

  it('4. Production hygiene: QA hook and FishingScene F9 debug overlay are gated behind import.meta.env.DEV', () => {
    const gcSrc = readFileSync(resolve(process.cwd(), 'src/game/controller/GameController.ts'), 'utf8');
    expect(gcSrc).toMatch(/if\s*\(import\.meta\.env\.DEV\)\s*\{\s*maybeInstallQaHook\(this\);/);

    const fishSrc = readFileSync(resolve(process.cwd(), 'src/game/world/FishingScene.ts'), 'utf8');
    expect(fishSrc).toMatch(/if\s*\(import\.meta\.env\.DEV\s*&&\s*e\.code\s*===\s*'F9'\)/);
  });
});
