import { useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GatewayVerificationLogPanel } from '@/features/contracts/components/FinanceVisuals';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { buildAdminAuditHubItems, PortalHubNav } from '@/shared/ui/PortalHubNav';
import { QueryState } from '@/shared/ui/QueryState';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { AdminTableToolbar } from '../components/AdminTableToolbar';
import { auditLogApi, type AuditLogEntry } from '../api/auditLogApi';

const PAGE_SIZE = 50;

const OUTCOME_OPTIONS = [
  { value: 'ALL', label: 'All outcomes' },
  { value: 'SUCCESS', label: 'Success' },
  { value: 'DENIED', label: 'Denied' },
  { value: 'FAILURE', label: 'Failure' },
];

const TIME_RANGE_OPTIONS = [
  { value: 'ALL', label: 'All time' },
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
];

const KNOWN_ACTIONS = [
  'FLIGHT_SESSION_STARTED',
  'FLIGHT_SESSION_COMPLETED',
  'FLIGHT_SESSION_ABORTED',
  'FLIGHT_LOG_IMPORTED',
  'AIRSPACE_PROXIMITY_50M',
  'AIRSPACE_ZONE_BREACH',
  'PAYMENT_SETTLED',
  'DEPOSIT_SETTLED',
  'PAYOUT_SETTLED',
  'REFUND_INITIATED',
  'REFUND_COMPLETED',
  'INSPECTOR_PROFILE_UPDATED',
  'PLATFORM_SETTINGS_UPDATED',
  'AUDIT_LOG_RETENTION_PURGED',
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
];

