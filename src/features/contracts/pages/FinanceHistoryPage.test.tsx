import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AuthUser } from '@/features/auth/store/authStore';
import FinanceHistoryPage from './FinanceHistoryPage';

const mocks = vi.hoisted(() => ({
  roles: ['CUSTOMER'] as string[],
  user: null as AuthUser | null,
  listCustomer: vi.fn(),
  listInspector: vi.fn(),
  listManager: vi.fn(),
  getCustomerDetail: vi.fn(),
  getInspectorDetail: vi.fn(),
  getManagerDetail: vi.fn(),
  getCollection: vi.fn(),
  getRequest: vi.fn(),
  listRequests: vi.fn(),
  listAdminInvoices: vi.fn(),
  recordPayout: vi.fn(),
  createSepayPayoutLink: vi.fn(),
  downloadDepositReceipt: vi.fn(),
  downloadContractStatement: vi.fn(),
  downloadPaymentDocument: vi.fn(),
}));

vi.mock('@/features/auth/store/authStore', () => ({
  useAuthStore: (selector: (state: { roles: string[]; user: AuthUser | null }) => unknown) =>
    selector({ roles: mocks.roles, user: mocks.user }),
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
    request: (id: string) => ['contracts', 'request', id] as const,
  },
  contractApi: {
    refundReview: async () => ({
      eligible: true, amount: 2500000, history: [], days: 7, deadline: null, inspectorPaid: false,
    }),
    listCustomerFinanceHistory: mocks.listCustomer,
    listInspectorFinanceHistory: mocks.listInspector,
    listManagerFinanceHistory: mocks.listManager,
    getCustomerFinanceHistoryDetail: mocks.getCustomerDetail,
    getInspectorFinanceHistoryDetail: mocks.getInspectorDetail,
    getManagerFinanceHistoryDetail: mocks.getManagerDetail,
    getCollection: mocks.getCollection,
    getRequest: mocks.getRequest,
    listRequests: mocks.listRequests,
    listAdminInvoices: mocks.listAdminInvoices,
    recordOccurrencePayout: mocks.recordPayout,
    createOccurrenceSepayPayoutLink: mocks.createSepayPayoutLink,
    downloadDepositReceipt: mocks.downloadDepositReceipt,
    downloadContractStatement: mocks.downloadContractStatement,
  },
}));

vi.mock('@/features/inspections/api/inspectionApi', () => ({
  inspectionApi: {
    downloadPaymentDocument: mocks.downloadPaymentDocument,
  },
}));

