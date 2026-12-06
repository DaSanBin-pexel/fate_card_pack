import { describe, expect, it, vi } from 'vitest';
import { gameEventBus } from './eventBus';
import {
  ASSETS_MANIFEST,
  CHARACTER_ASSET_KEY_BY_STAGE,
  hasExternalAsset,
} from '../assets/manifest';
import { getLifeStageByAge } from '../core/types';

describe('Phase 1 architecture skeleton', () => {
  it('routes age to the correct 5 life stages', () => {
    expect(getLifeStageByAge(0)).toBe('child');
    expect(getLifeStageByAge(12)).toBe('child');
    expect(getLifeStageByAge(13)).toBe('youth');
    expect(getLifeStageByAge(22)).toBe('youth');
    expect(getLifeStageByAge(23)).toBe('adult');
    expect(getLifeStageByAge(44)).toBe('adult');
    expect(getLifeStageByAge(45)).toBe('middle');
    expect(getLifeStageByAge(64)).toBe('middle');
    expect(getLifeStageByAge(65)).toBe('elder');
    expect(getLifeStageByAge(100)).toBe('elder');
  });

  it('delivers typed events over gameEventBus and cleans up unsubscribe', () => {
    const handler = vi.fn();
    const off = gameEventBus.on('stage:playAction', handler);

    gameEventBus.emit('stage:playAction', { action: 'celebrate' });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ action: 'celebrate' });

    off();
    gameEventBus.emit('stage:playAction', { action: 'bounce' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('registers all 5 character keys in assets-manifest with placeholder fallback', () => {
    Object.values(CHARACTER_ASSET_KEY_BY_STAGE).forEach((key) => {
      expect(ASSETS_MANIFEST.entries[key]).toBeDefined();
      expect(ASSETS_MANIFEST.entries[key].placeholder.label.length).toBeGreaterThan(0);
      expect(hasExternalAsset(key)).toBe(false);
    });
  });
});
