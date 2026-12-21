import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store/authStore';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  listAllFlights: vi.fn(),
  listSessionFlights: vi.fn(),
  createFlight: vi.fn(),
  deleteFlight: vi.fn(),
  startPermitNow: vi.fn(),
  start: vi.fn(),
  complete: vi.fn(),
  updatePostFlight: vi.fn(),
  postpone: vi.fn(),
  abort: vi.fn(),
  getById: vi.fn(),
  workflowState: vi.fn(),
  listVersions: vi.fn(),
  decline: vi.fn(),
  uploadFlightPermit: vi.fn(),
  extractFlightPermit: vi.fn(),
  listEvidence: vi.fn(),
  getReinspectionVerifications: vi.fn(),
  listChecklistTemplates: vi.fn(),
  importFlightLog: vi.fn(),
  declareManualFlight: vi.fn(),
  flightReport: vi.fn(),
  telemetry: vi.fn(),
  weatherCheck: vi.fn(),
  probeLocalBridge: vi.fn(),
  listAirspaceViolations: vi.fn(),
}));

vi.mock('../api/fieldSessionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/fieldSessionApi')>();
  return {
    ...actual,
    fieldSessionApi: {
      ...actual.fieldSessionApi,
      list: mocks.list,
      listAllFlights: mocks.listAllFlights,
      listSessionFlights: mocks.listSessionFlights,
      createFlight: mocks.createFlight,
      deleteFlight: mocks.deleteFlight,
      startPermitNow: mocks.startPermitNow,
      start: mocks.start,
      complete: mocks.complete,
      updatePostFlight: mocks.updatePostFlight,
      postpone: mocks.postpone,
      abort: mocks.abort,
      weatherCheck: mocks.weatherCheck,
    },
  };
});

vi.mock('../api/inspectionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/inspectionApi')>();
  return {
    ...actual,
    inspectionApi: {
      ...actual.inspectionApi,
      getById: mocks.getById,
      workflowState: mocks.workflowState,
      listVersions: mocks.listVersions,
      decline: mocks.decline,
      uploadFlightPermit: mocks.uploadFlightPermit,
      extractFlightPermit: mocks.extractFlightPermit,
      listEvidence: mocks.listEvidence,
      getReinspectionVerifications: mocks.getReinspectionVerifications,
    },
  };
});

vi.mock('@/features/assets/api/catalogApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/assets/api/catalogApi')>();
  return {
    ...actual,
    catalogApi: {
      ...actual.catalogApi,
      listChecklistTemplates: mocks.listChecklistTemplates,
    },
  };
});

import FieldSessionPage from './FieldSessionPage';

vi.mock('../api/smartDroneHubApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/smartDroneHubApi')>();
  return {
    ...actual,
    smartDroneHubApi: {
      ...actual.smartDroneHubApi,
      importFlightLog: mocks.importFlightLog,
      declareManualFlight: mocks.declareManualFlight,
      flightReport: mocks.flightReport,
      telemetry: mocks.telemetry,
      probeLocalBridge: mocks.probeLocalBridge,
      listAirspaceViolations: mocks.listAirspaceViolations,
    },
  };
});

const pad2 = (value: number) => String(value).padStart(2, '0');

