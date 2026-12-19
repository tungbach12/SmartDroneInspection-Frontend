import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ManagerReportReviewPage from './ManagerReportReviewPage';

const mocks = vi.hoisted(() => ({
  inspectionData: {
    id: 'insp-1',
    assetName: 'Tower A',
    inspectorName: 'Phạm Văn Bay',
    status: 'UNDER_REVIEW',
  } as Record<string, unknown>,
  versionsData: [] as Array<Record<string, unknown>>,
  paymentStatusData: {} as Record<string, unknown>,
  verifications: [] as Array<Record<string, unknown>>,
  publishMutate: vi.fn(),
  reviewMutate: vi.fn(),
  listRequests: vi.fn(),
  recordOccurrencePayout: vi.fn(),
  recordOccurrencePayoutAdvance: vi.fn(),
  reserveOccurrencePayoutAdvance: vi.fn(),
  cancelOccurrencePayoutAdvanceReservation: vi.fn(),
  requestData: null as Record<string, unknown> | null,
  advanceFinanceData: null as Record<string, unknown> | null,
  createSepayPayoutLinkMutateAsync: vi.fn(),
  refetchPayment: vi.fn(),
  refetchInspection: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('@/features/auth/store/authStore', () => ({
  useAuthStore: (selector: (state: { userId: string; roles: string[] }) => unknown) =>
    selector({ userId: 'mgr-1', roles: ['MANAGER'] }),
}));

vi.mock('@/shared/ui/Toast', () => ({
  useToastStore: (selector: (state: { showToast: typeof mocks.showToast }) => unknown) =>
    selector({ showToast: mocks.showToast }),
}));

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({
    locale: 'en',
    t: (key: string) => key,
    formatNumber: (value: number) => new Intl.NumberFormat('en-US').format(value),
    formatDate: (value: string | Date) => String(value),
    formatDateTime: (value: string | Date) => String(value),
  }),
}));

vi.mock('@/features/contracts/api/contractApi', () => ({
  contractQueryKeys: {
    requests: () => ['contracts', 'requests'] as const,
  },
  contractApi: {
    listRequests: mocks.listRequests,
    recordOccurrencePayout: mocks.recordOccurrencePayout,
    recordOccurrencePayoutAdvance: mocks.recordOccurrencePayoutAdvance,
    reserveOccurrencePayoutAdvance: mocks.reserveOccurrencePayoutAdvance,
    cancelOccurrencePayoutAdvanceReservation: mocks.cancelOccurrencePayoutAdvanceReservation,
  },
}));

vi.mock('@/features/contracts/hooks/useContracts', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/features/contracts/hooks/useContracts')>(),
  useServiceRequest: () => ({ data: mocks.requestData }),
  useOccurrenceFinance: () => ({ data: mocks.advanceFinanceData, isSuccess: Boolean(mocks.advanceFinanceData), refetch: mocks.refetchPayment }),
}));

