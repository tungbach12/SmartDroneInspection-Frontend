import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  Link as RouterLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Dialog,
  Divider,
  Drawer,
  IconButton,
  InputBase,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Menu,
  MenuItem,
  Toolbar,
  Tooltip,
  Typography,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  canAccessSection,
  getAvailablePortals,
  getPortalLabel,
  getSectionLabel,
  getSectionPath,
  PORTAL_CONFIG,
  type PortalId,
} from '@/app/permissions/accessPolicy';
import { hexToRgba } from '@/app/theme/customTheme';
import { useCustomTheme } from '@/app/theme/CustomThemeContext';
import { ThemeCustomizerDrawer } from '@/app/theme/ThemeCustomizerDrawer';
import { layoutTokens } from '@/app/theme/tokens';
import { useColorMode, useIsDarkMode } from '@/app/layouts/ColorModeContext';
import { useAuthStore } from '@/features/auth/store/authStore';
import {
  getAuthErrorMessage,
  logoutCurrentSession,
} from '@/features/auth/api/authApi';
import { useToastStore } from '@/shared/ui/Toast';
import {
  GlassAiFindingsIcon,
  GlassAssetIcon,
  GlassBellIcon,
  GlassCatalogIcon,
  GlassChartsIcon,
  GlassChatIcon,
  GlassChecklistIcon,
  GlassContractIcon,
  GlassDashboardIcon,
  GlassDroneIcon,
  GlassInspectionIcon,
  GlassLogoutIcon,
  GlassPaletteIcon,
  GlassPaymentIcon,
  GlassPermitIcon,
  GlassScheduleIcon,
  GlassSearchIcon,
  GlassSettingsIcon,
  GlassSwapIcon,
  GlassUserIcon,
  GlassUsersIcon,
} from '@/shared/ui/GradientGlassIcons';
import {
  NextAdminChevronDownIcon,
  NextAdminLogoMark,
  NextAdminMoonIcon,
  NextAdminSearchIcon,
  NextAdminSidebarToggleIcon,
  NextAdminSunIcon,
} from '@/shared/ui/NextAdminIcons';
import '@/features/dashboard/styles/workspace-pages.css';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { useQueryClient } from '@tanstack/react-query';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import {
  clearNotificationCache,
  useNotificationSessionSync,
  useNotificationUnreadCount,
} from '@/features/notifications/hooks/useNotifications';
import { useUnreadChatSummary } from '@/features/contracts/hooks/useContracts';
import { useInspections } from '@/features/inspections/hooks/useInspections';

const DRAWER_WIDTH = layoutTokens.shellRailWidth;

const PetCompanionWidget = lazy(
  () => import('@/features/pets3d/PetCompanionWidget'),
);

const NAV_ITEMS = [
  { section: 'dashboard', icon: <GlassDashboardIcon /> },
  { section: 'contracts', icon: <GlassContractIcon /> },
  { section: 'messages', icon: <GlassChatIcon /> },
  { section: 'assignments', icon: <GlassChecklistIcon />, path: '/operations/inspections?view=assignments' },
  { section: 'schedule', icon: <GlassScheduleIcon />, path: '/operations/inspections?view=calendar' },
  { section: 'assets', icon: <GlassAssetIcon /> },
  { section: 'asset-catalog', icon: <GlassCatalogIcon /> },
  { section: 'contract-templates', icon: <GlassCatalogIcon /> },
  { section: 'contract-history', icon: <GlassCatalogIcon /> },
  { section: 'flight-drone-config', icon: <GlassAiFindingsIcon /> },
  { section: 'inspections', icon: <GlassInspectionIcon /> },
  { section: 'reports', icon: <GlassChartsIcon /> },
  { section: 'inspector-drones', icon: <GlassDroneIcon /> },
  { section: 'finance-history', icon: <GlassPaymentIcon /> },
  { section: 'payout-settlements', icon: <GlassChartsIcon /> },
  { section: 'partner-onboarding', icon: <GlassContractIcon />, path: '/operations/partner-onboarding' },
  { section: 'onboarding-reviews', icon: <GlassUsersIcon /> },
  { section: 'drone-registrations', icon: <GlassPermitIcon /> },
  { section: 'audit-logs', icon: <GlassSearchIcon /> },
  { section: 'flight-logs', icon: <GlassDroneIcon /> },
  { section: 'platform-users', icon: <GlassUsersIcon /> },
  { section: 'platform-settings', icon: <GlassSettingsIcon /> },
  { section: 'notifications', icon: <GlassBellIcon /> },
  { section: 'settings', icon: <GlassSettingsIcon /> },
] as const;

