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
  getManagerFinanceHistoryDetail: vi.fn(),
  downloadPaymentDocument: vi.fn(),
  recordOccurrencePayout: vi.fn(),
  recordOccurrencePayoutAdvance: vi.fn(),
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

vi.mock('@/shared/api/client', () => ({
  api: {
    get: vi.fn(async (path: string) => {
      if (path !== '/contracts/finance-timeline/occ-1') throw new Error(path);
      return {
        data: {
          entries: [{
            kind: 'ADVANCED', amount: 12325000, reference: 'SEPAY-2001781611',
            at: '2026-12-19T12:00:00Z', note: 'SEPAY',
          }],
          proofs: [],
        },
      };
    }),
  },
}));

vi.mock('@/features/contracts/api/contractApi', () => ({
  contractQueryKeys: {
    requests: () => ['contracts', 'requests'] as const,
  },
  contractApi: {
    getCollection: async () => ({ daysOverdue: 3, manualReconciliation: false, advanceStatus: 'READY', orderCode: null, history: [] }),
    listRequests: mocks.listRequests,
    getManagerFinanceHistoryDetail: mocks.getManagerFinanceHistoryDetail,
    recordOccurrencePayout: mocks.recordOccurrencePayout,
    recordOccurrencePayoutAdvance: mocks.recordOccurrencePayoutAdvance,
  },
}));

