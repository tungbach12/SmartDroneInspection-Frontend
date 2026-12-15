import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  LinearProgress,
  Paper,
  Slider,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import {
  usePlatformAiAnalytics,
  useUpdatePlatformAiSettings,
} from '@/features/admin/hooks/usePlatformAiSettings';
import type { PlatformAiAnalytics } from '@/features/inspections/api/inspectionApi';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export function AdminAiThresholdConfigCard({
  data,
}: {
  data: PlatformAiAnalytics;
}) {
  const { t } = useLocale();
  const updateSettings = useUpdatePlatformAiSettings();

  const [overrideEnabled, setOverrideEnabled] = useState<boolean | null>(null);
  const [overrideThresholdInput, setOverrideThresholdInput] = useState<string | null>(null);

  const savedEnabled = data.autoConfirmEnabled ?? true;
  const savedThreshold = Number(data.autoConfirmThreshold ?? 70);
  const enabled = overrideEnabled ?? savedEnabled;
  const threshold =
    overrideThresholdInput !== null
      ? Math.max(0, Math.min(100, Number(overrideThresholdInput) || 0))
      : savedThreshold;
  const thresholdDisplay = overrideThresholdInput ?? String(savedThreshold);
  const isDirty = enabled !== savedEnabled || threshold !== savedThreshold;

  const commitSave = () => {
    const clamped = Math.max(0, Math.min(100, Math.round(threshold)));
    updateSettings.mutate(
      {
        autoConfirmEnabled: enabled,
        autoConfirmThreshold: clamped,
      },
      {
        onSuccess: () => {
          setOverrideEnabled(null);
          setOverrideThresholdInput(null);
        },
      },
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    commitSave();
  };

  return (
    <Paper
      variant="outlined"
      component="form"
      onSubmit={handleSave}
      sx={{
        borderRadius: '12px',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: 'none',
        overflow: 'hidden',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          px: { xs: 2, sm: 3 },
          py: { xs: 1.75, sm: 2.25 },
          justifyContent: 'space-between',
          alignItems: { sm: 'center' },
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 700, fontSize: '0.9375rem', lineHeight: 1.35 }}>
              {t('AI Auto-Confirm Threshold')}
            </Typography>
            {isDirty && <StatusChip status="pending" label={t('Unsaved changes')} />}
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35, maxWidth: 660, fontSize: '0.8125rem' }}>
            {t('Automatically mark new detections as CONFIRMED when confidence meets the threshold. Pending findings stay with the Inspector for review.')}
          </Typography>
        </Box>

        <FormControlLabel
          sx={{ m: 0, flexShrink: 0 }}
          control={
            <Switch
              checked={enabled}
              onChange={(e) => setOverrideEnabled(e.target.checked)}
              color="primary"
            />
          }
          label={
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {enabled ? t('Enabled') : t('Disabled')}
            </Typography>
          }
        />
      </Stack>

      <Box sx={{ px: { xs: 2, sm: 3 }, py: 2.25 }}>
        {updateSettings.isError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {updateSettings.error instanceof Error
              ? updateSettings.error.message
              : t('Could not update AI threshold configuration.')}
          </Alert>
        )}

        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={{ xs: 2, md: 3 }}
          sx={{ alignItems: { md: 'center' } }}
        >
          <Box sx={{ flex: 1, minWidth: { xs: 0, sm: 240 }, px: 1 }}>
            <Slider
              disabled={!enabled}
              value={Math.max(50, Math.min(100, threshold))}
              min={50}
              max={100}
              step={1}
              aria-label={t('AI auto-confirm confidence threshold')}
              getAriaLabel={() => t('AI auto-confirm confidence threshold')}
              marks={[
                { value: 50, label: '50%' },
                { value: 70, label: '70%' },
                { value: 85, label: '85%' },
                { value: 100, label: '100%' },
              ]}
              valueLabelDisplay="auto"
              valueLabelFormat={(v) => `${v}%`}
              onChange={(_, val) => setOverrideThresholdInput(String(val as number))}
              sx={{
                '& .MuiSlider-markLabel': {
                  fontSize: '0.75rem',
                  fontVariantNumeric: 'tabular-nums',
                },
              }}
            />
          </Box>

          <Stack
            direction="row"
            spacing={1.25}
            sx={{ alignItems: 'center', justifyContent: { xs: 'space-between', md: 'flex-end' }, flexShrink: 0 }}
          >
            <TextField
              size="small"
              type="number"
              disabled={!enabled}
              label={t('Threshold (%)')}
              value={thresholdDisplay}
              onChange={(e) => setOverrideThresholdInput(e.target.value)}
              slotProps={{ htmlInput: { min: 0, max: 100, step: 1 } }}
              sx={{
                width: 112,
                '& .MuiOutlinedInput-root': { height: 38, borderRadius: '8px' },
                '& input': { fontVariantNumeric: 'tabular-nums', fontWeight: 600 },
              }}
            />

            {isDirty && (
              <Button
                type="button"
                size="small"
                variant="text"
                color="inherit"
                disabled={updateSettings.isPending}
                onClick={() => {
                  setOverrideEnabled(null);
                  setOverrideThresholdInput(null);
                }}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                {t('Reset')}
              </Button>
            )}

            <Button
              type="submit"
              variant="contained"
              disabled={updateSettings.isPending}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                borderRadius: '8px',
                boxShadow: 'none',
                px: 2.25,
                height: 38,
              }}
            >
              {updateSettings.isPending ? t('Saving…') : t('Save threshold')}
            </Button>
          </Stack>
        </Stack>
      </Box>
    </Paper>
  );
}

