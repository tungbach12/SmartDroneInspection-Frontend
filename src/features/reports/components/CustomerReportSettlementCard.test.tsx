import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetDemoClockState,
  setDemoClockGlobalOffsetMs,
} from '@/shared/utils/demoClock';
import { CustomerReportSettlementCard } from './CustomerReportSettlementCard';
import CustomerReportDeliverablePage from '../pages/CustomerReportDeliverablePage';
import { inspectionApi } from '@/features/inspections/api/inspectionApi';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';

vi.mock('@/features/inspections/api/inspectionApi', () => ({
  inspectionApi: {
    getById: vi.fn(),
    listVersions: vi.fn(),
    listFindings: vi.fn(),
    listEvidence: vi.fn(),
    getReinspectionVerifications: vi.fn(),
    getReportPaymentStatus: vi.fn(),
    downloadPaymentDocument: vi.fn(),
    downloadReport: vi.fn(),
    acceptReport: vi.fn(),
    createSepayPaymentLink: vi.fn(),
    createVnPayPaymentUrl: vi.fn(),
    cancelUnpaidPaymentOrder: vi.fn(),
    requestReportClarification: vi.fn(),
    getAiSummary: vi.fn().mockResolvedValue({
      summary: 'AI summary',
      keyHighlights: [],
      recommendedActions: '',
      overallRisk: 'LOW',
    }),
  },
}));

const mockedApi = vi.mocked(inspectionApi);

