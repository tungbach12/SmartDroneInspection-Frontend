import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@/features/auth/store/authStore';
import { useAuthStore } from '@/features/auth/store/authStore';
import { theme } from '@/app/theme/theme';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import DashboardPage from './DashboardPage';

const mocks = vi.hoisted(() => ({
  useAssets: vi.fn(),
  useDashboardAnalytics: vi.fn(),
  useInspections: vi.fn(),
}));
vi.mock('@/features/assets/hooks/useAssets', () => ({
  useAssets: (...args: unknown[]) => mocks.useAssets(...args),
}));
vi.mock('../hooks/useDashboardAnalytics', () => ({
  useDashboardAnalytics: (...args: unknown[]) => mocks.useDashboardAnalytics(...args),
}));
vi.mock('@/features/inspections/hooks/useInspections', () => ({
  useInspections: (...args: unknown[]) => mocks.useInspections(...args),
}));

const assetRows = [
  { id: 'asset-1', code: 'BR-014', name: 'North Bridge', locationText: 'River district', status: 'ACTIVE' },
  { id: 'asset-2', code: 'BL-032', name: 'Harbor building', locationText: 'Pier 4', status: 'PENDING_REVIEW' },
] as const;

function LocationObserver() {
  const location = useLocation();
  return (
    <output data-testid="dashboard-location">
      {location.pathname}
    </output>
  );
}

function renderDashboard(roles: Role[], path = '/client/dashboard') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  useAuthStore.setState({ roles, userName: 'Alex Rivera' });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <MemoryRouter initialEntries={[path]}>
            <DashboardPage />
            <LocationObserver />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

