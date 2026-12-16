import { useMemo } from 'react';
import { Link as RouterLink, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Stack } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { inspectionApi } from '@/features/inspections/api/inspectionApi';
import { smartDroneHubApi } from '@/features/inspections/api/smartDroneHubApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { filterViolationsForFlight } from '@/features/reports/components/airspaceAlertSummary';
import { adminFlightLogApi, type AdminFlightLogItem } from '../api/adminFlightLogApi';
import { AdminFlightLogTelemetryView } from '../components/AdminFlightLogTelemetryView';

interface FlightLogLocationState {
  flightLog?: AdminFlightLogItem;
}

export default function AdminFlightLogDetailPage() {
  const { flightId = '' } = useParams<{ flightId: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { locale, t } = useLocale();
  const tr = (vi: string, en: string) => (locale === 'vi' ? vi : en);

  const stateFlightLog = (location.state as FlightLogLocationState | null)?.flightLog;
  const routeFlightLog =
    stateFlightLog && stateFlightLog.flightId === flightId ? stateFlightLog : undefined;
  const inspectionIdParam = searchParams.get('inspectionId')?.trim() || undefined;

  const lookupQuery = useQuery({
    queryKey: ['admin-flight-log-detail-lookup', flightId, inspectionIdParam ?? 'all'],
    queryFn: async () => {
      const response = await adminFlightLogApi.list({
        page: 0,
        size: 100,
        ...(inspectionIdParam ? { inspectionId: inspectionIdParam } : {}),
      });
      return response.items.find((item) => item.flightId === flightId) ?? null;
    },
    enabled: Boolean(flightId) && !routeFlightLog,
  });

  const flightLog = routeFlightLog ?? lookupQuery.data ?? null;

  const reportQuery = useQuery({
    queryKey: [
      'admin-flight-log',
      'flight-report',
      flightLog?.inspectionId ?? '',
      flightLog?.fieldSessionId ?? '',
      flightLog?.flightId ?? '',
    ],
    queryFn: () =>
      smartDroneHubApi.flightReport(
        flightLog!.inspectionId,
        flightLog!.fieldSessionId,
        flightLog!.flightId,
      ),
    enabled: Boolean(flightLog?.inspectionId && flightLog?.fieldSessionId),
    retry: false,
  });

  const violationsQuery = useQuery({
    queryKey: [
      'admin-flight-log',
      'violations',
      flightLog?.inspectionId ?? '',
      flightLog?.fieldSessionId ?? '',
    ],
    queryFn: () =>
      smartDroneHubApi.listAirspaceViolations(flightLog!.inspectionId, flightLog!.fieldSessionId),
    enabled: Boolean(flightLog?.inspectionId && flightLog?.fieldSessionId),
    retry: false,
  });

  const inspectionQuery = useQuery({
    queryKey: ['admin-flight-log', 'inspection', flightLog?.inspectionId ?? ''],
    queryFn: () => inspectionApi.getById(flightLog!.inspectionId),
    enabled: Boolean(flightLog?.inspectionId),
    retry: false,
  });

  const evidenceQuery = useQuery({
    queryKey: ['admin-flight-log', 'evidence', flightLog?.inspectionId ?? ''],
    queryFn: () => inspectionApi.listEvidence(flightLog!.inspectionId),
    enabled: Boolean(flightLog?.inspectionId),
    retry: false,
  });

  const scopedViolations = useMemo(() => {
    const raw = violationsQuery.data ?? [];
    if (!flightLog) return raw;
    return filterViolationsForFlight(
      raw,
      flightLog.flightId,
      reportQuery.data?.startedAt ?? flightLog.startedAt,
      reportQuery.data?.endedAt ?? flightLog.endedAt,
    );
  }, [violationsQuery.data, flightLog, reportQuery.data?.startedAt, reportQuery.data?.endedAt]);

  const flightTitle = flightLog
    ? flightLog.flightLabel || `${tr('Chuyến bay', 'Flight')} #${flightLog.flightNumber}`
    : tr('Chi tiết chuyến bay', 'Flight log details');
  const pageTitle = flightTitle;

  const handleRefresh = () => {
    if (!routeFlightLog) void lookupQuery.refetch();
    if (flightLog) {
      void reportQuery.refetch();
      void violationsQuery.refetch();
      void inspectionQuery.refetch();
      void evidenceQuery.refetch();
    }
  };

  return (
    <Box className="workspace-page">
      <PageHeader
        title={pageTitle}
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: tr('Nhật ký chuyến bay', 'Flight logs'), to: '/admin/flight-logs' },
          { label: flightTitle },
        ]}
        actions={
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button
              component={RouterLink}
              to="/admin/flight-logs"
              size="small"
              variant="outlined"
              startIcon={<ArrowBackRounded fontSize="small" />}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {t('Back to flight logs')}
            </Button>
            {flightLog && (
              <Button
                component={RouterLink}
                to={`/admin/inspections/${flightLog.inspectionId}/audit`}
                size="small"
                variant="outlined"
                endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
              >
                {t('Inspection audit')}
              </Button>
            )}
            <Button
              size="small"
              variant="outlined"
              startIcon={<RefreshRounded fontSize="small" />}
              onClick={handleRefresh}
              disabled={reportQuery.isFetching || lookupQuery.isFetching}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {t('Refresh')}
            </Button>
          </Stack>
        }
      />

      <QueryState
        isLoading={!routeFlightLog && lookupQuery.isLoading}
        error={!routeFlightLog ? lookupQuery.error : null}
        onRetry={() => void lookupQuery.refetch()}
        isEmpty={!routeFlightLog && !lookupQuery.isLoading && !flightLog}
        empty={
          <EmptyState
            title={t('Flight log not found')}
            description={t('This flight log could not be located or you do not have access to it.')}
            action={
              <Button
                component={RouterLink}
                to="/admin/flight-logs"
                size="small"
                variant="outlined"
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
              >
                {t('Back to flight logs')}
              </Button>
            }
          />
        }
      >
        {flightLog && (
          <AdminFlightLogTelemetryView
            flightLog={flightLog}
            report={reportQuery.data}
            reportLoading={reportQuery.isLoading}
            reportError={reportQuery.error}
            onRetryReport={() => void reportQuery.refetch()}
            violations={scopedViolations}
            inspection={inspectionQuery.data}
            evidenceList={evidenceQuery.data ?? []}
          />
        )}
      </QueryState>
    </Box>
  );
}
