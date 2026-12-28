import { describe, expect, it, vi } from 'vitest';
import { AudioManager, MAX_ACTIVE_VOICES } from '../../src/game/audio/audio';
import { PowerManager } from '../../src/game/power/power';

function makeMockLoop() {
  return {
    fpsLimit: 62,
    _limitRate: 1000 / 62,
    sleep: vi.fn(),
    wake: vi.fn(),
    resetDelta: vi.fn(),
  };
}

describe('PowerManager (Phase 5.2.10 native 60 FPS & sleep policy)', () => {
  it('runs mobile at native 60 FPS vsync (fpsLimit=0) when active and drops to 30 FPS on blocking UI', () => {
    const pm = new PowerManager({ isMobile: true });
    const loop = makeMockLoop();
    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => true,
      isTitleVisible: () => false,
      isBlockingUI: () => false,
    });
    expect(pm.decide()).toBe(60);
    expect(pm.getCurrentFps()).toBe(60);
    expect(loop.fpsLimit).toBe(0);
    expect(loop._limitRate).toBe(0);

    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => false,
      isTitleVisible: () => false,
      isBlockingUI: () => true,
    });
    expect(pm.decide()).toBe(30);
    expect(loop.fpsLimit).toBe(31);
    pm.destroy();
  });

  it('keeps desktop at 60 FPS active/idle without 2.5s stutter drop and 30 FPS on title', () => {
    const pm = new PowerManager({ isMobile: false });
    const loop = makeMockLoop();
    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => false,
      isTitleVisible: () => false,
      isBlockingUI: () => false,
    });
    expect(pm.decide()).toBe(60);
    expect(loop.fpsLimit).toBe(0);

    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => false,
      isTitleVisible: () => true,
      isBlockingUI: () => false,
    });
    expect(pm.decide()).toBe(30);
    pm.destroy();
  });

  it('sleeps loop when hidden (0 FPS) and wakes with resetDelta()', () => {
    const pm = new PowerManager({ isMobile: false });
    const loop = makeMockLoop();
    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => true,
      isTitleVisible: () => false,
      isBlockingUI: () => false,
    });

    pm.hidden = true;
    pm.tick();
    expect(pm.decide()).toBe(0);
    expect(pm.getCurrentFps()).toBe(0);
    expect(pm.isLoopSleeping()).toBe(true);
    expect(loop.sleep).toHaveBeenCalledTimes(1);

    pm.hidden = false;
    pm.tick();
    expect(pm.isLoopSleeping()).toBe(false);
    expect(loop.resetDelta).toHaveBeenCalledTimes(1);
    expect(loop.wake).toHaveBeenCalledTimes(1);
    pm.destroy();
  });

  it('honors isFishingActive at 60 FPS and setMaxFpsOverride', () => {
    const pm = new PowerManager({ isMobile: true });
    const loop = makeMockLoop();
    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => false,
      isTitleVisible: () => false,
      isBlockingUI: () => true,
      isFishingActive: () => true,
    });
    expect(pm.decide()).toBe(60);

    pm.setMaxFpsOverride(30);
    expect(pm.decide()).toBe(30);
    expect(pm.getCurrentFps()).toBe(30);
    pm.setMaxFpsOverride(null);
    expect(pm.decide()).toBe(60);
    pm.destroy();
  });
});

describe('AudioManager (Phase 5.2 pure synth & sea ambiance lifecycle)', () => {
  it('exposes safe polyphony limit and toggles sea ambiance cleanly in Node', () => {
    expect(MAX_ACTIVE_VOICES).toBe(12);
    const audio = new AudioManager();
    expect(audio.isSeaAmbianceActive()).toBe(false);
    expect(audio.getActiveVoiceCount()).toBe(0);
    audio.startSeaAmbiance();
    expect(audio.isSeaAmbianceActive()).toBe(true);
    audio.sfx('cast');
    audio.sfx('bite');
    audio.sfx('boat_horn');
    audio.stopSeaAmbiance();
    expect(audio.isSeaAmbianceActive()).toBe(false);
    audio.destroy();
  });
});
