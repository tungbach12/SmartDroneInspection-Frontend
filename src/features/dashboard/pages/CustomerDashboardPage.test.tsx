import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import { useAuthStore } from '@/features/auth/store/authStore';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { CustomerDashboardPage } from './CustomerDashboardPage';

const mocks = vi.hoisted(() => ({
  useAssets: vi.fn(),
  useDashboardAnalytics: vi.fn(),
  useAssetDocuments: vi.fn(),
  inspectionList: vi.fn(),
  listRequests: vi.fn(),
  history: vi.fn(),
  apiGet: vi.fn(),
}));

vi.mock('@/features/assets/hooks/useAssets', () => ({
  useAssets: (...args: unknown[]) => mocks.useAssets(...args),
}));

vi.mock('@/features/assets/hooks/useAssetDocuments', () => ({
  useAssetDocuments: (...args: unknown[]) => mocks.useAssetDocuments(...args),
}));

vi.mock('../hooks/useDashboardAnalytics', () => ({
  useDashboardAnalytics: (...args: unknown[]) => mocks.useDashboardAnalytics(...args),
}));

vi.mock('@/features/inspections/api/inspectionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/inspections/api/inspectionApi')>();
  return {
    ...actual,
    inspectionApi: {
      ...actual.inspectionApi,
      list: (...args: unknown[]) => mocks.inspectionList(...args),
    },
  };
});

vi.mock('@/features/contracts/api/contractApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/contracts/api/contractApi')>();
  return {
    ...actual,
    contractApi: {
      ...actual.contractApi,
      listCustomerFinanceHistory: (...args: unknown[]) => mocks.history(...args),
      listRequests: (...args: unknown[]) => mocks.listRequests(...args),
    },
  };
});

vi.mock('@/shared/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/api/client')>();
  return {
    ...actual,
    api: {
      ...actual.api,
      get: (...args: unknown[]) => args[0]==='/customer/billing/summary'? Promise.resolve({data:null}):mocks.apiGet(...args),
    },
  };
});

const balance = {
  occurrenceId: 'occ-1', requestId: 'req-1', inspectionId: 'insp-1', assetId: 'asset-1',
  amount: 7000000, status: 'PAYMENT_DUE', paymentOverdue: false,
};

const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;

function renderCustomerDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  useAuthStore.setState({
    roles: ['CUSTOMER'],
    userName: 'Saigon Infra',
    accessToken: 'header.payload.signature',
  });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <MemoryRouter initialEntries={['/client/dashboard']}>
            <Routes>
              <Route path="/client/dashboard" element={<CustomerDashboardPage />} />
              <Route
                path="/client/inspections/:inspectionId/settlement"
                element={<div>Settlement checkout page</div>}
              />
              <Route
                path="/client/inspections/:inspectionId/report"
                element={<div>Report page</div>}
              />
              <Route path="/client/contracts" element={<div>Contracts page</div>} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

