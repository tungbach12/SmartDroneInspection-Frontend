import { Suspense, type ReactNode } from 'react';
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  redirect,
  RouterProvider,
} from 'react-router-dom';
import { lazyWithRetry } from './lazyWithRetry';
import { AppErrorBoundary, RouteErrorFallback } from './RouteErrorFallback';
import { BrandLoadingScreen } from '@/shared/components/BrandLoadingScreen';
import {
  getLegacySectionRedirectPath,
  getPortalEntryPath,
  getPortalRoles,
  getSectionPath,
  getSectionPathSegment,
  getSectionRoles,
  LEGACY_ADMIN_REDIRECTS,
  PORTAL_IDS,
  SECTION_IDS,
  type PortalId,
  type SectionId,
} from '@/app/permissions/accessPolicy';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import {
  AuthSessionBootstrapper,
  PublicOnly,
} from '@/features/auth/components/AuthSessionBootstrapper';
import AccessDeniedPage from '@/features/auth/pages/AccessDeniedPage';
import { LOGIN_AUDIENCES, LOGIN_PAGES } from '@/features/auth/utils/loginAudience';
import LandingPage from '@/features/landing/pages/LandingPage';
import { getDedicatedLandingAudience, LANDING_PATHS, type LandingAudience } from '@/features/landing/landingAudience';
import PortalSelectionPage from '@/app/pages/PortalSelectionPage';
import { useAuthStore } from '@/features/auth/store/authStore';
import { ToastHost } from '@/shared/ui/Toast';
import { useLocale } from '@/shared/i18n/LocaleProvider';

const AppShell = lazyWithRetry(() =>
  import('@/app/layouts/AppShell').then(({ AppShell }) => ({ default: AppShell })),
);
const MotionLabPage = lazyWithRetry(() =>
  import('@/features/landing/pages/MotionLabPage').then(({ MotionLabPage }) => ({
    default: MotionLabPage,
  })),
);
const LoginPage = lazyWithRetry(() => import('@/features/auth/pages/LoginPage'));
const OAuthCallbackPage = lazyWithRetry(() => import('@/features/auth/pages/OAuthCallbackPage'));
const RegisterPage = lazyWithRetry(() => import('@/features/auth/pages/RegisterPage'));
const InspectorRegisterPage = lazyWithRetry(
  () => import('@/features/auth/pages/InspectorRegisterPage'),
);
const AccountSecurityPage = lazyWithRetry(
  () => import('@/features/auth/pages/AccountSecurityPage'),
);
const DashboardPage = lazyWithRetry(
  () => import('@/features/dashboard/pages/DashboardPage'),
);
const AssetsPage = lazyWithRetry(() => import('@/features/assets/pages/AssetsPage'));
const ContractTemplatesPage = lazyWithRetry(() => import('@/features/contracts/pages/ContractTemplatesPage'));
const ContractTemplateEditorPage = lazyWithRetry(() => import('@/features/contracts/pages/ContractTemplateEditorPage'));
const AdminContractHistoryPage = lazyWithRetry(() => import('@/features/contracts/pages/AdminContractHistoryPage'));
const AssetCatalogPage = lazyWithRetry(() => import('@/features/assets/pages/AssetCatalogPage'));
const FlightDroneConfigPage = lazyWithRetry(
  () => import('@/features/assets/pages/FlightDroneConfigPage'),
);
const InspectorDroneRegistrationPage = lazyWithRetry(
  () => import('@/features/assets/pages/InspectorDroneRegistrationPage'),
);
const FinanceHistoryPage = lazyWithRetry(
  () => import('@/features/contracts/pages/FinanceHistoryPage'),
);
const InspectorOnboardingPage = lazyWithRetry(
  () => import('@/features/admin/pages/InspectorOnboardingPage'),
);
const InspectionsPage = lazyWithRetry(
  () => import('@/features/inspections/pages/InspectionsPage'),
);
const ReportsPage = lazyWithRetry(() => import('@/features/reports/pages/ReportsPage'));
const ReportDetailPage = lazyWithRetry(
  () => import('@/features/reports/pages/ReportDetailPage'),
);
const ManagerReportReviewPage = lazyWithRetry(
  () => import('@/features/reports/pages/ManagerReportReviewPage'),
);
const CustomerReportDeliverablePage = lazyWithRetry(
  () => import('@/features/reports/pages/CustomerReportDeliverablePage'),
);
const InspectionDetailPage = lazyWithRetry(
  () => import('@/features/inspections/pages/InspectionDetailPage'),
);
const InspectionProgressPage = lazyWithRetry(
  () => import('@/features/inspections/pages/InspectionProgressPage'),
);
const OrganizationReportReviewPage = lazyWithRetry(
  () => import('@/features/reports/pages/ReportDetailPage'),
);
const InspectionEvidencePage = lazyWithRetry(
  () => import('@/features/inspections/pages/InspectionEvidencePage'),
);
const InspectionFindingsPage = lazyWithRetry(
  () => import('@/features/inspections/pages/InspectionFindingsPage'),
);
const InspectionReportPage = lazyWithRetry(
  () => import('@/features/inspections/pages/InspectionReportPage'),
);

