import RefreshRounded from '@mui/icons-material/RefreshRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import {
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
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useCustomTheme } from '@/app/theme/CustomThemeContext';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type {
  CurrentWeatherSnapshot,
  PreFlightConditions,
  WeatherSuitabilityResponse,
  WeatherSuitabilityVerdict,
} from '../api/fieldSessionApi';
import { useInspectionWeatherCheck } from '../hooks/useInspections';
import { WeatherDemoDialog } from './WeatherDemoDialog';
import './WeatherSuitabilityCard.css';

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

type WeatherMood = 'sunny' | 'cloudy' | 'fog' | 'rain' | 'storm';
type MetricSeverity = 'ok' | 'caution' | 'unsafe';

interface MetricAlertTag {
  severity: MetricSeverity;
  tag: string | null;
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

const GENERAL_REASON_LABELS: Record<string, { en: string; vi: string }> = {
  WEATHER_FEED_UNAVAILABLE: {
    en: 'Live weather feed offline — verify site conditions visually.',
    vi: 'Mất kết nối dữ liệu thời tiết — hãy quan sát trực tiếp tại hiện trường.',
  },
  MISSING_ASSET_COORDINATES: {
    en: 'Asset GPS missing — verify site conditions visually.',
    vi: 'Tài sản thiếu tọa độ GPS — hãy quan sát trực tiếp tại hiện trường.',
  },
};

function resolveWeatherMood(current: CurrentWeatherSnapshot | null | undefined): WeatherMood {
  if (!current?.liveAvailable) return 'cloudy';
  const wmo = current.wmoWeatherCode ?? 2;
  const precip = current.precipitationMm ?? 0;
  const visKm = current.visibilityKm;
  if (wmo >= 95) return 'storm';
  if (precip > 0.05 || (wmo >= 51 && wmo <= 86)) return 'rain';
  if (wmo === 45 || wmo === 48 || (visKm != null && visKm < 3.0)) return 'fog';
  if (wmo === 0) return 'sunny';
  return 'cloudy';
}

function classifyMetricSeverities(
  data: WeatherSuitabilityResponse | undefined,
  isVi: boolean,
): Record<'wind' | 'gusts' | 'rain' | 'visibility' | 'temp', MetricAlertTag> & {
  generalMessages: string[];
} {
  const c = data?.current;
  const reasons = data?.reasons ?? [];
  const hasCode = (code: string) => reasons.includes(code);
  const maxWind = data?.droneMaxWindResistanceMps ?? 10;

  let wind: MetricAlertTag = { severity: 'ok', tag: null };
  if (hasCode('WIND_ABOVE_DRONE_LIMIT') || (c?.windSpeedMs != null && c.windSpeedMs >= maxWind)) {
    wind = { severity: 'unsafe', tag: isVi ? 'Vượt ngưỡng' : 'Over limit' };
  } else if (
    hasCode('WIND_NEAR_DRONE_LIMIT') ||
    (c?.windSpeedMs != null && c.windSpeedMs >= maxWind * 0.7)
  ) {
    wind = { severity: 'caution', tag: isVi ? 'Gần ngưỡng' : 'Near limit' };
  }

  let gusts: MetricAlertTag = { severity: 'ok', tag: null };
  if (
    hasCode('GUSTS_ABOVE_DRONE_LIMIT') ||
    (c?.windGustsMs != null && c.windGustsMs >= maxWind * 1.15)
  ) {
    gusts = { severity: 'unsafe', tag: isVi ? 'Giật mạnh' : 'Excess gusts' };
  } else if (
    hasCode('GUSTS_ELEVATED') ||
    (c?.windGustsMs != null && c.windGustsMs >= maxWind * 0.9)
  ) {
    gusts = { severity: 'caution', tag: isVi ? 'Giật cao' : 'High gusts' };
  }

  const wmo = c?.wmoWeatherCode ?? null;
  const precip = c?.precipitationMm ?? null;
  const isStormCode = wmo != null && wmo >= 95;
  const isHeavyRain =
    hasCode('THUNDERSTORM_OR_HAIL') ||
    hasCode('HEAVY_PRECIPITATION') ||
    isStormCode ||
    (precip != null && precip > 0.5) ||
    (wmo != null && ((wmo >= 80 && wmo <= 86) || [63, 65, 66, 67].includes(wmo)));
  const isLightRain =
    hasCode('LIGHT_PRECIPITATION') ||
    (precip != null && precip > 0) ||
    (wmo != null && ((wmo >= 51 && wmo <= 61) || wmo === 45 || wmo === 48));

  let rain: MetricAlertTag = { severity: 'ok', tag: null };
  if (isHeavyRain) {
    rain = {
      severity: 'unsafe',
      tag:
        hasCode('THUNDERSTORM_OR_HAIL') || isStormCode
          ? isVi
            ? 'Dông / bão'
            : 'Storm'
          : isVi
            ? 'Mưa lớn'
            : 'Heavy rain',
    };
  } else if (isLightRain) {
    rain = { severity: 'caution', tag: isVi ? 'Có mưa' : 'Light rain' };
  }

  let visibility: MetricAlertTag = { severity: 'ok', tag: null };
  if (hasCode('LOW_VISIBILITY') || (c?.visibilityKm != null && c.visibilityKm < 1.5)) {
    visibility = { severity: 'unsafe', tag: isVi ? 'Rất thấp' : '< 1.5 km' };
  } else if (hasCode('REDUCED_VISIBILITY') || (c?.visibilityKm != null && c.visibilityKm < 3.0)) {
    visibility = { severity: 'caution', tag: isVi ? 'Hạn chế' : 'Reduced' };
  }

  let temp: MetricAlertTag = { severity: 'ok', tag: null };
  if (c?.temperatureC != null && (c.temperatureC < -10 || c.temperatureC > 45)) {
    temp = { severity: 'unsafe', tag: isVi ? 'Cực đoan' : 'Extreme' };
  } else if (
    hasCode('TEMPERATURE_OUT_OF_RANGE') ||
    (c?.temperatureC != null && (c.temperatureC < 0 || c.temperatureC > 40))
  ) {
    temp = { severity: 'caution', tag: isVi ? 'Cận ngưỡng' : 'Near limit' };
  }

  const generalMessages: string[] = [];
  for (const code of reasons) {
    const mapped = GENERAL_REASON_LABELS[code];
    if (mapped) {
      generalMessages.push(isVi ? mapped.vi : mapped.en);
    } else if (
      ![
        'WIND_ABOVE_DRONE_LIMIT',
        'WIND_NEAR_DRONE_LIMIT',
        'GUSTS_ABOVE_DRONE_LIMIT',
        'GUSTS_ELEVATED',
        'HEAVY_PRECIPITATION',
        'LIGHT_PRECIPITATION',
        'THUNDERSTORM_OR_HAIL',
        'LOW_VISIBILITY',
        'REDUCED_VISIBILITY',
        'TEMPERATURE_OUT_OF_RANGE',
      ].includes(code) &&
      // Backend string reasons are summarized concisely when not already shown on a tile
      wind.severity === 'ok' &&
      gusts.severity === 'ok' &&
      rain.severity === 'ok' &&
      visibility.severity === 'ok' &&
      temp.severity === 'ok'
    ) {
      generalMessages.push(code);
    }
  }

  return { wind, gusts, rain, visibility, temp, generalMessages };
}

function renderHeaderMoodIcon(mood: WeatherMood) {
  if (mood === 'storm' || mood === 'rain') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7 15h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 8.5 3.5 3.5 0 0 0 7 15Z"
          fill={mood === 'storm' ? '#64748B' : '#94A3B8'}
          opacity="0.9"
        />
        <line
          className="sdi-metric-drop-anim"
          x1="9"
          y1="16.5"
          x2="8"
          y2="20"
          stroke={mood === 'storm' ? '#DC2626' : '#0284C7'}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line
          className="sdi-metric-drop-anim"
          style={{ animationDelay: '0.35s' }}
          x1="14"
          y1="16.5"
          x2="13"
          y2="20"
          stroke={mood === 'storm' ? '#DC2626' : '#0284C7'}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (mood === 'sunny') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" fill="#F59E0B" />
        <g className="sdi-weather-sun-rays" stroke="#F59E0B" strokeWidth="1.7" strokeLinecap="round">
          <line x1="12" y1="2.5" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="21.5" />
          <line x1="2.5" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="21.5" y2="12" />
          <line x1="5.3" y1="5.3" x2="7.1" y2="7.1" />
          <line x1="16.9" y1="16.9" x2="18.7" y2="18.7" />
          <line x1="18.7" y1="5.3" x2="16.9" y2="7.1" />
          <line x1="7.1" y1="16.9" x2="5.3" y2="18.7" />
        </g>
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9.5" cy="9" r="3.4" fill="#F59E0B" opacity="0.88" />
      <path
        className="sdi-weather-cloud-a"
        d="M7.5 17.5h9a3.5 3.5 0 0 0 .4-6.98A4.6 4.6 0 0 0 8 11.4 3 3 0 0 0 7.5 17.5Z"
        fill="#94A3B8"
      />
    </svg>
  );
}

