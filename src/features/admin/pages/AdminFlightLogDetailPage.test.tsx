import { QueryClient as QC, QueryClientProvider as QCP } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AdminFlightLogDetailPage from './AdminFlightLogDetailPage';
import { adminFlightLogApi } from '../api/adminFlightLogApi';
import { inspectionApi } from '@/features/inspections/api/inspectionApi';
import { smartDroneHubApi } from '@/features/inspections/api/smartDroneHubApi';

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({
    locale: 'en',
    t: (k: string) => k,
    formatDate: (v: string | Date) => String(v),
    formatDateTime: (v: string | Date) => String(v),
  }),
}));

vi.mock('../api/adminFlightLogApi', () => ({
  adminFlightLogApi: {
    list: vi.fn(),
  },
}));

vi.mock('@/features/inspections/api/smartDroneHubApi', () => ({
  smartDroneHubApi: {
    flightReport: vi.fn(),
    listAirspaceViolations: vi.fn(),
  },
}));

vi.mock('@/features/inspections/api/inspectionApi', () => ({
  inspectionApi: {
    getById: vi.fn(),
    listEvidence: vi.fn(),
    getFlightPermitBlob: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SAMPLE_LOG = {
  flightId: 'flight-12345678',
  fieldSessionId: 'session-1234',
  inspectionId: 'insp-1234',
  inspectorId: 'ins-1',
  inspectorName: 'Phạm Văn Bay',
  inspectorEmail: 'primary+inspector1@test.com',
  droneId: 'dr-1',
  droneSerialNumber: 'AEV4T-2026-00412',
  droneModel: 'Autel EVO Max 4T',
  assetId: 'asset-1',
  assetName: 'Nhà máy Điện Mặt trời Dầu Tiếng',
  flightNumber: 1,
  flightDate: '2026-12-11',
  flightLabel: 'Flight #1',
  telemetrySource: 'MISSION_PLANNER_MAVLINK',
  startedAt: '2026-12-11T08:00:00Z',
  endedAt: '2026-12-11T08:05:00Z',
  flightDurationSeconds: 300,
  distanceFlownMeters: 420,
  maxAltitudeMeters: 42,
  startBatteryPercent: 99,
  endBatteryPercent: 84,
  flightFinalState: 'RETURNING',
  hasFlightReport: true,
  airspaceViolationsCount: 1,
  createdAt: '2026-12-11T08:00:00Z',
};

describe('AdminFlightLogDetailPage', () => {
  it('renders separate flight telemetry UI with charts, airspace violations, debug log, and navigation links', async () => {
    vi.mocked(adminFlightLogApi.list).mockResolvedValue({
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
      items: [SAMPLE_LOG],
    });
    vi.mocked(smartDroneHubApi.flightReport).mockResolvedValue({
      inspectionId: 'insp-1234',
      fieldSessionId: 'session-1234',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      startedAt: '2026-12-11T08:00:00Z',
      endedAt: '2026-12-11T08:05:00Z',
      durationSeconds: 300,
      distanceFlownMeters: 420,
      maxAltitudeMeters: 42,
      startBatteryPercent: 99,
      endBatteryPercent: 84,
      finalState: 'RETURNING',
      note: 'Telemetry is live MAVLink data.',
      flightTrace: [
        {
          latitude: 11.32,
          longitude: 106.35,
          altitudeMeters: 15,
          groundSpeedMps: 4.5,
          headingDeg: 90,
          batteryPercent: 99,
          flightMode: 'AUTO',
          waypoint: 1,
          recordedAt: '2026-12-11T08:00:00Z',
        },
        {
          latitude: 11.321,
          longitude: 106.351,
          altitudeMeters: 42,
          groundSpeedMps: 8.2,
          headingDeg: 95,
          batteryPercent: 84,
          flightMode: 'RTL',
          waypoint: 2,
          recordedAt: '2026-12-11T08:05:00Z',
        },
      ],
      debugLog: {
        bridgeSource: 'MAVLink UDP 14550',
        framesIngested: 120,
        summary: null,
        events: [
          {
            recordedAt: '2026-12-11T08:01:00Z',
            severity: 'INFO',
            category: 'MODE',
            message: 'Switched to AUTO',
          },
        ],
        samples: [],
      },
    });
    vi.mocked(smartDroneHubApi.listAirspaceViolations).mockResolvedValue([
      {
        id: 'viol-1',
        inspectionId: 'insp-1234',
        fieldSessionId: 'session-1234',
        flightId: 'flight-12345678',
        inspectorId: 'ins-1',
        droneId: 'dr-1',
        zoneCode: 'ZONE-1',
        zoneName: 'Dau Tieng Substation Buffer',
        zoneType: 'RESTRICTED',
        violationSeverity: 'PROXIMITY_50M',
        distanceToZoneMeters: 28,
        latitude: 11.3205,
        longitude: 106.3505,
        altitudeMeters: 35,
        detectionSource: 'LIVE_TELEMETRY',
        detectedAt: '2026-12-11T08:02:00Z',
        acknowledgedAt: null,
        acknowledgedByUserId: null,
      },
    ]);
    vi.mocked(inspectionApi.getById).mockResolvedValue({
      id: 'insp-1234',
      flightPermitFileName: 'permit-2026.pdf',
    } as Awaited<ReturnType<typeof inspectionApi.getById>>);
    vi.mocked(inspectionApi.listEvidence).mockResolvedValue([]);

    const qc = new QC({ defaultOptions: { queries: { retry: false } } });
    render(
      <QCP client={qc}>
        <MemoryRouter initialEntries={['/admin/flight-logs/flight-12345678?inspectionId=insp-1234']}>
          <Routes>
            <Route path="/admin/flight-logs/:flightId" element={<AdminFlightLogDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QCP>,
    );

    expect(await screen.findByText('Flight report')).toBeTruthy();
    expect(await screen.findByText('Flight Path Map')).toBeTruthy();
    expect(screen.getByText('Altitude Profile (m)')).toBeTruthy();
    expect(screen.getByText('Ground Speed (m/s)')).toBeTruthy();
    expect(screen.getByText('Battery Profile (%)')).toBeTruthy();
    expect(screen.getByText('Airspace Geofence Alerts')).toBeTruthy();
    expect(screen.getByText('permit-2026.pdf')).toBeTruthy();

    expect(screen.getByRole('link', { name: 'Back to flight logs' }).getAttribute('href')).toBe(
      '/admin/flight-logs',
    );
    expect(screen.getByRole('link', { name: 'Inspection audit' }).getAttribute('href')).toBe(
      '/admin/inspections/insp-1234/audit',
    );

    fireEvent.click(screen.getByRole('button', { name: /Details \(1\)/i }));
    expect(await screen.findByText('Dau Tieng Substation Buffer')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Technical MAVLink debug log/i }));
    expect(await screen.findByText('Switched to AUTO')).toBeTruthy();
  });
});
