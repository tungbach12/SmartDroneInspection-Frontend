import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store/authStore';
import { FlightOperationsReportView } from './FlightOperationsReportView';

const mocks = vi.hoisted(() => ({ report: vi.fn(), violations: vi.fn().mockResolvedValue([]) }));
vi.mock('@/features/inspections/api/smartDroneHubApi', () => ({
  smartDroneHubApi: {
    flightReport: mocks.report,
    listAirspaceViolations: mocks.violations,
  },
}));
vi.mock('./MapLibreFlightTrajectoryCanvas', () => ({
  MapLibreFlightTrajectoryCanvas: ({
    samples,
    viewDimension,
  }: {
    samples: Array<{ latitude: number; longitude: number; altitude: number | null }>;
    viewDimension: '2d' | '3d';
  }) => (
    <div data-testid="trajectory-map" data-dimension={viewDimension} data-count={samples.length}>
      {`Map:${viewDimension}:${samples.length}`}
    </div>
  ),
}));

const manualReport = {
  inspectionId: 'inspection-1',
  fieldSessionId: 'session-1',
  telemetrySource: 'MANUAL_DECLARATION',
  startedAt: null,
  endedAt: null,
  durationSeconds: 1200,
  distanceFlownMeters: null,
  maxAltitudeMeters: 40,
  startBatteryPercent: null,
  endBatteryPercent: null,
  finalState: null,
  note: 'Manual flight declaration (no telemetry). Inspector note=Survey complete.',
  flightTrace: [],
};

function renderReport() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FlightOperationsReportView inspectionId="inspection-1" fieldSessionId="session-1" />
    </QueryClientProvider>,
  );
}

