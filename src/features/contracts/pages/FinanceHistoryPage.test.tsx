import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FinanceHistoryPage from './FinanceHistoryPage';

const mocks = vi.hoisted(() => ({
  roles: ['CUSTOMER'] as string[],
  listCustomer: vi.fn(),
  listInspector: vi.fn(),
  listManager: vi.fn(),
  getCustomerDetail: vi.fn(),
  getInspectorDetail: vi.fn(),
  getManagerDetail: vi.fn(),
  recordPayout: vi.fn(),
  createSepayPayoutLink: vi.fn(),
}));

vi.mock('@/features/auth/store/authStore', () => ({
  useAuthStore: (selector: (state: { roles: string[] }) => unknown) => selector({ roles: mocks.roles }),
}));

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({
    locale: 'en',
    t: (value: string) => value,
    formatNumber: (value: number) => new Intl.NumberFormat('en-US').format(value),
    formatDate: (value: string | Date) => String(value),
    formatDateTime: (value: string) => value,
  }),
}));

vi.mock('../api/contractApi', () => ({
  contractQueryKeys: {
    requests: () => ['contracts', 'requests'] as const,
  },
  contractApi: {
    listCustomerFinanceHistory: mocks.listCustomer,
    listInspectorFinanceHistory: mocks.listInspector,
    listManagerFinanceHistory: mocks.listManager,
    getCustomerFinanceHistoryDetail: mocks.getCustomerDetail,
    getInspectorFinanceHistoryDetail: mocks.getInspectorDetail,
    getManagerFinanceHistoryDetail: mocks.getManagerDetail,
    recordOccurrencePayout: mocks.recordPayout,
    createOccurrenceSepayPayoutLink: mocks.createSepayPayoutLink,
  },
}));

