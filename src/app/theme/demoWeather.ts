import type {
  CurrentWeatherSnapshot,
  WeatherSuitabilityResponse,
} from '@/features/inspections/api/fieldSessionApi';

export type DemoWeatherPresetId = 'live' | 'SAFE' | 'CAUTION' | 'UNSAFE';
export type DemoSceneTimeOfDay = 'auto' | 'dawn' | 'day' | 'sunset' | 'night';

export interface DemoWeatherOverride {
  enabled: boolean;
  windSpeedMs: number;
  windGustsMs: number;
  precipitationMm: number;
  visibilityKm: number;
  temperatureC: number;
  humidityPercent: number;
  cloudCoverPercent: number;
  wmoWeatherCode: number;
  sceneTimeOfDay: DemoSceneTimeOfDay;
}

export const DEFAULT_DEMO_WEATHER_OVERRIDE: DemoWeatherOverride = {
  enabled: false,
  windSpeedMs: 1.5,
  windGustsMs: 5.7,
  precipitationMm: 0.0,
  visibilityKm: 18.2,
  temperatureC: 32,
  humidityPercent: 68,
  cloudCoverPercent: 35,
  wmoWeatherCode: 2,
  sceneTimeOfDay: 'auto',
};

export interface DemoWeatherConditionOption {
  code: number;
  labelEn: string;
  labelVi: string;
}

export const DEMO_WEATHER_CONDITIONS: readonly DemoWeatherConditionOption[] = [
  { code: 0, labelEn: 'Clear sky', labelVi: 'Trời quang' },
  { code: 2, labelEn: 'Partly cloudy', labelVi: 'Ít mây' },
  { code: 45, labelEn: 'Fog / Mist', labelVi: 'Sương mù' },
  { code: 53, labelEn: 'Drizzle', labelVi: 'Mưa phùn' },
  { code: 61, labelEn: 'Light rain', labelVi: 'Mưa nhỏ' },
  { code: 65, labelEn: 'Heavy rain', labelVi: 'Mưa lớn' },
  { code: 95, labelEn: 'Thunderstorm', labelVi: 'Giông bão' },
] as const;

export const DEMO_WEATHER_PRESETS: Record<
  Exclude<DemoWeatherPresetId, 'live'>,
  DemoWeatherOverride
> = {
  SAFE: {
    enabled: true,
    windSpeedMs: 2.0,
    windGustsMs: 4.5,
    precipitationMm: 0.0,
    visibilityKm: 18.0,
    temperatureC: 29,
    humidityPercent: 65,
    cloudCoverPercent: 30,
    wmoWeatherCode: 2,
    sceneTimeOfDay: 'auto',
  },
  CAUTION: {
    enabled: true,
    windSpeedMs: 9.5,
    windGustsMs: 11.2,
    precipitationMm: 0.3,
    visibilityKm: 2.4,
    temperatureC: 34,
    humidityPercent: 82,
    cloudCoverPercent: 76,
    wmoWeatherCode: 53,
    sceneTimeOfDay: 'auto',
  },
  UNSAFE: {
    enabled: true,
    windSpeedMs: 14.5,
    windGustsMs: 19.2,
    precipitationMm: 4.5,
    visibilityKm: 1.0,
    temperatureC: 28,
    humidityPercent: 92,
    cloudCoverPercent: 96,
    wmoWeatherCode: 95,
    sceneTimeOfDay: 'auto',
  },
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeDemoWeatherOverride(raw: unknown): DemoWeatherOverride {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DEMO_WEATHER_OVERRIDE };
  }
  const obj = raw as Record<string, unknown>;
  const rawWmo = typeof obj.wmoWeatherCode === 'number' ? Math.round(obj.wmoWeatherCode) : NaN;
  const wmoWeatherCode = DEMO_WEATHER_CONDITIONS.some((c) => c.code === rawWmo)
    ? rawWmo
    : DEFAULT_DEMO_WEATHER_OVERRIDE.wmoWeatherCode;

  const sceneTimeOfDay: DemoSceneTimeOfDay =
    obj.sceneTimeOfDay === 'dawn' ||
    obj.sceneTimeOfDay === 'day' ||
    obj.sceneTimeOfDay === 'sunset' ||
    obj.sceneTimeOfDay === 'night'
      ? obj.sceneTimeOfDay
      : 'auto';

  return {
    enabled: Boolean(obj.enabled),
    windSpeedMs: clampNumber(obj.windSpeedMs, 0, 30, DEFAULT_DEMO_WEATHER_OVERRIDE.windSpeedMs),
    windGustsMs: clampNumber(obj.windGustsMs, 0, 40, DEFAULT_DEMO_WEATHER_OVERRIDE.windGustsMs),
    precipitationMm: clampNumber(
      obj.precipitationMm,
      0,
      50,
      DEFAULT_DEMO_WEATHER_OVERRIDE.precipitationMm,
    ),
    visibilityKm: clampNumber(obj.visibilityKm, 0.1, 30, DEFAULT_DEMO_WEATHER_OVERRIDE.visibilityKm),
    temperatureC: clampNumber(obj.temperatureC, -20, 55, DEFAULT_DEMO_WEATHER_OVERRIDE.temperatureC),
    humidityPercent: Math.round(
      clampNumber(obj.humidityPercent, 5, 100, DEFAULT_DEMO_WEATHER_OVERRIDE.humidityPercent),
    ),
    cloudCoverPercent: Math.round(
      clampNumber(obj.cloudCoverPercent, 0, 100, DEFAULT_DEMO_WEATHER_OVERRIDE.cloudCoverPercent),
    ),
    wmoWeatherCode,
    sceneTimeOfDay,
  };
}

