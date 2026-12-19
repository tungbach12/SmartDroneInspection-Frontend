export const DEMO_CLOCK_STORAGE_KEY = 'sdi-demo-clock-offset-ms';
export const DEMO_CLOCK_HEADER = 'X-Demo-Now';
const DEMO_CLOCK_EVENT = 'sdi:demo-clock-change';
const MAX_OFFSET_MS = 20 * 365 * 24 * 60 * 60 * 1000;

const SKIP_DEMO_CLOCK_ENDPOINTS = [
  '/auth/',
  '/mobile/auth/',
  '/webhooks/',
  '/realtime/ws-ticket',
];

let serverEnabledState: boolean | null = null;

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
  if (typeof window === 'undefined') {
    return 0;
  }
  try {
    return sanitizeOffsetMs(window.localStorage.getItem(DEMO_CLOCK_STORAGE_KEY));
  } catch {
    return 0;
  }
}

export function setDemoClockOffsetMs(offsetMs: number): void {
  if (typeof window === 'undefined') {
    return;
  }
  const next = sanitizeOffsetMs(offsetMs);
  try {
    if (next === 0) {
      window.localStorage.removeItem(DEMO_CLOCK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DEMO_CLOCK_STORAGE_KEY, String(next));
    }
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
  window.dispatchEvent(new CustomEvent(DEMO_CLOCK_EVENT, { detail: { offsetMs: next } }));
}

export function setDemoClockTargetDate(targetMs: number): void {
  if (!Number.isFinite(targetMs)) {
    return;
  }
  setDemoClockOffsetMs(targetMs - Date.now());
}

export function shiftDemoClockByMs(deltaMs: number): void {
  if (!Number.isFinite(deltaMs)) {
    return;
  }
  setDemoClockOffsetMs(getDemoClockOffsetMs() + deltaMs);
}

export function resetDemoClock(): void {
  setDemoClockOffsetMs(0);
}

export function isDemoClockActive(): boolean {
  return getDemoClockOffsetMs() !== 0;
}

export function getEffectiveNowMs(): number {
  return Date.now() + getDemoClockOffsetMs();
}

export function getEffectiveNowIso(): string {
  return new Date(getEffectiveNowMs()).toISOString();
}

export function setDemoClockServerEnabled(enabled: boolean): void {
  serverEnabledState = enabled;
}

export function getDemoClockServerEnabled(): boolean | null {
  return serverEnabledState;
}

export function shouldSkipDemoClockHeader(url: string | undefined): boolean {
  if (!url) {
    return false;
  }
  const path = url.split('?')[0] ?? '';
  return SKIP_DEMO_CLOCK_ENDPOINTS.some(
    (prefix) => path.includes(prefix) || path.startsWith(prefix),
  );
}

export function subscribeDemoClock(listener: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === DEMO_CLOCK_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(DEMO_CLOCK_EVENT, listener);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(DEMO_CLOCK_EVENT, listener);
    window.removeEventListener('storage', handleStorage);
  };
}
