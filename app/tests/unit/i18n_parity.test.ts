import { describe, expect, it } from 'vitest';
import { EN, TH, onLangChange, setLang, t } from '../../src/i18n';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const k of Object.keys(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    const v = obj[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, p));
    } else {
      keys.push(p);
    }
  }
  return keys;
}

describe('i18n parity & live switching', () => {
  it('TH and EN have identical nested key sets', () => {
    const thKeys = new Set(collectKeys(TH as unknown as Record<string, unknown>));
    const enKeys = new Set(collectKeys(EN as unknown as Record<string, unknown>));
    const missingEn = [...thKeys].filter(k => !enKeys.has(k));
    const missingTh = [...enKeys].filter(k => !thKeys.has(k));
    expect(missingEn).toEqual([]);
    expect(missingTh).toEqual([]);
  });

  it('setLang notifies subscribers immediately (Low #8)', () => {
    const seen: string[] = [];
    const unsub = onLangChange(l => seen.push(l));
    setLang('en');
    expect(t('close')).toBeTruthy();
    setLang('th');
    unsub();
    expect(seen).toEqual(['en', 'th']);
  });
});