export function defaultCloudCoverForWmo(code: number): number {
  if (code === 0) return 8;
  if (code <= 3) return 35;
  if (code === 45 || code === 48) return 82;
  if (code >= 95) return 98;
  if (code >= 63) return 94;
  return 78;
}

export function getWmoConditionLabel(code: number): string {
  return DEMO_WEATHER_CONDITIONS.find((item) => item.code === code)?.labelEn ?? 'Partly cloudy';
}

export type DemoWeatherVerdict = 'SAFE' | 'CAUTION' | 'UNSAFE';

export function evaluateDemoWeather(
  override: DemoWeatherOverride,
  maxWindMps = 12,
): { verdict: DemoWeatherVerdict; reasons: string[] } {
  const limit = Number.isFinite(maxWindMps) && maxWindMps > 0 ? maxWindMps : 10;
  const unsafeReasons: string[] = [];
  const cautionReasons: string[] = [];

  if (override.windSpeedMs >= limit) {
    unsafeReasons.push('WIND_ABOVE_DRONE_LIMIT');
  } else if (override.windSpeedMs >= limit * 0.7) {
    cautionReasons.push('WIND_NEAR_DRONE_LIMIT');
  }

  if (override.windGustsMs >= limit * 1.15) {
    unsafeReasons.push('GUSTS_ABOVE_DRONE_LIMIT');
  } else if (override.windGustsMs >= limit * 0.9) {
    cautionReasons.push('GUSTS_ELEVATED');
  }

  const wmo = override.wmoWeatherCode;
  if (
    override.precipitationMm > 0.5 ||
    wmo >= 95 ||
    (wmo >= 80 && wmo <= 86) ||
    wmo === 63 ||
    wmo === 65 ||
    wmo === 66 ||
    wmo === 67
  ) {
    unsafeReasons.push(wmo >= 95 ? 'THUNDERSTORM_OR_HAIL' : 'HEAVY_PRECIPITATION');
  } else if (
    override.precipitationMm > 0 ||
    wmo === 45 ||
    wmo === 48 ||
    (wmo >= 51 && wmo <= 61)
  ) {
    cautionReasons.push('LIGHT_PRECIPITATION');
  }

  if (override.visibilityKm < 1.5) {
    unsafeReasons.push('LOW_VISIBILITY');
  } else if (override.visibilityKm < 3.0) {
    cautionReasons.push('REDUCED_VISIBILITY');
  }

  if (override.temperatureC < -10 || override.temperatureC > 45) {
    unsafeReasons.push('TEMPERATURE_OUT_OF_RANGE');
  } else if (override.temperatureC < 0 || override.temperatureC > 40) {
    cautionReasons.push('TEMPERATURE_OUT_OF_RANGE');
  }

  if (unsafeReasons.length > 0) {
    return {
      verdict: 'UNSAFE',
      reasons: Array.from(new Set([...unsafeReasons, ...cautionReasons])),
    };
  }
  if (cautionReasons.length > 0) {
    return {
      verdict: 'CAUTION',
      reasons: Array.from(new Set(cautionReasons)),
    };
  }
  return { verdict: 'SAFE', reasons: [] };
}

export function applyDemoWeatherOverride(
  base: WeatherSuitabilityResponse,
  override: DemoWeatherOverride,
): WeatherSuitabilityResponse {
  if (!override.enabled) return base;
  const maxWind = base.droneMaxWindResistanceMps ?? 10;
  const { verdict, reasons } = evaluateDemoWeather(override, maxWind);
  const current: CurrentWeatherSnapshot = {
    observedAt: new Date().toISOString(),
    temperatureC: override.temperatureC,
    apparentTemperatureC: override.temperatureC,
    humidityPercent: override.humidityPercent,
    windSpeedMs: override.windSpeedMs,
    windGustsMs: override.windGustsMs,
    windDirectionDeg: base.current?.windDirectionDeg ?? 180,
    precipitationMm: override.precipitationMm,
    cloudCoverPercent: override.cloudCoverPercent,
    visibilityKm: override.visibilityKm,
    wmoWeatherCode: override.wmoWeatherCode,
    conditionLabel: getWmoConditionLabel(override.wmoWeatherCode),
    providerName: 'Demo Override',
    liveAvailable: true,
  };

  return {
    ...base,
    verdict,
    reasons,
    current,
  };
}