describe('CustomerReportSettlementCard & CustomerReportDeliverablePage', () => {
  beforeEach(() => {
    cleanup();
    resetDemoClockState();
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('shows the actual payment method in Step 2 instead of hardcoding Sepay', () => {
    render(
      <LocaleProvider>
        <CustomerReportSettlementCard
          inspectionId="insp-1"
          versionId="ver-1"
          versionNo={1}
          isPaid
          isReportAccepted
          paymentStatus={{
            reportAccepted: true,
            paid: true,
            paymentStatus: 'PAID',
            orderCode: 100045,
            amount: 5000000,
            checkoutUrl: null,
            paymentMethod: 'VNPAY',
          }}
          acceptPending={false}
          sepayPending={false}
          disputeSubmitted={false}
          onAcceptReport={vi.fn()}
          onProceedToSepay={vi.fn()}
          onOpenDispute={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText(/Paid via VNPay/)).toBeTruthy();
    expect(screen.queryByText(/Paid via Sepay/)).toBeNull();
    expect(screen.queryByText(/Official report version/)).toBeNull();
    expect(screen.queryByText('Fulfilment')).toBeNull();
  });

  it('shows exact final balance paid (8,400,000 ₫) instead of 12,000,000 ₫ when a deposit was paid', () => {
    render(
      <LocaleProvider>
        <CustomerReportSettlementCard
          inspectionId="insp-1"
          versionId="ver-1"
          versionNo={1}
          isPaid
          isReportAccepted
          paymentStatus={{
            reportAccepted: true,
            paid: true,
            paymentStatus: 'PAID',
            orderCode: 1154805629,
            amount: 12000000,
            depositRate: 30,
            depositStatus: 'PAID',
            depositAmount: 3600000,
            balanceAmount: 8400000,
            checkoutUrl: null,
            paymentMethod: 'SEPAY',
          }}
          acceptPending={false}
          sepayPending={false}
          disputeSubmitted={false}
          onAcceptReport={vi.fn()}
          onProceedToSepay={vi.fn()}
          onOpenDispute={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Final balance paid')).toBeTruthy();
    expect(screen.queryByText('Total paid')).toBeNull();
    expect(screen.getByText('12,000,000 ₫')).toBeTruthy();
    expect(screen.getAllByText(/8,400,000 ₫/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Order #1154805629 · 8,400,000 ₫/)).toBeTruthy();
  });

  it('shows the exact amount due without assuming a 30% deposit', () => {
    render(
      <LocaleProvider>
        <CustomerReportSettlementCard
          inspectionId="insp-1"
          versionId="ver-1"
          versionNo={1}
          isPaid={false}
          isReportAccepted
          paymentStatus={{
            reportAccepted: true,
            paid: false,
            paymentStatus: 'PAYMENT_DUE',
            orderCode: 100046,
            amount: 8000000,
            depositRate: 25,
            depositStatus: 'PAID',
            depositAmount: 2000000,
            balanceAmount: 6000000,
            checkoutUrl: null,
            paymentMethod: 'SEPAY',
          }}
          acceptPending={false}
          sepayPending={false}
          disputeSubmitted={false}
          onAcceptReport={vi.fn()}
          onProceedToSepay={vi.fn()}
          onProceedToVnPay={vi.fn()}
          onOpenDispute={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Amount to pay')).toBeTruthy();
    expect(screen.queryByText(/70%/)).toBeNull();
    expect(screen.getByText('6,000,000 ₫')).toBeTruthy();
    expect(screen.getByText('8,000,000 ₫')).toBeTruthy();
  });

  it.each([
    [false, 'notice'],
    [true, 'receipt'],
  ] as const)('downloads the correct payment document filename (paid: %s)', async (isPaid, kind) => {
    const downloads: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    vi.stubGlobal('URL', class extends URL {
      static override createObjectURL = () => 'blob:payment-document';
      static override revokeObjectURL = () => undefined;
    });
    mockedApi.downloadPaymentDocument.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }));
    try {
      render(
        <LocaleProvider>
          <CustomerReportSettlementCard
            inspectionId="aabbccdd-1234"
            versionId="ver-1"
            versionNo={1}
            isPaid={isPaid}
            isReportAccepted
            paymentStatus={{
              reportAccepted: true,
              paid: isPaid,
              paymentStatus: isPaid ? 'PAID' : 'PAYMENT_DUE',
              amount: 5000000,
              orderCode: null,
              checkoutUrl: null,
            }}
            acceptPending={false}
            sepayPending={false}
            disputeSubmitted={false}
            onAcceptReport={vi.fn()}
            onProceedToSepay={vi.fn()}
            onOpenDispute={vi.fn()}
          />
        </LocaleProvider>,
      );
      fireEvent.click(screen.getByRole('button', { name: `Download payment ${kind} (PDF)` }));
      await waitFor(() => expect(downloads).toEqual([`SDI-PAY-AABBCCDD-${kind}.pdf`]));
      expect(mockedApi.downloadPaymentDocument).toHaveBeenCalledWith('aabbccdd-1234');
    } finally {
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('offers a payment notice while keeping obsolete helpers and Reset order hidden', () => {
    render(
      <LocaleProvider>
        <CustomerReportSettlementCard
          inspectionId="insp-1"
          versionId="ver-1"
          versionNo={1}
          isPaid={false}
          isReportAccepted
          paymentStatus={{
            reportAccepted: true,
            paid: false,
            paymentStatus: 'PAYMENT_DUE',
            orderCode: 100046,
            amount: 5000000,
            checkoutUrl: null,
            paymentMethod: 'SEPAY',
          }}
          acceptPending={false}
          sepayPending={false}
          disputeSubmitted={false}
          onAcceptReport={vi.fn()}
          onProceedToSepay={vi.fn()}
          onProceedToVnPay={vi.fn()}
          onOpenDispute={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(screen.queryByText(/Official report version/)).toBeNull();
    expect(screen.queryByText(/Official PDF ready/)).toBeNull();
    expect(screen.queryByText('Opens VNPay in a new tab.')).toBeNull();
    expect(screen.queryByText(/Pay within 15 days/)).toBeNull();
    expect(screen.queryByText('Payment Due')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Preview PDF' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'View report' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Download report' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Download payment notice (PDF)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reset order' })).toBeNull();
  });

  it('shows the Overdue badge immediately when the global demo clock crosses paymentDueAt', () => {
    render(
      <LocaleProvider>
        <CustomerReportSettlementCard
          inspectionId="insp-overdue"
          versionId="ver-1"
          versionNo={1}
          isPaid={false}
          isReportAccepted
          paymentStatus={{
            reportAccepted: true,
            paid: false,
            paymentStatus: 'PAYMENT_DUE',
            amount: 5000000,
            orderCode: 100099,
            checkoutUrl: null,
            paymentDueAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
          }}
          acceptPending={false}
          sepayPending={false}
          disputeSubmitted={false}
          onAcceptReport={vi.fn()}
          onProceedToSepay={vi.fn()}
          onOpenDispute={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(screen.queryByText(/days overdue/)).toBeNull();

    act(() => {
      setDemoClockGlobalOffsetMs(5 * 86_400_000);
    });

    expect(screen.getByText('3 days overdue')).toBeTruthy();
  });

  it('allows a manually entered clarification at Step 2 and prompts Step 2 at Step 3 before acceptance', async () => {
    mockedApi.getById.mockResolvedValue({
      id: 'insp-1',
      assetName: 'Bridge A',
      inspectionType: 'INITIAL',
    } as never);
    mockedApi.listVersions.mockResolvedValue([
      {
        id: 'ver-1',
        inspectionReportId: 'rep-1',
        versionNo: 1,
        status: 'PUBLISHED',
        authorUserId: 'u-1',
        submittedAt: null,
        reviewerUserId: null,
        reviewedAt: null,
        returnReason: null,
        publishedAt: '2026-11-20T10:00:00Z',
        createdAt: '2026-11-20T09:00:00Z',
        summary: 'Summary',
        omissionDisclosure: null,
      },
    ]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.getReportPaymentStatus.mockResolvedValue({
      reportAccepted: false,
      paid: false,
      paymentStatus: 'PENDING',
      orderCode: null,
      amount: 5000000,
      checkoutUrl: null,
      paymentMethod: null,
    });
    mockedApi.acceptReport.mockResolvedValue(undefined as never);
    mockedApi.requestReportClarification.mockResolvedValue(undefined as never);

    const reportClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { unmount } = render(
      <LocaleProvider>
        <QueryClientProvider client={reportClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/report']}>
            <Routes>
              <Route path="/client/inspections/:inspectionId">
                <Route
                  path="report"
                  element={<CustomerReportDeliverablePage stage="report" />}
                />
                <Route
                  path="settlement"
                  element={<div>Settlement View</div>}
                />
              </Route>
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    const acceptBtn = await screen.findByRole('button', { name: 'Accept Report' });
    fireEvent.click(screen.getByRole('button', { name: 'File a dispute / Request clarification' }));
    expect(await screen.findByRole('heading', { name: 'File a dispute / Request clarification' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quick fill' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Dispute details or questions' }), {
      target: { value: 'Please clarify the severity rating and facade location.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit dispute request' }));
    await waitFor(() => {
      expect(mockedApi.requestReportClarification).toHaveBeenCalledWith(
        'insp-1',
        'ver-1',
        'Please clarify the severity rating and facade location.',
      );
    });
    expect(await screen.findByText(/You have submitted a dispute\/clarification request/)).toBeTruthy();
    fireEvent.click(acceptBtn);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm & Accept Report' }));
    await waitFor(() => {
      expect(mockedApi.acceptReport).toHaveBeenCalledWith('insp-1', 'ver-1');
    });
    unmount();

    const settlementClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <LocaleProvider>
        <QueryClientProvider client={settlementClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/settlement']}>
            <Routes>
              <Route
                path="/client/inspections/:inspectionId/settlement"
                element={<CustomerReportDeliverablePage stage="settlement" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByText('Accept report in Step 2 to unlock payment.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go to Inspection Report' })).toBeTruthy();
  });

  it('shows the Accepted status chip next to Report details in Step 2 once accepted', async () => {
    mockedApi.getById.mockResolvedValue({
      id: 'insp-1',
      assetName: 'Bridge A',
      inspectionType: 'INITIAL',
    } as never);
    mockedApi.listVersions.mockResolvedValue([
      {
        id: 'ver-1',
        inspectionReportId: 'rep-1',
        versionNo: 1,
        status: 'PUBLISHED',
        authorUserId: 'u-1',
        submittedAt: null,
        reviewerUserId: null,
        reviewedAt: null,
        returnReason: null,
        publishedAt: '2026-11-20T10:00:00Z',
        createdAt: '2026-11-20T09:00:00Z',
        summary: 'Summary',
        omissionDisclosure: null,
      },
    ]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.getReportPaymentStatus.mockResolvedValue({
      reportAccepted: true,
      paid: false,
      paymentStatus: 'PAYMENT_DUE',
      orderCode: 100048,
      amount: 5000000,
      checkoutUrl: null,
      paymentMethod: 'SEPAY',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/report']}>
            <Routes>
              <Route
                path="/client/inspections/:inspectionId/report"
                element={<CustomerReportDeliverablePage stage="report" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByText('Accepted')).toBeTruthy();
    expect(screen.queryByText(/Accepted · v1/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept Report' })).toBeNull();
  });

  it('does not treat ?payment=success as paid when backend payment status is still PAYMENT_DUE', async () => {
    mockedApi.getById.mockResolvedValue({
      id: 'insp-1',
      assetName: 'Bridge A',
      inspectionType: 'INITIAL',
    } as never);
    mockedApi.listVersions.mockResolvedValue([
      {
        id: 'ver-1',
        inspectionReportId: 'rep-1',
        versionNo: 1,
        status: 'PUBLISHED',
        authorUserId: 'u-1',
        submittedAt: null,
        reviewerUserId: null,
        reviewedAt: null,
        returnReason: null,
        publishedAt: '2026-11-20T10:00:00Z',
        createdAt: '2026-11-20T09:00:00Z',
        summary: 'Summary',
        omissionDisclosure: null,
      },
    ]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.getReportPaymentStatus.mockResolvedValue({
      reportAccepted: true,
      paid: false,
      paymentStatus: 'PAYMENT_DUE',
      orderCode: 100047,
      amount: 5000000,
      checkoutUrl: null,
      paymentMethod: 'VNPAY',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/settlement?payment=success']}>
            <Routes>
              <Route
                path="/client/inspections/:inspectionId/settlement"
                element={<CustomerReportDeliverablePage stage="settlement" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(
      await screen.findByText('Confirming payment…'),
    ).toBeTruthy();
    expect(screen.queryByText('Paid & Fulfilled')).toBeNull();
    await waitFor(() => {
      expect(mockedApi.downloadPaymentDocument).not.toHaveBeenCalled();
    });
  });

  it('does not auto-download the receipt PDF when settled with ?payment=success', async () => {
    mockedApi.getById.mockResolvedValue({
      id: 'insp-1',
      assetName: 'Bridge A',
      inspectionType: 'INITIAL',
    } as never);
    mockedApi.listVersions.mockResolvedValue([
      {
        id: 'ver-1',
        inspectionReportId: 'rep-1',
        versionNo: 1,
        status: 'PUBLISHED',
        authorUserId: 'u-1',
        submittedAt: null,
        reviewerUserId: null,
        reviewedAt: null,
        returnReason: null,
        publishedAt: '2026-11-20T10:00:00Z',
        createdAt: '2026-11-20T09:00:00Z',
        summary: 'Summary',
        omissionDisclosure: null,
      },
    ]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.getReportPaymentStatus.mockResolvedValue({
      reportAccepted: true,
      paid: true,
      paymentStatus: 'PAID',
      orderCode: 100047,
      amount: 5000000,
      checkoutUrl: null,
      paymentMethod: 'VNPAY',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/settlement?payment=success']}>
            <Routes>
              <Route
                path="/client/inspections/:inspectionId/settlement"
                element={<CustomerReportDeliverablePage stage="settlement" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByText('Paid & Fulfilled')).toBeTruthy();
    await waitFor(() => {
      expect(mockedApi.downloadPaymentDocument).not.toHaveBeenCalled();
    });
  });

  it('opens MF2 Create inspection request dialog directly on Schedule Re-inspection without a two-option modal', async () => {
    mockedApi.getById.mockResolvedValue({
      id: 'insp-1',
      assetId: 'asset-1',
      assetName: 'Bridge A',
      inspectionType: 'INITIAL',
    } as never);
    mockedApi.listVersions.mockResolvedValue([
      {
        id: 'ver-1',
        inspectionReportId: 'rep-1',
        versionNo: 1,
        status: 'PUBLISHED',
        authorUserId: 'u-1',
        submittedAt: null,
        reviewerUserId: null,
        reviewedAt: null,
        returnReason: null,
        publishedAt: '2026-11-20T10:00:00Z',
        createdAt: '2026-11-20T09:00:00Z',
        summary: 'Summary',
        omissionDisclosure: null,
      },
    ]);
    mockedApi.listFindings.mockResolvedValue([
      {
        id: 'f-1',
        status: 'CONFIRMED',
        isDeleted: false,
      } as never,
    ]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.getReportPaymentStatus.mockResolvedValue({
      reportAccepted: true,
      paid: true,
      paymentStatus: 'PAID',
      orderCode: 100047,
      amount: 5000000,
      checkoutUrl: null,
      paymentMethod: 'VNPAY',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/settlement']}>
            <Routes>
              <Route
                path="/client/inspections/:inspectionId/settlement"
                element={<CustomerReportDeliverablePage stage="settlement" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    const scheduleBtn = await screen.findByRole('button', { name: 'Schedule Re-inspection' });
    fireEvent.click(scheduleBtn);

    expect(await screen.findByText('Create inspection request')).toBeTruthy();
    expect(screen.getByText(/Re-inspection linked to source inspection: Bridge A/)).toBeTruthy();
    expect(screen.queryByText('Quick re-inspection')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start Quick Re-inspection' })).toBeNull();
  });

  it('shows an expired re-inspection verdict and directs the Customer to the original paid report', async () => {
    mockedApi.getById.mockResolvedValue({
      id: 'insp-1',
      assetId: 'asset-1',
      assetName: 'Tower A',
      inspectionType: 'RE_INSPECTION',
      sourceInspectionId: 'source-1',
    } as never);
    mockedApi.listVersions.mockResolvedValue([
      { id: 'ver-1', versionNo: 1, status: 'PUBLISHED', summary: 'Summary' } as never,
    ]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.getReinspectionVerifications.mockResolvedValue([
      { resolutionStatus: 'RESOLVED', validUntil: new Date(Date.now() - 60_000).toISOString() } as never,
    ]);
    mockedApi.getReportPaymentStatus.mockResolvedValue({
      reportAccepted: true,
      paid: true,
      paymentStatus: 'PAID',
      orderCode: 100047,
      amount: 5000000,
      checkoutUrl: null,
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/settlement']}>
            <Routes>
              <Route
                path="/client/inspections/:inspectionId/settlement"
                element={<CustomerReportDeliverablePage stage="settlement" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByText(/Service Payment on the original paid report/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Schedule Re-inspection' })).toBeNull();
  });

  it('displays the remaining balance rather than contract total inside SepayQrDialog when deposit is paid', async () => {
    mockedApi.getById.mockResolvedValue({
      id: 'insp-1',
      assetId: 'asset-1',
      assetName: 'PM-BRIDGE-01',
      inspectionType: 'INITIAL',
    } as never);
    mockedApi.listVersions.mockResolvedValue([
      { id: 'ver-1', versionNo: 1, status: 'PUBLISHED', summary: 'Summary' } as never,
    ]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.getReportPaymentStatus.mockResolvedValue({
      reportAccepted: true,
      paid: false,
      paymentStatus: 'PAYMENT_DUE',
      orderCode: 1615953554,
      amount: 12000000,
      depositRate: 30,
      depositStatus: 'PAID',
      depositAmount: 3600000,
      balanceAmount: 8400000,
      checkoutUrl:
        'https://vietqr.app/img?acc=07723264801&bank=TPB&amount=8400000&des=SDI1615953554&template=compact&holder=TRUONG+THAI+NHU',
      paymentMethod: 'SEPAY',
    });
    mockedApi.createSepayPaymentLink.mockResolvedValue({
      orderCode: 1615953554,
      amount: 8400000,
      paymentLinkId: '1615953554',
      checkoutUrl:
        'https://vietqr.app/img?acc=07723264801&bank=TPB&amount=8400000&des=SDI1615953554&template=compact&holder=TRUONG+THAI+NHU',
      qrCode: 'SDI1615953554',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/client/inspections/insp-1/settlement']}>
            <Routes>
              <Route
                path="/client/inspections/:inspectionId/settlement"
                element={<CustomerReportDeliverablePage stage="settlement" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    const sepayBtn = await screen.findByRole('button', { name: 'Pay with VietQR (Sepay)' });
    fireEvent.click(sepayBtn);

    expect(await screen.findByText('Sepay VietQR payment')).toBeTruthy();
    expect(screen.getAllByText('8,400,000 ₫').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('dialog').textContent).toContain('8,400,000 ₫');
    expect(screen.getByRole('dialog').textContent).not.toContain('12,000,000 ₫');
  });
});