describe('CustomerDashboardPage payment-due banner', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:asset-photo-preview');
    URL.revokeObjectURL = vi.fn();

    mocks.useAssets.mockReset().mockReturnValue({
      data: {
        items: [
          {
            id: 'asset-1',
            code: 'LM-81',
            name: 'Landmark Tower',
            locationText: 'District 1, HCMC',
            status: 'ACTIVE',
          },
        ],
        totalCount: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    mocks.useDashboardAnalytics.mockReset().mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    mocks.useAssetDocuments.mockReset().mockReturnValue({
      data: [
        {
          id: 'doc-photo-1',
          documentType: 'ASSET_PHOTO',
          fileName: 'facade.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 4096,
          checksumSha256: 'abc',
          documentDate: null,
          createdAt: '2026-10-01T00:00:00Z',
        },
      ],
      isLoading: false,
      error: null,
    });

    mocks.apiGet.mockReset().mockResolvedValue({ data: new Blob(['img']) });

    mocks.inspectionList.mockReset().mockResolvedValue({
      items: [
        {
          id: 'insp-1',
          ownerCustomerId: 'cust-1',
          assetId: 'asset-1',
          inspectorId: 'ins-1',
          objective: 'Facade structural audit',
          status: 'COMPLETED',
          plannedStartAt: '2026-10-10T08:00:00Z',
          plannedEndAt: '2026-10-10T10:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-10T10:00:00Z',
          reportId: 'rep-1',
          reportStatus: 'PUBLISHED',
          reportVersionNo: 1,
          assetName: 'Landmark Tower',
          assetCode: 'LM-81',
          reportAccepted: true,
          paymentStatus: 'PAYMENT_DUE',
          paymentAmount: 10000000,
          overdue: false,
          pendingAction: 'NONE',
        },
      ],
      totalCount: 1,
      totalPages: 1,
    });

    mocks.history.mockReset().mockResolvedValue({ content: [], pendingItems: [balance] });
    mocks.listRequests.mockReset().mockResolvedValue([
      {
        id: 'req-1',
        depositStatus: 'PAID',
        depositAmount: 3000000,
        status: 'CONTRACT_SIGNED',
        description: 'Facade structural audit',
        occurrences: [
          {
            id: 'occ-1',
            occurrenceIndex: 1,
            inspectionId: 'insp-1',
            totalPrice: 10000000,
            depositAllocatedAmount: 3000000,
            paymentStatus: 'PAYMENT_DUE',
            reportAcceptedAt: '2026-10-11T09:00:00Z',
            payment: {
              status: 'PAYMENT_DUE',
              depositStatus: 'PAID',
              depositAmount: 3000000,
              balanceAmount: 7000000,
            },
          },
        ],
      },
    ]);
  });

  afterEach(() => {
    cleanup();
    localStorage.removeItem('sdi-locale');
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it('renders asset photo, remaining payable balance, zero icons, and navigates directly to settlement on click', async () => {
    renderCustomerDashboard();

    const region = await screen.findByRole('region', { name: 'Pending service payments' });
    expect(region.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();

    const img = await screen.findByAltText('Landmark Tower');
    expect(img.getAttribute('data-src')).toBe('/assets/asset-1/documents/doc-photo-1/content');

    expect(within(region).getByText('7,000,000 ₫')).toBeTruthy();
    expect(screen.getByText('Remaining balance')).toBeTruthy();

    const payLink = screen.getByRole('link', {
      name: /Pay service fee · Landmark Tower · 7,000,000 ₫/i,
    });
    expect(payLink.getAttribute('href')).toBe('/client/inspections/insp-1/settlement');

    fireEvent.click(payLink);
    expect(await screen.findByText('Settlement checkout page')).toBeTruthy();
  });

  it('includes deposits and balances outside the inspection page in the billing totals', async () => {
    mocks.inspectionList.mockResolvedValue({ items: [] });
    mocks.listRequests.mockResolvedValue([
      { id: 'req-1', depositStatus: 'PAID', depositAmount: 3000000, depositRate: 30 },
      { id: 'req-2', assetId: 'asset-1', assetName: 'New contract', depositStatus: 'PENDING',
        depositAmount: 3300000, depositRate: 30 },
    ]);
    mocks.history.mockResolvedValue({
      content: [], pendingItems: [{ ...balance, assetName: 'Old contract', paymentOverdue: true }],
    });
    renderCustomerDashboard();
    const panel = within(await screen.findByRole('region', { name: 'Pending service payments' }));
    expect(screen.getByText('3,000,000 ₫')).toBeTruthy();
    expect(panel.getByText('10,300,000 ₫')).toBeTruthy();
    expect(panel.getByText('Overdue')).toBeTruthy();
    expect(panel.getByRole('link', { name: /View details · New contract/ }).getAttribute('href'))
      .toBe('/client/contracts?requestId=req-2');
    expect(panel.getByRole('link', { name: /Old contract/ }).getAttribute('href'))
      .toBe('/client/inspections/insp-1/settlement');
  });

  it('renders an icon-free monogram fallback when no asset photo is uploaded', async () => {
    mocks.useAssetDocuments.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    });

    renderCustomerDashboard();

    const region = await screen.findByRole('region', { name: 'Pending service payments' });
    expect(region.querySelector('svg')).toBeNull();
    expect(screen.getByText('LT')).toBeTruthy();
    expect(screen.queryByAltText('Landmark Tower')).toBeNull();
  });

  it('shows Overdue tag and Vietnamese copy when locale is vi', async () => {
    localStorage.setItem('sdi-locale', 'vi');
    mocks.inspectionList.mockResolvedValue({
      items: [
        {
          id: 'insp-1',
          ownerCustomerId: 'cust-1',
          assetId: 'asset-1',
          inspectorId: 'ins-1',
          objective: 'Kiểm tra mặt dựng',
          status: 'COMPLETED',
          plannedStartAt: '2026-10-10T08:00:00Z',
          plannedEndAt: '2026-10-10T10:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-10T10:00:00Z',
          reportId: 'rep-1',
          reportStatus: 'PUBLISHED',
          reportVersionNo: 1,
          assetName: 'Landmark Tower',
          assetCode: 'LM-81',
          reportAccepted: true,
          paymentStatus: 'PAYMENT_DUE',
          paymentAmount: 10000000,
          overdue: true,
          pendingAction: 'NONE',
        },
      ],
      totalCount: 1,
      totalPages: 1,
    });
    mocks.listRequests.mockResolvedValue([]);
    mocks.history.mockResolvedValue({ content: [], pendingItems: [{ ...balance, paymentOverdue: true, amount: 10000000 }] });

    renderCustomerDashboard();

    const region = await screen.findByRole('region', { name: 'Các khoản chờ thanh toán' });
    expect(within(region).getByText('Quá hạn')).toBeTruthy();
    expect(within(region).getByText('10.000.000 ₫')).toBeTruthy();
    expect(within(region).getByText('Cần thanh toán')).toBeTruthy();
    expect(within(region).getByText('Thanh toán')).toBeTruthy();
  });

  it('renders multiple payment-due items with header count and individual settlement links', async () => {
    mocks.inspectionList.mockResolvedValue({
      items: [
        {
          id: 'insp-1',
          ownerCustomerId: 'cust-1',
          assetId: 'asset-1',
          inspectorId: 'ins-1',
          objective: 'Facade structural audit',
          status: 'COMPLETED',
          plannedStartAt: '2026-10-10T08:00:00Z',
          plannedEndAt: '2026-10-10T10:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-10T10:00:00Z',
          reportId: 'rep-1',
          reportStatus: 'PUBLISHED',
          reportVersionNo: 1,
          assetName: 'Landmark Tower',
          assetCode: 'LM-81',
          reportAccepted: true,
          paymentStatus: 'PAYMENT_DUE',
          paymentAmount: 10000000,
          pendingAction: 'NONE',
        },
        {
          id: 'insp-2',
          ownerCustomerId: 'cust-1',
          assetId: 'asset-2',
          inspectorId: 'ins-1',
          objective: 'Roof thermal scan',
          status: 'COMPLETED',
          plannedStartAt: '2026-10-11T08:00:00Z',
          plannedEndAt: '2026-10-11T10:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-11T10:00:00Z',
          reportId: 'rep-2',
          reportStatus: 'PUBLISHED',
          reportVersionNo: 1,
          assetName: 'Harbor Bridge',
          assetCode: 'HB-02',
          reportAccepted: true,
          paymentStatus: 'PAYMENT_DUE',
          paymentAmount: 5500000,
          pendingAction: 'NONE',
        },
      ],
      totalCount: 2,
      totalPages: 1,
    });
    mocks.listRequests.mockResolvedValue([]);
    mocks.history.mockResolvedValue({ content: [], pendingItems: [
        { ...balance, amount: 10000000 },
        { ...balance, occurrenceId: 'occ-2', inspectionId: 'insp-2', amount: 5500000 },
      ] });

    renderCustomerDashboard();

    const region = await screen.findByRole('region', { name: 'Pending service payments' });
    expect(within(region).getByRole('heading', { name: 'Payments due (2)' })).toBeTruthy();
    const links = within(region).getAllByRole('link');
    expect(links.map((el) => el.getAttribute('href'))).toEqual([
      '/client/inspections/insp-1/settlement',
      '/client/inspections/insp-2/settlement',
    ]);
  });

  it('strips duplicated asset name and trailing Inspection suffix from subtitle', async () => {
    mocks.inspectionList.mockResolvedValue({
      items: [
        {
          id: 'insp-pm',
          ownerCustomerId: 'cust-1',
          assetId: 'asset-1',
          inspectorId: 'ins-1',
          objective: 'Cầu dây văng Phú Mỹ (Nhịp chính & Trụ tháp) · Inspection',
          status: 'COMPLETED',
          plannedStartAt: '2026-10-10T08:00:00Z',
          plannedEndAt: '2026-10-10T10:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-10T10:00:00Z',
          reportId: 'rep-pm',
          reportStatus: 'PUBLISHED',
          reportVersionNo: 1,
          assetName: 'Cầu dây văng Phú Mỹ (Nhịp chính & Trụ tháp)',
          assetCode: 'PM-BRIDGE-01',
          reportAccepted: true,
          paymentStatus: 'PAYMENT_DUE',
          paymentAmount: 8400000,
          pendingAction: 'NONE',
        },
      ],
      totalCount: 1,
      totalPages: 1,
    });
    mocks.listRequests.mockResolvedValue([]);
    mocks.history.mockResolvedValue({ content: [], pendingItems: [{ ...balance, inspectionId: 'insp-pm', amount: 8400000 }] });

    renderCustomerDashboard();

    const region = await screen.findByRole('region', { name: 'Pending service payments' });
    expect(within(region).getByText('PM-BRIDGE-01')).toBeTruthy();
    expect(within(region).queryByText(/·\s*Inspection/i)).toBeNull();
  });

  it('renders icon-free secondary actions when only quotes or unaccepted reports need action', async () => {
    mocks.inspectionList.mockResolvedValue({
      items: [
        {
          id: 'insp-2',
          ownerCustomerId: 'cust-1',
          assetId: 'asset-1',
          inspectorId: 'ins-1',
          objective: 'Roof check',
          status: 'COMPLETED',
          plannedStartAt: '2026-10-10T08:00:00Z',
          plannedEndAt: '2026-10-10T10:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-10T10:00:00Z',
          reportId: 'rep-2',
          reportStatus: 'PUBLISHED',
          reportVersionNo: 1,
          assetName: 'Landmark Tower',
          reportAccepted: false,
          paymentStatus: 'PENDING',
          paymentAmount: 5000000,
          pendingAction: 'NONE',
        },
      ],
      totalCount: 1,
      totalPages: 1,
    });
    mocks.history.mockResolvedValue({ content: [], pendingItems: [] });
    mocks.listRequests.mockResolvedValue([
      { id: 'req-q', status: 'QUOTED', description: 'Quoted job', occurrences: [] },
    ]);

    renderCustomerDashboard();

    expect(await screen.findByRole('heading', { name: 'Action needed' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('link', { name: 'Review quotes (1)' }).getAttribute('href')).toBe(
      '/client/contracts',
    );
    expect(screen.getByRole('link', { name: 'Accept report' }).getAttribute('href')).toBe(
      '/client/inspections/insp-2/report',
    );
  });
});
