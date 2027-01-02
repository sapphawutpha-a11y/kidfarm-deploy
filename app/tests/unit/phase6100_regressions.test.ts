/* Phase 3 (v6.10.0) regression tests — Uniform 56x56px 3x2 touch action grid,
 * Symmetric 2x4 #hubPop grid with contextual Calendar/Arrange, balanced Title hierarchy,
 * zero middots in date_fmt, and top-left landscape mini-scene toasts. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATIC_ICONS } from '../../src/assets/iconManifest';
import { setLang, t } from '../../src/i18n';
import { APP_VERSION } from '../../src/ui/uiManager';

const APP_ROOT = path.resolve(__dirname, '../..');
const readRel = (rel: string): string => fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');

describe('v6.10.0 Phase 3 — Uniform Touch Buttons, Symmetric 2-Col Hub & Balanced Title', () => {
  it('unifies all 5 touch action buttons and #tToolsToggle to var(--tbtn) (56px portrait / 50px landscape)', () => {
    const tokensCss = readRel('src/styles/tokens.css');
    const hudCss = readRel('src/styles/hud.css');
    const mobileCss = readRel('src/styles/mobile.css');

    expect(tokensCss).toContain('--tbtn: 56px;');
    expect(mobileCss).toContain('--tbtn: 50px;');

    for (const sel of ['#touch .act', '#touch .quick420', '#touch .run-confirm', '#touch .sbtn', '#tToolsToggle']) {
      expect(hudCss, `hud.css missing ${sel}`).toContain(sel);
    }
    expect(hudCss).toMatch(/#touch \.act,[\s\S]*?#touch \.sbtn\s*\{[\s\S]*?width:\s*var\(--tbtn\);[\s\S]*?height:\s*var\(--tbtn\);/);
    expect(hudCss).toMatch(/#tToolsToggle\s*\{[\s\S]*?width:\s*var\(--tbtn\);[\s\S]*?height:\s*var\(--tbtn\);/);
  });

  it('gives #tWhis a painterly icon_spirit_whistle icon matching #tThr visual rhythm', () => {
    expect(STATIC_ICONS.has('icon_spirit_whistle')).toBe(true);
    const uiSrc = readRel('src/ui/uiManager.ts');
    expect(uiSrc).toContain("staticIconUrl('icon_spirit_whistle')");
  });

  it('uses symmetric 2-column #hubPop grid with contextual #hCal (outdoors) and #hArrange (indoors)', () => {
    expect(STATIC_ICONS.has('deco423_wall_calendar')).toBe(true);
    const uiSrc = readRel('src/ui/uiManager.ts');
    const hudCss = readRel('src/styles/hud.css');
    expect(hudCss).toContain('#hubPop .hub-grid.hub-grid-2');
    expect(uiSrc).toContain('class="hub-grid hub-grid-2"');
    expect(uiSrc).toContain('id="hCal"');
    expect(uiSrc).toContain("hubIconImg('deco423_wall_calendar'");
    expect(uiSrc).toContain("$('#hArrange')?.classList.toggle('hidden', !inHouse);");
    expect(uiSrc).toContain("$('#hCal')?.classList.toggle('hidden', inHouse);");
    expect(uiSrc).not.toContain('hub-subrow-3');
  });

  it('scrubs middots from date_fmt (TH/EN) and uiManager date/weather strings', () => {
    for (const lang of ['th', 'en'] as const) {
      setLang(lang);
      expect(t('date_fmt')).not.toMatch(/[·—]/);
    }
    const uiSrc = readRel('src/ui/uiManager.ts');
    expect(uiSrc).not.toContain('${this.dateText()} ·');
    expect(uiSrc).not.toContain("floor != null ? ` · ");
  });

  it('balances Title screen hierarchy with semantic primary/secondary/lang rows', () => {
    const titleSrc = readRel('src/ui/title.ts');
    const baseCss = readRel('src/styles/base.css');
    for (const cls of ['title-primary', 'title-sep', 'title-sec-row', 'title-lang-row']) {
      expect(titleSrc).toContain(cls);
      expect(baseCss).toContain(`.${cls}`);
    }
  });

  it('pins landscape mini-scene toasts to top-left clear of race banner title and podium', () => {
    const mobileCss = readRel('src/styles/mobile.css');
    expect(mobileCss).toMatch(/body\.mini-scene-mode #toasts\s*\{[\s\S]*?left:\s*max\(8px, env\(safe-area-inset-left\)\);/);
  });

  it('keeps APP_VERSION and package.json at valid semver (v6.10.0+)', () => {
    expect(APP_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    const pkg = JSON.parse(readRel('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
