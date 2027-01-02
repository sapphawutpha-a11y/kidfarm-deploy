/* Phase 4 (v6.11.0) regression tests — Single-page Tools & Quick-Swap modal
 * (no tabs, top ON/OFF Edit Swap toggle, collapsible reorder drawer, unified grid + seeds). */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../../src/ui/uiManager';

const APP_ROOT = path.resolve(__dirname, '../..');
const readRel = (rel: string): string => fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');

describe('v6.11.0 Phase 4 — Single-Page Tools & Quick-Swap Modal', () => {
  it('replaces 2-tab .tgt422 switcher with single-page layout and top Edit Swap toggle', () => {
    const src = readRel('src/ui/infoPanels.ts');
    const start = src.indexOf('openToolsPanel(');
    const end = src.indexOf('openMenu(): void', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const fnSrc = src.slice(start, end);

    expect(fnSrc).not.toContain('tgt422');
    expect(fnSrc).not.toContain('data-t="slot"');
    expect(fnSrc).toContain('id="btnSwapEdit"');
    expect(fnSrc).toContain('data-edit-toggle');
    expect(fnSrc).toContain('aria-pressed=');
    expect(fnSrc).toContain('tools-cur-pill');
    expect(fnSrc).toContain('tools-swap-drawer');
    expect(fnSrc).toContain('class="grid422"');
    expect(fnSrc).toContain('class="seed-strip"');
    expect(fnSrc).toContain('โหมดจัดชุดสลับ');
    expect(fnSrc).toContain('Edit Swap');
    expect(fnSrc).not.toMatch(/[·—]/);
  });

  it('defines cohesive teak/parchment single-page tools CSS across desktop, landscape, and portrait', () => {
    const modalsCss = readRel('src/styles/modals.css');
    const mobileCss = readRel('src/styles/mobile.css');

    for (const sel of ['.tools-top-bar', '.tools-cur-pill', '.tools-edit-toggle', '.tools-swap-drawer', '.tools-seeds-sec']) {
      expect(modalsCss, `modals.css missing ${sel}`).toContain(sel);
    }
    expect(modalsCss).not.toContain('.tgt422');
    expect(modalsCss).toMatch(/\.tools422 \.grid422\s*\{[^}]*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
    expect(mobileCss).toMatch(/@media \(max-height:\s*460px\)[\s\S]*?\.tools422 \.grid422\s*\{[^}]*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
    expect(mobileCss).toMatch(/@media \(max-width:\s*560px\)[\s\S]*?\.tools422 \.grid422\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);

    const cssFiles = ['tokens.css', 'base.css', 'hud.css', 'modals.css', 'fishing.css', 'mobile.css'];
    for (const f of cssFiles) {
      expect(readRel(`src/styles/${f}`).toLowerCase()).not.toContain('backdrop-filter');
    }
  });

  it('cleans static HTML title middot and removes dead #hubCat1 setter', () => {
    const html = readRel('index.html');
    const titleMatch = html.match(/<title>([^<]*)<\/title>/);
    expect(titleMatch?.[1]).toBeTruthy();
    expect(titleMatch?.[1]).not.toMatch(/[·—]/);

    const uiSrc = readRel('src/ui/uiManager.ts');
    expect(uiSrc).not.toContain('#hubCat1');
  });

  it('keeps APP_VERSION and package.json at valid semver (v6.11.0+)', () => {
    expect(APP_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    const pkg = JSON.parse(readRel('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
