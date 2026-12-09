import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CustomThemeContext } from '@/app/theme/CustomThemeContext';
import {
  DEFAULT_USER_THEME_PREFERENCES,
  getThemePreset,
} from '@/app/theme/customTheme';
import {
  applyDemoWeatherOverride,
  DEMO_WEATHER_PRESETS,
} from '@/app/theme/demoWeather';
import { WeatherSuitabilityCard, weatherToPreFlightConditions } from './WeatherSuitabilityCard';
import { fieldSessionApi, type WeatherSuitabilityResponse } from '../api/fieldSessionApi';

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({ t: (k: string) => k, locale: 'en' }),
}));

vi.mock('../api/fieldSessionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/fieldSessionApi')>();
  return {
    ...actual,
    fieldSessionApi: {
      ...actual.fieldSessionApi,
      weatherCheck: vi.fn(),
    },
  };
});

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const sampleUnsafe: WeatherSuitabilityResponse = {
  inspectionId: 'insp-1',
  assetId: 'asset-1',
  assetName: 'Tower A',
  latitude: 10.7789,
  longitude: 106.7082,
  droneId: 'drone-1',
  droneModel: 'Matrice 350 RTK',
  droneMaxWindResistanceMps: 12,
  droneWindLimitAssumed: false,
  verdict: 'UNSAFE',
  reasons: ['WIND_ABOVE_DRONE_LIMIT', 'HEAVY_PRECIPITATION'],
  current: {
    observedAt: '2026-12-06T07:00:00Z',
    temperatureC: 29,
    apparentTemperatureC: 32,
    humidityPercent: 84,
    windSpeedMs: 14.5,
    windGustsMs: 19.2,
    windDirectionDeg: 180,
    precipitationMm: 4.5,
    cloudCoverPercent: 90,
    visibilityKm: 6.5,
    wmoWeatherCode: 65,
    conditionLabel: 'Heavy rain',
    providerName: 'Open-Meteo',
    liveAvailable: true,
  },
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WeatherSuitabilityCard', () => {
  it('renders UNSAFE verdict, metrics, reason chips and refetches on click', async () => {
    vi.mocked(fieldSessionApi.weatherCheck).mockResolvedValue(sampleUnsafe);

    renderWithQuery(<WeatherSuitabilityCard inspectionId="insp-1" />);

    const verdictChip = await screen.findByTestId('weather-verdict-chip');
    await waitFor(() => {
      expect(verdictChip.textContent).toContain('Unsafe');
    });

    expect(screen.getByText('14.5 m/s')).toBeTruthy();
    expect(screen.getByText('19.2 m/s')).toBeTruthy();
    expect(screen.getByText('4.5 mm')).toBeTruthy();
    expect(screen.getByText('Over limit')).toBeTruthy();
    expect(screen.getByText('Heavy rain')).toBeTruthy();
    expect(
      screen.getByText('Weather exceeds drone safety threshold; delay flight.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh weather' }));
    await waitFor(() => {
      expect(fieldSessionApi.weatherCheck).toHaveBeenCalledTimes(2);
    });
  });

  it('renders compact dispatch strip with wind ratio', async () => {
    vi.mocked(fieldSessionApi.weatherCheck).mockResolvedValue({
      ...sampleUnsafe,
      verdict: 'SAFE',
      reasons: [],
      current: { ...sampleUnsafe.current!, windSpeedMs: 5.0, precipitationMm: 0 },
    });

    renderWithQuery(<WeatherSuitabilityCard inspectionId="insp-2" compact />);

    const strip = await screen.findByTestId('weather-suitability-compact');
    await waitFor(() => {
      expect(strip.textContent).toContain('Safe to fly');
    });
    expect(screen.getByText('5.0 m/s / 12')).toBeTruthy();
  });

  it('maps weather payload into PreFlightConditions', () => {
    const mapped = weatherToPreFlightConditions(sampleUnsafe);
    expect(mapped).toMatchObject({
      windSpeedMs: 14.5,
      windGustsMs: 19.2,
      precipitationMm: 4.5,
      humidityPercent: 84,
      ambientTempC: 29,
      visibilityKm: 6.5,
      wmoWeatherCode: 65,
      weatherSummary: 'Heavy rain',
      suitabilityVerdict: 'UNSAFE',
      droneMaxWindResistanceMps: 12,
      suitabilityReasons: ['WIND_ABOVE_DRONE_LIMIT', 'HEAVY_PRECIPITATION'],
    });
  });

  it('opens the demo simulator dialog from the card button and switches weather preset', async () => {
    const baseSafe: WeatherSuitabilityResponse = {
      ...sampleUnsafe,
      verdict: 'SAFE',
      reasons: [],
      current: {
        ...sampleUnsafe.current!,
        windSpeedMs: 1.5,
        windGustsMs: 4.0,
        precipitationMm: 0,
        visibilityKm: 18,
        wmoWeatherCode: 2,
        conditionLabel: 'Partly cloudy',
      },
    };
    const overridden = applyDemoWeatherOverride(baseSafe, DEMO_WEATHER_PRESETS.UNSAFE);
    expect(overridden.verdict).toBe('UNSAFE');
    expect(overridden.reasons).toEqual(
      expect.arrayContaining([
        'WIND_ABOVE_DRONE_LIMIT',
        'GUSTS_ABOVE_DRONE_LIMIT',
        'THUNDERSTORM_OR_HAIL',
        'LOW_VISIBILITY',
      ]),
    );

    const setDemoWeather = vi.fn();
    vi.mocked(fieldSessionApi.weatherCheck).mockResolvedValue(overridden);
    render(
      <CustomThemeContext.Provider
        value={{
          preferences: {
            ...DEFAULT_USER_THEME_PREFERENCES,
            demoWeather: DEMO_WEATHER_PRESETS.UNSAFE,
          },
          activePreset: getThemePreset('default'),
          activeBackgroundUrl: null,
          storageError: null,
          clearStorageError: vi.fn(),
          setPresetId: vi.fn(),
          selectDefaultBackground: vi.fn(),
          selectBackgroundPreset: vi.fn(),
          selectCustomBackground: vi.fn(),
          uploadCustomBackground: async () => undefined,
          removeCustomBackground: vi.fn(),
          setBackgroundTarget: vi.fn(),
          setSurfaceOpacity: vi.fn(),
          setCursorStyle: vi.fn(),
          setCursorColor: vi.fn(),
          setCursorEffect: vi.fn(),
          setPetCompanionId: vi.fn(),
          setDemoWeather,
          resetToDefault: vi.fn(),
        }}
      >
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <WeatherSuitabilityCard inspectionId="insp-demo" />
        </QueryClientProvider>
      </CustomThemeContext.Provider>,
    );

    const demoButton = await screen.findByTestId('open-weather-demo-button');
    expect(demoButton.getAttribute('data-demo-active')).toBe('true');
    await waitFor(() => {
      expect(screen.getByTestId('weather-verdict-chip').textContent).toContain('Unsafe');
    });

    fireEvent.click(demoButton);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByTestId('demo-weather-preset-caution'));
    expect(setDemoWeather).toHaveBeenCalledWith(DEMO_WEATHER_PRESETS.CAUTION);
  });

  it('renders layered weather scene mood and switches atmosphere time in simulator', async () => {
    const customOverride = { ...DEMO_WEATHER_PRESETS.SAFE, sceneTimeOfDay: 'sunset' as const };
    const setDemoWeather = vi.fn();
    vi.mocked(fieldSessionApi.weatherCheck).mockResolvedValue(
      applyDemoWeatherOverride(
        { ...sampleUnsafe, verdict: 'SAFE', reasons: [] },
        customOverride,
      ),
    );

    render(
      <CustomThemeContext.Provider
        value={{
          preferences: {
            ...DEFAULT_USER_THEME_PREFERENCES,
            demoWeather: customOverride,
          },
          activePreset: getThemePreset('default'),
          activeBackgroundUrl: null,
          storageError: null,
          clearStorageError: vi.fn(),
          setPresetId: vi.fn(),
          selectDefaultBackground: vi.fn(),
          selectBackgroundPreset: vi.fn(),
          selectCustomBackground: vi.fn(),
          uploadCustomBackground: async () => undefined,
          removeCustomBackground: vi.fn(),
          setBackgroundTarget: vi.fn(),
          setSurfaceOpacity: vi.fn(),
          setCursorStyle: vi.fn(),
          setCursorColor: vi.fn(),
          setCursorEffect: vi.fn(),
          setPetCompanionId: vi.fn(),
          setDemoWeather,
          resetToDefault: vi.fn(),
        }}
      >
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <WeatherSuitabilityCard inspectionId="insp-sunset" />
        </QueryClientProvider>
      </CustomThemeContext.Provider>,
    );

    const scene = await screen.findByTestId('weather-scene-backdrop');
    expect(scene.getAttribute('data-mood')).toBe('cloudy');
    expect(scene.getAttribute('data-time-of-day')).toBe('sunset');
    expect(scene.getAttribute('data-cloud-tier')).toBe('2');
    expect(scene.getAttribute('data-wind-tier')).toBe('1');
    expect(scene.getAttribute('data-rain-tier')).toBe('0');
    expect(scene.getAttribute('data-fog-tier')).toBe('0');

    fireEvent.click(screen.getByTestId('open-weather-demo-button'));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Night' }));
    expect(setDemoWeather).toHaveBeenCalledTimes(1);
  });

  it('activates heavy storm, high wind, heavy cloud, and fog tiers on unsafe conditions', async () => {
    vi.mocked(fieldSessionApi.weatherCheck).mockResolvedValue({
      ...sampleUnsafe,
      current: {
        ...sampleUnsafe.current!,
        windSpeedMs: 14.5,
        precipitationMm: 10.5,
        cloudCoverPercent: 95,
        visibilityKm: 1.0,
        humidityPercent: 94,
        wmoWeatherCode: 95,
      },
    });

    renderWithQuery(<WeatherSuitabilityCard inspectionId="insp-storm" />);
    const scene = await screen.findByTestId('weather-scene-backdrop');
    await waitFor(() => {
      expect(scene.getAttribute('data-mood')).toBe('storm');
      expect(scene.getAttribute('data-cloud-tier')).toBe('5');
      expect(scene.getAttribute('data-wind-tier')).toBe('4');
      expect(scene.getAttribute('data-rain-tier')).toBe('4');
      expect(scene.getAttribute('data-fog-tier')).toBe('3');
    });
  });
});
