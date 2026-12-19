import { afterEach, describe, expect, it } from 'vitest';
import {
  getDemoClockOffsetMs,
  getEffectiveNowMs,
  isDemoClockActive,
  resetDemoClockState,
  setDemoClockGlobalOffsetMs,
  setDemoClockServerEnabled,
} from './demoClock';

describe('demoClock', () => {
  afterEach(() => {
    resetDemoClockState();
  });

  it('tracks the synced global offset and respects server enabled flag', () => {
    expect(getDemoClockOffsetMs()).toBe(0);
    expect(isDemoClockActive()).toBe(false);

    setDemoClockServerEnabled(true);
    setDemoClockGlobalOffsetMs(3 * 3600_000);
    expect(isDemoClockActive()).toBe(true);
    expect(getDemoClockOffsetMs()).toBe(3 * 3600_000);
    expect(Math.abs(getEffectiveNowMs() - (Date.now() + 3 * 3600_000))).toBeLessThan(2000);

    setDemoClockServerEnabled(false);
    expect(isDemoClockActive()).toBe(false);
    expect(getDemoClockOffsetMs()).toBe(0);
  });

  it('rejects non-finite and out-of-range offsets', () => {
    setDemoClockGlobalOffsetMs(Number.NaN);
    expect(getDemoClockOffsetMs()).toBe(0);

    setDemoClockGlobalOffsetMs(100 * 365 * 24 * 3600_000);
    expect(getDemoClockOffsetMs()).toBe(0);
  });
});