function renderPage(mode?: 'revenue' | 'payouts') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter><FinanceHistoryPage mode={mode} /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('finance history page', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.roles = ['CUSTOMER'];
    mocks.listCustomer.mockResolvedValue({
      content: [{
        occurrenceId: 'occ-1', requestId: 'req-1', occurrenceIndex: 1,
        requestDescription: 'Bridge inspection', assetId: 'asset-1', assetName: 'North Bridge',
        counterpartyId: 'ins-1', counterpartyName: 'Inspector One', currency: 'VND',
        amount: 2500000, status: 'PAID', paymentMethod: 'PAYOS', reference: 'REF-1', confirmedAt: '2026-11-14T10:00:00Z',
      }], totalElements: 1, page: 0, size: 20,
    });
    mocks.listInspector.mockResolvedValue({ content: [], totalElements: 0, page: 0, size: 20 });
    mocks.getCustomerDetail.mockResolvedValue({
      occurrenceId: 'occ-1', requestId: 'req-1', occurrenceIndex: 1, currency: 'VND',
      paymentAmount: 2500000, paymentStatus: 'PAID', serviceBaseAmount: 2300000,
      vatAmount: 200000, paymentConfirmedAt: '2026-11-14T10:00:00Z',
      refunds: [], payment: { status: 'PAID', method: 'PAYOS', reference: 'REF-1' },
    });
    mocks.getInspectorDetail.mockResolvedValue({
      occurrenceId: 'occ-2', requestId: 'req-1', occurrenceIndex: 2, currency: 'VND',
      paymentStatus: 'PAID', serviceBaseAmount: 2000000, commissionAmount: 100000,
      inspectorNetPayout: 1900000, payoutStatus: 'PAID', payoutReference: 'PAYOUT-1',
      payoutRecordedAt: '2026-11-14T11:00:00Z', payment: { status: 'PAID', method: 'PAYOS' },
    });
  });

  it('shows customer payment history without inspector column or internal fields', async () => {
    renderPage();
    expect(await screen.findByText('North Bridge')).toBeTruthy();
    expect(screen.queryByText('Inspector One')).toBeNull();
    fireEvent.click(screen.getByText('North Bridge'));
    expect(await screen.findByText('Payment details')).toBeTruthy();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/2,500,000/)).toBeTruthy();
    expect(within(dialog).queryByText('Payment reference')).toBeNull();
    expect(within(dialog).queryByText('Refund status')).toBeNull();
    expect(mocks.getCustomerDetail).toHaveBeenCalledWith('occ-1');
  });

  it('shows Inspector payout history and only labels net payout as received', async () => {
    mocks.roles = ['INSPECTOR'];
    mocks.listInspector.mockResolvedValue({
      content: [{
        occurrenceId: 'occ-2', requestId: 'req-1', occurrenceIndex: 2,
        requestDescription: 'Roof inspection', assetId: 'asset-2', assetName: 'West Roof',
        counterpartyId: 'customer-1', counterpartyName: 'Customer One', currency: 'VND',
        amount: 1900000, status: 'PAID', paymentMethod: 'PAYOS', reference: 'PAYOUT-1', confirmedAt: '2026-11-14T11:00:00Z',
      }], totalElements: 1, page: 0, size: 20,
    });
    renderPage();
    expect((await screen.findAllByText('Payout history')).length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByText('West Roof'));
    expect(await screen.findByText('Payout details')).toBeTruthy();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/1,900,000/)).toBeTruthy();
    expect(within(dialog).getByText('Net received')).toBeTruthy();
    expect(within(dialog).getByText('Service base')).toBeTruthy();
    expect(mocks.getInspectorDetail).toHaveBeenCalledWith('occ-2');
  });

  it('shows Manager platform inflow and commission history with detail breakdown', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 1,
        totalCustomerPaid: 15000000,
        totalRefunded: 0,
        netPlatformInflow: 15000000,
        totalCommissionEarned: 2045455,
        totalVatAmount: 1363636,
        totalTncnWithheld: 1159091,
        totalInspectorNetPayout: 10431818,
        paidInspectorPayout: 10431818,
        pendingInspectorPayout: 0,
      },
      content: [{
        occurrenceId: 'occ-3', requestId: 'req-3', occurrenceIndex: 1,
        requestDescription: 'VSIP II Roof', assetId: 'asset-3', assetName: 'Kho lanh VSIP II',
        customerId: 'cust-1', customerName: 'Customer Demo', inspectorId: 'ins-1', inspectorName: 'Nguyen Minh Tuan',
        currency: 'VND', customerPaidAmount: 15000000, serviceBaseAmount: 13636364,
        vatRate: 10, vatAmount: 1363636, commissionRate: 15, commissionAmount: 2045455, netCommissionAmount: 2045455,
        tncnRate: 10, tncnAmount: 1159091, inspectorNetPayout: 10431818, refundedAmount: 0, netPlatformInflow: 15000000,
        paymentStatus: 'PAID', paymentMethod: 'VNPAY', paymentReference: 'VN-1', paymentConfirmedAt: '2026-11-10T10:00:00Z',
        payoutStatus: 'PAID', payoutReference: 'PAYOUT-3', payoutRecordedAt: '2026-11-12T10:00:00Z',
      }],
      customerAvatarUrls: { 'cust-1': 'data:image/png;base64,AAAA' },
      totalElements: 1, page: 0, size: 20,
    });
    mocks.getManagerDetail.mockResolvedValue({
      occurrenceId: 'occ-3', requestId: 'req-3', occurrenceIndex: 1, currency: 'VND',
      totalPrice: 15000000, paymentAmount: 15000000, paymentStatus: 'PAID', serviceBaseAmount: 13636364,
      vatRate: 10, vatAmount: 1363636, commissionRate: 15, commissionAmount: 2045455,
      inspectorGrossPayout: 11590909, tncnRate: 10, tncnAmount: 1159091, inspectorNetPayout: 10431818,
      payoutStatus: 'PAID', payoutReference: 'PAYOUT-3', payoutRecordedAt: '2026-11-12T10:00:00Z',
      paymentConfirmedAt: '2026-11-10T10:00:00Z', refunds: [],
      payment: { status: 'PAID', method: 'VNPAY', reference: 'VN-1' },
    });
    renderPage();
    expect(await screen.findByText('Kho lanh VSIP II')).toBeTruthy();
    const customerCell = screen.getByText('Customer Demo').closest('td');
    expect(customerCell?.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(screen.getByText('Commission earned')).toBeTruthy();
    fireEvent.click(screen.getByText('Kho lanh VSIP II'));
    expect(await screen.findByText('Platform finance details')).toBeTruthy();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText(/2,045,455/).length).toBeGreaterThan(0);
    expect(mocks.listManager).toHaveBeenCalledWith(0, 20, 'REVENUE');
    expect(mocks.getManagerDetail).toHaveBeenCalledWith('occ-3');
  });

  it('lets Manager filter eligible payouts and generate SePay VietQR payout dialog inside Finance drawer', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 0,
        totalCustomerPaid: 0,
        totalRefunded: 0,
        netPlatformInflow: 0,
        totalCommissionEarned: 0,
        totalVatAmount: 0,
        totalTncnWithheld: 927273,
        totalInspectorNetPayout: 8345454,
        paidInspectorPayout: 0,
        pendingInspectorPayout: 8345454,
      },
      content: [{
        occurrenceId: 'occ-4', requestId: 'req-4', occurrenceIndex: 1,
        requestDescription: 'Highlands survey', assetId: 'asset-4', assetName: 'Highlands Coffee',
        customerId: 'cust-1', customerName: 'Sai Gon Infra', inspectorId: 'ins-2', inspectorName: 'Do Thi Phi Cong',
        currency: 'VND', customerPaidAmount: 0, serviceBaseAmount: 10909091,
        vatRate: 10, vatAmount: 1090909, commissionRate: 15, commissionAmount: 1636364, netCommissionAmount: 1636364,
        tncnRate: 10, tncnAmount: 927273, inspectorNetPayout: 8345454, refundedAmount: 0, netPlatformInflow: 0,
        paymentStatus: 'PENDING', paymentMethod: null, paymentReference: null, paymentConfirmedAt: null,
        payoutStatus: 'ELIGIBLE', payoutReference: null, payoutRecordedAt: null, payoutUpdatedAt: '2026-11-24T05:00:00Z',
      }],
      totalElements: 1, page: 0, size: 20,
    });
    mocks.getManagerDetail.mockResolvedValue({
      occurrenceId: 'occ-4', requestId: 'req-4', occurrenceIndex: 1, currency: 'VND',
      totalPrice: 12000000, paymentAmount: null, paymentStatus: 'PENDING', serviceBaseAmount: 10909091,
      vatRate: 10, vatAmount: 1090909, commissionRate: 15, commissionAmount: 1636364,
      inspectorGrossPayout: 9272727, tncnRate: 10, tncnAmount: 927273, inspectorNetPayout: 8345454,
      payoutStatus: 'ELIGIBLE', payoutReference: null, payoutRecordedAt: null,
      paymentConfirmedAt: null, refunds: [],
      payment: { status: 'PENDING', method: null, reference: null },
      payout: {
        inspectorId: 'ins-2',
        status: 'ELIGIBLE',
        reference: null,
        recordedAt: null,
        bankName: 'Vietcombank',
        bankAccountNumber: '0071001234567',
        bankAccountHolder: 'DO THI PHI CONG',
      },
    });
    mocks.createSepayPayoutLink.mockResolvedValue({
      orderCode: 200999888,
      amount: 8345454,
      paymentLinkId: 'payout-200999888',
      checkoutUrl: 'https://vietqr.app/img?acc=0071001234567&bank=VCB&amount=8345454&des=SDIPAY200999888',
      qrCode: 'SDIPAY200999888',
    });

    renderPage('payouts');
    expect(await screen.findByText('Highlands Coffee')).toBeTruthy();
    expect(mocks.listManager).toHaveBeenCalledWith(0, 20, 'PAYOUTS');
    fireEvent.mouseDown(screen.getByLabelText('Status'));
    fireEvent.click(await screen.findByRole('option', { name: 'Payout eligible (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Settle payout' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText(/0071001234567/)).toBeTruthy();
    expect(within(drawer).getByText(/Vietcombank \(VCB\)/)).toBeTruthy();
    expect(within(drawer).queryByPlaceholderText('Bank transfer reference (e.g. UNC-VCB-20261110)')).toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Pay Inspector via SePay (VietQR)' }));
    expect(await screen.findByText('Inspector payout VietQR')).toBeTruthy();
    expect(mocks.createSepayPayoutLink).toHaveBeenCalledWith('req-4', 'occ-4');
    expect(screen.getByText('SDIPAY200999888')).toBeTruthy();
  });

  it('supports search, payment method filter, status filter, sorting, and clear filters on Manager revenue', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 2,
        totalCustomerPaid: 25000000,
        totalRefunded: 2000000,
        netPlatformInflow: 23000000,
        totalCommissionEarned: 3500000,
        totalVatAmount: 2000000,
        totalTncnWithheld: 1500000,
        totalInspectorNetPayout: 14000000,
        paidInspectorPayout: 14000000,
        pendingInspectorPayout: 0,
      },
      content: [
        {
          occurrenceId: 'occ-rev-1', requestId: 'req-rev-1', occurrenceIndex: 1,
          requestDescription: 'Solar array audit', assetId: 'a-1', assetName: 'Solar Plant Alpha',
          customerId: 'c-1', customerName: 'Alpha Energy', inspectorId: 'i-1', inspectorName: 'Inspector A',
          currency: 'VND', customerPaidAmount: 10000000, serviceBaseAmount: 9090909,
          vatRate: 10, vatAmount: 909091, commissionRate: 15, commissionAmount: 1363636, netCommissionAmount: 1363636,
          tncnRate: 10, tncnAmount: 772727, inspectorNetPayout: 6954546, refundedAmount: 2000000, netPlatformInflow: 8000000,
          paymentStatus: 'PAID', paymentMethod: 'VNPAY', paymentReference: 'VNP-999', paymentConfirmedAt: '2026-11-10T10:00:00Z',
          payoutStatus: 'PAID', payoutReference: 'PAYOUT-1', payoutRecordedAt: '2026-11-11T10:00:00Z',
        },
        {
          occurrenceId: 'occ-rev-2', requestId: 'req-rev-2', occurrenceIndex: 1,
          requestDescription: 'Tower facade scan', assetId: 'a-2', assetName: 'Saigon Tower B',
          customerId: 'c-2', customerName: 'Metro Holdings', inspectorId: 'i-2', inspectorName: 'Inspector B',
          currency: 'VND', customerPaidAmount: 15000000, serviceBaseAmount: 13636364,
          vatRate: 10, vatAmount: 1363636, commissionRate: 15, commissionAmount: 2045455, netCommissionAmount: 2045455,
          tncnRate: 10, tncnAmount: 1159091, inspectorNetPayout: 10431818, refundedAmount: 0, netPlatformInflow: 15000000,
          paymentStatus: 'PAID', paymentMethod: 'SEPAY', paymentReference: 'SEP-123', paymentConfirmedAt: '2026-11-12T10:00:00Z',
          payoutStatus: 'PAID', payoutReference: 'PAYOUT-2', payoutRecordedAt: '2026-11-13T10:00:00Z',
        },
      ],
      totalElements: 2, page: 0, size: 20,
    });

    renderPage('revenue');
    expect(await screen.findByText('Solar Plant Alpha')).toBeTruthy();
    expect(screen.getByText('Saigon Tower B')).toBeTruthy();
    const customerCell = screen.getByText('Alpha Energy').closest('td');
    expect(customerCell?.textContent).toContain('AE');
    expect(customerCell?.querySelector('img')).toBeNull();
    expect(screen.getByText('Showing 2 of 2')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search revenue' }), { target: { value: 'SEP-123' } });
    expect(await screen.findByText('Saigon Tower B')).toBeTruthy();
    expect(screen.queryByText('Solar Plant Alpha')).toBeNull();
    expect(mocks.listManager).toHaveBeenCalledWith(0, 100, 'REVENUE');

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(await screen.findByText('Solar Plant Alpha')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText('Method'));
    fireEvent.click(await screen.findByRole('option', { name: 'VNPAY' }));
    expect(await screen.findByText('Solar Plant Alpha')).toBeTruthy();
    expect(screen.queryByText('Saigon Tower B')).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search revenue' }), { target: { value: 'nomatch' } });
    expect(await screen.findByText('No matching revenue records')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Saigon Tower B')).toBeTruthy();
  });

  it('supports filtering Manager payouts by Inspector and shows status counts', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 2,
        totalCustomerPaid: 20000000,
        totalRefunded: 0,
        netPlatformInflow: 20000000,
        totalCommissionEarned: 3000000,
        totalVatAmount: 1800000,
        totalTncnWithheld: 1500000,
        totalInspectorNetPayout: 13700000,
        paidInspectorPayout: 6700000,
        pendingInspectorPayout: 7000000,
      },
      content: [
        {
          occurrenceId: 'occ-pay-1', requestId: 'req-pay-1', occurrenceIndex: 1,
          requestDescription: 'East bridge', assetId: 'a-10', assetName: 'East Bridge',
          customerId: 'c-10', customerName: 'Infra Co', inspectorId: 'ins-1', inspectorName: 'Pham Van Bay',
          currency: 'VND', customerPaidAmount: 10000000, serviceBaseAmount: 9090909,
          vatRate: 10, vatAmount: 909091, commissionRate: 15, commissionAmount: 1363636, netCommissionAmount: 1363636,
          tncnRate: 10, tncnAmount: 772727, inspectorNetPayout: 7000000, refundedAmount: 0, netPlatformInflow: 10000000,
          paymentStatus: 'PAID', paymentMethod: 'VNPAY', paymentReference: 'VN-10', paymentConfirmedAt: '2026-11-10T10:00:00Z',
          payoutStatus: 'ELIGIBLE', payoutReference: null, payoutRecordedAt: null,
        },
        {
          occurrenceId: 'occ-pay-2', requestId: 'req-pay-2', occurrenceIndex: 1,
          requestDescription: 'West port', assetId: 'a-11', assetName: 'West Port',
          customerId: 'c-11', customerName: 'Port Co', inspectorId: 'ins-2', inspectorName: 'Do Thi Phi Cong',
          currency: 'VND', customerPaidAmount: 10000000, serviceBaseAmount: 9090909,
          vatRate: 10, vatAmount: 909091, commissionRate: 15, commissionAmount: 1363636, netCommissionAmount: 1363636,
          tncnRate: 10, tncnAmount: 772727, inspectorNetPayout: 6700000, refundedAmount: 0, netPlatformInflow: 10000000,
          paymentStatus: 'PAID', paymentMethod: 'SEPAY', paymentReference: 'SP-11', paymentConfirmedAt: '2026-11-11T10:00:00Z',
          payoutStatus: 'PAID', payoutReference: 'PAYOUT-22', payoutRecordedAt: '2026-11-12T10:00:00Z',
        },
      ],
      totalElements: 2, page: 0, size: 20,
    });

    renderPage('payouts');
    expect(await screen.findByText('East Bridge')).toBeTruthy();
    expect(screen.getByText('Eligible for payout')).toBeTruthy();
    expect(screen.getByText('Settled payouts')).toBeTruthy();
    expect(screen.getByText('Total net payout')).toBeTruthy();
    expect(screen.getByText('49% settled')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText('Status'));
    expect(await screen.findByRole('option', { name: 'All statuses (2)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Payout settled (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: 'All statuses (2)' }));

    fireEvent.mouseDown(screen.getByLabelText('Inspector'));
    fireEvent.click(await screen.findByRole('option', { name: 'Do Thi Phi Cong' }));
    expect(await screen.findByText('West Port')).toBeTruthy();
    expect(screen.queryByText('East Bridge')).toBeNull();
  });

  it('shows Customer online contract deposits (SEPAY and VNPAY) with View receipt & Download proof', async () => {
    mocks.roles = ['CLIENT'];
    mocks.listCustomer.mockResolvedValue({
      content: [],
      contractDeposits: [
        {
          requestId: 'req-dep-1',
          requestDescription: 'Main tower survey',
          assetId: 'asset-1',
          assetName: 'MF2 Demo Tower',
          customerId: 'cust-1',
          customerName: 'Demo Customer',
          currency: 'VND',
          depositRate: 30,
          amount: 4500000,
          depositMethod: 'SEPAY',
          reference: 'SP-DEP-01',
          receiptFileName: 'contract-deposit-receipt-req-dep-.pdf',
          confirmedAt: '2026-11-28T09:00:00Z',
        },
        {
          requestId: 'req-dep-2',
          requestDescription: 'Annex structural audit',
          assetId: 'asset-2',
          assetName: 'MF2 Demo Annex',
          customerId: 'cust-1',
          customerName: 'Demo Customer',
          currency: 'VND',
          depositRate: 30,
          amount: 9000000,
          depositMethod: 'VNPAY',
          reference: 'VNP-LIVE-2026-01',
          receiptFileName: 'contract-deposit-receipt-req-dep-.pdf',
          confirmedAt: '2026-11-29T10:55:00Z',
        },
      ],
      totalElements: 0,
      page: 0,
      size: 20,
    });

    renderPage();
    expect(await screen.findByText('Contract deposits (upfront)')).toBeTruthy();
    expect(screen.getByText('MF2 Demo Tower')).toBeTruthy();
    expect(screen.getByText('MF2 Demo Annex')).toBeTruthy();
    expect(screen.getByText('SP-DEP-01')).toBeTruthy();
    expect(screen.getByText('VNP-LIVE-2026-01')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'View receipt' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Download' })).toHaveLength(2);
    expect(screen.queryByText('No payment history yet')).toBeNull();
  });

  it('shows Manager online contract deposits with transaction proof alongside flight settlements', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 1,
        totalCustomerPaid: 10000000,
        totalRefunded: 0,
        netPlatformInflow: 10000000,
        totalCommissionEarned: 1500000,
        totalVatAmount: 909091,
        totalTncnWithheld: 750000,
        totalInspectorNetPayout: 6840909,
        paidInspectorPayout: 0,
        pendingInspectorPayout: 6840909,
      },
      content: [
        {
          occurrenceId: 'occ-rev-1',
          requestId: 'req-rev-1',
          occurrenceIndex: 1,
          requestDescription: 'East bridge flight',
          assetId: 'a-1',
          assetName: 'East Bridge',
          customerId: 'c-1',
          customerName: 'Infra Co',
          inspectorId: 'ins-1',
          inspectorName: 'Inspector A',
          currency: 'VND',
          customerPaidAmount: 10000000,
          serviceBaseAmount: 9090909,
          vatRate: 10,
          vatAmount: 909091,
          commissionRate: 15,
          commissionAmount: 1363636,
          netCommissionAmount: 1363636,
          tncnRate: 10,
          tncnAmount: 772727,
          inspectorNetPayout: 6954546,
          refundedAmount: 0,
          netPlatformInflow: 10000000,
          paymentStatus: 'PAID',
          paymentMethod: 'VNPAY',
          paymentReference: 'VN-1',
          paymentConfirmedAt: '2026-11-10T10:00:00Z',
          payoutStatus: 'ELIGIBLE',
          payoutReference: null,
          payoutRecordedAt: null,
        },
      ],
      contractDeposits: [
        {
          requestId: 'req-dep-sepay',
          requestDescription: 'West plant deposit',
          assetId: 'a-2',
          assetName: 'West Plant',
          customerId: 'c-2',
          customerName: 'Plant Co',
          currency: 'VND',
          depositRate: 30,
          amount: 3000000,
          depositMethod: 'SEPAY',
          reference: 'SP-WEST-01',
          receiptFileName: 'contract-deposit-receipt-req-dep-.pdf',
          confirmedAt: '2026-11-29T10:00:00Z',
        },
      ],
      totalElements: 1,
      page: 0,
      size: 20,
    });

    renderPage();
    expect(await screen.findByText('Contract deposits (upfront)')).toBeTruthy();
    expect(screen.getByText('Flight settlements')).toBeTruthy();
    expect(screen.getByText('West Plant')).toBeTruthy();
    expect(screen.getByText('SP-WEST-01')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View receipt' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
  });
});
