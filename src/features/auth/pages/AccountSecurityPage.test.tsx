import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ColorModeContext } from '@/app/layouts/ColorModeContext';
import { theme } from '@/app/theme/theme';
import { ThemeProvider } from '@mui/material';
import AccountSecurityPage from './AccountSecurityPage';
import * as authApi from '../api/authApi';
import { demoClockApi } from '@/shared/api/demoClockApi';
import { resetDemoClockState } from '@/shared/utils/demoClock';
import { smartDroneHubApi } from '@/features/inspections/api/smartDroneHubApi';
import { useAuthStore } from '../store/authStore';

vi.mock('@/shared/api/demoClockApi', () => ({
  demoClockApi: {
    getStatus: vi.fn().mockResolvedValue({
      enabled: false,
      serverNow: '2026-12-19T02:00:00Z',
      effectiveNow: '2026-12-19T02:00:00Z',
      overridden: false,
      globalOffsetMs: 0,
    }),
    updateGlobal: vi.fn(),
    resetGlobal: vi.fn(),
  },
}));

vi.mock('@/features/inspections/api/smartDroneHubApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/inspections/api/smartDroneHubApi')>();
  return {
    ...actual,
    smartDroneHubApi: {
      ...actual.smartDroneHubApi,
      probeLocalBridge: vi.fn().mockResolvedValue(null),
      launchBridgeDeepLink: vi.fn(),
    },
  };
});

vi.mock('@/features/admin/pages/InspectorOnboardingPage', () => ({
  default: ({ embedded }: { embedded?: boolean }) => (
    <div data-testid="inspector-onboarding" data-embedded={String(embedded ?? false)} />
  ),
}));

vi.mock('../api/authApi', async (importOriginal) => {
  const actual = await importOriginal<typeof authApi>();
  return {
    ...actual,
    changePassword: vi.fn(),
    logoutCurrentSession: vi.fn(),
    logoutAllSessions: vi.fn(),
    updateAvatar: vi.fn(),
    updateProfile: vi.fn(),
    updatePilotLicense: vi.fn(),
    updateVisionFallbackPreference: vi.fn(),
  };
});

function renderSettings(initialPath = '/client/settings') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <ThemeProvider theme={theme} defaultMode="light" modeStorageKey="sdi-mode">
      <ColorModeContext.Provider value={{ mode: 'light', toggle: vi.fn() }}>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={[initialPath]}>
            <AccountSecurityPage />
          </MemoryRouter>
        </QueryClientProvider>
      </ColorModeContext.Provider>
    </ThemeProvider>,
  );
}

