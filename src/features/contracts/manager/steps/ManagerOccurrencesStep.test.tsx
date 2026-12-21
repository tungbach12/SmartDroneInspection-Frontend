import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useToastStore } from '@/shared/ui/Toast';
import type { ServiceRequest } from '../../api/contractApi';
import { ContractLifecycleStepper } from '../../shared/ContractLifecycleStepper';
import { ManagerOccurrencesStep } from './ManagerOccurrencesStep';

const assignRemainingMutateAsync = vi.fn().mockResolvedValue({ assigned: 1, failed: 0, errors: [] });
const unassignMutateAsync = vi.fn().mockResolvedValue({});
const evaluateMutateAsync = vi.fn().mockResolvedValue([
  {
    inspectorId: 'inspector-1',
    droneId: 'drone-1',
    inspectorName: 'Inspector One',
    inspectorAvatarUrl: null,
    droneModel: 'DJI M350',
    droneSerialNumber: 'SN-1',
    droneHasImage: false,
    eligibility: 'PASS',
    capabilityFit: 'MATCH',
  },
]);

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: 'en', formatNumber: (n: number) => String(n) }),
}));
vi.mock('../../hooks/useContracts', () => ({
  useAssignServiceOccurrence: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUnassignServiceOccurrence: () => ({ mutateAsync: unassignMutateAsync, isPending: false }),
  useAssignRemainingOccurrences: () => ({ mutateAsync: assignRemainingMutateAsync, isPending: false }),
  useCancelServiceOccurrence: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useEvaluatePartnerCandidates: () => ({ mutateAsync: evaluateMutateAsync, isPending: false }),
  usePartnerInspectors: () => ({ data: [], isPending: false }),
  usePartnerDrones: () => ({ data: [{ id: 'drone-1', inspectorOwnerId: 'inspector-1', model: 'DJI M350', serialNumber: 'SN-1' }], isPending: false }),
  usePartnerCapabilities: () => ({ data: [], isPending: false }),
}));
vi.mock('@/features/assets/hooks/useAssets', () => ({
  useAsset: () => ({
    data: {
      id: 'asset-1',
      latitude: 10.7789,
      longitude: 106.7082,
      structureHeightMeters: 45,
    },
    isPending: false,
  }),
}));
vi.mock('@/shared/ui/AuthenticatedImage', () => ({
  AuthenticatedImage: () => null,
}));
vi.mock('../../shared/ContractFileBanner', () => ({
  ContractFileBanner: () => null,
}));
vi.mock('../components/OccurrenceFinanceDrawer', () => ({
  OccurrenceFinanceDrawer: () => null,
}));
vi.mock('../../components/PartnerCandidateResults', () => ({
  PartnerCandidateResults: ({
    onSelectPair,
  }: {
    onSelectPair: (candidate: { inspectorId: string; droneId: string }) => void;
  }) => (
    <button onClick={() => onSelectPair({ inspectorId: 'inspector-1', droneId: 'drone-1' })}>
      Select mock partner pair
    </button>
  ),
  isSelectablePartnerCandidate: () => true,
  getInspectorInitials: () => 'P',
}));

