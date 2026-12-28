// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_VERSION, UIManager, pxIcon, PIXEL_ICON_URI } from '../../src/ui';

const APP_ROOT = resolve(__dirname, '../..');
const readApp = (rel: string): string => readFileSync(resolve(APP_ROOT, rel), 'utf8');

describe('v5.4.0 Phase 2 Regressions — 9-Slice Teak UI, Offline Thai Pixel Font, Diegetic UI & Game Feel', () => {
  it('1. APP_VERSION is v5.4.0 and OFL Chakra Petch font + 9-Slice wood frame + pixel icons are bundled', () => {
    expect(APP_VERSION).toBe('v5.4.0');
    expect(existsSync(resolve(APP_ROOT, 'public/assets/fonts/ChakraPetch-SemiBold.ttf'))).toBe(true);
    expect(existsSync(resolve(APP_ROOT, 'public/assets/fonts/ChakraPetch-Bold.ttf'))).toBe(true);
    expect(existsSync(resolve(APP_ROOT, 'public/assets/fonts/OFL-ChakraPetch.txt'))).toBe(true);
    expect(existsSync(resolve(APP_ROOT, 'public/assets/ui/wood_frame_9slice.png'))).toBe(true);
    for (const k of ['ic_heart.png', 'ic_sparkle.png', 'ic_star.png', 'ic_trophy.png']) {
      expect(existsSync(resolve(APP_ROOT, `public/assets/ui/${k}`))).toBe(true);
    }
  });

  it('2. Styles use Chakra Petch, tiled 9-Slice teak wood (round, no stretch), Iris Wipe, and zero backdrop-filter', () => {
    const tokens = readApp('src/styles/tokens.css');
    const base = readApp('src/styles/base.css');
    const modals = readApp('src/styles/modals.css');
    const allCss = `${tokens}\n${base}\n${modals}`;

    expect(tokens).toContain("font-family: 'Chakra Petch'");
    expect(tokens).toContain('--ui-wood-frame: url("data:image/png;base64,');
    expect(allCss).not.toMatch(/backdrop-filter/i);
    expect(modals).toContain('border-image: var(--ui-wood-frame) 16 fill / 16px round;');
    expect(modals).not.toContain('border-image-repeat: stretch');
    expect(base).toContain('#fade.iris');
    expect(base).toContain('clip-path: circle(');
  });

  it('3. pixelIcons exports valid inline PNG data URIs and pxIcon renders crisp <img> markup', () => {
    for (const k of ['heart', 'sparkle', 'star', 'trophy'] as const) {
      expect(PIXEL_ICON_URI[k]).toMatch(/^data:image\/png;base64,/);
      const html = pxIcon(k, 'sm');
      expect(html).toContain('<img class="px-ic sm"');
      expect(html).toContain(PIXEL_ICON_URI[k]);
    }
  });

  it('4. UIManager diegetic controls: pixel heartsHTML, wooden signPlate, batched pickupFeed, and fadeIris', () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = '<div id="ui"></div>';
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

      // Batched pickup feed merges repeated items into one row and caps at 4 rows
      ui.pushPickup('crop_corn', 'ข้าวโพด', 1);
      ui.pushPickup('crop_corn', 'ข้าวโพด', 2);
      const rows1 = document.querySelectorAll('#pickupFeed .pf-row');
      expect(rows1.length).toBe(1);
      expect(rows1[0].textContent).toContain('×3');

      for (let i = 0; i < 6; i++) ui.pushPickup(`item_${i}`, `Item ${i}`, 1);
      expect(document.querySelectorAll('#pickupFeed .pf-row').length).toBeLessThanOrEqual(4);

      // Iris Wipe toggles .iris and invokes callback
      const onMid = vi.fn();
      ui.fadeIris(onMid);
      const fadeEl = document.querySelector('#fade') as HTMLElement;
      expect(fadeEl.classList.contains('iris')).toBe(true);
      expect(fadeEl.classList.contains('on')).toBe(true);
      vi.advanceTimersByTime(250);
      expect(onMid).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(400);
      expect(fadeEl.classList.contains('on')).toBe(false);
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
  });

  it('6. Game Feel & Atmospheric Polish: 3-step ActionFx, Warm Additive Night Lights, Tree Contact Shadows & Green/Red Tile Highlight', () => {
    const fx = readApp('src/game/world/actionFx.ts');
    expect(fx).toContain('spawnFloatingText(');
    expect(fx).toContain('spawnItemPop(');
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
  });
});
