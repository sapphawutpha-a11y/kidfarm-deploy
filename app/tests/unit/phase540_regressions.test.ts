// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_VERSION, UIManager, pxIcon, PIXEL_ICON_URI } from '../../src/ui';

const APP_ROOT = resolve(__dirname, '../..');
const readApp = (rel: string): string => readFileSync(resolve(APP_ROOT, rel), 'utf8');

describe('v5.4.2 Phase 2 Regressions — 9-Slice Teak UI, Offline Thai Pixel Font, Diegetic UI & Game Feel', () => {
  it('1. APP_VERSION is v5.x and OFL Chakra Petch font + 9-Slice wood frame + pixel icons are bundled', () => {
    expect(APP_VERSION).toMatch(/^v[56]\.\d+\.\d+$/);
    expect(existsSync(resolve(APP_ROOT, 'public/assets/fonts/ChakraPetch-SemiBold.ttf'))).toBe(true);
    expect(existsSync(resolve(APP_ROOT, 'public/assets/fonts/ChakraPetch-Bold.ttf'))).toBe(true);
    expect(existsSync(resolve(APP_ROOT, 'public/assets/fonts/OFL-ChakraPetch.txt'))).toBe(true);
    expect(existsSync(resolve(APP_ROOT, 'public/assets/ui/wood_frame_9slice.png'))).toBe(true);
    for (const k of ['ic_heart.png', 'ic_sparkle.png', 'ic_star.png', 'ic_trophy.png']) {
      expect(existsSync(resolve(APP_ROOT, `public/assets/ui/${k}`))).toBe(true);
    }
  });

  it('2. Styles use Chakra Petch, tiled 9-Slice teak wood (round, no stretch), smooth door fade (no black circle), and zero backdrop-filter', () => {
    const tokens = readApp('src/styles/tokens.css');
    const base = readApp('src/styles/base.css');
    const modals = readApp('src/styles/modals.css');
    const allCss = `${tokens}\n${base}\n${modals}`;

    expect(tokens).toContain("font-family: 'Chakra Petch'");
    expect(tokens).toContain('--ui-wood-frame: url("data:image/png;base64,');
    expect(allCss).not.toMatch(/backdrop-filter/i);
    expect(modals).toContain('border-image: var(--ui-wood-frame) 16 fill / 16px round;');
    expect(modals).not.toContain('border-image-repeat: stretch');
    expect(base).toContain('#fade.door');
    expect(base).not.toContain('clip-path: circle(');
  });

  it('3. pixelIcons exports valid inline PNG data URIs and pxIcon renders crisp <img> markup', () => {
    for (const k of ['heart', 'sparkle', 'star', 'trophy'] as const) {
      expect(PIXEL_ICON_URI[k]).toMatch(/^data:image\/png;base64,/);
      const html = pxIcon(k, 'sm');
      expect(html).toContain('<img class="px-ic sm"');
      expect(html).toContain(PIXEL_ICON_URI[k]);
    }
  });

  it('4. UIManager diegetic controls: pixel heartsHTML, wooden signPlate, top-right batched #toasts pickup, and smooth race-safe door fade', () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = '<div id="ui"></div><div id="toasts"></div>';
      const ui = new UIManager();
      ui.init({ getState: () => null, isRidingBike: () => false } as unknown as Parameters<UIManager['init']>[0]);

      // heartsHTML uses crisp pixel heart icons, not Unicode ♥
      const hHtml = ui.heartsHTML(350);
      expect(hHtml).toContain('class="px-ic');
      expect(hHtml).not.toContain('♥');

      // Wooden signPlate shows & closes via closePopovers()
      ui.showSignPlate('แปลงผักแม่พลอย', 'พรวนดินแล้วหว่านเมล็ดได้เลย');
      const plate = document.querySelector('#signPlate') as HTMLElement;
      expect(plate.classList.contains('hidden')).toBe(false);
      expect(plate.textContent).toContain('แปลงผักแม่พลอย');
      ui.closePopovers();
      expect(plate.classList.contains('hidden')).toBe(true);

      // Batched pickup notifications render in top-right #toasts (never behind D-pad), merge repeated items, and cap at 2
      ui.pushPickup('crop_corn', 'ข้าวโพด', 1);
      ui.pushPickup('crop_corn', 'ข้าวโพด', 2);
      const rows1 = document.querySelectorAll('#toasts .toast');
      expect(rows1.length).toBe(1);
      expect(rows1[0].textContent).toContain('ข้าวโพด');
      expect(rows1[0].textContent).toContain('×3');

      for (let i = 0; i < 4; i++) ui.pushPickup(`item_${i}`, `Item ${i}`, 1);
      expect(document.querySelectorAll('#toasts .toast').length).toBeLessThanOrEqual(2);

      // Smooth 140ms door fade toggles .door (no black circle), invokes callback, and survives rapid re-entry cleanly
      const onMid1 = vi.fn();
      const onMid2 = vi.fn();
      ui.fadeIris(onMid1);
      const fadeEl = document.querySelector('#fade') as HTMLElement;
      expect(fadeEl.classList.contains('door')).toBe(true);
      expect(fadeEl.classList.contains('on')).toBe(true);
      vi.advanceTimersByTime(190); // first fade opened, cleanup scheduled in 160ms
      expect(onMid1).toHaveBeenCalledTimes(1);
      // Immediately trigger a second door fade before cleanup fires
      ui.fadeIris(onMid2);
      vi.advanceTimersByTime(120);
      expect(fadeEl.classList.contains('door')).toBe(true);
      vi.advanceTimersByTime(40);
      expect(onMid2).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(260);
      expect(fadeEl.classList.contains('on')).toBe(false);
      expect(fadeEl.classList.contains('door')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('5. Zero leftover sparkle/gift/trophy emojis or Thai em-dashes in upgraded controllers & UI modules', () => {
    const files = [
      'src/game/controller/InteractionHandler.ts',
      'src/game/controller/GameController.ts',
      'src/ui/npcModals.ts',
      'src/ui/shopPanels.ts',
      'src/ui/activityPanels.ts',
      'src/ui/infoPanels.ts',
    ];
    for (const f of files) {
      const src = readApp(f);
      expect(src, `${f} should have no ✨/🎁/🏆 emojis`).not.toMatch(/[✨🎁🏆]/u);
    }
    // Verify no Thai prose em-dashes left in UI modals
    for (const f of ['src/ui/npcModals.ts', 'src/ui/shopPanels.ts', 'src/ui/activityPanels.ts']) {
      const src = readApp(f);
      expect(src, `${f} should have no Thai em-dashes`).not.toMatch(/[\u0E00-\u0E7F][^\n'"]*—/);
    }
    // InteractionHandler is 100% centralized in i18n (zero isThai() calls)
    expect(readApp('src/game/controller/InteractionHandler.ts')).not.toContain('isThai(');
    // th.ts has zero raw ♥ emoji
    expect(readApp('src/i18n/th.ts')).not.toContain('♥');
  });

  it('6. Game Feel & Atmospheric Polish: 3-step ActionFx, scaled micro floating text, ItemPop resolver, Warm Additive Night Lights, Unified Contact Shadows & Fishing Font', () => {
    const fx = readApp('src/game/world/actionFx.ts');
    expect(fx).toContain('spawnFloatingText(');
    expect(fx).toContain('.setScale(0.20)');
    expect(fx).toContain('spawnItemPop(');
    expect(fx).toContain('resolveItemPopTex(');
    expect(fx).toContain('materialBurst(');
    expect(fx).toContain('spawnSmearArc(');

    const amb = readApp('src/game/world/worldAmbiance.ts');
    expect(amb).toContain('__kf_warm_light_64');
    expect(amb).toContain('Phaser.BlendModes.ADD');
    expect(amb).toContain('17.5');

    const ws = readApp('src/game/world/WorldScene.ts');
    expect(ws).toContain('decorShadows');
    expect(ws).toContain('0x48c966');
    expect(ws).toContain('0xe05248');
    expect(ws).toContain('onDoorFade');
    expect(ws).toContain('this.teleporting = true;');

    // Unified indigo contact shadow across NPCs and pets too
    expect(readApp('src/game/world/npcSystem.ts')).toContain('0x241936');
    expect(readApp('src/game/world/petSystem.ts')).toContain('0x241936');
    // Fishing HUD uses bundled Chakra Petch font (extracted cleanly to fishing.css in v6.1.0)
    expect(readApp('src/styles/fishing.css')).toContain("font-family: 'Chakra Petch'");
  });
});
