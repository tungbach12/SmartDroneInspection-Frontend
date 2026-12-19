import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useSearchParams } from 'react-router-dom';
import { PORTAL_IDS, type PortalId } from '@/app/permissions/accessPolicy';
import InspectorOnboardingPage from '@/features/admin/pages/InspectorOnboardingPage';
import { demoClockApi } from '@/shared/api/demoClockApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { setDemoClockGlobalOffsetMs, setDemoClockServerEnabled } from '@/shared/utils/demoClock';
import {
  GlassBellIcon,
  GlassDroneIcon,
  GlassIconBadge,
  GlassPermitIcon,
  GlassSecurityIcon,
  GlassUserIcon,
  type GlassTone,
} from '@/shared/ui/GradientGlassIcons';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useAuthStore } from '../store/authStore';
import { ProfileAccountTab } from '../components/profile/ProfileAccountTab';
import { ProfileDemoClockTab } from '../components/profile/ProfileDemoClockTab';
import { ProfileNotificationTab } from '../components/profile/ProfileNotificationTab';
import { ProfileSecurityTab } from '../components/profile/ProfileSecurityTab';
import { ProfileTelemetryBridgeTab } from '../components/profile/ProfileTelemetryBridgeTab';

type ProfileTab =
  | 'account'
  | 'security'
  | 'notification'
  | 'pilot-profile'
  | 'telemetry-bridge'
  | 'demo-clock';

function resolveTab(
  raw: string | null,
  isInspector: boolean,
  isAdmin: boolean,
  demoClockEnabled: boolean,
): ProfileTab {
  if (raw === 'pilot-profile' && isInspector) return 'pilot-profile';
  if (raw === 'telemetry-bridge' && isInspector) return 'telemetry-bridge';
  if (raw === 'demo-clock' && isAdmin && demoClockEnabled) return 'demo-clock';
  if (raw === 'security' || raw === 'notification') return raw;
  return 'account';
}