const NAV_GROUPS: ReadonlyArray<{
  key: 'main' | 'operations' | 'governance' | 'account';
  labelEn: string;
  labelVi: string;
  sections: ReadonlyArray<(typeof NAV_ITEMS)[number]['section']>;
}> = [
  {
    key: 'main',
    labelEn: 'MAIN MENU',
    labelVi: 'MENU CHÍNH',
    sections: ['dashboard'],
  },
  {
    key: 'operations',
    labelEn: 'OPERATIONS',
    labelVi: 'VẬN HÀNH',
    sections: ['contracts', 'messages', 'assets', 'assignments', 'schedule', 'inspections', 'reports', 'inspector-drones', 'finance-history', 'payout-settlements'],
  },
  {
    key: 'governance',
    labelEn: 'GOVERNANCE',
    labelVi: 'QUẢN TRỊ',
    sections: [
      'asset-catalog',
      'contract-templates',
      'contract-history',
      'flight-drone-config',
      'onboarding-reviews',
      'drone-registrations',
      'platform-users',
      'platform-settings',
      'audit-logs',
      'flight-logs',
    ],
  },
  {
    key: 'account',
    labelEn: 'ACCOUNT',
    labelVi: 'TÀI KHOẢN',
    sections: ['notifications', 'settings'],
  },
];

interface AppShellProps {
  portal: PortalId;
}

