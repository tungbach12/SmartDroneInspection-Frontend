import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/store/authStore';
import InspectionDetailPage from './InspectionDetailPage';

const mocks = vi.hoisted(() => ({
  inspectionQuery: {
    data: { id: 'inspection-1', assetId: 'asset-1', status: 'IN_PROGRESS' } as any,
    isLoading: false,
    isError: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  versionsQuery: {
    data: [] as { id: string; status: string }[] | undefined,
    isLoading: false,
    isError: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  workflowQuery: {
    data: {
      status: 'IN_PROGRESS',
      findingsConfirmedAt: null,
    } as {
      status: string;
      findingsConfirmedAt: string | null;
      flightPermitVerificationStatus?: string | null;
    },
    isLoading: false,
    isError: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  evidenceQuery: { data: [] as unknown[], isLoading: false, isError: false, error: null as Error | null, refetch: vi.fn() },
  findingsQuery: { data: [] as unknown[], isLoading: false, isError: false, error: null as Error | null, refetch: vi.fn() },
  sessionsQuery: { data: [] as any[], isLoading: false, isError: false },
  paymentStatusQuery: {
    data: undefined as
      | { reportAccepted?: boolean; paid?: boolean; paymentStatus?: string; payoutStatus?: string }
      | undefined,
    isLoading: false,
    isError: false,
  },
  postPartnerMessage: vi.fn(),
}));

vi.mock('../hooks/useInspections', () => ({
  useInspection: () => mocks.inspectionQuery,
  useInspectionWorkflowState: () => mocks.workflowQuery,
  useInspectionEvidence: () => mocks.evidenceQuery,
  useInspectionFindings: () => mocks.findingsQuery,
  useReportVersions: () => mocks.versionsQuery,
  useFieldSessions: () => mocks.sessionsQuery,
  useReportPaymentStatus: () => mocks.paymentStatusQuery,
  useAcceptInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useDeclineInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useRescheduleInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useUpdateInspectionDispatch: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useCancelInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useForceAbortFieldSession: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useReassignInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useReassignCandidates: () => ({ data: [], isLoading: false, isError: false, error: null }),
  useScheduleAvailability: () => ({ data: undefined, isLoading: false, isError: false, error: null }),
}));

vi.mock('@/features/admin/api/inspectorProfileApi', () => ({
  inspectorProfileApi: {
    get: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('@/features/admin/api/platformUserApi', () => ({
  platformUserApi: {
    list: vi.fn().mockResolvedValue([
      {
        id: 'cust-12345678',
        fullName: 'Saigon Bridge Corp',
        email: 'ops@saigonbridge.vn',
        roles: ['CUSTOMER'],
      },
      {
        id: 'insp-12345678',
        fullName: 'Tran Van Inspector',
        email: 'inspector@smartdrone.vn',
        roles: ['INSPECTOR'],
      },
    ]),
  },
}));

vi.mock('@/features/contracts/api/contractApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/contracts/api/contractApi')>();
  return {
    ...actual,
    partnerChatApi: {
      ...actual.partnerChatApi,
      postMessage: mocks.postPartnerMessage,
    },
  };
});

const navigateMock = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => {
      const navigate = actual.useNavigate();
      return (...args: Parameters<typeof navigate>) => {
        navigateMock(...args);
        return navigate(...args);
      };
    },
    useParams: () => ({ inspectionId: 'inspection-1' }),
  };
});

function InspectionStageTestOutlet() {
  const { onReportDirtyChange } = useOutletContext<{
    onReportDirtyChange: (dirty: boolean) => void;
  }>();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <>
      <output data-testid="current-path">{location.pathname}</output>
      <button onClick={() => onReportDirtyChange(true)}>Mark report dirty</button>
      <button onClick={() => navigate('/operations/inspections/inspection-1/evidence')}>
        Navigate to evidence
      </button>
      <button onClick={() => navigate(-1)}>Browser back</button>
    </>
  );
}

function renderInspectionPage({ route = '/operations/inspections/inspection-1/field-session', initialEntries }: {
  route?: string;
  initialEntries?: Array<string | { pathname: string; state?: unknown }>;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        path: '/:portal/inspections/:inspectionId',
        element: <InspectionDetailPage />,
        children: [
          { index: true, element: <InspectionStageTestOutlet /> },
          { path: '*', element: <InspectionStageTestOutlet /> },
        ],
      },
      {
        path: '/operations/messages',
        element: <output data-testid="messages-page" />,
      },
      {
        path: '/operations/inspections',
        element: <output data-testid="inspections-page" />,
      },
    ],
    { initialEntries: initialEntries ?? [route] },
  );
  return {
    ...render(<RouterProvider router={router} />, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    }),
    router,
  };
}

function signInAs(role: 'INSPECTOR' | 'CUSTOMER' | 'MANAGER' | 'ADMIN') {
  useAuthStore.getState().setSession({
    accessToken: 'test-token',
    user: {
      id: role === 'CUSTOMER' ? 'org-admin-1' : 'inspector-1',
      email: 'user@example.test',
      fullName: role === 'CUSTOMER' ? 'Organization Manager' : 'Inspector',
      roles: [role],
    },
  });
}

beforeEach(() => {
  navigateMock.mockClear();
  signInAs('INSPECTOR');
  mocks.versionsQuery = {
    data: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  };
  mocks.workflowQuery = {
    data: { status: 'IN_PROGRESS', findingsConfirmedAt: null },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  };
  mocks.evidenceQuery = { data: [], isLoading: false, isError: false, error: null, refetch: vi.fn() };
  mocks.findingsQuery = { data: [], isLoading: false, isError: false, error: null, refetch: vi.fn() };
  mocks.paymentStatusQuery = { data: undefined, isLoading: false, isError: false };
  mocks.sessionsQuery = { data: [], isLoading: false, isError: false };
});

afterEach(() => {
  cleanup();
  useAuthStore.getState().clearSession();
});

