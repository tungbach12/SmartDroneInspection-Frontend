import { describe, expect, it } from 'vitest';
import type { FlightAirspaceViolation } from '@/features/inspections/api/smartDroneHubApi';
import type { TrajectoryEnrichedSample } from './MapLibreFlightTrajectoryCanvas';
import {
  filterViolationsForFlight,
  formatAirspaceBucketChipLabel,
  summarizeAirspaceViolations,
} from './airspaceAlertSummary';

function makeSample(idx: number, iso: string, lat: number, lng: number): TrajectoryEnrichedSample {
  return {
    idx,
    elapsedSec: idx * 30,
    latitude: lat,
    longitude: lng,
    altitude: 30,
    altitudeMeters: 30,
    speed: 4,
    groundSpeedMps: 4,
    headingDeg: 90,
    battery: 90,
    batteryPercent: 90,
    flightMode: 'AUTO',
    mode: 'AUTO',
    waypoint: idx + 1,
    recordedAt: iso,
  };
}

function makeViolation(
  id: string,
  iso: string,
  opts?: Partial<FlightAirspaceViolation>,
): FlightAirspaceViolation {
  return {
    id,
    inspectionId: 'insp-1',
    fieldSessionId: 'sess-1',
    flightId: 'flight-1',
    inspectorId: 'ins-1',
    droneId: null,
    zoneCode: 'BQP-44238',
    zoneName: 'Vùng Cấm Bay BQP #44238',
    zoneType: 'MILITARY',
    violationSeverity: 'NO_FLY_BREACH',
    distanceToZoneMeters: 0,
    latitude: 10.8752,
    longitude: 106.8002,
    altitudeMeters: 30,
    detectionSource: 'LIVE_TELEMETRY',
    detectedAt: iso,
    acknowledgedAt: null,
    acknowledgedByUserId: null,
    ...opts,
  };
}

describe('summarizeAirspaceViolations', () => {
  const samples = [
    makeSample(0, '2026-12-16T07:00:00Z', 10.875, 106.8),
    makeSample(1, '2026-12-16T07:00:30Z', 10.8752, 106.8002),
    makeSample(2, '2026-12-16T07:01:00Z', 10.8754, 106.8004),
    makeSample(3, '2026-12-16T07:03:00Z', 10.876, 106.801),
  ];

  it('groups continuous 15s-cooldown breach rows into one entry episode with elapsed window', () => {
    const violations = [
      makeViolation('v1', '2026-12-16T07:00:30Z'),
      makeViolation('v2', '2026-12-16T07:00:45Z'),
      makeViolation('v3', '2026-12-16T07:01:00Z'),
    ];

    const summary = summarizeAirspaceViolations(violations, samples);
    expect(summary.episodes).toHaveLength(1);
    const ep0 = summary.episodes[0]!;
    expect(ep0.alertCount).toBe(3);
    expect(ep0.durationSec).toBe(30);
    expect(ep0.entryElapsedSec).toBe(30);
    expect(ep0.endElapsedSec).toBe(60);
    expect(ep0.nearestSampleIdx).toBe(1);

    expect(summary.buckets).toHaveLength(1);
    expect(formatAirspaceBucketChipLabel(summary.buckets[0]!, 'en')).toBe(
      'Entered No-Fly Zone · 00:30–01:00',
    );
  });

  it('splits separated re-entries (>45s apart) and tracks first entry offset', () => {
    const violations = [
      makeViolation('v1', '2026-12-16T07:00:30Z', { zoneCode: 'Z1', zoneName: 'Alpha Zone' }),
      makeViolation('v2', '2026-12-16T07:03:00Z', { zoneCode: 'Z1', zoneName: 'Alpha Zone' }),
    ];

    const summary = summarizeAirspaceViolations(violations, samples);
    expect(summary.episodes).toHaveLength(2);
    expect(summary.episodes[0]!.nearestSampleIdx).toBe(1);
    expect(summary.episodes[1]!.nearestSampleIdx).toBe(3);
    expect(formatAirspaceBucketChipLabel(summary.buckets[0]!, 'en')).toBe(
      'Entered No-Fly Zone · Alpha Zone · 2 entries · first 00:30',
    );
  });

  it('excludes legacy null-flightId violations from unrelated flight dates', () => {
    const violations = [
      makeViolation('legacy-dec7', '2026-12-07T09:45:32Z', { flightId: null }),
      makeViolation('f2-dec12', '2026-12-12T03:54:00Z', { flightId: 'flight-2' }),
    ];
    const filtered = filterViolationsForFlight(
      violations,
      'flight-2',
      '2026-12-12T03:53:11Z',
      '2026-12-12T03:56:05Z',
    );
    expect(filtered.map((v) => v.id)).toEqual(['f2-dec12']);
  });
});
