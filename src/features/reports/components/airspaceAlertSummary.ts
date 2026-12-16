import type { FlightAirspaceViolation } from '@/features/inspections/api/smartDroneHubApi';
import type { TrajectoryEnrichedSample } from './MapLibreFlightTrajectoryCanvas';

export type AirspaceAlertKind = 'NO_FLY_BREACH' | 'RESTRICTED_ENTRY' | 'PROXIMITY';

export interface AirspaceViolationEpisode {
  id: string;
  kind: AirspaceAlertKind;
  zoneLabel: string | null;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  alertCount: number;
  minDistanceMeters: number;
  entryLatitude: number;
  entryLongitude: number;
  entryAltitudeMeters: number | null;
  entryElapsedSec: number | null;
  endElapsedSec: number | null;
  nearestSampleIdx: number | null;
}

export interface AirspaceAlertSummaryBucket {
  key: string;
  kind: AirspaceAlertKind;
  zoneLabel: string | null;
  minDistanceMeters: number;
  episodeCount: number;
  alertCount: number;
  firstEpisode: AirspaceViolationEpisode;
}

const EPISODE_GAP_MS = 45_000;
const MAX_FLIGHT_OFFSET_MS = 24 * 60 * 60 * 1000;

/** Strips internal BQP authority catalog identifiers (e.g. `Vùng Cấm Bay BQP #44238`) while keeping real named places. */
export function formatReadableAirspaceZoneName(
  zoneName: string | null | undefined,
  zoneCode: string | null | undefined,
): string | null {
  const raw = (zoneName ?? '').trim();
  if (!raw) return null;
  if (/^(?:Vùng\s+(?:Cấm|Hạn\s*Chế)\s+Bay\s+)?BQP\b/i.test(raw)) return null;
  if (/^BQP[-_ ]?(?:CB|HCB)?[-_ ]?\d+$/i.test(raw)) return null;
  if (zoneCode && /^BQP[-_ ]/i.test(zoneCode) && /BQP\s*#?\d+/i.test(raw)) return null;
  const cleaned = raw
    .replace(/\s*\(cambay\.mod\.gov\.vn\)\s*/gi, ' ')
    .replace(/\s*\(?BQP(?:\s*#\d+)?\)?\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || null;
}

export function formatAlertOffsetSec(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatAlertDuration(seconds: number, locale: string): string {
  const rounded = Math.max(0, Math.round(seconds));
  if (rounded < 60) {
    return `${rounded}s`;
  }
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return locale === 'vi' ? `${mins}p ${String(secs).padStart(2, '0')}s` : `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function classifyViolationKind(severity: string | null | undefined): AirspaceAlertKind {
  if (severity === 'NO_FLY_BREACH') return 'NO_FLY_BREACH';
  if (severity === 'RESTRICTED_ENTRY') return 'RESTRICTED_ENTRY';
  return 'PROXIMITY';
}

function resolveFlightStartMs(
  samples: readonly TrajectoryEnrichedSample[],
  flightStartedAt?: string | null,
): number | null {
  for (const sample of samples) {
    if (!sample.recordedAt) continue;
    const ms = Date.parse(sample.recordedAt);
    if (Number.isFinite(ms)) return ms;
  }
  if (flightStartedAt) {
    const ms = Date.parse(flightStartedAt);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

function toFlightOffsetSec(targetMs: number, flightStartMs: number | null): number | null {
  if (flightStartMs == null || !Number.isFinite(targetMs)) return null;
  const diff = targetMs - flightStartMs;
  if (diff < 0 || diff > MAX_FLIGHT_OFFSET_MS) return null;
  return Math.round(diff / 1000);
}

function findNearestSampleIndex(
  samples: readonly TrajectoryEnrichedSample[],
  detectedAtMs: number,
  lat: number,
  lng: number,
): number | null {
  if (samples.length === 0) return null;

  if (Number.isFinite(detectedAtMs)) {
    let bestTimeIdx: number | null = null;
    let bestTimeDiff = Number.POSITIVE_INFINITY;
    for (let i = 0; i < samples.length; i += 1) {
      const recordedAt = samples[i]?.recordedAt;
      if (!recordedAt) continue;
      const sampleMs = Date.parse(recordedAt);
      if (!Number.isFinite(sampleMs)) continue;
      const diff = Math.abs(sampleMs - detectedAtMs);
      if (diff < bestTimeDiff) {
        bestTimeDiff = diff;
        bestTimeIdx = i;
      }
    }
    if (bestTimeIdx != null && bestTimeDiff <= 30_000) {
      return bestTimeIdx;
    }
  }

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    let bestGeoIdx: number | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      if (!s || !Number.isFinite(s.latitude) || !Number.isFinite(s.longitude)) continue;
      const dLat = s.latitude - lat;
      const dLng = s.longitude - lng;
      const distSq = dLat * dLat + dLng * dLng;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestGeoIdx = i;
      }
    }
    if (bestGeoIdx != null && bestDistSq <= 0.002 * 0.002) {
      return bestGeoIdx;
    }
  }

  return null;
}

function formatClock(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function filterViolationsForFlight(
  raw: readonly FlightAirspaceViolation[],
  flightId: string | null | undefined,
  flightStartedAt?: string | null,
  flightEndedAt?: string | null,
): FlightAirspaceViolation[] {
  if (!flightId) return [...raw];
  const startMs = flightStartedAt ? Date.parse(flightStartedAt) : Number.NaN;
  const endMs = flightEndedAt ? Date.parse(flightEndedAt) : Number.NaN;
  const hasFlightWindow = Number.isFinite(startMs);
  const hasTaggedRows = raw.some((v) => Boolean(v.flightId));

  return raw.filter((v) => {
    if (v.flightId) {
      return v.flightId === flightId;
    }
    if (hasFlightWindow) {
      const detectedMs = Date.parse(v.detectedAt);
      if (!Number.isFinite(detectedMs)) return false;
      const windowEnd = Number.isFinite(endMs) ? endMs + 60_000 : startMs + MAX_FLIGHT_OFFSET_MS;
      return detectedMs >= startMs - 60_000 && detectedMs <= windowEnd;
    }
    return !hasTaggedRows;
  });
}

export function summarizeAirspaceViolations(
  violations: readonly FlightAirspaceViolation[],
  samples: readonly TrajectoryEnrichedSample[],
  flightStartedAt?: string | null,
): {
  episodes: AirspaceViolationEpisode[];
  buckets: AirspaceAlertSummaryBucket[];
} {
  if (violations.length === 0) {
    return { episodes: [], buckets: [] };
  }

  const flightStartMs = resolveFlightStartMs(samples, flightStartedAt);

  const sorted = [...violations].sort((a, b) => {
    const ta = Date.parse(a.detectedAt);
    const tb = Date.parse(b.detectedAt);
    if (Number.isFinite(ta) && Number.isFinite(tb)) return ta - tb;
    return a.id.localeCompare(b.id);
  });

  type WorkingEpisode = AirspaceViolationEpisode & {
    zoneIdentity: string;
    startMs: number;
    endMs: number;
  };

  const episodes: WorkingEpisode[] = [];
  const openByZoneKey = new Map<string, WorkingEpisode>();

  for (const v of sorted) {
    const kind = classifyViolationKind(v.violationSeverity);
    const zoneLabel = formatReadableAirspaceZoneName(v.zoneName, v.zoneCode);
    const zoneIdentity = (v.zoneCode || zoneLabel || '__generic__').trim().toLowerCase();
    const episodeKey = `${kind}::${zoneIdentity}`;
    const detectedMs = Date.parse(v.detectedAt);
    const dist = Number.isFinite(Number(v.distanceToZoneMeters))
      ? Math.max(0, Math.round(Number(v.distanceToZoneMeters)))
      : 0;

    const current = openByZoneKey.get(episodeKey);
    const withinGap =
      current != null &&
      Number.isFinite(current.endMs) &&
      Number.isFinite(detectedMs) &&
      detectedMs - current.endMs <= EPISODE_GAP_MS;

    if (current && withinGap) {
      current.endedAt = v.detectedAt;
      current.endMs = detectedMs;
      current.durationSec = Math.max(0, Math.round((detectedMs - current.startMs) / 1000));
      current.alertCount += 1;
      current.minDistanceMeters = Math.min(current.minDistanceMeters, dist);
      current.endElapsedSec = toFlightOffsetSec(detectedMs, flightStartMs);
      continue;
    }

    const entryElapsedSec = toFlightOffsetSec(detectedMs, flightStartMs);
    const created: WorkingEpisode = {
      id: v.id,
      kind,
      zoneLabel,
      zoneIdentity,
      startedAt: v.detectedAt,
      endedAt: v.detectedAt,
      startMs: detectedMs,
      endMs: detectedMs,
      durationSec: 0,
      alertCount: 1,
      minDistanceMeters: dist,
      entryLatitude: v.latitude,
      entryLongitude: v.longitude,
      entryAltitudeMeters: v.altitudeMeters,
      entryElapsedSec,
      endElapsedSec: entryElapsedSec,
      nearestSampleIdx: findNearestSampleIndex(samples, detectedMs, v.latitude, v.longitude),
    };
    episodes.push(created);
    openByZoneKey.set(episodeKey, created);
  }

  const byBucket = new Map<string, AirspaceAlertSummaryBucket>();
  for (const ep of episodes) {
    const bucketKey = `${ep.kind}::${(ep.zoneLabel ?? '__generic__').toLowerCase()}`;
    const existing = byBucket.get(bucketKey);
    if (!existing) {
      byBucket.set(bucketKey, {
        key: bucketKey,
        kind: ep.kind,
        zoneLabel: ep.zoneLabel,
        minDistanceMeters: ep.minDistanceMeters,
        episodeCount: 1,
        alertCount: ep.alertCount,
        firstEpisode: ep,
      });
    } else {
      existing.minDistanceMeters = Math.min(existing.minDistanceMeters, ep.minDistanceMeters);
      existing.episodeCount += 1;
      existing.alertCount += ep.alertCount;
    }
  }

  const rank = (kind: AirspaceAlertKind) =>
    kind === 'NO_FLY_BREACH' ? 0 : kind === 'RESTRICTED_ENTRY' ? 1 : 2;

  const buckets = Array.from(byBucket.values()).sort(
    (a, b) =>
      rank(a.kind) - rank(b.kind) ||
      a.minDistanceMeters - b.minDistanceMeters ||
      b.episodeCount - a.episodeCount ||
      b.alertCount - a.alertCount,
  );

  return { episodes, buckets };
}

export function formatAirspaceBucketChipLabel(
  bucket: AirspaceAlertSummaryBucket,
  locale: string,
): string {
  const isVi = locale === 'vi';
  const kindLabel =
    bucket.kind === 'NO_FLY_BREACH'
      ? isVi
        ? 'Vào vùng cấm bay'
        : 'Entered No-Fly Zone'
      : bucket.kind === 'RESTRICTED_ENTRY'
        ? isVi
          ? 'Vào vùng hạn chế bay'
          : 'Entered Restricted Zone'
        : isVi
          ? 'Gần vùng cấm bay'
          : 'Near No-Fly Zone';

  const ep = bucket.firstEpisode;
  let timingPart: string | null = null;
  if (ep.entryElapsedSec != null) {
    const startOffset = formatAlertOffsetSec(ep.entryElapsedSec);
    if (bucket.episodeCount > 1) {
      timingPart = isVi
        ? `${bucket.episodeCount} lượt · từ ${startOffset}`
        : `${bucket.episodeCount} entries · first ${startOffset}`;
    } else if (ep.durationSec >= 15 && ep.endElapsedSec != null) {
      timingPart = `${startOffset}–${formatAlertOffsetSec(ep.endElapsedSec)}`;
    } else {
      timingPart = startOffset;
    }
  } else if (bucket.episodeCount > 1) {
    timingPart = isVi ? `${bucket.episodeCount} lượt` : `${bucket.episodeCount} entries`;
  } else if (bucket.alertCount > 1) {
    if (ep.durationSec >= 15) {
      const startClock = formatClock(ep.startedAt);
      const endClock = formatClock(ep.endedAt);
      if (startClock && endClock) {
        timingPart = `${startClock}–${endClock}`;
      }
    }
    if (!timingPart) {
      timingPart = isVi ? `1 lượt (${bucket.alertCount} mốc)` : `1 entry (${bucket.alertCount} alerts)`;
    }
  }

  return [
    kindLabel,
    bucket.zoneLabel,
    bucket.kind === 'PROXIMITY' && bucket.minDistanceMeters > 0
      ? `${bucket.minDistanceMeters}m`
      : null,
    timingPart,
  ]
    .filter(Boolean)
    .join(' · ');
}
