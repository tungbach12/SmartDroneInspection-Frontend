import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export const CHUNK_RELOAD_STORAGE_KEY = 'sdi-chunk-reload-at';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  'failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'importing a module script failed',
  'unable to preload css',
  'failed to load module script',
  'javascript-or-wasm module script',
  'loading chunk',
  'loading css chunk',
];

let reloadInitiatedInDocument = false;

export interface ChunkReloadEnvironment {
  now?: () => number;
  reload?: () => void;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  assumeChunkError?: boolean;
}

function getDefaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof Error && error.name === 'ChunkLoadError') {
    return true;
  }

  let message = '';
  if (typeof error === 'string') {
    message = error;
  } else if (error instanceof Error) {
    message = error.message;
  } else if (typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    message = error.message;
  }

  const normalized = message.toLowerCase();
  return CHUNK_ERROR_PATTERNS.some((pattern) => normalized.includes(pattern));
}

/**
 * Triggers at most one reload within the cooldown window when a stale build chunk fails to load.
 * Returns true if a reload was triggered (or is already unwinding the current page), false otherwise.
 */
export function tryReloadForChunkError(
  error: unknown,
  env?: ChunkReloadEnvironment,
): boolean {
  const chunkError = env?.assumeChunkError || isChunkLoadError(error);
  if (!chunkError) return false;

  const isDefaultBrowserEnv = env?.storage === undefined && env?.reload === undefined;
  if (isDefaultBrowserEnv && reloadInitiatedInDocument) {
    return true;
  }

  const storage = env?.storage !== undefined ? env.storage : getDefaultStorage();
  if (!storage) {
    // Without persistent cooldown storage, avoid risking an infinite reload loop.
    return false;
  }

  const now = env?.now ? env.now() : Date.now();
  const reload =
    env?.reload ??
    (() => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    });

  try {
    const rawLastReload = storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastReloadAt = rawLastReload ? Number(rawLastReload) : Number.NaN;
    const withinCooldown =
      Number.isFinite(lastReloadAt) &&
      now >= lastReloadAt &&
      now - lastReloadAt < CHUNK_RELOAD_COOLDOWN_MS;

    if (withinCooldown) {
      return false;
    }

    storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
  } catch {
    return false;
  }

  if (isDefaultBrowserEnv) {
    reloadInitiatedInDocument = true;
  }

  reload();
  return true;
}

export async function loadModuleWithChunkRetry<T>(
  factory: () => Promise<T>,
  env?: ChunkReloadEnvironment,
): Promise<T> {
  try {
    return await factory();
  } catch (error) {
    if (tryReloadForChunkError(error, env)) {
      // Keep Suspense fallback mounted until the browser replaces this stale document.
      return new Promise<T>(() => undefined);
    }
    throw error;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  env?: ChunkReloadEnvironment,
): LazyExoticComponent<T> {
  return lazy(() => loadModuleWithChunkRetry(factory, env));
}
