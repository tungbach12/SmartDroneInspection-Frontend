import RefreshRounded from '@mui/icons-material/RefreshRounded';
import {
  Box,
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
import { ALERT_ICON_MAPPING } from '@/app/theme/alertIcons';
import { useCustomTheme } from '@/app/theme/CustomThemeContext';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type {
  PreFlightConditions,
  WeatherSuitabilityResponse,
  WeatherSuitabilityVerdict,
} from '../api/fieldSessionApi';
import { useInspectionWeatherCheck } from '../hooks/useInspections';
import { WeatherDemoDialog } from './WeatherDemoDialog';
import { HeroWeatherIcon, WeatherSceneBackdrop } from './WeatherSceneBackdrop';
import {
  resolveCloudTier,
  resolveScenePalette,
  resolveSceneTime,
  resolveWeatherMood,
  type ResolvedSceneTime,
  type WeatherMood,
} from './weatherSceneUtils';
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

const SCENE_TIME_LABELS: Record<ResolvedSceneTime, { en: string; vi: string }> = {
  dawn: { en: 'Dawn', vi: 'Bình minh' },
  day: { en: 'Daylight', vi: 'Ban ngày' },
  sunset: { en: 'Sunset', vi: 'Hoàng hôn' },
  night: { en: 'Night', vi: 'Ban đêm' },
};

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

function formatMetric(value: number | null | undefined, unit: string, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const rounded = Number.isInteger(value) && digits === 0 ? String(value) : value.toFixed(digits);
  return `${rounded} ${unit}`;
}

function formatObservedTime(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderCompactMoodIcon(mood: WeatherMood) {
  if (mood === 'storm' || mood === 'rain') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7 15h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 8.5 3.5 3.5 0 0 0 7 15Z"
          fill={mood === 'storm' ? '#64748B' : '#94A3B8'}
        />
        <line
          x1="9.5"
          y1="16.5"
          x2="8.5"
          y2="20"
          stroke={mood === 'storm' ? '#DC2626' : '#0284C7'}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line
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
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" fill="#F59E0B" />
        <g stroke="#F59E0B" strokeWidth="1.7" strokeLinecap="round">
          <line x1="12" y1="2.5" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="21.5" />
          <line x1="2.5" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="21.5" y2="12" />
        </g>
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9.5" cy="9" r="3.4" fill="#F59E0B" opacity="0.88" />
      <path
        d="M7.5 17.5h9a3.5 3.5 0 0 0 .4-6.98A4.6 4.6 0 0 0 8 11.4 3 3 0 0 0 7.5 17.5Z"
        fill="#94A3B8"
      />
    </svg>
  );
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
  const humidityPct = current?.humidityPercent ?? null;
  const cloudsPct = current?.cloudCoverPercent ?? null;
  const maxWind = data?.droneMaxWindResistanceMps ?? null;
  const windRatio =
    wind !== null && maxWind !== null && maxWind > 0
      ? Math.min(100, Math.round((wind / maxWind) * 100))
      : null;

  const mood = resolveWeatherMood(current);
  const sceneTime = resolveSceneTime(
    current?.observedAt,
    demoWeather.enabled ? demoWeather.sceneTimeOfDay : 'auto',
  );
  const scenePalette = resolveScenePalette(
    mood,
    sceneTime,
    resolveCloudTier(cloudsPct),
    tempC,
  );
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
          icon={renderCompactMoodIcon(mood)}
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
  const observedTimeLabel = formatObservedTime(current?.observedAt, locale);

  const sceneTimeText = isVi ? SCENE_TIME_LABELS[sceneTime].vi : SCENE_TIME_LABELS[sceneTime].en;

  return (
    <Paper
      variant="outlined"
      data-testid="weather-suitability-card"
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: '14px',
        containerType: 'inline-size',
        color: '#F8FAFC',
        borderColor:
          verdict === 'UNSAFE'
            ? 'rgba(248, 113, 113, 0.58)'
            : verdict === 'CAUTION'
              ? 'rgba(251, 191, 36, 0.52)'
              : 'rgba(255, 255, 255, 0.24)',
        boxShadow: '0 12px 30px -16px rgba(15, 23, 42, 0.42)',
      }}
    >
      <WeatherSceneBackdrop
        mood={mood}
        timeOfDay={sceneTime}
        observedAt={current?.observedAt ?? null}
        temperatureC={tempC}
        windSpeedMs={wind}
        windGustsMs={gusts}
        windDirectionDeg={current?.windDirectionDeg ?? null}
        precipitationMm={precip}
        cloudCoverPercent={cloudsPct}
        humidityPercent={humidityPct}
        visibilityKm={visKm}
        wmoWeatherCode={current?.wmoWeatherCode ?? null}
        maxWindMps={maxWind}
      />

      <Box
        sx={{
          position: 'relative',
          zIndex: 1,
          p: { xs: 1.5, sm: 1.875 },
          display: 'grid',
          gridTemplateColumns: '1fr',
          '@container (min-width: 450px)': {
            gridTemplateColumns: 'minmax(0, 1fr) minmax(218px, 248px)',
            alignItems: 'stretch',
          },
          '@container (min-width: 560px)': {
            gridTemplateColumns: 'minmax(0, 1fr) minmax(242px, 286px)',
            alignItems: 'stretch',
          },
          gap: 1.5,
        }}
      >
        {/* Left Hero Column — Temperature, Site, Large Vector Icon, Drone Limit */}
        <Stack
          sx={{
            justifyContent: 'space-between',
            minWidth: 0,
            py: 0.25,
          }}
          spacing={1.25}
        >
          <Box>
            <Stack
              direction="row"
              spacing={0.875}
              sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75, mb: 0.75 }}
            >
              <Typography
                variant="subtitle1"
                sx={{
                  fontWeight: 700,
                  color: '#FFFFFF',
                  textShadow: '0 1px 8px rgba(15, 23, 42, 0.35)',
                  lineHeight: 1.2,
                }}
              >
                {data?.assetName || (isVi ? 'Thời tiết hiện tại' : 'Live Weather')}
              </Typography>
              <Chip
                size="small"
                data-testid="weather-verdict-chip"
                label={isVi ? meta.labelVi : meta.labelEn}
                color={meta.color}
                sx={{
                  fontWeight: 700,
                  height: 22,
                  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.25)',
                }}
              />
            </Stack>

            {weatherQuery.isLoading ? (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', py: 2 }}>
                <CircularProgress size={18} sx={{ color: '#FFFFFF' }} />
                <Typography variant="body2" sx={{ color: 'rgba(248, 250, 252, 0.9)' }}>
                  {isVi ? 'Đang kiểm tra thời tiết…' : 'Checking weather…'}
                </Typography>
              </Stack>
            ) : current?.liveAvailable ? (
              <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: 'center', justifyContent: 'space-between' }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography
                    sx={{
                      fontSize: { xs: '2.15rem', sm: '2.65rem' },
                      fontWeight: 800,
                      lineHeight: 1.02,
                      letterSpacing: '-0.03em',
                      color: '#FFFFFF',
                      fontVariantNumeric: 'tabular-nums',
                      textShadow: '0 2px 12px rgba(15, 23, 42, 0.35)',
                    }}
                  >
                    {tempC != null ? `${Math.round(tempC)} °C` : '—'}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      display: 'block',
                      mt: 0.5,
                      color: 'rgba(248, 250, 252, 0.88)',
                      fontWeight: 500,
                      textShadow: '0 1px 6px rgba(15, 23, 42, 0.35)',
                    }}
                  >
                    {observedTimeLabel ? `${observedTimeLabel} · ` : ''}
                    {sceneTimeText}
                    {current.apparentTemperatureC != null
                      ? isVi
                        ? ` · Cảm giác ${Math.round(current.apparentTemperatureC)}°C`
                        : ` · Feels ${Math.round(current.apparentTemperatureC)}°C`
                      : ''}
                  </Typography>
                </Box>
                <Box sx={{ flexShrink: 0, filter: 'drop-shadow(0 4px 10px rgba(15,23,42,0.28))' }}>
                  <HeroWeatherIcon mood={mood} isNight={sceneTime === 'night'} size={54} />
                </Box>
              </Stack>
            ) : (
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', py: 1 }}>
                <HeroWeatherIcon mood={mood} isNight={sceneTime === 'night'} size={46} />
                <Typography variant="body2" sx={{ color: 'rgba(248, 250, 252, 0.88)' }}>
                  {isVi ? 'Chưa có số liệu quan trắc.' : 'Observation unavailable.'}
                </Typography>
              </Stack>
            )}
          </Box>

          {/* Bottom-left Drone Wind Capacity Bar */}
          <Box>
            {data?.droneModel && (
              <Stack
                direction="row"
                spacing={0.75}
                sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}
              >
                <Typography
                  variant="caption"
                  noWrap
                  sx={{
                    fontWeight: 600,
                    color: 'rgba(248, 250, 252, 0.92)',
                    textShadow: '0 1px 4px rgba(15, 23, 42, 0.35)',
                  }}
                >
                  {data.droneModel}
                </Typography>
                {maxWind !== null && (
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'rgba(248, 250, 252, 0.85)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {wind != null ? `${wind.toFixed(1)} / ` : ''}≤ {maxWind.toFixed(0)} m/s
                  </Typography>
                )}
              </Stack>
            )}
            {windRatio !== null && (
              <LinearProgress
                variant="determinate"
                value={windRatio}
                color={verdict === 'UNSAFE' ? 'error' : verdict === 'CAUTION' ? 'warning' : 'success'}
                sx={{
                  height: 5,
                  borderRadius: '999px',
                  bgcolor: 'rgba(255, 255, 255, 0.22)',
                }}
              />
            )}
          </Box>
        </Stack>

        {/* Right Frosted Glass Panel — Compact Telemetry Tucked Right */}
        <Box
          sx={{
            width: '100%',
            justifySelf: 'end',
            bgcolor: scenePalette.glassBg,
            backdropFilter: 'blur(14px) saturate(135%)',
            WebkitBackdropFilter: 'blur(14px) saturate(135%)',
            borderRadius: '12px',
            border: '1px solid',
            borderColor: scenePalette.glassBorder,
            px: 1.25,
            py: 0.875,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minWidth: 0,
            gap: 0.625,
          }}
        >
          {/* Glass Panel Header: Weather Condition + Translucent Simulate & Refresh */}
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}
          >
            <Typography
              variant="caption"
              noWrap
              sx={{
                fontWeight: 700,
                color: '#FFFFFF',
                letterSpacing: '0.01em',
              }}
            >
              {current?.conditionLabel
                ? `${isVi ? 'Thời tiết' : 'Weather'}: ${current.conditionLabel}`
                : isVi
                  ? 'Thông số hiện trường'
                  : 'Field Conditions'}
            </Typography>

            <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <Tooltip
                title={isVi ? 'Giả lập thời tiết (Demo)' : 'Weather Demo'}
                enterDelay={450}
              >
                <IconButton
                  size="small"
                  data-testid="open-weather-demo-button"
                  data-demo-active={demoWeather.enabled ? 'true' : 'false'}
                  aria-label={isVi ? 'Chỉnh thời tiết demo' : 'Simulate weather'}
                  tabIndex={-1}
                  onClick={() => setDemoDialogOpen(true)}
                  sx={{
                    width: 22,
                    height: 22,
                    p: 0,
                    opacity: demoWeather.enabled ? 0.8 : 0.14,
                    transition: 'opacity 160ms ease, transform 160ms ease',
                    '&:hover, &:focus-visible': {
                      opacity: 0.92,
                      transform: 'scale(1.15)',
                      bgcolor: 'rgba(255, 255, 255, 0.14)',
                    },
                  }}
                >
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      bgcolor: demoWeather.enabled ? '#38BDF8' : 'rgba(255, 255, 255, 0.9)',
                    }}
                  />
                </IconButton>
              </Tooltip>
              <Tooltip title={isVi ? 'Làm mới' : 'Refresh'}>
                <span>
                  <IconButton
                    size="small"
                    aria-label={isVi ? 'Làm mới thời tiết' : 'Refresh weather'}
                    disabled={weatherQuery.isFetching}
                    onClick={() => void weatherQuery.refetch()}
                    sx={{
                      color: 'rgba(248, 250, 252, 0.9)',
                      p: 0.5,
                      '& .MuiSvgIcon-root': {
                        fill: 'currentColor',
                        filter: 'none',
                      },
                      '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.14)' },
                    }}
                  >
                    {weatherQuery.isFetching ? (
                      <CircularProgress size={14} sx={{ color: '#FFFFFF' }} />
                    ) : (
                      <RefreshRounded sx={{ fontSize: 16, fill: 'currentColor', filter: 'none' }} />
                    )}
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          </Stack>

          {/* Glass Telemetry List */}
          {!weatherQuery.isLoading && current?.liveAvailable && (
            <Stack
              sx={{
                '& > *:not(:last-child)': {
                  borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                },
              }}
            >
              <GlassMetricRow
                label={isVi ? 'Gió duy trì' : 'Wind'}
                value={formatMetric(wind, 'm/s')}
                severity={metrics.wind.severity}
                tag={metrics.wind.tag}
                icon={
                  <svg
                    width="14"
                    height="14"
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

              <GlassMetricRow
                label={isVi ? 'Gió giật' : 'Gusts'}
                value={formatMetric(gusts, 'm/s')}
                severity={metrics.gusts.severity}
                tag={metrics.gusts.tag}
                icon={
                  <svg
                    width="14"
                    height="14"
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

              <GlassMetricRow
                label={isVi ? 'Lượng mưa' : 'Rain'}
                value={formatMetric(precip, 'mm')}
                severity={metrics.rain.severity}
                tag={metrics.rain.tag}
                icon={
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 3.5C12 3.5 6.5 10 6.5 14a5.5 5.5 0 0 0 11 0c0-4-5.5-10.5-5.5-10.5Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      fill={precip != null && precip > 0 ? 'currentColor' : 'none'}
                      fillOpacity={precip != null && precip > 0 ? 0.25 : 0}
                    />
                    {precip != null && precip > 0 && (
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
              />

              <GlassMetricRow
                label={isVi ? 'Tầm nhìn' : 'Visibility'}
                value={formatMetric(visKm, 'km')}
                severity={metrics.visibility.severity}
                tag={metrics.visibility.tag}
                icon={
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                    <circle cx="12" cy="12" r="2.6" fill="currentColor" />
                  </svg>
                }
              />

              <GlassMetricRow
                label={isVi ? 'Độ ẩm / Mây' : 'Humidity / Clouds'}
                value={`${formatMetric(humidityPct, '%', 0)} · ${formatMetric(cloudsPct, '%', 0)}`}
                severity={metrics.temp.severity}
                tag={metrics.temp.tag}
                icon={
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M10 13.5V5.5a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                    <rect
                      className={tempC != null && tempC > 38 ? 'sdi-metric-heat-anim' : undefined}
                      x="11"
                      y="9"
                      width="2"
                      height="6"
                      rx="1"
                      fill="currentColor"
                    />
                  </svg>
                }
              />
            </Stack>
          )}

          {/* Inset Soft Icon Badge Advisory */}
          {(verdict === 'UNSAFE' || metrics.generalMessages.length > 0) && (
            <Stack
              direction="row"
              spacing={1}
              sx={{
                alignItems: 'center',
                px: 1,
                py: 0.625,
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                bgcolor: 'rgba(15, 23, 42, 0.28)',
              }}
            >
              <Box
                component="span"
                sx={{
                  width: 20,
                  height: 20,
                  borderRadius: '6px',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  bgcolor:
                    verdict === 'UNSAFE'
                      ? 'rgba(239, 68, 68, 0.24)'
                      : 'rgba(245, 158, 11, 0.22)',
                  color: verdict === 'UNSAFE' ? '#FCA5A5' : '#FDE68A',
                  '& svg': { width: 13, height: 13 },
                }}
              >
                {ALERT_ICON_MAPPING[verdict === 'UNSAFE' ? 'error' : 'warning']}
              </Box>
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 500,
                  color: 'rgba(248, 250, 252, 0.94)',
                  lineHeight: 1.35,
                  display: 'block',
                }}
              >
                {verdict === 'UNSAFE'
                  ? isVi
                    ? 'Thời tiết vượt ngưỡng an toàn của drone; nên hoãn bay.'
                    : 'Weather exceeds drone safety threshold; delay flight.'
                  : metrics.generalMessages.join(' · ')}
              </Typography>
            </Stack>
          )}
        </Box>
      </Box>

      <WeatherDemoDialog
        open={demoDialogOpen}
        onClose={() => setDemoDialogOpen(false)}
        droneMaxWindMps={maxWind}
      />
    </Paper>
  );
}

function GlassMetricRow({
  icon,
  label,
  value,
  severity,
  tag,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  severity: MetricSeverity;
  tag: string | null;
}) {
  const accentColor =
    severity === 'unsafe'
      ? '#FCA5A5'
      : severity === 'caution'
        ? '#FDE68A'
        : 'rgba(241, 245, 249, 0.8)';

  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 0.75,
        py: 0.35,
      }}
    >
      <Stack direction="row" spacing={0.625} sx={{ alignItems: 'center', minWidth: 0, color: accentColor }}>
        <Box
          component="span"
          sx={{
            width: 20,
            height: 20,
            borderRadius: '5px',
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
            bgcolor:
              severity === 'unsafe'
                ? 'rgba(239, 68, 68, 0.22)'
                : severity === 'caution'
                  ? 'rgba(245, 158, 11, 0.2)'
                  : 'transparent',
            transition: 'background-color 180ms ease',
          }}
        >
          {icon}
        </Box>
        <Typography
          variant="caption"
          noWrap
          sx={{
            fontWeight: 500,
            color: severity === 'ok' ? 'rgba(241, 245, 249, 0.84)' : '#FFFFFF',
          }}
        >
          {label}
        </Typography>
      </Stack>

      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
        {tag && (
          <Box
            component="span"
            sx={{
              px: 0.625,
              py: 0.125,
              borderRadius: '4px',
              fontSize: '0.675rem',
              fontWeight: 700,
              lineHeight: 1.3,
              bgcolor:
                severity === 'unsafe' ? 'rgba(239, 68, 68, 0.28)' : 'rgba(245, 158, 11, 0.26)',
              color: severity === 'unsafe' ? '#FECACA' : '#FDE68A',
            }}
          >
            {tag}
          </Box>
        )}
        <Typography
          variant="caption"
          sx={{
            fontWeight: 700,
            fontSize: '0.8125rem',
            fontVariantNumeric: 'tabular-nums',
            color: severity === 'unsafe' ? '#FEE2E2' : '#FFFFFF',
          }}
        >
          {value}
        </Typography>
      </Stack>
    </Stack>
  );
}
