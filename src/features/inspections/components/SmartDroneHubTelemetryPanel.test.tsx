import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store/authStore';
import type { SmartDroneHubFlightReport } from '../api/smartDroneHubApi';
import { fieldSessionKeys } from '../api/fieldSessionApi';
import { SmartDroneHubTelemetryPanel } from './SmartDroneHubTelemetryPanel';

const mocks = vi.hoisted(() => ({
  importFlightLog: vi.fn(),
  declareManualFlight: vi.fn(),
  telemetry: vi.fn(),
  flightReport: vi.fn(),
  start: vi.fn(),
  complete: vi.fn(),
  abortFlight: vi.fn(),
  listAirspaceViolations: vi.fn(),
  issueBridgeTicket: vi.fn(),
  probeLocalBridge: vi.fn(),
  pairLocalBridge: vi.fn(),
  launchBridgeDeepLink: vi.fn(),
}));

vi.mock('../api/smartDroneHubApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/smartDroneHubApi')>();
  return {
    ...actual,
    smartDroneHubApi: {
      ...actual.smartDroneHubApi,
      importFlightLog: mocks.importFlightLog,
      declareManualFlight: mocks.declareManualFlight,
      telemetry: mocks.telemetry,
      flightReport: mocks.flightReport,
      start: mocks.start,
      complete: mocks.complete,
      abortFlight: mocks.abortFlight,
      listAirspaceViolations: mocks.listAirspaceViolations,
      issueBridgeTicket: mocks.issueBridgeTicket,
      probeLocalBridge: mocks.probeLocalBridge,
      pairLocalBridge: mocks.pairLocalBridge,
      launchBridgeDeepLink: mocks.launchBridgeDeepLink,
    },
  };
});

const importedReport = {
  inspectionId: 'inspection-1',
  fieldSessionId: 'session-1',
  telemetrySource: 'IMPORTED_LOG_SRT',
  startedAt: null,
  endedAt: null,
  durationSeconds: null,
  distanceFlownMeters: null,
  maxAltitudeMeters: null,
  startBatteryPercent: null,
  endBatteryPercent: null,
  finalState: 'UNKNOWN',
  note: 'Imported SRT segment with available telemetry only.',
  flightTrace: [
    {
      latitude: 21.0285,
      longitude: 105.8542,
      altitudeMeters: null,
      groundSpeedMps: null,
      headingDeg: null,
      waypoint: null,
      recordedAt: '2026-11-10T00:00:00Z',
    },
    {
      latitude: 21.0286,
      longitude: 105.8543,
      altitudeMeters: null,
      groundSpeedMps: null,
      headingDeg: null,
      waypoint: null,
      recordedAt: '2026-11-10T00:00:03Z',
    },
  ],
} as unknown as SmartDroneHubFlightReport;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderPanel({
  sessionActive = true,
  allowFlightLogImport = false,
  hasFlightReport = false,
  hasFlightTarget = true,
  flightId = null,
  telemetrySource = null,
  onFlightCompleted,
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  }),
}: {
  sessionActive?: boolean;
  allowFlightLogImport?: boolean;
  hasFlightReport?: boolean;
  hasFlightTarget?: boolean;
  flightId?: string | null;
  telemetrySource?: string | null;
  onFlightCompleted?: (report: SmartDroneHubFlightReport) => void;
  queryClient?: QueryClient;
} = {}) {
  const result = render(
    <QueryClientProvider client={queryClient}>
      <SmartDroneHubTelemetryPanel
        inspectionId="inspection-1"
        fieldSessionId="session-1"
        flightId={flightId}
        hasFlightTarget={hasFlightTarget}
        sessionActive={sessionActive}
        allowFlightLogImport={allowFlightLogImport}
        hasFlightReport={hasFlightReport}
        telemetrySource={telemetrySource}
        onFlightCompleted={onFlightCompleted}
      />
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}

function fileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error('Flight log input not found');
  return input;
}

