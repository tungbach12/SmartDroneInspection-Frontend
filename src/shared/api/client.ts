import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { useAuthStore } from '@/features/auth/store/authStore';
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY } from '@/shared/i18n/localeContext';
import { unwrapApiResponse } from './apiResponse';
import { decodeBlobProblemBody } from './errorMessage';
import {
  DEMO_CLOCK_HEADER,
  getDemoClockServerEnabled,
  getEffectiveNowIso,
  isDemoClockActive,
  shouldSkipDemoClockHeader,
} from '@/shared/utils/demoClock';

interface AuthenticatedRefreshResponse {
  step: 'AUTHENTICATED';
  accessToken: string;
  user: NonNullable<ReturnType<typeof useAuthStore.getState>['user']>;
}

const NO_REFRESH_ENDPOINTS = [
  '/auth/csrf',
  '/auth/login',
  '/auth/register',
  '/auth/password/setup',
  '/auth/refresh',
  '/realtime/ws-ticket',
];

const NO_BEARER_ENDPOINTS = [
  '/auth/csrf',
  '/auth/login',
  '/auth/register',
  '/auth/password/setup',
  '/auth/refresh',
];

interface CsrfResponse {
  headerName?: unknown;
  token?: unknown;
}

export const DEFAULT_API_TIMEOUT_MS = 120_000;
const MIN_API_TIMEOUT_MS = 10_000;
const MAX_API_TIMEOUT_MS = 600_000;

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api/v1',
  timeout: DEFAULT_API_TIMEOUT_MS,
  withCredentials: true,
  withXSRFToken: false,
});

export function getApiRequestTimeoutMs(): number {
  return typeof api.defaults.timeout === 'number' && Number.isFinite(api.defaults.timeout)
    ? api.defaults.timeout
    : DEFAULT_API_TIMEOUT_MS;
}

export function setApiRequestTimeoutMs(timeoutMs: number): void {
  if (!Number.isFinite(timeoutMs)) return;
  const clamped = Math.min(MAX_API_TIMEOUT_MS, Math.max(MIN_API_TIMEOUT_MS, Math.round(timeoutMs)));
  api.defaults.timeout = clamped;
}

let refreshPromise: Promise<string> | null = null;

export function withBrowserRefreshLock<T>(
  operation: () => Promise<T>,
): Promise<T> {
  if (typeof navigator === 'undefined' || !navigator.locks) {
    return operation();
  }

  return navigator.locks.request('sdi-browser-auth-refresh', () => operation());
}

export async function postWithBrowserCsrf<TResponse = unknown>(
  url: string,
  body?: unknown,
  timeout = getApiRequestTimeoutMs(),
  accessToken?: string,
): Promise<AxiosResponse<TResponse>> {
  const { data } = await api.get<CsrfResponse>('/auth/csrf', { timeout });
  if (typeof data.token !== 'string' || data.token.length === 0) {
    throw new Error('The server did not provide a CSRF token.');
  }

  const headerName =
    data.headerName === 'X-CSRF-TOKEN' ||
    data.headerName === 'X-XSRF-TOKEN'
      ? data.headerName
      : 'X-XSRF-TOKEN';

  return api.post<TResponse>(url, body, {
    timeout,
    withXSRFToken: false,
    headers: {
      [headerName]: data.token,
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
    },
  });
}

function shouldSkipAutomaticRefresh(url: string | undefined): boolean {
  if (!url) {
    return false;
  }

  const path = url.split('?')[0]?.replace(/\/$/, '') ?? '';
  return NO_REFRESH_ENDPOINTS.some(
    (endpoint) => path === endpoint || path.endsWith(endpoint),
  );
}

function shouldSkipBearerToken(url: string | undefined): boolean {
  if (!url) {
    return false;
  }

  const path = url.split('?')[0]?.replace(/\/$/, '') ?? '';
  return NO_BEARER_ENDPOINTS.some(
    (endpoint) => path === endpoint || path.endsWith(endpoint),
  );
}

function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = withBrowserRefreshLock(async () => {
      const { data } = await postWithBrowserCsrf<AuthenticatedRefreshResponse>(
        '/auth/refresh',
        undefined,
        5_000,
      );
      if (
        data.step !== 'AUTHENTICATED' ||
        typeof data.accessToken !== 'string' ||
        !data.user
      ) {
        throw new Error('The refresh response is incomplete.');
      }
      useAuthStore.getState().setSession({
        accessToken: data.accessToken,
        user: data.user,
      });
      return data.accessToken;
    }).finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

function redirectToLogin(): void {
  const pathname = window.location.pathname;
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname.startsWith('/login?') ||
    pathname === '/inspector/login' ||
    pathname.startsWith('/inspector/login?') ||
    pathname.startsWith('/inspector/register') ||
    pathname.startsWith('/register')
  ) {
    return;
  }
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const loginBase = pathname.startsWith('/operations') ? '/inspector/login' : '/login';
  window.location.assign(`${loginBase}?returnTo=${encodeURIComponent(currentPath)}`);
}

api.interceptors.request.use((config) => {
  let locale = DEFAULT_LOCALE;
  try {
    locale = window.localStorage.getItem(LOCALE_STORAGE_KEY) === 'vi' ? 'vi' : DEFAULT_LOCALE;
  } catch {
    locale = DEFAULT_LOCALE;
  }
  config.headers.set('Accept-Language', locale);

  const token = useAuthStore.getState().accessToken;
  if (token && !config.headers.has('Authorization') && !shouldSkipBearerToken(config.url)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (
    isDemoClockActive() &&
    getDemoClockServerEnabled() !== false &&
    !shouldSkipDemoClockHeader(config.url)
  ) {
    config.headers.set(DEMO_CLOCK_HEADER, getEffectiveNowIso());
  }
  return config;
});

api.interceptors.response.use(
  (response) => unwrapApiResponse(response),
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    // A blob download fails with its body still as raw bytes, which hides the server's reason from
    // getErrorMessage. Decoding it here keeps one rejection path for every caller.
    await decodeBlobProblemBody(error);

    if (
      error.response?.status !== 401 ||
      !original ||
      original._retry ||
      shouldSkipAutomaticRefresh(original.url)
    ) {
      return Promise.reject(error);
    }

    original._retry = true;

    try {
      const accessToken = await refreshAccessToken();
      original.headers.Authorization = `Bearer ${accessToken}`;
      return api(original);
    } catch (refreshError) {
      useAuthStore.getState().clearSession();
      redirectToLogin();
      return Promise.reject(refreshError);
    }
  },
);
