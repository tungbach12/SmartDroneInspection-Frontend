import type { DemoSceneTimeOfDay } from '@/app/theme/demoWeather';
import type { CurrentWeatherSnapshot } from '../api/fieldSessionApi';

export type WeatherMood = 'sunny' | 'cloudy' | 'fog' | 'rain' | 'storm';
export type ResolvedSceneTime = 'dawn' | 'day' | 'sunset' | 'night';

/** 1: Clear (0-15%), 2: Fair (16-40%), 3: Scattered (41-70%), 4: Broken (71-90%), 5: Overcast (>90%) */
export type CloudTier = 1 | 2 | 3 | 4 | 5;
/** 1: Calm (<35%), 2: Moderate (35-69%), 3: Caution near-limit (70-99%), 4: Over-limit gale (>=100%) */
export type WindTier = 1 | 2 | 3 | 4;
/** 0: Dry, 1: Drizzle (<=0.5mm), 2: Moderate (<=2.5mm), 3: Heavy (<=8mm), 4: Downpour/Storm (>8mm or WMO>=95) */
export type RainTier = 0 | 1 | 2 | 3 | 4;
/** 0: Crisp, 1: Light dew, 2: Valley mist, 3: Dense fog */
export type FogTier = 0 | 1 | 2 | 3;

export interface ScenePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  orbColor: string;
  haloColor: string;
  cloudFill: string;
  cloudAltFill: string;
  cloudShade: string;
  farRidge: string;
  ridgeHighlight: string;
  midRidge: string;
  foreSilhouette: string;
  waterTop: string;
  waterBottom: string;
  waterHighlight: string;
  accentStreak: string;
  scrimTop: string;
  scrimMid: string;
  scrimBottom: string;
  glassBg: string;
  glassBorder: string;
  isNight: boolean;
}

export function resolveWeatherMood(current: CurrentWeatherSnapshot | null | undefined): WeatherMood {
  if (!current?.liveAvailable) return 'cloudy';
  const wmo = current.wmoWeatherCode ?? 2;
  const precip = current.precipitationMm ?? 0;
  const visKm = current.visibilityKm;
  if (wmo >= 95) return 'storm';
  if (precip > 0.05 || (wmo >= 51 && wmo <= 86)) return 'rain';
  if (wmo === 45 || wmo === 48 || (visKm != null && visKm < 3.0)) return 'fog';
  if (wmo === 0 || ((current.cloudCoverPercent ?? 100) <= 20 && precip === 0)) return 'sunny';
  return 'cloudy';
}

export function resolveCloudTier(cloudCoverPercent: number | null | undefined): CloudTier {
  const c = cloudCoverPercent ?? 40;
  if (c <= 15) return 1;
  if (c <= 40) return 2;
  if (c <= 70) return 3;
  if (c <= 90) return 4;
  return 5;
}

export function resolveWindTier(
  windSpeedMs: number | null | undefined,
  maxWindMps: number | null | undefined,
): WindTier {
  const wind = Math.max(0, windSpeedMs ?? 0);
  const limit = maxWindMps && maxWindMps > 0 ? maxWindMps : 12;
  const ratio = wind / limit;
  if (ratio >= 1) return 4;
  if (ratio >= 0.7) return 3;
  if (ratio >= 0.35) return 2;
  return 1;
}

export function resolveRainTier(
  precipMm: number | null | undefined,
  wmoWeatherCode: number | null | undefined,
): RainTier {
  const precip = Math.max(0, precipMm ?? 0);
  const wmo = wmoWeatherCode ?? 0;
  if (wmo >= 95 || precip > 8) return 4;
  if (precip > 2.5 || wmo === 65 || wmo === 67 || (wmo >= 81 && wmo <= 86)) return 3;
  if (precip > 0.5 || wmo === 61 || wmo === 63 || wmo === 80) return 2;
  if (precip > 0.05 || (wmo >= 51 && wmo <= 57)) return 1;
  return 0;
}

export function resolveFogTier(
  humidityPercent: number | null | undefined,
  visibilityKm: number | null | undefined,
  mood: WeatherMood,
): FogTier {
  const hum = humidityPercent ?? 60;
  const vis = visibilityKm ?? 15;
  if (vis < 1.5 || mood === 'fog') {
    if (vis < 2.2) return 3;
    return 2;
  }
  if (vis < 3.0 || hum >= 85) return 2;
  if (vis < 5.0 || hum >= 70) return 1;
  return 0;
}

