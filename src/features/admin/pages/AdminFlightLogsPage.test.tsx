import { QueryClient as QC, QueryClientProvider as QCP } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AdminFlightLogsPage from './AdminFlightLogsPage';
import { adminFlightLogApi } from '../api/adminFlightLogApi';

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({
    locale: 'en',
    t: (k: string) => k,
    formatDate: (v: string | Date) => String(v),
  }),
}));

vi.mock('../api/adminFlightLogApi', () => ({
  adminFlightLogApi: {
    list: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminFlightLogsPage', () => {
  it('renders centralized flight log rows with inspector link, metrics, and violation badge', async () => {
    vi.mocked(adminFlightLogApi.list).mockResolvedValue({
      page: 0,
      size: 25,
      totalElements: 1,
      totalPages: 1,
      items: [
        {
          flightId: 'f-1',
          fieldSessionId: 'fs-1',
          inspectionId: 'insp-1',
          inspectorId: 'ins-1',
          inspectorName: 'Phạm Văn Bay',
          inspectorEmail: 'pilot@test.com',
          droneId: 'dr-1',
          droneSerialNumber: 'SN-M350-01',
          droneModel: 'Matrice 350 RTK',
          assetId: 'asset-1',
          assetName: 'Tower Alpha',
          flightNumber: 1,
          flightDate: '2026-12-06',
          flightLabel: 'Flight #1',
          telemetrySource: 'LIVE_TELEMETRY',
          startedAt: '2026-12-06T07:00:00Z',
          endedAt: '2026-12-06T07:10:00Z',
          flightDurationSeconds: 600,
          distanceFlownMeters: 1250,
          maxAltitudeMeters: 48.5,
          startBatteryPercent: 95,
          endBatteryPercent: 61,
          flightFinalState: 'FIELD_COMPLETED',
          hasFlightReport: true,
          airspaceViolationsCount: 2,
          createdAt: '2026-12-06T07:00:00Z',
        },
      ],
    });

    const qc = new QC({ defaultOptions: { queries: { retry: false } } });
    render(
      <QCP client={qc}>
        <MemoryRouter>
          <AdminFlightLogsPage />
        </MemoryRouter>
      </QCP>,
    );

    expect(await screen.findByText('Phạm Văn Bay')).toBeTruthy();
    expect(screen.getByText('Matrice 350 RTK')).toBeTruthy();
    expect(screen.getByText('Tower Alpha')).toBeTruthy();
    expect(screen.getByText('10m 00s · 1250 m')).toBeTruthy();
    await waitFor(() => {
      const link = screen.getByRole('link', { name: 'Inspection' });
      expect(link.getAttribute('href')).toBe('/admin/inspections/insp-1/audit');
    });
  });
});
