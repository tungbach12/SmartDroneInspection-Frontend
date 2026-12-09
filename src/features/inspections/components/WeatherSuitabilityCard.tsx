import AirRounded from '@mui/icons-material/AirRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import ThermostatRounded from '@mui/icons-material/ThermostatRounded';
import ThunderstormRounded from '@mui/icons-material/ThunderstormRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import WaterDropRounded from '@mui/icons-material/WaterDropRounded';
import WbCloudyRounded from '@mui/icons-material/WbCloudyRounded';
import WbSunnyRounded from '@mui/icons-material/WbSunnyRounded';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { useCustomTheme } from '@/app/theme/CustomThemeContext';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { WeatherDemoDialog } from './WeatherDemoDialog';
import type {
  PreFlightConditions,
  WeatherSuitabilityResponse,
  WeatherSuitabilityVerdict,
} from '../api/fieldSessionApi';
import { useInspectionWeatherCheck } from '../hooks/useInspections';

export function weatherToPreFlightConditions(
  weather: WeatherSuitabilityResponse | null | undefined,
): PreFlightConditions | null {
  if (!weather || !weather.current) return null;
  const c = weather.current;
  return {
    windSpeedMs: c.windSpeedMs,
    windGustsMs: c.windGustsMs,
    precipitationMm: c.precipitationMm,
    humidityPercent: c.humidityPercent,
    ambientTempC: c.temperatureC,
    visibilityKm: c.visibilityKm,
    wmoWeatherCode: c.wmoWeatherCode,
    weatherSummary: c.conditionLabel,
    suitabilityVerdict: weather.verdict,
    droneMaxWindResistanceMps: weather.droneMaxWindResistanceMps,
    suitabilityReasons: weather.reasons.length > 0 ? weather.reasons : null,
  };
}

const VERDICT_META: Record<
  WeatherSuitabilityVerdict,
  { color: 'success' | 'warning' | 'error' | 'default'; labelEn: string; labelVi: string }
> = {
  SAFE: { color: 'success', labelEn: 'Safe to fly', labelVi: 'Đạt chuẩn bay' },
  CAUTION: { color: 'warning', labelEn: 'Caution', labelVi: 'Cần lưu ý' },
  UNSAFE: { color: 'error', labelEn: 'Unsafe', labelVi: 'Không an toàn' },
  UNKNOWN: { color: 'default', labelEn: 'Weather N/A', labelVi: 'Chưa có dữ liệu' },
};

const REASON_LABELS: Record<string, { en: string; vi: string }> = {
  WIND_ABOVE_DRONE_LIMIT: { en: 'Wind > drone max', vi: 'Gió vượt ngưỡng drone' },
  WIND_NEAR_DRONE_LIMIT: { en: 'Wind near limit', vi: 'Gió gần ngưỡng' },
  GUSTS_ABOVE_DRONE_LIMIT: { en: 'Gusts > drone max', vi: 'Gió giật vượt ngưỡng' },
  GUSTS_ELEVATED: { en: 'Elevated gusts', vi: 'Gió giật cao' },
  HEAVY_PRECIPITATION: { en: 'Heavy rain', vi: 'Mưa lớn' },
  LIGHT_PRECIPITATION: { en: 'Rain detected', vi: 'Có mưa' },
  THUNDERSTORM_OR_HAIL: { en: 'Storm / hail', vi: 'Dông / mưa đá' },
  LOW_VISIBILITY: { en: 'Low visibility (< 3 km)', vi: 'Tầm nhìn thấp (< 3 km)' },
  REDUCED_VISIBILITY: { en: 'Reduced visibility', vi: 'Tầm nhìn hạn chế' },
  TEMPERATURE_OUT_OF_RANGE: { en: 'Extreme temp', vi: 'Nhiệt độ cực đoan' },
  WEATHER_FEED_UNAVAILABLE: { en: 'Feed offline', vi: 'Mất kết nối thời tiết' },
  MISSING_ASSET_COORDINATES: { en: 'Missing GPS', vi: 'Thiếu tọa độ' },
};

function renderConditionIcon(wmoCode: number | null | undefined) {
  if (wmoCode === null || wmoCode === undefined) {
    return <WbCloudyRounded fontSize="small" color="action" />;
  }
  if (wmoCode >= 95 || (wmoCode >= 51 && wmoCode <= 82)) {
    return <ThunderstormRounded fontSize="small" color="warning" />;
  }
  if (wmoCode <= 2) {
    return <WbSunnyRounded fontSize="small" sx={{ color: '#D97706' }} />;
  }
  return <WbCloudyRounded fontSize="small" color="action" />;
}

function formatMetric(value: number | null | undefined, unit: string, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const rounded = Number.isInteger(value) && digits === 0 ? String(value) : value.toFixed(digits);
  return `${rounded} ${unit}`;
}

