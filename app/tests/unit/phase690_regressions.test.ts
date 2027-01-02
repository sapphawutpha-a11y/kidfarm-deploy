/* Phase 2 (v6.9.0) regression tests — Anti-AI Thai Teak & Parchment Theme,
 * Painterly Hub Icons, Stray Middot/Em-Dash Scrub, and Landscape Mini-Scene Toast Fix. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATIC_ICONS } from '../../src/assets/iconManifest';
import { setLang, t } from '../../src/i18n';
import { APP_VERSION } from '../../src/ui/uiManager';

const APP_ROOT = path.resolve(__dirname, '../..');
const readRel = (rel: string): string => fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');

describe('v6.9.0 Phase 2 — Handcrafted Thai Teak Theme, Painterly Hub Icons & AI Copy Scrub', () => {
  it('replaces candy SaaS web colors with Thai teak, terracotta, sage, kram indigo & brass gold', () => {
    const tokensCss = readRel('src/styles/tokens.css');
    const baseCss = readRel('src/styles/base.css');
    const modalsCss = readRel('src/styles/modals.css');
    const hudCss = readRel('src/styles/hud.css');
    const fishingCss = readRel('src/styles/fishing.css');

    // No old candy web hexes remain in core theme/button/toast stylesheets
    for (const candy of ['#dc5b86', '#e86f99', '#ffc8db', '#6ec485', '#6db4ea', '#ffe9f1', '#6aa9ff', '#cf5248']) {
      expect(tokensCss).not.toContain(candy);
      expect(baseCss).not.toContain(candy);
      expect(modalsCss).not.toContain(candy);
      expect(hudCss).not.toContain(candy);
      expect(fishingCss).not.toContain(candy);
    }

    // Zero backdrop-filter (iOS 60 FPS constraint)
    for (const css of [tokensCss, baseCss, modalsCss, hudCss, fishingCss]) {
      expect(css).not.toMatch(/backdrop-filter\s*:/);
    }

    // Save Manager cohesive tags & teak plaque toasts present
    expect(modalsCss).toContain('.tag.mint');
    expect(modalsCss).toContain('.tag.sky');
    expect(hudCss).toContain('#toasts .toast');
    expect(hudCss).toContain('border-left: 5px solid #e0a526');
  });

  it('uses 8 existing painterly STATIC_ICONS assets inside #hubPop via hubIconImg()', () => {
    const uiSrc = readRel('src/ui/uiManager.ts');
    const hubIconKeys = [
      'p_f_0_0',
      'hen_native_0',
      'sp_hom_walk_0',
      'icon_bag_1',
      'deco423_diary',
      'board_calendar',
      'tool_hammer',
      'house',
    ];
    for (const k of hubIconKeys) {
      expect(STATIC_ICONS.has(k), `STATIC_ICONS missing ${k}`).toBe(true);
      expect(uiSrc, `uiManager missing hubIconImg('${k}'`).toContain(`hubIconImg('${k}'`);
    }
    const hudCss = readRel('src/styles/hud.css');
    const mobileCss = readRel('src/styles/mobile.css');
    expect(hudCss).toContain('#hubPop .iconbtn img.hub-ic');
    expect(mobileCss).toContain('#hubPop .iconbtn img.hub-ic');
  });

  it('scrubs stray middots (·) and em-dashes (—) from Title, Save Manager, Status, Settings & key i18n copy', () => {
    const saveMgrSrc = readRel('src/ui/saveManagerModal.ts');
    const titleSrc = readRel('src/ui/title.ts');
    const infoSrc = readRel('src/ui/infoPanels.ts');
    const infoNoComments = infoSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

    expect(saveMgrSrc).not.toMatch(/[·—]/);
    expect(titleSrc).not.toMatch(/[·—]/);
    expect(infoNoComments).not.toMatch(/[·—]/);

    for (const lang of ['th', 'en'] as const) {
      setLang(lang);
      for (const k of ['save_mgr.independent_note', 'save_corrupt_backup', 'help', 'help_touch', 'p34.sync_day']) {
        expect(t(k), `${lang}:${k}`).not.toMatch(/[·—]/);
      }
    }
  });

  it('keeps mini-scene toasts pinned to top edge on short landscape viewports', () => {
    const mobileCss = readRel('src/styles/mobile.css');
    expect(mobileCss).toContain('body.mini-scene-mode #toasts');
    expect(mobileCss).toContain('top: max(6px, env(safe-area-inset-top));');
  });

  it('uses v6.x APP_VERSION and package.json', () => {
    expect(APP_VERSION).toMatch(/^v6\.\d+\.\d+$/);
    const pkg = JSON.parse(readRel('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^6\.\d+\.\d+$/);
  });
});