export function resolveSceneTime(
  observedAt: string | null | undefined,
  overrideTime: DemoSceneTimeOfDay = 'auto',
): ResolvedSceneTime {
  if (overrideTime !== 'auto') return overrideTime;
  const parsed = observedAt ? new Date(observedAt) : new Date();
  const valid = !Number.isNaN(parsed.getTime()) ? parsed : new Date();
  const hourFloat = valid.getHours() + valid.getMinutes() / 60;
  if (hourFloat >= 18.75 || hourFloat < 5) return 'night';
  if (hourFloat >= 5 && hourFloat < 7.5) return 'dawn';
  if (hourFloat >= 16.5 && hourFloat < 18.75) return 'sunset';
  return 'day';
}

export function resolveCelestialArc(
  observedAt: string | null | undefined,
  timeOfDay: ResolvedSceneTime,
): { cx: number; cy: number } {
  if (timeOfDay === 'dawn') return { cx: 208, cy: 126 };
  if (timeOfDay === 'sunset') return { cx: 288, cy: 128 };
  if (timeOfDay === 'night') return { cx: 256, cy: 66 };

  const parsed = observedAt ? new Date(observedAt) : new Date();
  const hourFloat = !Number.isNaN(parsed.getTime())
    ? parsed.getHours() + parsed.getMinutes() / 60
    : 12;
  // Smooth daytime solar arc between 07:30 (cx 215, cy 112) -> 12:00 zenith (cx 295, cy 58) -> 16:30 (cx 365, cy 102)
  const t = Math.min(1, Math.max(0, (hourFloat - 7.5) / 9));
  const cx = Math.round(215 + t * 150);
  const arc = Math.sin(t * Math.PI);
  const cy = Math.round(112 - arc * 52);
  return { cx, cy };
}