vi.mock('@/features/inspections/hooks/useInspections', () => ({
  useInspection: () => ({ data: mocks.inspectionData, refetch: mocks.refetchInspection }),
  useFieldSessions: () => ({ data: [] }),
  useReportVersions: () => ({
    data: mocks.versionsData,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useInspectionFindings: () => ({ data: [], isLoading: false, error: null }),
  useInspectionEvidence: () => ({ data: [], isLoading: false, error: null }),
  useReinspectionVerifications: () => ({ data: mocks.verifications }),
  useReviewReportVersion: () => ({
    isPending: false,
    error: null,
    isError: false,
    mutate: mocks.reviewMutate,
  }),
  usePublishReportVersion: () => ({
    isPending: false,
    error: null,
    isError: false,
    mutate: mocks.publishMutate,
  }),
  useCreateInspectionSepayPayoutLink: () => ({
    isPending: false,
    mutateAsync: mocks.createSepayPayoutLinkMutateAsync,
  }),
  useReportPaymentStatus: () => ({
    data: mocks.paymentStatusData,
    isFetching: false,
    refetch: mocks.refetchPayment,
  }),
}));

vi.mock('@/features/reports/components/ReportDeliverableTabs', () => ({
  ReportDeliverableTabs: () => <div data-testid="report-deliverable-tabs" />,
}));

function renderStagePage(stage: 'review' | 'payout' | 'settlement') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/manager/inspections/insp-1/${stage}`]}>
        <Routes>
          <Route path="/manager/inspections/:inspectionId">
            <Route
              path="review"
              element={<ManagerReportReviewPage stage="review" />}
            />
            <Route
              path="settlement"
              element={<ManagerReportReviewPage stage="settlement" />}
            />
            <Route
              path="payout"
              element={<ManagerReportReviewPage stage="payout" />}
            />
          </Route>
          <Route path="/manager/payout-settlements" element={<div>Payouts Queue</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ManagerReportReviewPage separate review & payout stages', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifications = [];
    mocks.requestData = null;
    mocks.advanceFinanceData = null;
    delete mocks.inspectionData.serviceRequestId;
    mocks.listRequests.mockResolvedValue([
      {
        id: 'req-1',
        occurrences: [{ id: 'occ-1', inspectionId: 'insp-1' }],
      },
    ]);
    mocks.recordOccurrencePayout.mockResolvedValue({});
    mocks.createSepayPayoutLinkMutateAsync.mockResolvedValue({
      orderCode: 2001234567,
      amount: 8345455,
      paymentLinkId: 'payout-2001234567',
      checkoutUrl: 'https://vietqr.app/img?acc=0071001234567&bank=VCB&amount=8345455&des=SDIPAY2001234567',
      qrCode: 'SDIPAY2001234567',
    });
  });

  it('shows expired verdicts on a published report without instructions to publish again', () => {
    mocks.versionsData = [
      { id: 'ver-1', versionNo: 1, status: 'PUBLISHED', authorUserId: 'insp-user-1' },
    ];
    mocks.verifications = [
      { resolutionStatus: 'RESOLVED', validUntil: new Date(Date.now() - 60_000).toISOString() },
    ];
    mocks.paymentStatusData = { reportAccepted: false, paid: false, payoutStatus: 'PAID' };

    renderStagePage('review');

    expect(screen.getByText('1 RESOLVED re-inspection verdict(s) have expired.')).toBeTruthy();
    expect(screen.queryByText(/before authoring, submitting or publishing/)).toBeNull();
  });

  it('guides a previously approved report toward publication without waiting for payout', () => {
    mocks.versionsData = [
      { id: 'ver-1', versionNo: 1, status: 'APPROVED', authorUserId: 'insp-user-1' },
    ];
    mocks.paymentStatusData = {
      reportAccepted: false,
      paid: false,
      paymentStatus: 'PENDING',
      payoutStatus: 'ELIGIBLE',
    };

    renderStagePage('review');

    expect(
      screen.getByText('Publish the approved report so the Customer can accept it and pay.'),
    ).toBeTruthy();
    const nextLink = screen.getByRole('link', { name: 'Continue to Publish Report' });
    expect(nextLink.getAttribute('href')).toBe('/manager/inspections/insp-1/payout');
    expect(screen.queryByPlaceholderText('Bank transfer reference (e.g. UNC-VCB-20261110)')).toBeNull();
  });

  it('allows publication while blocking payout before Customer payment', () => {
    mocks.versionsData = [
      { id: 'ver-1', versionNo: 1, status: 'APPROVED', authorUserId: 'insp-user-1' },
    ];
    mocks.paymentStatusData = {
      reportAccepted: false,
      paid: false,
      paymentStatus: 'PENDING',
      amount: 12000000,
      inspectorNetPayout: 8345455,
      payoutStatus: 'PENDING',
    };

    renderStagePage('payout');

    expect(screen.getByText('Inspector has not entered payout bank details yet.')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Bank transfer reference (e.g. UNC-VCB-20261110)')).toBeNull();

    const payBtn = screen.getByRole('button', { name: 'Pay Inspector via SePay (VietQR)' }) as HTMLButtonElement;
    expect(payBtn.disabled).toBe(true);
    const publishBtn = screen.getByRole('button', { name: 'Publish to Customer' }) as HTMLButtonElement;
    expect(publishBtn.disabled).toBe(false);
    expect(screen.getByText('Awaiting customer payment')).toBeTruthy();
    expect(screen.queryByText(/70%|85%/)).toBeNull();
  });

  it('displays formatted bank details on Step 3 and opens SePay VietQR payout dialog automatically', async () => {
    mocks.versionsData = [
      { id: 'ver-1', versionNo: 1, status: 'PUBLISHED', authorUserId: 'insp-user-1' },
    ];
    mocks.paymentStatusData = {
      reportAccepted: true,
      paid: true,
      paymentStatus: 'PAID',
      amount: 12000000,
      inspectorNetPayout: 8345455,
      payoutStatus: 'ELIGIBLE',
      inspectorBankName: 'Vietcombank',
      inspectorBankAccountNumber: '0071001234567',
      inspectorBankAccountHolder: 'PHAM VAN BAY',
      inspectorBankBranch: 'CN Sai Gon',
    };

    renderStagePage('payout');

    expect(screen.getByText('Vietcombank (VCB)')).toBeTruthy();
    expect(screen.getByText('0071001234567')).toBeTruthy();
    expect(screen.getByText('PHAM VAN BAY')).toBeTruthy();
    expect(screen.getByText(/8,345,455/)).toBeTruthy();
    expect(screen.queryByPlaceholderText('Bank transfer reference (e.g. UNC-VCB-20261110)')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Pay Inspector via SePay (VietQR)' }));

    await vi.waitFor(() => {
      expect(mocks.createSepayPayoutLinkMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Inspector payout VietQR')).toBeTruthy();
    expect(screen.getByText('SDIPAY2001234567')).toBeTruthy();
    const qrImg = screen.getByAltText('VietQR code for Inspector payout') as HTMLImageElement;
    expect(qrImg.src).toContain('acc=0071001234567');

    fireEvent.click(screen.getByRole('button', { name: 'Mock pay' }));
    await vi.waitFor(() => {
      expect(mocks.recordOccurrencePayout).toHaveBeenCalledWith('req-1', 'occ-1', {
        payoutReference: 'SEPAY-MOCK-2001234567',
      });
    });
  });

  it('still allows publication for a legacy report with an already-settled payout', () => {
    mocks.versionsData = [
      { id: 'ver-1', versionNo: 1, status: 'APPROVED', authorUserId: 'insp-user-1' },
    ];
    mocks.paymentStatusData = {
      reportAccepted: false,
      paid: false,
      paymentStatus: 'PENDING',
      amount: 12000000,
      inspectorNetPayout: 8345455,
      payoutStatus: 'PAID',
      payoutReference: 'SEPAY-OUT-FT2401',
      inspectorBankName: 'VCB',
      inspectorBankAccountNumber: '0071001234567',
      inspectorBankAccountHolder: 'PHAM VAN BAY',
    };

    renderStagePage('payout');

    expect(screen.getByText(/Inspector payout settled.*SEPAY-OUT-FT2401/)).toBeTruthy();
    const publishBtn = screen.getByRole('button', { name: 'Publish to Customer' }) as HTMLButtonElement;
    expect(publishBtn.disabled).toBe(false);
    fireEvent.click(publishBtn);
    expect(mocks.publishMutate).toHaveBeenCalledWith(
      { versionId: 'ver-1' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it('keeps ordinary VietQR disabled while showing the payout step for accepted unpaid reports', () => {
    mocks.versionsData = [
      { id: 'ver-1', versionNo: 1, status: 'PUBLISHED', authorUserId: 'insp-user-1' },
    ];
    mocks.paymentStatusData = {
      reportAccepted: true,
      paid: false,
      paymentStatus: 'PAYMENT_DUE',
      amount: 12000000,
      inspectorNetPayout: 10200000,
      payoutStatus: 'PENDING',
    };

    renderStagePage('payout');

    expect(screen.getByText('Awaiting customer payment')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pay Inspector via SePay (VietQR)' }).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Record advance payout' })).toBeNull();
  });

  it('allows ordinary payout after Customer payment when advance details are unavailable', () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = { assignedManagerId: 'mgr-1', occurrences: [{ id: 'occ-1', inspectionId: 'insp-1' }] };
    mocks.paymentStatusData = {
      reportAccepted: true, paid: true, paymentStatus: 'PAID', payoutStatus: 'ELIGIBLE',
      amount: 12000000, inspectorNetPayout: 10200000,
      inspectorBankName: 'VCB', inspectorBankAccountNumber: '00000001', inspectorBankAccountHolder: 'QA',
    };

    renderStagePage('payout');

    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pay Inspector via SePay (VietQR)' }).disabled).toBe(false);
  });

  it('hides advance and disables ordinary payout while an unpaid invoice is still within its term', () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = { assignedManagerId: 'mgr-1', occurrences: [{ id: 'occ-1', inspectionId: 'insp-1' }] };
    mocks.advanceFinanceData = { paymentOverdue: false, payout: { heldForRefund: false } };
    mocks.paymentStatusData = {
      reportAccepted: true, paid: false, paymentStatus: 'PAYMENT_DUE', amount: 12000000,
      inspectorNetPayout: 10200000, commissionAmount: 1800000, commissionRate: 15,
      inspectorBankName: 'VCB', inspectorBankAccountNumber: '00000001', inspectorBankAccountHolder: 'QA',
    };

    renderStagePage('payout');

    expect(screen.queryByRole('button', { name: 'Record advance payout' })).toBeNull();
    expect(screen.getByText('Advance payout is available only after the Customer payment deadline has passed.')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pay Inspector via SePay (VietQR)' }).disabled).toBe(true);
  });

  it('records only the full net payout without enabling ordinary payout while Customer payment is overdue', async () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = {
      assignedManagerId: 'mgr-1',
      occurrences: [{ id: 'occ-1', inspectionId: 'insp-1', remainingInspectorNetPayout: 10200000 }],
    };
    mocks.advanceFinanceData = { paymentOverdue: true, payout: { heldForRefund: false } };
    mocks.paymentStatusData = {
      reportAccepted: true, paid: false, paymentStatus: 'PAYMENT_DUE', amount: 12000000,
      inspectorNetPayout: 10200000, commissionAmount: 1800000, commissionRate: 15,
      inspectorBankName: 'VCB', inspectorBankAccountNumber: '00000001', inspectorBankAccountHolder: 'QA',
    };
    mocks.reserveOccurrencePayoutAdvance.mockResolvedValue({
      payout: { advanceReservation: { id: 'reservation-1', amount: 10200000 } },
    });
    mocks.recordOccurrencePayoutAdvance.mockResolvedValue({});
    renderStagePage('payout');
    fireEvent.click(screen.getByRole('button', { name: 'Record advance payout' }));
    expect(screen.queryByRole('button', { name: 'Save advance payout' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reserve advance payout' }));
    expect(mocks.reserveOccurrencePayoutAdvance).toHaveBeenCalledWith('req-1', 'occ-1');
    const fullAmount = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Advance amount (VND)' });
    expect(fullAmount.readOnly).toBe(true);
    expect(fullAmount.value).toBe('10,200,000 ₫');
    fireEvent.change(screen.getByRole('textbox', { name: 'Transfer reference' }), { target: { value: 'BANK-ADV-1' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), { target: { value: 'Platform funds' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save advance payout' }));
    expect(mocks.recordOccurrencePayoutAdvance).toHaveBeenCalledWith('req-1', 'occ-1', {
      reservationId: 'reservation-1', amount: 10200000, payoutReference: 'BANK-ADV-1', reason: 'Platform funds',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pay Inspector via SePay (VietQR)' }).disabled).toBe(true);
  });

  it('blocks ordinary payout and resumes a reservation after Customer payment on page reload', async () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = { assignedManagerId: 'mgr-1', occurrences: [{ id: 'occ-1', inspectionId: 'insp-1' }] };
    mocks.advanceFinanceData = { paymentOverdue: false, payout: { advanceReservation: { id: 'reserved-paid', amount: 10200000 } } };
    mocks.paymentStatusData = {
      reportAccepted: true, paid: true, paymentStatus: 'PAID', payoutStatus: 'ELIGIBLE',
      amount: 12000000, inspectorNetPayout: 10200000,
      inspectorBankName: 'VCB', inspectorBankAccountNumber: '00000001', inspectorBankAccountHolder: 'QA',
    };
    mocks.cancelOccurrencePayoutAdvanceReservation.mockResolvedValue({});
    renderStagePage('payout');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pay Inspector via SePay (VietQR)' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Resume advance payout' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Advance amount (VND)' }).value).toBe('10,200,000 ₫');
    fireEvent.click(screen.getByRole('button', { name: 'Release reservation' }));
    expect(mocks.cancelOccurrencePayoutAdvanceReservation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm no transfer was made' }));
    expect(mocks.cancelOccurrencePayoutAdvanceReservation).toHaveBeenCalledWith('req-1', 'occ-1', 'reserved-paid');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows Continue to Inspector Payout on Step 3 once Customer has paid and removes obsolete link on Step 4', () => {
    mocks.versionsData = [
      { id: 'ver-1', versionNo: 1, status: 'PUBLISHED', authorUserId: 'insp-user-1' },
    ];
    mocks.paymentStatusData = {
      reportAccepted: true,
      paid: true,
      paymentStatus: 'PAID',
      amount: 12000000,
      depositRate: 30,
      depositStatus: 'PAID',
      depositAmount: 3600000,
      balanceAmount: 8400000,
      commissionRate: 15,
      commissionAmount: 1800000,
      inspectorNetPayout: 10200000,
      payoutStatus: 'PAID',
      payoutReference: 'SEPAY-MOCK-2197385180',
      inspectorBankName: 'MB',
      inspectorBankAccountNumber: '042042004',
      inspectorBankAccountHolder: 'PHAM VAN BAY',
    };

    const { unmount } = renderStagePage('settlement');
    const nextPayoutLink = screen.getByRole('link', { name: 'Continue to Inspector Payout' });
    expect(nextPayoutLink.getAttribute('href')).toBe('/manager/inspections/insp-1/payout');
    unmount();

    renderStagePage('payout');
    expect(screen.getByText('Payout settled')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Continue to Customer Settlement' })).toBeNull();
  });
});
