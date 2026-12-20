import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InspectionWorkDetailDialog } from './InspectionWorkDetailDialog';
import { useAuthStore } from '@/features/auth/store/authStore';
import type { InspectionDetail } from '../api/inspectionApi';

const mockNavigate = vi.fn();
let mockPathname = '/operations/inspections';
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: mockPathname }),
  };
});

const mockInspectionData: InspectionDetail = {
  id: 'insp-12345678-abcd',
  ownerCustomerId: 'org-111',
  assetId: 'asset-999',
  assetName: 'Thu Thiem Bridge No. 2',
  locationText: '10.7769° N, 106.7009° E',
  inspectorId: 'user-inspector-1',
  inspectorName: 'Bob Inspector',
  droneId: 'drone-777',
  droneSerialNumber: 'DJI-MATRICE-300-RTK',
  droneModel: 'Matrice 300 RTK',
  droneServiceability: 'ACTIVE',
  flightPermitFileKey: 'permits/permit-mnd-2026-088.pdf',
  flightPermitFileName: 'PERMIT-MND-2026-088.pdf',
  flightPermitUploadedAt: '2026-10-20T09:30:00Z',
  inspectionItems: ['Cable Stay 1', 'Pylon North', 'Deck Joint East'],
  plannedStartAt: '2026-11-05T09:00:00Z',
  plannedEndAt: '2026-11-05T12:00:00Z',
  status: 'SCHEDULED',
  createdAt: '2026-10-20T08:00:00Z',
  updatedAt: '2026-10-25T10:00:00Z',
};

const mockUseInspection = vi.fn();
const mockUseFieldSessions = vi.fn();
const mockUseAccept = vi.fn();
const mockUseDecline = vi.fn();
const mockUseReassignCandidates = vi.fn();

vi.mock('../hooks/useInspections', () => ({
  useInspection: (id: string | null, enabled: boolean) => mockUseInspection(id, enabled),
  useFieldSessions: (id: string | null, enabled: boolean) => mockUseFieldSessions(id, enabled),
  useAcceptInspection: () => ({ mutate: mockUseAccept, isPending: false, isError: false }),
  useDeclineInspection: () => ({ mutate: mockUseDecline, isPending: false, isError: false }),
  useReassignCandidates: (id: string | null, enabled: boolean) =>
    mockUseReassignCandidates(id, enabled),
}));