const FieldSessionPage = lazyWithRetry(
  () => import('@/features/inspections/pages/FieldSessionPage'),
);
const PlatformUsersPage = lazyWithRetry(
  () => import('@/features/admin/pages/PlatformUsersPage'),
);
const ManagerPartnerInspectorsPage = lazyWithRetry(
  () => import('@/features/admin/pages/ManagerPartnerInspectorsPage'),
);
const ContractsPage = lazyWithRetry(
  () => import('@/features/contracts/pages/ContractsPage'),
);
const ContractInboxPage = lazyWithRetry(
  () => import('@/features/contracts/pages/ContractInboxPage'),
);
const PlatformSettingsHubPage = lazyWithRetry(
  () => import('@/features/admin/pages/PlatformSettingsHubPage'),
);
const Mf1ReviewPage = lazyWithRetry(
  () => import('@/features/admin/pages/Mf1ReviewPage'),
);
const AdminAuditLogPage = lazyWithRetry(
  () => import('@/features/admin/pages/AdminAuditLogPage'),
);
const AdminFlightLogsPage = lazyWithRetry(
  () => import('@/features/admin/pages/AdminFlightLogsPage'),
);
const AdminFlightLogDetailPage = lazyWithRetry(
  () => import('@/features/admin/pages/AdminFlightLogDetailPage'),
);
const NotificationsPage = lazyWithRetry(
  () => import('@/features/notifications/pages/NotificationsPage'),
);
const PetLabPreviewPage = lazyWithRetry(
  () => import('@/features/pets3d/PetLabPreviewPage'),
);

const SECTION_ELEMENTS: Record<SectionId, ReactNode> = {
  dashboard: <DashboardPage />,
  contracts: <ContractsPage />,
  messages: <ContractInboxPage />,
  assets: <AssetsPage />,
  'asset-catalog': <AssetCatalogPage />,
  'contract-templates': <ContractTemplatesPage />,
  'contract-history': <AdminContractHistoryPage />,
  'flight-drone-config': <FlightDroneConfigPage />,
  inspections: <InspectionsPage />,
  reports: <ReportsPage />,
  'platform-users': <PlatformUsersPage />,
  'platform-settings': <PlatformSettingsHubPage />,
  'onboarding-reviews': <Mf1ReviewPage fixedQueue="inspectors" />,
  'drone-registrations': <Mf1ReviewPage fixedQueue="drones" />,
  'customer-airspace': <Navigate to="../onboarding-reviews" replace />,
  'audit-logs': <AdminAuditLogPage />,
  'flight-logs': <AdminFlightLogsPage />,
  'inspector-drones': <InspectorDroneRegistrationPage />,
  notifications: <NotificationsPage />,
  'finance-history': <FinanceHistoryPage />,
  'payout-settlements': <FinanceHistoryPage mode="payouts" />,
  settings: <AccountSecurityPage />,
};

function resolvePortalSectionElement(
  portal: PortalId,
  section: SectionId,
): ReactNode {
  if (portal === 'manager' && section === 'platform-users') {
    return <ManagerPartnerInspectorsPage />;
  }
  return SECTION_ELEMENTS[section];
}

function InspectionWorkspaceIndexRedirect() {
  const roles = useAuthStore((state) => state.roles);
  if (roles.includes('CUSTOMER')) {
    return <Navigate to="tracking" replace state={{ autoResumeStep: true }} />;
  }
  const isReviewer = roles.some((role) =>
    ['MANAGER', 'ADMIN'].includes(role),
  );
  return (
    <Navigate
      to={isReviewer ? 'review' : 'permit'}
      replace
      state={{ autoResumeStep: true }}
    />
  );
}

function InspectionReportStage() {
  const roles = useAuthStore((state) => state.roles);
  if (roles.includes('CUSTOMER')) {
    return <CustomerReportDeliverablePage stage="report" />;
  }
  const isReviewer = roles.some((role) =>
    ['MANAGER', 'ADMIN'].includes(role),
  );
  return isReviewer
    ? <Navigate to="../review" replace />
    : <InspectionReportPage />;
}

