import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { EmptyState } from '@/shared/ui/EmptyState';
import { MetricCard } from '@/shared/ui/MetricCard';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { buildAdminAuditHubItems, PortalHubNav } from '@/shared/ui/PortalHubNav';
import { QueryState } from '@/shared/ui/QueryState';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { adminFlightLogApi, type AdminFlightLogItem } from '../api/adminFlightLogApi';

const PAGE_SIZE = 25;

function formatDuration(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function formatTelemetrySourceChip(source: string | null): string {
  if (!source) return 'PLANNED';
  return source
    .replace('MISSION_PLANNER_', '')
    .replace('MANUAL_DECLARATION', 'MANUAL')
    .replace('IMPORTED_LOG_', '');
}

function isLiveTelemetrySource(source: string | null): boolean {
  const normalized = (source ?? '').toUpperCase();
  return normalized.includes('LIVE') || normalized.includes('MAVLINK');
}

function buildFlightLogDetailPath(item: AdminFlightLogItem): string {
  return `/admin/flight-logs/${item.flightId}?inspectionId=${encodeURIComponent(item.inspectionId)}`;
}

export default function AdminFlightLogsPage() {
  const { locale, formatDate, t } = useLocale();
  const tr = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialInspectorId = searchParams.get('inspectorId') ?? '';

  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [inspectorId, setInspectorId] = useState(initialInspectorId);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const query = useQuery({
    queryKey: [
      'admin-flight-logs',
      page,
      search.trim(),
      inspectorId.trim(),
      statusFilter,
      sourceFilter,
      fromDate,
      toDate,
    ],
    queryFn: () =>
      adminFlightLogApi.list({
        page,
        size: PAGE_SIZE,
        ...(inspectorId.trim() ? { inspectorId: inspectorId.trim() } : {}),
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(sourceFilter !== 'ALL' ? { telemetrySource: sourceFilter } : {}),
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
        ...(search.trim() ? { query: search.trim() } : {}),
      }),
  });

  const data = query.data;
  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const totalElements = data?.totalElements ?? items.length;

  const liveCount = useMemo(
    () => items.filter((i) => isLiveTelemetrySource(i.telemetrySource)).length,
    [items],
  );
  const violationsCount = useMemo(
    () => items.reduce((sum, i) => sum + (i.airspaceViolationsCount || 0), 0),
    [items],
  );

  const hasActiveFilters = Boolean(
    search.trim() ||
      inspectorId.trim() ||
      statusFilter !== 'ALL' ||
      sourceFilter !== 'ALL' ||
      fromDate ||
      toDate,
  );

  const clearFilters = () => {
    setSearch('');
    setInspectorId('');
    setStatusFilter('ALL');
    setSourceFilter('ALL');
    setFromDate('');
    setToDate('');
    setPage(0);
    if (searchParams.has('inspectorId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('inspectorId');
      setSearchParams(next, { replace: true });
    }
  };

  const openFlightDetail = (item: AdminFlightLogItem) => {
    navigate(buildFlightLogDetailPath(item), { state: { flightLog: item } });
  };

  return (
    <Box className="workspace-page">
      <PageHeader
        title={tr('Nhật ký chuyến bay toàn hệ thống', 'Centralized flight logs')}
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: tr('Nhật ký chuyến bay', 'Flight logs') },
        ]}
        actions={
          <Button
            size="small"
            variant="outlined"
            startIcon={<RefreshRounded />}
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
          >
            {t('Refresh')}
          </Button>
        }
      />

      <PortalHubNav
        ariaLabel={t('Audit & logs')}
        items={buildAdminAuditHubItems('flight-logs', t)}
      />

      <Stack spacing={2}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
            gap: 2,
          }}
        >
          <MetricCard
            label={tr('Tổng chuyến bay', 'Total flights')}
            value={String(data?.totalElements ?? 0)}
            showTrend={false}
            iconType="flight"
          />
          <MetricCard
            label={tr('Telemetry trực tiếp (trang này)', 'Live telemetry (page)')}
            value={String(liveCount)}
            subtext={tr('Tính trên trang hiện tại', 'On current page')}
            showTrend={false}
            iconType="eye"
          />
          <MetricCard
            label={tr('Cảnh báo vùng bay (trang này)', 'Airspace alerts (page)')}
            value={String(violationsCount)}
            subtext={tr('Tính trên trang hiện tại', 'On current page')}
            showTrend={false}
            iconType="alert"
          />
        </Box>

        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
          <Box
            sx={{
              display: 'grid',
              gap: 1.25,
              alignItems: 'center',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(3, minmax(0, 1fr))',
                lg: 'minmax(170px, 1.5fr) minmax(135px, 1fr) minmax(145px, 1fr) minmax(130px, 0.9fr) minmax(130px, 0.9fr) auto',
              },
            }}
          >
            <TextField
              size="small"
              fullWidth
              label={tr('Tìm kiếm', 'Search')}
              placeholder={tr('Inspector, drone, công trình…', 'Inspector, drone, asset…')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
            <TextField
              select
              size="small"
              fullWidth
              label={t('Status')}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
            >
              <MenuItem value="ALL">{t('All statuses')}</MenuItem>
              <MenuItem value="IN_FLIGHT">{t('In Flight')}</MenuItem>
              <MenuItem value="RETURNING">{t('Returning')}</MenuItem>
              <MenuItem value="READY">{t('Ready')}</MenuItem>
              <MenuItem value="LANDED">{t('Landed')}</MenuItem>
              <MenuItem value="FIELD_COMPLETED">{t('Field Completed')}</MenuItem>
              <MenuItem value="IN_PROGRESS">{t('In Progress')}</MenuItem>
              <MenuItem value="ABORTED">{t('Aborted')}</MenuItem>
              <MenuItem value="UNKNOWN">{t('Unknown')}</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              fullWidth
              label={tr('Nguồn', 'Source')}
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(0);
              }}
            >
              <MenuItem value="ALL">{tr('Tất cả nguồn', 'All sources')}</MenuItem>
              <MenuItem value="MISSION_PLANNER_MAVLINK">{tr('MAVLink trực tiếp', 'MAVLink live')}</MenuItem>
              <MenuItem value="LIVE_TELEMETRY">{tr('Telemetry trực tiếp', 'Live telemetry')}</MenuItem>
              <MenuItem value="IMPORTED_LOG_CSV">{tr('Nhật ký CSV', 'CSV log')}</MenuItem>
              <MenuItem value="IMPORTED_LOG_KML">{tr('Nhật ký KML', 'KML log')}</MenuItem>
              <MenuItem value="IMPORTED_LOG_GPX">{tr('Nhật ký GPX', 'GPX log')}</MenuItem>
              <MenuItem value="IMPORTED_LOG_SRT">{tr('Phụ đề SRT', 'SRT log')}</MenuItem>
              <MenuItem value="MANUAL_DECLARATION">{tr('Khai báo thủ công', 'Manual declaration')}</MenuItem>
            </TextField>
            <TextField
              size="small"
              fullWidth
              type="date"
              label={tr('Từ ngày', 'From')}
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(0);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              size="small"
              fullWidth
              type="date"
              label={tr('Đến ngày', 'To')}
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(0);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Button
              size="small"
              variant="text"
              disabled={!hasActiveFilters}
              onClick={clearFilters}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                justifySelf: { xs: 'start', lg: 'end' },
                px: 1.25,
              }}
            >
              {t('Clear filters')}
            </Button>
          </Box>
        </Paper>

        <QueryState
          isLoading={query.isLoading}
          error={query.error}
          onRetry={() => void query.refetch()}
          isEmpty={!query.isLoading && items.length === 0}
          empty={<EmptyState title={tr('Chưa có nhật ký bay phù hợp', 'No matching flight logs')} />}
        >
          <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
            {isMobile ? (
              <Stack spacing={1.25} sx={{ p: 1.5 }}>
                {items.map((item) => {
                  const sourceLabel = formatTelemetrySourceChip(item.telemetrySource);
                  const detailPath = buildFlightLogDetailPath(item);
                  return (
                    <Paper
                      key={item.flightId}
                      variant="outlined"
                      onClick={() => openFlightDetail(item)}
                      sx={{
                        p: 1.5,
                        borderRadius: '8px',
                        bgcolor: 'background.default',
                        cursor: 'pointer',
                        '&:hover': { bgcolor: 'action.hover' },
                      }}
                    >
                      <Stack spacing={1}>
                        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                              {item.flightLabel || `#${item.flightNumber}`}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {item.flightDate ? formatDate(item.flightDate, { dateStyle: 'medium' }) : '—'}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
                            {item.airspaceViolationsCount > 0 ? (
                              <Chip
                                size="small"
                                color="error"
                                icon={<WarningAmberRounded sx={{ fontSize: 14 }} />}
                                label={item.airspaceViolationsCount}
                                sx={{ fontWeight: 700, '& .MuiChip-label': { px: 0.75 } }}
                              />
                            ) : (
                              <Chip
                                size="small"
                                color="success"
                                variant="outlined"
                                label="OK"
                                sx={{ '& .MuiChip-label': { px: 0.875 } }}
                              />
                            )}
                            <StatusChip status={item.flightFinalState ?? 'PLANNED'} />
                          </Stack>
                        </Stack>

                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {item.assetName ?? '—'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {[item.inspectorName, item.droneModel, item.droneSerialNumber].filter(Boolean).join(' · ')}
                          </Typography>
                        </Box>

                        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Chip
                              size="small"
                              variant="outlined"
                              label={sourceLabel}
                              sx={{ fontSize: '0.75rem', fontWeight: 600 }}
                            />
                            <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {formatDuration(item.flightDurationSeconds)}
                              {item.distanceFlownMeters != null ? ` · ${Math.round(item.distanceFlownMeters)} m` : ''}
                              {item.startBatteryPercent != null && item.endBatteryPercent != null
                                ? ` · ${item.startBatteryPercent}→${item.endBatteryPercent}%`
                                : ''}
                            </Typography>
                          </Stack>
                          <Button
                            component={Link}
                            to={detailPath}
                            state={{ flightLog: item }}
                            size="small"
                            onClick={(e) => e.stopPropagation()}
                            endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                            sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}
                          >
                            {tr('Xem', 'Open')}
                          </Button>
                        </Stack>
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table
                  size="small"
                  sx={{
                    '&& .MuiTableHead-root .MuiTableCell-root, && .MuiTableBody-root .MuiTableCell-root': {
                      px: 0.75,
                      py: 1.125,
                    },
                    '&& .MuiTableHead-root .MuiTableCell-root': { whiteSpace: 'nowrap' },
                    '&& .MuiTableHead-root .MuiTableCell-root:first-of-type, && .MuiTableBody-root .MuiTableCell-root:first-of-type': {
                      pl: 1.75,
                    },
                    '&& .MuiTableHead-root .MuiTableCell-root:last-of-type, && .MuiTableBody-root .MuiTableCell-root:last-of-type': {
                      pr: 1.75,
                    },
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell>{tr('Chuyến bay', 'Flight')}</TableCell>
                      <TableCell>{tr('Kiểm định viên', 'Inspector')}</TableCell>
                      <TableCell>{tr('Thiết bị', 'Drone')}</TableCell>
                      <TableCell>{tr('Công trình', 'Asset')}</TableCell>
                      <TableCell>{tr('Nguồn', 'Source')}</TableCell>
                      <TableCell align="right">{tr('Thông số bay', 'Telemetry')}</TableCell>
                      <TableCell>{tr('Vùng bay', 'Airspace')}</TableCell>
                      <TableCell>{t('Status')}</TableCell>
                      <TableCell align="right">{tr('Chi tiết', 'Action')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((item) => {
                      const sourceLabel = formatTelemetrySourceChip(item.telemetrySource);
                      const detailPath = buildFlightLogDetailPath(item);
                      return (
                        <TableRow
                          key={item.flightId}
                          hover
                          onClick={() => openFlightDetail(item)}
                          sx={{
                            cursor: 'pointer',
                            '&:focus-within': { bgcolor: 'action.hover' },
                          }}
                        >
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography variant="body2" noWrap sx={{ fontWeight: 650 }}>
                              {item.flightLabel || `#${item.flightNumber}`}
                            </Typography>
                            <Typography
                              variant="caption"
                              noWrap
                              color="text.secondary"
                              sx={{ display: 'block', fontVariantNumeric: 'tabular-nums' }}
                            >
                              {item.flightDate ? formatDate(item.flightDate, { dateStyle: 'medium' }) : '—'}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ maxWidth: 145, overflow: 'hidden' }}>
                            <Typography variant="body2" noWrap title={item.inspectorName ?? undefined} sx={{ fontWeight: 600 }}>
                              {item.inspectorName ?? '—'}
                            </Typography>
                            {item.inspectorEmail && (
                              <Typography
                                variant="caption"
                                noWrap
                                title={item.inspectorEmail}
                                color="text.secondary"
                                sx={{ display: 'block' }}
                              >
                                {item.inspectorEmail}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell sx={{ maxWidth: 130, overflow: 'hidden' }}>
                            <Typography variant="body2" noWrap title={item.droneModel ?? undefined} sx={{ fontWeight: 600 }}>
                              {item.droneModel ?? '—'}
                            </Typography>
                            {item.droneSerialNumber && (
                              <Typography
                                variant="caption"
                                noWrap
                                title={item.droneSerialNumber}
                                color="text.secondary"
                                sx={{ fontFamily: 'monospace', display: 'block' }}
                              >
                                {item.droneSerialNumber}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell sx={{ minWidth: 120, maxWidth: 165 }}>
                            <Typography
                              variant="body2"
                              title={item.assetName ?? undefined}
                              sx={{
                                fontWeight: 500,
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {item.assetName ?? '—'}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Chip
                              size="small"
                              variant="outlined"
                              title={item.telemetrySource ?? 'PLANNED'}
                              label={sourceLabel}
                              sx={{ fontSize: '0.75rem', fontWeight: 600, '& .MuiChip-label': { px: 0.75 } }}
                            />
                          </TableCell>
                          <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                              {formatDuration(item.flightDurationSeconds)}
                              {item.distanceFlownMeters != null ? ` · ${Math.round(item.distanceFlownMeters)} m` : ''}
                            </Typography>
                            <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                              {item.maxAltitudeMeters != null ? `${item.maxAltitudeMeters}m` : '—'}
                              {item.startBatteryPercent != null && item.endBatteryPercent != null
                                ? ` · ${item.startBatteryPercent}→${item.endBatteryPercent}%`
                                : ''}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {item.airspaceViolationsCount > 0 ? (
                              <Chip
                                size="small"
                                color="error"
                                icon={<WarningAmberRounded sx={{ fontSize: 14 }} />}
                                label={item.airspaceViolationsCount}
                                sx={{ fontWeight: 700, '& .MuiChip-label': { px: 0.75 } }}
                              />
                            ) : (
                              <Chip
                                size="small"
                                color="success"
                                variant="outlined"
                                label="OK"
                                sx={{ '& .MuiChip-label': { px: 0.875 } }}
                              />
                            )}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <StatusChip status={item.flightFinalState ?? 'PLANNED'} />
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Button
                              component={Link}
                              to={detailPath}
                              state={{ flightLog: item }}
                              size="small"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`${tr('Mở nhật ký chuyến bay', 'Open flight log')} ${item.flightLabel || `#${item.flightNumber}`}`}
                              endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                              sx={{
                                textTransform: 'none',
                                fontWeight: 600,
                                fontSize: '0.75rem',
                                px: 0.5,
                                minWidth: 0,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {tr('Xem', 'Open')}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {totalElements > 0 && (
              <PaginationFooter
                page={page + 1}
                pageSize={PAGE_SIZE}
                totalCount={totalElements}
                onPageChange={(nextPage) => setPage(nextPage - 1)}
                ariaLabel={t('Flight logs pagination')}
              />
            )}
          </Paper>
        </QueryState>
      </Stack>
    </Box>
  );
}
