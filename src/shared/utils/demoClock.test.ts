import { afterEach, describe, expect, it } from 'vitest';
import {
  DEMO_CLOCK_STORAGE_KEY,
  getDemoClockOffsetMs,
  getEffectiveNowMs,
  isDemoClockActive,
  resetDemoClock,
  setDemoClockOffsetMs,
  setDemoClockTargetDate,
  shiftDemoClockByMs,
  shouldSkipDemoClockHeader,
} from './demoClock';

describe('demoClock', () => {
  afterEach(() => {
    resetDemoClock();
    window.localStorage.clear();
  });

  it('defaults to zero offset and clears storage on reset', () => {
    expect(getDemoClockOffsetMs()).toBe(0);
    expect(isDemoClockActive()).toBe(false);

    setDemoClockOffsetMs(3 * 3600_000);
    expect(isDemoClockActive()).toBe(true);
    expect(window.localStorage.getItem(DEMO_CLOCK_STORAGE_KEY)).toBe(String(3 * 3600_000));

    shiftDemoClockByMs(3600_000);
    expect(getDemoClockOffsetMs()).toBe(4 * 3600_000);

    resetDemoClock();
    expect(getDemoClockOffsetMs()).toBe(0);
    expect(window.localStorage.getItem(DEMO_CLOCK_STORAGE_KEY)).toBeNull();
  });

  it('computes effective timestamp relative to target date', () => {
    const target = Date.now() + 5 * 24 * 3600_000;
    setDemoClockTargetDate(target);
    expect(Math.abs(getEffectiveNowMs() - target)).toBeLessThan(2000);
  });

  it('skips auth, webhook, and ws-ticket endpoints', () => {
    expect(shouldSkipDemoClockHeader('/auth/login')).toBe(true);
    expect(shouldSkipDemoClockHeader('/api/v1/auth/refresh')).toBe(true);
    expect(shouldSkipDemoClockHeader('/mobile/auth/refresh')).toBe(true);
    expect(shouldSkipDemoClockHeader('/webhooks/vnpay/return')).toBe(true);
    expect(shouldSkipDemoClockHeader('/realtime/ws-ticket')).toBe(true);
    expect(shouldSkipDemoClockHeader('/inspections/123/field-sessions')).toBe(false);
  });
});
