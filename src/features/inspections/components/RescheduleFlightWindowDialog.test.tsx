import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PartnerCandidate } from '@/features/contracts/api/contractApi';
import type { InspectionDetail, InspectionScheduleAvailability } from '../api/inspectionApi';
import { RescheduleFlightWindowDialog } from './RescheduleFlightWindowDialog';

const mocks = vi.hoisted(() => ({
  availabilityData: undefined as InspectionScheduleAvailability | undefined,
  candidatesData: [] as PartnerCandidate[],
  candidateWindows: [] as Array<{ plannedStartAt: string; plannedEndAt: string } | undefined>,
  mutate: vi.fn(),
}));

vi.mock('@/features/contracts/hooks/useContracts', () => ({
  usePartnerCapabilities: () => ({ data: [], isPending: false }),
}));

vi.mock('@/features/admin/api/inspectorProfileApi', () => ({
  inspectorProfileApi: {
    get: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('@/features/admin/api/platformUserApi', () => ({
  platformUserApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/features/admin/api/mf1ReviewApi', () => ({
  mf1ReviewApi: {
    droneHistory: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../hooks/useInspections', () => ({
  useScheduleAvailability: () => ({
    data: mocks.availabilityData,
    isLoading: false,
    isError: false,
    error: null,
  }),
  useReassignCandidates: (
    _id: string | null,
    enabled = false,
    window?: { plannedStartAt: string; plannedEndAt: string },
  ) => {
    if (enabled) {
      mocks.candidateWindows.push(window);
    }
    return {
      data: mocks.candidatesData,
      isLoading: false,
      isError: false,
      error: null,
    };
  },
  useUpdateInspectionDispatch: () => ({
    mutate: mocks.mutate,
    isPending: false,
    isError: false,
    error: null,
  }),
}));

function wrapper({ children }: PropsWithChildren) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
}

function futureDayAt(daysAhead: number, hour: number, minute = 0): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead, hour, minute, 0, 0);
}

function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

describe('RescheduleFlightWindowDialog', () => {
  const baseInspection: InspectionDetail = {
    id: 'insp-1',
    ownerCustomerId: 'cust-1',
    assetId: 'asset-1',
    assetName: 'Highlands Coffee',
    inspectorId: 'ins-1',
    inspectorName: 'Pham Van Bay',
    droneId: 'drone-1',
    droneModel: 'DJI Air 3',
    droneSerialNumber: 'SN-01',
    flightPermitFileKey: null,
    flightPermitFileName: null,
    flightPermitUploadedAt: null,
    inspectionItems: [],
    plannedStartAt: futureDayAt(2, 9, 0).toISOString(),
    plannedEndAt: futureDayAt(2, 11, 0).toISOString(),
    status: 'SCHEDULED',
    reassignmentRequired: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.candidateWindows = [];
    mocks.candidatesData = [
      {
        inspectorId: 'ins-2',
        droneId: 'drone-2',
        inspectorName: 'Do Thi Phi Cong',
        inspectorAvatarUrl: null,
        droneSerialNumber: 'SN-02',
        droneModel: 'DJI Mavic 3 Thermal',
        droneHasImage: false,
        droneFeatureCodes: [],
        eligibility: 'PASS',
        capabilityFit: 'MATCH',
        droneMaxAltitudeMeters: 500,
        structureHeightMeters: 50,
        footprintAreaSquareMeters: 400,
        hardGates: [],
        capabilityChecks: [],
        disclaimer: '',
        declineCount: 0,
        noShowCount: 0,
        abortCount: 0,
      },
    ];
    mocks.availabilityData = {
      inspectionId: 'insp-1',
      currentInspectorId: 'ins-1',
      currentInspectorName: 'Pham Van Bay',
      currentDroneId: 'drone-1',
      currentDroneLabel: 'DJI Air 3 · SN-01',
      rangeFrom: futureDayAt(-1, 0, 0).toISOString(),
      rangeTo: futureDayAt(30, 23, 59).toISOString(),
      inspectors: [
        {
          inspectorId: 'ins-1',
          fullName: 'Pham Van Bay',
          avatarUrl: null,
          current: true,
          pilotLicenseExpiresAt: futureDayAt(180, 0, 0).toISOString(),
          busySlots: [
            {
              inspectionId: 'insp-busy',
              inspectorId: 'ins-1',
              droneId: 'drone-1',
              startAt: futureDayAt(2, 9, 0).toISOString(),
              endAt: futureDayAt(2, 11, 0).toISOString(),
              assetName: 'Cau Thu Thiem',
              status: 'SCHEDULED',
              source: 'INSPECTION',
            },
          ],
        },
        {
          inspectorId: 'ins-2',
          fullName: 'Do Thi Phi Cong',
          avatarUrl: null,
          current: false,
          pilotLicenseExpiresAt: futureDayAt(180, 0, 0).toISOString(),
          busySlots: [
            {
              inspectionId: 'insp-other',
              inspectorId: 'ins-2',
              droneId: 'drone-2',
              startAt: futureDayAt(3, 13, 0).toISOString(),
              endAt: futureDayAt(3, 15, 0).toISOString(),
              assetName: 'Bitexco Tower',
              status: 'SCHEDULED',
              source: 'INSPECTION',
            },
          ],
        },
      ],
      currentDroneBusySlots: [],
    };
  });

  afterEach(() => {
    cleanup();
  });

  it('detects conflicts, supports 2-click hour picking on the same day, and submits selected range', () => {
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={baseInspection}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByRole('dialog', { name: 'Reschedule & Reassign' })).toBeTruthy();
    expect(screen.getByText('Pham Van Bay')).toBeTruthy();
    expect(screen.queryByText(/Do Thi Phi Cong/)).toBeNull();
    expect(screen.getByText(/Schedule conflict:.*Cau Thu Thiem/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Save schedule' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // 1st click 11:00 (Start hour), 2nd click 14:00 (exact End hour -> 11:00–14:00)
    fireEvent.click(screen.getByRole('button', { name: '11:00' }));
    fireEvent.click(screen.getByRole('button', { name: '14:00' }));

    expect(screen.queryByText(/Schedule conflict:/)).toBeNull();
    expect(screen.getByText('Available')).toBeTruthy();
    const saveBtn = screen.getByRole('button', { name: 'Save schedule' }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);

    fireEvent.click(saveBtn);
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    const [payload] = mocks.mutate.mock.calls[0]!;
    expect(payload).toEqual({
      plannedStartAt: futureDayAt(2, 11, 0).toISOString(),
      plannedEndAt: futureDayAt(2, 14, 0).toISOString(),
    });
  });

  it('supports 1-click Start date and 1-click End date on the calendar plus free arbitrary time inputs', () => {
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={baseInspection}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    const startDay = futureDayAt(4, 0, 0);
    const endDay = futureDayAt(6, 0, 0);
    fireEvent.click(screen.getByRole('button', { name: toDateKey(startDay) }));
    fireEvent.click(screen.getByRole('button', { name: toDateKey(endDay) }));

    fireEvent.change(screen.getByLabelText(/Start time/), { target: { value: '05:15' } });
    fireEvent.change(screen.getByLabelText(/End time/), { target: { value: '17:45' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
    expect(mocks.mutate).toHaveBeenCalledWith(
      {
        plannedStartAt: futureDayAt(4, 5, 15).toISOString(),
        plannedEndAt: futureDayAt(6, 17, 45).toISOString(),
      },
      expect.anything(),
    );
  });

  it('sets exact 1-click Start and End hours without resetting multi-day A->B dates', () => {
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={baseInspection}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    const startDay = futureDayAt(4, 0, 0);
    const endDay = futureDayAt(6, 0, 0);
    const startKey = toDateKey(startDay);
    const endKey = toDateKey(endDay);

    fireEvent.click(screen.getByRole('button', { name: startKey }));
    fireEvent.click(screen.getByRole('button', { name: endKey }));

    // 1st click sets exact Start time 08:00 on day A without resetting End date
    fireEvent.click(screen.getByRole('button', { name: '08:00' }));
    expect((screen.getByLabelText(/Start date/) as HTMLInputElement).value).toBe(startKey);
    expect((screen.getByLabelText(/End date/) as HTMLInputElement).value).toBe(endKey);

    // 2nd click sets exact End time 17:00 on day B without resetting Start date
    fireEvent.click(screen.getByRole('button', { name: '17:00' }));
    expect((screen.getByLabelText(/Start date/) as HTMLInputElement).value).toBe(startKey);
    expect((screen.getByLabelText(/End date/) as HTMLInputElement).value).toBe(endKey);

    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
    expect(mocks.mutate).toHaveBeenCalledWith(
      {
        plannedStartAt: futureDayAt(4, 8, 0).toISOString(),
        plannedEndAt: futureDayAt(6, 17, 0).toISOString(),
      },
      expect.anything(),
    );
  });

  it('also supports Day A -> Start hour -> Day B -> End hour flow seamlessly', () => {
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={baseInspection}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    const startKey = toDateKey(futureDayAt(4, 0, 0));
    const endKey = toDateKey(futureDayAt(6, 0, 0));

    fireEvent.click(screen.getByRole('button', { name: startKey }));
    fireEvent.click(screen.getByRole('button', { name: '08:00' }));
    fireEvent.click(screen.getByRole('button', { name: endKey }));
    fireEvent.click(screen.getByRole('button', { name: '17:00' }));

    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
    expect(mocks.mutate).toHaveBeenCalledWith(
      {
        plannedStartAt: futureDayAt(4, 8, 0).toISOString(),
        plannedEndAt: futureDayAt(6, 17, 0).toISOString(),
      },
      expect.anything(),
    );
  });

  it('shows only the assigned inspector and drone busy slots without other crew', () => {
    mocks.availabilityData!.currentDroneBusySlots = [
      {
        inspectionId: 'insp-drone',
        inspectorId: 'ins-other',
        droneId: 'drone-1',
        startAt: futureDayAt(3, 13, 0).toISOString(),
        endAt: futureDayAt(3, 15, 0).toISOString(),
        assetName: 'Bitexco Tower',
        status: 'SCHEDULED',
        source: 'INSPECTION',
      },
    ];

    render(
      <RescheduleFlightWindowDialog
        open
        inspection={baseInspection}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByText('Pham Van Bay')).toBeTruthy();
    expect(screen.queryByText(/Do Thi Phi Cong/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: toDateKey(futureDayAt(3, 9, 0)) }));

    expect(screen.getByText(/13:00–15:00 · Bitexco Tower/)).toBeTruthy();
  });

  it('picks a new future window then changes crew in one dialog and submits atomically', () => {
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={baseInspection}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    const startKey = toDateKey(futureDayAt(4, 0, 0));
    const endKey = toDateKey(futureDayAt(6, 0, 0));

    fireEvent.click(screen.getByRole('button', { name: startKey }));
    fireEvent.click(screen.getByRole('button', { name: endKey }));
    fireEvent.click(screen.getByRole('button', { name: '08:00' }));
    fireEvent.click(screen.getByRole('button', { name: '17:00' }));

    fireEvent.click(screen.getByRole('button', { name: 'Change crew' }));

    expect(mocks.candidateWindows.at(-1)).toEqual({
      plannedStartAt: futureDayAt(4, 8, 0).toISOString(),
      plannedEndAt: futureDayAt(6, 17, 0).toISOString(),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(mocks.mutate).toHaveBeenCalledWith(
      {
        plannedStartAt: futureDayAt(4, 8, 0).toISOString(),
        plannedEndAt: futureDayAt(6, 17, 0).toISOString(),
        inspectorId: 'ins-2',
        droneId: 'drone-2',
      },
      expect.anything(),
    );
  });

  it('shows inspector and drone triggers that open detail dialogs on click, and Back returns from crew to schedule', () => {
    const onClose = vi.fn();
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={baseInspection}
        onClose={onClose}
      />,
      { wrapper },
    );

    fireEvent.click(screen.getByRole('button', { name: /Pham Van Bay/ }));
    expect(screen.getByRole('dialog', { name: /Pham Van Bay/ })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);

    fireEvent.click(screen.getByRole('button', { name: /DJI Air 3 · SN-01/ }));
    expect(screen.getByRole('dialog', { name: /DJI Air 3/ })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);

    fireEvent.click(screen.getByRole('button', { name: 'Change crew' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Change crew' })).toBeTruthy();
  });

  it('opens in schedule view first when reassignmentRequired is true and shows the decline reason before Change crew', () => {
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={{
          ...baseInspection,
          reassignmentRequired: true,
          declineReason: 'Battery under maintenance',
        }}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByRole('button', { name: 'Change crew' })).toBeTruthy();
    expect(screen.getByText(/Assigned inspector declined: Battery under maintenance/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Change crew' }));
    expect(screen.getByRole('button', { name: 'Edit schedule' })).toBeTruthy();
  });

  it('requires changing the window or choosing a crew before saving a declined inspection', () => {
    render(
      <RescheduleFlightWindowDialog
        open
        inspection={{
          ...baseInspection,
          reassignmentRequired: true,
          declineReason: 'Battery under maintenance',
        }}
        onClose={vi.fn()}
      />,
      { wrapper },
    );

    const saveScheduleBtn = screen.getByRole('button', { name: 'Save schedule' }) as HTMLButtonElement;
    expect(saveScheduleBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Change crew' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));

    const saveChangesBtn = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(saveChangesBtn.disabled).toBe(false);
  });
});
