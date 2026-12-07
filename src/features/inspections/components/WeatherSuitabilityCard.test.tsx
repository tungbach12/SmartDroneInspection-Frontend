import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    expect(screen.getByText('Wind > drone max')).toBeTruthy();
    expect(screen.getAllByText('Heavy rain').length).toBeGreaterThanOrEqual(1);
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
});
