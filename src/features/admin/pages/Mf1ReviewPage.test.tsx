import { ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import Mf1ReviewPage from './Mf1ReviewPage';
import { mf1ReviewApi } from '../api/mf1ReviewApi';
import { inspectorApplicationApi, type InspectorApplication } from '@/features/auth/api/inspectorApplicationApi';
import { useAuthStore } from '@/features/auth/store/authStore';

const originalCreateObjectUrl = URL.createObjectURL;
const pendingInspector: InspectorApplication = {
  id: 'app-to-review',
  email: 'pilot@example.test',
  fullName: 'Test Inspector',
  phoneNumber: null,
  citizenId: '079200012345',
  address: 'Test address',
  pilotLicenseNumber: 'UAV-999',
  pilotLicenseClass: 'CLASS_A',
  pilotLicenseExpiresAt: '2028-12-31',
  hasLicenseScan: false,
  status: 'PENDING_REVIEW',
  createdAt: '2026-11-14T00:00:00Z',
};

vi.mock('../api/mf1ReviewApi', () => ({
  mf1ReviewApi: {
    droneEvidence: vi.fn(),
    pendingDrones: vi.fn(),
    approveDrone: vi.fn(),
    rejectDrone: vi.fn(),
    droneHistory: vi.fn(),
  },
}));

vi.mock('../api/inspectorProfileApi', () => ({
  inspectorProfileApi: {
    list: vi.fn().mockResolvedValue([]),
    getProfile: vi.fn().mockResolvedValue(null),
    updateProfile: vi.fn(),
    createFlightLog: vi.fn(),
  },
}));

vi.mock('@/features/auth/api/inspectorApplicationApi', () => ({
  inspectorApplicationApi: {
    listPending: vi.fn().mockResolvedValue([]),
    listApprovedAwaitingContract: vi.fn().mockResolvedValue([]),
    getLicenseScanBlob: vi.fn().mockResolvedValue(new Blob(['img'], { type: 'image/png' })),
    getCitizenIdScanBlob: vi.fn().mockResolvedValue(new Blob(['img'], { type: 'image/jpeg' })),
    approve: vi.fn(),
    reject: vi.fn(),
    uploadSignedContract: vi.fn(),
  },
}));

vi.mock('@/features/assets/api/droneFeatureConfigApi', () => ({
  droneFeatureConfigApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

function renderPage(queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <Mf1ReviewPage />
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('MF1 review queues', () => {
  afterEach(() => {
    cleanup();
    URL.createObjectURL = originalCreateObjectUrl;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ roles: ['MANAGER'] });
    vi.mocked(inspectorApplicationApi.listPending).mockResolvedValue([]);
    vi.mocked(inspectorApplicationApi.listApprovedAwaitingContract).mockResolvedValue([]);
    URL.createObjectURL = vi.fn().mockReturnValue('blob:license-evidence');
    vi.mocked(mf1ReviewApi.droneEvidence).mockResolvedValue(new Blob(['%PDF-1.7']));
    vi.mocked(mf1ReviewApi.droneHistory).mockResolvedValue([]);
    vi.mocked(mf1ReviewApi.pendingDrones).mockResolvedValue([
      {
        id: 'drone-application-1',
        inspectorUserId: 'pilot-1',
        serialNumber: 'SN-1',
        model: 'Surveyor',
        manufacturer: 'Aero',
        registrationNumber: 'REG-1',
        registrationFileKey: 'drone/reg',
        registrationExpiresAt: '2027-12-31T00:00:00Z',
        ownershipFileKey: 'drone/owner',
        inspectionFileKey: 'drone/inspection',
        imageFileKeys: ['drone/img-0'],
        status: 'PENDING',
        reviewNote: null,
        droneId: null,
        createdAt: '2026-10-29T00:00:00Z',
      },
    ]);
  });

  it('orders same-day registrations by submission time even when a pending application was created earlier', async () => {
    const [original] = await mf1ReviewApi.pendingDrones();
    if (!original) throw new Error('Missing pending application fixture');
    const renewed = { ...original, submittedAt: '2026-10-29T03:00:00Z' };
    vi.mocked(mf1ReviewApi.pendingDrones).mockResolvedValue([renewed]);
    vi.mocked(mf1ReviewApi.droneHistory).mockResolvedValue([{
      ...original,
      id: 'approved',
      serialNumber: 'SN-2',
      status: 'APPROVED',
      createdAt: '2026-10-29T02:00:00Z',
    }]);

    renderPage();
    await screen.findByText('SN-2');
    expect(screen.getAllByText(/^SN-/).map((node) => node.textContent)).toEqual(['SN-1', 'SN-2']);
    const label = new Date(renewed.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
    expect(screen.getAllByText(/Submitted:/)[0]?.textContent).toContain(label);
  });

  it('renders drone registrations tab and allows opening drone review modal', async () => {
    renderPage();
    const reviewBtn = await screen.findByRole('button', { name: /Review application|Thẩm định hồ sơ/i });
    expect(reviewBtn).toBeTruthy();
    fireEvent.click(reviewBtn);
    expect(
      await screen.findByText(/Review Compliance Application|Thẩm định hồ sơ Phương tiện Drone/i),
    ).toBeTruthy();
    expect(await screen.findByText(/Drone photos|Hình ảnh thiết bị bay/i)).toBeTruthy();
  });

  it('displays Technical specs alongside registration and ownership documents with DOCX download link', async () => {
    vi.mocked(mf1ReviewApi.pendingDrones).mockResolvedValue([
      {
        id: 'drone-application-specs',
        inspectorUserId: 'pilot-1',
        serialNumber: 'SN-SPECS-1',
        model: 'Matrice 350 RTK',
        manufacturer: 'DJI',
        registrationNumber: 'REG-SPECS-1',
        registrationFileKey: 'drone-registration-applications/pilot-1/evidence/REGISTRATION/reg.pdf',
        registrationExpiresAt: '2027-12-31T00:00:00Z',
        ownershipFileKey: 'drone-registration-applications/pilot-1/evidence/OWNERSHIP/own.pdf',
        documentFiles: {
          OWNERSHIP: 'drone-registration-applications/pilot-1/evidence/OWNERSHIP/own.pdf',
          TECH_SPECS: 'drone-registration-applications/pilot-1/evidence/TECH_SPECS/specs.docx',
          REGISTRATION: 'drone-registration-applications/pilot-1/evidence/REGISTRATION/reg.pdf',
        },
        imageFileKeys: ['drone/img-0'],
        status: 'PENDING',
        reviewNote: null,
        droneId: null,
        createdAt: '2026-10-29T00:00:00Z',
      },
    ]);
    vi.mocked(mf1ReviewApi.droneEvidence).mockImplementation(async (_, type) => {
      if (type === 'TECH_SPECS') {
        return new Blob(['docx'], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });
      }
      return new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Review application' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Review Compliance Application' }));

    expect(await dialog.findByText('Drone registration')).toBeTruthy();
    expect(dialog.getByText('Proof of ownership')).toBeTruthy();
    expect(dialog.getByText('Technical specs')).toBeTruthy();
    expect(dialog.getByText('Word document (.docx)')).toBeTruthy();
    const downloadLink = dialog.getByRole('link', { name: 'Download (.docx)' });
    expect(downloadLink.getAttribute('download')).toBe('tech_specs.docx');
    expect(dialog.queryByRole('img', { name: 'Technical specs' })).toBeNull();
    expect(mf1ReviewApi.droneEvidence).toHaveBeenCalledWith('drone-application-specs', 'TECH_SPECS');
  });

  it('opens a separate drone rejection dialog and submits only a confirmed reason', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Review application' }));
    const review = within(await screen.findByRole('dialog', { name: 'Review Compliance Application' }));
    expect(review.queryByRole('textbox', { name: /rejection reason/i })).toBeNull();

    fireEvent.click(review.getByRole('button', { name: 'Reject' }));
    const rejection = within(await screen.findByRole('dialog', { name: 'Reject drone registration' }));
    const reason = rejection.getByRole<HTMLTextAreaElement>('textbox', { name: /rejection reason/i });
    const confirm = rejection.getByRole<HTMLButtonElement>('button', { name: 'Confirm rejection' });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(reason, { target: { value: '   ' } });
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(mf1ReviewApi.rejectDrone).not.toHaveBeenCalled();

    fireEvent.change(reason, { target: { value: 'Discard this draft' } });
    fireEvent.click(rejection.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reject drone registration' })).toBeNull());
    expect(mf1ReviewApi.rejectDrone).not.toHaveBeenCalled();

    fireEvent.click(await review.findByRole('button', { name: 'Reject' }));
    const reopened = within(await screen.findByRole('dialog', { name: 'Reject drone registration' }));
    const reopenedReason = reopened.getByRole<HTMLTextAreaElement>('textbox', { name: /rejection reason/i });
    expect(reopenedReason.value).toBe('');
    fireEvent.change(reopenedReason, { target: { value: '  Replace the ownership document.  ' } });
    fireEvent.click(reopened.getByRole('button', { name: 'Confirm rejection' }));
    await waitFor(() => expect(mf1ReviewApi.rejectDrone).toHaveBeenCalledExactlyOnceWith(
      'drone-application-1', 'Replace the ownership document.',
    ));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the drone rejection reason available after a failed submission', async () => {
    vi.mocked(mf1ReviewApi.rejectDrone).mockRejectedValueOnce(new Error('Request failed'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Review application' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    const rejection = within(await screen.findByRole('dialog', { name: 'Reject drone registration' }));
    const reason = rejection.getByRole<HTMLTextAreaElement>('textbox', { name: /rejection reason/i });
    const confirm = rejection.getByRole<HTMLButtonElement>('button', { name: 'Confirm rejection' });
    fireEvent.change(reason, { target: { value: 'Replace the ownership document.' } });
    fireEvent.click(confirm);

    expect((await rejection.findByRole('alert')).textContent).toContain('Could not reject the drone registration.');
    expect(reason.value).toBe('Replace the ownership document.');
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(mf1ReviewApi.rejectDrone).toHaveBeenNthCalledWith(
      2, 'drone-application-1', 'Replace the ownership document.',
    ));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('renders MF1 queues in read-only view mode for ADMIN without approve/reject actions', async () => {
    useAuthStore.setState({ roles: ['ADMIN'] });
    renderPage();
    expect(screen.queryByRole('tab', { name: /Customer airspace|Vùng bay khách hàng/i })).toBeNull();
    const viewBtn = await screen.findByRole('button', { name: /View details|Xem chi tiết/i });
    fireEvent.click(viewBtn);
    expect(
      await screen.findByText(
        /Drone registration details \(Read-only\)|Chi tiết hồ sơ Phương tiện Drone \(Chỉ xem\)/i,
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Approve$|^Duyệt$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reject$|^Từ chối$/i })).toBeNull();
  });

  it('allows reviewing pending inspector applications and viewing license scan', async () => {
    vi.mocked(inspectorApplicationApi.listPending).mockResolvedValue([
      {
        id: 'app-1',
        email: 'sangditrau123@gmail.com',
        fullName: 'Nguyen Van Sang',
        phoneNumber: '0901234567',
        citizenId: '079200012345',
        address: '123 Le Loi, Q1, TP.HCM',
        pilotLicenseNumber: 'UAV-999',
        pilotLicenseClass: 'Hạng A',
        pilotLicenseExpiresAt: '2028-12-31',
        hasLicenseScan: true,
        hasCitizenIdFrontScan: true,
        hasCitizenIdBackScan: true,
        status: 'PENDING_REVIEW',
        createdAt: '2026-11-14T00:00:00Z',
      },
    ]);
    renderPage();
    fireEvent.click(
      await screen.findByRole('tab', { name: /Inspector Apps|Inspector Applications|Đơn Inspector|Đơn đăng ký Inspector/i }),
    );
    expect(await screen.findByText('Nguyen Van Sang')).toBeTruthy();
    expect(screen.getByText(/079200012345/)).toBeTruthy();
    fireEvent.click(
      await screen.findByRole('button', { name: /Review application|Xem hồ sơ & Duyệt/i }),
    );
    expect(
      await screen.findByText(/Review Inspector Application|Thẩm định Đơn đăng ký Inspector/i),
    ).toBeTruthy();
    expect(inspectorApplicationApi.getLicenseScanBlob).toHaveBeenCalledWith('app-1');
    expect(inspectorApplicationApi.getCitizenIdScanBlob).toHaveBeenCalledWith('app-1', 'front');
    expect(inspectorApplicationApi.getCitizenIdScanBlob).toHaveBeenCalledWith('app-1', 'back');
  });

  it('opens the Inspector rejection form on demand and requires a reason before confirming', async () => {
    vi.mocked(inspectorApplicationApi.listPending).mockResolvedValue([pendingInspector]);

    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: /Inspector App/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Review application' }));
    const dialog = within(await screen.findByRole('dialog'));
    const reasonLabel = /Rejection reason/i;
    expect(dialog.queryByRole('textbox', { name: reasonLabel })).toBeNull();

    fireEvent.click(dialog.getByRole('button', { name: 'Reject' }));
    const reason = dialog.getByRole<HTMLTextAreaElement>('textbox', { name: reasonLabel });
    const confirm = dialog.getByRole<HTMLButtonElement>('button', { name: 'Confirm rejection' });
    expect(document.activeElement).toBe(reason);
    expect(confirm.disabled).toBe(true);
    fireEvent.change(reason, { target: { value: '   ' } });
    expect(confirm.disabled).toBe(true);
    expect(inspectorApplicationApi.reject).not.toHaveBeenCalled();

    fireEvent.change(reason, { target: { value: 'Draft reason' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(dialog.queryByRole('textbox', { name: reasonLabel })).toBeNull();
    expect(inspectorApplicationApi.reject).not.toHaveBeenCalled();

    fireEvent.click(dialog.getByRole('button', { name: 'Reject' }));
    const reopenedReason = dialog.getByRole<HTMLTextAreaElement>('textbox', { name: reasonLabel });
    expect(reopenedReason.value).toBe('');
    fireEvent.change(reopenedReason, { target: { value: '  Please update the licence scan.  ' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Confirm rejection' }));
    await waitFor(() => expect(inspectorApplicationApi.reject).toHaveBeenCalledExactlyOnceWith(
      pendingInspector.id, 'Please update the licence scan.',
    ));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('hides an open rejection form when the application leaves the pending queue', async () => {
    vi.mocked(inspectorApplicationApi.listPending).mockResolvedValue([pendingInspector]);
    const queryClient = new QueryClient();
    renderPage(queryClient);
    fireEvent.click(await screen.findByRole('tab', { name: /Inspector App/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Review application' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'Reject' }));
    expect(dialog.getByRole('textbox', { name: /Rejection reason/i })).toBeTruthy();

    vi.mocked(inspectorApplicationApi.listPending).mockResolvedValue([]);
    await queryClient.refetchQueries({ queryKey: ['mf1-reviews', 'inspector-applications', 'pending'] });

    expect(await dialog.findByText('This application has left the review queue.')).toBeTruthy();
    expect(dialog.queryByRole('textbox', { name: /Rejection reason/i })).toBeNull();
    expect(dialog.queryByRole('button', { name: /Reject|Approve/i })).toBeNull();
    expect(inspectorApplicationApi.reject).not.toHaveBeenCalled();
  });

  it('keeps pending Inspector applications read-only for Admin', async () => {
    useAuthStore.setState({ roles: ['ADMIN'] });
    vi.mocked(inspectorApplicationApi.listPending).mockResolvedValue([pendingInspector]);
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: /Inspector App/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'View details' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/Admin has read-only access/)).toBeTruthy();
    expect(dialog.queryByRole('button', { name: /Reject|Approve/i })).toBeNull();
    expect(dialog.queryByRole('textbox', { name: /Rejection reason/i })).toBeNull();
  });

  it('keeps outside table row concise with drone photo and applicant avatar and shows details inside modal', async () => {
    vi.mocked(mf1ReviewApi.pendingDrones).mockResolvedValue([]);
    vi.mocked(mf1ReviewApi.droneHistory).mockResolvedValue([
      {
        id: 'drone-history-350',
        inspectorUserId: 'pilot-1',
        inspectorFullName: 'Inspector Two',
        inspectorEmail: 'inspector2@test.com',
        inspectorAvatarUrl: 'data:image/png;base64,AAAA',
        serialNumber: 'DJI-M350-SG-0001',
        model: 'DJI Matrice 350 RTK',
        manufacturer: 'DJI',
        registrationNumber: 'REG-350-1',
        registrationFileKey: 'drone/reg',
        registrationExpiresAt: '2027-12-31T00:00:00Z',
        ownershipFileKey: 'drone/owner',
        imageFileKeys: ['drone/img-0'],
        mtowKg: 6.47,
        maxFlightTimeMinutes: 55,
        cameraSensor: '20 MP',
        legalCategory: 'CATEGORY_3',
        status: 'APPROVED',
        reviewNote: null,
        droneId: 'drone-uuid-350',
        createdAt: '2026-11-24T00:00:00Z',
      },
    ]);

    renderPage();
    expect(await screen.findByText('DJI Matrice 350 RTK')).toBeTruthy();
    expect(screen.getByText('Inspector Two')).toBeTruthy();
    expect(screen.queryByText(/Loại 3 \(2 – < 25 kg\)/)).toBeNull();
    expect(screen.queryByText(/6\.47 kg/)).toBeNull();
    expect(screen.queryByText(/20 MP/)).toBeNull();
    expect(screen.queryByText('inspector2@test.com')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /View details|Xem chi tiết/i }));
    expect(
      await screen.findByText(/Drone registration approved|Hồ sơ drone đã được phê duyệt/i),
    ).toBeTruthy();
    expect(screen.getByText(/Category 3 \(2 – < 25 kg\)/)).toBeTruthy();
    expect(screen.queryByText(/Category 5/)).toBeNull();
    expect(screen.getByText(/6\.47 kg/)).toBeTruthy();
    expect(screen.getByText(/20 MP/)).toBeTruthy();
    expect(screen.getByText('inspector2@test.com')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Approve$|^Duyệt$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reject$|^Từ chối$/i })).toBeNull();
  });

  it('filters inspector applications by license class, phone search, and awaiting contract status', async () => {
    vi.mocked(inspectorApplicationApi.listPending).mockResolvedValue([
      {
        id: 'app-a',
        email: 'pilot.a@test.com',
        fullName: 'Pilot Class A',
        phoneNumber: '0901112222',
        citizenId: '079200011111',
        address: 'District 1',
        pilotLicenseNumber: 'UAV-A-1',
        pilotLicenseClass: 'CLASS_A',
        pilotLicenseExpiresAt: '2028-12-31',
        hasLicenseScan: true,
        status: 'PENDING_REVIEW',
        createdAt: '2026-11-14T00:00:00Z',
      },
    ]);
    vi.mocked(inspectorApplicationApi.listApprovedAwaitingContract).mockResolvedValue([
      {
        id: 'app-b',
        email: 'pilot.b@test.com',
        fullName: 'Pilot Class B',
        phoneNumber: '0987654321',
        citizenId: '079200022222',
        address: 'District 7',
        pilotLicenseNumber: 'UAV-B-2',
        pilotLicenseClass: 'CLASS_B',
        pilotLicenseExpiresAt: '2028-12-31',
        hasLicenseScan: false,
        status: 'APPROVED',
        createdAt: '2026-11-15T00:00:00Z',
      },
    ]);

    renderPage();
    fireEvent.click(
      await screen.findByRole('tab', { name: /Inspector Apps|Inspector Applications|Đơn Inspector|Đơn đăng ký Inspector/i }),
    );
    expect(await screen.findByText('Pilot Class A')).toBeTruthy();
    expect(screen.getByText('Pilot Class B')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText(/Status|Trạng thái/i));
    expect(
      await screen.findByRole('option', { name: /Awaiting contract \(1\)|Chờ hợp đồng \(1\)/i }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: /All \(2\)|Tất cả \(2\)/i }));

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '0987654321' } });
    expect(screen.getByText('Pilot Class B')).toBeTruthy();
    expect(screen.queryByText('Pilot Class A')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Clear all|Xóa hết/i }));
    expect(screen.getByText('Pilot Class A')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText(/License class|Hạng bằng lái/i));
    fireEvent.click(await screen.findByRole('option', { name: /Class B|Hạng B/i }));
    expect(screen.getByText('Pilot Class B')).toBeTruthy();
    expect(screen.queryByText('Pilot Class A')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Review application' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('Inspector application approved')).toBeTruthy();
    expect(dialog.queryByRole('button', { name: 'Reject' })).toBeNull();
    expect(dialog.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(dialog.queryByRole('textbox', { name: /Rejection reason/i })).toBeNull();
  });

  it('uses server-side paginated droneQueue endpoint when available', async () => {
    const queueSpy = vi.fn().mockResolvedValue({
      items: [
        {
          id: 'drone-app-paged-1',
          inspectorUserId: 'pilot-1',
          serialNumber: 'SN-PAGE-1',
          model: 'Matrice 350 RTK',
          manufacturer: 'DJI',
          registrationNumber: 'REG-PAGE-1',
          registrationFileKey: 'drone/reg',
          registrationExpiresAt: '2027-12-31T00:00:00Z',
          ownershipFileKey: 'drone/owner',
          inspectionFileKey: 'drone/inspection',
          imageFileKeys: ['drone/img-0'],
          status: 'PENDING',
          reviewNote: null,
          droneId: null,
          createdAt: '2026-10-29T00:00:00Z',
        },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 12,
      totalPages: 2,
      totalAllCount: 15,
      pendingCount: 12,
      approvedCount: 2,
      rejectedCount: 1,
    });
    Object.defineProperty(mf1ReviewApi, 'droneQueue', {
      configurable: true,
      writable: true,
      value: queueSpy,
    });
    try {
      renderPage();
      expect(await screen.findByText('Matrice 350 RTK')).toBeTruthy();
      expect(screen.getByText('Showing 1–10 of 12')).toBeTruthy();
      expect(queueSpy).toHaveBeenCalledWith({
        page: 1,
        pageSize: 10,
        status: 'ALL',
        tier: 'ALL',
        sort: 'NEWEST',
      });

      fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
      expect(queueSpy).toHaveBeenLastCalledWith({
        page: 2,
        pageSize: 10,
        status: 'ALL',
        tier: 'ALL',
        sort: 'NEWEST',
      });
    } finally {
      Reflect.deleteProperty(mf1ReviewApi, 'droneQueue');
    }
  });
});
