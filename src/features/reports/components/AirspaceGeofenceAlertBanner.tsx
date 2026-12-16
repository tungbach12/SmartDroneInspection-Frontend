import { useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import TimelineRounded from '@mui/icons-material/TimelineRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  formatAirspaceBucketChipLabel,
  formatAlertDuration,
  formatAlertOffsetSec,
  type AirspaceAlertKind,
  type AirspaceAlertSummaryBucket,
  type AirspaceViolationEpisode,
} from './airspaceAlertSummary';

interface AirspaceGeofenceAlertBannerProps {
  buckets: readonly AirspaceAlertSummaryBucket[];
  episodes: readonly AirspaceViolationEpisode[];
  totalAlerts: number;
  extraDetailsContent?: ReactNode;
  detailsOpen?: boolean;
  onToggleDetails?: () => void;
}

function episodeTypeLabel(kind: AirspaceAlertKind, isVi: boolean): string {
  if (kind === 'NO_FLY_BREACH') {
    return isVi ? 'Vào vùng cấm bay' : 'Entered No-Fly Zone';
  }
  if (kind === 'RESTRICTED_ENTRY') {
    return isVi ? 'Vào vùng hạn chế bay' : 'Entered Restricted Zone';
  }
  return isVi ? 'Gần vùng cấm bay' : 'Near No-Fly Zone';
}

export function AirspaceGeofenceAlertBanner({
  buckets,
  episodes,
  totalAlerts,
  extraDetailsContent,
  detailsOpen,
  onToggleDetails,
}: AirspaceGeofenceAlertBannerProps) {
  const { locale, t, formatDateTime } = useLocale();
  const isVi = locale === 'vi';
  const [internalOpen, setInternalOpen] = useState(false);

  if (buckets.length === 0) return null;

  const isOpen = detailsOpen ?? internalOpen;
  const toggleOpen = onToggleDetails ?? (() => setInternalOpen((prev) => !prev));
  const hasBreachViolation = buckets.some((b) => b.kind === 'NO_FLY_BREACH');

  return (
    <Stack spacing={1.25}>
      <Alert
        severity={hasBreachViolation ? 'error' : 'warning'}
        sx={{ borderRadius: '10px', py: 0.75, alignItems: { sm: 'center' } }}
        action={
          episodes.length > 0 ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<TimelineRounded fontSize="small" />}
              onClick={toggleOpen}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                borderRadius: '8px',
                borderColor: 'divider',
              }}
            >
              {isOpen
                ? t('Hide details')
                : `${isVi ? 'Chi tiết lượt vào' : 'Details'} (${episodes.length})`}
            </Button>
          ) : undefined
        }
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          useFlexGap
          spacing={1}
          sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
            {isVi ? 'Cảnh báo không phận' : 'Airspace Geofence Alerts'}
          </Typography>
          <Stack direction="row" useFlexGap spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            {buckets.slice(0, 6).map((bucket) => {
              const isBreach = bucket.kind === 'NO_FLY_BREACH';
              return (
                <Chip
                  key={bucket.key}
                  size="small"
                  label={formatAirspaceBucketChipLabel(bucket, locale)}
                  sx={(theme) => ({
                    height: 24,
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '0.75rem',
                    bgcolor: alpha(
                      isBreach ? theme.palette.error.main : theme.palette.warning.main,
                      0.09,
                    ),
                    color: isBreach ? theme.palette.error.dark : theme.palette.warning.dark,
                  })}
                />
              );
            })}
            {buckets.length > 6 && (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {`+${buckets.length - 6}`}
              </Typography>
            )}
          </Stack>
        </Stack>
      </Alert>

      <Collapse in={isOpen} unmountOnExit>
        <Stack spacing={1.5}>
          <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
            <Box
              sx={{
                px: 2,
                py: 1.25,
                borderBottom: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {isVi
                  ? `Mốc thời gian xâm nhập / tiệm cận (${episodes.length} lượt · ${totalAlerts} cảnh báo)`
                  : `Geofence entry timeline (${episodes.length} ${episodes.length === 1 ? 'entry' : 'entries'} · ${totalAlerts} alerts)`}
              </Typography>
            </Box>
            <TableContainer sx={{ maxHeight: 260, overflowX: 'auto' }}>
              <Table
                size="small"
                stickyHeader
                sx={{
                  '&& .MuiTableHead-root .MuiTableCell-root, && .MuiTableBody-root .MuiTableCell-root': {
                    px: 1.5,
                    py: 0.9,
                  },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>#</TableCell>
                    <TableCell>{isVi ? 'Loại cảnh báo' : 'Alert'}</TableCell>
                    <TableCell>{isVi ? 'Bắt đầu vào' : 'Entered at'}</TableCell>
                    <TableCell>{isVi ? 'Thời lượng' : 'Duration'}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {episodes.map((ep, idx) => {
                    const isBreach = ep.kind === 'NO_FLY_BREACH';
                    const offsetText =
                      ep.entryElapsedSec != null ? `+${formatAlertOffsetSec(ep.entryElapsedSec)}` : null;
                    return (
                      <TableRow key={ep.id} hover>
                        <TableCell sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {idx + 1}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                            <Chip
                              size="small"
                              label={episodeTypeLabel(ep.kind, isVi)}
                              sx={(theme) => ({
                                height: 22,
                                borderRadius: '6px',
                                fontWeight: 600,
                                fontSize: '0.72rem',
                                bgcolor: alpha(
                                  isBreach ? theme.palette.error.main : theme.palette.warning.main,
                                  0.09,
                                ),
                                color: isBreach ? theme.palette.error.dark : theme.palette.warning.dark,
                              })}
                            />
                            {ep.zoneLabel && (
                              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                                {ep.zoneLabel}
                              </Typography>
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums' }}>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                            {offsetText && (
                              <Chip
                                size="small"
                                variant="outlined"
                                label={offsetText}
                                sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
                              />
                            )}
                            <span>{ep.startedAt ? formatDateTime(ep.startedAt) : '—'}</span>
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums' }}>
                          {ep.durationSec > 0
                            ? `${formatAlertDuration(ep.durationSec, locale)} (${ep.alertCount})`
                            : ep.alertCount > 1
                              ? `${ep.alertCount} ${isVi ? 'mốc' : 'alerts'}`
                              : '—'}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
          {extraDetailsContent}
        </Stack>
      </Collapse>
    </Stack>
  );
}
