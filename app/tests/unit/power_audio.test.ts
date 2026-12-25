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

describe('PowerManager (Phase 5.2 FPS & sleep policy)', () => {
  it('caps mobile active FPS at 30 and idle at 20', () => {
    const pm = new PowerManager({ isMobile: true });
    const loop = makeMockLoop();
    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => true,
      isTitleVisible: () => false,
      isBlockingUI: () => false,
    });
    expect(pm.decide()).toBe(30);
    expect(pm.getCurrentFps()).toBe(30);
    expect(loop.fpsLimit).toBe(31);

    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => false,
      isTitleVisible: () => false,
      isBlockingUI: () => false,
    });
    expect(pm.decide()).toBe(20);
    pm.destroy();
  });

  it('allows desktop 60 FPS active and 30 FPS idle', () => {
    const pm = new PowerManager({ isMobile: false });
    const loop = makeMockLoop();
    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => true,
      isTitleVisible: () => false,
      isBlockingUI: () => false,
    });
    expect(pm.decide()).toBe(60);

    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => false,
      isTitleVisible: () => false,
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

  it('honors isFishingActive and setMaxFpsOverride', () => {
    const pm = new PowerManager({ isMobile: true });
    const loop = makeMockLoop();
    pm.attach({
      getGame: () => ({ loop } as unknown as import('phaser').Game),
      isBusy: () => false,
      isTitleVisible: () => false,
      isBlockingUI: () => true,
      isFishingActive: () => true,
    });
    expect(pm.decide()).toBe(30);

    pm.setMaxFpsOverride(24);
    expect(pm.decide()).toBe(24);
    expect(pm.getCurrentFps()).toBe(24);
    pm.setMaxFpsOverride(null);
    expect(pm.decide()).toBe(30);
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