function PortalEntryRedirect() {
  const roles = useAuthStore((state) => state.roles);
  return <Navigate to={getPortalEntryPath(roles)} replace />;
}

function LegacySectionRedirect({ section }: { section: SectionId }) {
  const roles = useAuthStore((state) => state.roles);
  return (
    <Navigate to={getLegacySectionRedirectPath(roles, section)} replace />
  );
}

const portalRoutes = PORTAL_IDS.map((portal: PortalId) => {
  return {
    path: portal,
    element: (
      <RequireAuth roles={getPortalRoles(portal)}>
        <AppShell portal={portal} />
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: (
          <Navigate to={getSectionPath(portal, 'dashboard')} replace />
        ),
      },
      // Only the sections a portal actually grants get a route. A section with an empty role list
      // (Workforce outside the client workspace) must not be reachable at /<portal>/<section> at
      // all — otherwise it would exist as a URL that always denies instead of not existing.
      ...SECTION_IDS.filter(
        (section) => getSectionRoles(portal, section).length > 0,
      ).map((section) => ({
        path: getSectionPathSegment(section),
        element: (
          <RequireAuth roles={getSectionRoles(portal, section)}>
            {resolvePortalSectionElement(portal, section)}
          </RequireAuth>
        ),
      })),
      {
        path: 'inspections/:inspectionId',
        element: (
          <RequireAuth roles={getSectionRoles(portal, 'inspections')}>
            <InspectionDetailPage />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <InspectionWorkspaceIndexRedirect /> },
          { path: 'tracking', element: <InspectionProgressPage /> },
          ...(portal === 'admin' || portal === 'manager'
            ? [
                {
                  path: 'audit',
                  element: (
                    <RequireAuth roles={['ADMIN', 'MANAGER']}>
                      <ManagerReportReviewPage stage="audit" />
                    </RequireAuth>
                  ),
                },
              ]
            : []),
          ...(portal === 'client' || portal === 'admin' || portal === 'manager'
            ? [
                {
                  path: 'review',
                  element: (
                    <RequireAuth roles={['CUSTOMER', 'ADMIN', 'MANAGER']}>
                      {portal === 'manager' || portal === 'admin' ? (
                        <ManagerReportReviewPage stage="review" />
                      ) : (
                        <OrganizationReportReviewPage />
                      )}
                    </RequireAuth>
                  ),
                },
              ]
            : []),
          ...(portal === 'manager'
            ? [
                {
                  path: 'payout',
                  element: (
                    <RequireAuth roles={['MANAGER']}>
                      <ManagerReportReviewPage stage="payout" />
                    </RequireAuth>
                  ),
                },
              ]
            : []),
          ...(portal === 'client' || portal === 'manager'
            ? [
                {
                  path: 'settlement',
                  element: (
                    <RequireAuth roles={['CUSTOMER', 'MANAGER']}>
                      {portal === 'manager' ? (
                        <ManagerReportReviewPage stage="settlement" />
                      ) : (
                        <CustomerReportDeliverablePage stage="settlement" />
                      )}
                    </RequireAuth>
                  ),
                },
              ]
            : []),
          { path: 'evidence', element: <InspectionEvidencePage /> },
          { path: 'findings', element: <InspectionFindingsPage /> },
          { path: 'report', element: <InspectionReportStage /> },
          ...(portal === 'admin' || portal === 'manager' || portal === 'operations'
            ? [
                {
                  path: 'permit',
                  element: (
                    <RequireAuth roles={['INSPECTOR', 'ADMIN', 'MANAGER']}>
                      <FieldSessionPage stage="permit" />
                    </RequireAuth>
                  ),
                },
              ]
            : []),
          ...(portal === 'manager' || portal === 'operations'
            ? [
                {
                  path: 'pre-flight',
                  element: (
                    <RequireAuth roles={['INSPECTOR', 'ADMIN', 'MANAGER']}>
                      <FieldSessionPage stage="pre-flight" />
                    </RequireAuth>
                  ),
                },
                {
                  path: 'field-session',
                  element: (
                    <RequireAuth roles={['INSPECTOR', 'ADMIN', 'MANAGER']}>
                      <FieldSessionPage stage="flight" />
                    </RequireAuth>
                  ),
                },
                {
                  path: 'post-flight',
                  element: (
                    <RequireAuth roles={['INSPECTOR', 'ADMIN', 'MANAGER']}>
                      <FieldSessionPage stage="post-flight" />
                    </RequireAuth>
                  ),
                },
              ]
            : []),
        ],
      },
      {
        path: 'reports/:inspectionId',
        element: (
          <RequireAuth roles={getSectionRoles(portal, 'reports')}>
            <ReportDetailPage />
          </RequireAuth>
        ),
      },
      {
        path: 'partner-onboarding',
        element: (
          <RequireAuth roles={['INSPECTOR']}>
            <InspectorOnboardingPage />
          </RequireAuth>
        ),
      },
      {
        path: 'account/security',
        element: <Navigate to="../settings" replace />,
      },
      {
        path: 'settings',
        element: (
          <RequireAuth roles={getSectionRoles(portal, 'settings')}>
            <AccountSecurityPage />
          </RequireAuth>
        ),
      },
      ...(portal === 'admin'
        ? [
            {
              path: 'contract-templates/edit/:versionId?',
              element: (
                <RequireAuth roles={getSectionRoles(portal, 'contract-templates')}>
                  <ContractTemplateEditorPage />
                </RequireAuth>
              ),
            },
            {
              path: 'flight-logs/:flightId',
              element: (
                <RequireAuth roles={['ADMIN']}>
                  <AdminFlightLogDetailPage />
                </RequireAuth>
              ),
            },
            ...Object.entries(LEGACY_ADMIN_REDIRECTS).map(([path, target]) => ({
              path,
              element: <Navigate to={target} replace />,
            })),
          ]
        : []),
    ],
  };
});