function renderPage(mode?: 'revenue' | 'payouts', initialPath = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}><FinanceHistoryPage mode={mode} /></MemoryRouter>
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
    mocks.user = null;
    mocks.listCustomer.mockResolvedValue({
      content: [{
        occurrenceId: 'occ-1', requestId: 'req-1', occurrenceIndex: 1,
        requestDescription: 'Bridge inspection', assetId: 'asset-1', assetName: 'North Bridge',
        counterpartyId: 'ins-1', counterpartyName: 'Inspector One', currency: 'VND',
        amount: 2500000, status: 'PAID', paymentMethod: 'PAYOS', reference: 'REF-1', confirmedAt: '2026-11-14T10:00:00Z',
      }], totalElements: 1, page: 0, size: 20,
    });
    mocks.listInspector.mockResolvedValue({ content: [], totalElements: 0, page: 0, size: 20 });
    mocks.getRequest.mockResolvedValue(null);
    mocks.listRequests.mockResolvedValue([]);
    mocks.listAdminInvoices.mockResolvedValue([]);
    mocks.downloadDepositReceipt.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    mocks.downloadContractStatement.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    mocks.downloadPaymentDocument.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    mocks.getCustomerDetail.mockResolvedValue({
      occurrenceId: 'occ-1', requestId: 'req-1', occurrenceIndex: 1, currency: 'VND',
      totalPrice: 2500000, paymentAmount: 2500000, paymentStatus: 'PAID',
      paymentConfirmedAt: '2026-11-14T10:00:00Z',
      refunds: [], payment: { status: 'PAID', method: 'PAYOS', reference: 'REF-1' },
    });
    mocks.getInspectorDetail.mockResolvedValue({
      occurrenceId: 'occ-2', requestId: 'req-1', occurrenceIndex: 2, currency: 'VND',
      totalPrice: 2000000, paymentStatus: 'PAID', commissionAmount: 100000,
      inspectorNetPayout: 1900000, payoutStatus: 'PAID', payoutReference: 'PAYOUT-1',
      payoutRecordedAt: '2026-11-14T11:00:00Z', payment: { status: 'PAID', method: 'PAYOS' },
    });
  });

  it('counts the same pending deposits and settlements shown in the amount due', async () => {
    mocks.listRequests.mockResolvedValue([
      { id: 'deposit', assetName: 'Warehouse', depositStatus: 'PENDING', depositAmount: 3300000, depositRate: 30 },
      { id: 'waived', assetName: 'Office', depositStatus: 'PENDING', depositAmount: 0, depositRate: 0 },
    ]);
    mocks.listCustomer.mockResolvedValue({
      content: [], page: 0, totalElements: 0, size: 100,
      pendingItems: Array.from({ length: 4 }, (_, i) => ({
        occurrenceId: 'occ-' + i, requestId: 'req-' + i, occurrenceIndex: 1,
        assetName: 'Bridge ' + i, currency: 'VND', amount: 7700000, status: 'OVERDUE',
      })),
    });
    renderPage();
    expect(await screen.findByText('5 due items')).toBeTruthy();
    expect(screen.getByText('34,100,000 ₫')).toBeTruthy();
    const table = within(screen.getAllByRole('table')[0]!);
    expect(table.getAllByRole('row')).toHaveLength(5);
    expect(table.getAllByText('Overdue')).toHaveLength(4);
    expect(table.getByRole('button', { name: 'View details' })).toBeTruthy();
  });

  it('shows customer payment history without inspector column or internal fields', async () => {
    renderPage();
    expect(screen.queryByRole('tab', { name: 'Platform commission' })).toBeNull();
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    expect(await screen.findByText('North Bridge')).toBeTruthy();
    expect(screen.queryByText('Inspector One')).toBeNull();
    fireEvent.click(screen.getByText('North Bridge'));
    expect(await screen.findByText('Payment details')).toBeTruthy();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText(/2,500,000/).length).toBeGreaterThan(0);
    expect(within(dialog).queryByText('Payment reference')).toBeNull();
    expect(within(dialog).queryByText('Refund status')).toBeNull();
    expect(await within(dialog).findByText('Request full refund')).toBeTruthy();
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
    expect(within(dialog).getByText('Contract value')).toBeTruthy();
    expect(mocks.getInspectorDetail).toHaveBeenCalledWith('occ-2');
  });

  it('lets the Inspector edit or reset saved payout bank details without a Quick fill action', async () => {
    mocks.roles = ['INSPECTOR'];
    mocks.user = {
      id: 'ins-1',
      email: 'inspector@example.test',
      fullName: 'Inspector Test',
      roles: ['INSPECTOR'],
      payoutBankName: 'MB',
      payoutBankAccountNumber: '123456789',
      payoutBankAccountHolder: 'INSPECTOR TEST',
    };
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit bank account' }));
    const dialog = within(await screen.findByRole('dialog'));
    const accountNumber = dialog.getByRole<HTMLInputElement>('textbox', {
      name: /Bank account number/,
    });
    expect(accountNumber.value).toBe('123456789');
    expect(dialog.queryByRole('button', { name: 'Quick fill' })).toBeNull();

    fireEvent.change(accountNumber, { target: { value: '987654321' } });
    expect(accountNumber.value).toBe('987654321');
    expect(dialog.getByRole<HTMLButtonElement>('button', { name: 'Save payout bank details' }).disabled)
      .toBe(false);
    fireEvent.click(dialog.getByRole('button', { name: 'Reset' }));
    expect(accountNumber.value).toBe('123456789');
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
        totalCommissionEarned: 2250000,
        totalInspectorNetPayout: 12750000,
        paidInspectorPayout: 12750000,
        pendingInspectorPayout: 0,
      },
      content: [{
        occurrenceId: 'occ-3', requestId: 'req-3', occurrenceIndex: 1,
        requestDescription: 'VSIP II Roof', assetId: 'asset-3', assetName: 'Kho lanh VSIP II',
        customerId: 'cust-1', customerName: 'Customer Demo', inspectorId: 'ins-1', inspectorName: 'Nguyen Minh Tuan',
        currency: 'VND', customerPaidAmount: 15000000,
        commissionRate: 15, commissionAmount: 2250000, netCommissionAmount: 2250000,
        inspectorNetPayout: 12750000, refundedAmount: 0, netPlatformInflow: 15000000,
        paymentStatus: 'PAID', paymentMethod: 'VNPAY', paymentReference: 'VN-1', paymentConfirmedAt: '2026-11-10T10:00:00Z',
        payoutStatus: 'PAID', payoutReference: 'PAYOUT-3', payoutRecordedAt: '2026-11-12T10:00:00Z',
      }],
      customerAvatarUrls: { 'cust-1': 'data:image/png;base64,AAAA' },
      totalElements: 1, page: 0, size: 20,
    });
    mocks.getManagerDetail.mockResolvedValue({
      occurrenceId: 'occ-3', requestId: 'req-3', occurrenceIndex: 1, currency: 'VND',
      totalPrice: 15000000, paymentAmount: 15000000, paymentStatus: 'PAID',
      commissionRate: 15, commissionAmount: 2250000,
      inspectorNetPayout: 12750000,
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
    expect(within(dialog).getAllByText(/2,250,000/).length).toBeGreaterThan(0);
    expect(mocks.listManager).toHaveBeenCalledWith(0, 20, 'CASH',{});
    expect(mocks.getManagerDetail).toHaveBeenCalledWith('occ-3');
  });

  it('shows platform commission after refund deductions and groups settled inspections across pages', async () => {
    mocks.roles = ['MANAGER'];
    const roof = {
      requestId: 'req-roof', assetName: 'West Roof', requestDescription: 'Roof inspection',
      customerName: 'Customer One', currency: 'VND', paymentStatus: 'PAID',
    };
    const first = {
      ...roof, occurrenceId: 'occ-roof-1', occurrenceIndex: 1, commissionAmount: 1500000, netCommissionAmount: 1000000,
    };
    const second = {
      ...roof, occurrenceId: 'occ-roof-2', occurrenceIndex: 2, commissionAmount: 500000, netCommissionAmount: 500000,
    };
    const bridge = {
      ...roof, requestId: 'req-bridge', occurrenceId: 'occ-bridge', assetName: 'North Bridge',
      requestDescription: 'Bridge inspection', commissionAmount: 800000, netCommissionAmount: 800000,
    };
    const summary = {
      currency: 'VND', transactionCount: 4, totalCustomerPaid: 15000000, totalRefunded: 500000,
      netPlatformInflow: 14500000, totalCommissionEarned: 2300000, totalInspectorNetPayout: 0,
      paidInspectorPayout: 0, pendingInspectorPayout: 0,
    };
    mocks.listManager.mockImplementation(async (page: number) => ({
      summary, content: page === 0 ? [first, bridge] : [second], totalElements: 3, page, size: 2,
    }));

    renderPage(undefined, '/manager/finance-history?tab=orders');
    fireEvent.click(await screen.findByRole('tab', { name: 'Platform commission' }));

    const panel = within(await screen.findByRole('tabpanel', { name: 'Platform commission' }));
    expect(panel.getByRole('group', { name: /Total platform commission.*2,300,000/ })).toBeTruthy();
    const roofRow = within(panel.getByRole('row', { name: /West Roof/ }));
    expect(roofRow.getByText(/^2,000,000\s*₫$/)).toBeTruthy();
    expect(roofRow.getByText(/^500,000\s*₫$/)).toBeTruthy();
    expect(roofRow.getByText(/^1,500,000\s*₫$/)).toBeTruthy();
    expect(mocks.listManager).toHaveBeenCalledWith(1, 100, 'REVENUE');

    fireEvent.click(roofRow.getByRole('button', { name: 'Commission details: West Roof' }));
    const breakdown = within(await screen.findByRole('dialog', { name: 'Commission details' }));
    expect(breakdown.getByText(/Inspection #1/)).toBeTruthy();
    expect(breakdown.getByText(/Inspection #2/)).toBeTruthy();
    expect(breakdown.getByText(/^1,000,000\s*₫$/)).toBeTruthy();
    expect(breakdown.queryByText('North Bridge')).toBeNull();
    expect(breakdown.getByRole('link', { name: 'Open contract' }).getAttribute('href')).toBe('/manager/contracts?requestId=req-roof');
    fireEvent.click(breakdown.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.change(panel.getByRole('textbox', { name: 'Search by asset, request, or customer' }), {
      target: { value: 'North Bridge' },
    });
    expect(panel.queryByRole('row', { name: /West Roof/ })).toBeNull();
    expect(panel.getByRole('row', { name: /North Bridge/ })).toBeTruthy();
    expect(panel.getByRole('group', { name: /Total platform commission.*2,300,000/ })).toBeTruthy();
  });

  it('does not present a partial commission total when an earnings page fails', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValueOnce({
      summary: { currency: 'VND', totalCommissionEarned: 500000 },
      content: [], totalElements: 2, page: 0, size: 1,
    }).mockRejectedValueOnce(new Error('Unavailable'));

    renderPage(undefined, '/manager/finance-history?tab=commission');

    expect((await screen.findByRole('alert')).textContent).toContain('Unable to load platform commission.');
    expect(screen.queryByText('Total platform commission')).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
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
        totalInspectorNetPayout: 10200000,
        paidInspectorPayout: 0,
        pendingInspectorPayout: 10200000,
      },
      content: [{
        occurrenceId: 'occ-4', requestId: 'req-4', occurrenceIndex: 1,
        requestDescription: 'Highlands survey', assetId: 'asset-4', assetName: 'Highlands Coffee',
        customerId: 'cust-1', customerName: 'Sai Gon Infra', inspectorId: 'ins-2', inspectorName: 'Do Thi Phi Cong',
        currency: 'VND', customerPaidAmount: 0,
        commissionRate: 15, commissionAmount: 1800000, netCommissionAmount: 1800000,
        inspectorNetPayout: 10200000, refundedAmount: 0, netPlatformInflow: 0,
        paymentStatus: 'PENDING', paymentMethod: null, paymentReference: null, paymentConfirmedAt: null,
        payoutStatus: 'ELIGIBLE', payoutReference: null, payoutRecordedAt: null, payoutUpdatedAt: '2026-11-24T05:00:00Z',
      }],
      totalElements: 1, page: 0, size: 20,
    });
    mocks.getManagerDetail.mockResolvedValue({
      occurrenceId: 'occ-4', requestId: 'req-4', occurrenceIndex: 1, currency: 'VND',
      totalPrice: 12000000, paymentAmount: null, paymentStatus: 'PENDING',
      commissionRate: 15, commissionAmount: 1800000,
      inspectorNetPayout: 10200000,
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
      amount: 10200000,
      paymentLinkId: 'payout-200999888',
      checkoutUrl: 'https://vietqr.app/img?acc=0071001234567&bank=VCB&amount=10200000&des=SDIPAY200999888',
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
        totalCommissionEarned: 3750000,
        totalInspectorNetPayout: 21250000,
        paidInspectorPayout: 21250000,
        pendingInspectorPayout: 0,
      },
      content: [
        {
          occurrenceId: 'occ-rev-1', requestId: 'req-rev-1', occurrenceIndex: 1,
          requestDescription: 'Solar array audit', assetId: 'a-1', assetName: 'Solar Plant Alpha',
          customerId: 'c-1', customerName: 'Alpha Energy', inspectorId: 'i-1', inspectorName: 'Inspector A',
          currency: 'VND', customerPaidAmount: 10000000,
          commissionRate: 15, commissionAmount: 1500000, netCommissionAmount: 1500000,
          inspectorNetPayout: 8500000, refundedAmount: 2000000, netPlatformInflow: 8000000,
          paymentStatus: 'PAID', paymentMethod: 'VNPAY', paymentReference: 'VNP-999', paymentConfirmedAt: '2026-11-10T10:00:00Z',
          payoutStatus: 'PAID', payoutReference: 'PAYOUT-1', payoutRecordedAt: '2026-11-11T10:00:00Z',
        },
        {
          occurrenceId: 'occ-rev-2', requestId: 'req-rev-2', occurrenceIndex: 1,
          requestDescription: 'Tower facade scan', assetId: 'a-2', assetName: 'Saigon Tower B',
          customerId: 'c-2', customerName: 'Metro Holdings', inspectorId: 'i-2', inspectorName: 'Inspector B',
          currency: 'VND', customerPaidAmount: 15000000,
          commissionRate: 15, commissionAmount: 2250000, netCommissionAmount: 2250000,
          inspectorNetPayout: 12750000, refundedAmount: 0, netPlatformInflow: 15000000,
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
    expect(screen.getByText('2 records')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search revenue' }), { target: { value: 'SEP-123' } });
    expect(await screen.findByText('Saigon Tower B')).toBeTruthy();
    expect(screen.queryByText('Solar Plant Alpha')).toBeNull();
    expect(mocks.listManager).toHaveBeenCalledWith(0, 20, 'CASH',{search:'SEP-123'});

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(await screen.findByText('Solar Plant Alpha')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText('Method'));
    fireEvent.click(await screen.findByRole('option', { name: 'VNPay' }));
    expect(await screen.findByText('Solar Plant Alpha')).toBeTruthy();
    expect(screen.queryByText('Saigon Tower B')).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search revenue' }), { target: { value: 'nomatch' } });
    expect(await screen.findByText('No matching revenue records')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Saigon Tower B')).toBeTruthy();
  });

  it.each([0, 170000])('shows Manager payout summaries and filters with %i VND on hold', async (onHoldAmount) => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 2,
        totalCustomerPaid: 20000000,
        totalRefunded: 0,
        netPlatformInflow: 20000000,
        totalCommissionEarned: 3000000,
        totalInspectorNetPayout: 17000000,
        paidInspectorPayout: 8330000,
        pendingInspectorPayout: 8500000 + onHoldAmount,
      },
      content: [
        {
          occurrenceId: 'occ-pay-1', requestId: 'req-pay-1', occurrenceIndex: 1,
          requestDescription: 'East bridge', assetId: 'a-10', assetName: 'East Bridge',
          customerId: 'c-10', customerName: 'Infra Co', inspectorId: 'ins-1', inspectorName: 'Pham Van Bay',
          currency: 'VND', customerPaidAmount: 10000000,
          commissionRate: 15, commissionAmount: 1500000, netCommissionAmount: 1500000,
          inspectorNetPayout: 8500000, refundedAmount: 0, netPlatformInflow: 10000000,
          paymentStatus: 'PAID', paymentMethod: 'VNPAY', paymentReference: 'VN-10', paymentConfirmedAt: '2026-11-10T10:00:00Z',
          payoutStatus: 'ELIGIBLE', payoutReference: null, payoutRecordedAt: null,
        },
        {
          occurrenceId: 'occ-pay-2', requestId: 'req-pay-2', occurrenceIndex: 1,
          requestDescription: 'West port', assetId: 'a-11', assetName: 'West Port',
          customerId: 'c-11', customerName: 'Port Co', inspectorId: 'ins-2', inspectorName: 'Do Thi Phi Cong',
          currency: 'VND', customerPaidAmount: 10000000,
          commissionRate: 15, commissionAmount: 1500000, netCommissionAmount: 1500000,
          inspectorNetPayout: 8500000, refundedAmount: 0, netPlatformInflow: 10000000,
          paymentStatus: 'PAID', paymentMethod: 'SEPAY', paymentReference: 'SP-11', paymentConfirmedAt: '2026-11-11T10:00:00Z',
          payoutStatus: 'PAID', payoutReference: 'PAYOUT-22', payoutRecordedAt: '2026-11-12T10:00:00Z',
        },
      ],
      totalElements: 2, page: 0, size: 20,
    });

    renderPage('payouts');
    expect(await screen.findByText('East Bridge')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Eligible for payout: 8,500,000\u00A0₫' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Settled payouts: 8,330,000\u00A0₫' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Total net payout: 17,000,000\u00A0₫' })).toBeTruthy();
    expect(screen.queryByText('cleared for VietQR disbursement')).toBeNull();
    expect(screen.queryByText('completed bank transfers')).toBeNull();
    expect(screen.queryByText('total inspector net obligation')).toBeNull();
    if (onHoldAmount > 0) {
      expect(screen.getByText('On hold: 170,000 ₫')).toBeTruthy();
    } else {
      expect(screen.queryByText(/^On hold:/)).toBeNull();
    }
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
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    expect(await screen.findByText('MF2 Demo Tower')).toBeTruthy();
    expect(screen.getByText('MF2 Demo Annex')).toBeTruthy();
    expect(screen.getAllByText('Deposit (30%)')).toHaveLength(2);
    expect(screen.getByText('SP-DEP-01')).toBeTruthy();
    expect(screen.getByText('VNP-LIVE-2026-01')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Contract deposit & reconciliation' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Download' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Open contract' })).toHaveLength(2);
    expect(screen.queryByText('No payment history yet')).toBeNull();
  });

  it('renders Manager unified payment ledger combining 30% contract deposits and remaining 70% settlements with type filters and deposit reconciliation dialog', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 2,
        totalCustomerPaid: 10000000,
        totalRefunded: 0,
        netPlatformInflow: 10000000,
        totalCommissionEarned: 1500000,
        totalInspectorNetPayout: 8500000,
        paidInspectorPayout: 0,
        pendingInspectorPayout: 8500000,
        totalDepositCollected: 3000000,
        totalSettlementCollected: 7000000,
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
          customerPaidAmount: 7000000,
          totalContractValue: 10000000,
          depositAllocatedAmount: 3000000,
          settlementPaidAmount: 7000000,
          commissionRate: 15,
          commissionAmount: 1500000,
          netCommissionAmount: 1500000,
          inspectorNetPayout: 8500000,
          refundedAmount: 0,
          netPlatformInflow: 7000000,
          paymentStatus: 'PAID',
          paymentMethod: 'VNPAY',
          paymentReference: 'VN-7M-1',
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
          contractTotalAmount: 10000000,
          occurrenceCount: 1,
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
    mocks.getRequest.mockResolvedValue({
      id: 'req-dep-sepay',
      occurrences: [
        {
          id: 'occ-dep-1',
          occurrenceIndex: 1,
          status: 'ASSIGNED',
          totalPrice: 10000000,
          paymentStatus: 'PAYMENT_DUE',
          depositAllocatedAmount: 3000000,
        },
      ],
    });

    renderPage('revenue');
    expect(await screen.findByText('West Plant')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Revenue & cashflow' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Order reconciliation' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Inspector payouts' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Gateway audit log' })).toBeNull();
    expect(screen.getByText('East Bridge')).toBeTruthy();
    expect(screen.getByText('Collected (Net cash)')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Collected (Net cash): 10,000,000\u00A0₫' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Commission earned: 1,500,000\u00A0₫' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Inspector payments: 0\u00A0₫' })).toBeTruthy();
    expect(screen.queryByText(/Deposits:.*Remaining balance:/)).toBeNull();
    expect(screen.queryByText(/Recognized upon 100% occurrence settlement/i)).toBeNull();
    expect(screen.queryByText(/Deposit held · Awaiting settlement/i)).toBeNull();
    expect(screen.getByText(/2 payments/)).toBeTruthy();
    expect(screen.getByText('SP-WEST-01')).toBeTruthy();
    expect(screen.getByText('VN-7M-1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'View details' })).toHaveLength(2);

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Type' }));
    expect(await screen.findByRole('option', { name: 'All types (2)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Contract deposit (1)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Remaining settlement (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: 'Contract deposit (1)' }));
    expect(screen.getByText('West Plant')).toBeTruthy();
    expect(screen.queryByText('East Bridge')).toBeNull();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Type' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Remaining settlement (1)' }));
    expect(screen.getByText('East Bridge')).toBeTruthy();
    expect(screen.queryByText('West Plant')).toBeNull();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Type' }));
    fireEvent.click(await screen.findByRole('option', { name: 'All types (2)' }));
    fireEvent.click(screen.getByText('West Plant'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Contract deposit & reconciliation')).toBeTruthy();
    expect(within(dialog).getByText('1. Upfront contract deposit')).toBeTruthy();
    expect(within(dialog).getByText('2. Remaining balance & settlement schedule')).toBeTruthy();
    expect(await within(dialog).findByText('Occurrence #1')).toBeTruthy();
  });

  it.each(['MANAGER', 'ADMIN'])('shows negative net cash for a full Inspector payout before Customer settlement (%s)', async (role) => {
    mocks.roles = [role];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND', transactionCount: 1, totalCustomerPaid: 3300000,
        totalRefunded: 0, netPlatformInflow: 3300000, totalCommissionEarned: 0,
        totalInspectorNetPayout: 9350000, paidInspectorPayout: 9350000,
        pendingInspectorPayout: 0, totalDepositCollected: 3300000, totalSettlementCollected: 0,
      },
      content: [], totalElements: 0, page: 0, size: 20,
    });

    renderPage('revenue');
    expect(await screen.findByRole('group', { name: 'Collected (Net cash): 3,300,000 ₫' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Net cash after Inspector payouts: -6,050,000 ₫' })).toBeTruthy();
  });

  it('shows non-zero Manager KPI cash inflow when only 30% upfront deposits are paid and zero settlements have closed yet', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 1,
        totalCustomerPaid: 30000000,
        totalRefunded: 0,
        netPlatformInflow: 30000000,
        totalCommissionEarned: 0,
        totalInspectorNetPayout: 0,
        paidInspectorPayout: 0,
        pendingInspectorPayout: 0,
        totalDepositCollected: 30000000,
        totalSettlementCollected: 0,
      },
      content: [],
      contractDeposits: [
        {
          requestId: 'req-10-flights',
          requestDescription: '10-flight recurring contract',
          assetId: 'a-10',
          assetName: 'Alinbabaa Tower',
          customerId: 'c-10',
          customerName: 'Customer Alpha',
          currency: 'VND',
          contractTotalAmount: 100000000,
          occurrenceCount: 10,
          depositRate: 30,
          amount: 30000000,
          depositMethod: 'SEPAY',
          reference: 'SEPAY-MOCK-30M',
          receiptFileName: 'contract-deposit-receipt-30m.pdf',
          confirmedAt: '2026-12-01T08:00:00Z',
        },
      ],
      totalElements: 0,
      page: 0,
      size: 20,
    });

    renderPage('revenue');
    expect(await screen.findByText('Alinbabaa Tower')).toBeTruthy();
    expect(screen.getByText('10 occurrences')).toBeTruthy();
    expect(screen.getByText(/1 payment/)).toBeTruthy();
    expect(screen.getAllByText(/30,000,000/).length).toBeGreaterThan(0);
    expect(screen.queryByText('No revenue records yet')).toBeNull();
  });

  it('renders Customer deposit cards cleanly without fixed table colgroups on narrow mobile viewports', async () => {
    mocks.roles = ['CLIENT'];
    mocks.listCustomer.mockResolvedValue({
      content: [],
      contractDeposits: [
        {
          requestId: 'req-mob-1',
          requestDescription: '3 buildings · Inspection',
          assetId: 'asset-mob-1',
          assetName: 'Commercial Mall B',
          customerId: 'cust-1',
          customerName: 'Demo Customer',
          currency: 'VND',
          depositRate: 30,
          amount: 15750000,
          depositMethod: 'SEPAY',
          reference: 'SEPAY-MOCK-01',
          receiptFileName: 'contract-deposit-receipt-c08d80aa.pdf',
          confirmedAt: '2026-12-09T08:07:00Z',
        },
      ],
      totalElements: 0,
      page: 0,
      size: 20,
    });

    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    try {
      renderPage();
      fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
      expect(await screen.findByText('Commercial Mall B')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Contract deposit & reconciliation' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Open contract' })).toBeTruthy();
      expect(document.querySelector('colgroup')).toBeNull();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('paginates Customer contract deposits 10 per page with PaginationFooter', async () => {
    mocks.roles = ['CLIENT'];
    const deposits = Array.from({ length: 12 }, (_, index) => {
      const num = String(index + 1).padStart(2, '0');
      const day = String(20 - index).padStart(2, '0');
      return {
        requestId: `req-page-${num}`,
        requestDescription: `Contract #${num}`,
        assetId: `asset-page-${num}`,
        assetName: `Deposit Asset ${num}`,
        customerId: 'cust-1',
        customerName: 'Demo Customer',
        currency: 'VND',
        depositRate: 30,
        amount: 3000000,
        depositMethod: 'SEPAY',
        reference: `SEP-PG-${num}`,
        receiptFileName: `contract-deposit-receipt-${num}.pdf`,
        confirmedAt: `2026-12-${day}T08:00:00Z`,
      };
    });

    mocks.listCustomer.mockResolvedValue({
      content: [],
      contractDeposits: deposits,
      totalElements: 0,
      page: 0,
      size: 20,
    });

    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    expect(await screen.findByText('Deposit Asset 01')).toBeTruthy();
    expect(screen.getByText('Showing 1–10 of 12')).toBeTruthy();
    expect(screen.queryByText('Deposit Asset 11')).toBeNull();

    const page2Button = screen.getByRole('button', { name: 'Go to page 2' });
    fireEvent.click(page2Button);
    expect(await screen.findByText('Deposit Asset 11')).toBeTruthy();
    expect(screen.getByText('Deposit Asset 12')).toBeTruthy();
    expect(screen.getByText('Showing 11–12 of 12')).toBeTruthy();
    expect(screen.queryByText('Deposit Asset 01')).toBeNull();
  });

  it('lets Customer open contract reconciliation bill from deposit row and download combined Service invoice PDF', async () => {
    mocks.roles = ['CUSTOMER'];
    const createUrlSpy = vi.fn().mockReturnValue('blob:mock-pdf');
    const revokeUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createUrlSpy, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeUrlSpy, configurable: true });

    mocks.listCustomer.mockResolvedValue({
      content: [],
      contractDeposits: [
        {
          requestId: 'req-bill-1',
          requestDescription: 'Warehouse inspection',
          assetId: 'asset-bill-1',
          assetName: 'Cold Storage Binh Duong',
          customerId: 'cust-1',
          customerName: 'Demo Customer',
          currency: 'VND',
          contractTotalAmount: 10000000,
          occurrenceCount: 1,
          depositRate: 30,
          amount: 3000000,
          depositMethod: 'SEPAY',
          reference: 'SEPAY-MOCK-300',
          receiptFileName: 'contract-deposit-receipt-req-bill.pdf',
          confirmedAt: '2026-12-08T12:50:00Z',
        },
      ],
      totalElements: 0,
      page: 0,
      size: 20,
    });
    mocks.getRequest.mockResolvedValue({
      id: 'req-bill-1',
      requestType: 'ONE_TIME',
      occurrences: [
        {
          id: 'occ-bill-1',
          occurrenceIndex: 1,
          status: 'ASSIGNED',
          inspectionId: 'insp-bill-1',
          totalPrice: 10000000,
          depositAllocatedAmount: 3000000,
          paymentStatus: 'PAID',
          payment: {
            status: 'PAID',
            depositStatus: 'PAID',
            depositRate: 30,
            depositAmount: 3000000,
            balanceAmount: 7000000,
          },
        },
      ],
    });

    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    fireEvent.click(await screen.findByText('Cold Storage Binh Duong'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Contract deposit & reconciliation')).toBeTruthy();
    expect(await within(dialog).findByText('Total paid')).toBeTruthy();
    expect(within(dialog).getByText('Inspection flight')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Download receipt (PDF)' }));
    expect(mocks.downloadPaymentDocument).toHaveBeenCalledWith('insp-bill-1');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Download statement (PDF)' }));
    expect(mocks.downloadContractStatement).toHaveBeenCalledWith('req-bill-1');
  });

  it('shows Customer deposit deduction, final balance settled, and PDF receipt download in Flight settlements detail', async () => {
    mocks.roles = ['CUSTOMER'];
    mocks.listCustomer.mockResolvedValue({
      content: [
        {
          occurrenceId: 'occ-set-1',
          requestId: 'req-set-1',
          occurrenceIndex: 1,
          requestDescription: 'Roof survey',
          assetId: 'asset-set-1',
          assetName: 'Solar Plant South',
          counterpartyId: 'ins-1',
          counterpartyName: 'Inspector One',
          currency: 'VND',
          amount: 7000000,
          status: 'PAID',
          paymentMethod: 'SEPAY',
          reference: 'SP-7M-1',
          confirmedAt: '2026-12-09T10:00:00Z',
        },
      ],
      contractDeposits: [],
      totalElements: 1,
      page: 0,
      size: 20,
    });
    mocks.getCustomerDetail.mockResolvedValue({
      occurrenceId: 'occ-set-1',
      requestId: 'req-set-1',
      occurrenceIndex: 1,
      currency: 'VND',
      totalPrice: 10000000,
      paymentAmount: 7000000,
      paymentStatus: 'PAID',
      paymentConfirmedAt: '2026-12-09T10:00:00Z',
      refunds: [],
      payment: {
        status: 'PAID',
        method: 'SEPAY',
        reference: 'SP-7M-1',
        depositStatus: 'PAID',
        depositRate: 30,
        depositAmount: 3000000,
        balanceAmount: 7000000,
      },
    });
    mocks.getRequest.mockResolvedValue({
      id: 'req-set-1',
      occurrences: [
        {
          id: 'occ-set-1',
          occurrenceIndex: 1,
          status: 'ASSIGNED',
          inspectionId: 'insp-set-1',
        },
      ],
    });

    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    fireEvent.click(await screen.findByText('Solar Plant South'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Total paid')).toBeTruthy();
    expect(within(dialog).getByText('Deposit deducted (30%)')).toBeTruthy();
    expect(within(dialog).getAllByText('Final balance settled').length).toBeGreaterThan(0);
    expect(await within(dialog).findByRole('button', { name: 'Download receipt (PDF)' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Open inspection' })).toBeTruthy();
    expect(within(dialog).queryByText('Payment reference')).toBeNull();
  });

  it('renders Customer By Order UI-first consolidated view with expandable deposit + settlement bill and direct PDF statement download', async () => {
    mocks.roles = ['CUSTOMER'];
    const createUrlSpy = vi.fn().mockReturnValue('blob:mock-statement');
    const revokeUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createUrlSpy, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeUrlSpy, configurable: true });

    mocks.listCustomer.mockResolvedValue({
      content: [],
      contractDeposits: [],
      pendingItems: [],
      totalElements: 0,
      page: 0,
      size: 20,
    });
    mocks.listRequests.mockResolvedValue([
      {
        id: 'req-order-1',
        ownerCustomerId: 'cust-1',
        assetId: 'asset-1',
        assetName: 'Phu My Cable Bridge',
        description: 'Recurring bridge inspection',
        requestType: 'RECURRING',
        status: 'CONTRACT_SIGNED',
        acceptedQuoteId: 'q-1',
        contractFileName: 'signed.pdf',
        depositRate: 30,
        depositStatus: 'PAID',
        depositAmount: 6000000,
        depositMethod: 'SEPAY',
        depositReference: 'SP-DEP-6M',
        depositConfirmedAt: '2026-12-01T08:00:00Z',
        occurrences: [
          {
            id: 'occ-o1',
            occurrenceIndex: 1,
            status: 'ASSIGNED',
            inspectionId: 'insp-o1',
            totalPrice: 10000000,
            depositAllocatedAmount: 3000000,
            paymentStatus: 'PAID',
            paymentConfirmedAt: '2026-12-05T10:00:00Z',
            reportAcceptedAt: '2026-12-05T09:00:00Z',
            payment: {
              status: 'PAID',
              depositStatus: 'PAID',
              depositRate: 30,
              depositAmount: 3000000,
              balanceAmount: 7000000,
            },
          },
          {
            id: 'occ-o2',
            occurrenceIndex: 2,
            status: 'ASSIGNED',
            inspectionId: '7b499ce2-0337-4eda-8091-eeba5161ab58',
            totalPrice: 10000000,
            depositAllocatedAmount: 3000000,
            paymentStatus: 'PAYMENT_DUE',
            reportAcceptedAt: '2026-12-10T09:00:00Z',
            payment: {
              status: 'PAYMENT_DUE',
              depositStatus: 'PAID',
              depositRate: 30,
              depositAmount: 3000000,
              balanceAmount: 7000000,
            },
          },
        ],
      },
    ]);

    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Billing & Payments' })).toBeTruthy();
    expect(await screen.findByText('Phu My Cable Bridge')).toBeTruthy();
    const search = screen.getByLabelText('Search orders');
    fireEvent.change(search, { target: { value: 'INV-FFFFFFFF' } });
    expect(screen.queryByText('Phu My Cable Bridge')).toBeNull();
    fireEvent.change(search, { target: { value: ' inv-7b499ce2 ' } });
    expect(screen.getByText('Phu My Cable Bridge')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'View order details' }));
    const orderDialog = await screen.findByRole('dialog');
    expect(within(orderDialog).getByText(/Flight #1/)).toBeTruthy();
    expect(within(orderDialog).getByText(/Flight #2/)).toBeTruthy();
    expect(within(orderDialog).getByRole('button', { name: 'Copy invoice code INV-7B499CE2' })).toBeTruthy();
    expect(within(orderDialog).getByText(/Sepay \(VietQR\) · .*2026.*\d{1,2}:\d{2}/i)).toBeTruthy();
    expect(within(orderDialog).getByText(/10,000,000\s*₫.*−.*3,000,000\s*₫.*2026.*\d{1,2}:\d{2}/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Download statement (PDF)' })[0]!);
    expect(mocks.downloadContractStatement).toHaveBeenCalledWith('req-order-1');
  });

  it('finds an unpaid admin invoice even when the assignment registry omits occurrences', async () => {
    mocks.roles = ['ADMIN'];
    mocks.listManager.mockResolvedValue({ content: [], totalElements: 0, page: 0, size: 100 });
    mocks.listRequests.mockResolvedValue([
      { id: 'req-unpaid', assetName: 'Harbor', occurrences: [], depositStatus: 'PAID', depositAmount: 3300000 },
    ]);
    mocks.listAdminInvoices.mockResolvedValue([{
      requestId: 'req-unpaid', id: 'occ-1', inspectionId: '7b499ce2-0337-4eda-8091-eeba5161ab58',
      occurrenceIndex: 1, status: 'ASSIGNED', paymentStatus: 'PAYMENT_DUE', totalPrice: 11000000,
    }]);
    renderPage('revenue', '/admin/finance-history?tab=orders');
    fireEvent.change(await screen.findByLabelText('Search orders'), { target: { value: 'INV-7B499CE2' } });
    expect(await screen.findByText('Harbor')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'View order details' }));
    expect(await screen.findByText('INV-7B499CE2')).toBeTruthy();
  });

  it('renders Admin Finance oversight in strictly read-only mode with Order reconciliation and Gateway audit shortcut', async () => {
    mocks.roles = ['ADMIN'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 1,
        totalCustomerPaid: 10000000,
        totalRefunded: 0,
        netPlatformInflow: 10000000,
        totalCommissionEarned: 1500000,
        totalInspectorNetPayout: 8500000,
        paidInspectorPayout: 8500000,
        pendingInspectorPayout: 0,
        totalDepositCollected: 3000000,
        totalSettlementCollected: 7000000,
      },
      content: [
        {
          occurrenceId: 'occ-adm-1',
          requestId: 'req-adm-1',
          occurrenceIndex: 1,
          requestDescription: 'Port crane audit',
          assetId: 'a-adm-1',
          assetName: 'Cat Lai Port',
          customerId: 'c-1',
          customerName: 'Port Logistics',
          inspectorId: 'i-1',
          inspectorName: 'Inspector One',
          currency: 'VND',
          customerPaidAmount: 7000000,
          totalContractValue: 10000000,
          depositAllocatedAmount: 3000000,
          settlementPaidAmount: 7000000,
          commissionRate: 15,
          commissionAmount: 1500000,
          netCommissionAmount: 1500000,
          inspectorNetPayout: 8500000,
          refundedAmount: 0,
          netPlatformInflow: 7000000,
          paymentStatus: 'PAID',
          paymentMethod: 'VNPAY',
          paymentReference: 'VN-ADM-1',
          paymentConfirmedAt: '2026-12-01T10:00:00Z',
          payoutStatus: 'PAID',
          payoutReference: 'PO-ADM-1',
          payoutRecordedAt: '2026-12-02T10:00:00Z',
        },
      ],
      contractDeposits: [],
      totalElements: 1,
      page: 0,
      size: 20,
    });

    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Finance oversight' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Gateway audit log' }).getAttribute('href')).toBe(
      '/admin/audit-logs?tab=gateway',
    );
    expect(await screen.findByText('Cat Lai Port')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Inspector payouts' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Order reconciliation' }));
    expect(await screen.findByText('Cat Lai Port')).toBeTruthy();
  });

  it('merges deposits and settlements in Customer unified Transactions ledger with Type filter without zeroing due count', async () => {
    mocks.roles = ['CUSTOMER'];
    mocks.listCustomer.mockResolvedValue({
      content: [
        {
          occurrenceId: 'occ-u1',
          requestId: 'req-u1',
          occurrenceIndex: 1,
          requestDescription: 'Unified settlement row',
          assetId: 'asset-u1',
          assetName: 'Can Tho Bridge',
          counterpartyId: 'ins-1',
          counterpartyName: 'Inspector One',
          currency: 'VND',
          amount: 8400000,
          status: 'PAID',
          paymentMethod: 'SEPAY',
          reference: 'SP-SET-84',
          confirmedAt: '2026-12-09T10:00:00Z',
        },
      ],
      contractDeposits: [
        {
          requestId: 'req-u2',
          requestDescription: 'Unified deposit row',
          assetId: 'asset-u2',
          assetName: 'VSIP II Cold Storage',
          customerId: 'cust-1',
          customerName: 'Demo Customer',
          currency: 'VND',
          depositRate: 30,
          amount: 2790000,
          depositMethod: 'SEPAY',
          reference: 'SP-DEP-279',
          confirmedAt: '2026-12-08T10:00:00Z',
        },
      ],
      pendingItems: [
        {
          occurrenceId: 'occ-due-u1',
          requestId: 'req-due-u1',
          occurrenceIndex: 1,
          assetId: 'asset-due-u1',
          assetName: 'Phu My Bridge',
          currency: 'VND',
          amount: 8400000,
          status: 'PAYMENT_DUE',
        },
      ],
      totalElements: 1,
      page: 0,
      size: 100,
    });

    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    expect(await screen.findByText('Can Tho Bridge')).toBeTruthy();
    expect(screen.getByText('VSIP II Cold Storage')).toBeTruthy();
    expect(screen.getByText('Showing 1–2 of 2')).toBeTruthy();
    expect(screen.getByText('1 due items')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText('Type'));
    fireEvent.click(await screen.findByRole('option', { name: /Contract deposits \(30%\)/ }));
    expect(screen.queryByText('Can Tho Bridge')).toBeNull();
    expect(screen.getByText('VSIP II Cold Storage')).toBeTruthy();
    expect(screen.getByText('1 due items')).toBeTruthy();
  });

  it('manager finance hub distinguishes advance payouts and shows unrecovered advances on cashflow KPI', async () => {
    mocks.roles = ['MANAGER'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 1,
        totalCustomerPaid: 10000000,
        totalRefunded: 0,
        netPlatformInflow: 10000000,
        totalCommissionEarned: 1500000,
        totalInspectorNetPayout: 20825000,
        paidInspectorPayout: 12325000,
        pendingInspectorPayout: 8500000,
        totalDepositCollected: 0,
        totalSettlementCollected: 10000000,
        unrecoveredAdvanceTotal: 12325000,
      },
      content: [
        {
          occurrenceId: 'occ-adv-unrec',
          requestId: 'req-adv-1',
          occurrenceIndex: 1,
          requestDescription: 'Overdue microwave tower',
          assetId: 'asset-adv-1',
          assetName: 'Tan Cang Tower',
          customerId: 'cust-1',
          customerName: 'Saigon Infra',
          inspectorId: 'ins-1',
          inspectorName: 'Pham Van Bay',
          currency: 'VND',
          customerPaidAmount: 0,
          totalContractValue: 14500000,
          depositAllocatedAmount: 0,
          settlementPaidAmount: 0,
          commissionRate: 15,
          commissionAmount: 2175000,
          netCommissionAmount: 2175000,
          inspectorNetPayout: 12325000,
          refundedAmount: 0,
          netPlatformInflow: 0,
          paymentStatus: 'PAYMENT_DUE',
          paymentMethod: null,
          paymentReference: null,
          paymentConfirmedAt: null,
          payoutStatus: 'PAID',
          payoutReference: 'SEPAY-MOCK-2001112223',
          payoutRecordedAt: '2026-12-19T12:00:00Z',
          payoutAdvanceAmount: 12325000,
          payoutAdvanceRecoveredAmount: 0,
          payoutAdvanced: true,
        },
        {
          occurrenceId: 'occ-adv-rec',
          requestId: 'req-adv-2',
          occurrenceIndex: 1,
          requestDescription: 'Recovered advance tower',
          assetId: 'asset-adv-2',
          assetName: 'Thu Thiem Bridge',
          customerId: 'cust-2',
          customerName: 'Saigon Bridge',
          inspectorId: 'ins-1',
          inspectorName: 'Pham Van Bay',
          currency: 'VND',
          customerPaidAmount: 10000000,
          totalContractValue: 10000000,
          depositAllocatedAmount: 0,
          settlementPaidAmount: 10000000,
          commissionRate: 15,
          commissionAmount: 1500000,
          netCommissionAmount: 1500000,
          inspectorNetPayout: 8500000,
          refundedAmount: 0,
          netPlatformInflow: 10000000,
          paymentStatus: 'PAID',
          paymentMethod: 'SEPAY',
          paymentReference: 'SEPAY-CUST-100',
          paymentConfirmedAt: '2026-12-18T12:00:00Z',
          payoutStatus: 'PAID',
          payoutReference: 'SEPAY-ADV-100',
          payoutRecordedAt: '2026-12-17T12:00:00Z',
          payoutAdvanceAmount: 8500000,
          payoutAdvanceRecoveredAmount: 8500000,
          payoutAdvanced: true,
        },
      ],
      totalElements: 2,
      page: 0,
      size: 20,
      contractDeposits: [],
    });

    renderPage('payouts', '/manager/payout-settlements');
    expect(await screen.findByText(/Unrecovered advances/)).toBeTruthy();
    expect(screen.getByText('Advance (unrecovered)')).toBeTruthy();
    expect(screen.getByText('Advance (recovered)')).toBeTruthy();

    fireEvent.mouseDown(screen.getByLabelText('Status'));
    fireEvent.click(await screen.findByRole('option', { name: /Advance payouts \(2\)/ }));
    expect(screen.getByText('Tan Cang Tower')).toBeTruthy();
    expect(screen.getByText('Thu Thiem Bridge')).toBeTruthy();
  });

  it('opens the overdue occurrence from an admin notification without manager actions', async () => {
    mocks.roles = ['ADMIN'];
    const occurrenceId = '28b7b130-7f84-4d80-b87b-437c96eb7d2d';
    mocks.listManager.mockResolvedValue({ content: [], totalPages: 0, totalElements: 0 });
    mocks.getManagerDetail.mockResolvedValue({ occurrenceId, requestId: 'req-11', occurrenceIndex: 2 });
    mocks.getCollection.mockResolvedValue({
      daysOverdue: 30, manualReconciliation: true, advanceStatus: 'READY',
      history: [{ at: '2026-12-20T10:00:00Z', plan: 'Check invoice', owner: 'Mai', nextReview: '2026-12-25', manual: false }],
    });
    renderPage('revenue', `/admin/finance-history?occurrence=${occurrenceId}`);
    expect(await screen.findByText('Check invoice')).toBeTruthy();
    expect(mocks.getCollection).toHaveBeenCalledWith('req-11', occurrenceId);
    expect(screen.queryByText('Save collection plan')).toBeNull();
    expect(screen.queryByText('Inspector advance outstanding')).toBeNull();
  });

  it('admin finance oversight displays unrecovered advances and read-only inspector payouts tab', async () => {
    mocks.roles = ['ADMIN'];
    mocks.listManager.mockResolvedValue({
      summary: {
        currency: 'VND',
        transactionCount: 1,
        totalCustomerPaid: 10000000,
        totalRefunded: 0,
        netPlatformInflow: 10000000,
        totalCommissionEarned: 1500000,
        totalInspectorNetPayout: 12325000,
        paidInspectorPayout: 12325000,
        pendingInspectorPayout: 0,
        totalDepositCollected: 0,
        totalSettlementCollected: 10000000,
        unrecoveredAdvanceTotal: 12325000,
      },
      content: [
        {
          occurrenceId: 'occ-adm-1',
          requestId: 'req-adm-1',
          occurrenceIndex: 1,
          requestDescription: 'Admin advance oversight',
          assetId: 'asset-adm-1',
          assetName: 'Tan Cang Tower',
          customerId: 'cust-1',
          customerName: 'Saigon Infra',
          inspectorId: 'ins-1',
          inspectorName: 'Pham Van Bay',
          currency: 'VND',
          customerPaidAmount: 0,
          totalContractValue: 14500000,
          depositAllocatedAmount: 0,
          settlementPaidAmount: 0,
          commissionRate: 15,
          commissionAmount: 2175000,
          netCommissionAmount: 2175000,
          inspectorNetPayout: 12325000,
          refundedAmount: 0,
          netPlatformInflow: 0,
          paymentStatus: 'PAYMENT_DUE',
          paymentMethod: null,
          paymentReference: null,
          paymentConfirmedAt: null,
          payoutStatus: 'PAID',
          payoutReference: 'SEPAY-MOCK-2001112223',
          payoutRecordedAt: '2026-12-19T12:00:00Z',
          payoutAdvanceAmount: 12325000,
          payoutAdvanceRecoveredAmount: 0,
          payoutAdvanced: true,
        },
      ],
      totalElements: 1,
      page: 0,
      size: 20,
      contractDeposits: [],
    });

    renderPage('revenue', '/admin/finance-history?tab=payouts');
    expect(await screen.findByText(/Unrecovered advances/)).toBeTruthy();
    expect(screen.getByText('Advance (unrecovered)')).toBeTruthy();
    expect(mocks.listManager).toHaveBeenCalledWith(0, 20, 'PAYOUTS');
  });

  it('inspector deep link ?occurrence= auto-opens payout details with Sepay method and Open inspection link', async () => {
    mocks.roles = ['INSPECTOR'];
    mocks.listInspector.mockResolvedValue({
      content: [
        {
          occurrenceId: 'occ-adv-99',
          requestId: 'req-adv-99',
          inspectionId: 'insp-99',
          occurrenceIndex: 1,
          requestDescription: 'Microwave antenna inspection',
          assetId: 'asset-99',
          assetName: 'Tan Cang Tower',
          counterpartyId: 'cust-99',
          counterpartyName: 'Primary Customer',
          currency: 'VND',
          amount: 12325000,
          status: 'PAID',
          paymentMethod: 'SEPAY',
          reference: 'SEPAY-2001781611',
          confirmedAt: '2027-01-09T14:02:00Z',
        },
      ],
      totalElements: 1,
      page: 0,
      size: 20,
    });
    mocks.getInspectorDetail.mockResolvedValue({
      occurrenceId: 'occ-adv-99',
      requestId: 'req-adv-99',
      inspectionId: 'insp-99',
      occurrenceIndex: 1,
      currency: 'VND',
      totalPrice: 14500000,
      commissionRate: 15,
      commissionAmount: 2175000,
      inspectorNetPayout: 12325000,
      paymentStatus: 'PAYMENT_DUE',
      paymentAmount: null,
      refundedAmount: 0,
      refundStatus: 'NONE',
      refunds: [],
      paymentConfirmedAt: null,
      payoutStatus: 'PAID',
      payoutReference: 'SEPAY-2001781611',
      payoutRecordedAt: '2027-01-09T14:02:00Z',
      payment: { status: 'PAYMENT_DUE', method: null, reference: null, confirmedAt: null },
      payout: {
        inspectorId: 'ins-1',
        status: 'PAID',
        method: 'SEPAY',
        reference: 'SEPAY-2001781611',
        recordedAt: '2027-01-09T14:02:00Z',
      },
    });

    renderPage('revenue', '/operations/finance-history?occurrence=occ-adv-99');

    await waitFor(() => {
      expect(mocks.getInspectorDetail).toHaveBeenCalledWith('occ-adv-99');
    });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Payout details')).toBeTruthy();
    expect(within(dialog).getByText('Sepay (VietQR)')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Open inspection' })).toBeTruthy();
  });
});