describe('SmartDroneHubTelemetryPanel fallback records', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.telemetry.mockReturnValue(new Promise(() => undefined));
  });

  beforeEach(() => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    vi.clearAllMocks();
    mocks.telemetry.mockReturnValue(new Promise(() => undefined));
    mocks.listAirspaceViolations.mockResolvedValue([]);
    mocks.probeLocalBridge.mockResolvedValue(null);
    mocks.pairLocalBridge.mockResolvedValue(false);
  });

  afterEach(cleanup);

  it('shows the connection fallback line by default and expands log import controls on click', () => {
    renderPanel();

    const toggle = screen.getByRole('button', { name: 'Unable to connect? Import a flight log' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Choose log' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Declare flight manually' })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Choose log' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Declare flight manually' })).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Choose log' })).toBeNull();
  });

  it('imports a partial SRT and summarizes only the available report metadata without starting live telemetry', async () => {
    mocks.importFlightLog.mockResolvedValue(importedReport);
    const { container, queryClient } = renderPanel();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    queryClient.setQueryData(fieldSessionKeys.forInspection('inspection-1'), [
      { id: 'session-1', hasFlightReport: false },
    ]);
    const file = new File(['partial trace'], 'bridge-track.srt', { type: 'text/plain' });

    fireEvent.click(screen.getByRole('button', { name: 'Unable to connect? Import a flight log' }));
    fireEvent.change(fileInput(container), { target: { files: [file] } });

    const status = (await screen.findByText('Flight log saved')).closest('[role="status"]');
    expect(status?.textContent).toContain('bridge-track.srt');
    expect(status?.textContent).not.toMatch(/Trace points|Duration|Recorded flight state/);
    expect(screen.getByRole('button', { name: 'Connect Flight Operations' })).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(['smartdronehub', 'flight-report', 'inspection-1', 'session-1'])).toEqual(importedReport);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: fieldSessionKeys.forInspection('inspection-1') });
  });

  it('shows upload progress and prevents duplicate import while parsing', async () => {
    const upload = deferred<SmartDroneHubFlightReport>();
    mocks.importFlightLog.mockReturnValue(upload.promise);
    const { container } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Unable to connect? Import a flight log' }));
    const input = fileInput(container);

    fireEvent.change(input, {
      target: { files: [new File(['gps'], 'flight.csv', { type: 'text/csv' })] },
    });

    expect(await screen.findByRole('button', { name: 'Parsing flight log…' })).toBeTruthy();
    expect((input.closest('label') as HTMLLabelElement).className).toContain('Mui-disabled');
    upload.resolve(importedReport);
    expect(await screen.findByText('Flight log saved')).toBeTruthy();
  });

  it('shows an API error and permits re-upload after a failed parse', async () => {
    mocks.importFlightLog.mockRejectedValueOnce(new Error('Unsupported GPS data'));
    mocks.importFlightLog.mockResolvedValueOnce(importedReport);
    const { container } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Unable to connect? Import a flight log' }));
    const input = fileInput(container);

    fireEvent.change(input, {
      target: { files: [new File(['invalid'], 'flight.gpx', { type: 'application/gpx+xml' })] },
    });
    expect(await screen.findByRole('alert', { name: '' }).catch(() => screen.findByText('Unsupported GPS data'))).toBeTruthy();
    expect(screen.getByText('Unsupported GPS data')).toBeTruthy();

    fireEvent.change(input, {
      target: { files: [new File(['valid'], 'flight.gpx', { type: 'application/gpx+xml' })] },
    });
    expect(await screen.findByText('Flight log saved')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Unsupported GPS data')).toBeNull());
    expect(mocks.importFlightLog).toHaveBeenCalledTimes(2);
  });

  it('records a manual declaration only after explicit confirmation and shows estimated values as a declaration', async () => {
    const declaration = deferred<SmartDroneHubFlightReport>();
    mocks.declareManualFlight.mockReturnValue(declaration.promise);
    const { queryClient } = renderPanel();
    queryClient.setQueryData(fieldSessionKeys.forInspection('inspection-1'), [
      { id: 'session-1', hasFlightReport: false },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Unable to connect? Import a flight log' }));
    fireEvent.click(screen.getByRole('button', { name: 'Declare flight manually' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Estimated flight duration (minutes)' }), {
      target: { value: '20' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Field note' }), {
      target: { value: 'Inspector reports a short visual survey.' },
    });
    const saveButton = screen.getByRole('button', { name: 'Save manual declaration' });
    expect((saveButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm this is my field declaration/ }));
    fireEvent.click(saveButton);

    expect(await screen.findByRole('button', { name: 'Saving declaration…' })).toBeTruthy();
    expect(mocks.declareManualFlight).toHaveBeenCalledWith('inspection-1', 'session-1', {
      reasonCode: 'NO_MAVLINK_SUPPORT',
      estimatedDurationMinutes: 20,
      maxAltitudeMeters: null,
      notes: 'Inspector reports a short visual survey.',
    });
    declaration.resolve({
      ...importedReport,
      telemetrySource: 'MANUAL_DECLARATION',
      flightTrace: [],
      note: 'Manual declaration',
    });

    expect(await screen.findByText('Manual declaration saved')).toBeTruthy();
    expect(screen.getByText('Inspector estimates')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect Flight Operations' })).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('renders a manual declaration error and enforces the file-size limit before upload', async () => {
    mocks.declareManualFlight.mockRejectedValue(new Error('Declaration was refused'));
    const { container } = renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Unable to connect? Import a flight log' }));
    fireEvent.click(screen.getByRole('button', { name: 'Declare flight manually' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Estimated flight duration (minutes)' }), {
      target: { value: '20' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Field note' }), {
      target: { value: 'Inspector field note.' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm this is my field declaration/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save manual declaration' }));
    expect(await screen.findByText('Declaration was refused')).toBeTruthy();

    const oversized = new File([new Uint8Array(15 * 1024 * 1024 + 1)], 'large.csv', { type: 'text/csv' });
    fireEvent.change(fileInput(container), { target: { files: [oversized] } });
    expect(await screen.findByText('Select a non-empty flight log no larger than 15 MB.')).toBeTruthy();
    expect(mocks.importFlightLog).not.toHaveBeenCalled();
  });

  it('hides import and manual controls from non-inspector roles', () => {
    useAuthStore.setState({ roles: ['MANAGER'] });
    renderPanel();

    expect(screen.queryByRole('button', { name: 'Unable to connect? Import a flight log' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Choose log' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Declare flight manually' })).toBeNull();
    expect(mocks.importFlightLog).not.toHaveBeenCalled();
    expect(mocks.declareManualFlight).not.toHaveBeenCalled();
  });

  it('uses persisted source metadata after refresh without browser storage or guessed report values', () => {
    renderPanel({ hasFlightReport: true, telemetrySource: 'IMPORTED_LOG_CSV' });

    expect(screen.getByText('Imported log · CSV')).toBeTruthy();
    expect(screen.queryByText(/Duration:|Recorded flight state:/)).toBeNull();
    expect(mocks.telemetry).not.toHaveBeenCalled();
  });

  it('allows replacing a previously imported log when session is closed but allowFlightLogImport is true', async () => {
    mocks.flightReport.mockResolvedValue({ ...importedReport, durationSeconds: 90 });
    mocks.importFlightLog.mockResolvedValue({
      ...importedReport,
      telemetrySource: 'IMPORTED_LOG_CSV',
      durationSeconds: 180,
    });
    const { container, queryClient } = renderPanel({
      sessionActive: false,
      allowFlightLogImport: true,
      hasFlightReport: true,
      telemetrySource: 'IMPORTED_LOG_SRT',
    });

    expect(await screen.findByText('SRT subtitle log')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Unable to connect? Import a flight log' }));
    expect(screen.getByRole('button', { name: 'Upload another log' })).toBeTruthy();

    fireEvent.change(fileInput(container), {
      target: { files: [new File(['csv'], 'corrected.csv', { type: 'text/csv' })] },
    });

    expect(await screen.findByText('corrected.csv')).toBeTruthy();
    expect(queryClient.getQueryData(['smartdronehub', 'flight-report', 'inspection-1', 'session-1'])).toMatchObject({
      telemetrySource: 'IMPORTED_LOG_CSV',
      durationSeconds: 180,
    });
  });

  it('allows starting telemetry and completing flight to persist report and trigger onFlightCompleted', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'IN_FLIGHT',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: true,
      lastUpdateAt: '2026-11-18T08:00:00Z',
      latitude: 10.875558,
      longitude: 106.800885,
      altitudeMeters: 25,
      groundSpeedMps: 4.5,
      headingDeg: 90,
      batteryPercent: 88,
      flightMode: 'AUTO',
      armed: true,
      currentWaypoint: 3,
      distanceFlownMeters: 150,
    });
    const completedReport: SmartDroneHubFlightReport = {
      ...importedReport,
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      durationSeconds: 120,
      distanceFlownMeters: 320,
      maxAltitudeMeters: 30,
      startBatteryPercent: 95,
      endBatteryPercent: 85,
      finalState: 'LANDED',
      note: 'MAVLink flight complete.',
    };
    mocks.complete.mockResolvedValue(completedReport);
    const onFlightCompleted = vi.fn();

    renderPanel({ onFlightCompleted });

    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));
    const completeBtn = await screen.findByRole('button', { name: 'Complete flight' });
    fireEvent.click(completeBtn);
    const confirmCompleteBtn = await screen.findByRole('button', { name: 'Confirm complete flight' });
    fireEvent.click(confirmCompleteBtn);

    await waitFor(() => expect(mocks.complete).toHaveBeenCalledWith('inspection-1', 'session-1'));
    expect(onFlightCompleted).toHaveBeenCalledWith(completedReport);
    expect(await screen.findByRole('button', { name: 'Reconnect flight telemetry' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reconnect flight telemetry' }));
    const restartConfirmBtn = await screen.findByRole('button', { name: 'Start telemetry again' });
    fireEvent.click(restartConfirmBtn);

    await waitFor(() => expect(mocks.start).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: 'Complete flight' })).toBeTruthy();
  });

  it('aborts only the active flight with a reason and records Flight aborted without closing telemetry workflow', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'IN_FLIGHT',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: true,
      signalState: 'CONNECTED',
      lastUpdateAt: '2026-12-17T09:00:00Z',
      latitude: 10.7717,
      longitude: 106.7044,
      altitudeMeters: 20,
      groundSpeedMps: 4.5,
      headingDeg: 180,
      batteryPercent: 88,
      flightMode: 'AUTO',
      armed: true,
      currentWaypoint: 2,
      distanceFlownMeters: 95,
    });
    mocks.abortFlight.mockResolvedValue({
      ...importedReport,
      fieldSessionId: 'flight-4',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      finalState: 'ABORTED',
      note: 'Aborted in flight: High wind gust',
    });

    renderPanel({ flightId: 'flight-4' });

    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));
    const abortBtn = await screen.findByRole('button', { name: 'Abort flight' });
    fireEvent.click(abortBtn);

    const confirmBtn = await screen.findByRole('button', { name: 'Confirm abort flight' });
    expect(confirmBtn.hasAttribute('disabled')).toBe(true);

    const reasonInput = await screen.findByLabelText(/Flight abort reason/);
    fireEvent.change(reasonInput, { target: { value: 'High wind gust' } });
    expect(confirmBtn.hasAttribute('disabled')).toBe(false);

    fireEvent.click(confirmBtn);
    await waitFor(() =>
      expect(mocks.abortFlight).toHaveBeenCalledWith(
        'inspection-1',
        'session-1',
        'flight-4',
        'High wind gust',
      ),
    );
    expect(await screen.findByText('Flight aborted.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Reconnect flight telemetry' })).toBeTruthy();
  });

  it('does not auto-poll live telemetry after refresh when MAVLink report is already completed, until inspector reconnects', () => {
    renderPanel({
      sessionActive: true,
      hasFlightReport: true,
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
    });

    expect(mocks.telemetry).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Reconnect flight telemetry' })).toBeTruthy();
  });

  it('pairs via local tray bridge when installed instead of starting single server listener', async () => {
    mocks.probeLocalBridge.mockResolvedValue({
      installed: true,
      version: '1.0.0',
      mavlinkConnected: true,
      mavlinkSource: 'UDP:14551',
      streaming: false,
    });
    mocks.issueBridgeTicket.mockResolvedValue({
      ticket: 'tk-bridge-1',
      expiresInSeconds: 120,
      wsPath: '/api/v1/ws/telemetry',
    });
    mocks.pairLocalBridge.mockResolvedValue(true);
    mocks.telemetry
      .mockRejectedValueOnce(new Error('Mission not found'))
      .mockResolvedValue({
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        missionState: 'READY',
        telemetrySource: 'MISSION_PLANNER_MAVLINK',
        connected: false,
        lastUpdateAt: null,
        latitude: null,
        longitude: null,
        altitudeMeters: null,
        groundSpeedMps: null,
        headingDeg: null,
        batteryPercent: null,
        flightMode: null,
        armed: null,
        currentWaypoint: null,
        distanceFlownMeters: 0,
      });

    renderPanel();

    expect(await screen.findByText('Drone signal ready')).toBeTruthy();
    expect(screen.queryByText(/Local Bridge|UDP:14551/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

    await waitFor(() =>
      expect(mocks.issueBridgeTicket).toHaveBeenCalledWith('inspection-1', 'session-1', undefined),
    );
    await waitFor(() =>
      expect(mocks.pairLocalBridge).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/ws/telemetry'),
        'tk-bridge-1',
      ),
    );
    expect(mocks.start).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Complete flight' })).toBeTruthy();
  });

  it('shows non-technical waiting status when the bridge is running without a drone signal', async () => {
    mocks.probeLocalBridge.mockResolvedValue({
      installed: true,
      version: '1.0.0',
      mavlinkConnected: false,
      mavlinkSource: null,
      streaming: false,
    });

    renderPanel();

    expect(await screen.findByText('Waiting for drone signal')).toBeTruthy();
    expect(screen.queryByText(/Local Bridge|Mission Planner|SITL/)).toBeNull();
  });

  it('keeps Field Operation focused on Connect Flight Operations without a bridge download banner', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'READY',
      telemetrySource: 'SIMULATION',
      connected: true,
      lastUpdateAt: '2026-12-04T12:00:00Z',
      latitude: 10.76,
      longitude: 106.66,
      altitudeMeters: 20,
      groundSpeedMps: 4,
      headingDeg: 90,
      batteryPercent: 90,
      flightMode: 'GUIDED',
      armed: true,
      currentWaypoint: 1,
      distanceFlownMeters: 0,
    });

    renderPanel();

    expect(screen.queryByRole('link', { name: 'Download Bridge (.exe)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Local Bridge' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Connect Flight Operations' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

    await waitFor(() =>
      expect(mocks.start).toHaveBeenCalledWith('inspection-1', 'session-1', 'AUTO'),
    );
    expect(await screen.findByRole('button', { name: 'Complete flight' })).toBeTruthy();
    for (const label of ['Altitude', 'Speed', 'Battery', 'Distance']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.queryByText('Heading')).toBeNull();
    expect(screen.queryByText('Waypoint')).toBeNull();
    expect(screen.queryByText(/BQP/)).toBeNull();
    expect(screen.queryByText(/°N|°E/)).toBeNull();
    expect(screen.queryByText(/50m|Clear|Safety halo/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mute' })).toBeNull();
    expect(screen.queryByText(/^LIVE/)).toBeNull();
    expect(screen.getByText('No-fly')).toBeTruthy();
    expect(screen.getByText('Restricted')).toBeTruthy();
    expect(screen.getByText('Path')).toBeTruthy();

    // Turning off follow and dragging the map keeps the UAV marker locked to ground coordinates
    const mapSurface = screen.getByTestId('live-drone-telemetry-map').firstElementChild as HTMLElement;
    const markerBefore = screen.getByTestId('live-drone-marker');
    const leftBefore = parseFloat(markerBefore.style.left);
    const topBefore = parseFloat(markerBefore.style.top);
    fireEvent.click(screen.getByRole('button', { name: 'Following' }));
    expect(screen.getByRole('button', { name: 'Recenter' })).toBeTruthy();
    fireEvent.mouseDown(mapSurface, { button: 0, clientX: 200, clientY: 200 });
    fireEvent.mouseMove(mapSurface, { button: 0, clientX: 280, clientY: 240 });
    fireEvent.mouseUp(mapSurface, { button: 0, clientX: 280, clientY: 240 });
    const markerAfter = screen.getByTestId('live-drone-marker');
    expect(parseFloat(markerAfter.style.left)).toBeCloseTo(leftBefore + 80, 0);
    expect(parseFloat(markerAfter.style.top)).toBeCloseTo(topBefore + 40, 0);
    expect(markerAfter.style.transition).toBe('');

    // Toggle 2D -> 3D -> 2D seamlessly
    fireEvent.click(screen.getByRole('button', { name: '3D View' }));
    expect(await screen.findByTestId('live-drone-telemetry-map-3d')).toBeTruthy();
    expect(screen.getByTestId('live-drone-marker-3d')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '2D View' }));
    expect(await screen.findByTestId('live-drone-marker')).toBeTruthy();
  });

  it('shows safe animated connecting progress while waiting for initial MAVLink packets', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'READY',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: false,
      lastUpdateAt: null,
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      groundSpeedMps: null,
      headingDeg: null,
      batteryPercent: null,
      flightMode: null,
      armed: null,
      currentWaypoint: null,
      distanceFlownMeters: 0,
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

    expect(await screen.findByText(/Connecting to drone/)).toBeTruthy();
    expect(screen.getAllByRole('progressbar').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/State: NOT CONNECTED/)).toBeNull();
    expect(screen.queryByText(/No drone signal detected/)).toBeNull();
  });

  it('suppresses telemetry polling, log import, and Connect action when no flight exists yet', () => {
    renderPanel({ hasFlightTarget: false });

    expect(screen.getByText('No flights yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect Flight Operations' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Complete flight' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Unable to connect? Import a flight log' })).toBeNull();
    expect(mocks.telemetry).not.toHaveBeenCalled();
  });

  it('shows weak telemetry signal warning during DEGRADED state without raw GPS fix badge', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'IN_FLIGHT',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: true,
      signalState: 'DEGRADED',
      lastUpdateAt: '2026-12-06T10:00:00Z',
      latitude: 10.762622,
      longitude: 106.660172,
      altitudeMeters: 22,
      groundSpeedMps: 3.1,
      headingDeg: 45,
      batteryPercent: 78,
      gpsFixType: 3,
      satellitesVisible: 12,
      flightMode: 'AUTO.MISSION',
      armed: true,
      currentWaypoint: 2,
      distanceFlownMeters: 80,
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

    expect(await screen.findByText('Weak telemetry signal — holding last position')).toBeTruthy();
    expect(screen.queryByText(/GPS:/)).toBeNull();
  });

  it('shows visual geofence warning banner and mute toggle within 50m of a No-Fly Zone', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'IN_FLIGHT',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: true,
      signalState: 'CONNECTED',
      lastUpdateAt: '2026-12-06T10:00:00Z',
      // North vertex of TSN polygon is ~10.850276; 10.850546 is ~30m north
      latitude: 10.850546,
      longitude: 106.6519,
      altitudeMeters: 30,
      groundSpeedMps: 4.0,
      headingDeg: 0,
      batteryPercent: 85,
      flightMode: 'AUTO.MISSION',
      armed: true,
      currentWaypoint: 2,
      distanceFlownMeters: 120,
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

    expect(await screen.findByText(/No-Fly Proximity ≤ 50m/)).toBeTruthy();
    expect(screen.getByText(/Approaching No-Fly/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    const mapBox = screen.getByTestId('live-drone-telemetry-map');
    const innerSlippyMap = mapBox.firstElementChild as HTMLElement | null;
    expect(innerSlippyMap).toBeTruthy();
    expect(getComputedStyle(innerSlippyMap!).borderRadius).toBe('0px');
    const muteBtn = screen.getByRole('button', { name: 'Mute' });
    expect(mapBox.contains(muteBtn)).toBe(true);
    expect(mapBox.querySelector('svg circle')).toBeTruthy();
    fireEvent.click(muteBtn);
    expect(mapBox.contains(screen.getByRole('button', { name: 'Unmute' }))).toBe(true);
  });

  it('renders live drone map with configurable buffer alert and accumulates flight trace', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'IN_FLIGHT',
      telemetrySource: 'SMARTDRONEHUB_SIMULATION',
      connected: true,
      signalState: 'CONNECTED',
      lastUpdateAt: '2026-12-07T08:00:00Z',
      latitude: 10.52035,
      longitude: 106.73095,
      altitudeMeters: 35,
      groundSpeedMps: 6.2,
      headingDeg: 135,
      batteryPercent: 82,
      flightMode: 'AUTO',
      armed: true,
      currentWaypoint: 4,
      distanceFlownMeters: 142.5,
      geofenceProximityBufferMeters: 100,
      flightTrace: [
        {
          latitude: 10.5201,
          longitude: 106.7308,
          altitudeMeters: 30,
          groundSpeedMps: 5.0,
          headingDeg: 90,
          waypoint: 3,
          recordedAt: '2026-12-07T07:59:58Z',
        },
        {
          latitude: 10.52035,
          longitude: 106.73095,
          altitudeMeters: 35,
          groundSpeedMps: 6.2,
          headingDeg: 135,
          waypoint: 4,
          recordedAt: '2026-12-07T08:00:00Z',
        },
      ],
      airspaceProximity: {
        insideNoFlyZone: false,
        withinBuffer: true,
        insideRestrictedZone: false,
        distanceToNearestNoFlyMeters: 61,
        zoneCode: 'BQP-CB-45715',
        zoneName: 'Vùng cấm bay BQP #45715',
        zoneType: 'NO_FLY_ZONE',
        authority: 'BQP',
      },
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

    expect(await screen.findByText(/No-Fly Proximity ≤ 100m/)).toBeTruthy();
    expect(screen.getByTestId('live-drone-telemetry-map')).toBeTruthy();
    expect(screen.getByTestId('live-drone-marker')).toBeTruthy();
    expect(document.querySelector('polyline')).toBeTruthy();
  });

  it('offers Open Bridge (.exe) deep-link fallback and Download link when disconnected after start', async () => {
    mocks.start.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'READY',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: false,
      lastUpdateAt: null,
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      groundSpeedMps: null,
      headingDeg: null,
      batteryPercent: null,
      flightMode: null,
      armed: null,
      currentWaypoint: null,
      distanceFlownMeters: 0,
    });
    mocks.issueBridgeTicket.mockResolvedValue({
      ticket: 'tk-https-1',
      expiresInSeconds: 120,
      wsPath: '/api/v1/ws/telemetry',
    });
    mocks.pairLocalBridge.mockResolvedValue(false);
    mocks.telemetry.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'READY',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: false,
      lastUpdateAt: null,
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      groundSpeedMps: null,
      headingDeg: null,
      batteryPercent: null,
      flightMode: null,
      armed: null,
      currentWaypoint: null,
      distanceFlownMeters: 0,
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

    const openBtn = await screen.findByRole('button', { name: 'Open Bridge (.exe)' });
    expect(screen.getByRole('link', { name: 'Download Bridge (.exe)' })).toBeTruthy();

    fireEvent.click(openBtn);

    await waitFor(() =>
      expect(mocks.issueBridgeTicket).toHaveBeenCalledWith('inspection-1', 'session-1', undefined),
    );
    await waitFor(() =>
      expect(mocks.launchBridgeDeepLink).toHaveBeenCalledWith(
        expect.stringMatching(/^smartdronehub:\/\/connect\?ticket=tk-https-1&wsUrl=/),
      ),
    );
  });

  it('auto-pairs local bridge once MAVLink signal becomes ready while waiting disconnected', async () => {
    mocks.telemetry.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'READY',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: false,
      lastUpdateAt: null,
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      groundSpeedMps: null,
      headingDeg: null,
      batteryPercent: null,
      flightMode: null,
      armed: null,
      currentWaypoint: null,
      distanceFlownMeters: 0,
    });
    mocks.probeLocalBridge.mockResolvedValue({
      installed: true,
      version: '1.0.1',
      mavlinkConnected: true,
      mavlinkSource: 'TCP:5762',
      streaming: false,
    });
    mocks.issueBridgeTicket.mockResolvedValue({
      ticket: 'tk-auto-1',
      expiresInSeconds: 120,
      wsPath: '/api/v1/ws/telemetry',
    });
    mocks.pairLocalBridge.mockResolvedValue(true);

    renderPanel();

    await waitFor(() =>
      expect(mocks.issueBridgeTicket).toHaveBeenCalledWith('inspection-1', 'session-1', undefined),
    );
    await waitFor(() =>
      expect(mocks.pairLocalBridge).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/ws/telemetry'),
        'tk-auto-1',
      ),
    );
  });

  it('surfaces local bridge lastError and skips auto-pair loop until manual retry', async () => {
    mocks.telemetry.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      missionState: 'READY',
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
      connected: false,
      lastUpdateAt: null,
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      groundSpeedMps: null,
      headingDeg: null,
      batteryPercent: null,
      flightMode: null,
      armed: null,
      currentWaypoint: null,
      distanceFlownMeters: 0,
    });
    mocks.probeLocalBridge.mockResolvedValue({
      installed: true,
      version: '1.0.2',
      mavlinkConnected: true,
      mavlinkSource: 'TCP:5763',
      streaming: false,
      lastError: "The 'Connection' header value 'upgrade, keep-alive' is invalid.",
    });
    mocks.issueBridgeTicket.mockResolvedValue({
      ticket: 'tk-retry-1',
      expiresInSeconds: 120,
      wsPath: '/api/v1/ws/telemetry',
    });
    mocks.pairLocalBridge.mockResolvedValue(true);

    renderPanel();

    expect(
      await screen.findByText("The 'Connection' header value 'upgrade, keep-alive' is invalid."),
    ).toBeTruthy();
    expect(mocks.issueBridgeTicket).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Pair Bridge (.exe)' }));
    await waitFor(() =>
      expect(mocks.pairLocalBridge).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/ws/telemetry'),
        'tk-retry-1',
      ),
    );
  });

  function stubAudioContextMock() {
    const createOscillator = vi.fn(() => ({
      type: 'triangle',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }));
    const createGain = vi.fn(() => ({
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    }));
    const audioInstances: unknown[] = [];
    class MockAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      createOscillator = createOscillator;
      createGain = createGain;
      resume = vi.fn().mockResolvedValue(undefined);
      close = vi.fn().mockResolvedValue(undefined);
      constructor() {
        audioInstances.push(this);
      }
    }
    vi.stubGlobal('AudioContext', MockAudioContext);
    return { audioInstances, createOscillator };
  }

  it('does not play geofence alert sound before starting flight or in closed/completed flights when session violations are cached', async () => {
    const { audioInstances, createOscillator } = stubAudioContextMock();

    try {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      });
      queryClient.setQueryData(['smartdronehub', 'violations', 'inspection-1', 'session-1'], [
        {
          id: 'v-1',
          inspectionId: 'inspection-1',
          fieldSessionId: 'session-1',
          flightId: 'flight-1',
          zoneCode: 'BQP-CB-45125',
          zoneName: 'Vùng Cấm Bay BQP #45125',
          zoneType: 'NO_FLY_ZONE',
          violationSeverity: 'NO_FLY_BREACH',
          distanceToZoneMeters: 0,
          latitude: 11.3,
          longitude: 106.3,
          altitudeMeters: 25,
          detectionSource: 'LIVE_TELEMETRY',
          detectedAt: '2026-12-12T05:14:18Z',
          acknowledgedAt: null,
          acknowledgedByUserId: null,
        },
      ]);

      const { rerender } = render(
        <QueryClientProvider client={queryClient}>
          <SmartDroneHubTelemetryPanel
            inspectionId="inspection-1"
            fieldSessionId="session-1"
            flightId="flight-4"
            hasFlightTarget
            sessionActive
          />
        </QueryClientProvider>,
      );

      expect(screen.getByRole('button', { name: 'Connect Flight Operations' })).toBeTruthy();

      // Completed flight on active session (before clicking Reconnect) and closed session
      rerender(
        <QueryClientProvider client={queryClient}>
          <SmartDroneHubTelemetryPanel
            inspectionId="inspection-1"
            fieldSessionId="session-1"
            flightId="flight-1"
            hasFlightTarget
            sessionActive
            hasFlightReport
            telemetrySource="SMARTDRONEHUB_SIMULATION"
          />
        </QueryClientProvider>,
      );
      expect(screen.getByRole('button', { name: 'Reconnect flight telemetry' })).toBeTruthy();

      rerender(
        <QueryClientProvider client={queryClient}>
          <SmartDroneHubTelemetryPanel
            inspectionId="inspection-1"
            fieldSessionId="session-1"
            hasFlightTarget
            sessionActive={false}
            hasFlightReport
            telemetrySource="SMARTDRONEHUB_SIMULATION"
          />
        </QueryClientProvider>,
      );
      expect(screen.getByText('Field session closed.')).toBeTruthy();

      expect(audioInstances).toHaveLength(0);
      expect(createOscillator).not.toHaveBeenCalled();
      expect(mocks.listAirspaceViolations).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('stops geofence alert sound once an active breaching flight is completed', async () => {
    const { audioInstances, createOscillator } = stubAudioContextMock();

    try {
      mocks.start.mockResolvedValue({
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        missionState: 'IN_FLIGHT',
        telemetrySource: 'SMARTDRONEHUB_SIMULATION',
        connected: true,
        signalState: 'CONNECTED',
        lastUpdateAt: '2026-12-16T05:00:00Z',
        latitude: 10.850546,
        longitude: 106.6519,
        altitudeMeters: 30,
        groundSpeedMps: 4.0,
        headingDeg: 0,
        batteryPercent: 85,
        flightMode: 'GUIDED',
        armed: true,
        currentWaypoint: 1,
        distanceFlownMeters: 15,
        airspaceProximity: {
          insideNoFlyZone: true,
          withinBuffer: false,
          insideRestrictedZone: false,
          distanceToNearestNoFlyMeters: 0,
          zoneCode: 'BQP-CB-45125',
          zoneName: 'Vùng Cấm Bay BQP #45125',
          zoneType: 'NO_FLY_ZONE',
          authority: 'BQP',
        },
      });
      mocks.complete.mockResolvedValue({
        ...importedReport,
        telemetrySource: 'SMARTDRONEHUB_SIMULATION',
        finalState: 'LANDED',
      });

      const { queryClient } = renderPanel();
      fireEvent.click(screen.getByRole('button', { name: 'Connect Flight Operations' }));

      await waitFor(() => expect(audioInstances).toHaveLength(1));
      expect(createOscillator).toHaveBeenCalled();
      expect(screen.getByText('No-Fly Zone Breach')).toBeTruthy();
      expect(screen.queryByText(/Vùng Cấm Bay BQP/)).toBeNull();

      const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
      fireEvent.click(await screen.findByRole('button', { name: 'Complete flight' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Confirm complete flight' }));

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Reconnect flight telemetry' })).toBeTruthy(),
      );
      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(
        queryClient.getQueryData(['smartdronehub', 'telemetry', 'inspection-1', 'session-1', 'session']),
      ).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
