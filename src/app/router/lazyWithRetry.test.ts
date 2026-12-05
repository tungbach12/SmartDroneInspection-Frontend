import { describe, expect, it, vi } from 'vitest';
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  isChunkLoadError,
  loadModuleWithChunkRetry,
  tryReloadForChunkError,
} from './lazyWithRetry';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('isChunkLoadError', () => {
  it.each([
    new TypeError(
      'Failed to fetch dynamically imported module: https://smartdroneinspection.duckdns.org/assets/ContractInboxPage-Dukd5Wf-.js',
    ),
    new TypeError('error loading dynamically imported module: https://example.test/assets/chunk.js'),
    new TypeError('Importing a module script failed.'),
    new Error('Unable to preload CSS for /assets/ContractInboxPage.css'),
    Object.assign(new Error('Loading chunk 42 failed'), { name: 'ChunkLoadError' }),
  ])('recognizes browser dynamic-import error %s', (err) => {
    expect(isChunkLoadError(err)).toBe(true);
  });

  it.each([
    new Error('Cannot read properties of undefined'),
    'Network timeout while saving draft',
    null,
    undefined,
  ])('ignores non-chunk error %s', (err) => {
    expect(isChunkLoadError(err)).toBe(false);
  });
});

describe('tryReloadForChunkError', () => {
  it('reloads once on a stale chunk failure and suppresses repeats within cooldown', () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    let currentTime = 1_000_000;
    const chunkError = new TypeError(
      'Failed to fetch dynamically imported module: https://smartdroneinspection.duckdns.org/assets/ContractInboxPage-Dukd5Wf-.js',
    );

    expect(
      tryReloadForChunkError(chunkError, {
        storage,
        reload,
        now: () => currentTime,
      }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.getItem(CHUNK_RELOAD_STORAGE_KEY)).toBe(String(currentTime));

    currentTime += CHUNK_RELOAD_COOLDOWN_MS - 1;
    expect(
      tryReloadForChunkError(chunkError, {
        storage,
        reload,
        now: () => currentTime,
      }),
    ).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    currentTime += 1;
    expect(
      tryReloadForChunkError(chunkError, {
        storage,
        reload,
        now: () => currentTime,
      }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('never reloads on unrelated errors or when session storage is unavailable', () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();

    expect(
      tryReloadForChunkError(new Error('Unexpected state transition'), {
        storage,
        reload,
      }),
    ).toBe(false);
    expect(
      tryReloadForChunkError(
        new TypeError('Failed to fetch dynamically imported module: /assets/page.js'),
        {
          storage: null,
          reload,
        },
      ),
    ).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('loadModuleWithChunkRetry', () => {
  it('returns the loaded module without interacting with reload storage', async () => {
    const mod = { default: () => null };
    const reload = vi.fn();

    await expect(
      loadModuleWithChunkRetry(async () => mod, {
        storage: createMemoryStorage(),
        reload,
      }),
    ).resolves.toBe(mod);
    expect(reload).not.toHaveBeenCalled();
  });

  it('rethrows chunk errors when a reload already ran within cooldown so errorElement renders', async () => {
    const now = 50_000;
    const storage = createMemoryStorage({
      [CHUNK_RELOAD_STORAGE_KEY]: String(now - 2_000),
    });
    const reload = vi.fn();
    const chunkError = new TypeError(
      'Failed to fetch dynamically imported module: https://smartdroneinspection.duckdns.org/assets/ContractInboxPage-Dukd5Wf-.js',
    );

    await expect(
      loadModuleWithChunkRetry(
        async () => {
          throw chunkError;
        },
        {
          storage,
          reload,
          now: () => now,
        },
      ),
    ).rejects.toBe(chunkError);
    expect(reload).not.toHaveBeenCalled();
  });
});