function AmbientMoodBackdrop({
  mood,
  precipMm,
}: {
  mood: WeatherMood;
  precipMm: number | null | undefined;
}) {
  const rainDurSec = Math.max(0.55, 1.3 - Math.min(10, precipMm ?? 0) * 0.075);

  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: 0,
      }}
    >
      {mood === 'sunny' && (
        <Box
          className="sdi-weather-sun-glow"
          sx={{
            position: 'absolute',
            top: -54,
            right: -36,
            width: 190,
            height: 190,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(245, 158, 11, 0.16) 0%, transparent 70%)',
          }}
        />
      )}

      {mood === 'cloudy' && (
        <>
          <Box
            className="sdi-weather-cloud-a"
            sx={{
              position: 'absolute',
              top: -28,
              right: 28,
              width: 160,
              height: 68,
              borderRadius: '999px',
              background: 'radial-gradient(circle, rgba(148, 163, 184, 0.14) 0%, transparent 72%)',
            }}
          />
          <Box
            className="sdi-weather-cloud-b"
            sx={{
              position: 'absolute',
              top: 4,
              right: 130,
              width: 120,
              height: 52,
              borderRadius: '999px',
              background: 'radial-gradient(circle, rgba(148, 163, 184, 0.10) 0%, transparent 72%)',
            }}
          />
        </>
      )}

      {mood === 'fog' && (
        <Box
          className="sdi-weather-fog"
          sx={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(105deg, rgba(148,163,184,0.04) 0%, rgba(148,163,184,0.14) 50%, rgba(148,163,184,0.04) 100%)',
          }}
        />
      )}

      {(mood === 'rain' || mood === 'storm') && (
        <>
          {mood === 'storm' && (
            <Box
              className="sdi-weather-storm-flash"
              sx={{
                position: 'absolute',
                inset: 0,
                bgcolor: 'rgba(239, 68, 68, 0.14)',
              }}
            />
          )}
          {[8, 22, 36, 51, 66, 80, 92].map((leftPct, idx) => (
            <Box
              key={leftPct}
              className="sdi-weather-rain-streak"
              style={
                {
                  '--sdi-rain-dur': `${rainDurSec}s`,
                  animationDelay: `${(idx * 0.17) % rainDurSec}s`,
                } as CSSProperties
              }
              sx={{
                position: 'absolute',
                top: 0,
                left: `${leftPct}%`,
                width: 1.5,
                height: mood === 'storm' ? 16 : 12,
                borderRadius: 999,
                bgcolor: mood === 'storm' ? 'rgba(239, 68, 68, 0.24)' : 'rgba(14, 165, 233, 0.26)',
              }}
            />
          ))}
        </>
      )}
    </Box>
  );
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
  const gusts = current?.windGustsMs ?? null;
  const precip = current?.precipitationMm ?? null;
  const visKm = current?.visibilityKm ?? null;
  const tempC = current?.temperatureC ?? null;
  const maxWind = data?.droneMaxWindResistanceMps ?? null;
  const windRatio =
    wind !== null && maxWind !== null && maxWind > 0
      ? Math.min(100, Math.round((wind / maxWind) * 100))
      : null;

  const mood = resolveWeatherMood(current);
  const metrics = classifyMetricSeverities(data, isVi);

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
          icon={renderHeaderMoodIcon(mood)}
          label={isVi ? meta.labelVi : meta.labelEn}
          color={meta.color}
          variant="outlined"
          sx={{ fontWeight: 600, fontSize: '0.75rem', borderRadius: '6px' }}
        />
        {current?.liveAvailable && (
          <Stack
            direction="row"
            spacing={0.5}
            sx={{ alignItems: 'center', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
          >
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
              {maxWind !== null
                ? `${formatMetric(wind, 'm/s')} / ${maxWind.toFixed(0)}`
                : formatMetric(wind, 'm/s')}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              · {formatMetric(precip, 'mm')} · {formatMetric(tempC, '°C', 0)}
            </Typography>
          </Stack>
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

  const windDur =
    wind != null && maxWind != null && maxWind > 0
      ? `${Math.max(0.65, 4.2 - Math.min(1, wind / maxWind) * 3.3).toFixed(2)}s`
      : '3.2s';
  const gustDur =
    gusts != null && maxWind != null && maxWind > 0
      ? `${Math.max(0.9, 3.6 - Math.min(1.2, gusts / maxWind) * 2.1).toFixed(2)}s`
      : '2.8s';
  const dropDur = `${Math.max(0.55, 1.35 - Math.min(10, precip ?? 0) * 0.08).toFixed(2)}s`;
  const rainLevelPct =
    precip != null && precip > 0 ? Math.min(72, Math.max(18, Math.round(16 + precip * 5.2))) : 0;
  const fogStrength =
    visKm != null && visKm < 6 ? Math.min(0.45, Math.max(0.08, (6 - visKm) / 10)) : 0;
  const tempFillRatio =
    tempC != null ? Math.min(1, Math.max(0.18, (tempC + 10) / 55)) : 0.55;

  return (
    <Paper
      variant="outlined"
      data-testid="weather-suitability-card"
      sx={{
        position: 'relative',
        overflow: 'hidden',
        p: 1.5,
        borderRadius: '10px',
        borderColor:
          verdict === 'UNSAFE'
            ? 'color-mix(in srgb, var(--mui-palette-error-main) 45%, transparent)'
            : verdict === 'CAUTION'
              ? 'color-mix(in srgb, var(--mui-palette-warning-main) 45%, transparent)'
              : 'divider',
      }}
    >
      <AmbientMoodBackdrop mood={mood} precipMm={precip} />

      <Stack spacing={1.25} sx={{ position: 'relative', zIndex: 1 }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <Stack direction="row" spacing={0.875} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            {renderHeaderMoodIcon(mood)}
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
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                · {current.conditionLabel}
              </Typography>
            )}
          </Stack>

          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            {data?.droneModel && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', mr: 0.25 }}
              >
                {data.droneModel}
                {maxWind !== null ? ` · ≤ ${maxWind.toFixed(0)} m/s` : ''}
              </Typography>
            )}
            <Tooltip
              title={
                isVi
                  ? 'Giả lập thông số thời tiết (Demo)'
                  : 'Simulate weather readings'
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
                  minHeight: 26,
                  height: 26,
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
              {/* Wind */}
              <AnimatedMetricTile
                severity={metrics.wind.severity}
                tag={metrics.wind.tag}
                label={isVi ? 'Gió' : 'Wind'}
                value={formatMetric(wind, 'm/s')}
                icon={
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    className={wind != null && wind > 0 ? 'sdi-metric-wind-anim' : undefined}
                    style={{ '--sdi-wind-dur': windDur } as CSSProperties}
                    aria-hidden="true"
                  >
                    <path
                      d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5M3 12h15.5a2 2 0 1 1-2 2M3 16h8.5a2 2 0 1 1-2 2"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>
                }
              />

              {/* Gusts */}
              <AnimatedMetricTile
                severity={metrics.gusts.severity}
                tag={metrics.gusts.tag}
                label={isVi ? 'Gió giật' : 'Gusts'}
                value={formatMetric(gusts, 'm/s')}
                icon={
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    className={gusts != null && gusts > 0 ? 'sdi-metric-gust-anim' : undefined}
                    style={{ '--sdi-gust-dur': gustDur } as CSSProperties}
                    aria-hidden="true"
                  >
                    <path
                      d="M4 9h12.5a2.5 2.5 0 1 0-2.5-2.5M4 14h15M7 18h7"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>
                }
              />

              {/* Rain */}
              <AnimatedMetricTile
                severity={metrics.rain.severity}
                tag={metrics.rain.tag}
                label={isVi ? 'Mưa' : 'Rain'}
                value={formatMetric(precip, 'mm')}
                icon={
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 3.5C12 3.5 6.5 10 6.5 14a5.5 5.5 0 0 0 11 0c0-4-5.5-10.5-5.5-10.5Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      fill={rainLevelPct > 0 ? 'currentColor' : 'none'}
                      fillOpacity={rainLevelPct > 0 ? 0.18 : 0}
                    />
                    {rainLevelPct > 0 && (
                      <line
                        className="sdi-metric-drop-anim"
                        style={{ '--sdi-drop-dur': dropDur } as CSSProperties}
                        x1="12"
                        y1="10"
                        x2="12"
                        y2="16"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                }
                backdrop={
                  rainLevelPct > 0 ? (
                    <Box
                      aria-hidden="true"
                      sx={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        bottom: 0,
                        height: `${rainLevelPct}%`,
                        overflow: 'hidden',
                        pointerEvents: 'none',
                        bgcolor:
                          metrics.rain.severity === 'unsafe'
                            ? 'rgba(239, 68, 68, 0.11)'
                            : 'rgba(14, 165, 233, 0.11)',
                        transition: 'height 260ms ease',
                      }}
                    >
                      <svg
                        viewBox="0 0 200 12"
                        preserveAspectRatio="none"
                        className="sdi-metric-wave-track"
                        style={{ width: '200%', height: 8, display: 'block' }}
                      >
                        <path
                          d="M0 6 Q25 1 50 6 T100 6 T150 6 T200 6 V12 H0 Z"
                          fill={
                            metrics.rain.severity === 'unsafe'
                              ? 'rgba(239, 68, 68, 0.18)'
                              : 'rgba(14, 165, 233, 0.18)'
                          }
                        />
                      </svg>
                    </Box>
                  ) : null
                }
              />

              {/* Visibility */}
              <AnimatedMetricTile
                severity={metrics.visibility.severity}
                tag={metrics.visibility.tag}
                label={isVi ? 'Tầm nhìn' : 'Visibility'}
                value={formatMetric(visKm, 'km')}
                icon={
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                    <circle cx="12" cy="12" r="2.7" fill="currentColor" />
                  </svg>
                }
                backdrop={
                  fogStrength > 0 ? (
                    <Box
                      aria-hidden="true"
                      className="sdi-weather-fog"
                      sx={{
                        position: 'absolute',
                        inset: 0,
                        pointerEvents: 'none',
                        background: `linear-gradient(90deg, transparent, rgba(148, 163, 184, ${fogStrength}), transparent)`,
                      }}
                    />
                  ) : null
                }
              />

              {/* Temperature / Humidity */}
              <AnimatedMetricTile
                severity={metrics.temp.severity}
                tag={metrics.temp.tag}
                label={isVi ? 'Nhiệt độ / Ẩm' : 'Temp / RH'}
                value={`${formatMetric(tempC, '°C', 0)} · ${formatMetric(current.humidityPercent, '%', 0)}`}
                icon={
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M10 13.5V5.5a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                    <rect
                      className={tempC != null && tempC > 38 ? 'sdi-metric-heat-anim' : undefined}
                      x="11"
                      y={14 - tempFillRatio * 7}
                      width="2"
                      height={tempFillRatio * 7 + 3}
                      rx="1"
                      fill={
                        tempC != null && tempC > 38
                          ? '#DC2626'
                          : tempC != null && tempC < 5
                            ? '#0284C7'
                            : 'currentColor'
                      }
                    />
                  </svg>
                }
              />
            </Box>

            {windRatio !== null && (
              <LinearProgress
                variant="determinate"
                value={windRatio}
                color={verdict === 'UNSAFE' ? 'error' : verdict === 'CAUTION' ? 'warning' : 'success'}
                sx={{ height: 5, borderRadius: '999px' }}
              />
            )}
          </>
        )}

        {(verdict === 'UNSAFE' || metrics.generalMessages.length > 0) && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              pl: 1.25,
              py: 0.375,
              borderLeft: '2.5px solid',
              borderColor: verdict === 'UNSAFE' ? 'error.main' : 'warning.main',
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontWeight: 500,
                color: verdict === 'UNSAFE' ? 'error.main' : 'text.secondary',
              }}
            >
              {verdict === 'UNSAFE'
                ? isVi
                  ? 'Thời tiết vượt ngưỡng an toàn của drone; nên hoãn bay.'
                  : 'Weather exceeds drone safety threshold; delay flight.'
                : metrics.generalMessages.join(' · ')}
            </Typography>
          </Box>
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

function AnimatedMetricTile({
  icon,
  label,
  value,
  severity,
  tag,
  backdrop,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  severity: MetricSeverity;
  tag: string | null;
  backdrop?: ReactNode;
}) {
  const accentColor =
    severity === 'unsafe' ? 'error.main' : severity === 'caution' ? 'warning.main' : 'text.secondary';

  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        px: 1.25,
        py: 0.875,
        borderRadius: '8px',
        bgcolor:
          severity === 'unsafe'
            ? 'color-mix(in srgb, var(--mui-palette-error-main) 6%, var(--mui-palette-background-paper))'
            : severity === 'caution'
              ? 'color-mix(in srgb, var(--mui-palette-warning-main) 7%, var(--mui-palette-background-paper))'
              : 'action.hover',
        border: '1px solid',
        borderColor:
          severity === 'unsafe'
            ? 'color-mix(in srgb, var(--mui-palette-error-main) 26%, transparent)'
            : severity === 'caution'
              ? 'color-mix(in srgb, var(--mui-palette-warning-main) 28%, transparent)'
              : 'transparent',
      }}
    >
      {backdrop}
      <Box sx={{ position: 'relative', zIndex: 1 }}>
        <Stack
          direction="row"
          spacing={0.5}
          sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.25, gap: 0.5 }}
        >
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: accentColor, minWidth: 0 }}>
            {icon}
            <Typography variant="caption" color={accentColor} sx={{ fontWeight: 600 }} noWrap>
              {label}
            </Typography>
          </Stack>
          {tag && (
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                fontSize: '0.6875rem',
                color: accentColor,
                whiteSpace: 'nowrap',
              }}
            >
              {tag}
            </Typography>
          )}
        </Stack>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            color: severity === 'unsafe' ? 'error.main' : 'text.primary',
          }}
        >
          {value}
        </Typography>
      </Box>
    </Box>
  );
}
