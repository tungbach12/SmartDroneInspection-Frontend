import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { renderWithRouter } from '@/test/renderWithRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@/features/auth/store/authStore';
import { useAuthStore } from '@/features/auth/store/authStore';

const mocks = vi.hoisted(() => ({
  listQuery: {
    data: undefined as
      | { items: unknown[]; page: number; pageSize: number; totalCount: number; totalPages: number }
      | undefined,
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  reportsQuery: {
    data: undefined as
      | { items: unknown[]; page: number; pageSize: number; totalCount: number; totalPages: number }
      | undefined,
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  useInspectionsArgs: undefined as unknown[] | undefined,
  useReportsArgs: undefined as unknown[] | undefined,
}));

vi.mock('../hooks/useInspections', async () => {
  const actual = await vi.importActual<typeof import('../hooks/useInspections')>(
    '../hooks/useInspections',
  );
  return {
    ...actual,
    useInspections: (...args: Parameters<typeof actual.useInspections>) => {
      mocks.useInspectionsArgs = args;
      return mocks.listQuery;
    },
    useInspectionsWithReports: (
      ...args: Parameters<typeof actual.useInspectionsWithReports>
    ) => {
      mocks.useReportsArgs = args;
      return mocks.reportsQuery;
    },
    useInspection: () => ({ data: undefined, isLoading: false, isError: false }),
    useFieldSessions: () => ({ data: [], isLoading: false, isError: false }),
    useRescheduleInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useUpdateInspectionDispatch: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useCancelInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useAcceptInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useDeclineInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useForceAbortFieldSession: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useReassignInspection: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useReassignCandidates: () => ({ data: [], isLoading: false, isError: false }),
  };
});

vi.mock('@/features/assets/hooks/useAssets', () => ({
  useAssets: () => ({
    data: { items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 },
    isLoading: false,
    refetch: vi.fn(),
  }),
}));

import InspectionsPage from './InspectionsPage';

/** Proves where a row click actually went, since the page navigates rather than expands. */
function LocationProbe() {
  const location = useLocation();
  return (
    <div>
      <div data-testid="location">{location.pathname}</div>
      <div data-testid="location-state">{JSON.stringify(location.state ?? {})}</div>
    </div>
  );
}

function renderPage(route = '/operations/inspections') {
  return renderWithRouter(
    <>
      <InspectionsPage />
      <LocationProbe />
    </>,
    { route },
  );
}

function listedInspection() {
  return {
    id: 'inspection-1',
    ownerCustomerId: 'org-1',
    assetId: 'asset-1',
    inspectorId: 'inspector-1',
    objective: 'Inspect the main span',
    status: 'FIELD_COMPLETED',
    plannedStartAt: null,
    plannedEndAt: null,
    createdAt: '2026-10-01T09:00:00Z',
    updatedAt: '2026-10-01T09:00:00Z',
    reportId: null,
    reportStatus: null,
    reportVersionNo: null,
    pendingAction: 'NONE',
  };
}

function signInAs(roles: Role[]) {
  useAuthStore.getState().setSession({
    accessToken: 'test-token',
    user: {
      id: 'inspector-1',
      email: 'user@example.test',
      fullName: 'User',
      roles,
    },
  });
}

describe('InspectionsPage', () => {
  beforeEach(() => {
    cleanup();
    signInAs(['INSPECTOR']);
    mocks.listQuery = {
      data: {
        items: [listedInspection()],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.reportsQuery = {
      data: { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.useInspectionsArgs = undefined;
    mocks.useReportsArgs = undefined;
  });

  afterEach(() => useAuthStore.getState().clearSession());

  it('lists the inspections the backend returns and requires no typed identifier', async () => {
    renderPage();

    expect(await screen.findByRole('row', { name: /Inspect the main span/ })).toBeTruthy();
    expect(screen.getByText('Field Completed')).toBeTruthy();
    // The retired identifier field is gone; rows replace it.
    expect(screen.queryByLabelText('Inspection ID')).toBeNull();
  });

  it('falls back to inspection id label when backend list item omits objective', async () => {
    const { objective: _omitted, ...withoutObjective } = listedInspection();
    mocks.listQuery = {
      data: {
        items: [withoutObjective],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage();

    expect(await screen.findByRole('row', { name: /Inspection #inspecti/ })).toBeTruthy();
  });

  it('opens an inspection at the current incomplete step when a row is chosen', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('row', { name: /Inspect the main span/ }));

    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/operations/inspections/inspection-1/evidence',
    );
  });

  it('opens the workspace from the row action menu', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Inspection actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open workspace' }));

    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/operations/inspections/inspection-1/evidence',
    );
  });

  it('routes a Manager dispatch action to the workspace through navigation state (schedule first even when declined)', async () => {
    signInAs(['MANAGER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            status: 'SCHEDULED',
            assignmentStatus: 'DECLINED',
            reassignmentRequired: true,
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/manager/inspections');

    fireEvent.click(await screen.findByRole('button', { name: 'Inspection actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reschedule & Reassign' }));

    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/manager/inspections/inspection-1/audit',
    );
    expect(screen.getByTestId('location-state').textContent).toContain('"dispatchAction":"reschedule"');
  });

  it('opens a completed/published inspection at the final step', async () => {
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            status: 'COMPLETED',
            reportId: 'report-1',
            reportStatus: 'PUBLISHED',
            reportVersionNo: 1,
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Inspection actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open workspace' }));

    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/operations/inspections/inspection-1/report',
    );
  });

  it('says so plainly when the caller has no inspections in scope', () => {
    mocks.listQuery = {
      data: { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage();

    expect(screen.getByText('No inspections available')).toBeTruthy();
  });

  it('offers retry when the list cannot be loaded', async () => {
    const refetch = vi.fn();
    mocks.listQuery = { data: undefined, isLoading: false, error: new Error('boom'), refetch };

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('defaults to the report filter on the ?view=reports queue', async () => {
    mocks.reportsQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'inspection-2',
            objective: 'Inspect the north pier',
            reportId: 'report-2',
            reportStatus: 'SUBMITTED',
            reportVersionNo: 1,
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/operations/inspections?view=reports');

    // The queue view reads the server report collection, so only its rows appear.
    expect(await screen.findByRole('row', { name: /Inspect the north pier/ })).toBeTruthy();
    expect(screen.queryByRole('row', { name: /Inspect the main span/ })).toBeNull();
  });

  it('presents an Organization Manager review queue with status-specific next actions', async () => {
    signInAs(['CUSTOMER']);
    mocks.reportsQuery = {
      data: {
        items: [
          { ...listedInspection(), id: 'submitted-1', objective: 'Review bridge report', reportId: 'report-1', reportStatus: 'SUBMITTED', reportVersionNo: 3, pendingAction: 'REPORT_REVIEW' },
          { ...listedInspection(), id: 'returned-1', objective: 'Revise tower report', reportId: 'report-2', reportStatus: 'RETURNED', reportVersionNo: 2, pendingAction: 'NONE' },
          { ...listedInspection(), id: 'published-1', objective: 'Follow up dam report', reportId: 'report-3', reportStatus: 'PUBLISHED', reportVersionNo: 1, pendingAction: 'CORRECTIVE_DISPOSITION' },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 3,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/client/inspections?view=reports');

    expect(await screen.findByRole('heading', { name: 'Report review queue' })).toBeTruthy();
    expect(screen.getByText(/administrator's decision is report-level/i)).toBeTruthy();

    expect(screen.getByRole('group', { name: 'Report reviews due on this page: 1' })).toBeTruthy();
    const submittedRow = await screen.findByRole('row', { name: /Review bridge report/ });
    fireEvent.click(within(submittedRow).getByRole('button', { name: 'Inspection actions' }));
    expect(screen.getByRole('menuitem', { name: 'Review submission' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Review submission' }));
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/client/inspections/submitted-1/review',
    );
  });

  it('does not expose a corrective outcome action from the report queue', async () => {
    signInAs(['CUSTOMER']);
    mocks.reportsQuery = {
      data: {
        items: [
          { ...listedInspection(), id: 'corr-1', objective: 'Corrective outcome', reportId: 'report-1', reportStatus: 'PUBLISHED', reportVersionNo: 1, pendingAction: 'CORRECTIVE_DISPOSITION' },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/client/inspections?view=reports');

    expect(screen.queryByRole('button', { name: 'Record corrective outcome' })).toBeNull();
    const reportRow = await screen.findByRole('row', { name: /Corrective outcome/ });
    fireEvent.click(within(reportRow).getByRole('button', { name: 'Inspection actions' }));
    expect(screen.getByRole('menuitem', { name: 'Open report' })).toBeTruthy();
  });

  it('filters to inspections with a report when the report view is active via query param', async () => {
    mocks.reportsQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'inspection-2',
            objective: 'Inspect the north pier',
            reportId: 'report-2',
            reportStatus: 'SUBMITTED',
            reportVersionNo: 1,
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    signInAs(['CUSTOMER']);
    renderPage('/client/inspections?view=reports');

    expect(mocks.useReportsArgs?.[1]).toBe(true);
    expect(await screen.findByRole('row', { name: /Inspect the north pier/ })).toBeTruthy();
    expect(screen.queryByRole('row', { name: /Inspect the main span/ })).toBeNull();
  });

  it('does not show view-switch buttons because navigation is driven by direct sidebar destinations', async () => {
    renderPage('/operations/inspections');

    expect(await screen.findByRole('row', { name: /Inspect the main span/ })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Inspection list view' })).toBeNull();
  });

  it('opens the schedule calendar directly from its Inspector deep link', async () => {
    renderPage('/operations/inspections?view=calendar');

    expect(await screen.findByRole('button', { name: 'Month' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Week' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Agenda' })).toBeTruthy();
  });

  it('renders dedicated Customer Inspections & Deliverables Ledger on /client/inspections with report, VND fee, and non-hijacked View report navigation', async () => {
    signInAs(['CUSTOMER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'cust-pub-1',
            assetName: 'Ba Son Cable-Stayed Bridge',
            assetCode: 'BR-BASON-01',
            assetLocation: 'District 1, Ho Chi Minh City',
            objective: 'Main Pylon & Stay-Cable Survey',
            status: 'COMPLETED',
            reportId: 'report-pub-1',
            reportStatus: 'PUBLISHED',
            reportVersionNo: 1,
            reportAccepted: false,
            paymentStatus: 'PAYMENT_DUE',
            paymentAmount: 4500000,
            pendingAction: 'CORRECTIVE_DISPOSITION',
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/client/inspections');

    expect((await screen.findAllByText('Ba Son Cable-Stayed Bridge')).length).toBeGreaterThan(0);
    expect(screen.queryByText('BR-BASON-01')).toBeNull();
    expect(screen.getAllByText(/Step 2\/3 · Report ready$/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/4,500,000 ₫/).length).toBeGreaterThan(0);

    // Open 3-dot action menu and click "View report" -> must navigate to /report, never hijacked to /corrective
    fireEvent.click(screen.getAllByRole('button', { name: /Inspection actions/i })[0]!);
    fireEvent.click(await screen.findByRole('menuitem', { name: /View report/i }));
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/client/inspections/cust-pub-1/report',
    );
  });

  it('renders a multi-day date range on /client/inspections when an inspection spans multiple days', async () => {
    signInAs(['CUSTOMER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'cust-multiday-1',
            assetName: 'Landmark Tower Complex',
            plannedStartAt: '2026-12-20T08:00:00Z',
            plannedEndAt: '2026-12-22T10:00:00Z',
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/client/inspections');

    expect((await screen.findAllByText('Landmark Tower Complex')).length).toBeGreaterThan(0);
    expect(screen.getByText(/Dec 20\s*–\s*Dec 22, 2026/)).toBeTruthy();
  });

  it('keeps Customer search editable after a miss and finds Vietnamese names without accents', () => {
    signInAs(['CUSTOMER']);
    mocks.listQuery.data = {
      items: [{ ...listedInspection(), assetName: 'Cầu Cần Thơ', assetCode: 'CT-BRIDGE-03' }],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      totalPages: 1,
    };
    renderPage('/client/inspections');

    const search = screen.getByRole('textbox', { name: 'Search inspections' });
    search.focus();
    fireEvent.change(search, { target: { value: 'unmatched search' } });
    expect(screen.getByText('No inspection missions match your current filter criteria.')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Search inspections' })).toBe(search);
    expect(document.activeElement).toBe(search);

    fireEvent.change(search, { target: { value: 'CAU CAN THO' } });
    expect(screen.getAllByText('Cầu Cần Thơ').length).toBeGreaterThan(0);
    fireEvent.change(search, { target: { value: 'ct-bridge-03' } });
    expect(screen.getAllByText('Cầu Cần Thơ').length).toBeGreaterThan(0);
  });

  it('renders all assignments including accepted and declined history on ?view=assignments with filter tabs', async () => {
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'pending-1',
            assetName: 'Thu Thiem Bridge',
            status: 'SCHEDULED',
            assignmentStatus: 'PENDING_ACCEPTANCE',
            reassignmentRequired: false,
          },
          {
            ...listedInspection(),
            id: 'accepted-1',
            assetName: 'Already Accepted Bridge',
            status: 'COMPLETED',
            assignmentStatus: 'ACCEPTED',
            reassignmentRequired: false,
          },
          {
            ...listedInspection(),
            id: 'declined-1',
            assetName: 'Declined Tower',
            status: 'SCHEDULED',
            assignmentStatus: 'DECLINED',
            reassignmentRequired: true,
          },
        ],
        page: 1,
        pageSize: 100,
        totalCount: 3,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/operations/inspections?view=assignments');

    expect(await screen.findByText('Thu Thiem Bridge')).toBeTruthy();
    expect(screen.getByText('Already Accepted Bridge')).toBeTruthy();
    expect(screen.getByText('Declined Tower')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Pending (1)' }));
    expect(screen.getByText('Thu Thiem Bridge')).toBeTruthy();
    expect(screen.queryByText('Already Accepted Bridge')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Accepted (1)' }));
    expect(screen.getByText('Already Accepted Bridge')).toBeTruthy();
    expect(screen.queryByText('Thu Thiem Bridge')).toBeNull();
  });

  it('defaults to Pending tab on ?view=pending while keeping old assignment tabs accessible', async () => {
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'pending-1',
            assetName: 'Thu Thiem Bridge',
            status: 'SCHEDULED',
            assignmentStatus: 'PENDING_ACCEPTANCE',
            reassignmentRequired: false,
          },
          {
            ...listedInspection(),
            id: 'accepted-1',
            assetName: 'Already Accepted Bridge',
            status: 'SCHEDULED',
            assignmentStatus: 'ACCEPTED',
            reassignmentRequired: false,
          },
        ],
        page: 1,
        pageSize: 100,
        totalCount: 2,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/operations/inspections?view=pending');

    expect(await screen.findByText('Thu Thiem Bridge')).toBeTruthy();
    expect(screen.queryByText('Already Accepted Bridge')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'All (2)' }));
    expect(screen.getByText('Already Accepted Bridge')).toBeTruthy();
  });

  it('hides redundant Report column on Manager list and supports searching by inspector or customer', async () => {
    signInAs(['MANAGER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'mgr-1',
            assetName: 'Highlands Coffee',
            assetCode: 'AST-1',
            ownerCustomerName: 'Saigon Infra',
            inspectorName: 'Do Thi Phi Cong',
            droneModel: 'DJI Matrice 30T',
            status: 'COMPLETED',
            reportStatus: 'PUBLISHED',
            reportVersionNo: 1,
            paymentAmount: 12000000,
          },
          {
            ...listedInspection(),
            id: 'mgr-2',
            assetName: 'Bitexco Tower',
            assetCode: 'BTC-1',
            ownerCustomerName: 'Alpha Holdings',
            inspectorName: 'Pham Van Bay',
            droneModel: 'DJI Matrice 350 RTK',
            status: 'SCHEDULED',
            paymentAmount: 15000000,
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 2,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/manager/inspections');
    expect(await screen.findByText('Highlands Coffee')).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Report' })).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search asset, customer, inspector, drone…' }), {
      target: { value: 'Pham Van Bay' },
    });
    expect(screen.getByText('Bitexco Tower')).toBeTruthy();
    expect(screen.queryByText('Highlands Coffee')).toBeNull();
  });

  it('supports filtering Manager inspections by Overdue, Reassignment required, and Session aborted', async () => {
    signInAs(['MANAGER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'mgr-overdue',
            assetName: 'Thu Thiem Overdue',
            status: 'SCHEDULED',
            overdue: true,
            overdueNotifiedAt: '2026-10-20T03:30:00Z',
          },
          {
            ...listedInspection(),
            id: 'mgr-declined',
            assetName: 'Declined Substation',
            status: 'SCHEDULED',
            assignmentStatus: 'DECLINED',
            reassignmentRequired: true,
          },
          {
            ...listedInspection(),
            id: 'mgr-aborted',
            assetName: 'Aborted Windmill',
            status: 'SCHEDULED',
            latestSessionStatus: 'ABORTED',
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 3,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/manager/inspections');
    expect(await screen.findByText('Thu Thiem Overdue')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Overdue (1)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reassignment required (1)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Session aborted (1)' })).toBeNull();

    fireEvent.mouseDown(screen.getByLabelText('Filter by status'));
    fireEvent.click(screen.getByRole('option', { name: 'Overdue' }));
    expect(screen.getByText('Thu Thiem Overdue')).toBeTruthy();
    expect(screen.queryByText('Declined Substation')).toBeNull();
    expect(screen.queryByText('Aborted Windmill')).toBeNull();
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 1, pageSize: 10, status: 'OVERDUE' });

    fireEvent.mouseDown(screen.getByLabelText('Filter by status'));
    fireEvent.click(screen.getByRole('option', { name: 'Reassignment required' }));
    expect(screen.getByText('Declined Substation')).toBeTruthy();
    expect(screen.queryByText('Thu Thiem Overdue')).toBeNull();
    expect(screen.queryByText('Aborted Windmill')).toBeNull();
    expect(mocks.useInspectionsArgs?.[0]).toEqual({
      page: 1,
      pageSize: 10,
      status: 'REASSIGNMENT_REQUIRED',
    });

    fireEvent.mouseDown(screen.getByLabelText('Filter by status'));
    fireEvent.click(screen.getByRole('option', { name: 'Session aborted' }));
    expect(screen.getByText('Aborted Windmill')).toBeTruthy();
    expect(screen.queryByText('Thu Thiem Overdue')).toBeNull();
    expect(mocks.useInspectionsArgs?.[0]).toEqual({
      page: 1,
      pageSize: 10,
      status: 'SESSION_ABORTED',
    });
  });

  it('keeps the Admin Reports search editable after a miss and paginates matching reports', async () => {
    signInAs(['ADMIN']);
    const items = Array.from({ length: 11 }, (_, index) => ({
      ...listedInspection(),
      id: `report-inspection-${index}`,
      assetName: index === 10 ? 'Cầu Cần Thơ' : `Bridge ${index + 1}`,
      reportId: `report-${index}`,
      reportStatus: 'PUBLISHED',
    }));
    mocks.reportsQuery.data = { items, page: 1, pageSize: 100, totalCount: 11, totalPages: 1 };
    renderPage('/admin/inspections?view=reports');

    const search = screen.getByRole('textbox', { name: 'Search asset, customer, inspector, drone…' });
    search.focus();
    fireEvent.change(search, { target: { value: 'unmatched report' } });
    expect(await screen.findByText('No reports match your current filter criteria.')).toBeTruthy();
    expect(document.activeElement).toBe(search);
    expect(mocks.useReportsArgs).toEqual([{ page: 1, pageSize: 100 }, true, true]);

    fireEvent.change(search, { target: { value: 'CAU CAN THO' } });
    expect(await screen.findByText('Cầu Cần Thơ')).toBeTruthy();
    expect(screen.getByText('Showing 1–1 of 1')).toBeTruthy();
    expect(screen.queryByText('Bridge 1')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(mocks.useReportsArgs).toEqual([{ page: 1, pageSize: 10 }, true, false]);
    expect(await screen.findByText('Bridge 1')).toBeTruthy();
  });

  it('routes Admin rows to review or audit and never to settlement or payout', async () => {
    signInAs(['ADMIN']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'adm-pub-1',
            assetName: 'Admin Published Tower',
            status: 'COMPLETED',
            reportStatus: 'PUBLISHED',
            paymentStatus: 'PAID',
          },
          {
            ...listedInspection(),
            id: 'adm-live-1',
            assetName: 'Admin Active Span',
            status: 'IN_PROGRESS',
            reportStatus: null,
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 2,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/admin/inspections');
    expect(await screen.findByText('Admin Published Tower')).toBeTruthy();

    fireEvent.click(screen.getByText('Admin Published Tower'));
    expect(screen.getByTestId('location').textContent).toBe('/admin/inspections/adm-pub-1/review');

    fireEvent.click(screen.getByText('Admin Active Span'));
    expect(screen.getByTestId('location').textContent).toBe('/admin/inspections/adm-live-1/audit');
  });

  it('defaults to Newest created (default) and sends server-side sort orders including Priority on InspectionsPage', async () => {
    signInAs(['MANAGER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'srv-first',
            assetName: 'Server First Asset',
            paymentAmount: 5000000,
            plannedStartAt: '2026-12-20T08:00:00Z',
          },
          {
            ...listedInspection(),
            id: 'srv-second',
            assetName: 'Server Second Asset',
            paymentAmount: 22000000,
            plannedStartAt: '2026-12-28T08:00:00Z',
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 15,
        totalPages: 2,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/manager/inspections');

    expect(await screen.findByText('Newest created (default)')).toBeTruthy();
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 1, pageSize: 10 });

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 2, pageSize: 10 });

    fireEvent.mouseDown(screen.getByLabelText('Sort inspections'));
    fireEvent.click(screen.getByRole('option', { name: 'Priority' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 1, pageSize: 10, sort: 'PRIORITY' });

    fireEvent.mouseDown(screen.getByLabelText('Sort inspections'));
    fireEvent.click(screen.getByRole('option', { name: 'Highest value' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 1, pageSize: 10, sort: 'AMOUNT_DESC' });

    const renderedRows = screen.getAllByRole('row').slice(1);
    expect(within(renderedRows[0]!).getByText('Server First Asset')).toBeTruthy();
    expect(within(renderedRows[1]!).getByText('Server Second Asset')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText('Sort inspections'));
    fireEvent.click(screen.getByRole('option', { name: 'Upcoming first' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 1, pageSize: 10, sort: 'SCHEDULE_ASC' });

    fireEvent.mouseDown(screen.getByLabelText('Sort inspections'));
    fireEvent.click(screen.getByRole('option', { name: 'Latest schedule' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 1, pageSize: 10, sort: 'SCHEDULE_DESC' });

    fireEvent.mouseDown(screen.getByLabelText('Sort inspections'));
    fireEvent.click(screen.getByRole('option', { name: 'Newest created (default)' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({ page: 1, pageSize: 10 });
  });

  it('forwards sort orders to backend on CustomerInspectionsPage and preserves server order', async () => {
    signInAs(['CUSTOMER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'cust-srv-1',
            assetName: 'Customer Server First',
            paymentAmount: 4000000,
          },
          {
            ...listedInspection(),
            id: 'cust-srv-2',
            assetName: 'Customer Server Second',
            paymentAmount: 19000000,
          },
        ],
        page: 1,
        pageSize: 100,
        totalCount: 2,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/client/inspections');

    expect(await screen.findByText('Newest created (default)')).toBeTruthy();
    expect(mocks.useInspectionsArgs).toEqual([{ page: 1, pageSize: 100 }, true, true]);

    fireEvent.mouseDown(screen.getByLabelText('Sort inspections'));
    fireEvent.click(screen.getByRole('option', { name: 'Priority' }));
    expect(mocks.useInspectionsArgs).toEqual([
      { page: 1, pageSize: 100, sort: 'PRIORITY' },
      true,
      true,
    ]);

    fireEvent.mouseDown(screen.getByLabelText('Sort inspections'));
    fireEvent.click(screen.getByRole('option', { name: 'Highest fee' }));
    expect(mocks.useInspectionsArgs).toEqual([
      { page: 1, pageSize: 100, sort: 'AMOUNT_DESC' },
      true,
      true,
    ]);

    const renderedRows = screen.getAllByRole('row').slice(1);
    expect(within(renderedRows[0]!).getByText('Customer Server First')).toBeTruthy();
    expect(within(renderedRows[1]!).getByText('Customer Server Second')).toBeTruthy();
  });

  it('filters Manager and Inspector lists with role-aware Needs action status option', async () => {
    signInAs(['MANAGER']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'mgr-review',
            assetName: 'Review Asset',
            status: 'UNDER_REVIEW',
            reportStatus: 'SUBMITTED',
          },
          {
            ...listedInspection(),
            id: 'mgr-payout',
            assetName: 'Payout Asset',
            status: 'COMPLETED',
            reportStatus: 'PUBLISHED',
            paymentStatus: 'PAID',
            payoutStatus: 'ELIGIBLE',
          },
          {
            ...listedInspection(),
            id: 'mgr-flying',
            assetName: 'Flying Asset',
            status: 'IN_PROGRESS',
          },
          {
            ...listedInspection(),
            id: 'mgr-settled',
            assetName: 'Settled Asset',
            status: 'COMPLETED',
            reportStatus: 'PUBLISHED',
            paymentStatus: 'PAID',
            payoutStatus: 'PAID',
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 4,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    const firstRender = renderPage('/manager/inspections');
    fireEvent.mouseDown(screen.getByLabelText('Filter by status'));
    fireEvent.click(screen.getByRole('option', { name: 'Needs action' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({
      page: 1,
      pageSize: 10,
      status: 'NEEDS_ACTION',
    });
    expect(screen.getByText('Review Asset')).toBeTruthy();
    expect(screen.getByText('Payout Asset')).toBeTruthy();
    expect(screen.queryByText('Flying Asset')).toBeNull();
    expect(screen.queryByText('Settled Asset')).toBeNull();
    firstRender.unmount();

    signInAs(['INSPECTOR']);
    mocks.listQuery = {
      data: {
        items: [
          {
            ...listedInspection(),
            id: 'insp-returned',
            assetName: 'Returned Asset',
            status: 'FIELD_COMPLETED',
            reportStatus: 'RETURNED',
          },
          {
            ...listedInspection(),
            id: 'insp-review',
            assetName: 'Waiting Manager Asset',
            status: 'UNDER_REVIEW',
            reportStatus: 'SUBMITTED',
          },
          {
            ...listedInspection(),
            id: 'insp-declined',
            assetName: 'Declined Asset',
            status: 'SCHEDULED',
            assignmentStatus: 'DECLINED',
            reassignmentRequired: true,
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 3,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderPage('/operations/inspections');
    fireEvent.mouseDown(screen.getByLabelText('Filter by status'));
    fireEvent.click(screen.getByRole('option', { name: 'Needs action' }));
    expect(mocks.useInspectionsArgs?.[0]).toEqual({
      page: 1,
      pageSize: 10,
      status: 'NEEDS_ACTION',
    });
    expect(screen.getByText('Returned Asset')).toBeTruthy();
    expect(screen.queryByText('Waiting Manager Asset')).toBeNull();
    expect(screen.queryByText('Declined Asset')).toBeNull();
  });
});