describe('InspectionDetailPage', () => {
  it('names the inspection it is showing', () => {
    renderInspectionPage();

    expect(screen.getAllByText(/inspection-1/).length).toBeGreaterThan(0);
  });

  it('offers a way back to the list', () => {
    renderInspectionPage();

    const back = screen.getByRole('link', { name: /inspections/i });
    expect(back.getAttribute('href')).toBe('/operations/inspections');
  });

  it('preserves Waiting status on a blocked step when navigated to directly', () => {
    renderInspectionPage({ route: '/operations/inspections/inspection-1/evidence' });

    const navigation = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(navigation.querySelector('a[aria-label*="Field Evidence: Waiting"]')).toBeTruthy();
  });

  it('renders a Platform Manager review workspace on manager portal with 4 review stages and returns to the review queue', () => {
    signInAs('MANAGER');
    renderInspectionPage({ route: '/manager/inspections/inspection-1/review' });

    expect(screen.getByRole('heading', { name: 'Inspection review' })).toBeTruthy();
    const managerNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(managerNav.querySelector('a[aria-label*="Field & Evidence Audit"]')).toBeTruthy();
    expect(managerNav.querySelector('a[aria-label*="Report Decision"]')).toBeTruthy();
    expect(managerNav.querySelector('a[aria-label*="Inspector Payout"]')).toBeTruthy();
    expect(managerNav.querySelector('a[aria-label*="Customer Settlement"]')).toBeTruthy();
    const backToQueue = screen.getByRole('link', { name: 'Inspections' });
    expect(backToQueue.getAttribute('href')).toBe('/manager/inspections');
  });

  it('shows asset, drone, customer, and inspector names cleanly and opens full stakeholder dialogs on click without redundant Overview toggle', async () => {
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Nhat Tan',
        droneModel: 'DJI Matrice 350 RTK',
        droneSerialNumber: '1581F4B0C2301009',
        ownerCustomerId: 'cust-12345678',
        inspectorId: 'insp-12345678',
        inspectorName: 'Tran Van Inspector',
        plannedStartAt: '2026-11-15T13:14:00Z',
        status: 'FIELD_COMPLETED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.versionsQuery = {
      data: [
        {
          id: 'v-1',
          status: 'SUBMITTED',
          reportContext: { organizationName: 'Saigon Bridge Corp' },
        } as any,
      ],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    signInAs('MANAGER');
    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    expect(screen.getByText('DJI Matrice 350 RTK')).toBeTruthy();
    expect(screen.getByText(/^Customer$/i)).toBeTruthy();
    expect(await screen.findByText('Saigon Bridge Corp')).toBeTruthy();
    expect(screen.getByText(/^Inspector$/i)).toBeTruthy();
    expect(screen.getByText('Tran Van Inspector')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();
    expect(screen.queryByText(/^Manager$/i)).toBeNull();
    expect(screen.queryByText(/ops@saigonbridge\.vn/)).toBeNull();
    expect(screen.queryByText(/inspector@smartdrone\.vn/)).toBeNull();
    expect(screen.queryByText(/Planned Start/i)).toBeNull();
    expect(screen.queryByText('Field Completed')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Tran Van Inspector/i }));
    expect((await screen.findAllByText(/inspector@smartdrone\.vn/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Pilot License & Equipment Qualification/i)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /Saigon Bridge Corp/i }));
    expect((await screen.findAllByText(/ops@saigonbridge\.vn/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Inspected Asset & Mission Summary/i)).toBeTruthy();
  });

  it('shows Asset, Drone, Customer, Manager and Schedule cleanly for INSPECTOR and hides self Inspector name', () => {
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Nhat Tan',
        droneModel: 'DJI Matrice 350 RTK',
        droneSerialNumber: '1581F4B0C2301009',
        ownerCustomerId: 'cust-12345678',
        ownerCustomerName: 'Saigon Bridge Corp',
        inspectorId: 'insp-12345678',
        inspectorName: 'Tran Van Inspector',
        managerName: 'Manager 2',
        plannedStartAt: '2026-11-15T13:14:00Z',
        plannedEndAt: '2026-11-15T14:44:00Z',
        status: 'IN_PROGRESS',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    signInAs('INSPECTOR');
    renderInspectionPage({ route: '/operations/inspections/inspection-1/field-session' });

    expect(screen.getByText('DJI Matrice 350 RTK')).toBeTruthy();
    expect(screen.getByText('Saigon Bridge Corp')).toBeTruthy();
    expect(screen.getByText('Manager 2')).toBeTruthy();
    expect(screen.getByText(/^Schedule$/i)).toBeTruthy();
    const expectedStart = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(
      new Date('2026-11-15T13:14:00Z'),
    );
    const expectedEnd = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(
      new Date('2026-11-15T14:44:00Z'),
    );
    expect(screen.getByText(`${expectedStart} – ${expectedEnd}`)).toBeTruthy();
    expect(screen.queryByText('Tran Van Inspector')).toBeNull();
    expect(screen.queryByText(/Confirmed findings/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /View asset details/i }));
    expect(screen.getByText(/1581F4B0C2301009/)).toBeTruthy();
  });

  it('shows map, coordinates, airspace, permit summary, and contacts in context dialogs without duplicated Overview', async () => {
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Ba Son',
        locationText: 'District 1, HCMC',
        assetLatitude: 10.7805,
        assetLongitude: 106.7108,
        assetBoundaryPolygon: [
          { latitude: 10.7801, longitude: 106.7104 },
          { latitude: 10.7809, longitude: 106.7104 },
          { latitude: 10.7809, longitude: 106.7112 },
          { latitude: 10.7801, longitude: 106.7112 },
        ],
        droneModel: 'DJI Mavic 3 Enterprise',
        droneSerialNumber: 'DJI-M3E-001',
        droneServiceability: 'ACTIVE',
        ownerCustomerId: 'cust-12345678',
        ownerCustomerName: 'Saigon Infra Co',
        ownerCustomerEmail: 'ops@saigoninfra.vn',
        ownerCustomerPhone: '0901234567',
        managerName: 'Tran Minh Quan Ly',
        managerEmail: 'manager@smartdrone.vn',
        managerPhone: '0907654321',
        flightPermitNumber: '184/GP-TC',
        flightPermitMaxAltitudeM: 120,
        flightPermitVerificationStatus: 'APPROVED',
        plannedStartAt: '2026-11-18T06:47:00Z',
        inspectionItems: ['Tru cau P1', 'Dam chinh'],
        status: 'SCHEDULED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    signInAs('INSPECTOR');
    renderInspectionPage({ route: '/operations/inspections/inspection-1/field-session' });

    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();
    expect(screen.queryByTestId('asset-detail-dialog-map')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /View asset details/i }));

    expect(screen.getByTestId('asset-detail-dialog-map')).toBeTruthy();
    expect(screen.getByTestId('asset-boundary-polygon')).toBeTruthy();
    expect(screen.getByText('10.780500, 106.710800')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open in Google Maps/i }).getAttribute('href')).toContain(
      '10.7805,106.7108',
    );
    expect(screen.getByText(/184\/GP-TC/)).toBeTruthy();
    expect(screen.getByText(/120m/)).toBeTruthy();
    expect(screen.queryByText(/Target checkpoints/i)).toBeNull();
    expect(screen.queryByText(/Confirmed findings/i)).toBeNull();

    const assetCloseBtn = screen.getAllByRole('button', { name: 'Close' })[0];
    if (!assetCloseBtn) throw new Error('Expected asset close button');
    fireEvent.click(assetCloseBtn);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /Saigon Infra Co/i }));
    expect(screen.getByText('0901234567')).toBeTruthy();
    expect(screen.getByText('ops@saigoninfra.vn')).toBeTruthy();

    const customerCloseBtn = screen.getAllByRole('button', { name: 'Close' })[0];
    if (!customerCloseBtn) throw new Error('Expected customer close button');
    fireEvent.click(customerCloseBtn);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /Tran Minh Quan Ly/i }));
    expect(screen.getByText('0907654321')).toBeTruthy();
    expect(screen.getByText('manager@smartdrone.vn')).toBeTruthy();
  });

  it('shows Asset, Manager, Inspector and Schedule cleanly for CUSTOMER and hides technical Drone outside', () => {
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Nhat Tan',
        droneModel: 'DJI Matrice 350 RTK [MTOW: 9.2 kg]',
        droneSerialNumber: '1581F4B0C2301009',
        ownerCustomerId: 'cust-12345678',
        ownerCustomerName: 'Saigon Bridge Corp',
        inspectorId: 'insp-12345678',
        inspectorName: 'Tran Van Inspector',
        managerName: 'Manager 2',
        plannedStartAt: '2026-11-15T13:14:00Z',
        status: 'COMPLETED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    signInAs('CUSTOMER');
    renderInspectionPage({ route: '/client/inspections/inspection-1/tracking' });

    expect(screen.getByText('Manager 2')).toBeTruthy();
    expect(screen.getByText('Tran Van Inspector')).toBeTruthy();
    expect(screen.getByText(/^Schedule$/i)).toBeTruthy();
    const expectedStart = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(
      new Date('2026-11-15T13:14:00Z'),
    );
    expect(screen.getByText(expectedStart)).toBeTruthy();
    expect(screen.queryByText('Saigon Bridge Corp')).toBeNull();
    expect(screen.queryByText(/DJI Matrice 350 RTK/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Tran Van Inspector/i }));
    expect(screen.getByText('DJI Matrice 350 RTK [MTOW: 9.2 kg]')).toBeTruthy();
    expect(screen.queryByText(/Confirmed findings/i)).toBeNull();
  });

  it('keeps workflow stages focused on inspection and reporting', () => {
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'COMPLETED',
        flightPermitFileName: 'sitl-test-flight-permit.pdf',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.versionsQuery = {
      data: [{ id: 'v-1', status: 'PUBLISHED' }],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.findingsQuery = {
      data: [{ id: 'f-1', status: 'CONFIRMED', isDeleted: false }],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.paymentStatusQuery = {
      data: { reportAccepted: true, paid: true, paymentStatus: 'PAID' },
      isLoading: false,
      isError: false,
    };

    signInAs('MANAGER');
    const { unmount } = renderInspectionPage({ route: '/manager/inspections/inspection-1/review' });
    const managerNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(managerNav.querySelector('a[aria-label*="Corrective Action"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'View permit' })).toBeNull();
    unmount();

    signInAs('CUSTOMER');
    const { unmount: unmountCustomer } = renderInspectionPage({
      route: '/client/inspections/inspection-1/report',
    });
    const customerNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(customerNav.querySelector('a[aria-label="Inspection Report: Complete"]')).toBeTruthy();
    expect(customerNav.querySelector('a[aria-label="Service Payment: Complete"]')).toBeTruthy();
    expect(customerNav.querySelector('a[aria-label*="Corrective Action"]')).toBeNull();
    unmountCustomer();


  });

  it('keeps manager Customer Settlement incomplete and awaiting customer right after report publish until paid', () => {
    mocks.inspectionQuery = {
      data: { id: 'inspection-1', assetId: 'asset-1', status: 'COMPLETED' } as any,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'COMPLETED', findingsConfirmedAt: '2026-10-01T08:00:00Z' },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.versionsQuery = {
      data: [{ id: 'v-1', status: 'PUBLISHED' }],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.paymentStatusQuery = {
      data: { reportAccepted: false, paid: false, paymentStatus: 'PENDING' },
      isLoading: false,
      isError: false,
    };

    signInAs('MANAGER');
    const { unmount } = renderInspectionPage({ route: '/manager/inspections/inspection-1/settlement' });
    const managerNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(managerNav.querySelector('a[aria-label="Report Decision: Complete"]')).toBeTruthy();
    expect(managerNav.querySelector('a[aria-label="Customer Settlement: Complete"]')).toBeNull();
    expect(managerNav.querySelector('a[aria-label="Inspector Payout: Ready"]')).toBeTruthy();
    expect(managerNav.querySelector('a[aria-label="Inspector Payout: Complete"]')).toBeNull();
    expect(screen.getAllByText('Awaiting customer').length).toBeGreaterThan(0);
    const navLabelsBeforePay = Array.from(managerNav.querySelectorAll('a')).map((a) =>
      a.getAttribute('aria-label'),
    );
    expect(navLabelsBeforePay.findIndex((l) => l?.includes('Customer Settlement'))).toBeLessThan(
      navLabelsBeforePay.findIndex((l) => l?.includes('Inspector Payout')),
    );
    unmount();

    mocks.paymentStatusQuery = {
      data: { reportAccepted: true, paid: true, paymentStatus: 'PAID', payoutStatus: 'ELIGIBLE' },
      isLoading: false,
      isError: false,
    };
    const { unmount: unmountAfterCustomerPay } = renderInspectionPage({
      route: '/manager/inspections/inspection-1/settlement',
    });
    const settledNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(settledNav.querySelector('a[aria-label="Customer Settlement: Complete"]')).toBeTruthy();
    expect(settledNav.querySelector('a[aria-label="Inspector Payout: Ready"]')).toBeTruthy();
    expect(settledNav.querySelector('a[aria-label="Inspector Payout: Complete"]')).toBeNull();
    unmountAfterCustomerPay();

    mocks.paymentStatusQuery = {
      data: { reportAccepted: true, paid: true, paymentStatus: 'PAID', payoutStatus: 'PAID' },
      isLoading: false,
      isError: false,
    };
    renderInspectionPage({ route: '/manager/inspections/inspection-1/payout' });
    const payoutCompleteNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(payoutCompleteNav.querySelector('a[aria-label="Customer Settlement: Complete"]')).toBeTruthy();
    expect(payoutCompleteNav.querySelector('a[aria-label="Inspector Payout: Complete"]')).toBeTruthy();
  });

  it('renders Customer tracking workspace on client portal and provides customer progress stages', () => {
    signInAs('CUSTOMER');
    renderInspectionPage({ route: '/client/inspections/inspection-1/tracking' });

    expect(screen.getByRole('heading', { name: 'Inspection workspace' })).toBeTruthy();
    const stageNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(stageNav.querySelector('a[aria-label="Inspection Progress: In progress"]')).toBeTruthy();
    expect(stageNav.querySelector('a[aria-label*="Inspection Report"]')).toBeTruthy();
    expect(stageNav.querySelector('a[aria-label*="Service Payment"]')).toBeTruthy();
    expect(screen.getByRole('link', { name: /inspections/i }).getAttribute('href')).toBe(
      '/client/inspections',
    );
  });

  it('shows Findings as complete only while its confirmation is current', () => {
    mocks.inspectionQuery = {
      data: { id: 'inspection-1', assetId: 'asset-1', status: 'FIELD_COMPLETED' },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'FIELD_COMPLETED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    const { rerender } = renderInspectionPage();
    const stageNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(stageNav.querySelector('a[aria-label="Defect Findings: Ready"]')).toBeTruthy();

    mocks.evidenceQuery = {
      data: [{ id: 'evidence-1', isDeleted: false }],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'FIELD_COMPLETED', findingsConfirmedAt: '2026-10-27T08:00:00Z' },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    rerender(<RouterProvider router={createMemoryRouter([
      {
        path: '/:portal/inspections/:inspectionId',
        element: <InspectionDetailPage />,
        children: [{ index: true, element: <InspectionStageTestOutlet /> }, { path: '*', element: <InspectionStageTestOutlet /> }],
      },
    ], { initialEntries: ['/operations/inspections/inspection-1/field-session'] })} />);
    expect(stageNav.querySelector('a[aria-label="Defect Findings: Complete"]')).toBeTruthy();
  });

  it('marks Flight Operation (Step 3) as Complete once flight record is present and user moves to Post-flight (Step 4)', () => {
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          inspectionId: 'inspection-1',
          status: 'IN_PROGRESS',
          startedAt: '2026-11-18T07:00:00Z',
          hasFlightReport: true,
        },
      ],
      isLoading: false,
      isError: false,
    };
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'IN_PROGRESS',
        flightPermitFileKey: 'permits/permit.pdf',
        flightPermitVerificationStatus: 'APPROVED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    signInAs('INSPECTOR');
    renderInspectionPage({ route: '/operations/inspections/inspection-1/post-flight' });

    const stageNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    const completedFlightSteps = stageNav.querySelectorAll('a[aria-label="Flight Operation: Complete"]');
    expect(completedFlightSteps.length).toBeGreaterThan(0);
    for (const step of completedFlightSteps) {
      expect(step.textContent).toMatch(/^3/);
      expect(step.querySelector('svg')).toBeNull();
    }
    expect(stageNav.querySelector('a[aria-label="Post-flight & Items: In progress"]')).toBeTruthy();
  });

  it('renders each workspace stage as direct navigation with a readiness state', () => {
    renderInspectionPage();

    const navigation = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(navigation).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Field Evidence: Waiting"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Defect Findings: Waiting"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Review & Submit: Waiting"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Flight Operation: In progress"]')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(navigation.querySelector('a[title="Complete the field session first."]')).toBeTruthy();
  });

  it('keeps every workflow stage directly navigable while prerequisites are unmet', () => {
    renderInspectionPage();
    const navigation = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(navigation.querySelector('a[aria-label*="Field Evidence: Waiting"]')?.getAttribute('href')).toContain('evidence');
    expect(navigation.querySelector('a[aria-label*="Defect Findings: Waiting"]')?.getAttribute('href')).toContain('findings');
    expect(navigation.querySelector('a[aria-label*="Review & Submit: Waiting"]')?.getAttribute('href')).toContain('report');
    expect(navigation.querySelector('a[aria-label*="Flight Operation: In progress"]')?.getAttribute('href')).toContain('field-session');
  });

  it('renders the stage outlet', () => {
    const { container } = renderInspectionPage();

    // The layout owns the header and tabs; each stage renders through the outlet.
    expect(container.querySelector('.workspace-page--inspections')).toBeTruthy();
  });

  it('displays tailored step titles for initial inspection', () => {
    mocks.inspectionQuery = {
      data: { id: 'inspection-1', assetId: 'asset-1', status: 'IN_PROGRESS' },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage();

    const navigation = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(navigation.querySelector('a[aria-label*="Flight Permit"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Pre-flight Check"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Flight Operation"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Post-flight & Items"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Field Evidence"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Defect Findings"]')).toBeTruthy();
    expect(navigation.querySelector('a[aria-label*="Review & Submit"]')).toBeTruthy();
  });

  it('blocks leaving when report edits are dirty, allowing cancel to stay', async () => {
    renderInspectionPage();

    fireEvent.click(screen.getByRole('button', { name: 'Mark report dirty' }));
    fireEvent.click(screen.getByRole('button', { name: 'Navigate to evidence' }));

    expect(screen.getByRole('dialog', { name: 'Unsaved report changes' })).toBeTruthy();
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/operations/inspections/inspection-1/field-session',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Stay here' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Unsaved report changes' })).toBeNull();
    });
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/operations/inspections/inspection-1/field-session',
    );
  });

  it('allows discarding report edits to proceed to another stage', async () => {
    renderInspectionPage();

    fireEvent.click(screen.getByRole('button', { name: 'Mark report dirty' }));
    fireEvent.click(screen.getByRole('button', { name: 'Navigate to evidence' }));

    expect(screen.getByRole('dialog', { name: 'Unsaved report changes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Discard edits' }));
    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/operations/inspections/inspection-1/evidence',
      );
    });
  });

  it('locks execution stages until INSPECTOR accepts a PENDING_ACCEPTANCE mission', () => {
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'SCHEDULED',
        assignmentStatus: 'PENDING_ACCEPTANCE',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/permit' });

    expect(screen.getByText('Assignment pending confirmation')).toBeTruthy();
    expect(screen.getByText('Accept assignment to begin')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Accept mission' }).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('current-path')).toBeNull();
  });

  it('offers Manager recovery buttons directly in the aborted alert and in the workspace menu', async () => {
    signInAs('MANAGER');
    const futureStart = new Date(Date.now() + 3600_000).toISOString();
    const futureEnd = new Date(Date.now() + 7200_000).toISOString();
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Nhat Tan',
        status: 'SCHEDULED',
        plannedStartAt: futureStart,
        plannedEndAt: futureEnd,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          status: 'ABORTED',
          endedAt: '2026-11-14T10:00:00Z',
          abortReason: 'Sudden adverse weather / high wind',
        },
      ],
      isLoading: false,
      isError: false,
    };

    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    expect(screen.getByText('Previous flight session was aborted')).toBeTruthy();
    const rescheduleBtn = screen.getByRole('button', { name: 'Reschedule & Reassign' });
    expect(screen.getByRole('button', { name: 'Cancel inspection' })).toBeTruthy();

    fireEvent.click(rescheduleBtn);
    expect(screen.getByRole('dialog', { name: 'Reschedule & Reassign' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Reschedule & Reassign' })).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Inspection actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reschedule & Reassign' }));
    expect(screen.getByRole('dialog', { name: 'Reschedule & Reassign' })).toBeTruthy();
  });

  it('offers Manager recovery buttons in declined and overdue alerts while keeping Admin read-only', async () => {
    signInAs('MANAGER');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'SCHEDULED',
        reassignmentRequired: true,
        assignmentStatus: 'DECLINED',
        declineReason: 'Equipment unavailable',
        overdueNotifiedAt: '2026-11-14T10:00:00Z',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    expect(screen.getByText('Reassignment required — assigned inspector declined')).toBeTruthy();
    expect(screen.getByText('Scheduled window passed without starting')).toBeTruthy();
    const recoverBtns = screen.getAllByRole('button', { name: 'Reschedule & Reassign' });
    expect(recoverBtns.length).toBe(2);
    expect(screen.getAllByRole('button', { name: 'Cancel inspection' }).length).toBe(2);

    // Even when declined with a future schedule, clicking Reschedule & Reassign opens schedule view first.
    fireEvent.click(recoverBtns[0]!);
    expect(screen.getByRole('dialog', { name: 'Reschedule & Reassign' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change crew' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Reschedule & Reassign' })).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Inspection actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reschedule & Reassign' }));
    expect(screen.getByRole('dialog', { name: 'Reschedule & Reassign' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change crew' })).toBeTruthy();

    cleanup();
    signInAs('ADMIN');
    renderInspectionPage({ route: '/admin/inspections/inspection-1/audit' });

    expect(screen.getByText('Scheduled window passed without starting')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reschedule & Reassign' })).toBeNull();
  });

  it('guides INSPECTOR from an aborted session alert to pre-flight or permit upload when window is open', async () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
        flightPermitFileName: 'permit.pdf',
        plannedStartAt: new Date(Date.now() - 1800_000).toISOString(),
        plannedEndAt: new Date(Date.now() + 3600_000).toISOString(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          status: 'ABORTED',
          endedAt: '2026-11-14T10:00:00Z',
          abortReason: 'UAV battery or hardware warning',
        },
      ],
      isLoading: false,
      isError: false,
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/field-session' });

    expect(screen.getByText('Previous flight session was aborted')).toBeTruthy();
    expect(screen.queryByText(/Please reschedule the flight window/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Pre-flight Check' }));
    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/operations/inspections/inspection-1/pre-flight',
      );
    });

    cleanup();
    renderInspectionPage({ route: '/operations/inspections/inspection-1/pre-flight' });
    expect(screen.getByRole('button', { name: 'Complete Pre-flight Checklist' })).toBeTruthy();

    cleanup();
    mocks.inspectionQuery.data = {
      ...mocks.inspectionQuery.data,
      flightPermitFileName: null,
    };
    renderInspectionPage({ route: '/operations/inspections/inspection-1/field-session' });
    fireEvent.click(screen.getByRole('button', { name: 'Upload Flight Permit' }));
    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/operations/inspections/inspection-1/permit',
      );
    });
    expect(screen.getByRole('button', { name: 'Upload Flight Permit' })).toBeTruthy();
  });

  it('tells INSPECTOR and CUSTOMER accurately when an aborted session cannot restart or dispatch', () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
        flightPermitFileName: 'permit.pdf',
        plannedStartAt: new Date(Date.now() - 7200_000).toISOString(),
        plannedEndAt: new Date(Date.now() - 3600_000).toISOString(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          status: 'ABORTED',
          endedAt: '2026-11-14T10:00:00Z',
          abortReason: 'UAV battery or hardware warning',
        },
      ],
      isLoading: false,
      isError: false,
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/field-session' });

    expect(
      screen.getByText(/The scheduled flight window has elapsed\. Contact the Manager to reschedule/i),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Go to Pre-flight Check' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reschedule & Reassign' })).toBeNull();

    cleanup();
    signInAs('CUSTOMER');
    renderInspectionPage({ route: '/client/inspections/inspection-1/tracking' });

    expect(screen.getByText('Previous flight session was aborted')).toBeTruthy();
    expect(
      screen.getByText(/The Manager will reschedule or reassign this inspection as needed/i),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reschedule & Reassign' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Go to Pre-flight Check' })).toBeNull();
  });

  it('keeps pre-flight locked while uploaded flight permit is PENDING_REVIEW or REJECTED', async () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
        flightPermitFileName: 'permit.pdf',
        flightPermitVerificationStatus: 'PENDING_REVIEW',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: {
        status: 'SCHEDULED',
        findingsConfirmedAt: null,
        flightPermitVerificationStatus: 'PENDING_REVIEW',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/pre-flight' });
    const navigationPending = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(
      navigationPending.querySelector(
        'a[aria-label*="Pre-flight Check: Waiting. The drone or schedule changed — upload an updated flight permit before starting the pre-flight checklist."]',
      ),
    ).toBeTruthy();

    cleanup();
    mocks.inspectionQuery.data = {
      ...mocks.inspectionQuery.data,
      flightPermitVerificationStatus: 'REJECTED',
    };
    mocks.workflowQuery.data = {
      status: 'SCHEDULED',
      findingsConfirmedAt: null,
      flightPermitVerificationStatus: 'REJECTED',
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/pre-flight' });
    const navigationRejected = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    expect(
      navigationRejected.querySelector(
        'a[aria-label*="Pre-flight Check: Waiting. Upload a replacement flight permit before starting the pre-flight checklist."]',
      ),
    ).toBeTruthy();
  });

  it('shows the permit decline chip without a restricted-airspace banner on a pending assignment', async () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetLatitude: 10.7789,
        assetLongitude: 106.7082,
        status: 'SCHEDULED',
        assignmentStatus: 'PENDING_ACCEPTANCE',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: {
        status: 'SCHEDULED',
        findingsConfirmedAt: null,
        flightPermitVerificationStatus: 'NOT_UPLOADED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/permit' });
    expect(screen.queryByText(/Restricted airspace:/i)).toBeNull();
    expect(screen.queryByText(/max ceiling|120\s*m/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Decline mission' }));
    const chip = await screen.findByText('Unable to obtain restricted-airspace flight permit');
    fireEvent.click(chip);
    const textbox = screen.getByLabelText(/Decline reason/) as HTMLInputElement;
    expect(textbox.value).toBe('Unable to obtain restricted-airspace flight permit');
  });

  it('shows a compact restricted-zone badge after the Inspector accepts', async () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      ...mocks.inspectionQuery,
      data: {
        ...mocks.inspectionQuery.data,
        assetLatitude: 10.7789,
        assetLongitude: 106.7082,
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
      },
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/permit' });

    expect(await screen.findByText('Restricted Zone', { exact: true })).toBeTruthy();
    expect(screen.queryByText(/confirm you can obtain the permit before accepting/i)).toBeNull();
    expect(screen.queryByText(/restricted zone · max/i)).toBeNull();
  });

  it('requires Manager to reschedule before reassigning when aborted session window has expired', () => {
    signInAs('MANAGER');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Nhat Tan',
        status: 'SCHEDULED',
        plannedStartAt: new Date(Date.now() - 7200_000).toISOString(),
        plannedEndAt: new Date(Date.now() - 3600_000).toISOString(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          status: 'ABORTED',
          endedAt: new Date(Date.now() - 1800_000).toISOString(),
          abortReason: 'Window elapsed during delay',
        },
      ],
      isLoading: false,
      isError: false,
    };

    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    const dispatchBtn = screen.getByRole('button', {
      name: 'Reschedule & Reassign',
    }) as HTMLButtonElement;
    expect(dispatchBtn.disabled).toBe(false);
    fireEvent.click(dispatchBtn);
    expect(screen.getByRole('dialog', { name: 'Reschedule & Reassign' })).toBeTruthy();
  });

  it('shows Need help? button for Inspector to chat freely with Manager and links Manager modal Messages directly to partner chat', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.postPartnerMessage.mockResolvedValue({
      requestId: 'req-1',
      inspectorId: 'insp-1',
      messages: [],
    });
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Nhat Tan',
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
        inspectorId: 'insp-1',
        serviceRequestId: 'req-1',
        managerName: 'Tran Minh Quan Ly',
      } as any,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/permit' });

    const helpBtn = screen.getByRole('button', { name: 'Need help?' });
    expect(helpBtn).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Messages' })).toBeNull();

    fireEvent.click(screen.getByText('Tran Minh Quan Ly'));
    const managerDialog = await screen.findByRole('dialog');
    const managerChatLink = managerDialog.querySelector('a[href*="/operations/messages"]');
    expect(managerChatLink?.getAttribute('href')).toBe(
      '/operations/messages?partnerRequestId=req-1&inspectorId=insp-1',
    );
    const [closeBtn] = screen.getAllByRole('button', { name: 'Close' });
    if (!closeBtn) throw new Error('Expected Close button in manager dialog');
    fireEvent.click(closeBtn);

    fireEvent.click(helpBtn);
    expect(await screen.findByRole('dialog', { name: 'Need help from Manager?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Request schedule adjustment' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Request reassignment / drone swap' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open Manager chat' }).getAttribute('href')).toBe(
      '/operations/messages?partnerRequestId=req-1&inspectorId=insp-1',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Urgent' }));
    expect(screen.getByRole('combobox', { name: 'Reason' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Message to Manager/), {
      target: { value: 'Could not secure permit and family emergency.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send to Manager' }));
    await waitFor(() =>
      expect(mocks.postPartnerMessage).toHaveBeenCalledWith('req-1', 'insp-1', {
        body: '[Need help · URGENT · Flight permit / airspace] Cau Nhat Tan\nCould not secure permit and family emergency.',
      }),
    );
    expect(await screen.findByTestId('messages-page')).toBeTruthy();
    expect(navigateMock).toHaveBeenCalledWith(
      '/operations/messages?partnerRequestId=req-1&inspectorId=insp-1',
    );
  });

  it('keeps Need help? available through FIELD_COMPLETED and UNDER_REVIEW, hides it in COMPLETED, and supports Other reason', async () => {
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mocks.postPartnerMessage.mockResolvedValue({
      requestId: 'req-1',
      inspectorId: 'insp-1',
      messages: [],
    });
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Cau Nhat Tan',
        status: 'FIELD_COMPLETED',
        assignmentStatus: 'ACCEPTED',
        inspectorId: 'insp-1',
        serviceRequestId: 'req-1',
        managerName: 'Tran Minh Quan Ly',
      } as any,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'FIELD_COMPLETED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    const { rerender } = renderInspectionPage({
      route: '/operations/inspections/inspection-1/evidence',
    });

    const helpBtn = screen.getByRole('button', { name: 'Need help?' });
    expect(helpBtn).toBeTruthy();
    fireEvent.click(helpBtn);
    await screen.findByRole('dialog', { name: 'Need help from Manager?' });

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Reason' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Other' }));
    fireEvent.change(screen.getByLabelText(/Message to Manager/), {
      target: { value: 'Need clarification on upload format.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send to Manager' }));
    await waitFor(() =>
      expect(mocks.postPartnerMessage).toHaveBeenCalledWith('req-1', 'insp-1', {
        body: '[Need help · Other] Cau Nhat Tan\nNeed clarification on upload format.',
      }),
    );

    cleanup();
    mocks.inspectionQuery = {
      ...mocks.inspectionQuery,
      data: { ...mocks.inspectionQuery.data, status: 'UNDER_REVIEW' },
    };
    mocks.workflowQuery = {
      ...mocks.workflowQuery,
      data: { status: 'UNDER_REVIEW', findingsConfirmedAt: '2026-11-20T09:00:00Z' },
    };
    renderInspectionPage({ route: '/operations/inspections/inspection-1/report' });
    expect(screen.getByRole('button', { name: 'Need help?' })).toBeTruthy();

    cleanup();
    mocks.inspectionQuery = {
      ...mocks.inspectionQuery,
      data: { ...mocks.inspectionQuery.data, status: 'COMPLETED' },
    };
    mocks.workflowQuery = {
      ...mocks.workflowQuery,
      data: { status: 'COMPLETED', findingsConfirmedAt: '2026-11-20T09:00:00Z' },
    };
    renderInspectionPage({ route: '/operations/inspections/inspection-1/report' });
    expect(screen.queryByRole('button', { name: 'Need help?' })).toBeNull();
    void rerender;
  });

  it('shows calm on-site pause banner to CUSTOMER when aborted session window is still open', () => {
    signInAs('CUSTOMER');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
        flightPermitFileName: 'permit.pdf',
        plannedStartAt: new Date(Date.now() - 1800_000).toISOString(),
        plannedEndAt: new Date(Date.now() + 7200_000).toISOString(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          status: 'ABORTED',
          endedAt: new Date(Date.now() - 300_000).toISOString(),
          abortReason: 'Battery swap',
        },
      ],
      isLoading: false,
      isError: false,
    };

    renderInspectionPage({ route: '/client/inspections/inspection-1/tracking' });

    expect(
      screen.getByText(/Session paused on site\. The Inspector will resume within the scheduled window/i),
    ).toBeTruthy();
    expect(
      screen.queryByText(/The Manager will reschedule or reassign this inspection as needed/i),
    ).toBeNull();
  });

  it('shows Cancelled header badge, reason card, and non-active stage rail for Manager when CANCELLED', () => {
    signInAs('MANAGER');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Tower A',
        status: 'CANCELLED',
        cancellationReason: 'Hardware fault',
        assignmentStatus: 'ACCEPTED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'CANCELLED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getByText('Inspection Cancelled')).toBeTruthy();
    expect(screen.getByText(/Hardware fault/)).toBeTruthy();
    expect(screen.queryByLabelText(/Field & Evidence Audit: In progress/i)).toBeNull();
  });

  it('shows aborted banner and Manager dispatch recovery actions in FIELD_COMPLETED after session 2 abort', () => {
    signInAs('MANAGER');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Tower B',
        status: 'FIELD_COMPLETED',
        assignmentStatus: 'ACCEPTED',
        plannedStartAt: new Date(Date.now() + 3600_000).toISOString(),
        plannedEndAt: new Date(Date.now() + 7200_000).toISOString(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'FIELD_COMPLETED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.versionsQuery = {
      ...mocks.versionsQuery,
      data: [],
    };
    mocks.sessionsQuery = {
      data: [
        { id: 'session-1', status: 'FIELD_COMPLETED', endedAt: new Date(Date.now() - 1800_000).toISOString() },
        {
          id: 'session-2',
          status: 'ABORTED',
          endedAt: new Date(Date.now() - 300_000).toISOString(),
          abortReason: 'Motor overheating',
        },
      ],
      isLoading: false,
      isError: false,
    };

    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    expect(screen.getByText('Previous flight session was aborted')).toBeTruthy();
    expect(screen.getByText(/Motor overheating/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reschedule & Reassign' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel inspection' })).toBeTruthy();

    cleanup();
    mocks.versionsQuery = {
      ...mocks.versionsQuery,
      data: [{ id: 'report-1', status: 'SUBMITTED' }],
    };
    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    expect(screen.queryByRole('button', { name: 'Reschedule & Reassign' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel inspection' })).toBeNull();
  });

  it('shows pending acceptance prompt to newly reassigned Inspector in FIELD_COMPLETED', () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Tower B',
        status: 'FIELD_COMPLETED',
        assignmentStatus: 'PENDING_ACCEPTANCE',
        plannedStartAt: new Date(Date.now() + 3600_000).toISOString(),
        plannedEndAt: new Date(Date.now() + 7200_000).toISOString(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'FIELD_COMPLETED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/field-session' });

    expect(screen.getByText('Assignment pending confirmation')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept mission' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline mission' })).toBeTruthy();
  });

  it('hides stale cached context and stepper when a reassigned inspector gets 404 on refetch', () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Nhà Văn hóa Sinh viên TP.HCM',
        droneModel: 'DJI Mavic 3 Enterprise',
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
        flightPermitFileName: 'permit.pdf',
        flightPermitVerificationStatus: 'APPROVED',
      },
      isLoading: false,
      isError: true,
      error: Object.assign(new Error('Request failed with status code 404'), {
        isAxiosError: true,
        response: { status: 404 },
      }),
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'SCHEDULED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    const { router } = renderInspectionPage({
      route: '/operations/inspections/inspection-1/permit',
    });

    expect(screen.getByText('Inspection is no longer available')).toBeTruthy();
    expect(
      screen.getByText(
        'This inspection may have been reassigned to another Inspector or you no longer have access.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('DJI Mavic 3 Enterprise')).toBeNull();
    expect(screen.queryByLabelText('Inspection workflow stages')).toBeNull();
    expect(screen.queryByText(/We could not load this information/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'View assignments' }));
    expect(screen.getByTestId('inspections-page')).toBeTruthy();
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      '/operations/inspections?view=assignments',
    );
  });

  it('stays on Step 3 (field-session) when live flight starts after landing with autoResumeStep', async () => {
    signInAs('INSPECTOR');
    sessionStorage.removeItem('sdi_has_flown_session-1');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'IN_PROGRESS',
        assignmentStatus: 'ACCEPTED',
        flightPermitFileKey: 'permits/permit.pdf',
        flightPermitVerificationStatus: 'APPROVED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: {
        status: 'IN_PROGRESS',
        findingsConfirmedAt: null,
        flightPermitVerificationStatus: 'APPROVED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          inspectionId: 'inspection-1',
          status: 'IN_PROGRESS',
          startedAt: '2026-12-05T04:00:00Z',
          hasFlightReport: false,
        },
      ],
      isLoading: false,
      isError: false,
    };

    const { router } = renderInspectionPage({
      initialEntries: [
        {
          pathname: '/operations/inspections/inspection-1/field-session',
          state: { autoResumeStep: true },
        },
      ],
    });

    await waitFor(() => {
      expect(router.state.location.state).toBeNull();
    });
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/operations/inspections/inspection-1/field-session',
    );

    sessionStorage.setItem('sdi_has_flown_session-1', 'true');
    window.dispatchEvent(new Event('sdi-flight-session-updated'));

    await waitFor(() => {
      const stageNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
      expect(stageNav.querySelector('a[aria-label="Post-flight & Items: Ready"]')).toBeTruthy();
    });
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/operations/inspections/inspection-1/field-session',
    );
    sessionStorage.removeItem('sdi_has_flown_session-1');
  });

  it('auto-resumes once from permit to field-session and stays on field-session when flight starts', async () => {
    signInAs('INSPECTOR');
    sessionStorage.removeItem('sdi_has_flown_session-1');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        status: 'IN_PROGRESS',
        assignmentStatus: 'ACCEPTED',
        flightPermitFileKey: 'permits/permit.pdf',
        flightPermitVerificationStatus: 'APPROVED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: {
        status: 'IN_PROGRESS',
        findingsConfirmedAt: null,
        flightPermitVerificationStatus: 'APPROVED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [
        {
          id: 'session-1',
          inspectionId: 'inspection-1',
          status: 'IN_PROGRESS',
          startedAt: '2026-12-05T04:00:00Z',
          hasFlightReport: false,
        },
      ],
      isLoading: false,
      isError: false,
    };

    const { router } = renderInspectionPage({
      initialEntries: [
        {
          pathname: '/operations/inspections/inspection-1/permit',
          state: { autoResumeStep: true },
        },
      ],
    });

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/operations/inspections/inspection-1/field-session',
      );
    });
    expect(router.state.location.state).toBeNull();

    sessionStorage.setItem('sdi_has_flown_session-1', 'true');
    window.dispatchEvent(new Event('sdi-flight-session-updated'));

    await waitFor(() => {
      const stageNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
      expect(stageNav.querySelector('a[aria-label="Post-flight & Items: Ready"]')).toBeTruthy();
    });
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/operations/inspections/inspection-1/field-session',
    );
    sessionStorage.removeItem('sdi_has_flown_session-1');
  });

  it('defaults locked declined inspections opened without a step segment to Step 1 (permit) rather than Step 3', async () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Saigon Riverside Tower',
        status: 'SCHEDULED',
        assignmentStatus: 'DECLINED',
        reassignmentRequired: true,
        flightPermitVerificationStatus: 'NOT_UPLOADED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: {
        status: 'SCHEDULED',
        findingsConfirmedAt: null,
        flightPermitVerificationStatus: 'NOT_UPLOADED',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    const { router } = renderInspectionPage({
      route: '/operations/inspections/inspection-1',
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/operations/inspections/inspection-1/permit',
      );
    });
    const stageNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
    const permitStage = stageNav.querySelector('a[href="/operations/inspections/inspection-1/permit"]');
    const fieldStage = stageNav.querySelector('a[href="/operations/inspections/inspection-1/field-session"]');
    expect(permitStage?.getAttribute('aria-current')).toBe('step');
    expect(fieldStage?.getAttribute('aria-current')).toBeNull();
  });

  it('opens the force-abort popup without the extra helper description', async () => {
    signInAs('MANAGER');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Saigon Riverside Tower',
        status: 'IN_PROGRESS',
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: {
        status: 'IN_PROGRESS',
        findingsConfirmedAt: null,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.sessionsQuery = {
      data: [{ id: 'session-1', status: 'IN_PROGRESS' }],
      isLoading: false,
      isError: false,
    };

    renderInspectionPage({ route: '/manager/inspections/inspection-1/audit' });

    fireEvent.click(screen.getByRole('button', { name: 'Inspection actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Force-abort session' }));

    expect(screen.getByRole('dialog', { name: 'Force-abort active session?' })).toBeTruthy();
    expect(screen.getByLabelText(/Force-abort reason/i)).toBeTruthy();
    expect(
      screen.queryByText(
        /This closes the hung IN_PROGRESS session and returns the inspection to SCHEDULED for recovery dispatch\./i,
      ),
    ).toBeNull();
  });

  it('marks Step 6 Defect Findings as blocked when inspection item media quotas are unmet', async () => {
    signInAs('INSPECTOR');
    mocks.inspectionQuery = {
      data: {
        id: 'inspection-1',
        assetId: 'asset-1',
        assetName: 'Phu My Bridge',
        status: 'FIELD_COMPLETED',
        allRequirementsMet: false,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = {
      data: { status: 'FIELD_COMPLETED', findingsConfirmedAt: null },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.evidenceQuery = {
      data: [{ id: 'ev-1', isDeleted: false }],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };

    renderInspectionPage({ route: '/operations/inspections/inspection-1/evidence' });

    await waitFor(() => {
      const stageNav = screen.getByRole('navigation', { name: 'Inspection workflow stages' });
      const blockedFindingsLink = stageNav.querySelector(
        'a[aria-label*="Defect Findings: Waiting"]',
      );
      expect(blockedFindingsLink).toBeTruthy();
      expect(blockedFindingsLink?.getAttribute('aria-disabled')).toBe('true');
      expect(blockedFindingsLink?.getAttribute('aria-label')).toContain(
        'Upload the required photos and videos for all inspection items before reviewing findings.',
      );
    });
  });
});
