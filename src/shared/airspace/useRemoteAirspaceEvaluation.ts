import { useEffect, useState } from 'react';
import type { AirspaceEvaluation, GeoPointDto, LatLonPoint } from './airspaceZones';
import { toGeoPointDtos } from './airspaceZones';
import { evaluateAirspaceRemote } from './cambayTilesClient';

interface KeyedEvaluation {
  key: string;
  evaluation: AirspaceEvaluation;
}

/**
 * Debounced remote lookup against {@code POST /api/v1/airspace/evaluate} (which checks all
 * 18,716 official {@code cambay.mod.gov.vn} polygons plus curated DB zones), paired with the
 * caller's synchronous local evaluation fallback.
 */
export function useRemoteAirspaceEvaluation(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  boundaryPolygon?: LatLonPoint[] | undefined,
  enabled = true,
): AirspaceEvaluation | null {
  const validCoords =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude);
  const polyKey =
    boundaryPolygon && boundaryPolygon.length >= 3
      ? boundaryPolygon.map((pt) => `${pt.lat.toFixed(6)},${pt.lon.toFixed(6)}`).join(';')
      : '';
  const requestKey =
    enabled && validCoords ? `${latitude.toFixed(6)},${longitude.toFixed(6)}|${polyKey}` : '';

  const [state, setState] = useState<KeyedEvaluation | null>(null);

  useEffect(() => {
    if (!requestKey || !validCoords) {
      return;
    }

    let cancelled = false;
    const polyDtos: GeoPointDto[] | undefined =
      boundaryPolygon && boundaryPolygon.length >= 3
        ? toGeoPointDtos(boundaryPolygon)
        : undefined;

    const timer = setTimeout(() => {
      void evaluateAirspaceRemote(latitude, longitude, polyDtos)
        .then((evaluation) => {
          if (!cancelled) {
            setState({ key: requestKey, evaluation });
          }
        })
        .catch(() => undefined);
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [requestKey, validCoords, latitude, longitude, boundaryPolygon]);

  if (!requestKey || !state || state.key !== requestKey) {
    return null;
  }
  return state.evaluation;
}
