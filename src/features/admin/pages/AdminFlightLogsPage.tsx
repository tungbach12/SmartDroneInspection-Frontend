import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
} from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { EmptyState } from '@/shared/ui/EmptyState';
import { MetricCard } from '@/shared/ui/MetricCard';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { adminFlightLogApi } from '../api/adminFlightLogApi';

const PAGE_SIZE = 25;

function formatDuration(seconds: number | null): string {
  if (seconds == null || seconds < 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export default function AdminFlightLogsPage() {
  const { locale, formatDate, t } = useLocale();
  const tr = (vi: string, en: string) => (locale === 'vi' ? vi : en);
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
  const totalPages = data?.totalPages ?? 0;

  const liveCount = useMemo(
    () => items.filter((i) => (i.telemetrySource ?? '').includes('LIVE')).length,
    [items],
  );
  const violationsCount = useMemo(
    () => items.reduce((sum, i) => sum + (i.airspaceViolationsCount || 0), 0),
    [items],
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

  return (
    <Box className="workspace-page">
      <PageHeader
        title={tr('Nhật ký chuyến bay toàn hệ thống', 'Centralized flight logs')}
        breadcrumbs={[
          { label: t('Administration'), to: '/admin/dashboard' },
          { label: tr('Nhật ký chuyến bay', 'Flight logs') },
        ]}
        actions={
          <Stack direction="row" spacing={1}>
            <Button
              component={Link}
              to="/admin/audit-logs"
              size="small"
              variant="outlined"
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {tr('Nhật ký bảo mật', 'Activity log')}
            </Button>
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
          </Stack>
        }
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
          />
          <MetricCard
            label={tr('Telemetry trực tiếp (trang này)', 'Live telemetry (page)')}
            value={String(liveCount)}
            showTrend={false}
          />
          <MetricCard
            label={tr('Cảnh báo vùng bay (trang này)', 'Airspace alerts (page)')}
            value={String(violationsCount)}
            showTrend={false}
          />
        </Box>

        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.25}
            sx={{ alignItems: { md: 'center' }, flexWrap: 'wrap', gap: 1.25 }}
          >
            <TextField
              size="small"
              label={tr('Tìm kiếm', 'Search')}
              placeholder={tr('Inspector, drone, công trình…', 'Inspector, drone, asset…')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              sx={{ minWidth: 210, flex: 1 }}
            />
            <TextField
              select
              size="small"
              label={t('Status')}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              sx={{ minWidth: 145 }}
            >
              <MenuItem value="ALL">{t('All statuses')}</MenuItem>
              <MenuItem value="FIELD_COMPLETED">FIELD_COMPLETED</MenuItem>
              <MenuItem value="IN_PROGRESS">IN_PROGRESS</MenuItem>
              <MenuItem value="ABORTED">ABORTED</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label={tr('Nguồn', 'Source')}
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(0);
              }}
              sx={{ minWidth: 165 }}
            >
              <MenuItem value="ALL">{tr('Tất cả nguồn', 'All sources')}</MenuItem>
              <MenuItem value="LIVE_TELEMETRY">LIVE_TELEMETRY</MenuItem>
              <MenuItem value="IMPORTED_LOG_CSV">IMPORTED_LOG_CSV</MenuItem>
              <MenuItem value="IMPORTED_LOG_KML">IMPORTED_LOG_KML</MenuItem>
              <MenuItem value="IMPORTED_LOG_GPX">IMPORTED_LOG_GPX</MenuItem>
              <MenuItem value="MANUAL_DECLARATION">MANUAL_DECLARATION</MenuItem>
            </TextField>
            <TextField
              size="small"
              type="date"
              label={tr('Từ ngày', 'From')}
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(0);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 150 }}
            />
            <TextField
              size="small"
              type="date"
              label={tr('Đến ngày', 'To')}
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(0);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 150 }}
            />
            <Button
              size="small"
              variant="text"
              onClick={clearFilters}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {t('Clear filters')}
            </Button>
          </Stack>
        </Paper>

        <QueryState
          isLoading={query.isLoading}
          error={query.error}
          onRetry={() => void query.refetch()}
          isEmpty={!query.isLoading && items.length === 0}
          empty={<EmptyState title={tr('Chưa có nhật ký bay phù hợp', 'No matching flight logs')} />}
        >
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: '10px', overflowX: 'auto' }}>
            <Table
              size="small"
              sx={{
                tableLayout: 'fixed',
                minWidth: 960,
                '& th, & td': { px: 0.875, py: 0.875 },
                '& th': { whiteSpace: 'nowrap' },
              }}
            >
              <colgroup>
                <col style={{ width: '9.5%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '14.5%' }} />
                <col style={{ width: '8.5%' }} />
                <col style={{ width: '12.5%' }} />
                <col style={{ width: '7%' }} />
              </colgroup>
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
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => {
                  const sourceLabel = item.telemetrySource
                    ? item.telemetrySource
                        .replace('MISSION_PLANNER_', '')
                        .replace('MANUAL_DECLARATION', 'MANUAL')
                        .replace('IMPORTED_LOG_', '')
                    : 'PLANNED';
                  return (
                  <TableRow key={item.flightId} hover>
                    <TableCell sx={{ overflow: 'hidden' }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 650 }}>
                        {item.flightLabel || `#${item.flightNumber}`}
                      </Typography>
                      <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block', fontVariantNumeric: 'tabular-nums' }}>
                        {item.flightDate ? formatDate(item.flightDate, { dateStyle: 'medium' }) : '—'}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ overflow: 'hidden' }}>
                      <Typography variant="body2" noWrap title={item.inspectorName ?? undefined} sx={{ fontWeight: 600 }}>
                        {item.inspectorName ?? '—'}
                      </Typography>
                      {item.inspectorEmail && (
                        <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                          {item.inspectorEmail}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ overflow: 'hidden' }}>
                      <Typography variant="body2" noWrap title={item.droneModel ?? undefined} sx={{ fontWeight: 600 }}>
                        {item.droneModel ?? '—'}
                      </Typography>
                      {item.droneSerialNumber && (
                        <Typography variant="caption" noWrap color="text.secondary" sx={{ fontFamily: 'monospace', display: 'block' }}>
                          {item.droneSerialNumber}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ overflow: 'hidden' }}>
                      <Typography variant="body2" noWrap title={item.assetName ?? undefined} sx={{ fontWeight: 500 }}>
                        {item.assetName ?? '—'}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Chip
                        size="small"
                        variant="outlined"
                        title={item.telemetrySource ?? 'PLANNED'}
                        label={sourceLabel}
                        sx={{ fontSize: '0.68rem', fontWeight: 600, '& .MuiChip-label': { px: 0.75 } }}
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
                          sx={{ '& .MuiChip-label': { px: 1 } }}
                        />
                      )}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <StatusChip status={item.flightFinalState ?? 'PLANNED'} />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Button
                        component={Link}
                        to={`/admin/inspections/${item.inspectionId}/audit`}
                        size="small"
                        aria-label={tr('Kiểm tra', 'Inspection')}
                        endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                        sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.76rem', px: 0.5, minWidth: 0, whiteSpace: 'nowrap' }}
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

          {totalPages > 1 && (
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
              <Button
                size="small"
                variant="outlined"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                {t('Previous')}
              </Button>
              <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                {page + 1} / {totalPages}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('Next')}
              </Button>
            </Stack>
          )}
        </QueryState>
      </Stack>
    </Box>
  );
}