export function AppShell({ portal }: AppShellProps) {
  const { locale, t } = useLocale();
  const theme = useTheme();
  const { toggle: toggleColorMode } = useColorMode();
  const isDark = useIsDarkMode();
  const { preferences: themePreferences, activePreset, activeBackgroundUrl } = useCustomTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const mainScrollRef = useRef<HTMLElement | null>(null);
  useNotificationSessionSync();

  useLayoutEffect(() => {
    if (location.hash) {
      return;
    }
    const scrollToTop = () => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = 0;
        mainScrollRef.current.scrollTo?.({ top: 0, left: 0, behavior: 'auto' });
      }
      if (typeof document !== 'undefined') {
        document.documentElement.scrollTop = 0;
      }
      window.scrollTo?.({ top: 0, left: 0, behavior: 'auto' });
    };
    scrollToTop();
    const frameId =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(scrollToTop)
        : undefined;
    return () => {
      if (frameId !== undefined && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [location.pathname, location.hash]);
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  // Synchronized sidebar state across windows and tabs
  const [navVisible, setNavVisibleState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sdi_sidebar_visible');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleNav = () => {
    if (isDesktop) {
      setNavVisibleState((prev) => {
        const next = !prev;
        try {
          localStorage.setItem('sdi_sidebar_visible', String(next));
        } catch {
          // ignore
        }
        return next;
      });
    } else {
      setMobileOpen((prev) => !prev);
    }
  };

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'sdi_sidebar_visible' && e.newValue !== null) {
        setNavVisibleState(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const hasMatchMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  const isNavOpen = !hasMatchMedia || isDesktop ? navVisible : mobileOpen;
  const [navFilter, setNavFilter] = useState('');
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const [activeSearchIdx, setActiveSearchIdx] = useState(0);
  const [accountMenuAnchor, setAccountMenuAnchor] = useState<HTMLElement | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const roles = useAuthStore((state) => state.roles);
  const user = useAuthStore((state) => state.user);
  const userName = useAuthStore((state) => state.userName);
  const email = useAuthStore((state) => state.email);
  const clearSession = useAuthStore((state) => state.clearSession);
  const showToast = useToastStore((state) => state.showToast);
  const isInspectorOps = portal === 'operations' && roles.includes('INSPECTOR');
  const inspectorAssignmentsQuery = useInspections({ page: 1, pageSize: 100 }, isInspectorOps);
  const { data: unreadNotifData } = useNotificationUnreadCount();
  const { totalUnread: unreadChatCount } = useUnreadChatSummary(portal);
  const totalUnreadNotifications = (unreadNotifData?.unreadCount ?? 0) + unreadChatCount;
  const pendingAssignmentCount = isInspectorOps
    ? (inspectorAssignmentsQuery.data?.items ?? []).filter(
        (item) =>
          item.status === 'SCHEDULED' &&
          !item.reassignmentRequired &&
          item.assignmentStatus === 'PENDING_ACCEPTANCE',
      ).length
    : 0;

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setActiveSearchIdx(0);
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const accessibleNavigation = NAV_ITEMS.filter(({ section }) => {
    if (section === 'assignments') {
      return portal === 'operations' && roles.includes('INSPECTOR');
    }
    if (section === 'schedule') {
      return portal === 'operations' && roles.includes('INSPECTOR');
    }
    if (section === 'partner-onboarding') {
      return false;
    }
    if (section === 'reports' && portal !== 'admin') {
      return false;
    }
    if (
      portal === 'manager' &&
      (section === 'payout-settlements' ||
        section === 'onboarding-reviews' ||
        section === 'drone-registrations')
    ) {
      return false;
    }
    return canAccessSection(portal, section, roles);
  }).map((item) => {
    const { section, icon } = item;
    const path =
      section === 'assignments'
        ? '/operations/inspections?view=assignments'
        : section === 'schedule'
          ? '/operations/inspections?view=calendar'
          : section === 'partner-onboarding'
            ? '/operations/partner-onboarding'
            : getSectionPath(
                portal,
                section as Exclude<
                  typeof section,
                  'assignments' | 'schedule' | 'partner-onboarding'
                >,
              );
    const label =
      section === 'assignments'
        ? t('Assignments')
        : section === 'schedule'
          ? t('Inspection Schedule')
          : section === 'partner-onboarding'
            ? locale === 'vi'
              ? 'Hồ sơ & Hợp đồng'
              : 'Pilot Profile & Contract'
            : getSectionLabel(section, locale, portal);
    return {
      section,
      icon,
      path,
      label,
      parentLabel: section === 'dashboard' ? 'Dashboard' : undefined,
      title: section === 'dashboard' ? getPortalLabel(portal, locale) : label,
    };
  });

  const roleFilteredNavigation = accessibleNavigation.filter(({ section }) => {
    if (
      portal === 'admin' &&
      (section === 'onboarding-reviews' ||
        section === 'drone-registrations' ||
        section === 'flight-logs')
    ) {
      return false;
    }
    return true;
  });

  const visibleNavigation = accessibleNavigation.filter((item) => {
    const query = navFilter.trim().toLowerCase();
    if (!query) return true;
    return (
      item.label.toLowerCase().includes(query) ||
      item.title.toLowerCase().includes(query) ||
      (item.parentLabel !== undefined && item.parentLabel.toLowerCase().includes(query)) ||
      item.path.toLowerCase().includes(query)
    );
  });

  const handleSearchKeyDown = (e: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSearchIdx((prev) => (prev + 1) % Math.max(1, visibleNavigation.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSearchIdx(
        (prev) => (prev - 1 + Math.max(1, visibleNavigation.length)) % Math.max(1, visibleNavigation.length),
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selectedItem = visibleNavigation[activeSearchIdx] ?? visibleNavigation[0];
      if (selectedItem) {
        navigate(selectedItem.path);
        setSearchModalOpen(false);
        setMobileOpen(false);
      }
    }
  };

  const availablePortals = getAvailablePortals(roles);
  const primaryRole = roles[0] ?? '';
  const showSidebarToggleInDrawer = isDesktop ? navVisible : mobileOpen;
  const showSidebarToggleInHeader = !showSidebarToggleInDrawer;

  const signOut = async () => {
    setSigningOut(true);
    try {
      await logoutCurrentSession();
      clearSession();
      clearNotificationCache(queryClient);
      showToast('You have been signed out.', 'success');
      setAccountMenuAnchor(null);
      navigate(portal === 'operations' ? '/inspector/login' : '/login', { replace: true });
    } catch (error) {
      showToast(`Could not sign out. ${getAuthErrorMessage(error)}`, 'error');
    } finally {
      setSigningOut(false);
    }
  };

  const hasCustomBackground = Boolean(activeBackgroundUrl);
  const applyBgToSidebar =
    hasCustomBackground &&
    (themePreferences.backgroundTarget === 'both' ||
      themePreferences.backgroundTarget === 'sidebar');
  const applyBgToWorkspace =
    hasCustomBackground &&
    (themePreferences.backgroundTarget === 'both' ||
      themePreferences.backgroundTarget === 'workspace');
  const applyBgToEntireShell = applyBgToSidebar && applyBgToWorkspace;

  const sidebarOverlayColor = hexToRgba(
    isDark ? activePreset.darkCanvas : activePreset.lightCanvas,
    themePreferences.surfaceOpacity,
  );
  const workspaceOverlayColor = hexToRgba(
    isDark ? activePreset.darkInset : activePreset.lightSurface,
    themePreferences.surfaceOpacity,
  );
  const solidWorkspaceColor = isDark ? activePreset.darkInset : activePreset.lightSurface;

  const drawerContent = (
    <Box
      data-testid="appshell-sidebar-surface"
      sx={{
        display: 'flex',
        height: '100%',
        minHeight: 0,
        flexDirection: 'column',
        overflow: 'hidden',
        borderRadius: { xs: 0, md: applyBgToSidebar && isDesktop ? '16px' : 0 },
        border: {
          xs: 'none',
          md:
            applyBgToSidebar && isDesktop
              ? isDark
                ? '1px solid #27272A'
                : '1px solid rgba(229, 229, 229, 0.9)'
              : 'none',
        },
        bgcolor: applyBgToSidebar ? sidebarOverlayColor : 'background.default',
        backdropFilter: applyBgToSidebar ? 'blur(12px)' : undefined,
      }}
    >
      <Box
        sx={{
          px: 2,
          pt: 3,
          pb: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}
      >
        <Box
          component={RouterLink}
          to={getSectionPath(portal, 'dashboard')}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            color: 'text.primary',
            textDecoration: 'none',
            minWidth: 0,
            flex: 1,
          }}
        >
          <NextAdminLogoMark width={34} height={34} style={{ flexShrink: 0 }} />
          <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0, lineHeight: 1.15 }}>
            <Typography
              component="span"
              variant="subtitle2"
              sx={{
                fontSize: '0.9375rem',
                fontWeight: 700,
                letterSpacing: '-0.025em',
                color: 'text.primary',
                lineHeight: 1.15,
                whiteSpace: 'nowrap',
              }}
            >
              SmartDrone
            </Typography>
            <Typography
              component="span"
              sx={{
                fontSize: '0.75rem',
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: 'primary.main',
                lineHeight: 1.2,
                mt: 0.25,
                whiteSpace: 'nowrap',
              }}
            >
              INSPECTION
            </Typography>
          </Box>
        </Box>

        {showSidebarToggleInDrawer && (
          <IconButton
            aria-label={isNavOpen ? t('Hide sidebar') : t('Show sidebar')}
            onClick={toggleNav}
            sx={{
              width: 34,
              height: 34,
              borderRadius: '8px',
              color: 'text.secondary',
              '&:hover': {
                bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                color: 'text.primary',
              },
            }}
          >
            <NextAdminSidebarToggleIcon />
          </IconButton>
        )}
      </Box>

      <Box sx={{ minHeight: 0, flex: 1, overflowY: 'auto', px: 1.5, pt: 1, pb: 2 }}>
        <List
          component="nav"
          aria-label={`${getPortalLabel(portal, locale)} navigation`}
          sx={{ p: 0, display: 'flex', flexDirection: 'column', gap: 0.5 }}
        >
          {NAV_GROUPS.map((group) => {
            const groupItems = roleFilteredNavigation.filter((item) =>
              group.sections.includes(item.section),
            );
            if (groupItems.length === 0) return null;
            return (
              <Box key={group.key} sx={{ mb: 1.5 }}>
                <Typography
                  component="div"
                  sx={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    px: 1.5,
                    mb: 0.75,
                  }}
                >
                  {locale === 'vi' ? group.labelVi : group.labelEn}
                </Typography>
                <Stack spacing={0.5}>
                  {groupItems.map((item) => {
                    const { section, icon, path, label: navLabel } = item;
                    const viewParam = new URLSearchParams(location.search).get('view');
                    const isCalendarView =
                      location.pathname.startsWith('/operations/inspections') &&
                      viewParam === 'calendar';
                    const isAssignmentsView =
                      location.pathname.startsWith('/operations/inspections') &&
                      (viewParam === 'assignments' || viewParam === 'pending');
                    const isReportsView =
                      portal === 'admin' &&
                      (location.pathname.startsWith('/admin/reports') ||
                        (location.pathname.startsWith('/admin/inspections') &&
                          viewParam === 'reports'));
                    const isManagerPartnerSibling =
                      portal === 'manager' &&
                      (location.pathname.startsWith('/manager/onboarding-reviews') ||
                        location.pathname.startsWith('/manager/drone-registrations'));
                    const isAdminPartnerSibling =
                      portal === 'admin' &&
                      (location.pathname.startsWith('/admin/onboarding-reviews') ||
                        location.pathname.startsWith('/admin/drone-registrations'));
                    const isAdminAuditSibling =
                      portal === 'admin' &&
                      location.pathname.startsWith('/admin/flight-logs');
                    const isManagerPayoutSibling =
                      portal === 'manager' &&
                      location.pathname.startsWith('/manager/payout-settlements');
                    const selected =
                      section === 'assignments'
                        ? isAssignmentsView
                        : section === 'schedule'
                          ? isCalendarView
                          : section === 'reports'
                            ? isReportsView
                            : section === 'inspections'
                              ? location.pathname.startsWith(getSectionPath(portal, 'inspections')) &&
                                !isCalendarView &&
                                !isAssignmentsView &&
                                !isReportsView
                              : section === 'finance-history'
                              ? location.pathname === path || isManagerPayoutSibling
                              : section === 'platform-users'
                                ? location.pathname === path ||
                                  isManagerPartnerSibling ||
                                  isAdminPartnerSibling
                                : section === 'audit-logs'
                                  ? location.pathname === path || isAdminAuditSibling
                                  : section === 'flight-logs' || section === 'contract-templates'
                                    ? location.pathname === path ||
                                      location.pathname.startsWith(`${path}/`)
                                    : location.pathname === path;
                    return (
                      <ListItemButton
                        key={section}
                        component={RouterLink}
                        to={path}
                        selected={selected}
                        onClick={() => setMobileOpen(false)}
                        sx={{
                          borderRadius: '8px',
                          py: '8px',
                          px: '12px',
                          fontSize: '0.875rem',
                          fontWeight: 500,
                          color: selected ? 'text.primary' : 'text.secondary',
                          bgcolor: selected
                            ? isDark
                              ? 'rgba(255,255,255,0.08)'
                              : '#E4E4E7'
                            : 'transparent',
                          '& .MuiListItemIcon-root': {
                            minWidth: 30,
                            color: 'inherit',
                          },
                          '&.Mui-selected': {
                            bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#E4E4E7',
                            color: 'text.primary',
                            '&:hover': {
                              bgcolor: isDark ? 'rgba(255,255,255,0.12)' : '#D4D4D8',
                            },
                          },
                          '&:hover': {
                            bgcolor: selected
                              ? isDark
                                ? 'rgba(255,255,255,0.12)'
                                : '#D4D4D8'
                              : isDark
                                ? 'rgba(255,255,255,0.04)'
                                : 'rgba(0,0,0,0.04)',
                            color: 'text.primary',
                          },
                          '&:focus-visible': {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            outlineOffset: 1,
                          },
                        }}
                      >
                        <ListItemIcon>{icon}</ListItemIcon>
                        <ListItemText
                          primary={navLabel}
                          slotProps={{
                            primary: {
                              sx: {
                                fontSize: '0.875rem',
                                fontWeight: 500,
                                color: 'inherit',
                              },
                            },
                          }}
                        />
                        {section === 'assignments' && pendingAssignmentCount > 0 && (
                          <Box
                            component="span"
                            aria-hidden="true"
                            sx={{
                              ml: 1,
                              minWidth: 20,
                              height: 20,
                              px: 0.75,
                              borderRadius: '10px',
                              bgcolor: 'warning.main',
                              color: 'warning.contrastText',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {pendingAssignmentCount}
                          </Box>
                        )}
                        {section === 'notifications' && totalUnreadNotifications > 0 && (
                          <Box
                            component="span"
                            aria-hidden="true"
                            sx={{
                              ml: 1,
                              minWidth: 20,
                              height: 20,
                              px: 0.75,
                              borderRadius: '10px',
                              bgcolor: 'primary.main',
                              color: 'primary.contrastText',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {totalUnreadNotifications > 99 ? '99+' : totalUnreadNotifications}
                          </Box>
                        )}
                      </ListItemButton>
                    );
                  })}
                </Stack>
              </Box>
            );
          })}
          {roleFilteredNavigation.length === 0 && (
            <Typography role="status" variant="body2" color="text.secondary" sx={{ px: 1.5, py: 2 }}>
              {t('No matching sections.')}
            </Typography>
          )}
        </List>
      </Box>
    </Box>
  );

  return (
    <Box
      data-testid="appshell-root"
      sx={{
        display: 'flex',
        height: '100dvh',
        minHeight: 0,
        overflow: 'hidden',
        bgcolor: 'background.default',
        ...(applyBgToEntireShell && activeBackgroundUrl
          ? {
              backgroundImage: `url("${activeBackgroundUrl}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
            }
          : {}),
      }}
    >
      <Drawer
        variant={!hasMatchMedia || isDesktop ? 'persistent' : 'temporary'}
        open={!hasMatchMedia || isDesktop ? navVisible : mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          width: isDesktop ? (navVisible ? DRAWER_WIDTH : 0) : undefined,
          flexShrink: 0,
          transition: 'width 200ms ease',
          zIndex: (tTheme) => (isDesktop ? undefined : tTheme.zIndex.drawer + 2),
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            height: '100dvh',
            boxSizing: 'border-box',
            p: {
              xs: 0,
              md: applyBgToSidebar ? '12px 0 12px 12px' : 0,
              lg: applyBgToSidebar ? '16px 0 16px 16px' : 0,
            },
            bgcolor: applyBgToSidebar ? 'transparent' : 'background.default',
            ...(applyBgToSidebar &&
            (!applyBgToEntireShell || !isDesktop) &&
            activeBackgroundUrl
              ? {
                  backgroundImage: `url("${activeBackgroundUrl}")`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  backgroundRepeat: 'no-repeat',
                }
              : {}),
            borderRight: 'none',
            boxShadow: 'none',
            transform: isDesktop && !navVisible ? `translateX(-${DRAWER_WIDTH}px)` : 'none',
            transition: 'transform 200ms ease',
          },
        }}
      >
        {drawerContent}
      </Drawer>

      <Box
        data-testid="appshell-workspace-outer"
        sx={{
          flex: 1,
          minWidth: 0,
          height: '100dvh',
          overflow: 'hidden',
          p: { xs: 0, md: '12px', lg: '16px' },
          ...(applyBgToWorkspace && !applyBgToEntireShell && activeBackgroundUrl
            ? {
                backgroundImage: `url("${activeBackgroundUrl}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
              }
            : {}),
        }}
      >
        <Box
          data-testid="appshell-workspace-frame"
          sx={{
            height: '100%',
            minHeight: 0,
            borderRadius: { xs: 0, md: '16px' },
            border: {
              xs: 'none',
              md: isDark ? '1px solid #27272A' : '1px solid #E5E5E5',
            },
            bgcolor: applyBgToWorkspace ? workspaceOverlayColor : solidWorkspaceColor,
            backdropFilter: applyBgToWorkspace ? 'blur(14px)' : undefined,
            boxShadow: {
              xs: 'none',
              lg: '0 3px 6px -2px rgba(0,0,0,0.02), 0 1px 1px 0 rgba(0,0,0,0.04)',
            },
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <AppBar
            position="static"
            color="inherit"
            sx={{
              height: 72,
              minHeight: 0,
              flexShrink: 0,
              zIndex: (tTheme) => tTheme.zIndex.appBar,
              bgcolor: applyBgToWorkspace ? 'transparent' : solidWorkspaceColor,
              borderBottom: isDark ? '1px solid #27272A' : '1px solid #E8E8E8',
              boxShadow: 'none',
              px: { xs: 2, sm: 3, lg: 3.5 },
            }}
          >
            <Toolbar
              disableGutters
              sx={{
                minHeight: '72px !important',
                height: 72,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0, flex: 1 }}>
                {showSidebarToggleInHeader && (
                  <IconButton
                    edge="start"
                    aria-label={isNavOpen ? t('Hide sidebar') : t('Show sidebar')}
                    onClick={toggleNav}
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'background.paper',
                      color: 'text.primary',
                    }}
                  >
                    <NextAdminSidebarToggleIcon />
                  </IconButton>
                )}

                <Button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={searchModalOpen}
                  aria-label={t('Search pages...')}
                  onClick={() => {
                    setNavFilter('');
                    setActiveSearchIdx(0);
                    setSearchModalOpen(true);
                  }}
                  sx={{
                    display: { xs: 'none', sm: 'flex' },
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flex: '0 1 280px',
                    minWidth: 0,
                    height: 40,
                    borderRadius: '999px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: isDark ? 'rgba(255,255,255,0.04)' : '#F9FAFB',
                    px: 1.75,
                    gap: 1,
                    textTransform: 'none',
                    fontWeight: 400,
                    color: 'text.secondary',
                    '&:hover': {
                      borderColor: 'text.secondary',
                      bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6',
                    },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                    <Box component="span" sx={{ display: 'inline-flex', color: 'text.secondary', flexShrink: 0 }}>
                      <NextAdminSearchIcon />
                    </Box>
                    <Typography component="span" noWrap sx={{ fontSize: '0.875rem', color: 'text.secondary' }}>
                      {t('Search pages...')}
                    </Typography>
                  </Box>
                  <Box
                    component="kbd"
                    sx={{
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'background.paper',
                      px: 0.875,
                      py: 0.25,
                      fontFamily: 'inherit',
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      color: 'text.secondary',
                      lineHeight: 1.2,
                      flexShrink: 0,
                    }}
                  >
                    ⌘ K
                  </Box>
                </Button>
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexShrink: 0 }}>
                <Tooltip title={locale === 'vi' ? 'Tùy chỉnh giao diện' : 'Customize theme'}>
                  <IconButton
                    onClick={() => setThemeDrawerOpen(true)}
                    aria-label={locale === 'vi' ? 'Tùy chỉnh giao diện' : 'Customize theme'}
                    data-testid="theme-customizer-trigger"
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      border: '1px solid',
                      borderColor: hasCustomBackground || themePreferences.presetId !== 'default'
                        ? 'primary.main'
                        : 'divider',
                      bgcolor: isDark ? '#27272A' : '#F3F4F6',
                      color:
                        hasCustomBackground || themePreferences.presetId !== 'default'
                          ? 'primary.main'
                          : 'text.secondary',
                      '&:hover': {
                        bgcolor: isDark ? '#3F3F46' : '#E5E7EB',
                        color: 'text.primary',
                      },
                    }}
                  >
                    <GlassPaletteIcon size={18} />
                  </IconButton>
                </Tooltip>

                <Tooltip title={isDark ? t('Switch to light mode') : t('Switch to dark mode')}>
                  <IconButton
                    onClick={toggleColorMode}
                    aria-label={isDark ? t('Switch to light mode') : t('Switch to dark mode')}
                    data-testid="theme-mode-toggle"
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: isDark ? '#27272A' : '#F3F4F6',
                      color: 'text.secondary',
                      '&:hover': {
                        bgcolor: isDark ? '#3F3F46' : '#E5E7EB',
                        color: 'text.primary',
                      },
                    }}
                  >
                    {isDark ? <NextAdminSunIcon width={18} height={18} /> : <NextAdminMoonIcon width={18} height={18} />}
                  </IconButton>
                </Tooltip>

                <Box
                  sx={{
                    '& .MuiIconButton-root': {
                      width: 40,
                      height: 40,
                      mr: 0,
                      borderRadius: '50%',
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: isDark ? '#27272A' : '#F3F4F6',
                      color: 'text.secondary',
                      '&:hover': {
                        bgcolor: isDark ? '#3F3F46' : '#E5E7EB',
                        color: 'text.primary',
                      },
                    },
                  }}
                >
                  <NotificationBell portal={portal} />
                </Box>

                <Button
                  color="inherit"
                  aria-label={`${userName ?? 'Account'} ${email ?? ''}`.trim()}
                  aria-haspopup="menu"
                  aria-expanded={Boolean(accountMenuAnchor)}
                  onClick={(event) => setAccountMenuAnchor(event.currentTarget)}
                  sx={{
                    pl: 0.75,
                    pr: 1.25,
                    py: 0.5,
                    borderRadius: '999px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.25,
                    textTransform: 'none',
                    color: 'text.primary',
                    '&:hover': {
                      bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6',
                    },
                  }}
                >
                  <Avatar
                    src={user?.avatarUrl ?? undefined}
                    aria-hidden="true"
                    sx={{
                      width: 38,
                      height: 38,
                      bgcolor: (muiTheme) => alpha(muiTheme.palette.primary.main, 0.12),
                      color: 'primary.main',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {userName?.trim().charAt(0).toUpperCase() ?? (
                      <GlassUserIcon size={18} />
                    )}
                  </Avatar>
                  <Typography
                    component="span"
                    noWrap
                    sx={{
                      display: { xs: 'none', sm: 'block' },
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      color: 'text.primary',
                      maxWidth: { sm: 220, md: 280 },
                    }}
                  >
                    {userName ?? 'Signed-in user'}
                  </Typography>
                  <Box
                    component="span"
                    sx={{
                      display: { xs: 'none', sm: 'inline-flex' },
                      color: 'text.secondary',
                      flexShrink: 0,
                    }}
                  >
                    <NextAdminChevronDownIcon />
                  </Box>
                </Button>
              </Box>
            </Toolbar>
          </AppBar>

          <Box
            component="main"
            ref={mainScrollRef}
            sx={{
              flex: 1,
              minHeight: 0,
              minWidth: 0,
              ...(location.pathname.endsWith('/messages')
                ? {
                    p: 0,
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }
                : {
                    overflowY: 'auto',
                    scrollbarGutter: 'stable',
                    overscrollBehavior: 'contain',
                    scrollPaddingTop: { xs: 2, md: 3.5 },
                    px: layoutTokens.pageGutter,
                    py: { xs: 2.5, md: 3.5 },
                  }),
            }}
          >
            <Box
              sx={
                location.pathname.endsWith('/messages')
                  ? {
                      width: '100%',
                      flex: 1,
                      minHeight: 0,
                      display: 'flex',
                      flexDirection: 'column',
                    }
                  : { width: '100%', maxWidth: layoutTokens.contentMaxWidth, mx: 'auto' }
              }
            >
              <Outlet />
            </Box>
          </Box>
        </Box>
      </Box>

      <Menu
        anchorEl={accountMenuAnchor}
        open={Boolean(accountMenuAnchor)}
        onClose={() => setAccountMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              minWidth: 240,
              mt: 1,
              borderRadius: '12px',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
            },
          },
        }}
      >
        <Box sx={{ px: 2, py: 1.25 }}>
          <Typography variant="subtitle2" noWrap sx={{ fontWeight: 600, color: 'text.primary' }}>
            {userName ?? 'Signed-in user'}
          </Typography>
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block' }}>
            {email ?? primaryRole}
          </Typography>
        </Box>
        <Divider />
        <MenuItem
          component={RouterLink}
          to={`${PORTAL_CONFIG[portal].path}/settings`}
          onClick={() => {
            setAccountMenuAnchor(null);
            setMobileOpen(false);
          }}
          sx={{ mt: 0.5 }}
        >
          <ListItemIcon>
            <GlassSettingsIcon size={18} />
          </ListItemIcon>
          {t('Settings')}
        </MenuItem>
        {availablePortals.length > 1 && (
          <MenuItem
            component={RouterLink}
            to="/portals"
            onClick={() => {
              setAccountMenuAnchor(null);
              setMobileOpen(false);
            }}
          >
            <ListItemIcon>
              <GlassSwapIcon size={18} />
            </ListItemIcon>
            {t('Switch workspace')}
          </MenuItem>
        )}
        <MenuItem onClick={signOut} disabled={signingOut}>
          <ListItemIcon>
            <GlassLogoutIcon size={18} />
          </ListItemIcon>
          {signingOut ? t('Signing out…') : t('Sign out')}
        </MenuItem>
      </Menu>

      <Dialog
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '16px',
              maxWidth: 600,
              width: '100%',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
              overflow: 'hidden',
              backgroundImage: 'none',
            },
          },
        }}
      >
        <Box sx={{ p: '14px 16px', borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              height: 46,
              px: 1.75,
              borderRadius: '10px',
              border: '1.5px solid #2B84EB',
              boxShadow: '0 0 0 4px rgba(43, 132, 235, 0.15)',
              bgcolor: 'background.paper',
            }}
          >
            <Box component="span" sx={{ display: 'inline-flex', color: '#71717A' }}>
              <NextAdminSearchIcon />
            </Box>
            <InputBase
              autoFocus
              fullWidth
              value={navFilter}
              onChange={(e) => {
                setNavFilter(e.target.value);
                setActiveSearchIdx(0);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('Search pages...')}
              inputProps={{ 'aria-label': t('Search pages') }}
              sx={{ fontSize: '0.9375rem', color: 'text.primary' }}
            />
            <Box
              component="button"
              type="button"
              onClick={() => setSearchModalOpen(false)}
              sx={{
                borderRadius: '6px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                px: 1.25,
                py: 0.4,
                fontSize: '0.75rem',
                fontWeight: 500,
                color: 'text.secondary',
                cursor: 'pointer',
                lineHeight: 1.2,
              }}
            >
              ESC
            </Box>
          </Box>
        </Box>

        <Box sx={{ maxHeight: 380, overflowY: 'auto', p: 2 }}>
          <Typography
            sx={{
              fontSize: '0.75rem',
              fontWeight: 600,
              color: '#71717A',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              px: 1.5,
              mb: 1,
            }}
          >
            MAIN MENU
          </Typography>

          <List sx={{ p: 0, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {visibleNavigation.map((item, idx) => (
              <ListItemButton
                key={item.section}
                selected={idx === activeSearchIdx}
                onMouseEnter={() => setActiveSearchIdx(idx)}
                onClick={() => {
                  navigate(item.path);
                  setSearchModalOpen(false);
                  setMobileOpen(false);
                }}
                sx={{
                  borderRadius: '10px',
                  px: 1.5,
                  py: 1.125,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                  bgcolor:
                    idx === activeSearchIdx
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : '#F9FAFB'
                      : 'transparent',
                  '&.Mui-selected': {
                    bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#F9FAFB',
                    '&:hover': {
                      bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#F3F4F6',
                    },
                  },
                  '&:hover': {
                    bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#F9FAFB',
                  },
                }}
              >
                {item.section === 'dashboard' ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                    <Typography component="span" sx={{ fontSize: '0.9375rem', color: '#71717A', mr: 0.5 }}>
                      Dashboard /
                    </Typography>
                    <Typography
                      component="span"
                      sx={{ fontSize: '0.9375rem', fontWeight: 500, color: 'text.primary' }}
                      noWrap
                    >
                      {getPortalLabel(portal, locale)}
                    </Typography>
                  </Box>
                ) : (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                    <Box
                      component="span"
                      sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 18,
                        height: 18,
                        color: 'text.primary',
                        flexShrink: 0,
                        '& svg': { width: 18, height: 18 },
                      }}
                    >
                      {item.icon}
                    </Box>
                    <Typography
                      component="span"
                      sx={{ fontSize: '0.9375rem', fontWeight: 500, color: 'text.primary' }}
                      noWrap
                    >
                      {item.label}
                    </Typography>
                  </Box>
                )}

                <Typography
                  component="span"
                  sx={{
                    fontSize: '0.875rem',
                    color: '#71717A',
                    flexShrink: 0,
                  }}
                >
                  {item.path}
                </Typography>
              </ListItemButton>
            ))}

            {roleFilteredNavigation.length === 0 && (
              <Typography role="status" variant="body2" color="text.secondary" sx={{ px: 1.5, py: 2 }}>
                {t('No matching sections.')}
              </Typography>
            )}
          </List>
        </Box>

        <Box
          sx={{
            px: 2.5,
            py: 1.5,
            borderTop: '1px solid',
            borderColor: 'divider',
            bgcolor: isDark ? activePreset.darkInset : '#FCFCFD',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5 }}>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
              <Box
                component="span"
                sx={{
                  width: 22,
                  height: 22,
                  borderRadius: '6px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  display: 'inline-grid',
                  placeItems: 'center',
                  fontSize: '0.75rem',
                  color: 'text.secondary',
                }}
              >
                ↑
              </Box>
              <Box
                component="span"
                sx={{
                  width: 22,
                  height: 22,
                  borderRadius: '6px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  display: 'inline-grid',
                  placeItems: 'center',
                  fontSize: '0.75rem',
                  color: 'text.secondary',
                }}
              >
                ↓
              </Box>
              <Typography component="span" sx={{ fontSize: '0.8125rem', color: 'text.secondary', ml: 0.5 }}>
                {t('Navigate')}
              </Typography>
            </Box>

            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
              <Box
                component="span"
                sx={{
                  width: 22,
                  height: 22,
                  borderRadius: '6px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  display: 'inline-grid',
                  placeItems: 'center',
                  fontSize: '0.75rem',
                  color: 'text.secondary',
                }}
              >
                ↵
              </Box>
              <Typography component="span" sx={{ fontSize: '0.8125rem', color: 'text.secondary', ml: 0.5 }}>
                {t('Select')}
              </Typography>
            </Box>
          </Box>

          <Box
            component="button"
            type="button"
            onClick={() => setSearchModalOpen(false)}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              border: 0,
              bgcolor: 'transparent',
              p: 0,
              cursor: 'pointer',
              color: 'text.secondary',
            }}
          >
            <Box
              component="span"
              sx={{
                borderRadius: '6px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                px: 0.875,
                py: 0.2,
                fontSize: '0.75rem',
                color: 'text.secondary',
              }}
            >
              ESC
            </Box>
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: 'text.secondary', fontWeight: 500 }}>
              {t('Close')}
            </Typography>
          </Box>
        </Box>
      </Dialog>

      <ThemeCustomizerDrawer
        open={themeDrawerOpen}
        onClose={() => setThemeDrawerOpen(false)}
      />

      {themePreferences.petCompanionId !== 'none' && (
        <Suspense fallback={null}>
          <PetCompanionWidget petId={themePreferences.petCompanionId} />
        </Suspense>
      )}
    </Box>
  );
}