export default function AccountSecurityPage() {
  const { locale, t } = useLocale();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isInspector = useAuthStore((state) =>
    Boolean(state.user?.roles.includes('INSPECTOR')),
  );
  const isAdmin = useAuthStore((state) =>
    Boolean(state.user?.roles.includes('ADMIN')),
  );
  const demoClockQuery = useQuery({
    queryKey: ['system', 'demo-clock'],
    queryFn: async () => {
      try {
        return await demoClockApi.getStatus();
      } catch {
        return {
          enabled: false,
          serverNow: '',
          effectiveNow: '',
          overridden: false,
          globalOffsetMs: 0,
        };
      }
    },
    staleTime: 30_000,
    retry: false,
  });
  const demoClockEnabled = Boolean(demoClockQuery.data?.enabled);
  const canManageDemoClock = isAdmin && demoClockEnabled;
  useEffect(() => {
    if (demoClockQuery.data) {
      setDemoClockServerEnabled(demoClockEnabled);
      setDemoClockGlobalOffsetMs(demoClockQuery.data.globalOffsetMs ?? 0);
    }
  }, [demoClockEnabled, demoClockQuery.data]);
  const activeTab = resolveTab(
    searchParams.get('tab'),
    isInspector,
    isAdmin,
    demoClockEnabled,
  );

  const pathPortal = location.pathname.split('/').filter(Boolean)[0];
  const portal: PortalId =
    PORTAL_IDS.find((id) => id === pathPortal) ?? 'client';

  const selectTab = (tab: ProfileTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'account') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: false });
  };

  const navItems: Array<{
    key: ProfileTab;
    title: string;
    subtitle: string;
    tone: GlassTone;
    icon: ReactNode;
  }> = [
    {
      key: 'account',
      title: locale === 'vi' ? 'Tài khoản' : 'Account',
      subtitle: locale === 'vi' ? 'Quản lý thông tin tài khoản' : 'Manage your personal data',
      tone: 'blue',
      icon: <GlassUserIcon size={18} />,
    },
    {
      key: 'security',
      title: locale === 'vi' ? 'Bảo mật' : 'Security',
      subtitle:
        locale === 'vi'
          ? 'Đổi mật khẩu và phiên đăng nhập'
          : 'Manage your password and active sign-in sessions',
      tone: 'emerald',
      icon: <GlassSecurityIcon size={18} />,
    },
    {
      key: 'notification',
      title: locale === 'vi' ? 'Thông báo' : 'Notification',
      subtitle:
        locale === 'vi'
          ? 'Trạng thái thông báo quy trình'
          : 'Customize your notification preferences',
      tone: 'amber',
      icon: <GlassBellIcon size={18} />,
    },
  ];

  if (isInspector) {
    navItems.push(
      {
        key: 'pilot-profile',
        title:
          locale === 'vi' ? 'Hồ sơ Phi công & Hợp đồng' : 'Pilot Profile & Contract',
        subtitle:
          locale === 'vi'
            ? 'Giấy phép bay và hợp đồng đối tác'
            : 'Pilot license and partner contract',
        tone: 'blue',
        icon: <GlassPermitIcon size={18} />,
      },
      {
        key: 'telemetry-bridge',
        title: locale === 'vi' ? 'Cầu nối Telemetry' : 'Flight Telemetry Bridge',
        subtitle:
          locale === 'vi'
            ? 'Tải Windows Tray Bridge & kiểm tra MAVLink'
            : 'Windows Tray Bridge & MAVLink status',
        tone: 'emerald',
        icon: <GlassDroneIcon size={18} />,
      },
    );
  }

  if (canManageDemoClock) {
    navItems.push({
      key: 'demo-clock',
      title: locale === 'vi' ? 'Giả lập ngày giờ' : 'Demo Date',
      subtitle:
        locale === 'vi'
          ? 'Điều chỉnh đồng hồ toàn hệ thống'
          : 'Adjust global server demo clock',
      tone: 'amber',
      icon: <ScheduleRounded sx={{ fontSize: 18 }} />,
    });
  }

  return (
    <Box sx={{ maxWidth: 1440, mx: 'auto', p: { xs: 2, md: 3.5 } }}>
      <PageHeader
        title={t('Settings')}
        breadcrumbs={[
          { label: portal === 'admin' ? t('Dashboard') : t('Home'), to: `/${portal}/dashboard` },
          { label: t('Settings') },
        ]}
      />

      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: '10px',
          bgcolor: 'background.paper',
          overflow: 'hidden',
        }}
      >
        {/* Left Profile Navigation Rail (NextAdmin style) */}
        <Box
          role="tablist"
          aria-label="Profile sections"
          sx={{
            width: { xs: '100%', md: 290 },
            flexShrink: 0,
            borderRight: { md: '1px solid' },
            borderBottom: { xs: '1px solid', md: 'none' },
            borderColor: 'divider',
            p: 2,
          }}
        >
          <Stack spacing={0.75}>
            {navItems.map((item) => {
              const isSelected = activeTab === item.key;

              return (
                <Box
                  key={item.key}
                  component="button"
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => selectTab(item.key)}
                  sx={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    p: 1.5,
                    border: 0,
                    borderRadius: '8px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    bgcolor: isSelected ? 'action.selected' : 'transparent',
                    color: 'text.primary',
                    '&:hover': {
                      bgcolor: isSelected ? 'action.selected' : 'action.hover',
                    },
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                    },
                  }}
                >
                  <GlassIconBadge
                    size={38}
                    borderRadius="10px"
                    muted={!isSelected}
                    tone={item.tone}
                  >
                    {item.icon}
                  </GlassIconBadge>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                      {item.title}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block', lineHeight: 1.35 }}
                    >
                      {item.subtitle}
                    </Typography>
                  </Box>
                </Box>
              );
            })}
          </Stack>
        </Box>

        {/* Right Profile Content Area */}
        <Box sx={{ flex: 1, minWidth: 0, p: { xs: 2, sm: 3 } }}>
          {activeTab === 'account' && <ProfileAccountTab />}
          {activeTab === 'security' && <ProfileSecurityTab />}
          {activeTab === 'notification' && <ProfileNotificationTab />}
          {activeTab === 'pilot-profile' && isInspector && (
            <InspectorOnboardingPage embedded />
          )}
          {activeTab === 'telemetry-bridge' && isInspector && (
            <ProfileTelemetryBridgeTab />
          )}
          {activeTab === 'demo-clock' && canManageDemoClock && (
            <ProfileDemoClockTab />
          )}
        </Box>
      </Box>
    </Box>
  );
}