export function AdminAiTelemetrySummary({
  data,
  showConfigLink = false,
}: {
  data: PlatformAiAnalytics;
  showConfigLink?: boolean;
}) {
  const { t } = useLocale();

  const healthTone: 'success' | 'warning' | 'error' =
    data.rejectionRatePercent <= 20
      ? 'success'
      : data.rejectionRatePercent <= 40
        ? 'warning'
        : 'error';

  const healthLabel =
    data.rejectionRatePercent <= 20
      ? t('Model healthy')
      : data.rejectionRatePercent <= 40
        ? t('Monitor closely')
        : t('High rejection rate');

  const thresholdValue = Number(data.autoConfirmThreshold ?? 70);
  const modelNames = data.modelBreakdown.map((m) => m.modelName).join(', ');
  const ruleSummary = data.autoConfirmEnabled
    ? `${t('Auto-confirm')} ≥ ${thresholdValue.toFixed(0)}%`
    : t('Auto-confirm: Off');
  const subtitle = modelNames ? `${ruleSummary} · ${modelNames}` : ruleSummary;

  const hasTelemetryData =
    data.totalAiDetections > 0 ||
    data.confidenceBuckets.some((b) => b.totalCount > 0) ||
    data.modelBreakdown.length > 0 ||
    data.defectBreakdown.length > 0;

  const maxBucketTotal = Math.max(1, ...data.confidenceBuckets.map((b) => b.totalCount));
  const defectRows = data.defectBreakdown.slice(0, 5);

  const kpis = [
    {
      label: t('Total detections'),
      value: String(data.totalAiDetections),
      meta: `${data.autoConfirmedFindings} ${t('auto')} · ${data.pendingAiFindings} ${t('pending review')}`,
      toneColor: 'text.primary' as const,
    },
    {
      label: t('Acceptance rate'),
      value: `${data.acceptanceRatePercent}%`,
      meta: `${data.confirmedAiFindings} ${t('confirmed findings')}`,
      toneColor: 'text.primary' as const,
    },
    {
      label: t('Rejection rate'),
      value: `${data.rejectionRatePercent}%`,
      meta: `${data.rejectedAiFindings} (${data.rejectedPendingFindings} ${t('rejected')} · ${data.removedConfirmedAiFindings} ${t('removed')})`,
      toneColor: data.rejectionRatePercent > 35 ? ('error.main' as const) : ('text.primary' as const),
    },
    {
      label: t('Average confidence'),
      value: `${data.averageConfidencePercent}%`,
      meta: `${data.averageConfirmedConfidencePercent}% ${t('confirmed')} · ${data.manualFindingsCount} ${t('manual')}`,
      toneColor: 'text.primary' as const,
    },
  ];

  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: '12px',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: 'none',
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      {/* Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{
          px: { xs: 2, sm: 3 },
          py: { xs: 1.75, sm: 2.25 },
          justifyContent: 'space-between',
          alignItems: { sm: 'center' },
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700, fontSize: '0.9375rem', lineHeight: 1.35 }}>
            {t('AI Model Performance')}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.25, fontVariantNumeric: 'tabular-nums' }}
          >
            {subtitle}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusChip status={healthTone} tone={healthTone} label={healthLabel} />
          {showConfigLink && (
            <Button
              component={RouterLink}
              to="/admin/platform-settings?tab=ai"
              size="small"
              variant="outlined"
              endIcon={<ArrowForwardRounded sx={{ fontSize: 15 }} />}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {t('Configure')}
            </Button>
          )}
        </Stack>
      </Stack>

      {/* Elevated rejection rate recommendation strip */}
      {data.rejectionRatePercent > 35 && data.totalAiDetections > 0 && (
        <Stack
          direction="row"
          spacing={1}
          role="status"
          sx={{
            px: { xs: 2, sm: 3 },
            py: 1.25,
            alignItems: 'center',
            borderBottom: '1px solid',
            borderColor: 'divider',
            bgcolor: (theme) =>
              theme.palette.mode === 'dark' ? 'rgba(202, 138, 4, 0.12)' : 'rgba(202, 138, 4, 0.08)',
          }}
        >
          <WarningAmberRounded sx={{ fontSize: 18, color: 'warning.main', flexShrink: 0 }} />
          <Typography variant="body2" sx={{ fontSize: '0.8125rem', color: 'text.primary' }}>
            {t('Rejection rate exceeds 35%. Consider raising the Auto-Confirm threshold.')}
          </Typography>
        </Stack>
      )}

      {/* 4-column hairline KPI strip */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {kpis.map((kpi, idx) => (
          <Box
            key={kpi.label}
            sx={{
              px: { xs: 2, sm: 2.5 },
              py: 2,
              borderRight: {
                xs: 'none',
                sm: idx % 2 === 0 ? '1px solid' : 'none',
                md: idx < 3 ? '1px solid' : 'none',
              },
              borderBottom: {
                xs: idx < 3 ? '1px solid' : 'none',
                sm: idx < 2 ? '1px solid' : 'none',
                md: 'none',
              },
              borderColor: 'divider',
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block' }}>
              {kpi.label}
            </Typography>
            <Typography
              variant="h5"
              component="div"
              sx={{
                fontWeight: 700,
                fontSize: '1.625rem',
                lineHeight: 1.2,
                color: kpi.toneColor,
                mt: 0.75,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {kpi.value}
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block', mt: 0.5, fontVariantNumeric: 'tabular-nums' }}
            >
              {kpi.meta}
            </Typography>
          </Box>
        ))}
      </Box>

      {/* Distribution & Model Breakdown */}
      {!hasTelemetryData ? (
        <Box sx={{ px: { xs: 2, sm: 3 }, py: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {t('No AI detection telemetry recorded yet.')}
          </Typography>
        </Box>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 0.9fr) minmax(0, 1.3fr)' },
          }}
        >
          {/* Left: Confidence Distribution */}
          <Box
            sx={{
              minWidth: 0,
              px: { xs: 2, sm: 2.25 },
              py: 2.5,
              borderRight: { xs: 'none', lg: '1px solid' },
              borderBottom: { xs: '1px solid', lg: 'none' },
              borderColor: 'divider',
            }}
          >
            <Stack
              direction="row"
              spacing={1}
              sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap' }}
            >
              <Typography variant="h6" component="h3" sx={{ fontWeight: 700, fontSize: '0.875rem' }}>
                {t('Confidence Distribution')}
              </Typography>
              {data.autoConfirmEnabled && (
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      bgcolor: 'success.main',
                    }}
                  />
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 600, color: 'success.main', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {`${t('Auto-confirm')} ≥ ${thresholdValue.toFixed(0)}%`}
                  </Typography>
                </Stack>
              )}
            </Stack>

            <Stack spacing={1.75}>
              {data.confidenceBuckets.map((bucket) => {
                const progress = Math.round((bucket.totalCount / maxBucketTotal) * 100);
                const isAboveThreshold =
                  data.autoConfirmEnabled && bucket.minPercent >= thresholdValue;
                const detailParts = [
                  ...(bucket.confirmedCount > 0 ? [`${bucket.confirmedCount} ${t('confirmed')}`] : []),
                  ...(bucket.rejectedCount > 0 ? [`${bucket.rejectedCount} ${t('rejected')}`] : []),
                  ...(bucket.pendingCount > 0 ? [`${bucket.pendingCount} ${t('pending review')}`] : []),
                ];

                return (
                  <Box key={bucket.bucketLabel}>
                    <Stack
                      direction="row"
                      sx={{
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        mb: 0.625,
                        gap: 1.5,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{
                          fontSize: '0.8125rem',
                          fontWeight: isAboveThreshold ? 700 : 500,
                          color: isAboveThreshold ? 'success.main' : 'text.primary',
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {bucket.bucketLabel}
                      </Typography>

                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}
                      >
                        <Box
                          component="span"
                          sx={{
                            fontWeight: 700,
                            color: bucket.totalCount === 0 ? 'text.secondary' : 'text.primary',
                          }}
                        >
                          {bucket.totalCount}
                        </Box>
                        {detailParts.length > 0 ? ` · ${detailParts.join(' · ')}` : ''}
                      </Typography>
                    </Stack>

                    <LinearProgress
                      variant="determinate"
                      value={progress}
                      aria-label={`${t('Confidence Distribution')} ${bucket.bucketLabel}`}
                      sx={{
                        height: 6,
                        borderRadius: '999px',
                        bgcolor: 'action.hover',
                        '& .MuiLinearProgress-bar': {
                          borderRadius: '999px',
                          bgcolor: isAboveThreshold ? 'success.main' : 'text.secondary',
                        },
                      }}
                    />
                  </Box>
                );
              })}
            </Stack>
          </Box>

          {/* Right: Model & Defect Breakdown */}
          <Box sx={{ minWidth: 0, px: { xs: 2, sm: 2.25 }, py: 2.5 }}>
            <Typography variant="h6" component="h3" sx={{ fontWeight: 700, fontSize: '0.875rem', mb: 1.5 }}>
              {t('Model & Defect Breakdown')}
            </Typography>

            <Box sx={{ width: '100%', overflowX: 'auto' }}>
              <Table
                size="small"
                aria-label={t('Model & Defect Breakdown')}
                sx={{
                  minWidth: 0,
                  '& th, & td': { borderColor: 'divider', px: 0.75 },
                  '& th': { whiteSpace: 'nowrap' },
                  '& th:first-of-type, & td:first-of-type': { pl: 0 },
                  '& th:last-of-type, & td:last-of-type': { pr: 0 },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', py: 0.875 }}>
                      {t('Label')}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', py: 0.875 }}>
                      {t('Total')}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', py: 0.875 }}>
                      {t('Accepted')}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', py: 0.875 }}>
                      {t('Rejected')}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', py: 0.875 }}>
                      {t('Avg Conf')}
                    </TableCell>
                  </TableRow>
                </TableHead>

                <TableBody>
                  {data.modelBreakdown.length > 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        sx={{
                          pt: 1.5,
                          pb: 0.5,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: 'text.secondary',
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                          borderBottom: 'none',
                        }}
                      >
                        {t('Models')}
                      </TableCell>
                    </TableRow>
                  )}

                  {data.modelBreakdown.map((m, idx) => {
                    const modelAttributedTotal = data.modelBreakdown.reduce(
                      (sum, item) => sum + item.totalDetections,
                      0,
                    );
                    const hasUnattributed = data.totalAiDetections > modelAttributedTotal;
                    const isLastOverall =
                      idx === data.modelBreakdown.length - 1 && !hasUnattributed && defectRows.length === 0;
                    return (
                      <TableRow key={`model-${m.modelName}`}>
                        <TableCell
                          sx={{
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            fontFamily: 'monospace',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {m.modelName}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {m.totalDetections}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {m.confirmedCount} ({m.acceptanceRatePercent}%)
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            color: m.rejectedCount > 0 ? 'error.main' : 'text.secondary',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {m.rejectedCount}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {m.avgConfidencePercent}%
                        </TableCell>
                      </TableRow>
                    );
                  })}

                  {(() => {
                    const modelAttributedTotal = data.modelBreakdown.reduce(
                      (sum, item) => sum + item.totalDetections,
                      0,
                    );
                    const unattributedTotal = Math.max(0, data.totalAiDetections - modelAttributedTotal);
                    if (unattributedTotal <= 0) return null;
                    const modelAccepted = data.modelBreakdown.reduce(
                      (sum, item) => sum + item.confirmedCount,
                      0,
                    );
                    const modelRejected = data.modelBreakdown.reduce(
                      (sum, item) => sum + item.rejectedCount,
                      0,
                    );
                    const unattributedAccepted = Math.max(0, data.confirmedAiFindings - modelAccepted);
                    const unattributedRejected = Math.max(0, data.rejectedAiFindings - modelRejected);
                    const isLastOverall = defectRows.length === 0;
                    return (
                      <TableRow key="model-unattributed">
                        <TableCell
                          sx={{
                            fontSize: '0.8125rem',
                            color: 'text.secondary',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {t('Other / unattributed')}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {unattributedTotal}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {unattributedAccepted}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            color: unattributedRejected > 0 ? 'error.main' : 'text.secondary',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          {unattributedRejected}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            color: 'text.secondary',
                            py: 1,
                            borderBottom: isLastOverall ? 'none' : undefined,
                          }}
                        >
                          —
                        </TableCell>
                      </TableRow>
                    );
                  })()}

                  {defectRows.length > 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        sx={{
                          pt: 1.75,
                          pb: 0.5,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: 'text.secondary',
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                          borderBottom: 'none',
                        }}
                      >
                        {t('Defect classes')}
                      </TableCell>
                    </TableRow>
                  )}

                  {defectRows.map((d, idx) => {
                    const isLastRow = idx === defectRows.length - 1;
                    return (
                      <TableRow key={`defect-${d.defectLabel}`}>
                        <TableCell
                          sx={{
                            fontSize: '0.8125rem',
                            fontWeight: 500,
                            textTransform: 'capitalize',
                            py: 1,
                            borderBottom: isLastRow ? 'none' : undefined,
                          }}
                        >
                          {d.defectLabel}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontVariantNumeric: 'tabular-nums',
                            py: 1,
                            borderBottom: isLastRow ? 'none' : undefined,
                          }}
                        >
                          {d.totalDetections}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                            py: 1,
                            borderBottom: isLastRow ? 'none' : undefined,
                          }}
                        >
                          {d.confirmedCount}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            color: d.rejectedCount > 0 ? 'error.main' : 'text.secondary',
                            fontVariantNumeric: 'tabular-nums',
                            py: 1,
                            borderBottom: isLastRow ? 'none' : undefined,
                          }}
                        >
                          {d.rejectedCount}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontSize: '0.8125rem',
                            fontVariantNumeric: 'tabular-nums',
                            py: 1,
                            borderBottom: isLastRow ? 'none' : undefined,
                          }}
                        >
                          {d.avgConfidencePercent}%
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          </Box>
        </Box>
      )}
    </Paper>
  );
}

export function AdminAiModelAnalyticsPanel({
  mode = 'full',
}: {
  mode?: 'full' | 'telemetry-only';
}) {
  const analyticsQuery = usePlatformAiAnalytics(true);
  const data = analyticsQuery.data;

  if (!data) {
    return null;
  }

  if (mode === 'telemetry-only') {
    return <AdminAiTelemetrySummary data={data} showConfigLink />;
  }

  return (
    <Stack spacing={2.5} sx={{ minWidth: 0 }}>
      <AdminAiThresholdConfigCard data={data} />
      <AdminAiTelemetrySummary data={data} />
    </Stack>
  );
}
