import { QueryClient as QC, QueryClientProvider as QCP } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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
  it('renders centralized flight log rows, human-readable statuses, MAVLink live count, and separate flight log detail link', async () => {
    vi.mocked(adminFlightLogApi.list).mockResolvedValue({
      page: 0,
      size: 25,
      totalElements: 2,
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
          telemetrySource: 'MISSION_PLANNER_MAVLINK',
          startedAt: '2026-12-06T07:00:00Z',
          endedAt: '2026-12-06T07:10:00Z',
          flightDurationSeconds: 600,
          distanceFlownMeters: 1250,
          maxAltitudeMeters: 48.5,
          startBatteryPercent: 95,
          endBatteryPercent: 61,
          flightFinalState: 'RETURNING',
          hasFlightReport: true,
          airspaceViolationsCount: 2,
          createdAt: '2026-12-06T07:00:00Z',
        },
        {
          flightId: 'f-2',
          fieldSessionId: 'fs-2',
          inspectionId: 'insp-2',
          inspectorId: 'ins-2',
          inspectorName: 'Đỗ Thị Phi Công',
          inspectorEmail: 'inspector2@test.com',
          droneId: 'dr-2',
          droneSerialNumber: 'DJI-AIR3-SG-0003',
          droneModel: 'DJI Air 3',
          assetId: 'asset-2',
          assetName: 'Cầu dây văng Phú Mỹ',
          flightNumber: 2,
          flightDate: '2026-12-05',
          flightLabel: 'Flight #2',
          telemetrySource: 'LIVE_TELEMETRY',
          startedAt: '2026-12-05T08:00:00Z',
          endedAt: '2026-12-05T08:05:00Z',
          flightDurationSeconds: 300,
          distanceFlownMeters: 500,
          maxAltitudeMeters: 30,
          startBatteryPercent: 100,
          endBatteryPercent: 80,
          flightFinalState: 'IN_FLIGHT',
          hasFlightReport: true,
          airspaceViolationsCount: 0,
          createdAt: '2026-12-05T08:00:00Z',
        },
      ],
    });

    const qc = new QC({ defaultOptions: { queries: { retry: false } } });
    render(
      <QCP client={qc}>
        <MemoryRouter initialEntries={['/admin/flight-logs']}>
          <Routes>
            <Route path="/admin/flight-logs" element={<AdminFlightLogsPage />} />
            <Route path="/admin/flight-logs/:flightId" element={<div>Flight log detail route</div>} />
          </Routes>
        </MemoryRouter>
      </QCP>,
    );

    expect(await screen.findByText('Phạm Văn Bay')).toBeTruthy();
    expect(screen.getByText('Matrice 350 RTK')).toBeTruthy();
    expect(screen.getByText('Tower Alpha')).toBeTruthy();
    expect(screen.getByText('10m 00s · 1250 m')).toBeTruthy();
    expect(screen.getByText('Returning')).toBeTruthy();
    expect(screen.getByText('In Flight')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Live telemetry (page): 2' })).toBeTruthy();

    await waitFor(() => {
      const link = screen.getByRole('link', { name: 'Open flight log Flight #1' });
      expect(link.getAttribute('href')).toBe('/admin/flight-logs/f-1?inspectionId=insp-1');
    });

    fireEvent.click(screen.getByText('Tower Alpha'));
    expect(await screen.findByText('Flight log detail route')).toBeTruthy();
  });
});