function assignedRequest(): ServiceRequest {
  return {
    id: 'req-1',
    ownerCustomerId: 'org-1',
    assetId: 'asset-1',
    description: 'Bridge survey',
    requestedFrom: '2026-12-01',
    requestedUntil: '2026-12-01',
    timezone: 'Asia/Ho_Chi_Minh',
    windowStart: '08:00',
    windowEnd: '17:00',
    requestType: 'ONE_TIME',
    recurrenceUnit: null,
    recurrenceInterval: null,
    occurrenceCount: null,
    recurrenceEndDate: null,
    status: 'ASSIGNED',
    acceptedQuoteId: 'quote-1',
    acceptedAt: '2026-11-20T00:00:00Z',
    acceptedByUserId: 'customer-1',
    acceptedTermsSnapshot: {},
    contractFileName: 'signed-contract.pdf',
    contractContentType: 'application/pdf',
    contractSizeBytes: 1024,
    contractUploadedAt: '2026-11-20T00:00:00Z',
    createdAt: '2026-11-19T00:00:00Z',
    currentQuote: null,
    assignedManagerId: 'manager-1',
    managerAssignedAt: '2026-11-19T00:00:00Z',
    managerAssignedByUserId: 'manager-1',
    serviceManager: null,
    occurrences: [
      {
        id: 'occ-1',
        occurrenceIndex: 1,
        plannedStartAt: '2026-12-01T01:00:00Z',
        plannedEndAt: '2026-12-01T03:00:00Z',
        status: 'ASSIGNED',
        inspectorId: 'inspector-1',
        droneId: 'drone-1',
        inspectionId: 'inspection-1',
        assignedAt: '2026-11-20T00:00:00Z',
        invoice: {
          totalPrice: 11000000,
          commissionRate: 15,
          reportAcceptedAt: null,
        },
        payment: {
          status: 'PENDING',
          gatewayOrderCode: null,
          method: null,
          reference: null,
          confirmedAt: null,
        },
        payout: {
          inspectorId: 'inspector-1',
          status: 'PENDING',
          reference: null,
          recordedAt: null,
        },
      },
    ],
    messages: [],
    sourceInspectionId: null,
    canClaim: false,
  } as unknown as ServiceRequest;
}