function futureLocalDateTime(daysAhead: number, hours: number, minutes = 0): string {
  const date = new Date(Date.now() + daysAhead * 86_400_000);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(hours)}:${pad2(minutes)}`;
}

function futureUtcIso(daysAhead: number, hours = 1, minutes = 0): string {
  const date = new Date(Date.now() + daysAhead * 86_400_000);
  date.setUTCHours(hours, minutes, 0, 0);
  return date.toISOString();
}

const SESSION = {
  id: 'session-1',
  inspectionId: 'inspection-1',
  status: 'IN_PROGRESS' as const,
  preFlightChecklistNote: 'Checked assigned drone M350, site access clear.',
  startedAt: '2026-10-20T02:00:00Z',
  endedAt: null,
  postponementReason: null,
  abortReason: null,
  outcomeNotes: null,
  telemetrySource: null,
  hasFlightReport: false,
};

const INSPECTION = {
  id: 'inspection-1',
  assetName: 'Red River Bridge',
  locationText: JSON.stringify({ latitude: 21.0285, longitude: 105.8542, label: 'Hanoi, Vietnam' }),
  status: 'SCHEDULED',
  flightPermitFileName: 'permit-license.pdf',
  flightPermitUploadedAt: '2026-10-20T01:00:00Z',
  inspectionItems: ['Mố cầu', 'Dầm chính'],
};

function renderWithClient(stage?: 'permit' | 'pre-flight' | 'flight' | 'post-flight') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/operations/inspections/inspection-1/field-session']}>
        <Routes>
          <Route
            path="/operations/inspections/:inspectionId/field-session"
            element={stage ? <FieldSessionPage stage={stage} /> : <FieldSessionPage />}
          />
          <Route path="/operations/inspections/:inspectionId" element={<div>inspection</div>} />
          <Route path="/operations/inspections" element={<div>Inspection list</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FieldSessionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getById.mockResolvedValue(INSPECTION);
    mocks.workflowState.mockResolvedValue({ status: 'SCHEDULED', canWithdrawAssignment: false });
    mocks.listVersions.mockResolvedValue([]);
    mocks.list.mockResolvedValue([SESSION]);
    mocks.listAllFlights.mockResolvedValue([]);
    mocks.listSessionFlights.mockResolvedValue([]);
    mocks.listEvidence.mockResolvedValue([]);
    mocks.getReinspectionVerifications.mockResolvedValue([]);
    mocks.listChecklistTemplates.mockResolvedValue([]);
    mocks.start.mockResolvedValue(SESSION);
    mocks.complete.mockResolvedValue({
      ...SESSION,
      status: 'FIELD_COMPLETED',
      outcomeNotes: 'All bridge spans surveyed.',
    });
    mocks.updatePostFlight.mockResolvedValue({
      ...SESSION,
      status: 'FIELD_COMPLETED',
      outcomeNotes: 'Updated post-flight notes.',
    });
    mocks.postpone.mockResolvedValue({ ...SESSION, status: 'POSTPONED' });
    mocks.abort.mockResolvedValue({ ...SESSION, status: 'ABORTED' });
    mocks.telemetry.mockResolvedValue(null);
    mocks.weatherCheck.mockResolvedValue(null);
    mocks.extractFlightPermit.mockResolvedValue({
      permitNumber: null,
      issuingAuthority: null,
      validFrom: null,
      validTo: null,
      visionEnabled: false,
      source: 'NONE',
      extractedFields: [],
      notices: [],
    });
    mocks.probeLocalBridge.mockResolvedValue(null);
    mocks.listAirspaceViolations.mockResolvedValue([]);
    mocks.flightReport.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'NONE',
      startedAt: null,
      endedAt: null,
      durationSeconds: null,
      distanceFlownMeters: null,
      maxAltitudeMeters: null,
      startBatteryPercent: null,
      endBatteryPercent: null,
      finalState: 'UNKNOWN',
      note: '',
      flightTrace: [],
    });
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
    useAuthStore.setState({ roles: [] });
  });

  it('keeps the field-session screen focused on permit and session actions', async () => {
    renderWithClient();

    expect(await screen.findByText('Flight operations in progress')).toBeTruthy();
    expect(screen.getByText('Red River Bridge')).toBeTruthy();
    expect(screen.getByText(/permit-license\.pdf/)).toBeTruthy();
    expect(screen.getByText(/Checked assigned drone M350/)).toBeTruthy();
    expect(screen.queryByText('Bản đồ Không phận & Vùng cấm bay')).toBeNull();
    expect(screen.queryByText('Asset Inspection Checkpoints & Pre-Flight Checklist')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Complete session' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Postpone' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Abort session' })).toBeTruthy();
  });

  it('shows flight numbers once and records new sorties with the current date and time', async () => {
    const now = new Date();
    const recentStart = new Date(now.getTime() - 15 * 60_000);
    const today = new Intl.DateTimeFormat('sv-SE').format(now);
    const olderFlight = {
      id: 'flight-1',
      fieldSessionId: SESSION.id,
      flightNumber: 1,
      flightDate: today,
      flightLabel: 'Flight #1',
      startedAt: recentStart.toISOString(),
      hasFlightReport: false,
    };
    const newFlight = {
      ...olderFlight,
      id: 'flight-2',
      flightNumber: 2,
      flightDate: today,
      flightLabel: 'Flight #2',
      startedAt: null,
      createdAt: now.toISOString(),
    };
    const session = {
      ...SESSION,
      startedAt: recentStart.toISOString(),
      sessionDate: olderFlight.flightDate,
      flights: [olderFlight],
    };
    mocks.list.mockResolvedValue([session]);
    mocks.createFlight.mockImplementation(async () => {
      mocks.list.mockResolvedValue([{ ...session, flights: [olderFlight, newFlight] }]);
      return newFlight;
    });

    renderWithClient('flight');

    expect(await screen.findByText('Flight 1')).toBeTruthy();
    expect(screen.queryByText('Flight #1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add flight' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    const flight = await screen.findByRole('button', { name: /Flight 2/, pressed: true });
    expect(flight).toBeTruthy();
    expect(screen.getByText(new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(now))).toBeTruthy();
    expect(mocks.createFlight).toHaveBeenCalledTimes(1);
    expect(mocks.createFlight).toHaveBeenCalledWith('inspection-1', SESSION.id, {
      flightDate: today,
    });
  });

  it('requires a quick turnaround check before adding a flight once the validity window has elapsed', async () => {
    const now = new Date();
    const staleStart = new Date(now.getTime() - 3 * 3_600_000);
    const today = new Intl.DateTimeFormat('sv-SE').format(now);
    const olderFlight = {
      id: 'flight-1',
      fieldSessionId: SESSION.id,
      flightNumber: 1,
      flightDate: today,
      flightLabel: 'Flight #1',
      startedAt: staleStart.toISOString(),
      hasFlightReport: false,
    };
    const newFlight = {
      ...olderFlight,
      id: 'flight-2',
      flightNumber: 2,
      flightLabel: 'Flight #2',
      startedAt: null,
      createdAt: now.toISOString(),
    };
    const session = {
      ...SESSION,
      startedAt: staleStart.toISOString(),
      sessionDate: today,
      flights: [olderFlight],
    };
    mocks.list.mockResolvedValue([session]);
    mocks.createFlight.mockImplementation(async () => {
      mocks.list.mockResolvedValue([{ ...session, flights: [olderFlight, newFlight] }]);
      return newFlight;
    });

    renderWithClient('flight');

    expect(await screen.findByText('Flight 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add flight' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Quick turnaround check')).toBeTruthy();
    const confirmButton = within(dialog).getByRole('button', { name: 'Confirm & add flight' });
    expect((confirmButton as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.createFlight).not.toHaveBeenCalled();

    const checkboxes = within(dialog).getAllByRole('checkbox');
    expect(checkboxes.length).toBe(3);
    checkboxes.forEach((checkbox) => fireEvent.click(checkbox));

    expect((confirmButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(confirmButton);

    const flight = await screen.findByRole('button', { name: /Flight 2/, pressed: true });
    expect(flight).toBeTruthy();
    expect(mocks.createFlight).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opens previous flight reports by session without changing the active flight', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      droneModel: 'Autel EVO Max 4T',
      droneSerialNumber: 'EVO-001',
    });
    const flight = {
      id: 'active', fieldSessionId: SESSION.id, flightNumber: 1,
      flightDate: '2026-10-20', hasFlightReport: false, telemetrySource: null,
    };
    const recorded = {
      ...flight, id: 'recorded', fieldSessionId: 'old', hasFlightReport: true,
      telemetrySource: 'IMPORTED_LOG_CSV', flightFinalState: 'LANDED',
    };
    const abortedRecorded = {
      ...flight, id: 'aborted-flight', fieldSessionId: 'old', flightNumber: 2,
      hasFlightReport: true, telemetrySource: 'MISSION_PLANNER_MAVLINK', flightFinalState: 'ABORTED',
    };
    mocks.list.mockResolvedValue([
      { ...SESSION, id: 'done', status: 'FIELD_COMPLETED', flights: [
        { ...recorded, id: 'other', fieldSessionId: 'done', flightNumber: 3 },
      ] },
      { ...SESSION, id: 'old', status: 'ABORTED', flights: [
        recorded,
        abortedRecorded,
        { ...flight, id: 'empty', fieldSessionId: 'old', flightNumber: 3 },
      ] },
      { ...SESSION, flights: [flight] },
    ]);
    mocks.flightReport.mockResolvedValue({
      inspectionId: 'inspection-1', fieldSessionId: 'old', telemetrySource: 'IMPORTED_LOG_CSV',
      durationSeconds: 180, flightTrace: [],
    });

    renderWithClient('flight');

    const first = await screen.findByRole('button', { name: /^Flight 3/ });
    const previous = screen.getByRole('button', { name: /^Flight 4/ });
    const abortedPrev = screen.getByRole('button', { name: /^Flight 5.*Aborted/ });
    const active = screen.getByRole('button', { name: /^Flight 6/, pressed: true });
    expect(previous.closest('ul')).toBe(active.closest('ul'));
    expect(first).toBeTruthy();
    expect(abortedPrev).toBeTruthy();
    expect(screen.queryByText(/Session \d/)).toBeNull();
    expect(screen.queryByText(/No report/)).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Delete Flight/ })).toHaveLength(1);
    expect(mocks.flightReport).not.toHaveBeenCalled();
    fireEvent.click(previous);
    const reportDialog = await screen.findByRole('dialog');
    expect(await within(reportDialog).findByText('Imported flight log summary')).toBeTruthy();
    expect(mocks.flightReport).toHaveBeenCalledWith('inspection-1', 'old', 'recorded');
    expect(within(reportDialog).getByText('Status: Completed')).toBeTruthy();
    expect(within(reportDialog).getByText('Autel EVO Max 4T · EVO-001')).toBeTruthy();
    expect(within(reportDialog).getByText(/permit-license\.pdf/)).toBeTruthy();
    fireEvent.click(within(reportDialog).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('button', { name: /^Flight 6/, pressed: true })).toBe(active);

    fireEvent.click(abortedPrev);
    const abortedDialog = await screen.findByRole('dialog');
    expect(within(abortedDialog).getByText('Status: Aborted')).toBeTruthy();
    fireEvent.click(within(abortedDialog).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('button', { name: /^Flight 6/, pressed: true })).toBe(active);
  });

  it('hides "No flights yet" empty state when past recorded flights exist and keeps Add flight in header', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    const pastRecorded = {
      id: 'past-1',
      fieldSessionId: 'done',
      flightNumber: 1,
      flightDate: '2026-12-11',
      hasFlightReport: true,
      telemetrySource: 'MISSION_PLANNER_MAVLINK',
    };
    mocks.list.mockResolvedValue([
      { ...SESSION, id: 'done', status: 'FIELD_COMPLETED', flights: [pastRecorded] },
      { ...SESSION, flights: [] },
    ]);

    renderWithClient('flight');

    expect(await screen.findByRole('button', { name: /^Flight 1/ })).toBeTruthy();
    expect(screen.queryByText('No flights yet')).toBeNull();
    expect(screen.getByText('Flight operations in progress')).toBeTruthy();
    expect(screen.getByText('1 recorded flight')).toBeTruthy();
    expect(screen.queryByText(/Active since|Started/)).toBeNull();
    expect(screen.queryByTestId('step3-hidden-3d-demo-trigger')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add flight' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: /Continue to Post-flight/ }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('shows the recorded report only while its flight is selected', async () => {
    const firstFlight = {
      id: 'flight-1',
      fieldSessionId: SESSION.id,
      flightNumber: 1,
      flightDate: '2026-10-20',
      flightLabel: 'Flight #1',
      hasFlightReport: true,
      telemetrySource: 'IMPORTED_LOG_CSV',
    };
    const secondFlight = {
      ...firstFlight,
      id: 'flight-2',
      flightNumber: 2,
      flightLabel: 'Flight #2',
      hasFlightReport: false,
      telemetrySource: null,
    };
    mocks.list.mockResolvedValue([{ ...SESSION, hasFlightReport: true, flights: [firstFlight, secondFlight] }]);
    mocks.flightReport.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: SESSION.id,
      telemetrySource: 'IMPORTED_LOG_CSV',
      durationSeconds: 180,
      flightTrace: [],
    });

    renderWithClient('flight');

    const unfinishedFlight = await screen.findByRole('button', { name: /^Flight 2/, pressed: true });
    expect(screen.queryByRole('button', { name: /Show flight report/ })).toBeNull();
    expect(mocks.flightReport).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Flight 1/ }));
    const showReport = screen.getByRole('button', { name: /Show flight report/ });
    expect(screen.queryByText('Imported flight log summary')).toBeNull();
    fireEvent.click(showReport);
    expect(await screen.findByText('Imported flight log summary')).toBeTruthy();
    expect(mocks.flightReport).toHaveBeenCalledWith('inspection-1', SESSION.id, 'flight-1');

    fireEvent.click(unfinishedFlight);
    expect(screen.queryByText('Imported flight log summary')).toBeNull();
    expect(screen.queryByRole('button', { name: /Show flight report/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Hide flight report/ })).toBeNull();
    expect(mocks.flightReport).not.toHaveBeenCalledWith('inspection-1', SESSION.id, 'flight-2');

    fireEvent.click(screen.getByRole('button', { name: /^Flight 1/ }));
    expect(screen.getAllByText('SmartDroneHub telemetry')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Show flight report/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('deletes a flight only after confirmation and selects the remaining flight', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    const firstFlight = {
      id: 'flight-1',
      fieldSessionId: SESSION.id,
      flightNumber: 1,
      flightDate: '2026-10-20',
      flightLabel: 'Flight #1',
      startedAt: null,
      hasFlightReport: false,
    };
    const secondFlight = { ...firstFlight, id: 'flight-2', flightNumber: 2, flightLabel: 'Flight #2' };
    mocks.list.mockResolvedValue([{ ...SESSION, flights: [firstFlight, secondFlight] }]);
    mocks.deleteFlight.mockImplementationOnce(async () => {
      mocks.list.mockResolvedValue([{ ...SESSION, flights: [firstFlight] }]);
    });

    renderWithClient('flight');

    expect(await screen.findByRole('button', { name: /^Flight 2/, pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Flight 2' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete flight?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(mocks.deleteFlight).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^Flight 2/, pressed: true })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Flight 2' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete flight' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mocks.deleteFlight).toHaveBeenCalledWith('inspection-1', SESSION.id, secondFlight.id);
    expect(screen.queryByRole('button', { name: 'Delete Flight 2' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Flight 1/, pressed: true })).toBeTruthy();
  });

  it('locks Step 4 and clears abort flight-data warning when the only reported flight is deleted', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    sessionStorage.setItem(`sdi_has_flown_${SESSION.id}`, 'true');
    const reportedFlight1 = {
      id: 'flight-1',
      fieldSessionId: SESSION.id,
      flightNumber: 1,
      flightDate: '2026-10-20',
      flightLabel: 'Flight #1',
      startedAt: '2026-10-20T02:05:00Z',
      hasFlightReport: true,
    };
    const emptyFlight2 = {
      id: 'flight-2',
      fieldSessionId: SESSION.id,
      flightNumber: 2,
      flightDate: '2026-10-20',
      flightLabel: 'Flight #2',
      startedAt: null,
      hasFlightReport: false,
    };
    mocks.list.mockResolvedValue([
      { ...SESSION, hasFlightReport: true, telemetrySource: 'SIMULATION', flights: [reportedFlight1, emptyFlight2] },
    ]);
    mocks.deleteFlight.mockImplementationOnce(async () => {
      mocks.list.mockResolvedValue([
        { ...SESSION, hasFlightReport: false, telemetrySource: null, flights: [emptyFlight2] },
      ]);
    });

    renderWithClient('flight');

    const continueBtn = await screen.findByRole('button', { name: /Continue to Post-flight/ });
    expect((continueBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Delete Flight 1' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete flight' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: /Continue to Post-flight/ }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
    expect(sessionStorage.getItem(`sdi_has_flown_${SESSION.id}`)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Abort session' }));
    const abortDialog = await screen.findByRole('dialog');
    expect(within(abortDialog).queryByText(/Flight data recorded/i)).toBeNull();
  });

  it('keeps Continue to Post-flight disabled when live flight telemetry is unsaved', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    sessionStorage.setItem(`sdi_has_flown_${SESSION.id}`, 'true');
    const unsavedFlight = {
      id: 'flight-1',
      fieldSessionId: SESSION.id,
      flightNumber: 1,
      flightDate: '2026-10-20',
      flightLabel: 'Flight #1',
      startedAt: null,
      hasFlightReport: false,
      telemetrySource: null,
    };
    mocks.list.mockResolvedValue([
      { ...SESSION, hasFlightReport: false, telemetrySource: null, flights: [unsavedFlight] },
    ]);

    renderWithClient('flight');

    const continueBtn = (await screen.findByRole('button', {
      name: /Continue to Post-flight/,
    })) as HTMLButtonElement;
    expect(continueBtn.disabled).toBe(true);
    sessionStorage.removeItem(`sdi_has_flown_${SESSION.id}`);
  });

  it('shows empty-flight guidance without stale NOT CONNECTED telemetry after deleting the last flight', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    const onlyFlight = {
      id: 'flight-1',
      fieldSessionId: SESSION.id,
      flightNumber: 1,
      flightDate: '2026-10-20',
      flightLabel: 'Flight #1',
      startedAt: null,
      hasFlightReport: false,
    };
    mocks.list.mockResolvedValue([{ ...SESSION, flights: [onlyFlight] }]);
    mocks.listAllFlights.mockResolvedValue([onlyFlight]);
    mocks.telemetry.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: SESSION.id,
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
    mocks.deleteFlight.mockImplementationOnce(async () => {
      mocks.list.mockResolvedValue([{ ...SESSION, flights: [] }]);
      mocks.listAllFlights.mockResolvedValue([]);
    });

    renderWithClient('flight');

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Flight 1' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete flight' }));

    await waitFor(() =>
      expect(screen.getByText('No flights yet')).toBeTruthy(),
    );
    expect(screen.getByRole('button', { name: 'Add flight' })).toBeTruthy();
    expect(screen.queryByText('SmartDroneHub telemetry')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Unable to connect? Import a flight log' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Complete flight' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Connect Flight Operations' })).toBeNull();
    expect(screen.queryByText(/NOT CONNECTED/)).toBeNull();
  });

  it('shows the permit upload action when inspection status is SCHEDULED', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      flightPermitFileName: null,
      flightPermitVerificationStatus: 'NOT_UPLOADED',
    });
    mocks.list.mockResolvedValue([]);

    renderWithClient();

    expect(await screen.findByText('Flight permit')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose permit file' })).toBeTruthy();
    expect(
      screen.queryByText(/Upload the permit document and details for Manager verification/i),
    ).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('does not render Withdraw from assignment or duplicate Need help at bottom of Step 1 Flight Permit', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      assignmentStatus: 'ACCEPTED',
      inspectorId: 'inspector-1',
      serviceRequestId: 'request-1',
      managerName: 'Tran Minh Manager',
    });
    mocks.workflowState.mockResolvedValue({ status: 'SCHEDULED', canWithdrawAssignment: true });
    mocks.list.mockResolvedValue([]);

    renderWithClient('permit');

    expect(await screen.findByText('Flight permit')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Withdraw from assignment' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Need help?' })).toBeNull();
  });

  it('blocks starting a field session while flight permit verification is PENDING_REVIEW or REJECTED', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      flightPermitVerificationStatus: 'PENDING_REVIEW',
    });
    mocks.list.mockResolvedValue([]);

    renderWithClient();

    expect(
      await screen.findByText(/The drone or schedule changed/i),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save flight permit' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    cleanup();
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      flightPermitVerificationStatus: 'REJECTED',
      flightPermitRejectionReason: 'Missing military authority stamp',
    });

    renderWithClient();

    expect(
      await screen.findByText(/Missing military authority stamp/i),
    ).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('requires required pre-flight checks before starting a session', async () => {
    mocks.list.mockResolvedValue([]);
    renderWithClient();

    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));

    await screen.findByText(/Pre-flight safety checklist/);
    expect(screen.queryByLabelText(/Pre-flight note/)).toBeNull();
    const submit = screen.getByRole('button', { name: 'Start session', hidden: false });
    expect((submit as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Check all' }));
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Start session', hidden: false }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
  });

  it('starts the session with verified pre-flight checklist items', async () => {
    mocks.list.mockResolvedValue([]);
    renderWithClient();

    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    await screen.findByText(/Pre-flight safety checklist/);
    fireEvent.click(screen.getByRole('button', { name: 'Check all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start session', hidden: false }));

    await waitFor(() =>
      expect(mocks.start).toHaveBeenCalledWith(
        'inspection-1',
        expect.stringContaining('[✓] Airframe, propellers & gimbal mounting lock verified'),
      ),
    );
  });

  it('records an abort with the inspector stated reason', async () => {
    renderWithClient();

    fireEvent.click(await screen.findByRole('button', { name: 'Abort session' }));
    fireEvent.change(await screen.findByLabelText(/Abort reason/), {
      target: { value: 'Unauthorised personnel entered the exclusion zone.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abort session', hidden: false }));

    await waitFor(() =>
      expect(mocks.abort).toHaveBeenCalledWith(
        'inspection-1',
        'session-1',
        'Unauthorised personnel entered the exclusion zone.',
      ),
    );
  });

  it('does not duplicate the aborted-session alert owned by InspectionDetailPage', async () => {
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'ABORTED',
        abortReason: 'Heavy rain and storm',
        endedAt: '2026-10-20T03:00:00Z',
      },
    ]);
    renderWithClient();

    expect(await screen.findByRole('button', { name: 'Start session' })).toBeTruthy();
    expect(screen.queryByText('Previous flight session was aborted')).toBeNull();
  });

  it('records session completion with checked building items and omits free-text Session notes', async () => {
    renderWithClient();

    fireEvent.click(await screen.findByRole('button', { name: 'Complete session' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText(/Session notes/)).toBeNull();
    fireEvent.click(within(dialog).getByText('Mố cầu'));
    fireEvent.click(within(dialog).getByText('Dầm chính'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Complete session' }));

    await waitFor(() =>
      expect(mocks.complete).toHaveBeenCalledWith(
        'inspection-1',
        'session-1',
        '[✓] Inspected: Mố cầu · [✓] Inspected: Dầm chính',
      ),
    );
  });

  it('displays outcome notes on a FIELD_COMPLETED session row', async () => {
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        outcomeNotes: 'North and south spans fully photographed.',
      },
    ]);

    renderWithClient();

    expect(
      await screen.findByText(/North and south spans fully photographed\./),
    ).toBeTruthy();
  });

  it('unlocks the post-flight step from persisted imported-log state after reload', async () => {
    mocks.list.mockResolvedValue([{ ...SESSION, hasFlightReport: true, telemetrySource: 'IMPORTED_LOG_SRT' }]);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route path="/operations/inspections/:inspectionId/post-flight" element={<FieldSessionPage stage="post-flight" />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Post-flight & Inspection Items')).toBeTruthy();
    expect(screen.queryByText(/Record the flight using live telemetry/)).toBeNull();
    expect(mocks.telemetry).not.toHaveBeenCalled();
  });

  it('shows one inclusive blocker when post-flight is opened before any flight record exists', async () => {
    mocks.list.mockResolvedValue([SESSION]);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route path="/operations/inspections/:inspectionId/post-flight" element={<FieldSessionPage stage="post-flight" />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(
        'Record the flight using live telemetry, an imported flight log, or a manual declaration before completing the post-flight checklist.',
      ),
    ).toBeTruthy();
  });

  it('does not offer session start after the inspection has left the ready state', async () => {
    mocks.getById.mockResolvedValue({ ...INSPECTION, status: 'REPORT_DRAFT' });
    mocks.list.mockResolvedValue([
      { ...SESSION, status: 'FIELD_COMPLETED', endedAt: '2026-10-20T03:00:00Z' },
    ]);

    renderWithClient();

    expect(await screen.findByText('Flight operations complete')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Continue to evidence' }).getAttribute('href')).toContain('/evidence');
    expect(screen.queryByRole('button', { name: 'Start session' })).toBeNull();
  });

  it('does not treat browser-only checklist state as a readiness gate', async () => {
    localStorage.setItem('inspection_checked_items_inspection-1', '{"0":true,"1":true}');
    localStorage.setItem('inspection_checklist_confirmed_inspection-1', 'true');
    mocks.list.mockResolvedValue([]);

    renderWithClient();

    expect(await screen.findByRole('button', { name: 'Start session' })).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('allows starting and completing a session using the structured pre-flight and post-flight checklists', async () => {
    mocks.list.mockResolvedValue([]);
    renderWithClient();

    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Check all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start session', hidden: false }));

    await waitFor(() =>
      expect(mocks.start).toHaveBeenCalledWith(
        'inspection-1',
        expect.stringContaining('[✓] Airframe, propellers & gimbal mounting lock verified'),
      ),
    );
  });

  it('blocks starting a field session when reassignmentRequired is true', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      reassignmentRequired: true,
      declineReason: 'Weather hold',
    });
    mocks.list.mockResolvedValue([]);

    renderWithClient();

    expect(
      await screen.findByText(/This inspection was declined and requires Manager reassignment/i),
    ).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('disables starting a new session when the scheduled flight window has elapsed after an abort', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      plannedStartAt: new Date(Date.now() - 7200_000).toISOString(),
      plannedEndAt: new Date(Date.now() - 3600_000).toISOString(),
    });
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'ABORTED',
        abortReason: 'UAV battery or hardware warning',
        endedAt: '2026-11-14T10:00:00Z',
      },
    ]);

    renderWithClient();

    expect(
      await screen.findByText(/The scheduled flight window has elapsed\. Contact the Manager to reschedule/i),
    ).toBeTruthy();
    expect(screen.queryByText('Previous flight session was aborted')).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Start session' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('requires Inspector self-attestation before replacing a flight permit and keeps the existing permit on cancel', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      flightPermitVerificationStatus: 'APPROVED',
      flightPermitNumber: '184/GP-TC',
      flightPermitAuthority: 'Cục Tác chiến',
      flightPermitValidFrom: futureUtcIso(10, 1, 0),
      flightPermitValidTo: futureUtcIso(10, 5, 0),
    });
    mocks.list.mockResolvedValue([]);
    mocks.uploadFlightPermit.mockResolvedValue({
      ...INSPECTION,
      flightPermitVerificationStatus: 'APPROVED',
    });

    renderWithClient();

    fireEvent.click(await screen.findByRole('button', { name: 'Replace permit' }));
    expect(
      screen.getByText(
        'The current permit stays on file until you save its replacement.',
      ),
    ).toBeTruthy();

    const fileInput = screen.getByLabelText('Choose permit file') as HTMLInputElement;
    const replacementFile = new File(['%PDF-1.4\n'], 'replacement-permit.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [replacementFile] } });

    fireEvent.click(screen.getByRole('button', { name: 'Save flight permit' }));

    expect(await screen.findByText('Confirm flight permit replacement')).toBeTruthy();
    expect(screen.getByText(/I take responsibility for the document and the details provided/i)).toBeTruthy();
    expect(mocks.uploadFlightPermit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mocks.uploadFlightPermit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Save flight permit' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm & replace' }));

    await waitFor(() => expect(mocks.uploadFlightPermit).toHaveBeenCalledTimes(1));
  });

  it('separates required and optional general pre-flight checks and only gates takeoff on required checks', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      flightPermitVerificationStatus: 'APPROVED',
    });
    mocks.list.mockResolvedValue([]);

    renderWithClient('pre-flight');

    expect(await screen.findByText('Pre-flight safety checklist')).toBeTruthy();
    expect(screen.getByText('Required checks')).toBeTruthy();
    expect(screen.getByText('Optional checks')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Check all' })).toHaveLength(1);

    const codes = screen
      .getAllByText(/^PF-0[1-8]$/)
      .map((el) => el.textContent?.trim());
    expect(codes).toEqual(['PF-01', 'PF-02', 'PF-03', 'PF-04', 'PF-05', 'PF-06', 'PF-07', 'PF-08']);

    const submitButton = screen.getByRole('button', {
      name: 'Start session & Continue to Flight',
    }) as HTMLButtonElement;
    expect(submitButton.disabled).toBe(true);

    // Tick the 6 required items (leave PF-07..PF-08 optional unchecked)
    fireEvent.click(screen.getByText('Airframe, propellers & gimbal mounting lock verified'));
    fireEvent.click(screen.getByText('Flight & controller batteries healthy, balanced & sufficient for mission'));
    fireEvent.click(screen.getByText('Surface wind, gusts & visibility within assigned drone operating limits'));
    fireEvent.click(screen.getByText('Takeoff/landing pad & safety perimeter clear of obstacles and bystanders'));
    fireEvent.click(screen.getByText('Flight permit ceiling & surrounding obstacle/EMF clearance checked'));
    fireEvent.click(screen.getByText('GNSS lock, compass/IMU status & RTH failsafe set above obstacles'));

    expect(submitButton.disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Check all' }));
    expect(screen.getByText('8/8 verified')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeTruthy();
  });

  it('treats post-flight completion checklist as optional and only requires building inspection items unless explained in notes', async () => {
    mocks.list.mockResolvedValue([
      { ...SESSION, hasFlightReport: true, telemetrySource: 'IMPORTED_LOG_SRT' },
    ]);

    renderWithClient('post-flight');

    expect(await screen.findByText('Post-flight & Inspection Items')).toBeTruthy();
    expect(screen.getAllByText(/Optional/).length).toBeGreaterThan(0);

    const completeButton = screen.getByRole('button', {
      name: 'Complete session & Continue to Evidence',
    }) as HTMLButtonElement;
    // Unchecked building inspection items gate completion
    expect(completeButton.disabled).toBe(true);

    // Checking only building items unlocks completion while all post-flight checklist items remain unchecked
    fireEvent.click(screen.getByText('Mố cầu'));
    fireEvent.click(screen.getByText('Dầm chính'));
    expect(completeButton.disabled).toBe(false);
  });

  it('starts immediately with startNow=true via the hidden pre-flight Start now trigger', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      flightPermitVerificationStatus: 'APPROVED',
    });
    mocks.list.mockResolvedValue([]);

    renderWithClient('pre-flight');

    const hiddenStartNow = await screen.findByTestId('preflight-hidden-start-now-trigger');
    fireEvent.click(hiddenStartNow);

    await waitFor(() =>
      expect(mocks.start).toHaveBeenCalledWith(
        'inspection-1',
        expect.objectContaining({
          preFlightChecklistNote: expect.stringContaining('[✓]'),
          startNow: true,
          preFlightChecklistSnapshot: expect.any(Array),
        }),
      ),
    );
  });

  it('brings a future approved flight permit forward via the hidden trigger on the Flights card', async () => {
    mocks.startPermitNow.mockResolvedValue({
      inspectionId: 'inspection-1',
      sessionId: 'session-1',
      flightPermitValidFrom: new Date(Date.now() - 60_000).toISOString(),
      plannedStartAt: new Date(Date.now() - 60_000).toISOString(),
      plannedEndAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'IN_PROGRESS',
      flightPermitVerificationStatus: 'APPROVED',
      flightPermitValidFrom: new Date(Date.now() + 5 * 24 * 3600_000).toISOString(),
    });
    mocks.list.mockResolvedValue([
      {
        id: 'session-1',
        inspectionId: 'inspection-1',
        status: 'IN_PROGRESS',
        preFlightChecklistNote: '[✓] Ready',
        startedAt: new Date().toISOString(),
        endedAt: null,
        postponementReason: null,
        abortReason: null,
        outcomeNotes: null,
        flightVideoEvidenceId: null,
        telemetrySource: null,
        hasFlightReport: false,
        flights: [],
      },
    ]);

    renderWithClient('flight');

    const trigger = await screen.findByTestId('flights-hidden-start-now-trigger');
    fireEvent.click(trigger);

    await waitFor(() =>
      expect(mocks.startPermitNow).toHaveBeenCalledWith('inspection-1', 'session-1'),
    );
  });

  it('keeps flight log re-upload available on Step 3 after Step 4 completes (FIELD_COMPLETED)', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'FIELD_COMPLETED',
      flightPermitVerificationStatus: 'APPROVED',
    });
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        telemetrySource: 'IMPORTED_LOG_SRT',
      },
    ]);
    mocks.flightReport.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'IMPORTED_LOG_SRT',
      startedAt: null,
      endedAt: null,
      durationSeconds: 24,
      distanceFlownMeters: 210.5,
      maxAltitudeMeters: 36,
      startBatteryPercent: null,
      endBatteryPercent: null,
      finalState: 'UNKNOWN',
      note: 'Imported SRT',
      flightTrace: [],
    });

    renderWithClient('flight');

    expect(await screen.findByText('Flight operations complete')).toBeTruthy();
    expect(screen.queryByText('The latest field session is complete.')).toBeNull();
    expect(await screen.findByText('SRT subtitle log')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Unable to connect? Import a flight log' }));
    expect(await screen.findByRole('button', { name: 'Upload another log' })).toBeTruthy();
  });

  it('allows uploading a valid restricted-zone flight permit without enforcing a 120m zone ceiling', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      id: 'inspection-1',
      assetName: 'Saigon River Wharf',
      assetLatitude: 10.7789,
      assetLongitude: 106.7082,
      status: 'SCHEDULED',
      flightPermitFileName: null,
      flightPermitUploadedAt: null,
      inspectionItems: ['Structure'],
    });
    mocks.list.mockResolvedValue([]);
    mocks.uploadFlightPermit.mockResolvedValue({ id: 'inspection-1' });

    renderWithClient('permit');

    expect(await screen.findByRole('button', { name: 'Choose permit file' })).toBeTruthy();
    expect(screen.queryByText('Airspace:')).toBeNull();
    expect(screen.queryByText(/restricted ceiling/i)).toBeNull();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.4 test'], 'permit.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    fireEvent.click(screen.getByTestId('permit-hidden-autofill-trigger'));
    expect((screen.getByLabelText(/Permit number/) as HTMLInputElement).value).toBe('245/GP-TC-2026');
    expect((screen.getByLabelText(/Issuing authority/) as HTMLInputElement).value).toBe(
      'Cục Tác chiến - Bộ Tổng Tham mưu',
    );

    fireEvent.change(screen.getByLabelText(/Permit number/), {
      target: { value: 'CAAV-2026-009' },
    });
    fireEvent.change(screen.getByLabelText(/Issuing authority/), {
      target: { value: 'Cuc Tac Chien' },
    });
    const validFromInput = screen.getByLabelText(/Valid from/) as HTMLInputElement;
    const validToInput = screen.getByLabelText(/Valid to/) as HTMLInputElement;
    const diffDays =
      (new Date(validToInput.value).getTime() - new Date(validFromInput.value).getTime()) /
      86_400_000;
    expect(diffDays).toBeGreaterThanOrEqual(29.9);

    fireEvent.change(validFromInput, {
      target: { value: futureLocalDateTime(1, 8, 0) },
    });
    fireEvent.change(validToInput, {
      target: { value: futureLocalDateTime(2, 17, 0) },
    });

    expect(screen.queryByLabelText(/Max altitude \(m\)/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save flight permit' }));
    expect(await screen.findByText('Confirm flight permit')).toBeTruthy();
    expect(screen.getByText(/I take responsibility for the document and the details provided/i)).toBeTruthy();
    expect(mocks.uploadFlightPermit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm & save' }));

    await waitFor(() =>
      expect(mocks.uploadFlightPermit).toHaveBeenCalledWith(
        'inspection-1',
        expect.objectContaining({
          permitNumber: 'CAAV-2026-009',
        }),
      ),
    );
    expect(mocks.uploadFlightPermit.mock.calls[0]?.[1]).not.toHaveProperty('maxAltitudeM');
  });

  it('auto-fills permit number, issuing authority, and validity window when a permit file is selected', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      id: 'inspection-1',
      status: 'SCHEDULED',
      flightPermitFileName: null,
      flightPermitUploadedAt: null,
      inspectionItems: ['Structure'],
    });
    mocks.list.mockResolvedValue([]);
    mocks.extractFlightPermit.mockResolvedValue({
      permitNumber: '184/TC-QC',
      issuingAuthority: 'Cục Tác chiến - Bộ Tổng Tham mưu',
      validFrom: '2026-12-15T00:00',
      validTo: '2027-01-14T23:59',
      visionEnabled: true,
      source: 'VISION_AI',
      extractedFields: ['permitNumber', 'issuingAuthority', 'validFrom', 'validTo'],
      notices: [],
    });

    renderWithClient('permit');
    expect(await screen.findByRole('button', { name: 'Choose permit file' })).toBeTruthy();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pngFile = new File(['png-bytes'], 'permit.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    await waitFor(() => {
      expect((screen.getByLabelText(/Permit number/) as HTMLInputElement).value).toBe('184/TC-QC');
      expect((screen.getByLabelText(/Issuing authority/) as HTMLInputElement).value).toBe(
        'Cục Tác chiến - Bộ Tổng Tham mưu',
      );
      expect((screen.getByLabelText(/Valid from/) as HTMLInputElement).value).toBe(
        '2026-12-15T00:00',
      );
      expect((screen.getByLabelText(/Valid to/) as HTMLInputElement).value).toBe(
        '2027-01-14T23:59',
      );
    });
    const notice = await screen.findByText(
      /Auto-filled 4\/4 fields from Vision AI\. Please verify before saving\./i,
    );
    expect(notice.textContent).not.toMatch(/\(\d+\s*ms\)/i);
  });

  it('keeps Post-flight checklist free of duplicated Inspected items and localizes standard inspection items', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'FIELD_COMPLETED',
      flightPermitVerificationStatus: 'APPROVED',
      inspectionItems: [
        'Mặt dựng kính & Tường bao ngoài tòa nhà (Exterior Facade & Curtain Wall)',
        'Kết cấu sàn mái, Tường chắn mái & Hệ thống thoát nước mưa',
      ],
    });
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        telemetrySource: 'IMPORTED_LOG_SRT',
        outcomeNotes:
          '[✓] Aircraft landed cleanly & propulsion/power completely disarmed · [✓] Motors, ESCs & batteries checked for abnormal heat or swelling · [✓] All sortie photos, videos & flight logs verified & backed up · [✓] Safety cones removed, equipment packed & site restored · [✓] Inspected: Mặt dựng kính & Tường bao ngoài tòa nhà (Exterior Facade & Curtain Wall) · [✓] Inspected: Kết cấu sàn mái, Tường chắn mái & Hệ thống thoát nước mưa',
      },
    ]);

    renderWithClient('post-flight');

    expect(await screen.findByText('Post-flight & Inspection Items')).toBeTruthy();
    expect(screen.getByText('Exterior Facade & Curtain Wall')).toBeTruthy();
    expect(screen.getByText('Roof Slab Structure, Parapet Wall & Rainwater Drainage')).toBeTruthy();
    expect(screen.queryByText(/Inspected:/)).toBeNull();
    expect(screen.queryByText('PO-05')).toBeNull();
    expect(screen.getByText('4/4')).toBeTruthy();
    expect(screen.getByText('2/2')).toBeTruthy();
  });

  it('does not render Abort session on Step 4 post-flight when flight data is already recorded', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.list.mockResolvedValue([
      { ...SESSION, hasFlightReport: true, telemetrySource: 'IMPORTED_LOG_SRT' },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/post-flight"
              element={<FieldSessionPage stage="post-flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Post-flight & Inspection Items')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abort session' })).toBeNull();
  });

  it('hides Abort session for Manager on Step 3, warns Inspector when flight data exists, and navigates to pre-flight on abort', async () => {
    useAuthStore.setState({ roles: ['MANAGER'] });
    mocks.list.mockResolvedValue([
      { ...SESSION, hasFlightReport: true, telemetrySource: 'IMPORTED_LOG_SRT' },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/manager/inspections/inspection-1/field-session']}>
          <Routes>
            <Route
              path="/manager/inspections/:inspectionId/field-session"
              element={<FieldSessionPage stage="flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Flight operations in progress')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abort session' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add flight' })).toBeNull();

    cleanup();
    useAuthStore.setState({ roles: ['INSPECTOR'] });

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/field-session']}>
          <Routes>
            <Route path="/operations/inspections/:inspectionId">
              <Route path="field-session" element={<FieldSessionPage stage="flight" />} />
              <Route path="pre-flight" element={<div>Pre-flight step</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Abort session' }));
    expect(
      await screen.findByText(/Flight data recorded\. Complete in Post-flight instead\?/i),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Weather / high wind' }));
    expect((screen.getByLabelText(/Abort reason/) as HTMLInputElement).value).toBe(
      'Weather / high wind',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Other' }));
    expect((screen.getByLabelText(/Abort reason/) as HTMLInputElement).value).toBe('');
    fireEvent.change(screen.getByLabelText(/Abort reason/), {
      target: { value: 'Weather / high wind' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abort session', hidden: false }));

    await waitFor(() =>
      expect(mocks.abort).toHaveBeenCalledWith(
        'inspection-1',
        'session-1',
        'Weather / high wind',
      ),
    );
    expect(await screen.findByText('Pre-flight step')).toBeTruthy();

    cleanup();
    mocks.abort.mockClear();
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      plannedStartAt: new Date(Date.now() - 7200_000).toISOString(),
      plannedEndAt: new Date(Date.now() - 1800_000).toISOString(),
    });
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/field-session']}>
          <Routes>
            <Route path="/operations/inspections/:inspectionId">
              <Route path="field-session" element={<FieldSessionPage stage="flight" />} />
              <Route path="pre-flight" element={<div>Pre-flight step</div>} />
            </Route>
            <Route path="/operations/inspections" element={<div>Inspection list</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Abort session' }));
    fireEvent.change(await screen.findByLabelText(/Abort reason/), {
      target: { value: 'Window elapsed before completion' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abort session', hidden: false }));

    await waitFor(() =>
      expect(mocks.abort).toHaveBeenCalledWith(
        'inspection-1',
        'session-1',
        'Window elapsed before completion',
      ),
    );
    expect(await screen.findByText('Inspection list')).toBeTruthy();
  });

  it('preserves completed session state on Step 3 and Step 4 after a newer additional session was aborted', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'FIELD_COMPLETED',
      flightPermitVerificationStatus: 'APPROVED',
    });
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        id: 'session-1',
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        telemetrySource: 'IMPORTED_LOG_SRT',
        outcomeNotes: 'Day 1 bridge span captured.',
      },
      {
        ...SESSION,
        id: 'session-2',
        status: 'ABORTED',
        startedAt: '2026-10-21T02:00:00Z',
        endedAt: '2026-10-21T02:15:00Z',
        abortReason: 'High wind on day 2',
      },
    ]);
    mocks.flightReport.mockResolvedValue({
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      telemetrySource: 'IMPORTED_LOG_SRT',
      durationSeconds: 180,
      flightTrace: [],
    });

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/field-session']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/field-session"
              element={<FieldSessionPage stage="flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Flight operations complete')).toBeTruthy();
    expect(screen.getByText('Day 1 bridge span captured.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Continue to evidence' })).toBeTruthy();

    cleanup();
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/post-flight"
              element={<FieldSessionPage stage="post-flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Post-flight & Inspection Items')).toBeTruthy();
    expect(screen.queryByLabelText(/Session notes/)).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Save changes & Continue to Evidence' }),
    ).toBeTruthy();
  });

  it('allows editing and saving post-flight checklist and notes when navigating back in FIELD_COMPLETED', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'FIELD_COMPLETED',
      flightPermitVerificationStatus: 'APPROVED',
      inspectionItems: ['Mố cầu', 'Dầm chính'],
    });
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        telemetrySource: 'IMPORTED_LOG_SRT',
        outcomeNotes:
          '[✓] Aircraft landed cleanly & propulsion/power completely disarmed · [✓] Inspected: Mố cầu · [!] Skipped: Dầm chính — Initial field remark',
        postFlightChecklistSnapshot: [
          {
            code: 'PO-01',
            category: 'POST_FLIGHT_HARDWARE',
            label: 'Aircraft landed cleanly & propulsion/power completely disarmed',
            details: null,
            referenceThreshold: null,
            safetyCritical: true,
            required: false,
            checked: true,
          },
        ],
      },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route path="/operations/inspections/:inspectionId">
              <Route path="post-flight" element={<FieldSessionPage stage="post-flight" />} />
              <Route path="evidence" element={<div>Evidence stage</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Post-flight & Inspection Items')).toBeTruthy();
    expect(screen.queryByLabelText(/Session notes/)).toBeNull();
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByText('1/4')).toBeTruthy();

    fireEvent.click(screen.getByText('Dầm chính'));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes & Continue to Evidence' }));

    await waitFor(() =>
      expect(mocks.updatePostFlight).toHaveBeenCalledWith(
        'inspection-1',
        'session-1',
        expect.objectContaining({
          outcomeNotes: expect.stringContaining('[✓] Inspected: Dầm chính'),
          postFlightChecklistSnapshot: expect.arrayContaining([
            expect.objectContaining({ code: 'PO-01', checked: true }),
          ]),
        }),
      ),
    );
    expect(await screen.findByText('Evidence stage')).toBeTruthy();
  });

  it('locks post-flight checklist into read-only mode when report is submitted or inspection is completed', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'UNDER_REVIEW',
      flightPermitVerificationStatus: 'APPROVED',
      inspectionItems: ['Mố cầu'],
    });
    mocks.listVersions.mockResolvedValue([{ id: 'version-1', status: 'SUBMITTED' }]);
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        outcomeNotes:
          '[✓] Aircraft landed cleanly & propulsion/power completely disarmed · [✓] Inspected: Mố cầu',
      },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/post-flight"
              element={<FieldSessionPage stage="post-flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Post-flight & Inspection Items verified')).toBeTruthy();
    expect(
      screen.getByText(
        'Post-flight checklist is locked because the report is submitted for review or completed.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Save changes & Continue to Evidence' }),
    ).toBeNull();
    expect(screen.getByRole('link', { name: 'Continue to evidence' })).toBeTruthy();
  });

  it('does not pre-fill or label the prior inspector permit as replacement for a newly reassigned inspector', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      inspectorId: 'user-inspector-new',
      flightPermitUploadedBy: 'user-inspector-old',
      flightPermitVerificationStatus: 'PENDING_REVIEW',
      flightPermitNumber: '245/GP-TC-2026',
      flightPermitAuthority: 'Cục Tác chiến - Bộ Tổng Tham mưu',
      flightPermitFileName: 'old-inspector-permit.pdf',
      flightPermitValidFrom: futureUtcIso(20, 4, 20),
      flightPermitValidTo: futureUtcIso(80, 4, 17),
    });
    mocks.list.mockResolvedValue([]);

    renderWithClient('permit');

    expect(await screen.findByText('Mission reassigned — upload your flight permit')).toBeTruthy();
    expect(screen.queryByText('245/GP-TC-2026')).toBeNull();
    expect(screen.queryByText('old-inspector-permit.pdf')).toBeNull();
    expect(screen.queryByRole('button', { name: 'View permit document' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Replace permit' })).toBeNull();
    expect((screen.getByLabelText(/Permit number/i) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(/Issuing authority/i) as HTMLInputElement).value).toBe('');
    expect(screen.getByText('Drag and drop flight permit file here, or click to browse')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose permit file' })).toBeTruthy();
  });

  it('hides redundant Replace permit button when same inspector already has PENDING_REVIEW form open', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      inspectorId: 'user-inspector-1',
      flightPermitUploadedBy: 'user-inspector-1',
      flightPermitVerificationStatus: 'PENDING_REVIEW',
      flightPermitNumber: '245/GP-TC-2026',
      flightPermitAuthority: 'Cục Tác chiến',
      flightPermitFileName: 'permit.pdf',
    });
    mocks.list.mockResolvedValue([]);

    renderWithClient('permit');

    expect(
      await screen.findByText('The drone or schedule changed — upload an updated flight permit'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View permit document' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Replace permit' })).toBeNull();
    expect((screen.getByLabelText(/Permit number/i) as HTMLInputElement).value).toBe('245/GP-TC-2026');
  });

  it('hides live weather card on Manager reviewer route while rendering it for Inspector workspace', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      flightPermitVerificationStatus: 'APPROVED',
      flightPermitFileName: 'permit.pdf',
      flightPermitValidFrom: futureUtcIso(1, 0, 0),
      flightPermitValidTo: futureUtcIso(30, 0, 0),
    });
    mocks.list.mockResolvedValue([]);
    mocks.weatherCheck.mockResolvedValue({
      inspectionId: 'inspection-1',
      verdict: 'SAFE',
      reasons: [],
      droneMaxWindResistanceMps: 12,
      current: {
        liveAvailable: true,
        temperatureC: 27,
        windSpeedMs: 2.1,
        precipitationMm: 0,
        wmoWeatherCode: 1,
        conditionLabel: 'Clear sky',
        fetchedAt: '2026-10-20T01:00:00Z',
      },
      hourlyForecast: [],
    });

    useAuthStore.setState({ roles: ['MANAGER'] });
    const managerClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const managerRender = render(
      <QueryClientProvider client={managerClient}>
        <MemoryRouter initialEntries={['/manager/inspections/inspection-1/pre-flight']}>
          <Routes>
            <Route
              path="/manager/inspections/:inspectionId/pre-flight"
              element={<FieldSessionPage stage="pre-flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Pre-flight safety checklist')).toBeTruthy();
    expect(screen.queryByTestId('weather-suitability-card')).toBeNull();
    expect(mocks.weatherCheck).not.toHaveBeenCalled();
    managerRender.unmount();

    useAuthStore.setState({ roles: ['INSPECTOR'] });
    renderWithClient('pre-flight');
    expect(await screen.findByTestId('weather-suitability-card')).toBeTruthy();
    expect(mocks.weatherCheck).toHaveBeenCalledWith('inspection-1');
  });

  it('requires PIC confirmation and on-site reason before starting when weather is UNSAFE and exposes weather help trigger', async () => {
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'SCHEDULED',
      serviceRequestId: 'sr-1',
      inspectorId: 'insp-user-1',
      flightPermitVerificationStatus: 'APPROVED',
      flightPermitFileName: 'permit.pdf',
      flightPermitValidFrom: futureUtcIso(1, 0, 0),
      flightPermitValidTo: futureUtcIso(30, 0, 0),
    });
    mocks.list.mockResolvedValue([]);
    mocks.start.mockResolvedValue({ ...SESSION, id: 'session-unsafe-override' });
    mocks.weatherCheck.mockResolvedValue({
      inspectionId: 'inspection-1',
      assetId: 'asset-1',
      assetName: 'Red River Bridge',
      latitude: 21.0285,
      longitude: 105.8542,
      droneId: 'drone-1',
      droneModel: 'Matrice 350 RTK',
      droneMaxWindResistanceMps: 12,
      droneWindLimitAssumed: false,
      verdict: 'UNSAFE',
      reasons: ['WIND_ABOVE_DRONE_LIMIT'],
      current: {
        observedAt: '2026-10-20T01:00:00Z',
        temperatureC: 28,
        apparentTemperatureC: 30,
        humidityPercent: 78,
        windSpeedMs: 14.5,
        windGustsMs: 18.0,
        windDirectionDeg: 180,
        precipitationMm: 0,
        cloudCoverPercent: 50,
        visibilityKm: 10,
        wmoWeatherCode: 2,
        conditionLabel: 'Partly cloudy',
        providerName: 'Open-Meteo',
        liveAvailable: true,
      },
    });

    renderWithClient('pre-flight');

    expect(await screen.findByTestId('unsafe-weather-override-gate')).toBeTruthy();
    expect(screen.queryByTestId('unsafe-weather-override-reason')).toBeNull();
    const startBtn = screen.getByRole('button', {
      name: /Override & Start session/i,
    }) as HTMLButtonElement;
    expect(startBtn.disabled).toBe(true);

    // Complete required Pre-flight checks — button must stay locked until PIC override check + reason
    fireEvent.click(screen.getByRole('button', { name: 'Check all' }));
    expect(startBtn.disabled).toBe(true);

    // Clicking Request reschedule opens NeedHelpManagerDialog with Weather / site access preselected
    fireEvent.click(screen.getByTestId('unsafe-weather-help-button'));
    expect(await screen.findByRole('dialog', { name: 'Need help from Manager?' })).toBeTruthy();
    expect(screen.getByText('Weather / site access')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Tick PIC confirmation + enter measured on-site reason -> unlocks start button
    fireEvent.click(screen.getByTestId('unsafe-weather-override-checkbox'));
    expect(startBtn.disabled).toBe(true);

    fireEvent.change(screen.getByTestId('unsafe-weather-override-reason'), {
      target: { value: 'Handheld anemometer 5.4 m/s on site' },
    });
    expect(startBtn.disabled).toBe(false);

    fireEvent.click(startBtn);
    await waitFor(() => {
      expect(mocks.start).toHaveBeenCalledTimes(1);
    });
    expect(mocks.start).toHaveBeenCalledWith(
      'inspection-1',
      expect.objectContaining({
        preFlightChecklistNote: expect.stringContaining(
          '[PIC Weather Override: Handheld anemometer 5.4 m/s on site]',
        ),
        preFlightConditions: expect.objectContaining({
          suitabilityVerdict: 'UNSAFE',
        }),
      }),
    );
  });

  it('shows non-zero photo/video requirements on Step 3 and hides zero or empty quotas', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'IN_PROGRESS',
      inspectionItems: [
        'Mố cầu & Trụ đỡ (Abutments & Piers)',
        'Dầm chính & Dầm biên (Girders & Beams)',
        'Khe co giãn & Khớp nối (Expansion Joints)',
        'Hệ cáp văng / Cáp treo (Stay Cables)',
      ],
      itemEvidenceProgress: [
        {
          itemLabel: 'Mố cầu & Trụ đỡ (Abutments & Piers)',
          minPhotos: 4,
          minVideos: 1,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: false,
        },
        {
          itemLabel: 'Dầm chính & Dầm biên (Girders & Beams)',
          minPhotos: 2,
          minVideos: 0,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: false,
        },
        {
          itemLabel: 'Khe co giãn & Khớp nối (Expansion Joints)',
          minPhotos: 0,
          minVideos: 1,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: false,
        },
        {
          itemLabel: 'Hệ cáp văng / Cáp treo (Stay Cables)',
          minPhotos: 0,
          minVideos: 0,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: true,
        },
      ],
    });
    mocks.list.mockResolvedValue([SESSION]);

    renderWithClient('flight');

    expect(await screen.findByText('Bridge Abutments & Piers')).toBeTruthy();
    expect(screen.getByText('Required: 4 photos · 1 video')).toBeTruthy();
    expect(screen.getByText('Required: 2 photos')).toBeTruthy();
    expect(screen.getByText('Required: 1 video')).toBeTruthy();
    expect(screen.queryByText(/0 photos/i)).toBeNull();
    expect(screen.queryByText(/0 videos/i)).toBeNull();
  });

  it('shows non-zero photo/video requirements on Step 4 post-flight interactive and verified views', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'IN_PROGRESS',
      flightPermitVerificationStatus: 'APPROVED',
      inspectionItems: [
        'Mố cầu & Trụ đỡ (Abutments & Piers)',
        'Dầm chính & Dầm biên (Girders & Beams)',
      ],
      itemEvidenceProgress: [
        {
          itemLabel: 'Mố cầu & Trụ đỡ (Abutments & Piers)',
          minPhotos: 4,
          minVideos: 1,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: false,
        },
        {
          itemLabel: 'Dầm chính & Dầm biên (Girders & Beams)',
          minPhotos: 0,
          minVideos: 0,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: true,
        },
      ],
    });
    mocks.list.mockResolvedValue([
      { ...SESSION, hasFlightReport: true, telemetrySource: 'IMPORTED_LOG_SRT' },
    ]);

    const { unmount } = render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/post-flight"
              element={<FieldSessionPage stage="post-flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Bridge Abutments & Piers')).toBeTruthy();
    expect(screen.getByText('Required: 4 photos · 1 video')).toBeTruthy();
    expect(screen.queryByText(/0 photos/i)).toBeNull();
    unmount();

    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'UNDER_REVIEW',
      flightPermitVerificationStatus: 'APPROVED',
      inspectionItems: ['Mố cầu & Trụ đỡ (Abutments & Piers)'],
      itemEvidenceProgress: [
        {
          itemLabel: 'Mố cầu & Trụ đỡ (Abutments & Piers)',
          minPhotos: 4,
          minVideos: 1,
          uploadedPhotos: 4,
          uploadedVideos: 1,
          met: true,
        },
      ],
    });
    mocks.listVersions.mockResolvedValue([{ id: 'version-1', status: 'SUBMITTED' }]);
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        outcomeNotes:
          '[✓] Aircraft landed cleanly & propulsion/power completely disarmed · [✓] Inspected: Mố cầu & Trụ đỡ (Abutments & Piers)',
      },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/post-flight']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/post-flight"
              element={<FieldSessionPage stage="post-flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Post-flight & Inspection Items verified')).toBeTruthy();
    expect(screen.getByText('Bridge Abutments & Piers')).toBeTruthy();
    expect(screen.getByText('Required: 4 photos · 1 video')).toBeTruthy();
  });

  it('keeps follow-up session trigger only in Step 2 header and leaves Step 3 bottom bar focused on Post-flight and Evidence', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'FIELD_COMPLETED',
      flightPermitVerificationStatus: 'APPROVED',
      plannedStartAt: futureUtcIso(1, 1, 0),
      plannedEndAt: futureUtcIso(7, 23, 0),
    });
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        outcomeNotes: 'Day 1 bridge span captured.',
      },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/pre-flight']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/pre-flight"
              element={<FieldSessionPage stage="pre-flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('button', { name: 'Start follow-up session' })).toBeTruthy();

    cleanup();
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/field-session']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/field-session"
              element={<FieldSessionPage stage="flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Flight operations complete')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /New day|follow-up session/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'Pre-flight Check' }).getAttribute('href')).toContain(
      '/pre-flight',
    );
    expect(
      screen.getByRole('link', { name: 'Edit Post-flight & Items' }).getAttribute('href'),
    ).toContain('/post-flight');
    expect(
      screen.getByRole('link', { name: 'Continue to evidence' }).getAttribute('href'),
    ).toContain('/evidence');
  });

  it('routes Step 3 primary action to Defect Verification for completed RE_INSPECTION and switches Post-flight button to View when locked', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.getById.mockResolvedValue({
      ...INSPECTION,
      status: 'FIELD_COMPLETED',
      inspectionType: 'RE_INSPECTION',
      flightPermitVerificationStatus: 'APPROVED',
    });
    mocks.list.mockResolvedValue([
      {
        ...SESSION,
        status: 'FIELD_COMPLETED',
        endedAt: '2026-10-20T03:00:00Z',
        hasFlightReport: true,
        outcomeNotes: 'Re-inspection flight completed.',
      },
    ]);

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/field-session']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/field-session"
              element={<FieldSessionPage stage="flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Flight operations complete')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Edit Post-flight & Items' }).getAttribute('href'),
    ).toContain('/post-flight');
    expect(
      screen.getByRole('link', { name: 'Continue to Defect Verification' }).getAttribute('href'),
    ).toContain('/findings');
    expect(screen.queryByRole('link', { name: 'Continue to evidence' })).toBeNull();

    cleanup();
    mocks.listVersions.mockResolvedValue([{ id: 'version-1', status: 'SUBMITTED' }]);
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/operations/inspections/inspection-1/field-session']}>
          <Routes>
            <Route
              path="/operations/inspections/:inspectionId/field-session"
              element={<FieldSessionPage stage="flight" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('link', { name: 'View Post-flight & Items' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Edit Post-flight & Items' })).toBeNull();
  });
});
