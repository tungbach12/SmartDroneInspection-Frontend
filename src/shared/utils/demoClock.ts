const DEMO_CLOCK_EVENT = 'sdi:demo-clock-change';
const MAX_OFFSET_MS = 20 * 365 * 24 * 60 * 60 * 1000;

let serverEnabledState: boolean | null = null;
let globalOffsetMsState = 0;

function sanitizeOffsetMs(raw: unknown): number {
  const num = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    return 0;
  }
  const rounded = Math.round(num);
  if (Math.abs(rounded) > MAX_OFFSET_MS) {
    return 0;
  }
  return rounded;
}

export function getDemoClockOffsetMs(): number {
  return serverEnabledState === false ? 0 : globalOffsetMsState;
}

export function setDemoClockGlobalOffsetMs(offsetMs: number): void {
  const next = sanitizeOffsetMs(offsetMs);
  if (next === globalOffsetMsState) {
    return;
  }
  globalOffsetMsState = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DEMO_CLOCK_EVENT, { detail: { offsetMs: next } }));
  }
}

export function resetDemoClockState(): void {
  serverEnabledState = null;
  if (globalOffsetMsState !== 0) {
    globalOffsetMsState = 0;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEMO_CLOCK_EVENT, { detail: { offsetMs: 0 } }));
    }
  }
}

export function isDemoClockActive(): boolean {
  return getDemoClockOffsetMs() !== 0;
}

export function getEffectiveNowMs(): number {
  return Date.now() + getDemoClockOffsetMs();
}

export function setDemoClockServerEnabled(enabled: boolean): void {
  serverEnabledState = enabled;
  if (!enabled && globalOffsetMsState !== 0) {
    globalOffsetMsState = 0;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEMO_CLOCK_EVENT, { detail: { offsetMs: 0 } }));
    }
  }
}

export function getDemoClockServerEnabled(): boolean | null {
  return serverEnabledState;
}

export function subscribeDemoClock(listener: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }
  window.addEventListener(DEMO_CLOCK_EVENT, listener);
  return () => {
    window.removeEventListener(DEMO_CLOCK_EVENT, listener);
  };
}