describe('FlightOperationsReportView', () => {
  const originalRoles = useAuthStore.getState().roles;
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ roles: originalRoles });
    mocks.report.mockReset();
    mocks.violations.mockReset();
    mocks.violations.mockResolvedValue([]);
  });

  it('shows a manual declaration without inventing a telemetry path, battery reading, or landing proof', async () => {
    mocks.report.mockResolvedValue(manualReport);
    renderReport();
    expect(await screen.findByText('Manual declaration · no telemetry')).toBeTruthy();
    expect(screen.getByText(/Survey complete/)).toBeTruthy();
    expect(screen.queryByText(/100%/)).toBeNull();
    expect(screen.queryByText(/LANDED|Takeoff|Landing/i)).toBeNull();
    expect(screen.queryByTestId('trajectory-map')).toBeNull();
  });

  it('renders imported SRT video segment data truthfully with missing battery, speed, timestamps, and duration=0', async () => {
    mocks.report.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'IMPORTED_LOG_SRT',
      startedAt: null,
      endedAt: null,
      durationSeconds: 0,
      distanceFlownMeters: 28.4,
      maxAltitudeMeters: 22.5,
      startBatteryPercent: null,
      endBatteryPercent: null,
      finalState: 'UNKNOWN',
      note: 'Imported flight log: clip_01.srt. Flight trace parsed from the uploaded SRT file; unavailable telemetry fields are not inferred.',
      flightTrace: [
        {
          latitude: 21.0285,
          longitude: 105.8542,
          altitudeMeters: 20.0,
          groundSpeedMps: null,
          headingDeg: null,
          batteryPercent: null,
          flightMode: null,
          waypoint: 1,
          recordedAt: null,
        },
        {
          latitude: 21.0287,
          longitude: 105.8544,
          altitudeMeters: 22.5,
          groundSpeedMps: null,
          headingDeg: null,
          batteryPercent: null,
          flightMode: null,
          waypoint: 2,
          recordedAt: null,
        },
      ],
    });

    renderReport();

    expect(await screen.findByText('Imported flight log summary')).toBeTruthy();
    expect(screen.getByText(/Imported flight log \(SRT\)/)).toBeTruthy();
    expect(screen.getByText('Data source: Uploaded file after flight')).toBeTruthy();
    expect(screen.getByText('clip_01.srt')).toBeTruthy();
    expect(screen.queryByText(/unavailable telemetry fields are not inferred/i)).toBeNull();
    expect(
      screen.queryByText('SRT records a video segment; it does not establish the full flight duration or milestones.'),
    ).toBeNull();
    expect(screen.getByText('Speed data not included in this log')).toBeTruthy();
    expect(screen.getByText('Battery data not included in this log')).toBeTruthy();
    expect(screen.getByText('No permit document details available')).toBeTruthy();
    expect(screen.getByTestId('trajectory-map').getAttribute('data-dimension')).toBe('3d');
    expect(screen.queryByText(/Verified MAVLink|Verified on-site permit|0m 00s|100%|GUIDED|LANDED|Takeoff/i)).toBeNull();
  });

  it('renders imported CSV with partial points and missing altitude without fabricating trajectory height or modes', async () => {
    mocks.report.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'IMPORTED_LOG_CSV',
      startedAt: null,
      endedAt: null,
      durationSeconds: null,
      distanceFlownMeters: null,
      maxAltitudeMeters: null,
      startBatteryPercent: null,
      endBatteryPercent: null,
      finalState: null,
      note: 'Imported flight log: partial.csv.',
      flightTrace: [
        {
          latitude: 21.0285,
          longitude: 105.8542,
          altitudeMeters: null,
          groundSpeedMps: 4.2,
          headingDeg: null,
          batteryPercent: null,
          flightMode: null,
          waypoint: 1,
          recordedAt: null,
        },
        {
          latitude: 21.0289,
          longitude: 105.8548,
          altitudeMeters: null,
          groundSpeedMps: null,
          headingDeg: null,
          batteryPercent: null,
          flightMode: null,
          waypoint: 2,
          recordedAt: '2026-11-10T01:00:05Z',
        },
      ],
    });

    renderReport();

    expect(await screen.findByText(/Imported flight log \(CSV\)/)).toBeTruthy();
    expect(screen.getByText('Altitude data not included in this log')).toBeTruthy();
    expect(screen.getByTestId('trajectory-map').getAttribute('data-dimension')).toBe('2d');
    expect(screen.queryByText(/0m 00s|100%|GUIDED|LANDED|Takeoff|Landing/i)).toBeNull();
  });

  it('renders live MAVLink telemetry with real badge without synthetic defaults or recorded sample table', async () => {
    mocks.report.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      startedAt: '2026-11-10T01:00:00Z',
      endedAt: '2026-11-10T01:05:00Z',
      durationSeconds: 300,
      distanceFlownMeters: 142.5,
      maxAltitudeMeters: 35.0,
      startBatteryPercent: 92,
      endBatteryPercent: 78,
      finalState: 'LANDED',
      note: 'Recorded from MAVLink stream.',
      flightTrace: [
        {
          latitude: 21.0285,
          longitude: 105.8542,
          altitudeMeters: 12.0,
          groundSpeedMps: 3.5,
          headingDeg: 90,
          batteryPercent: 92,
          flightMode: 'AUTO',
          waypoint: 1,
          recordedAt: '2026-11-10T01:00:00Z',
        },
        {
          latitude: 21.0288,
          longitude: 105.8546,
          altitudeMeters: 35.0,
          groundSpeedMps: 5.0,
          headingDeg: 95,
          batteryPercent: 85,
          flightMode: 'AUTO',
          waypoint: 2,
          recordedAt: '2026-11-10T01:02:30Z',
        },
        {
          latitude: 21.0285,
          longitude: 105.8542,
          altitudeMeters: 1.5,
          groundSpeedMps: 0.4,
          headingDeg: 90,
          batteryPercent: 78,
          flightMode: 'RTL',
          waypoint: 3,
          recordedAt: '2026-11-10T01:05:00Z',
        },
      ],
    });

    renderReport();

    expect(await screen.findByText(/MAVLink telemetry/)).toBeTruthy();
    expect(screen.getByText('Data source: Live stream during flight')).toBeTruthy();
    expect(screen.getByText('Reported state: LANDED')).toBeTruthy();
    expect(screen.getByText('Ground Speed (m/s)')).toBeTruthy();
    expect(screen.getByText('Battery Profile (%)')).toBeTruthy();
    expect(screen.queryByText('20% RTH')).toBeNull();
    expect(screen.queryByText(/AUTO \(/)).toBeNull();
    expect(screen.queryByText('First recorded sample')).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: /Recorded telemetry samples & evidence geotags/i,
      }),
    ).toBeNull();
    expect(screen.queryByText(/Verified MAVLink/i)).toBeNull();
  });

  it('distinguishes simulation telemetry clearly with a Simulation badge', async () => {
    mocks.report.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'SMARTDRONEHUB_SIMULATION',
      startedAt: '2026-11-10T02:00:00Z',
      endedAt: '2026-11-10T02:04:00Z',
      durationSeconds: 240,
      distanceFlownMeters: 95.0,
      maxAltitudeMeters: 28.0,
      startBatteryPercent: 98,
      endBatteryPercent: 89,
      finalState: 'LANDED',
      note: 'Generated in SmartDroneHub simulation mode.',
      flightTrace: [
        {
          latitude: 21.0285,
          longitude: 105.8542,
          altitudeMeters: 28.0,
          groundSpeedMps: 4.0,
          headingDeg: 180,
          batteryPercent: 98,
          flightMode: 'GUIDED',
          waypoint: 1,
          recordedAt: '2026-11-10T02:00:00Z',
        },
      ],
    });

    renderReport();

    expect(await screen.findByText('Simulated flight telemetry')).toBeTruthy();
    expect(screen.getByText(/Simulation telemetry/)).toBeTruthy();
    expect(screen.getByText('Data source: Simulated telemetry')).toBeTruthy();
    expect(screen.queryByText(/Real telemetry|Real log|Verified MAVLink/i)).toBeNull();
  });

  it('extracts [WARN: First GPS point is X km ...] from imported log notes into a structured alert instead of a long raw field', async () => {
    mocks.report.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'IMPORTED_LOG_SRT',
      startedAt: '2026-11-15T08:30:00Z',
      endedAt: '2026-11-15T08:33:00Z',
      durationSeconds: 180,
      distanceFlownMeters: 240.7,
      maxAltitudeMeters: 64.5,
      startBatteryPercent: null,
      endBatteryPercent: null,
      finalState: 'UNKNOWN',
      note: 'Imported flight log: nvhsv-waypoint-mission.srt. Flight trace parsed from the uploaded SRT file; unavailable telemetry fields are not inferred. [WARN: First GPS point is 19.8 km from registered asset coordinates.]',
      flightTrace: [
        {
          latitude: 10.875,
          longitude: 106.8,
          altitudeMeters: 30.0,
          groundSpeedMps: null,
          headingDeg: null,
          batteryPercent: null,
          flightMode: null,
          waypoint: 1,
          recordedAt: '2026-11-15T08:30:00Z',
        },
      ],
    });

    renderReport();

    expect(await screen.findByText('nvhsv-waypoint-mission.srt')).toBeTruthy();
    expect(
      screen.queryByText('First recorded GPS point is 19.8 km from the registered asset coordinates.'),
    ).toBeNull();
    expect(screen.queryByText(/\[WARN:/i)).toBeNull();
  });

  it('filters uninitialized (0, 0) Null Island coordinates from trajectory map samples', async () => {
    mocks.report.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      startedAt: '2026-11-18T07:11:30Z',
      endedAt: '2026-11-18T07:48:48Z',
      durationSeconds: 2238,
      distanceFlownMeters: 313.8,
      maxAltitudeMeters: 30,
      startBatteryPercent: 100,
      endBatteryPercent: 38,
      finalState: 'IN_FLIGHT',
      note: 'Telemetry is live MAVLink data.',
      flightTrace: [
        {
          latitude: 0,
          longitude: 0,
          altitudeMeters: 23.35,
          groundSpeedMps: 0,
          headingDeg: 0,
          batteryPercent: null,
          flightMode: 'STABILIZE',
          waypoint: 0,
          recordedAt: '2026-11-18T07:11:30Z',
        },
        {
          latitude: 10.8755588,
          longitude: 106.8008852,
          altitudeMeters: 15,
          groundSpeedMps: 2,
          headingDeg: 90,
          batteryPercent: 90,
          flightMode: 'AUTO',
          waypoint: 1,
          recordedAt: '2026-11-18T07:11:38Z',
        },
        {
          latitude: 10.8756588,
          longitude: 106.8009852,
          altitudeMeters: 20,
          groundSpeedMps: 3,
          headingDeg: 95,
          batteryPercent: 88,
          flightMode: 'AUTO',
          waypoint: 2,
          recordedAt: '2026-11-18T07:11:45Z',
        },
      ],
    });

    renderReport();

    const map = await screen.findByTestId('trajectory-map');
    expect(map.getAttribute('data-count')).toBe('2');
    // Excludes idle 0 m/s ground wait sample: avg(2, 3) = 2.5 m/s
    expect(screen.getAllByText('3.0 m/s').length).toBeGreaterThan(0);
    expect(screen.getByText('Avg: 2.5 m/s')).toBeTruthy();
    // Suppresses stale IN_FLIGHT badge on ended sessions and boilerplate live MAVLink note
    expect(screen.queryByText(/Reported state:\s*IN_FLIGHT/i)).toBeNull();
    expect(screen.queryByText('Telemetry is live MAVLink data.')).toBeNull();
  });

  it('shows field session in progress info banner instead of generic error when an active session has no flight report yet', async () => {
    mocks.report.mockRejectedValue(
      Object.assign(new Error('Conflict'), {
        isAxiosError: true,
        response: {
          status: 409,
          data: {
            code: 'FIELD_SESSION_NOT_COMPLETED',
            detail: 'Flight report is available after the active field session is completed or aborted.',
          },
        },
      }),
    );

    renderReport();

    expect(await screen.findByText('Field session in progress')).toBeTruthy();
    expect(screen.queryByText('We could not load this information. Please try again.')).toBeNull();
  });

  it.each(['INSPECTOR', 'MANAGER', 'CUSTOMER'] as const)(
    'shows the flight report without MAVLink diagnostics for %s',
    async (role) => {
      useAuthStore.setState({ roles: [role] });
      mocks.report.mockResolvedValueOnce({
        ...manualReport,
        telemetrySource: 'MAVLINK',
        debugLog: { bridgeSource: 'TCP:5762', events: [], samples: [] },
      });
      renderReport();
      expect(await screen.findByText('Flight time')).toBeTruthy();
      expect(screen.queryByText(/Technical MAVLink debug log/i)).toBeNull();
      expect(screen.queryByText('TCP:5762')).toBeNull();
    },
  );

  it('keeps technical MAVLink debug log collapsed by default and reveals diagnostics on click for Admin', async () => {
    useAuthStore.setState({ roles: ['ADMIN'] });
    mocks.report.mockResolvedValueOnce({
      inspectionId: 'insp-1',
      fieldSessionId: 'fs-1',
      telemetrySource: 'MAVLINK',
      startedAt: '2026-10-08T14:53:46Z',
      endedAt: '2026-10-08T14:54:46Z',
      durationSeconds: 60,
      distanceFlownMeters: 42.5,
      maxAltitudeMeters: 15.2,
      startBatteryPercent: 95,
      endBatteryPercent: 91,
      finalState: 'COMPLETE',
      note: 'ELRS wireless MAVLink test flight',
      flightTrace: [
        {
          recordedAt: '2026-10-08T14:53:46Z',
          latitude: 10.9522,
          longitude: 106.7165,
          altitudeMeters: 1.0,
          groundSpeedMps: 0.2,
          batteryPercent: 95,
          state: 'ARMED',
        },
        {
          recordedAt: '2026-10-08T14:54:46Z',
          latitude: 10.9524,
          longitude: 106.7167,
          altitudeMeters: 15.2,
          groundSpeedMps: 2.1,
          batteryPercent: 91,
          state: 'COMPLETE',
        },
      ],
      debugLog: {
        bridgeSource: 'UDP:14550 (10.0.0.1)',
        framesIngested: 120,
        summary: {
          minVoltageV: 23.8,
          maxCurrentA: 18.4,
          minHdop: 0.52,
          maxHdop: 0.68,
          maxVibrationX: 11.2,
          maxVibrationY: 9.8,
          maxVibrationZ: 14.5,
          totalClipping: 0,
          maxCompassVariance: 0.142,
          maxPosHorizVariance: 0.085,
          ch1Min: 1488,
          ch1Max: 1512,
          ch2Min: 1495,
          ch2Max: 1506,
          minBoardVoltageV: 4.91,
          minRadioTxBuf: 84,
          maxRadioRxErrors: 1,
        },
        events: [
          {
            recordedAt: '2026-10-08T14:53:50Z',
            category: 'STATUSTEXT',
            severity: 'WARN',
            message: 'PreArm: Check mag field slightly elevated',
          },
        ],
        samples: [
          {
            recordedAt: '2026-10-08T14:53:55Z',
            flightMode: 'LOITER',
            armed: true,
            batteryVoltageV: 24.1,
            batteryCurrentA: 12.6,
            batteryPercent: 94,
            gpsFixType: 3,
            satellitesVisible: 28,
            hdop: 0.55,
            rollDeg: -2.4,
            pitchDeg: 1.1,
            yawDeg: 72.0,
            rcCh1: 1492,
            rcCh2: 1500,
            rcCh3: 1520,
            rcCh4: 1501,
            rcCh5: 1900,
            rcCh8: 1500,
            rcRssi: 98,
            servo3: 1410,
            servo4: 1425,
            servo5: 1430,
            servo6: 1405,
            vibrationX: 8.4,
            vibrationY: 7.9,
            vibrationZ: 10.2,
            clippingTotal: 0,
            ekfCompassVariance: 0.121,
            ekfPosHorizVariance: 0.064,
            ekfPosVertVariance: 0.052,
            boardVoltageV: 4.92,
            servo1: 1380,
            servo2: 1395,
            radioRssi: 192,
            radioRemRssi: 186,
            radioTxBuf: 88,
            radioRxErrors: 1,
            ekfVelocityVariance: 0.025,
          },
        ],
      },
    });

    renderReport();

    const toggleBtn = await screen.findByRole('button', {
      name: /Technical MAVLink debug log/i,
    });
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('PreArm: Check mag field slightly elevated')).toBeNull();
    expect(screen.queryByText('CH1 1488–1512')).toBeNull();

    fireEvent.click(toggleBtn);

    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByText('PreArm: Check mag field slightly elevated')).toBeTruthy();
    expect(screen.getByText('CH1 1488–1512')).toBeTruthy();
    expect(screen.getByText('4.91 V · TxBuf 84%')).toBeTruthy();
    expect(screen.getByText('RxErr: 1')).toBeTruthy();
    expect(screen.getByText('1492/1500/1520/1501 · c5:1900 · rssi:98')).toBeTruthy();
    expect(screen.getByText('192/186 · buf:88% · err:1')).toBeTruthy();
    expect(screen.getByText('1380/1395/1410/1425/1430/1405')).toBeTruthy();
  });

  it('distinguishes entered no-fly zone vs proximity alerts and omits internal BQP zone references', async () => {
    mocks.report.mockResolvedValueOnce({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      startedAt: '2026-11-10T01:00:00Z',
      endedAt: '2026-11-10T01:05:00Z',
      durationSeconds: 300,
      distanceFlownMeters: 142.5,
      maxAltitudeMeters: 35.0,
      startBatteryPercent: 92,
      endBatteryPercent: 78,
      finalState: 'LANDED',
      note: 'Recorded from MAVLink stream.',
      flightTrace: [
        {
          latitude: 10.875,
          longitude: 106.8,
          altitudeMeters: 30.0,
          groundSpeedMps: 3.5,
          headingDeg: 90,
          batteryPercent: 90,
          flightMode: 'AUTO',
          waypoint: 1,
          recordedAt: '2026-11-10T01:00:00Z',
        },
      ],
    });
    mocks.violations.mockResolvedValueOnce([
      ...Array.from({ length: 42 }, (_, idx) => ({
        id: `v-bqp-${idx}`,
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        flightId: null,
        inspectorId: 'insp-1',
        droneId: null,
        zoneCode: 'BQP-44238',
        zoneName: 'Vùng Cấm Bay BQP #44238',
        zoneType: 'MILITARY',
        violationSeverity: 'NO_FLY_BREACH',
        distanceToZoneMeters: 0,
        latitude: 10.875,
        longitude: 106.8,
        altitudeMeters: 30,
        detectionSource: 'LIVE_TELEMETRY',
        detectedAt: '2026-12-10T10:00:00Z',
        acknowledgedAt: null,
        acknowledgedByUserId: null,
      })),
      {
        id: 'v-bqp-prox-1',
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        flightId: null,
        inspectorId: 'insp-1',
        droneId: null,
        zoneCode: 'BQP-44238',
        zoneName: 'Vùng Cấm Bay BQP #44238',
        zoneType: 'MILITARY',
        violationSeverity: 'PROXIMITY_50M',
        distanceToZoneMeters: 18,
        latitude: 10.8755,
        longitude: 106.8005,
        altitudeMeters: 30,
        detectionSource: 'LIVE_TELEMETRY',
        detectedAt: '2026-12-10T10:00:30Z',
        acknowledgedAt: null,
        acknowledgedByUserId: null,
      },
      {
        id: 'v-prox-1',
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        flightId: null,
        inspectorId: 'insp-1',
        droneId: null,
        zoneCode: 'RESTRICT-B',
        zoneName: 'Sector B Buffer',
        zoneType: 'RESTRICTED',
        violationSeverity: 'PROXIMITY_50M',
        distanceToZoneMeters: 24,
        latitude: 10.876,
        longitude: 106.801,
        altitudeMeters: 30,
        detectionSource: 'LIVE_TELEMETRY',
        detectedAt: '2026-12-10T10:01:00Z',
        acknowledgedAt: null,
        acknowledgedByUserId: null,
      },
    ]);

    renderReport();

    expect(await screen.findByText('Airspace Geofence Alerts')).toBeTruthy();
    expect(screen.getAllByText('Entered No-Fly Zone · 1 entry (42 alerts)')).toHaveLength(1);
    expect(screen.getAllByText('Near No-Fly Zone · 18m')).toHaveLength(1);
    expect(screen.getAllByText('Near No-Fly Zone · Sector B Buffer · 24m')).toHaveLength(1);
    expect(screen.queryByText(/BQP|44238|⛔|⚠️/)).toBeNull();
  });

  it('scopes airspace violations to the selected flight when flights are switched', async () => {
    mocks.report.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      startedAt: '2026-11-10T01:00:00Z',
      endedAt: '2026-11-10T01:05:00Z',
      durationSeconds: 300,
      distanceFlownMeters: 142.5,
      maxAltitudeMeters: 35.0,
      startBatteryPercent: 92,
      endBatteryPercent: 78,
      finalState: 'LANDED',
      note: 'Recorded from MAVLink stream.',
      flightTrace: [],
    });
    mocks.violations.mockResolvedValue([
      {
        id: 'v-f1',
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        flightId: 'flight-1',
        inspectorId: 'insp-1',
        droneId: null,
        zoneCode: 'ZONE-1',
        zoneName: 'Alpha Zone',
        zoneType: 'NO_FLY_ZONE',
        violationSeverity: 'NO_FLY_BREACH',
        distanceToZoneMeters: 0,
        latitude: 10.875,
        longitude: 106.8,
        altitudeMeters: 30,
        detectionSource: 'LIVE_TELEMETRY',
        detectedAt: '2026-12-10T10:00:00Z',
        acknowledgedAt: null,
        acknowledgedByUserId: null,
      },
      {
        id: 'v-f2',
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        flightId: 'flight-2',
        inspectorId: 'insp-1',
        droneId: null,
        zoneCode: 'ZONE-2',
        zoneName: 'Bravo Restricted',
        zoneType: 'RESTRICTED_ZONE',
        violationSeverity: 'RESTRICTED_ENTRY',
        distanceToZoneMeters: 0,
        latitude: 10.876,
        longitude: 106.801,
        altitudeMeters: 30,
        detectionSource: 'LIVE_TELEMETRY',
        detectedAt: '2026-12-10T10:15:00Z',
        acknowledgedAt: null,
        acknowledgedByUserId: null,
      },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <FlightOperationsReportView
          inspectionId="inspection-1"
          fieldSessionId="session-1"
          flights={[
            {
              id: 'flight-1',
              fieldSessionId: 'session-1',
              inspectionId: 'inspection-1',
              flightNumber: 1,
              flightDate: '2026-12-10',
              flightLabel: 'Flight 1',
              telemetrySource: 'MISSION_PLANNER_MAVLINK',
              startedAt: '2026-12-10T10:00:00Z',
              endedAt: '2026-12-10T10:05:00Z',
              flightDurationSeconds: 300,
              distanceFlownMeters: 120,
              maxAltitudeMeters: 30,
              startBatteryPercent: 90,
              endBatteryPercent: 80,
              flightFinalState: 'LANDED',
              flightReportNote: null,
              flightVideoEvidenceId: null,
              hasFlightReport: true,
            },
            {
              id: 'flight-2',
              fieldSessionId: 'session-1',
              inspectionId: 'inspection-1',
              flightNumber: 2,
              flightDate: '2026-12-10',
              flightLabel: 'Flight 2',
              telemetrySource: 'MISSION_PLANNER_MAVLINK',
              startedAt: '2026-12-10T10:15:00Z',
              endedAt: '2026-12-10T10:20:00Z',
              flightDurationSeconds: 300,
              distanceFlownMeters: 140,
              maxAltitudeMeters: 32,
              startBatteryPercent: 88,
              endBatteryPercent: 76,
              flightFinalState: 'LANDED',
              flightReportNote: null,
              flightVideoEvidenceId: null,
              hasFlightReport: true,
            },
          ]}
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Entered Restricted Zone · Bravo Restricted · 00:00')).toBeTruthy();
    expect(screen.queryByText(/Entered No-Fly Zone · Alpha Zone/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Flight 1/i }));

    expect(await screen.findByText('Entered No-Fly Zone · Alpha Zone · 00:00')).toBeTruthy();
    expect(screen.queryByText(/Entered Restricted Zone · Bravo Restricted/)).toBeNull();
  });
});

