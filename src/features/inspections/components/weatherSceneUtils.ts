import type { DemoSceneTimeOfDay } from '@/app/theme/demoWeather';
import type { CurrentWeatherSnapshot } from '../api/fieldSessionApi';

export type WeatherMood = 'sunny' | 'cloudy' | 'fog' | 'rain' | 'storm';
export type ResolvedSceneTime = 'day' | 'sunset' | 'night';

export interface ScenePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  orbColor: string;
  haloColor: string;
  cloudFill: string;
  cloudAltFill: string;
  farRidge: string;
  midRidge: string;
  foreSilhouette: string;
  waterTop: string;
  waterBottom: string;
  waterHighlight: string;
  accentStreak: string;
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
  if (wmo === 0) return 'sunny';
  return 'cloudy';
}

export function resolveSceneTime(
  observedAt: string | null | undefined,
  overrideTime: DemoSceneTimeOfDay = 'auto',
): ResolvedSceneTime {
  if (overrideTime !== 'auto') return overrideTime;
  const parsed = observedAt ? new Date(observedAt) : new Date();
  const hour = Number.isNaN(parsed.getTime()) ? new Date().getHours() : parsed.getHours();
  if (hour >= 19 || hour < 5) return 'night';
  if ((hour >= 5 && hour < 7) || (hour >= 17 && hour < 19)) return 'sunset';
  return 'day';
}

export function resolveScenePalette(
  mood: WeatherMood,
  timeOfDay: ResolvedSceneTime,
): ScenePalette {
  if (mood === 'storm') {
    return {
      skyTop: '#0B1020',
      skyMid: '#1C1B44',
      skyBottom: '#353166',
      orbColor: '#94A3B8',
      haloColor: 'rgba(129, 140, 248, 0.22)',
      cloudFill: 'rgba(51, 65, 85, 0.72)',
      cloudAltFill: 'rgba(30, 41, 59, 0.78)',
      farRidge: '#181A36',
      midRidge: '#0F1124',
      foreSilhouette: '#080A14',
      waterTop: '#1A1E3B',
      waterBottom: '#0B0E1D',
      waterHighlight: 'rgba(165, 180, 252, 0.3)',
      accentStreak: '#93C5FD',
      isNight: true,
    };
  }

  if (mood === 'rain') {
    return {
      skyTop: timeOfDay === 'night' ? '#0F172A' : '#1E2D42',
      skyMid: timeOfDay === 'night' ? '#1E293B' : '#354F6B',
      skyBottom: timeOfDay === 'night' ? '#334155' : '#617F9B',
      orbColor: '#CBD5E1',
      haloColor: 'rgba(148, 163, 184, 0.24)',
      cloudFill: 'rgba(226, 232, 240, 0.34)',
      cloudAltFill: 'rgba(100, 116, 139, 0.56)',
      farRidge: '#24364B',
      midRidge: '#162435',
      foreSilhouette: '#0B131E',
      waterTop: '#243B53',
      waterBottom: '#0F1D2C',
      waterHighlight: 'rgba(186, 230, 253, 0.35)',
      accentStreak: '#BAE6FD',
      isNight: timeOfDay === 'night',
    };
  }

  if (mood === 'fog') {
    return {
      skyTop: timeOfDay === 'night' ? '#1E293B' : '#3E4E63',
      skyMid: timeOfDay === 'night' ? '#334155' : '#6A7B91',
      skyBottom: timeOfDay === 'night' ? '#64748B' : '#BCC8D6',
      orbColor: '#F1F5F9',
      haloColor: 'rgba(241, 245, 249, 0.28)',
      cloudFill: 'rgba(241, 245, 249, 0.38)',
      cloudAltFill: 'rgba(203, 213, 225, 0.32)',
      farRidge: '#415066',
      midRidge: '#293548',
      foreSilhouette: '#161F2D',
      waterTop: '#4A5B72',
      waterBottom: '#1E293B',
      waterHighlight: 'rgba(241, 245, 249, 0.28)',
      accentStreak: '#E2E8F0',
      isNight: timeOfDay === 'night',
    };
  }

  if (timeOfDay === 'sunset') {
    return {
      skyTop: '#A63A59',
      skyMid: '#DD7367',
      skyBottom: '#F4BA9A',
      orbColor: '#FFF3E0',
      haloColor: 'rgba(255, 232, 189, 0.38)',
      cloudFill: 'rgba(255, 237, 219, 0.32)',
      cloudAltFill: 'rgba(253, 186, 152, 0.34)',
      farRidge: '#8E3832',
      midRidge: '#5C2221',
      foreSilhouette: '#321215',
      waterTop: '#C56458',
      waterBottom: '#6E2726',
      waterHighlight: 'rgba(255, 232, 198, 0.48)',
      accentStreak: '#FFE8D2',
      isNight: false,
    };
  }

  if (timeOfDay === 'night') {
    return {
      skyTop: '#181842',
      skyMid: '#373170',
      skyBottom: '#78629B',
      orbColor: '#F1F5F9',
      haloColor: 'rgba(226, 232, 240, 0.3)',
      cloudFill: 'rgba(226, 215, 248, 0.24)',
      cloudAltFill: 'rgba(148, 134, 196, 0.32)',
      farRidge: '#362B66',
      midRidge: '#221A49',
      foreSilhouette: '#120E2C',
      waterTop: '#2E265B',
      waterBottom: '#141030',
      waterHighlight: 'rgba(226, 232, 240, 0.36)',
      accentStreak: '#E2E8F0',
      isNight: true,
    };
  }

  if (mood === 'sunny') {
    return {
      skyTop: '#0369A1',
      skyMid: '#0EA5E9',
      skyBottom: '#7DD3FC',
      orbColor: '#FEF9C3',
      haloColor: 'rgba(254, 240, 138, 0.45)',
      cloudFill: 'rgba(255, 255, 255, 0.42)',
      cloudAltFill: 'rgba(224, 242, 254, 0.32)',
      farRidge: '#155675',
      midRidge: '#0D3B56',
      foreSilhouette: '#082236',
      waterTop: '#0B638C',
      waterBottom: '#06334D',
      waterHighlight: 'rgba(254, 249, 195, 0.5)',
      accentStreak: '#FFFFFF',
      isNight: false,
    };
  }

  // Default: cloudy daytime — echoes the cool lavender-rose Santiago silhouette aesthetic
  return {
    skyTop: '#484D7E',
    skyMid: '#8A7FA8',
    skyBottom: '#DCBACB',
    orbColor: '#FFF5F7',
    haloColor: 'rgba(255, 245, 247, 0.35)',
    cloudFill: 'rgba(255, 255, 255, 0.38)',
    cloudAltFill: 'rgba(226, 212, 236, 0.3)',
    farRidge: '#4E4174',
    midRidge: '#2F2752',
    foreSilhouette: '#1B1638',
    waterTop: '#43386B',
    waterBottom: '#1D183B',
    waterHighlight: 'rgba(255, 241, 245, 0.4)',
    accentStreak: '#F8FAFC',
    isNight: false,
  };
}