function renderOccurrencesStep(req: ServiceRequest) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ManagerOccurrencesStep request={req} onChanged={vi.fn()} onError={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ManagerOccurrencesStep', () => {
  afterEach(() => {
    cleanup();
    assignRemainingMutateAsync.mockClear();
    unassignMutateAsync.mockClear();
    evaluateMutateAsync.mockClear();
    useToastStore.setState({ open: false, message: '', severity: 'success' });
  });

  it('opens the inspection review at step 1 (field audit), not step 2', () => {
    renderOccurrencesStep(assignedRequest());

    const link = screen.getByRole('link', { name: 'Open review' });
    expect(link.getAttribute('href')).toBe('/manager/inspections/inspection-1/audit');
  });

  it('tucks Cancel flight inside More flight actions without a bulky footer or airspace banner', () => {
    const req = assignedRequest();
    req.occurrences[0] = {
      ...req.occurrences[0]!,
      assignmentStatus: 'PENDING_ACCEPTANCE',
      acceptanceDeadlineAt: '2026-12-14T12:20:52Z',
    };
    renderOccurrencesStep(req);

    expect(screen.queryByText(/Restricted airspace:/i)).toBeNull();
    expect(screen.queryByText(/max ceiling|120\s*m/i)).toBeNull();
    expect(screen.queryByText(/Waiting for the Inspector to confirm/i)).toBeNull();
    expect(screen.getByText(/Confirm by:/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel flight' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'More flight actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cancel flight' }));
    expect(screen.getByText('Cancel scheduled flight?')).toBeTruthy();
  });

  it('renders Cancelled status and locks assignment and cancel controls on cancelled occurrences', () => {
    const req = assignedRequest();
    req.status = 'CONTRACT_SIGNED';
    req.occurrences[0] = {
      ...req.occurrences[0]!,
      status: 'CANCELLED',
    };
    renderOccurrencesStep(req);

    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getByText('This scheduled flight has been cancelled.')).toBeTruthy();
    expect(screen.queryByText('Unassigned')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Find eligible partners' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Assign occurrence' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel flight' })).toBeNull();
  });

  it('keeps schedule fields collapsed by default and opens locked-date time editing via Adjust schedule for ONE_TIME', () => {
    const req = assignedRequest();
    req.status = 'CONTRACT_SIGNED';
    req.occurrences[0] = {
      ...req.occurrences[0]!,
      status: 'PENDING_ASSIGNMENT',
      inspectorId: null,
      droneId: null,
      inspectionId: null,
    };
    renderOccurrencesStep(req);

    expect(screen.queryByLabelText('Start time')).toBeNull();
    expect(screen.queryByLabelText('Flight start')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Adjust schedule' }));

    const dateInput = screen.getByLabelText('Flight date') as HTMLInputElement;
    expect(dateInput.readOnly).toBe(true);
    expect(dateInput.value).toBe('2026-12-01');
    expect(screen.getByText(/Contract window: 08:00–17:00/)).toBeTruthy();

    const startTimeInput = screen.getByLabelText('Start time') as HTMLInputElement;
    fireEvent.change(startTimeInput, { target: { value: '09:00' } });
    expect(screen.getByText('Adjusted')).toBeTruthy();

    fireEvent.change(startTimeInput, { target: { value: '07:00' } });
    expect(screen.getByText(/Must stay within contracted hours \(08:00–17:00\)/)).toBeTruthy();
    const findBtn = screen.getByRole('button', { name: 'Find eligible partners' }) as HTMLButtonElement;
    expect(findBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByText('Adjusted')).toBeNull();
    expect(findBtn.disabled).toBe(false);
  });

  it('uses Flight by building wording on ONE_TIME multi-building requests while keeping Occurrence wording for RECURRING', () => {
    const oneTimeMulti = assignedRequest();
    oneTimeMulti.requestType = 'ONE_TIME';
    oneTimeMulti.occurrences = [
      {
        ...oneTimeMulti.occurrences[0]!,
        id: 'occ-b1',
        occurrenceIndex: 1,
        assetId: 'b1',
        assetCode: 'MALL-B',
        assetName: 'Commercial Mall B',
      },
      {
        ...oneTimeMulti.occurrences[0]!,
        id: 'occ-b2',
        occurrenceIndex: 2,
        assetId: 'b2',
        assetCode: 'TOWER-A',
        assetName: 'High-Rise Office A',
      },
      {
        ...oneTimeMulti.occurrences[0]!,
        id: 'occ-b3',
        occurrenceIndex: 3,
        assetId: 'b3',
        assetCode: 'WAREHOUSE-C',
        assetName: 'Logistics Hub C',
      },
    ];

    const firstView = renderOccurrencesStep(oneTimeMulti);
    expect(screen.getByText('Flights by building & assignment')).toBeTruthy();
    expect(screen.getByText('3 flights')).toBeTruthy();
    expect(screen.getByText('Flight 1')).toBeTruthy();
    expect(screen.getByText('Flight 2')).toBeTruthy();
    expect(screen.getByText('Flight 3')).toBeTruthy();
    expect(screen.queryByText('Occurrences and assignment')).toBeNull();
    expect(screen.queryByText('Occurrence 1')).toBeNull();
    firstView.unmount();

    const recurring = assignedRequest();
    recurring.requestType = 'RECURRING';
    recurring.occurrenceCount = 2;
    recurring.occurrences = [
      { ...recurring.occurrences[0]!, id: 'occ-r1', occurrenceIndex: 1 },
      { ...recurring.occurrences[0]!, id: 'occ-r2', occurrenceIndex: 2 },
    ];
    renderOccurrencesStep(recurring);
    expect(screen.getByText('Occurrences and assignment')).toBeTruthy();
    expect(screen.getByText('2 occurrences')).toBeTruthy();
    expect(screen.getByText('Occurrence 1')).toBeTruthy();
    expect(screen.getByText('Occurrence 2')).toBeTruthy();
  });

  it('hides Apply to remaining when remaining flights overlap in time and surfaces bulk failures inline', async () => {
    const overlappingMulti = assignedRequest();
    overlappingMulti.status = 'CONTRACT_SIGNED';
    overlappingMulti.occurrences = [
      {
        ...overlappingMulti.occurrences[0]!,
        id: 'occ-1',
        occurrenceIndex: 1,
        assetId: 'b1',
        assetCode: 'KCX-FAC-02',
        status: 'PENDING_ASSIGNMENT',
        inspectorId: null,
        droneId: null,
        inspectionId: null,
        plannedStartAt: '2026-12-30T01:00:00Z',
        plannedEndAt: '2026-12-30T03:00:00Z',
      },
      {
        ...overlappingMulti.occurrences[0]!,
        id: 'occ-2',
        occurrenceIndex: 2,
        assetId: 'b2',
        assetCode: 'AST-U3VLA',
        status: 'ASSIGNED',
        plannedStartAt: '2026-12-30T01:00:00Z',
        plannedEndAt: '2026-12-30T03:00:00Z',
      },
    ];

    const onError = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ManagerOccurrencesStep request={overlappingMulti} onChanged={vi.fn()} onError={onError} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('button', { name: /Apply to remaining/i })).toBeNull();
    expect(screen.queryByText(/Apply this team/i)).toBeNull();

    // Non-overlapping window unlocks Apply to remaining
    const nonOverlapping = {
      ...overlappingMulti,
      occurrences: [
        {
          ...overlappingMulti.occurrences[0]!,
          plannedStartAt: '2026-12-30T03:30:00Z',
          plannedEndAt: '2026-12-30T05:30:00Z',
        },
        overlappingMulti.occurrences[1]!,
      ],
    };
    rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ManagerOccurrencesStep request={nonOverlapping} onChanged={vi.fn()} onError={onError} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const applyBtn = screen.getByRole('button', { name: 'Apply to remaining (1)' });
    fireEvent.click(applyBtn);
    expect(screen.getByText('Apply Inspector & drone to remaining flights?')).toBeTruthy();

    assignRemainingMutateAsync.mockResolvedValueOnce({
      assigned: 0,
      failed: 1,
      errors: ['Selected Inspector or drone has another assigned contract occurrence during this window'],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply to remaining' }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByRole('alert').textContent).toContain('another assigned contract occurrence');
    expect(useToastStore.getState().open).toBe(true);
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('another assigned contract occurrence'));
  });

  it('marks candidate evaluation stale when another occurrence gets assigned and uses Assign inspector step label', async () => {
    const twoBuildings = assignedRequest();
    twoBuildings.status = 'CONTRACT_SIGNED';
    twoBuildings.occurrences = [
      {
        ...twoBuildings.occurrences[0]!,
        id: 'occ-1',
        occurrenceIndex: 1,
        status: 'PENDING_ASSIGNMENT',
        inspectorId: null,
        droneId: null,
        inspectionId: null,
      },
      {
        ...twoBuildings.occurrences[0]!,
        id: 'occ-2',
        occurrenceIndex: 2,
        status: 'PENDING_ASSIGNMENT',
        inspectorId: null,
        droneId: null,
        inspectionId: null,
      },
    ];

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ContractLifecycleStepper status="CONTRACT_SIGNED" role="MANAGER" hasOccurrences depositPaid />
          <ManagerOccurrencesStep request={twoBuildings} onChanged={vi.fn()} onError={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Assign inspector')).toBeTruthy();
    expect(screen.queryByText('Assign team')).toBeNull();

    const findBtns = screen.getAllByRole('button', { name: 'Find eligible partners' });
    fireEvent.click(findBtns[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Select mock partner pair' }));
    expect(screen.getByText('Eligible match')).toBeTruthy();

    const afterSiblingAssigned = {
      ...twoBuildings,
      occurrences: [
        twoBuildings.occurrences[0]!,
        {
          ...twoBuildings.occurrences[1]!,
          status: 'ASSIGNED' as const,
          inspectorId: 'inspector-1',
          droneId: 'drone-1',
          inspectionId: 'insp-2',
        },
      ],
    };
    rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ContractLifecycleStepper status="CONTRACT_SIGNED" role="MANAGER" hasOccurrences depositPaid />
          <ManagerOccurrencesStep request={afterSiblingAssigned} onChanged={vi.fn()} onError={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Re-check required')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Assign occurrence' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('allows cancelling assignment for unaccepted flights without exposing Reschedule or Change inspector & drone', async () => {
    const req = assignedRequest();
    req.occurrences[0] = {
      ...req.occurrences[0]!,
      assignmentStatus: 'PENDING_ACCEPTANCE',
    };
    const onChanged = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { unmount } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ManagerOccurrencesStep request={req} onChanged={onChanged} onError={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'More flight actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Reschedule time' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Change inspector & drone' })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cancel assignment' }));

    expect(screen.getByText('Cancel assignment for this flight?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel assignment' }));

    await waitFor(() => expect(unassignMutateAsync).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    unmount();

    // Declined flights let the manager cancel the assignment from the warning alert too.
    const declinedReq = assignedRequest();
    declinedReq.occurrences[0] = {
      ...declinedReq.occurrences[0]!,
      assignmentStatus: 'DECLINED',
      reassignmentRequired: true,
      declineReason: 'Equipment conflict',
    };
    const declinedView = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ManagerOccurrencesStep request={declinedReq} onChanged={onChanged} onError={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Assign another inspector' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel assignment' })).toBeTruthy();
    declinedView.unmount();

    // Accepted flights lock out Cancel assignment.
    const acceptedReq = assignedRequest();
    acceptedReq.occurrences[0] = {
      ...acceptedReq.occurrences[0]!,
      assignmentStatus: 'ACCEPTED',
    };
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ManagerOccurrencesStep request={acceptedReq} onChanged={onChanged} onError={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'More flight actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Cancel assignment' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Cancel flight' })).toBeTruthy();
  });

  it('enables Find eligible partners and multi-day datetime editing for a multi-day one-time occurrence', () => {
    const multiDay = assignedRequest();
    multiDay.status = 'CONTRACT_SIGNED';
    multiDay.requestedFrom = '2027-01-10';
    multiDay.requestedUntil = '2027-01-10';
    multiDay.timezone = 'Asia/Ho_Chi_Minh';
    multiDay.windowStart = '08:00';
    multiDay.windowEnd = '17:00';
    multiDay.currentQuote = {
      id: 'quote-multi',
      firstOccurrenceStartAt: '2027-01-10T01:00:00Z',
      firstOccurrenceEndAt: '2027-01-12T03:00:00Z',
      inspectorId: '',
      droneId: '',
      pricePerOccurrenceVnd: 5000000,
      pricePerOccurrenceUsd: 0,
      requiredDroneFeatureCodes: [],
      issuedByUserId: 'mgr-1',
      createdAt: '2026-12-21T00:00:00Z',
      updatedAt: '2026-12-21T00:00:00Z',
      updatedByUserId: 'mgr-1',
      rowVersion: 1,
    };
    multiDay.occurrences = [
      {
        ...multiDay.occurrences[0]!,
        id: 'occ-multi',
        status: 'PENDING_ASSIGNMENT',
        inspectorId: null,
        droneId: null,
        inspectionId: null,
        assignedAt: null,
        plannedStartAt: '2027-01-10T01:00:00Z',
        plannedEndAt: '2027-01-12T03:00:00Z',
      },
    ];

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ManagerOccurrencesStep request={multiDay} onChanged={vi.fn()} onError={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const findPartnersButton = screen.getByRole('button', {
      name: 'Find eligible partners',
    }) as HTMLButtonElement;
    expect(findPartnersButton.disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Adjust schedule' }));
    const startInput = screen.getByLabelText('Flight start') as HTMLInputElement;
    const endInput = screen.getByLabelText('Flight end') as HTMLInputElement;
    expect(startInput.value).toBe('2027-01-10T08:00');
    expect(endInput.value).toBe('2027-01-12T10:00');

    fireEvent.change(endInput, { target: { value: '2027-01-11T16:00' } });
    expect(endInput.value).toBe('2027-01-11T16:00');
    expect(findPartnersButton.disabled).toBe(false);
  });
});