vi.mock('@/features/inspections/api/inspectionApi', () => ({
  inspectionApi: {
    downloadPaymentDocument: mocks.downloadPaymentDocument,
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
        payoutReference: 'SEPAY-2001234567',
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

  it('keeps payout enabled and hides refund-hold warnings even when payoutHeldForRefund is true', () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = { assignedManagerId: 'mgr-1', occurrences: [{ id: 'occ-1', inspectionId: 'insp-1' }] };
    mocks.paymentStatusData = {
      reportAccepted: true, paid: true, paymentStatus: 'PAID', payoutStatus: 'ELIGIBLE',
      payoutHeldForRefund: true,
      amount: 12000000, inspectorNetPayout: 10200000,
      inspectorBankName: 'VCB', inspectorBankAccountNumber: '00000001', inspectorBankAccountHolder: 'QA',
    };

    renderStagePage('payout');

    expect(screen.queryByText(/Inspector payout is currently on hold/)).toBeNull();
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

  it('enables Pay Inspector via SePay (VietQR) with mock pay when Customer payment is overdue', async () => {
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

    renderStagePage('payout');

    expect(screen.queryByRole('button', { name: 'Record advance payout' })).toBeNull();
    const payBtn = await screen.findByRole<HTMLButtonElement>('button', { name: 'Advance via SePay (VietQR)' });
    expect(payBtn.disabled).toBe(false);

    fireEvent.click(payBtn);
    await waitFor(() => {
      expect(mocks.createSepayPayoutLinkMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Inspector payout VietQR')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Mock pay' }));
    await waitFor(() => {
      expect(mocks.recordOccurrencePayout).toHaveBeenCalledWith('req-1', 'occ-1', {
        payoutReference: 'SEPAY-2001234567',
      });
    });
  });

  it('shows View detailed invoice and Download invoice PDF after payout is settled', async () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = {
      assignedManagerId: 'mgr-1',
      occurrences: [{ id: 'occ-1', inspectionId: 'insp-1', remainingInspectorNetPayout: 0 }],
    };
    mocks.advanceFinanceData = {
      paymentOverdue: true,
      payout: {
        payoutStatus: 'PAID',
        payoutReference: 'SEPAY-2001781611',
        heldForRefund: false,
        advance: {
          amount: 12325000,
          reference: 'SEPAY-2001781611',
          recoveredAmount: 0,
          remainingToPay: 0,
        },
      },
    };
    mocks.paymentStatusData = {
      reportAccepted: true,
      paid: false,
      paymentStatus: 'PAYMENT_DUE',
      amount: 14500000,
      inspectorNetPayout: 12325000,
      commissionAmount: 2175000,
      commissionRate: 15,
      payoutStatus: 'PAID',
      payoutReference: 'SEPAY-2001781611',
      inspectorBankName: 'MBBank',
      inspectorBankAccountNumber: '042042004',
      inspectorBankAccountHolder: 'PHAM VAN BAY',
    };
    mocks.getManagerFinanceHistoryDetail.mockResolvedValue({
      occurrenceId: 'occ-1',
      requestId: 'req-1',
      occurrenceIndex: 1,
      inspectionId: 'insp-1',
      requestDescription: 'Microwave Antenna Inspection',
      assetName: 'Tower A',
      customerName: 'Primary Customer',
      inspectorName: 'Phạm Văn Bay',
      totalContractValue: 14500000,
      finalInvoiceAmount: 14500000,
      depositAllocatedAmount: 4350000,
      settlementPaidAmount: 0,
      commissionRate: 15,
      commissionAmount: 2175000,
      netCommissionAmount: 2175000,
      inspectorNetPayout: 12325000,
      payoutStatus: 'PAID',
      payoutReference: 'SEPAY-2001781611',
      payoutRecordedAt: '2026-12-19T12:00:00Z',
      paymentStatus: 'PAYMENT_DUE',
      paymentMethod: 'SEPAY',
      paymentConfirmedAt: null,
      paymentOverdue: true,
      payoutAdvanceAmount: 12325000,
      payoutAdvanceReference: 'SEPAY-2001781611',
      payoutAdvanceRecordedAt: '2026-12-19T12:00:00Z',
      payoutAdvanceRecoveredAmount: 0,
      remainingInspectorNetPayout: 0,
      refundedAmount: 0,
      inspectorBankName: 'MBBank',
      inspectorBankAccountNumber: '042042004',
      inspectorBankAccountHolder: 'PHAM VAN BAY',
      inspectorBankBranch: null,
      refunds: [],
    });
    mocks.downloadPaymentDocument.mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
    const createObjectUrlSpy = vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:invoice');
    const revokeObjectUrlSpy = vi.spyOn(window.URL, 'revokeObjectURL').mockImplementation(() => {});

    renderStagePage('payout');

    fireEvent.click(screen.getByRole('button', { name: 'View detailed invoice' }));
    await waitFor(() => {
      expect(mocks.getManagerFinanceHistoryDetail).toHaveBeenCalledWith('occ-1');
    });
    expect(await screen.findByText('Platform finance details')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open service request' })).toBeTruthy();
    fireEvent.click(await screen.findByText(/View transaction history/));
    fireEvent.click(screen.getByText('Advance paid', { selector: 'summary *' }));
    expect(screen.getByText('SEPAY-2001781611').closest('details')?.open).toBe(true);

    const [downloadButton] = screen.getAllByRole('button', { name: 'Download payment notice' });
    expect(downloadButton).toBeTruthy();
    fireEvent.click(downloadButton!);
    await waitFor(() => {
      expect(mocks.downloadPaymentDocument).toHaveBeenCalledWith('insp-1');
    });

    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
  });

  it('hides advance payout and warns when occurrence payout record is missing', () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = {
      assignedManagerId: 'mgr-1',
      occurrences: [{ id: 'occ-1', inspectionId: 'insp-1', remainingInspectorNetPayout: 10200000 }],
    };
    mocks.advanceFinanceData = { paymentOverdue: true, payout: null };
    mocks.paymentStatusData = {
      reportAccepted: true, paid: false, paymentStatus: 'PAYMENT_DUE', amount: 12000000,
      inspectorNetPayout: 10200000, commissionAmount: 1800000, commissionRate: 15,
      inspectorBankName: 'VCB', inspectorBankAccountNumber: '00000001', inspectorBankAccountHolder: 'QA',
    };

    renderStagePage('payout');

    expect(screen.queryByRole('button', { name: 'Record advance payout' })).toBeNull();
    expect(screen.getByText('Inspector payout is not available')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pay Inspector via SePay (VietQR)' }).disabled).toBe(true);
  });

  it('disables ordinary payout after Customer payment when occurrence payout record is missing', () => {
    mocks.versionsData = [{ id: 'ver-1', versionNo: 1, status: 'PUBLISHED' }];
    mocks.inspectionData.serviceRequestId = 'req-1';
    mocks.requestData = {
      assignedManagerId: 'mgr-1',
      occurrences: [{ id: 'occ-1', inspectionId: 'insp-1', remainingInspectorNetPayout: 10200000 }],
    };
    mocks.advanceFinanceData = { paymentOverdue: false, payout: null };
    mocks.paymentStatusData = {
      reportAccepted: true, paid: true, paymentStatus: 'PAID', payoutStatus: 'ELIGIBLE',
      amount: 12000000, inspectorNetPayout: 10200000,
      inspectorBankName: 'VCB', inspectorBankAccountNumber: '00000001', inspectorBankAccountHolder: 'QA',
    };

    renderStagePage('payout');

    expect(screen.getByText('Inspector payout is not available')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pay Inspector via SePay (VietQR)' }).disabled).toBe(true);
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
      payoutReference: 'SEPAY-2197385180',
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