export function resolveScenePalette(
  mood: WeatherMood,
  timeOfDay: ResolvedSceneTime,
  cloudTier: CloudTier = 2,
  temperatureC: number | null = null,
): ScenePalette {
  if (mood === 'storm') {
    return {
      skyTop: '#060916',
      skyMid: '#151536',
      skyBottom: '#2B2858',
      orbColor: '#94A3B8',
      haloColor: 'rgba(129, 140, 248, 0.2)',
      cloudFill: 'rgba(51, 65, 85, 0.8)',
      cloudAltFill: 'rgba(30, 41, 59, 0.88)',
      cloudShade: 'rgba(15, 23, 42, 0.56)',
      farRidge: '#141630',
      ridgeHighlight: 'rgba(129, 140, 248, 0.14)',
      midRidge: '#0C0E1F',
      foreSilhouette: '#05060E',
      waterTop: '#141833',
      waterBottom: '#070914',
      waterHighlight: 'rgba(165, 180, 252, 0.26)',
      accentStreak: '#93C5FD',
      scrimTop: 'rgba(6, 9, 22, 0.42)',
      scrimMid: 'rgba(10, 14, 30, 0.2)',
      scrimBottom: 'rgba(6, 9, 22, 0.36)',
      glassBg: 'rgba(9, 13, 28, 0.48)',
      glassBorder: 'rgba(255, 255, 255, 0.18)',
      isNight: true,
    };
  }

  if (mood === 'rain') {
    const nightRain = timeOfDay === 'night';
    return {
      skyTop: nightRain ? '#090F1E' : '#1B2D44',
      skyMid: nightRain ? '#131E33' : '#314F6E',
      skyBottom: nightRain ? '#26354D' : '#6383A1',
      orbColor: '#CBD5E1',
      haloColor: 'rgba(148, 163, 184, 0.22)',
      cloudFill: 'rgba(203, 213, 225, 0.36)',
      cloudAltFill: 'rgba(100, 116, 139, 0.58)',
      cloudShade: 'rgba(30, 41, 59, 0.38)',
      farRidge: nightRain ? '#172234' : '#24374C',
      ridgeHighlight: 'rgba(186, 230, 253, 0.12)',
      midRidge: nightRain ? '#0E1726' : '#162536',
      foreSilhouette: '#080E18',
      waterTop: nightRain ? '#132033' : '#223B54',
      waterBottom: '#0A1320',
      waterHighlight: 'rgba(186, 230, 253, 0.34)',
      accentStreak: '#BAE6FD',
      scrimTop: nightRain ? 'rgba(8, 12, 24, 0.42)' : 'rgba(15, 23, 42, 0.3)',
      scrimMid: nightRain ? 'rgba(8, 12, 24, 0.2)' : 'rgba(15, 23, 42, 0.14)',
      scrimBottom: 'rgba(10, 16, 30, 0.3)',
      glassBg: nightRain ? 'rgba(8, 13, 26, 0.52)' : 'rgba(15, 23, 42, 0.38)',
      glassBorder: 'rgba(255, 255, 255, 0.2)',
      isNight: nightRain,
    };
  }

  if (mood === 'fog') {
    const nightFog = timeOfDay === 'night';
    return {
      skyTop: nightFog ? '#141D2E' : '#3B4C62',
      skyMid: nightFog ? '#243347' : '#687B92',
      skyBottom: nightFog ? '#4E6075' : '#C3CFDC',
      orbColor: '#F1F5F9',
      haloColor: 'rgba(241, 245, 249, 0.28)',
      cloudFill: 'rgba(241, 245, 249, 0.42)',
      cloudAltFill: 'rgba(203, 213, 225, 0.34)',
      cloudShade: 'rgba(71, 85, 105, 0.24)',
      farRidge: nightFog ? '#253244' : '#405066',
      ridgeHighlight: 'rgba(241, 245, 249, 0.12)',
      midRidge: nightFog ? '#172231' : '#273448',
      foreSilhouette: '#111826',
      waterTop: nightFog ? '#233246' : '#485B73',
      waterBottom: '#182334',
      waterHighlight: 'rgba(241, 245, 249, 0.28)',
      accentStreak: '#E2E8F0',
      scrimTop: nightFog ? 'rgba(10, 15, 28, 0.4)' : 'rgba(15, 23, 42, 0.26)',
      scrimMid: 'rgba(15, 23, 42, 0.12)',
      scrimBottom: 'rgba(15, 23, 42, 0.26)',
      glassBg: nightFog ? 'rgba(10, 15, 28, 0.5)' : 'rgba(15, 23, 42, 0.34)',
      glassBorder: 'rgba(255, 255, 255, 0.22)',
      isNight: nightFog,
    };
  }

  if (timeOfDay === 'dawn') {
    return {
      skyTop: '#4F4B7E',
      skyMid: '#9B7EA6',
      skyBottom: '#F5C4B2',
      orbColor: '#FFF5EB',
      haloColor: 'rgba(255, 224, 198, 0.44)',
      cloudFill: 'rgba(255, 245, 247, 0.42)',
      cloudAltFill: 'rgba(245, 208, 220, 0.34)',
      cloudShade: 'rgba(91, 69, 118, 0.26)',
      farRidge: '#5C4574',
      ridgeHighlight: 'rgba(255, 224, 210, 0.2)',
      midRidge: '#392B57',
      foreSilhouette: '#21183D',
      waterTop: '#8C627E',
      waterBottom: '#32244C',
      waterHighlight: 'rgba(255, 236, 224, 0.48)',
      accentStreak: '#FFF1F2',
      scrimTop: 'rgba(30, 22, 56, 0.26)',
      scrimMid: 'rgba(30, 22, 56, 0.1)',
      scrimBottom: 'rgba(24, 17, 46, 0.24)',
      glassBg: 'rgba(25, 19, 48, 0.34)',
      glassBorder: 'rgba(255, 255, 255, 0.24)',
      isNight: false,
    };
  }

  if (timeOfDay === 'sunset') {
    const heavyOvercast = cloudTier >= 4;
    return {
      skyTop: heavyOvercast ? '#6E3654' : '#A63858',
      skyMid: heavyOvercast ? '#A65F67' : '#DF7466',
      skyBottom: heavyOvercast ? '#CF9B8D' : '#F6BD9A',
      orbColor: '#FFF3E0',
      haloColor: cloudTier <= 2 ? 'rgba(255, 224, 166, 0.54)' : 'rgba(255, 232, 189, 0.32)',
      cloudFill: 'rgba(255, 237, 219, 0.38)',
      cloudAltFill: 'rgba(253, 186, 152, 0.36)',
      cloudShade: 'rgba(136, 42, 62, 0.26)',
      farRidge: '#8E3832',
      ridgeHighlight: 'rgba(254, 215, 170, 0.22)',
      midRidge: '#5C2221',
      foreSilhouette: '#321215',
      waterTop: '#C56458',
      waterBottom: '#6E2726',
      waterHighlight: 'rgba(255, 232, 198, 0.54)',
      accentStreak: '#FFE8D2',
      scrimTop: 'rgba(32, 12, 20, 0.28)',
      scrimMid: 'rgba(32, 12, 20, 0.1)',
      scrimBottom: 'rgba(28, 10, 16, 0.28)',
      glassBg: 'rgba(38, 14, 22, 0.36)',
      glassBorder: 'rgba(255, 237, 219, 0.25)',
      isNight: false,
    };
  }

  if (timeOfDay === 'night') {
    return {
      skyTop: '#070B1E',
      skyMid: '#181B45',
      skyBottom: cloudTier >= 4 ? '#2F2C59' : '#4B3E78',
      orbColor: '#F8FAFC',
      haloColor: 'rgba(226, 232, 240, 0.34)',
      cloudFill: 'rgba(203, 213, 225, 0.22)',
      cloudAltFill: 'rgba(129, 140, 208, 0.28)',
      cloudShade: 'rgba(15, 18, 52, 0.5)',
      farRidge: '#211C4A',
      ridgeHighlight: 'rgba(226, 232, 240, 0.12)',
      midRidge: '#131033',
      foreSilhouette: '#08071A',
      waterTop: '#1A173E',
      waterBottom: '#0A091E',
      waterHighlight: 'rgba(226, 232, 240, 0.38)',
      accentStreak: '#E2E8F0',
      scrimTop: 'rgba(4, 7, 20, 0.44)',
      scrimMid: 'rgba(8, 11, 30, 0.2)',
      scrimBottom: 'rgba(4, 7, 20, 0.38)',
      glassBg: 'rgba(7, 10, 26, 0.54)',
      glassBorder: 'rgba(255, 255, 255, 0.19)',
      isNight: true,
    };
  }

  // Bright Daylight (`day`)
  const hotDay = temperatureC != null && temperatureC >= 36 && cloudTier <= 2;
  if (mood === 'sunny' || cloudTier <= 2) {
    return {
      skyTop: hotDay ? '#0284C7' : '#0369A1',
      skyMid: hotDay ? '#38BDF8' : '#259FE3',
      skyBottom: hotDay ? '#FEF08A' : '#BAE6FD',
      orbColor: '#FEF9C3',
      haloColor: hotDay ? 'rgba(253, 224, 71, 0.62)' : 'rgba(254, 249, 195, 0.5)',
      cloudFill: 'rgba(255, 255, 255, 0.56)',
      cloudAltFill: 'rgba(240, 249, 255, 0.42)',
      cloudShade: 'rgba(14, 116, 144, 0.18)',
      farRidge: '#186387',
      ridgeHighlight: 'rgba(254, 249, 195, 0.24)',
      midRidge: '#0F4563',
      foreSilhouette: '#092A40',
      waterTop: '#0E78A8',
      waterBottom: '#073F5E',
      waterHighlight: 'rgba(254, 249, 195, 0.6)',
      accentStreak: '#FFFFFF',
      scrimTop: 'rgba(12, 42, 68, 0.2)',
      scrimMid: 'rgba(12, 42, 68, 0.08)',
      scrimBottom: 'rgba(7, 30, 50, 0.2)',
      glassBg: 'rgba(12, 34, 58, 0.3)',
      glassBorder: 'rgba(255, 255, 255, 0.28)',
      isNight: false,
    };
  }

  // Bright overcast daytime (`cloudTier 3-5`)
  const heavy = cloudTier >= 4;
  return {
    skyTop: heavy ? '#3D4B73' : '#2A6395',
    skyMid: heavy ? '#68769C' : '#6598BE',
    skyBottom: heavy ? '#B2BBD1' : '#CBE0F0',
    orbColor: '#FFFFFF',
    haloColor: heavy ? 'rgba(241, 245, 249, 0.22)' : 'rgba(255, 255, 255, 0.38)',
    cloudFill: heavy ? 'rgba(226, 232, 240, 0.5)' : 'rgba(255, 255, 255, 0.48)',
    cloudAltFill: heavy ? 'rgba(148, 163, 184, 0.46)' : 'rgba(226, 232, 240, 0.38)',
    cloudShade: 'rgba(51, 65, 85, 0.22)',
    farRidge: heavy ? '#465278' : '#2F557D',
    ridgeHighlight: 'rgba(248, 250, 252, 0.18)',
    midRidge: heavy ? '#2B3554' : '#1E3C5C',
    foreSilhouette: heavy ? '#171E36' : '#11253B',
    waterTop: heavy ? '#404E73' : '#2B5B82',
    waterBottom: '#15253E',
    waterHighlight: 'rgba(248, 250, 252, 0.4)',
    accentStreak: '#F8FAFC',
    scrimTop: 'rgba(15, 23, 42, 0.22)',
    scrimMid: 'rgba(15, 23, 42, 0.1)',
    scrimBottom: 'rgba(15, 23, 42, 0.22)',
    glassBg: 'rgba(15, 23, 42, 0.32)',
    glassBorder: 'rgba(255, 255, 255, 0.25)',
    isNight: false,
  };
}
