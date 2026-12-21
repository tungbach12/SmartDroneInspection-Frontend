import { describe, expect, it } from 'vitest';
import {
  build2DGeoJson,
  buildAltitudeCurtainGeometry,
  buildDropRibsGeometry,
  buildMiteredTubeGeometry,
  CLEAN_GOOGLE_STREET_TILES,
  extractFallbackGeoCoords,
  filterDense3DPoints,
  pickNearestSampleIdx,
  prepareTrajectoryData,
} from './flightTrajectory3d';

describe('flightTrajectory3d', () => {
  it('configures clean Google street tiles with commercial POI and transit labels hidden', () => {
    expect(CLEAN_GOOGLE_STREET_TILES[0]).toContain('apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off');
  });

  it('scales visual altitude and tube/marker radii proportionally for compact real inspection flights', () => {
    const trajectory = prepareTrajectoryData([
      { idx: 0, latitude: 10.841186, longitude: 106.810319, altitude: 0.22 },
      { idx: 1, latitude: 10.841210, longitude: 106.810375, altitude: -0.14 },
      { idx: 2, latitude: 10.841232, longitude: 106.810433, altitude: 3.59 },
    ]);

    expect(trajectory.footprintSpanM).toBeGreaterThan(10);
    expect(trajectory.footprintSpanM).toBeLessThan(20);
    // Negative GPS drift clamps to zero while peak 3.59m stays compactly lifted
    expect(trajectory.minVisualAlt).toBe(0);
    expect(trajectory.maxVisualAlt).toBeGreaterThan(3.59);
    expect(trajectory.maxVisualAlt).toBeLessThan(8);
    // Tube & endpoint pins stay sleek rather than meter-wide blocks
    expect(trajectory.tubeRadiusM).toBeLessThan(0.2);
    expect(trajectory.markerRadiusM).toBeLessThan(0.45);
  });

  it('keeps 1:1 altitude scale for taller wide-area flights', () => {
    const trajectory = prepareTrajectoryData([
      { idx: 0, latitude: 21.0285, longitude: 105.8542, altitude: 0 },
      { idx: 1, latitude: 21.0298, longitude: 105.8558, altitude: 35 },
    ]);

    expect(trajectory.maxVisualAlt).toBeCloseTo(35, 3);
    expect(trajectory.tubeRadiusM).toBeGreaterThan(0.5);
    expect(trajectory.tubeRadiusM).toBeLessThanOrEqual(1.35);
  });

  it('builds continuous vertex-colored tube, curtain, and vertical ribs without NaN attributes', () => {
    const trajectory = prepareTrajectoryData([
      { idx: 0, latitude: 10.841186, longitude: 106.810319, altitude: 0.5 },
      { idx: 1, latitude: 10.841186, longitude: 106.810319, altitude: 0.51 },
      { idx: 2, latitude: 10.84121, longitude: 106.81035, altitude: 3.0 },
      { idx: 3, latitude: 10.84124, longitude: 106.81039, altitude: 1.8 },
    ]);

    const filtered = filterDense3DPoints(trajectory.samples, 0.08);
    expect(filtered[0]?.idx).toBe(0);
    expect(filtered[filtered.length - 1]?.idx).toBe(3);
    expect(filtered.length).toBe(3);

    const tube = buildMiteredTubeGeometry(
      filtered,
      trajectory.tubeRadiusM,
      trajectory.minVisualAlt,
      trajectory.maxVisualAlt,
      8,
    );
    expect(tube).not.toBeNull();
    const pos = tube!.getAttribute('position').array as Float32Array;
    const cols = tube!.getAttribute('color').array as Float32Array;
    expect(Array.from(pos).every(Number.isFinite)).toBe(true);
    expect(Array.from(cols).every(Number.isFinite)).toBe(true);

    const curtain = buildAltitudeCurtainGeometry(filtered);
    expect(curtain).not.toBeNull();
    expect(curtain!.getAttribute('position').count).toBe((filtered.length - 1) * 6);

    const ribs = buildDropRibsGeometry(filtered, 4);
    expect(ribs).not.toBeNull();

    const geo2d = build2DGeoJson(trajectory, 2);
    expect(geo2d.lineFeature.features).toHaveLength(1);
    expect(geo2d.pointsFeature.features.map((f) => f.properties.idx)).toEqual([0, 2, 3]);
  });

  it('picks nearest 2D sample along the track instead of locking to midpoint', () => {
    const trajectory = prepareTrajectoryData([
      { idx: 0, latitude: 10.0, longitude: 106.0, altitude: 1 },
      { idx: 1, latitude: 10.0005, longitude: 106.0005, altitude: 5 },
      { idx: 2, latitude: 10.001, longitude: 106.001, altitude: 2 },
    ]);

    const picked = pickNearestSampleIdx(
      trajectory,
      198,
      102,
      400,
      240,
      false,
      null,
      (lon) => ({
        x: lon === 106.0 ? 50 : lon === 106.0005 ? 200 : 350,
        y: 100,
      }),
      15,
    );
    expect(picked).toBe(1);

    const missed = pickNearestSampleIdx(
      trajectory,
      198,
      130,
      400,
      240,
      false,
      null,
      (lon) => ({
        x: lon === 106.0 ? 50 : lon === 106.0005 ? 200 : 350,
        y: 100,
      }),
      15,
    );
    expect(missed).toBeNull();
  });

  it('ignores distant geoEvidence when GPS trajectory samples exist and falls back only when trace is empty', () => {
    const compactFlight = [
      { idx: 0, latitude: 10.78708, longitude: 106.79646, altitude: 0.5 },
      { idx: 1, latitude: 10.787156, longitude: 106.796616, altitude: 7.74 },
    ];
    const distantEvidence = [
      { latitude: 10.87562, longitude: 106.80055 },
      { latitude: null, longitude: null },
    ];

    const fallbackWithTrack = extractFallbackGeoCoords(compactFlight, distantEvidence);
    expect(fallbackWithTrack).toEqual([]);

    const trajectory = prepareTrajectoryData(compactFlight, fallbackWithTrack);
    expect(trajectory.footprintSpanM).toBeLessThan(25);
    expect(trajectory.maxLat).toBeCloseTo(10.787156, 6);

    const fallbackWithoutTrack = extractFallbackGeoCoords([], distantEvidence);
    expect(fallbackWithoutTrack).toEqual([{ lat: 10.87562, lon: 106.80055 }]);
  });
});
