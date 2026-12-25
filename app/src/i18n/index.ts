/* Unified bilingual i18n module (TH / EN) with live change subscribers. */
import { TH, ANIMAL_NAMES_TH, type TranslationDict } from './th';
import { EN, ANIMAL_NAMES_EN, type WidenedTranslationDict } from './en';

export type Lang = 'th' | 'en';
export type I18nParams = Record<string, string | number | boolean | null | undefined>;
type LangListener = (lang: Lang) => void;

const DICTS: Record<Lang, WidenedTranslationDict> = { th: TH, en: EN };
const ANIMAL_NAMES: Record<Lang, readonly string[]> = {
  th: ANIMAL_NAMES_TH,
  en: ANIMAL_NAMES_EN,
};

let currentLang: Lang = 'th';
const listeners = new Set<LangListener>();

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang): void {
  const next: Lang = lang === 'en' ? 'en' : 'th';
  currentLang = next;
  for (const fn of listeners) {
    try {
      fn(next);
    } catch {
      /* ignore subscriber errors */
    }
  }
}

export function onLangChange(fn: LangListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function raw(key: string, lang: Lang = currentLang): unknown {
  const parts = key.split('.');
  let cur: unknown = DICTS[lang];
  for (const p of parts) {
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, p)) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return cur;
}

export function t(key: string, params?: I18nParams): string {
  const val = raw(key, currentLang) ?? raw(key, 'th');
  if (typeof val === 'string') {
    if (!params) return val;
    return val.replace(/\{(\w+)\}/g, (_m, k: string) =>
      params[k] === undefined || params[k] === null ? '' : String(params[k])
    );
  }
  if (Array.isArray(val)) return val.join('\n');
  return key;
}

export function tList(key: string): string[] {
  const val = raw(key, currentLang) ?? raw(key, 'th');
  if (Array.isArray(val)) return val.map(v => String(v));
  if (typeof val === 'string') return [val];
  return [];
}

export function tLines(key: string, params?: I18nParams): string[] {
  return tList(key).map(line =>
    params
      ? line.replace(/\{(\w+)\}/g, (_m, k: string) =>
          params[k] === undefined || params[k] === null ? '' : String(params[k])
        )
      : line
  );
}

export function getAnimalNames(lang: Lang = currentLang): readonly string[] {
  return ANIMAL_NAMES[lang] ?? ANIMAL_NAMES.th;
}

export function eggLabel(eggKey: string): string {
  const [breed = 'native', grade = 'C', fertileStr = '0'] = eggKey.split('|');
  const fertile = fertileStr === '1';
  const breedName = t(`breeds.${breed}`);
  if (breed === 'golden') return t('items.golden_egg');
  const base = t('egg_label', { breed: breedName, grade });
  const f = fertile ? ` (${t('fertile')})` : '';
  return base === 'egg_label'
    ? `${currentLang === 'th' ? 'ไข่' : 'Egg'} ${breedName} ${grade}${f}`
    : `${base}${f}`;
}

export function itemName(key: string): string {
  if (key.startsWith('egg:')) return eggLabel(key.slice(4));
  if (key.startsWith('dish_') && key.endsWith(':SS')) {
    const base = t(`items.${key.slice(0, -3)}`);
    return `${base} ${t('masterwork_tag')}`;
  }
  if (key.startsWith('dish_') && key.endsWith(':S')) {
    const base = t(`items.${key.slice(0, -2)}`);
    return `${base} ${t('gourmet_tag')}`;
  }
  return t(`items.${key}`);
}

const WEEKDAYS_TH = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'] as const;
const WEEKDAYS_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export function weekdayName(idx: number, lang: Lang = currentLang): string {
  const i = ((idx % 7) + 7) % 7;
  return lang === 'th' ? WEEKDAYS_TH[i] : WEEKDAYS_EN[i];
}

export function weekdayShort(idx: number): string {
  const arr = tList('weekday_short');
  const i = ((idx % 7) + 7) % 7;
  return arr[i] ?? weekdayName(i).slice(0, 3);
}

export function isThai(): boolean {
  return currentLang === 'th';
}

export type { TranslationDict, WidenedTranslationDict };
export { TH, EN };