function redirectToDedicatedLanding(request: Request, audience: LandingAudience) {
  const dedicatedAudience = getDedicatedLandingAudience(new URL(request.url).hostname);
  return dedicatedAudience && dedicatedAudience !== audience
    ? redirect(LANDING_PATHS[dedicatedAudience])
    : null;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Outlet />,
    errorElement: <RouteErrorFallback />,
    children: [
      {
        index: true,
        element: <LandingPage />,
        loader: ({ request }) => redirectToDedicatedLanding(request, 'customer'),
      },
      {
        path: 'customer',
        element: <LandingPage audience="customer" />,
        loader: ({ request }) => redirectToDedicatedLanding(request, 'customer'),
      },
      {
        path: 'inspector',
        element: <LandingPage audience="inspector" />,
        loader: ({ request }) => redirectToDedicatedLanding(request, 'inspector'),
      },
      {
        path: 'staff',
        element: <LandingPage audience="staff" />,
        loader: ({ request }) => redirectToDedicatedLanding(request, 'staff'),
      },
      {
        path: 'motion-lab',
        element: <MotionLabPage />,
      },
      {
        path: 'pet-lab',
        element: <PetLabPreviewPage />,
      },
      {
        path: 'login',
        element: (
          <PublicOnly>
            <LoginPage key="default" />
          </PublicOnly>
        ),
      },
      ...LOGIN_AUDIENCES.map((audience) => ({
        path: LOGIN_PAGES[audience].path.slice(1),
        element: (
          <PublicOnly>
            <LoginPage key={audience} audience={audience} />
          </PublicOnly>
        ),
      })),
      {
        path: 'auth/callback',
        element: <OAuthCallbackPage />,
      },
      {
        path: 'register',
        element: (
          <PublicOnly>
            <RegisterPage />
          </PublicOnly>
        ),
      },
      {
        path: 'inspector/register',
        element: (
          <PublicOnly>
            <InspectorRegisterPage />
          </PublicOnly>
        ),
      },
      {
        path: 'register-inspector',
        element: <Navigate to="/inspector/register" replace />,
      },
      { path: 'forbidden', element: <AccessDeniedPage /> },
      {
        path: 'portals',
        element: (
          <RequireAuth>
            <PortalSelectionPage />
          </RequireAuth>
        ),
      },
      ...portalRoutes,
      {
        element: <RequireAuth />,
        children: [
          { path: 'dashboard', element: <PortalEntryRedirect /> },
          ...SECTION_IDS.filter((section) => section !== 'dashboard').map(
            (section) => ({
              path: getSectionPathSegment(section),
              element: <LegacySectionRedirect section={section} />,
            }),
          ),
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export function RouterWithToast() {
  const { t } = useLocale();
  return (
    <>
      <AppErrorBoundary>
        <Suspense fallback={<BrandLoadingScreen label={t('Loading page')} />}>
          <AuthSessionBootstrapper />
          <RouterProvider router={router} />
        </Suspense>
      </AppErrorBoundary>
      <ToastHost />
    </>
  );
}
