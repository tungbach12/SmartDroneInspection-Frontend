import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import { createAppTheme } from '@/app/theme/theme';
import { LOCALE_STORAGE_KEY, LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { useAuthStore } from '@/features/auth/store/authStore';
import { AppErrorBoundary, RouteErrorFallback, RouteErrorView } from './RouteErrorFallback';

function renderWithProviders(ui: ReactNode) {
  return render(
    <LocaleProvider>
      <ThemeProvider theme={createAppTheme('default')}>{ui}</ThemeProvider>
    </LocaleProvider>,
  );
}

describe('RouteErrorFallback', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  it('replaces React Router default error output with a branded update screen for stale chunk errors', async () => {
    const spyError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReload = vi.fn();
    const onNavigateHome = vi.fn();

    function StaleChunkRoute(): never {
      throw new TypeError(
        'Failed to fetch dynamically imported module: https://smartdroneinspection.duckdns.org/assets/ContractInboxPage-Dukd5Wf-.js',
      );
    }

    const memoryRouter = createMemoryRouter(
      [
        {
          path: '/',
          element: <StaleChunkRoute />,
          errorElement: (
            <RouteErrorFallback
              onReload={onReload}
              onNavigateHome={onNavigateHome}
            />
          ),
        },
      ],
      { initialEntries: ['/'] },
    );

    renderWithProviders(<RouterProvider router={memoryRouter} />);

    expect(await screen.findByText('A new version is available')).not.toBeNull();
    expect(screen.queryByText(/Hey developer/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reload page' }));
    expect(onReload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('link', { name: 'Back to home' }));
    expect(onNavigateHome).toHaveBeenCalledWith('/');
    expect(spyError).toHaveBeenCalled();
  });

  it('links authenticated users back to their role portal home on unexpected errors', () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['INSPECTOR'],
      email: 'primary+inspector1@test.com',
      userName: 'Primary Inspector',
    });

    renderWithProviders(<RouteErrorView error={new Error('Render crash')} />);

    expect(screen.getByText('We could not open this screen')).not.toBeNull();
    const homeLink = screen.getByRole('link', { name: 'Back to home' });
    expect(homeLink.getAttribute('href')).toBe('/operations/dashboard');
  });

  it('renders localized Vietnamese copy when locale is set to vi', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'vi');

    renderWithProviders(
      <RouteErrorView
        error={new TypeError('Failed to fetch dynamically imported module: /assets/ContractsPage.js')}
      />,
    );

    expect(screen.getByText('Đã có phiên bản mới')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Tải lại trang' })).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Quay lại trang chủ' })).not.toBeNull();
  });

  it('catches uncaught child errors inside AppErrorBoundary', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    function Crash(): never {
      throw new Error('Unhandled boot failure');
    }

    renderWithProviders(
      <AppErrorBoundary>
        <Crash />
      </AppErrorBoundary>,
    );

    expect(screen.getByRole('alert')).not.toBeNull();
    expect(screen.getByText('We could not open this screen')).not.toBeNull();
  });
});