describe('InspectionWorkDetailDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = '/operations/inspections';
    useAuthStore.setState({ roles: ['INSPECTOR'] });
    mockUseInspection.mockReturnValue({
      data: mockInspectionData,
      isLoading: false,
      isError: false,
    });
    mockUseFieldSessions.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
    });
    mockUseReassignCandidates.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
    });
  });

  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
  });

  it('renders loading state when query is loading', () => {
    mockUseInspection.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    });

    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Loading inspection details/i)).toBeTruthy();
  });

  it('renders complete work details and equipment information', () => {
    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    // Header & Status
    expect(screen.getAllByText('Thu Thiem Bridge No. 2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Scheduled')).toBeTruthy();

    // Asset & Location
    expect(screen.getByText('10.7769° N, 106.7009° E')).toBeTruthy();

    // Drone & Permit
    expect(screen.getByText(/DJI-MATRICE-300-RTK/)).toBeTruthy();
    expect(screen.getByText('PERMIT-MND-2026-088.pdf')).toBeTruthy();
    expect(screen.getAllByText(/Uploaded/i).length).toBeGreaterThanOrEqual(1);

    // Inspection checkpoints
    expect(screen.getByText('Cable Stay 1')).toBeTruthy();
    expect(screen.getByText('Pylon North')).toBeTruthy();
    expect(screen.getByText('Deck Joint East')).toBeTruthy();

    // Guidance banner for SCHEDULED when permit is verified -> pre-flight
    expect(screen.getByText(/Flight permit recorded and self-confirmed/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Open pre-flight check/i })).toBeTruthy();
  });

  it('guides inspector back to permit step when verification is PENDING_REVIEW', () => {
    mockUseInspection.mockReturnValue({
      data: {
        ...mockInspectionData,
        flightPermitVerificationStatus: 'PENDING_REVIEW',
      },
      isLoading: false,
      isError: false,
    });
    const handleClose = vi.fn();
    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={handleClose}
      />,
    );

    expect(screen.getByText(/The drone or schedule changed/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Upload updated permit/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/operations/inspections/insp-12345678-abcd/permit');
  });

  it('navigates to pre-flight step when permit is uploaded and action button is clicked', () => {
    const handleClose = vi.fn();
    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={handleClose}
      />,
    );

    const actionButton = screen.getByRole('button', { name: /Open pre-flight check/i });
    fireEvent.click(actionButton);

    expect(handleClose).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('/operations/inspections/insp-12345678-abcd/pre-flight');
  });

  it('navigates to field-session when inspection status is IN_PROGRESS', () => {
    mockUseInspection.mockReturnValue({
      data: {
        ...mockInspectionData,
        status: 'IN_PROGRESS',
      },
      isLoading: false,
      isError: false,
    });

    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Flight operation is actively in progress/i)).toBeTruthy();
    const actionButton = screen.getByRole('button', { name: /Open flight operation/i });
    fireEvent.click(actionButton);

    expect(mockNavigate).toHaveBeenCalledWith('/operations/inspections/insp-12345678-abcd/field-session');
  });

  it('navigates to full inspection view when footer button is clicked', () => {
    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    const fullViewBtn = screen.getByRole('button', { name: /Open full inspection workspace/i });
    fireEvent.click(fullViewBtn);

    expect(mockNavigate).toHaveBeenCalledWith('/operations/inspections/insp-12345678-abcd');
  });

  it('renders aborted session warning but keeps dispatch controls out of the informational overview', () => {
    useAuthStore.setState({ roles: ['MANAGER'] });
    mockUseFieldSessions.mockReturnValue({
      data: [
        {
          id: 'sess-1',
          status: 'ABORTED',
          abortReason: 'Heavy thunderstorm on site',
          endedAt: '2026-10-25T11:00:00Z',
        },
      ],
      isLoading: false,
      isError: false,
    });

    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Reschedule required')).toBeTruthy();
    expect(screen.getByText('Previous flight session was aborted')).toBeTruthy();
    expect(screen.getByText(/Heavy thunderstorm on site/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reassign Inspector & Drone' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel inspection' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Force-abort session' })).toBeNull();
  });

  it('keeps the informational overview free of manager dispatch actions for CUSTOMER', () => {
    useAuthStore.setState({ roles: ['CUSTOMER'] });

    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reassign Inspector & Drone' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel inspection' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Force-abort session' })).toBeNull();
  });

  it('displays Partner Inspector and Customer stakeholder cards with profile and workspace links on /manager/inspections', () => {
    mockPathname = '/manager/inspections';
    useAuthStore.setState({ roles: ['MANAGER'] });

    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Bob Inspector')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Inspector profile/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Customer info/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Customer info/i }));
    expect(screen.getByRole('button', { name: /Service requests/i })).toBeTruthy();
  });

  it('lets INSPECTOR decline an unaccepted mission with a required reason', () => {
    mockUseInspection.mockReturnValue({
      data: { ...mockInspectionData, assignmentStatus: 'PENDING_ACCEPTANCE' },
      isLoading: false,
      isError: false,
    });
    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Decline mission/i }));
    fireEvent.change(screen.getByLabelText(/Decline reason/i), {
      target: { value: 'Schedule conflict with emergency work' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm decline/i }));

    expect(mockUseDecline).toHaveBeenCalledWith(
      'Schedule conflict with emergency work',
      expect.any(Object),
    );
  });

  it('omits the decline action from Overview after acceptance', () => {
    mockUseInspection.mockReturnValue({
      data: { ...mockInspectionData, assignmentStatus: 'ACCEPTED' },
      isLoading: false,
      isError: false,
    });

    render(<InspectionWorkDetailDialog open inspectionId="insp-12345678-abcd" onClose={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Open full inspection workspace' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Decline mission' })).toBeNull();
  });

  it.each([
    { status: 'SCHEDULED', reassignmentRequired: true },
    { status: 'FIELD_COMPLETED', reassignmentRequired: false },
  ] as const)('hides mission details for a declined $status assignment', (assignment) => {
    mockUseInspection.mockReturnValue({
      data: {
        ...mockInspectionData,
        ...assignment,
        assignmentStatus: 'DECLINED',
        declineReason: 'Drone battery issue',
      },
      isLoading: false,
      isError: false,
    });

    render(<InspectionWorkDetailDialog open inspectionId="insp-12345678-abcd" onClose={vi.fn()} />);

    expect(screen.getByText('Declined')).toBeTruthy();
    expect(screen.getByText('Thu Thiem Bridge No. 2')).toBeTruthy();
    expect(screen.getByText(/Inspection ID/)).toBeTruthy();
    expect(screen.getByText('Planned Start')).toBeTruthy();
    expect(screen.getByText('Planned End')).toBeTruthy();
    expect(screen.getByText(/Drone battery issue/)).toBeTruthy();
    expect(mockUseFieldSessions).toHaveBeenLastCalledWith('insp-12345678-abcd', false);
    expect(screen.queryByText('Planned work schedule')).toBeNull();
    expect(screen.queryByText('Infrastructure Asset')).toBeNull();
    expect(screen.queryByText('Equipment & Flight Permits')).toBeNull();
    expect(screen.queryByText('Mission tasks & specifications')).toBeNull();
    expect(screen.queryByText('Scheduled')).toBeNull();
    expect(screen.queryByText(/Current mission stage/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Upload flight permit/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open full inspection workspace' })).toBeNull();
    expect(screen.queryByRole('button', { name: /View Airspace Survey Map/i })).toBeNull();
  });

  it('replaces the open mission details with the cancellation reason when the backend status changes', () => {
    mockPathname = '/manager/inspections';
    useAuthStore.setState({ roles: ['MANAGER'] });
    const onClose = vi.fn();
    const { rerender } = render(
      <InspectionWorkDetailDialog open inspectionId="insp-12345678-abcd" onClose={onClose} />,
    );
    expect(screen.getByText('Planned work schedule')).toBeTruthy();
    expect(screen.getByText('Equipment & Flight Permits')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open full inspection workspace' })).toBeTruthy();

    mockUseInspection.mockReturnValue({
      data: {
        ...mockInspectionData,
        status: 'CANCELLED',
        assignmentStatus: 'DECLINED',
        reassignmentRequired: true,
        declineReason: 'Drone battery issue',
        cancellationReason: 'Site access withdrawn',
      },
      isLoading: false,
      isError: false,
    });

    rerender(<InspectionWorkDetailDialog open inspectionId="insp-12345678-abcd" onClose={onClose} />);

    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getByText('Thu Thiem Bridge No. 2')).toBeTruthy();
    expect(screen.getByText(/Inspection ID/)).toBeTruthy();
    expect(screen.getByText('Planned Start')).toBeTruthy();
    expect(screen.getByText('Planned End')).toBeTruthy();
    expect(screen.getByText(/Site access withdrawn/)).toBeTruthy();
    expect(screen.getByText(/Previous decline reason/)).toBeTruthy();
    expect(screen.getByText(/Drone battery issue/)).toBeTruthy();
    expect(mockUseFieldSessions).toHaveBeenLastCalledWith('insp-12345678-abcd', false);
    expect(screen.queryByText('Planned work schedule')).toBeNull();
    expect(screen.queryByText('Infrastructure Asset')).toBeNull();
    expect(screen.queryByText('Equipment & Flight Permits')).toBeNull();
    expect(screen.queryByText('Mission tasks & specifications')).toBeNull();
    expect(screen.queryByText(/Reassignment required/i)).toBeNull();
    expect(screen.queryByText(/Current mission stage/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open full inspection workspace' })).toBeNull();
    expect(screen.getAllByRole('button')).toEqual(screen.getAllByRole('button', { name: 'Close' }));
  });

  it('shows reassignment required alert while keeping dispatch actions out of Overview', () => {
    mockPathname = '/manager/inspections';
    useAuthStore.setState({ roles: ['MANAGER'] });
    mockUseInspection.mockReturnValue({
      data: {
        ...mockInspectionData,
        reassignmentRequired: true,
        declineReason: 'Drone battery issue',
      },
      isLoading: false,
      isError: false,
    });

    const { rerender } = render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Reassignment required — assigned inspector declined/i)).toBeTruthy();
    expect(screen.getByText(/Drone battery issue/)).toBeTruthy();
    expect(screen.getByText('Reassignment required')).toBeTruthy();
    expect(screen.queryByText('Planned work schedule')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open full inspection workspace' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reassign Inspector & Drone/i })).toBeNull();

    mockUseInspection.mockReturnValue({
      data: {
        ...mockInspectionData,
        status: 'IN_PROGRESS',
      },
      isLoading: false,
      isError: false,
    });
    mockUseFieldSessions.mockReturnValue({
      data: [{ id: 'sess-open', status: 'IN_PROGRESS' }],
      isLoading: false,
      isError: false,
    });

    rerender(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /Force-abort session/i })).toBeNull();
    expect(screen.queryByLabelText(/Force-abort reason/i)).toBeNull();
  });

  it('shows Accept mission button for INSPECTOR when assignmentStatus is PENDING_ACCEPTANCE', () => {
    mockUseInspection.mockReturnValue({
      data: {
        ...mockInspectionData,
        assignmentStatus: 'PENDING_ACCEPTANCE',
      },
      isLoading: false,
      isError: false,
    });

    render(
      <InspectionWorkDetailDialog
        open={true}
        inspectionId="insp-12345678-abcd"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Assignment pending confirmation/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Accept mission/i }));
    expect(mockUseAccept).toHaveBeenCalledWith(undefined);
  });
});