export function WeatherSuitabilityCard({
  inspectionId,
  compact = false,
  enabled = true,
}: {
  inspectionId: string | null;
  compact?: boolean;
  enabled?: boolean;
}) {
  const { locale } = useLocale();
  const isVi = locale === 'vi';
  const [demoDialogOpen, setDemoDialogOpen] = useState(false);
  const {
    preferences: { demoWeather },
  } = useCustomTheme();
  const weatherQuery = useInspectionWeatherCheck(inspectionId, enabled && Boolean(inspectionId));

  if (!inspectionId) return null;

  const data = weatherQuery.data;
  const verdict: WeatherSuitabilityVerdict = data?.verdict ?? 'UNKNOWN';
  const meta = VERDICT_META[verdict];
  const current = data?.current;
  const wind = current?.windSpeedMs ?? null;
  const maxWind = data?.droneMaxWindResistanceMps ?? null;
  const windRatio =
    wind !== null && maxWind !== null && maxWind > 0
      ? Math.min(100, Math.round((wind / maxWind) * 100))
      : null;

  const formatReason = (code: string) => {
    const entry = REASON_LABELS[code];
    return entry ? (isVi ? entry.vi : entry.en) : code;
  };

  if (compact) {
    return (
      <Stack
        direction="row"
        spacing={0.75}
        data-testid="weather-suitability-compact"
        sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}
      >
        <Chip
          size="small"
          icon={renderConditionIcon(current?.wmoWeatherCode)}
          label={isVi ? meta.labelVi : meta.labelEn}
          color={meta.color}
          variant="outlined"
          sx={{ fontWeight: 600, fontSize: '0.75rem', borderRadius: '6px' }}
        />
        {current?.liveAvailable && (
          <>
            <Chip
              size="small"
              icon={<AirRounded sx={{ fontSize: 14 }} />}
              label={
                maxWind !== null
                  ? `${formatMetric(wind, 'm/s')} / ${maxWind.toFixed(0)}`
                  : formatMetric(wind, 'm/s')
              }
              variant="outlined"
              sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.75rem' }}
            />
            <Chip
              size="small"
              icon={<WaterDropRounded sx={{ fontSize: 14 }} />}
              label={formatMetric(current.precipitationMm, 'mm')}
              variant="outlined"
              sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.75rem' }}
            />
            <Chip
              size="small"
              icon={<ThermostatRounded sx={{ fontSize: 14 }} />}
              label={formatMetric(current.temperatureC, '°C', 0)}
              variant="outlined"
              sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.75rem' }}
            />
          </>
        )}
        <Tooltip title={isVi ? 'Làm mới thời tiết' : 'Refresh weather'}>
          <span>
            <IconButton
              size="small"
              aria-label={isVi ? 'Làm mới thời tiết' : 'Refresh weather'}
              disabled={weatherQuery.isFetching}
              onClick={() => void weatherQuery.refetch()}
            >
              {weatherQuery.isFetching ? (
                <CircularProgress size={14} />
              ) : (
                <RefreshRounded fontSize="small" />
              )}
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
    );
  }

  return (
    <Paper
      variant="outlined"
      data-testid="weather-suitability-card"
      sx={{
        p: 1.5,
        borderRadius: '10px',
        borderColor:
          verdict === 'UNSAFE'
            ? 'error.main'
            : verdict === 'CAUTION'
              ? 'warning.main'
              : 'divider',
      }}
    >
      <Stack spacing={1.25}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {renderConditionIcon(current?.wmoWeatherCode)}
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {isVi ? 'Thời tiết hiện tại' : 'Live Weather'}
            </Typography>
            <Chip
              size="small"
              data-testid="weather-verdict-chip"
              label={isVi ? meta.labelVi : meta.labelEn}
              color={meta.color}
              sx={{ fontWeight: 700, height: 22 }}
            />
            {current?.conditionLabel && (
              <Chip
                size="small"
                label={current.conditionLabel}
                variant="outlined"
                sx={{ height: 22 }}
              />
            )}
          </Stack>

          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            {data?.droneModel && (
              <Chip
                size="small"
                variant="outlined"
                label={`${data.droneModel}${maxWind !== null ? ` · ≤ ${maxWind.toFixed(0)} m/s` : ''}`}
                sx={{ height: 22, fontVariantNumeric: 'tabular-nums' }}
              />
            )}
            <Tooltip
              title={
                isVi
                  ? 'Mở bảng giả lập thông số thời tiết (Demo)'
                  : 'Open weather demo simulator'
              }
            >
              <Button
                type="button"
                size="small"
                data-testid="open-weather-demo-button"
                aria-label={isVi ? 'Chỉnh thời tiết demo' : 'Simulate weather'}
                startIcon={<TuneRounded sx={{ fontSize: 14 }} />}
                onClick={() => setDemoDialogOpen(true)}
                sx={{
                  minHeight: 24,
                  height: 24,
                  px: 1,
                  borderRadius: '8px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  textTransform: 'none',
                  color: 'primary.main',
                  bgcolor: demoWeather.enabled
                    ? 'color-mix(in srgb, var(--mui-palette-primary-main) 18%, transparent)'
                    : 'color-mix(in srgb, var(--mui-palette-primary-main) 10%, transparent)',
                  '&:hover': {
                    bgcolor:
                      'color-mix(in srgb, var(--mui-palette-primary-main) 22%, transparent)',
                  },
                }}
              >
                {demoWeather.enabled
                  ? isVi
                    ? 'Đang giả lập'
                    : 'Demo active'
                  : isVi
                    ? 'Giả lập'
                    : 'Simulate'}
              </Button>
            </Tooltip>
            <Tooltip title={isVi ? 'Làm mới' : 'Refresh'}>
              <span>
                <IconButton
                  size="small"
                  aria-label={isVi ? 'Làm mới thời tiết' : 'Refresh weather'}
                  disabled={weatherQuery.isFetching}
                  onClick={() => void weatherQuery.refetch()}
                >
                  {weatherQuery.isFetching ? (
                    <CircularProgress size={16} />
                  ) : (
                    <RefreshRounded fontSize="small" />
                  )}
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>

        {weatherQuery.isLoading && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <CircularProgress size={16} />
            <Typography variant="caption" color="text.secondary">
              {isVi ? 'Đang kiểm tra thời tiết…' : 'Checking weather…'}
            </Typography>
          </Stack>
        )}

        {!weatherQuery.isLoading && current?.liveAvailable && (
          <>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'repeat(2, minmax(0, 1fr))',
                  sm: 'repeat(5, minmax(0, 1fr))',
                },
                gap: 1,
              }}
            >
              <MetricTile
                icon={<AirRounded fontSize="small" color="action" />}
                label={isVi ? 'Gió' : 'Wind'}
                value={formatMetric(wind, 'm/s')}
              />
              <MetricTile
                icon={<AirRounded fontSize="small" color="action" />}
                label={isVi ? 'Gió giật' : 'Gusts'}
                value={formatMetric(current.windGustsMs, 'm/s')}
              />
              <MetricTile
                icon={<WaterDropRounded fontSize="small" color="action" />}
                label={isVi ? 'Mưa' : 'Rain'}
                value={formatMetric(current.precipitationMm, 'mm')}
              />
              <MetricTile
                icon={<VisibilityRounded fontSize="small" color="action" />}
                label={isVi ? 'Tầm nhìn' : 'Visibility'}
                value={formatMetric(current.visibilityKm, 'km')}
              />
              <MetricTile
                icon={<ThermostatRounded fontSize="small" color="action" />}
                label={isVi ? 'Nhiệt độ / Ẩm' : 'Temp / RH'}
                value={`${formatMetric(current.temperatureC, '°C', 0)} · ${formatMetric(current.humidityPercent, '%', 0)}`}
              />
            </Box>

            {windRatio !== null && (
              <Box>
                <LinearProgress
                  variant="determinate"
                  value={windRatio}
                  color={verdict === 'UNSAFE' ? 'error' : verdict === 'CAUTION' ? 'warning' : 'success'}
                  sx={{ height: 6, borderRadius: '999px' }}
                />
              </Box>
            )}
          </>
        )}

        {verdict === 'UNSAFE' && (
          <Alert severity="error" sx={{ py: 0.25, borderRadius: '8px' }}>
            {isVi
              ? 'Thời tiết vượt ngưỡng an toàn của drone; nên hoãn bay.'
              : 'Weather exceeds drone safety threshold; delay flight.'}
          </Alert>
        )}

        {data && data.reasons.length > 0 && (
          <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
            {data.reasons.map((code) => (
              <Chip
                key={code}
                size="small"
                label={formatReason(code)}
                color={verdict === 'UNSAFE' ? 'error' : verdict === 'CAUTION' ? 'warning' : 'default'}
                variant="outlined"
                sx={{ height: 22 }}
              />
            ))}
          </Stack>
        )}
      </Stack>
      <WeatherDemoDialog
        open={demoDialogOpen}
        onClose={() => setDemoDialogOpen(false)}
        droneMaxWindMps={maxWind}
      />
    </Paper>
  );
}

function MetricTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <Box
      sx={{
        px: 1.25,
        py: 0.75,
        borderRadius: '8px',
        bgcolor: 'action.hover',
      }}
    >
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mb: 0.25 }}>
        {icon}
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
          {label}
        </Typography>
      </Stack>
      <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
    </Box>
  );
}
