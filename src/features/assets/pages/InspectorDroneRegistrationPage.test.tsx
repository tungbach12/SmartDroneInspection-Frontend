import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import InspectorDroneRegistrationPage from './InspectorDroneRegistrationPage';

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({ locale: 'en', setLocale: vi.fn(), t: (s: string) => s }),
}));

vi.mock('@/features/auth/store/authStore', () => ({
  useAuthStore: (selector: (state: { roles: string[] }) => unknown) =>
    selector({ roles: ['INSPECTOR'] }),
}));

vi.mock('../api/droneDocumentConfigApi', () => ({
  droneDocumentConfigApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../api/droneFeatureConfigApi', () => ({
  droneFeatureConfigApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../api/mf1DroneApi', () => ({
  mf1DroneApi: {
    mine: vi.fn().mockResolvedValue([]),
    drones: vi.fn().mockResolvedValue([]),
    submit: vi.fn(),
    resubmit: vi.fn(),
    updateMyDroneServiceability: vi.fn(),
    deleteMyDrone: vi.fn(),
    evidence: vi.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' })),
  },
  uploadDroneEvidence: vi.fn(),
}));

const activeDrone = {
  id: 'drone-1',
  serialNumber: 'DJI-M3E-SG-0001',
  model: 'DJI Mavic 3 Enterprise',
  manufacturer: 'DJI',
  serviceability: 'ACTIVE',
  registrationNumber: 'VN-DRN-2026-0001',
  registrationExpiresAt: '2029-12-31T00:00:00Z',
};
const retiredDrone = { ...activeDrone, serviceability: 'RETIRED' };

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <InspectorDroneRegistrationPage />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('InspectorDroneRegistrationPage Capabilities & Safety Checklist', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders and toggles configured capabilities and supports custom capabilities in the registration dialog', async () => {
    const { droneFeatureConfigApi } = await import('../api/droneFeatureConfigApi');
    vi.mocked(droneFeatureConfigApi.list).mockResolvedValueOnce([
      {
        id: 'f-1',
        code: 'THERMAL_CAMERA',
        nameVi: 'Camera nhiệt',
        nameEn: 'Thermal Camera',
        category: 'CAPABILITY',
        isActive: true,
        displayOrder: 1,
        createdAt: '2026-11-24T00:00:00Z',
        updatedAt: '2026-11-24T00:00:00Z',
      },
    ]);

    renderPage();

    const registerButtons = screen.getAllByRole('button', { name: /Register New Drone/i });
    const registerBtn = registerButtons[0];
    if (!registerBtn) throw new Error('Expected Register New Drone button');
    fireEvent.click(registerBtn);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Capabilities & Safety Checklist')).toBeTruthy();

    const thermalCheckbox = (await within(dialog).findByRole('checkbox', {
      name: 'Thermal Camera',
    })) as HTMLInputElement;
    expect(thermalCheckbox.checked).toBe(false);
    fireEvent.click(thermalCheckbox);
    expect(thermalCheckbox.checked).toBe(true);

    const customInput = within(dialog).getByPlaceholderText(/Add custom capability/i);
    fireEvent.change(customInput, { target: { value: 'Gas sensor' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByText('Gas sensor')).toBeTruthy();
    expect(within(dialog).getByText('2 selected')).toBeTruthy();
  });

  it('returns to page one and shows the latest submission time after resubmitting from page two', async () => {
    const { mf1DroneApi } = await import('../api/mf1DroneApi');
    const rejected = {
      id: 'correction',
      serialNumber: 'SN-CORRECTED',
      model: 'Matrice',
      manufacturer: 'DJI',
      registrationNumber: 'REG-1',
      registrationExpiresAt: '2099-01-01T00:00:00Z',
      registrationFileKey: 'reg',
      ownershipFileKey: 'owner',
      inspectionFileKey: 'inspection',
      imageFileKeys: ['photo'],
      status: 'REJECTED',
      reviewNote: null,
      droneId: null,
      createdAt: '2026-12-23T01:00:00Z',
    };
    const approved = Array.from({ length: 6 }, (_, i) => ({
      ...rejected, id: String(i), serialNumber: `SN-${i}`, status: 'APPROVED', createdAt: '2026-12-23T02:00:00Z',
    }));
    const updated = { ...rejected, status: 'PENDING', submittedAt: '2026-12-23T03:00:00Z' };
    vi.mocked(mf1DroneApi.mine)
      .mockResolvedValueOnce([...approved, rejected])
      .mockResolvedValueOnce([updated, ...approved]);
    vi.mocked(mf1DroneApi.resubmit).mockResolvedValueOnce(updated);

    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: /Submitted Applications/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Go to page 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit Application' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Submit Application' }));

    expect(await screen.findByText('PENDING REVIEW')).toBeTruthy();
    expect(screen.getAllByText(/^SN-/)[0]?.textContent).toBe('SN-CORRECTED');
    const label = new Date(updated.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
    expect(screen.getAllByText(/Submitted:/)[0]?.textContent).toContain(label);
  });

  it('opens detail dialog when clicking an approved drone card', async () => {
    const { mf1DroneApi } = await import('../api/mf1DroneApi');
    vi.mocked(mf1DroneApi.drones).mockResolvedValueOnce([
      {
        id: 'drone-1',
        serialNumber: 'DJI-M350-TEST-01',
        model: 'Matrice 350 RTK',
        manufacturer: 'DJI',
        serviceability: 'ACTIVE',
        registrationNumber: 'VN-DRONE-M350-2026',
        registrationExpiresAt: '2030-01-01T00:00:00Z',
        mtowKg: 6.47,
        maxFlightTimeMinutes: 55,
        cameraSensor: '45 MP',
        maxWindResistanceMps: 12,
        maxAltitudeMeters: 500,
        opticalZoomLevel: '20x',
        features: ['RTK_POSITIONING', 'Custom Thermal Payload'],
      },
    ]);

    renderPage();

    const droneTitle = await screen.findByText('Matrice 350 RTK');
    // Detailed specs, legal classification, and capabilities stay hidden on summary cards until opening detail.
    expect(screen.queryByText(/Declared max altitude/i)).toBeNull();
    expect(screen.queryByText(/Requires Class B/i)).toBeNull();
    expect(screen.queryByText('Custom Thermal Payload')).toBeNull();
    expect(screen.getByRole('button', { name: 'View details' })).toBeTruthy();

    fireEvent.click(droneTitle);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('DJI-M350-TEST-01')).toBeTruthy();
    expect(within(dialog).getByText('VN-DRONE-M350-2026')).toBeTruthy();
    expect(within(dialog).getByText(/500 m · Zoom 20x/)).toBeTruthy();
    expect(within(dialog).getByText(/Loại 3 \(2 – < 25 kg\)/)).toBeTruthy();
    expect(within(dialog).getByText('Class B required')).toBeTruthy();
    expect(within(dialog).queryByText(/288|Điều/i)).toBeNull();
    expect(within(dialog).getByText('Custom Thermal Payload')).toBeTruthy();
    expect(within(dialog).getAllByRole('button', { name: /^Close$/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('moves a drone between Active Fleet and Retired Drones when its status changes', async () => {
    const { mf1DroneApi } = await import('../api/mf1DroneApi');
    vi.mocked(mf1DroneApi.drones)
      .mockResolvedValueOnce([activeDrone])
      .mockResolvedValueOnce([retiredDrone])
      .mockResolvedValueOnce([activeDrone]);
    vi.mocked(mf1DroneApi.updateMyDroneServiceability)
      .mockResolvedValueOnce(retiredDrone)
      .mockResolvedValueOnce(activeDrone);

    renderPage();

    const retireBtn = await screen.findByRole('button', { name: /^Retire$/i });
    expect(screen.queryByRole('button', { name: /Mark Maintenance/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Delete$/i })).toBeNull();

    fireEvent.click(retireBtn);

    await waitFor(() => {
      expect(mf1DroneApi.updateMyDroneServiceability).toHaveBeenCalledWith('drone-1', 'RETIRED');
    });
    expect(await screen.findByText('Drone moved to Retired Drones.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Active Fleet 0' })).toBeTruthy();
    expect(within(screen.getByRole('tabpanel')).queryByText(activeDrone.model)).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Retired Drones 1' }));
    const setActiveBtn = await screen.findByRole('button', { name: /^Set Active$/i });
    const retiredPanel = within(screen.getByRole('tabpanel', { name: 'Retired Drones 1' }));
    expect(retiredPanel.getByText(activeDrone.model)).toBeTruthy();
    expect(retiredPanel.getByText('RETIRED')).toBeTruthy();

    fireEvent.click(setActiveBtn);
    await waitFor(() => {
      expect(mf1DroneApi.updateMyDroneServiceability).toHaveBeenCalledWith('drone-1', 'ACTIVE');
    });
    expect(await retiredPanel.findByText('No Retired Drones')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Active Fleet 1' }));
    expect(await screen.findByRole('button', { name: /^Retire$/i })).toBeTruthy();
  });

  it('keeps the drone in Retired Drones when reactivation fails', async () => {
    const { mf1DroneApi } = await import('../api/mf1DroneApi');
    vi.mocked(mf1DroneApi.drones).mockResolvedValueOnce([retiredDrone]);
    vi.mocked(mf1DroneApi.updateMyDroneServiceability).mockRejectedValueOnce(new Error('Could not reactivate drone.'));

    renderPage();

    expect(await screen.findByText('No Drones in Active Fleet')).toBeTruthy();
    fireEvent.click(await screen.findByRole('tab', { name: 'Retired Drones 1' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Set Active' }));

    expect(await screen.findByText('Could not reactivate drone.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Active Fleet 0' })).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Set Active' }).disabled).toBe(false);
    expect(within(screen.getByRole('tabpanel')).getByText(retiredDrone.model)).toBeTruthy();
  });

  it('can refresh Retired Drones after the owned drone list fails to load', async () => {
    const { mf1DroneApi } = await import('../api/mf1DroneApi');
    vi.mocked(mf1DroneApi.drones)
      .mockRejectedValueOnce(new Error('Request failed'))
      .mockResolvedValueOnce([retiredDrone]);

    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Retired Drones 0' }));

    expect(await screen.findByText('Could not load drones. Select Refresh to try again.')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh' }));
    expect(await within(screen.getByRole('tabpanel')).findByText(retiredDrone.model)).toBeTruthy();
  });

  it('paginates the active fleet and retired drones independently', async () => {
    const fleet = Array.from({ length: 8 }, (_, idx) => ({
      id: `drone-${idx + 1}`,
      serialNumber: `SER-${idx + 1}`,
      model: `Drone Model ${idx + 1}`,
      manufacturer: 'DJI',
      serviceability: 'ACTIVE',
      registrationNumber: `VN-DRN-${idx + 1}`,
      registrationExpiresAt: '2029-12-31T00:00:00Z',
    }));
    const retired = fleet.slice(0, 7).map((drone, index) => ({
      ...drone,
      id: `retired-${index + 1}`,
      model: `Retired Model ${index + 1}`,
      serviceability: 'RETIRED',
    }));
    const { mf1DroneApi } = await import('../api/mf1DroneApi');
    vi.mocked(mf1DroneApi.drones).mockResolvedValueOnce([...fleet, ...retired]);

    renderPage();

    expect(await screen.findByText('Showing 1–6 of 8')).toBeTruthy();
    expect(screen.getByText('Drone Model 1')).toBeTruthy();
    expect(screen.queryByText('Drone Model 7')).toBeNull();
    expect(screen.queryByText('Retired Model 1')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    expect(screen.getByText('Showing 7–8 of 8')).toBeTruthy();
    expect(screen.getByText('Drone Model 7')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Retired Drones 7' }));
    expect(screen.getByText('Showing 1–6 of 7')).toBeTruthy();
    expect(screen.getByText('Retired Model 1')).toBeTruthy();
    expect(screen.queryByText('Drone Model 7')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    expect(screen.getByText('Showing 7–7 of 7')).toBeTruthy();
    expect(screen.getByText('Retired Model 7')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Active Fleet 8' }));
    expect(screen.getByText('Showing 7–8 of 8')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Submitted Applications/i }));
    expect(await screen.findByText('Showing 0 of 0')).toBeTruthy();
  });
});
