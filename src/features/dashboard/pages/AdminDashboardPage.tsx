import { Box, Typography } from '@mui/material';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { MetricCard } from '@/shared/ui/MetricCard';
import { LyticPerformanceChart } from '../components/LyticPerformanceChart';
import { DashboardHeaderActions } from '../components/LyticHeaderActions';
import type {
  DashboardMetric,
  DashboardServiceHealth,
  PerformanceChartData,
  PipelineStage,
} from '../api/dashboardApi';
import {
  AdminActionListCard,
  AdminServiceHealthCard,
} from '../components/NextAdminWidgets';
import type { RoleId } from '../data/report3DashboardData';
import { useDashboardAnalytics } from '../hooks/useDashboardAnalytics';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
}

function downloadAdminOverviewCsv(
  metrics: readonly DashboardMetric[],
  chart: PerformanceChartData,
  stages: readonly PipelineStage[],
  services: readonly DashboardServiceHealth[],
) {
  const lines: string[] = [
    ['Section', 'Label', 'Value', 'Detail'].map(escapeCsvCell).join(','),
    ...metrics.map((m) => ['KPI', m.label, m.value, m.change].map(escapeCsvCell).join(',')),
    ...chart.months.map((week, idx) =>
      [
        chart.headerLabel,
        week,
        `${chart.series1Name}: ${chart.series1Data[idx] ?? 0}`,
        `${chart.series2Name}: ${chart.series2Data[idx] ?? 0}`,
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
    ...stages.map((s) =>
      ['AI & Fleet Breakdown', s.label, s.count, `${s.percentage}%`].map(escapeCsvCell).join(','),
    ),
    ...services.map((svc) =>
      ['Service Status', svc.name, svc.status, svc.detail].map(escapeCsvCell).join(','),
    ),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `admin-platform-overview-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function AdminDashboardPage({
  availableRoles = ['ADMIN'],
  onRoleChange,
}: {
  availableRoles?: readonly RoleId[];
  onRoleChange?: (role: RoleId) => void;
}) {
  const { locale, t } = useLocale();
  const tr = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const roles = useAuthStore((state) => state.roles);

  const analytics = useDashboardAnalytics('ADMIN');
  const data = analytics.data;

  const fallbackMetrics = [
    {
      id: 'active_users',
      label: tr('Người dùng hoạt động', 'Active users'),
      value: '0',
      change: tr('Toàn nền tảng', 'Platform'),
      positive: true,
      subtext: '',
      iconType: 'users',
    },
    {
      id: 'mf1_pending',
      label: tr('Hồ sơ chờ xét duyệt', 'Applications awaiting review'),
      value: '0',
      change: tr('Đã xử lý', 'Clear'),
      positive: true,
      subtext: '',
      iconType: 'shield',
    },
    {
      id: 'ai_findings',
      label: tr('Phát hiện AI tháng này', 'Monthly AI detections'),
      value: '0',
      change: 'YOLO11 & LLM',
      positive: true,
      subtext: '',
      iconType: 'eye',
    },
    {
      id: 'platform_volume',
      label: tr('Tổng giao dịch nền tảng', 'Platform volume'),
      value: '0 ₫',
      change: tr('Hệ thống ổn định', 'Healthy'),
      positive: true,
      subtext: '',
      iconType: 'dollar',
    },
  ];

  const metrics = data?.summaryCards && data.summaryCards.length > 0 ? data.summaryCards : fallbackMetrics;
  const perfChart = data?.performanceChart ?? {
    headerLabel: tr('HOẠT ĐỘNG AI THEO TUẦN', 'WEEKLY AI ACTIVITY'),
    headlineValue: '0',
    trendBadge: 'YOLO11 & Vision',
    series1Name: 'YOLO11',
    series1Color: '#3758F9',
    series1Data: Array(8).fill(0),
    series2Name: 'Vision Fallback',
    series2Color: '#13B2E4',
    series2Data: Array(8).fill(0),
    months: locale === 'vi'
      ? ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8']
      : ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'],
    yTicks: ['0', '1', '2', '3', '4'],
    maxVal: 4,
  };

  const allItems = data?.actionItems ?? [];
  const mf1PendingItems = allItems.filter((i) => i.category === 'MF1');
  const auditItems = allItems.filter(
    (i) => i.category === 'AUDIT' && !i.subtitle?.toUpperCase().startsWith('AUTH_REFRESH'),
  );
  const mf1OnlyDronePending =
    mf1PendingItems.length > 0 &&
    mf1PendingItems.every((i) => Boolean(i.link?.includes('drone-registrations')));
  const adminMix = data?.pipelineStages ?? [];
  const serviceHealth = data?.serviceHealth ?? [];

  const switchableRoles = availableRoles.filter((r) => roles.includes(r));

  return (
    <Box sx={{ width: '100%', maxWidth: 1400, mx: 'auto' }}>
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', md: 'row' },
          flexWrap: 'wrap',
          gap: 2,
          mb: 3,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component="h1"
            sx={{
              color: 'text.primary',
              fontSize: '1.625rem',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
            }}
          >
            {t('Platform overview')}
          </Typography>
        </Box>

        <DashboardHeaderActions
          currentRole="ADMIN"
          availableRoles={switchableRoles.length > 0 ? switchableRoles : ['ADMIN']}
          onRoleChange={onRoleChange ?? (() => {})}
          onRefresh={() => {
            void analytics.refetch();
          }}
          onExport={() => {
            downloadAdminOverviewCsv(metrics, perfChart, adminMix, serviceHealth);
          }}
        />
      </Box>

      {/* Row 1: 4 Real KPI Cards */}
      <Box
        role="region"
        aria-label={t('Workspace metrics')}
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: `repeat(${Math.min(2, Math.max(1, metrics.length))}, 1fr)`,
            lg: `repeat(${Math.min(4, Math.max(1, metrics.length))}, minmax(0, 1fr))`,
          },
          gap: 2.5,
          mb: 3,
        }}
      >
        {metrics.map((m) => (
          <MetricCard
            key={m.id}
            label={m.label}
            value={m.value}
            change={m.change}
            positive={m.positive}
            showTrend={false}
            subtext={
              m.id === 'active_users'
                ? tr('Tất cả vai trò trên nền tảng', 'All active roles (incl. Admin & Manager)')
                : m.subtext
            }
            iconType={m.iconType}
          />
        ))}
      </Box>

      {/* Row 2: 60/40 Split — Weekly AI Activity + AI Breakdown & Service Health */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.55fr) minmax(300px, 1fr)' },
          gap: 2.5,
          mb: 3,
          alignItems: 'stretch',
        }}
      >
        <LyticPerformanceChart
          headerLabel={perfChart.headerLabel}
          headlineValue={perfChart.headlineValue}
          trendBadge={perfChart.trendBadge}
          series1Name={perfChart.series1Name}
          series1Color={perfChart.series1Color}
          series1Data={perfChart.series1Data}
          series2Name={perfChart.series2Name}
          series2Color={perfChart.series2Color}
          series2Data={perfChart.series2Data}
          months={perfChart.months}
          yTicks={perfChart.yTicks}
          maxVal={perfChart.maxVal}
          periodLabel={tr('8 tuần gần nhất', 'Last 8 weeks')}
        />

        <AdminServiceHealthCard stages={adminMix} services={serviceHealth} />
      </Box>

      {/* Pending applications and recent audit activity */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1fr)' },
          gap: 2.5,
          alignItems: 'stretch',
        }}
      >
        <AdminActionListCard
          title={tr('Hồ sơ chờ xét duyệt', 'Applications awaiting review')}
          subtitle={tr('Giám sát tuân thủ MF1 (chỉ đọc · Manager xét duyệt)', 'MF1 compliance monitor (read-only · Manager reviews)')}
          emptyText={tr('Không có hồ sơ chờ xét duyệt.', 'No applications awaiting review.')}
          viewAllLink={mf1OnlyDronePending ? '/admin/drone-registrations' : '/admin/onboarding-reviews'}
          viewAllLabel={
            mf1OnlyDronePending
              ? tr('Xem đăng ký drone', 'View drone registrations')
              : tr('Xem hồ sơ kiểm định viên', 'View inspector applications')
          }
          items={mf1PendingItems}
        />
        <AdminActionListCard
          title={tr('Hoạt động gần đây', 'Recent Activities')}
          emptyText={tr('Chưa có nhật ký kiểm toán.', 'No recent audit events.')}
          viewAllLink="/admin/audit-logs"
          viewAllLabel={tr('Nhật ký hệ thống', 'Audit logs')}
          items={auditItems}
        />
      </Box>
    </Box>
  );
}