describe('AccountSecurityPage', () => {
  afterEach(() => {
    resetDemoClockState();
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(demoClockApi.getStatus).mockResolvedValue({
      enabled: false,
      serverNow: '2026-12-19T02:00:00Z',
      effectiveNow: '2026-12-19T02:00:00Z',
      overridden: false,
      globalOffsetMs: 0,
    });
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token-123',
      roles: ['CUSTOMER'],
      user: {
        id: 'cust-1',
        email: 'customer@smartdrone.local',
        fullName: 'Test Customer',
        phoneNumber: '+84 901 234 567',
        roles: ['CUSTOMER'],
        avatarUrl: 'data:image/png;base64,AAAA',
        visionFallbackEnabled: true,
      },
      userId: 'cust-1',
      userName: 'Test Customer',
      email: 'customer@smartdrone.local',
    });
  });

  it('renders NextAdmin Account tab with editable name/phone, read-only identity, save/cancel, and avatar remove', async () => {
    vi.mocked(authApi.updateAvatar).mockResolvedValue({
      id: 'cust-1',
      email: 'customer@smartdrone.local',
      fullName: 'Test Customer',
      phoneNumber: '+84 901 234 567',
      roles: ['CUSTOMER'],
      avatarUrl: 'data:image/png;base64,AAAA',
      visionFallbackEnabled: true,
    });

    renderSettings('/client/settings');

    expect(screen.getByText('Account Details')).toBeTruthy();
    const fullNameInput = screen.getByRole('textbox', { name: 'Full Name' }) as HTMLInputElement;
    const emailInput = screen.getByRole('textbox', { name: 'Email address' }) as HTMLInputElement;
    const phoneInput = screen.getByRole('textbox', { name: 'Phone Number' }) as HTMLInputElement;
    expect(fullNameInput.value).toBe('Test Customer');
    expect(fullNameInput.readOnly).toBe(false);
    expect(emailInput.value).toBe('customer@smartdrone.local');
    expect(emailInput.readOnly).toBe(true);
    expect(phoneInput.value).toBe('+84 901 234 567');
    expect(phoneInput.readOnly).toBe(false);
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeTruthy();

    fireEvent.change(fullNameInput, { target: { value: 'Temporary Edit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(fullNameInput.value).toBe('Test Customer');

    vi.mocked(authApi.updateProfile).mockResolvedValue({
      id: 'cust-1',
      email: 'customer@smartdrone.local',
      fullName: 'Saved Customer',
      phoneNumber: '+84 909 111 222',
      roles: ['CUSTOMER'],
      avatarUrl: 'data:image/png;base64,AAAA',
      visionFallbackEnabled: true,
    });
    fireEvent.change(fullNameInput, { target: { value: 'Saved Customer' } });
    fireEvent.change(phoneInput, { target: { value: '+84 909 111 222' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(authApi.updateProfile).toHaveBeenCalledWith({
      fullName: 'Saved Customer',
      phoneNumber: '+84 909 111 222',
    }));
    expect(await screen.findByText('Profile changes saved.')).toBeTruthy();
    expect(useAuthStore.getState().user?.fullName).toBe('Saved Customer');
    expect(useAuthStore.getState().user?.phoneNumber).toBe('+84 909 111 222');

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(authApi.updateAvatar).toHaveBeenCalledWith('');
  });

  it('switches to Security tab and supports password expansion and logout everywhere dialog', () => {
    renderSettings('/manager/settings');

    fireEvent.click(screen.getByRole('tab', { name: /Security/ }));
    expect(screen.getByText('Current Password')).toBeTruthy();
    expect(screen.getByText('Active Session')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByLabelText('Current password')).toBeTruthy();
    expect(screen.getByLabelText('New password')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    expect(screen.getByText('Sign out on every device?')).toBeTruthy();
  });

  it('renders read-only Notification tab from query parameter with disabled switches', () => {
    renderSettings('/client/settings?tab=notification');

    expect(screen.getByText('Workflow & Lifecycle Notifications')).toBeTruthy();
    expect(
      screen.getByText(
        'System notifications are delivered automatically according to workflow events and your role (read-only).',
      ),
    ).toBeTruthy();
    const switches = screen.getAllByRole('switch') as HTMLInputElement[];
    expect(switches).toHaveLength(3);
    expect(switches.every((item) => item.disabled)).toBe(true);
  });

  it('keeps the pilot-profile tab reachable for an Inspector dashboard CTA', () => {
    useAuthStore.setState((state) => ({
      ...state,
      roles: ['INSPECTOR'],
      user: state.user ? { ...state.user, roles: ['INSPECTOR'] } : state.user,
    }));

    renderSettings('/inspector/settings?tab=pilot-profile');

    const onboarding = screen.getByTestId('inspector-onboarding');
    expect(onboarding.getAttribute('data-embedded')).toBe('true');
    expect(
      screen.getByText('Pilot Profile & Contract'),
    ).toBeTruthy();
  });

  it('falls back to the account tab when pilot-profile is requested by a non-Inspector', () => {
    renderSettings('/client/settings?tab=pilot-profile');

    expect(screen.queryByTestId('inspector-onboarding')).toBeNull();
    expect(screen.getByText('Account Details')).toBeTruthy();
  });

  it('exposes Flight Telemetry Bridge download and wake actions to Inspectors in Settings', async () => {
    vi.mocked(smartDroneHubApi.probeLocalBridge).mockResolvedValue({
      installed: true,
      version: '1.0.0',
      mavlinkConnected: true,
      mavlinkSource: 'UDP:14551',
      streaming: false,
      flightMode: 'GUIDED',
      armed: true,
      batteryPercent: 92,
    });
    useAuthStore.setState((state) => ({
      ...state,
      roles: ['INSPECTOR'],
      user: state.user ? { ...state.user, roles: ['INSPECTOR'] } : state.user,
    }));

    renderSettings('/operations/settings?tab=telemetry-bridge');

    const downloadLink = screen.getByRole('link', { name: 'Download Bridge (.exe)' });
    expect(downloadLink.getAttribute('href')).toBe('/downloads/SmartDroneHubBridge.exe');
    expect(await screen.findByText(/Local Bridge ready · UDP:14551/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open Local Bridge' }));
    expect(smartDroneHubApi.launchBridgeDeepLink).toHaveBeenCalledWith('smartdronehub://ping');
  });

  it('falls back to the account tab when telemetry-bridge is requested by a non-Inspector', () => {
    renderSettings('/client/settings?tab=telemetry-bridge');

    expect(screen.queryByRole('link', { name: 'Download Bridge (.exe)' })).toBeNull();
    expect(screen.getByText('Account Details')).toBeTruthy();
  });

  it('shows the Demo Date tab only for Admin and updates the global server clock', async () => {
    const oneDayMs = 24 * 60 * 60 * 1000;
    vi.mocked(demoClockApi.getStatus).mockResolvedValue({
      enabled: true,
      serverNow: '2026-12-19T02:00:00Z',
      effectiveNow: '2026-12-19T02:00:00Z',
      overridden: false,
      globalOffsetMs: 0,
    });
    vi.mocked(demoClockApi.updateGlobal).mockResolvedValue({
      enabled: true,
      serverNow: '2026-12-19T02:00:00Z',
      effectiveNow: '2026-12-20T02:00:00Z',
      overridden: true,
      globalOffsetMs: oneDayMs,
    });
    vi.mocked(demoClockApi.resetGlobal).mockResolvedValue({
      enabled: true,
      serverNow: '2026-12-19T02:00:00Z',
      effectiveNow: '2026-12-19T02:00:00Z',
      overridden: false,
      globalOffsetMs: 0,
    });

    useAuthStore.setState((state) => ({
      ...state,
      roles: ['ADMIN'],
      user: state.user ? { ...state.user, roles: ['ADMIN'] } : state.user,
    }));

    renderSettings('/admin/settings?tab=demo-clock');

    const shiftButton = await screen.findByTestId('demo-clock-shift-+1d');
    expect(screen.getByTestId('demo-clock-status-chip').textContent).toContain('Live clock');

    fireEvent.click(shiftButton);
    await waitFor(() =>
      expect(demoClockApi.updateGlobal).toHaveBeenCalledWith({ offsetMs: oneDayMs }),
    );
    expect(await screen.findByText('Override active · +1d')).toBeTruthy();

    fireEvent.click(screen.getByTestId('demo-clock-reset-button'));
    await waitFor(() => expect(demoClockApi.resetGlobal).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Live clock')).toBeTruthy();
  });

  it('hides the Demo Date tab for non-Admin roles even when backend mock clock is enabled', async () => {
    vi.mocked(demoClockApi.getStatus).mockResolvedValue({
      enabled: true,
      serverNow: '2026-12-19T02:00:00Z',
      effectiveNow: '2026-12-19T02:00:00Z',
      overridden: false,
      globalOffsetMs: 0,
    });
    useAuthStore.setState((state) => ({
      ...state,
      roles: ['INSPECTOR'],
      user: state.user ? { ...state.user, roles: ['INSPECTOR'] } : state.user,
    }));

    renderSettings('/operations/settings?tab=demo-clock');

    expect(await screen.findByText('Account Details')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Demo Date/ })).toBeNull();
    expect(screen.queryByTestId('demo-clock-status-chip')).toBeNull();
  });
});