export default function AdminAuditLogPage() {
  const { locale, t } = useLocale();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const queryClient = useQueryClient();
  const dateLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  const [searchParams] = useSearchParams();
  const activeAuditTab = searchParams.get('tab') === 'gateway' ? 'gateway' : 'activity';
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [timeRange, setTimeRange] = useState('ALL');
  const [hideAuthRefresh, setHideAuthRefresh] = useState(true);
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);

  const query = useQuery({
    queryKey: [
      'admin-audit-logs',
      page,
      search.trim(),
      actionFilter,
      outcomeFilter,
      timeRange,
    ],
    enabled: activeAuditTab === 'activity',
    queryFn: () =>
      auditLogApi.list({
        page,
        size: PAGE_SIZE,
        ...(search.trim() ? { query: search.trim() } : {}),
        ...(actionFilter !== 'ALL' ? { action: actionFilter } : {}),
        ...(outcomeFilter !== 'ALL' ? { outcome: outcomeFilter } : {}),
        ...(timeRange !== 'ALL' ? { days: Number(timeRange) } : {}),
      }),
  });

  const data = query.data;
  const rawItems = data?.items ?? [];
  const shouldHideRoutineAuth =
    hideAuthRefresh && actionFilter === 'ALL' && !search.trim();
  const items = shouldHideRoutineAuth
    ? rawItems.filter((entry) => entry.action !== 'AUTH_REFRESH')
    : rawItems;
  const hiddenRoutineCount = rawItems.length - items.length;

  const actionOptions = useMemo(() => {
    const available = new Set([...(data?.availableActions ?? []), ...KNOWN_ACTIONS]);
    if (actionFilter !== 'ALL') available.add(actionFilter);
    return [
      { value: 'ALL', label: t('All actions') },
      ...[...available].sort().map((action) => ({ value: action, label: action })),
    ];
  }, [actionFilter, data?.availableActions, t]);

  const setSearchAndReset = (value: string) => {
    setSearch(value);
    setPage(0);
  };

  return (
    <Box className="workspace-page" sx={{ width: '100%', maxWidth: 1200, mx: 'auto' }}>
      <PageHeader
        title={t('Audit & logs')}
        subtitle={t('Read-only record of privileged actions, payment webhooks, and flight logs.')}
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: activeAuditTab === 'gateway' ? t('Gateway audit log') : t('Activity log') },
        ]}
        actions={
          <Button
            variant="outlined"
            startIcon={<RefreshRounded />}
            onClick={() => {
              if (activeAuditTab === 'gateway') {
                void queryClient.invalidateQueries({ queryKey: ['gateway-transactions'] });
              } else {
                void query.refetch();
              }
            }}
            disabled={activeAuditTab === 'activity' && query.isFetching}
          >
            {t('Refresh')}
          </Button>
        }
      />

      <PortalHubNav
        ariaLabel={t('Audit & logs')}
        items={buildAdminAuditHubItems(activeAuditTab, t)}
      />

      {activeAuditTab === 'gateway' ? (
        <GatewayVerificationLogPanel portal="admin" hideRefresh />
      ) : (
        <>

      <AdminTableToolbar
        searchValue={search}
        onSearchChange={setSearchAndReset}
        searchPlaceholder={t('Search actor, target, or trace ID')}
        searchLabel={t('Search activity')}
        visibleCount={items.length}
        totalCount={data?.total ?? 0}
        onClearAll={() => {
          setSearch('');
          setActionFilter('ALL');
          setOutcomeFilter('ALL');
          setTimeRange('ALL');
          setPage(0);
        }}
        actions={
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={hideAuthRefresh}
                onChange={(event) => setHideAuthRefresh(event.target.checked)}
              />
            }
            label={
              <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                {t('Hide routine AUTH_REFRESH')}
              </Typography>
            }
            sx={{ m: 0 }}
          />
        }
        filters={[
          {
            key: 'action',
            label: t('Action'),
            value: actionFilter,
            options: actionOptions,
            onChange: (value) => {
              setActionFilter(value);
              setPage(0);
            },
            width: 230,
          },
          {
            key: 'outcome',
            label: t('Outcome'),
            value: outcomeFilter,
            options: OUTCOME_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.label),
            })),
            onChange: (value) => {
              setOutcomeFilter(value);
              setPage(0);
            },
          },
          {
            key: 'days',
            label: t('Time range'),
            value: timeRange,
            options: TIME_RANGE_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.label),
            })),
            onChange: (value) => {
              setTimeRange(value);
              setPage(0);
            },
          },
        ]}
      />

      <QueryState
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        isEmpty={items.length === 0}
        loadingLabel={t('Loading activity log…')}
        empty={
          <EmptyState
            title={t('No activity found')}
            description={
              hiddenRoutineCount > 0
                ? t('Only routine AUTH_REFRESH token renewals were recorded on this page.')
                : t('Privileged actions will appear here as they are recorded.')
            }
            action={
              hiddenRoutineCount > 0 ? (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => setHideAuthRefresh(false)}
                >
                  {t('Show routine AUTH_REFRESH')}
                </Button>
              ) : undefined
            }
          />
        }
      >
        <Box
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '10px',
            bgcolor: 'background.paper',
            overflow: 'hidden',
          }}
        >
          {isMobile ? (
            <Stack divider={<Divider />}>
              {items.map((entry) => (
                <Box
                  key={entry.id}
                  onClick={() => setSelectedEntry(entry)}
                  sx={{ p: 2, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                >
                  <Stack spacing={0.75}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                      <Typography sx={{ fontFamily: 'monospace', fontSize: '0.8125rem', fontWeight: 700, overflowWrap: 'anywhere' }}>
                        {entry.action}
                      </Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                        {entry.outcome || '—'}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {entry.actorFullName || entry.actorEmail || '—'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                      {entry.aggregateType} · {entry.aggregateId}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {new Date(entry.createdAt).toLocaleString(dateLocale)}
                    </Typography>
                  </Stack>
                </Box>
              ))}
            </Stack>
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Box
                component="table"
                sx={{ width: '100%', borderCollapse: 'collapse', minWidth: 860 }}
                aria-label={t('Activity log')}
              >
              <Box component="thead">
                <Box component="tr">
                  {[
                    t('Time'),
                    t('Actor'),
                    t('Action'),
                    t('Target'),
                    t('Outcome'),
                  ].map((header) => (
                    <Box
                      component="th"
                      key={header}
                      sx={{
                        textAlign: 'left',
                        px: 2,
                        py: 1.25,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: 'text.secondary',
                        letterSpacing: '0.02em',
                        bgcolor: (muiTheme) =>
                          muiTheme.palette.mode === 'dark'
                            ? 'rgba(255, 255, 255, 0.03)'
                            : '#F9FAFB',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {header}
                    </Box>
                  ))}
                </Box>
              </Box>
              <Box component="tbody">
                {items.map((entry) => (
                  <Box
                    component="tr"
                    key={entry.id}
                    tabIndex={0}
                    onClick={() => setSelectedEntry(entry)}
                    onKeyDown={(event: ReactKeyboardEvent) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedEntry(entry);
                      }
                    }}
                    sx={{
                      cursor: 'pointer',
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: -2,
                      },
                      '& td': {
                        px: 2,
                        py: 1.25,
                        fontSize: '0.875rem',
                        color: 'text.primary',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                      },
                    }}
                  >
                    <Box component="td" sx={{ whiteSpace: 'nowrap' }}>
                      {new Date(entry.createdAt).toLocaleString(dateLocale)}
                    </Box>
                    <Box component="td">
                      <Typography sx={{ fontWeight: 600, fontSize: '0.8125rem' }}>
                        {entry.actorFullName || entry.actorEmail || '—'}
                      </Typography>
                      {entry.actorEmail && entry.actorFullName && (
                        <Typography variant="caption" color="text.secondary">
                          {entry.actorEmail}
                        </Typography>
                      )}
                    </Box>
                    <Box component="td">
                      <Typography
                        component="span"
                        sx={{ fontFamily: 'monospace', fontSize: '0.8125rem' }}
                      >
                        {entry.action}
                      </Typography>
                    </Box>
                    <Box component="td">
                      <Typography variant="body2" color="text.secondary">
                        {entry.aggregateType} · {entry.aggregateId}
                      </Typography>
                    </Box>
                    <Box component="td">
                      <Typography variant="body2">{entry.outcome || '—'}</Typography>
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
          )}
        </Box>
      </QueryState>

      <PaginationFooter
        page={page + 1}
        pageSize={PAGE_SIZE}
        totalCount={data?.total ?? items.length}
        onPageChange={(nextPage) => setPage(nextPage - 1)}
        ariaLabel={t('Audit log pagination')}
      />
        </>
      )}

      <Dialog
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        fullWidth
        maxWidth="md"
      >
        {selectedEntry && (
          <>
            <DialogTitle
              sx={{
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                pr: 1.5,
              }}
            >
              <span>{t('Activity event detail')}</span>
              <IconButton
                size="small"
                onClick={() => setSelectedEntry(null)}
                aria-label={t('Close')}
                sx={{ color: 'text.secondary' }}
              >
                <CloseRounded fontSize="small" />
              </IconButton>
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    {t('Action')}
                  </Typography>
                  <Typography sx={{ fontFamily: 'monospace', fontSize: '0.875rem', fontWeight: 600 }}>
                    {selectedEntry.action}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 1.75,
                  }}
                >
                  <DetailField label={t('Actor')} value={selectedEntry.actorFullName} />
                  <DetailField label={t('Email')} value={selectedEntry.actorEmail} />
                  <DetailField label={t('Outcome')} value={selectedEntry.outcome} />
                  <DetailField
                    label={t('Timestamp')}
                    value={new Date(selectedEntry.createdAt).toLocaleString(dateLocale)}
                  />
                  <DetailField label={t('Target type')} value={selectedEntry.aggregateType} />
                  <DetailField label={t('Target ID')} value={selectedEntry.aggregateId} mono />
                  <DetailField label={t('Trace ID')} value={selectedEntry.traceId} mono />
                  <DetailField label={t('Event ID')} value={selectedEntry.id} mono />
                </Box>
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setSelectedEntry(null)}>{t('Close')}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}

function DetailField({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
}) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        color={value ? 'text.primary' : 'text.secondary'}
        sx={mono ? { fontFamily: 'monospace', overflowWrap: 'anywhere' } : undefined}
      >
        {value || '—'}
      </Typography>
    </Box>
  );
}