describe('dashboard', () => {
  afterEach(() => {
    cleanup();
    localStorage.removeItem('sdi-locale');
  });
  beforeEach(() => {
    mocks.useAssets.mockReset().mockReturnValue({
      data: { items: assetRows, totalCount: 12 },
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
    mocks.useInspections.mockReset().mockReturnValue({
      data: { items: [], totalCount: 0, totalPages: 0 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it('shows organization-scoped asset metrics, defect health donut, and asset register for Customer', () => {
    renderDashboard(['CUSTOMER']);
    expect(screen.getByRole('heading', { name: 'Asset overview' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Mức độ khuyết tật công trình|Asset Defect Health/i })).toBeTruthy();
    expect(screen.getByRole('group', { name: /registered assets: 12/i })).toBeTruthy();
    expect(screen.getByText('North Bridge')).toBeTruthy();
    expect(document.querySelector('a[href="/client/assets"]')).toBeTruthy();
    expect(document.querySelector('a[href="/admin/asset-catalog"]')).toBeNull();
    expect(mocks.useAssets).toHaveBeenCalledWith({ page: 1, pageSize: 50 }, true);
  });

  it('shows upcoming missions card and revenue dashboard for Inspector', () => {
    renderDashboard(['INSPECTOR'], '/operations/dashboard');
    expect(screen.getByRole('heading', { name: 'Inspector Dashboard' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Nhiệm vụ sắp tới|Upcoming Missions/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /All Inspections/i })).toBeTruthy();
    expect(mocks.useAssets).not.toHaveBeenCalled();
  });

  it('excludes declined missions from Upcoming Missions, labels pending ones accurately, and routes to Step 1 on click', () => {
    mocks.useInspections.mockReturnValue({
      data: {
        items: [
          {
            id: 'insp-declined',
            assetName: 'Saigon Riverside Tower',
            status: 'SCHEDULED',
            assignmentStatus: 'DECLINED',
            reassignmentRequired: true,
            flightPermitVerificationStatus: 'NOT_UPLOADED',
            plannedStartAt: '2026-12-27T01:00:00Z',
          },
          {
            id: 'insp-pending',
            assetName: 'Bitexco Tower',
            status: 'SCHEDULED',
            assignmentStatus: 'PENDING_ACCEPTANCE',
            reassignmentRequired: false,
            flightPermitVerificationStatus: 'NOT_UPLOADED',
            plannedStartAt: '2026-12-28T01:00:00Z',
          },
          {
            id: 'insp-ready',
            assetName: 'Crescent Mall',
            status: 'SCHEDULED',
            assignmentStatus: 'ACCEPTED',
            reassignmentRequired: false,
            flightPermitVerificationStatus: 'APPROVED',
            plannedStartAt: '2026-12-29T01:00:00Z',
          },
        ],
        totalCount: 3,
        totalPages: 1,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderDashboard(['INSPECTOR'], '/operations/dashboard');

    expect(screen.queryByText('Saigon Riverside Tower')).toBeNull();
    expect(screen.queryByText('Declined')).toBeNull();
    expect(screen.getByText('Pending acceptance')).toBeTruthy();
    expect(screen.getByText('Permit ready')).toBeTruthy();
    expect(screen.queryByText('Upload permit')).toBeNull();
    expect(screen.getByText('2 in progress')).toBeTruthy();

    fireEvent.click(screen.getByText('Bitexco Tower'));
    expect(screen.getByTestId('dashboard-location').textContent).toBe(
      '/operations/inspections/insp-pending/permit',
    );
  });

  it('shows pending applications and recent audit activity for Admin', () => {
    renderDashboard(['ADMIN'], '/admin/dashboard');
    expect(screen.getByRole('heading', { name: 'Platform overview' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Applications awaiting review' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Hoạt động gần đây|Recent Activities/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View inspector applications' }).getAttribute('href')).toBe('/admin/onboarding-reviews');
    expect(document.querySelector('a[href="/admin/audit-logs"]')).toBeTruthy();
    expect(document.querySelector('a[href="/client/assets"]')).toBeNull();
    expect(mocks.useAssets).not.toHaveBeenCalled();
    expect(mocks.useDashboardAnalytics).toHaveBeenCalledWith('ADMIN');
    expect(screen.getByText('Last 8 weeks')).toBeTruthy();
    expect(screen.queryByText('Monthly')).toBeNull();
  });

  it('routes Admin MF1 monitoring CTA to drone registrations when only drone applications are pending and omits AUTH_REFRESH noise', () => {
    mocks.useDashboardAnalytics.mockReturnValue({
      data: {
        summaryCards: [
          {
            id: 'active_users',
            label: 'Active users',
            value: '15',
            change: '1 Cust · 2 Insp',
            positive: true,
            subtext: 'platform accounts',
            iconType: 'users',
          },
          {
            id: 'mf1_pending',
            label: 'Applications awaiting review',
            value: '1',
            change: '1 pending',
            positive: false,
            subtext: '',
            iconType: 'shield',
          },
        ],
        actionItems: [
          {
            category: 'MF1',
            title: 'DJI M350',
            code: 'SN-1',
            subtitle: 'Drone registration application',
            status: 'PENDING',
            badgeTone: 'warning',
            link: '/admin/drone-registrations',
          },
          {
            category: 'AUDIT',
            title: 'System',
            code: 'USER',
            subtitle: 'AUTH_REFRESH · Dec 14',
            status: 'SUCCESS',
            badgeTone: 'neutral',
            link: '/admin/audit-logs',
          },
        ],
      },
    });

    renderDashboard(['ADMIN'], '/admin/dashboard');

    expect(screen.getByRole('link', { name: 'View drone registrations' }).getAttribute('href')).toBe(
      '/admin/drone-registrations',
    );
    expect(screen.queryByText(/AUTH_REFRESH/)).toBeNull();
    expect(screen.getByText(/All active roles/i)).toBeTruthy();
  });

  it.each([
    ['en', 'Applications awaiting review', 'Pending review'],
    ['vi', 'Hồ sơ chờ xét duyệt', 'Chờ xét duyệt'],
  ])('labels both pending application types consistently in %s', (locale, heading, status) => {
    localStorage.setItem('sdi-locale', locale);
    mocks.useDashboardAnalytics.mockReturnValue({
      data: { actionItems: [
        { category: 'MF1', title: 'Inspector A', code: 'A', status: 'PENDING_REVIEW' },
        { category: 'MF1', title: 'Drone B', code: 'B', status: 'PENDING' },
      ] },
    });

    renderDashboard(['ADMIN'], '/admin/dashboard');

    expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
    expect(screen.getAllByText(status)).toHaveLength(2);
  });

  it('shows dedicated commercial funnel, action queue, and schedule dashboard for MANAGER', () => {
    renderDashboard(['MANAGER'], '/manager/dashboard');
    expect(screen.getByRole('heading', { name: /Điều phối & Thương mại|Operations & Commercial Overview/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Phễu tiến độ dịch vụ|Service Pipeline/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Việc cần xử lý ngay|Action Queue/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Lịch bay sắp tới|Upcoming Flight Schedule/i })).toBeTruthy();
    expect(document.querySelector('a[href="/manager/contracts"]')).toBeTruthy();
    expect(mocks.useAssets).toHaveBeenCalledWith({ page: 1, pageSize: 50 }, false);
    expect(mocks.useDashboardAnalytics).toHaveBeenCalledWith('MANAGER');
  });

  it('keeps cross-portal roles in their selected client workspace', () => {
    renderDashboard(['CUSTOMER', 'INSPECTOR'], '/client/dashboard');
    expect(screen.getByRole('heading', { name: 'Asset overview' })).toBeTruthy();
    expect(document.querySelector('a[href="/client/assets"]')).toBeTruthy();
    expect(document.querySelector('a[href="/operations/inspections"]')).toBeNull();
  });

  it('renders localized Vietnamese copy across all 4 role dashboards without English fallbacks', () => {
    localStorage.setItem('sdi-locale', 'vi');

    renderDashboard(['CUSTOMER'], '/client/dashboard');
    expect(screen.getByRole('heading', { name: 'Tổng quan tài sản' })).toBeTruthy();
    expect(screen.getByText('Tài sản đã đăng ký')).toBeTruthy();
    expect(screen.getByText('Đang hoạt động')).toBeTruthy();
    expect(screen.queryByText('ACTIVE')).toBeNull();
    expect(screen.queryByText(/^Year\b/)).toBeNull();
    cleanup();

    renderDashboard(['INSPECTOR'], '/operations/dashboard');
    expect(screen.getByRole('heading', { name: 'Bảng điều khiển Kiểm định viên' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tất cả đợt kiểm tra' })).toBeTruthy();
    expect(screen.getByText('Đội bay Drone của tôi')).toBeTruthy();
    expect(screen.getByText('Chi tiết quyết toán theo tháng')).toBeTruthy();
    cleanup();

    renderDashboard(['ADMIN'], '/admin/dashboard');
    expect(screen.getByRole('heading', { name: 'Tổng quan nền tảng' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Hoạt động gần đây' })).toBeTruthy();
    expect(screen.queryByText(/Audit Log/)).toBeNull();
    cleanup();

    renderDashboard(['MANAGER'], '/manager/dashboard');
    expect(screen.getByRole('heading', { name: 'Điều phối & Thương mại' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Tải công việc kiểm định viên' })).toBeTruthy();
  });
});
