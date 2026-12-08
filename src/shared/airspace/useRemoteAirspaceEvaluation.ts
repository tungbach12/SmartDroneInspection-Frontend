import { useEffect, useState } from 'react';
import type { AirspaceEvaluation, GeoPointDto, LatLonPoint } from './airspaceZones';
import { toGeoPointDtos } from './airspaceZones';
import { evaluateAirspaceRemote } from './cambayTilesClient';

interface KeyedEvaluation {
  key: string;
  evaluation: AirspaceEvaluation;
}

const MAX_EVALUATION_CACHE = 100;
const evaluationCache = new Map<string, AirspaceEvaluation>();
const inflightEvaluations = new Map<string, Promise<AirspaceEvaluation>>();

function cacheEvaluation(key: string, evaluation: AirspaceEvaluation): void {
  if (evaluationCache.size >= MAX_EVALUATION_CACHE) {
    const oldestKey = evaluationCache.keys().next().value;
    if (oldestKey !== undefined) {
      evaluationCache.delete(oldestKey);
    }
  }
  evaluationCache.set(key, evaluation);
}

/** Clears cached airspace evaluations so unit tests can isolate mocked responses. */
export function clearRemoteAirspaceEvaluationCacheForTests(): void {
  evaluationCache.clear();
  inflightEvaluations.clear();
}

/**
 * Debounced and deduplicated lookup against {@code POST /api/v1/airspace/evaluate} (which checks
 * all 18,716 official {@code cambay.mod.gov.vn} polygons plus curated DB zones), paired with the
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
  const cachedResult = requestKey ? evaluationCache.get(requestKey) ?? null : null;

  const [state, setState] = useState<KeyedEvaluation | null>(null);

  useEffect(() => {
    if (!requestKey || !validCoords || evaluationCache.has(requestKey)) {
      return;
    }

    let cancelled = false;
    const polyDtos: GeoPointDto[] | undefined =
      boundaryPolygon && boundaryPolygon.length >= 3
        ? toGeoPointDtos(boundaryPolygon)
        : undefined;

    const timer = setTimeout(() => {
      const cachedInsideTimer = evaluationCache.get(requestKey);
      if (cachedInsideTimer) {
        if (!cancelled) {
          setState({ key: requestKey, evaluation: cachedInsideTimer });
        }
        return;
      }
      let pending = inflightEvaluations.get(requestKey);
      if (!pending) {
        pending = evaluateAirspaceRemote(latitude, longitude, polyDtos)
          .then((evaluation) => {
            cacheEvaluation(requestKey, evaluation);
            return evaluation;
          })
          .finally(() => {
            inflightEvaluations.delete(requestKey);
          });
        inflightEvaluations.set(requestKey, pending);
      }
      void pending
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

  if (!requestKey) {
    return null;
  }
  if (cachedResult) {
    return cachedResult;
  }
  if (!state || state.key !== requestKey) {
    return null;
  }
  return state.evaluation;
}
