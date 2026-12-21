import * as maplibregl from 'maplibre-gl';
import * as THREE from 'three';

export interface TrajectoryInputSample {
  idx: number;
  latitude: number;
  longitude: number;
  altitude: number | null;
}

export interface LocalTrajectoryPoint {
  idx: number;
  latitude: number;
  longitude: number;
  rawAlt: number | null;
  visualAlt: number;
  x: number;
  y: number;
  z: number;
  mercX: number;
  mercY: number;
  mercZ: number;
}

export interface PreparedTrajectory {
  samples: LocalTrajectoryPoint[];
  centerLat: number;
  centerLon: number;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  originMercX: number;
  originMercY: number;
  meterScale: number;
  footprintSpanM: number;
  minVisualAlt: number;
  maxVisualAlt: number;
  hasAltitude: boolean;
  tubeRadiusM: number;
  markerRadiusM: number;
}

// Hide Google Maps commercial POI (`s.t:2`) and transit (`s.t:4`) badges so tilted 3D flight paths remain legible.
export const CLEAN_GOOGLE_STREET_TILES = [
  'https://mt0.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
  'https://mt1.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
  'https://mt2.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
  'https://mt3.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
];

export const GOOGLE_HYBRID_SATELLITE_TILES = [
  'https://mt0.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
  'https://mt1.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
  'https://mt2.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
  'https://mt3.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function extractFallbackGeoCoords(
  rawSamples: TrajectoryInputSample[],
  geoEvidence: Array<{ latitude?: number | null; longitude?: number | null }>,
): Array<{ lat: number; lon: number }> {
  const hasGpsSample = rawSamples.some(
    (s) =>
      Number.isFinite(s.latitude) &&
      Number.isFinite(s.longitude) &&
      !(Math.abs(s.latitude) < 1e-6 && Math.abs(s.longitude) < 1e-6),
  );
  if (hasGpsSample) {
    return [];
  }
  return geoEvidence
    .filter((e) => e.latitude != null && e.longitude != null)
    .map((e) => ({ lat: Number(e.latitude), lon: Number(e.longitude) }))
    .filter(
      (c) =>
        Number.isFinite(c.lat) &&
        Number.isFinite(c.lon) &&
        !(Math.abs(c.lat) < 1e-6 && Math.abs(c.lon) < 1e-6),
    );
}

export function prepareTrajectoryData(
  rawSamples: TrajectoryInputSample[],
  extraCoords: Array<{ lat: number; lon: number }> = [],
): PreparedTrajectory {
  const gpsSamples = rawSamples.filter(
    (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude),
  );

  const allLats = [
    ...gpsSamples.map((p) => p.latitude),
    ...extraCoords.map((c) => c.lat).filter(Number.isFinite),
  ];
  const allLons = [
    ...gpsSamples.map((p) => p.longitude),
    ...extraCoords.map((c) => c.lon).filter(Number.isFinite),
  ];

  const minLat = allLats.length ? Math.min(...allLats) : 21.0918;
  const maxLat = allLats.length ? Math.max(...allLats) : 21.0925;
  const minLon = allLons.length ? Math.min(...allLons) : 105.819;
  const maxLon = allLons.length ? Math.max(...allLons) : 105.8198;
  const centerLat = (minLat + maxLat) / 2;
  const centerLon = (minLon + maxLon) / 2;

  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  const latSpanM = (maxLat - minLat) * 111320;
  const lonSpanM = (maxLon - minLon) * 111320 * cosLat;
  const footprintSpanM = Math.max(latSpanM, lonSpanM, 6);

  const validAlts = gpsSamples
    .map((s) => s.altitude)
    .filter((a): a is number => a != null && Number.isFinite(a))
    .map((a) => Math.max(0, a));
  const hasAltitude = validAlts.length > 0;
  const rawMaxAlt = hasAltitude ? Math.max(...validAlts) : 0;

  // Lift very low-altitude flights gently so 3D climb/descent stays legible without shooting out of frame
  const zScale =
    rawMaxAlt > 0 && rawMaxAlt < 8
      ? clamp((footprintSpanM * 0.34) / rawMaxAlt, 1.0, 1.9)
      : 1.0;

  const tubeRadiusM = clamp(footprintSpanM * 0.0085, 0.09, 1.35);
  const markerRadiusM = tubeRadiusM * 2.2;

  const origin = maplibregl.MercatorCoordinate.fromLngLat([centerLon, centerLat], 0);
  const meterScale = origin.meterInMercatorCoordinateUnits();

  const samples: LocalTrajectoryPoint[] = gpsSamples.map((s) => {
    const visualAlt = s.altitude != null && Number.isFinite(s.altitude)
      ? Math.max(0, s.altitude) * zScale
      : 0;
    const merc = maplibregl.MercatorCoordinate.fromLngLat(
      [s.longitude, s.latitude],
      visualAlt,
    );
    return {
      idx: s.idx,
      latitude: s.latitude,
      longitude: s.longitude,
      rawAlt: s.altitude,
      visualAlt,
      x: (merc.x - origin.x) / meterScale,
      y: (origin.y - merc.y) / meterScale,
      z: merc.z / meterScale,
      mercX: merc.x,
      mercY: merc.y,
      mercZ: merc.z,
    };
  });

  const visualAlts = samples.map((s) => s.visualAlt);
  const minVisualAlt = visualAlts.length ? Math.min(...visualAlts) : 0;
  const maxVisualAlt = visualAlts.length ? Math.max(...visualAlts) : 0;

  return {
    samples,
    centerLat,
    centerLon,
    minLat,
    maxLat,
    minLon,
    maxLon,
    originMercX: origin.x,
    originMercY: origin.y,
    meterScale,
    footprintSpanM,
    minVisualAlt,
    maxVisualAlt,
    hasAltitude,
    tubeRadiusM,
    markerRadiusM,
  };
}

export function build2DGeoJson(
  trajectory: PreparedTrajectory,
  activeIdx: number | null,
) {
  const { samples } = trajectory;

  const lineFeature = {
    type: 'FeatureCollection' as const,
    features:
      samples.length > 1
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'LineString' as const,
                coordinates: samples.map((s) => [s.longitude, s.latitude]),
              },
            },
          ]
        : [],
  };

  const keyPoints = samples.filter(
    (s, i) => i === 0 || i === samples.length - 1 || activeIdx === s.idx,
  );

  const pointsFeature = {
    type: 'FeatureCollection' as const,
    features: keyPoints.map((s) => {
      const isActive = activeIdx === s.idx;
      const isStart = samples[0]?.idx === s.idx;
      return {
        type: 'Feature' as const,
        properties: {
          idx: s.idx,
          color: isActive ? '#f59e0b' : isStart ? '#10b981' : '#f97316',
          radius: isActive ? 7.5 : 6,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [s.longitude, s.latitude],
        },
      };
    }),
  };

  return { lineFeature, pointsFeature };
}

export function filterDense3DPoints(
  points: LocalTrajectoryPoint[],
  minStepMeters: number,
): LocalTrajectoryPoint[] {
  if (points.length <= 2) return points;
  const kept: LocalTrajectoryPoint[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = kept[kept.length - 1]!;
    const cur = points[i]!;
    const d = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    if (d >= minStepMeters) {
      kept.push(cur);
    }
  }
  const last = points[points.length - 1]!;
  const tailPrev = kept[kept.length - 1]!;
  if (
    Math.hypot(last.x - tailPrev.x, last.y - tailPrev.y, last.z - tailPrev.z) >= 0.01
  ) {
    kept.push(last);
  } else if (kept.length === 1) {
    kept.push(last);
  } else {
    kept[kept.length - 1] = last;
  }
  return kept;
}

// Bright daylight sky cyan (#38bdf8) -> azure (#0284c7) -> cobalt (#1d4ed8); avoids green/orange reserved for Start/End.
export function sampleAltitudeColor(t: number, out = new THREE.Color()): THREE.Color {
  const clamped = clamp(t, 0, 1);
  const low = new THREE.Color(0x38bdf8);
  const mid = new THREE.Color(0x0284c7);
  const high = new THREE.Color(0x1d4ed8);
  if (clamped < 0.5) {
    return out.copy(low).lerp(mid, clamped * 2);
  }
  return out.copy(mid).lerp(high, (clamped - 0.5) * 2);
}

export function buildMiteredTubeGeometry(
  points: LocalTrajectoryPoint[],
  radius: number,
  minAlt: number,
  maxAlt: number,
  radialSegments = 10,
): THREE.BufferGeometry | null {
  if (points.length < 2) return null;

  const altSpan = maxAlt - minAlt;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const colorA = new THREE.Color();
  const colorB = new THREE.Color();
  const dir = new THREE.Vector3();
  const uAxis = new THREE.Vector3();
  const vAxis = new THREE.Vector3();

  // Emit smooth independent cylinders + spherical joint balls so sharp climbs/180-deg turns never pinch or twist.
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
    if (dir.lengthSq() < 1e-8) continue;
    dir.normalize();

    const refUp =
      Math.abs(dir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    uAxis.crossVectors(refUp, dir).normalize();
    vAxis.crossVectors(dir, uAxis).normalize();

    const tA = altSpan > 0.15 ? (a.z - minAlt) / altSpan : 0.45;
    const tB = altSpan > 0.15 ? (b.z - minAlt) / altSpan : 0.45;
    sampleAltitudeColor(tA, colorA);
    sampleAltitudeColor(tB, colorB);

    const baseVertex = positions.length / 3;
    const vertsPerRing = radialSegments + 1;

    for (let j = 0; j <= radialSegments; j++) {
      const ang = (j / radialSegments) * Math.PI * 2;
      const nx = uAxis.x * Math.cos(ang) + vAxis.x * Math.sin(ang);
      const ny = uAxis.y * Math.cos(ang) + vAxis.y * Math.sin(ang);
      const nz = uAxis.z * Math.cos(ang) + vAxis.z * Math.sin(ang);

      positions.push(a.x + nx * radius, a.y + ny * radius, a.z + nz * radius);
      normals.push(nx, ny, nz);
      colors.push(colorA.r, colorA.g, colorA.b);

      positions.push(b.x + nx * radius, b.y + ny * radius, b.z + nz * radius);
      normals.push(nx, ny, nz);
      colors.push(colorB.r, colorB.g, colorB.b);
    }

    for (let j = 0; j < radialSegments; j++) {
      const r0a = baseVertex + j * 2;
      const r0b = r0a + 1;
      const r1a = baseVertex + (j + 1) * 2;
      const r1b = r1a + 1;
      indices.push(r0a, r0b, r1a, r0b, r1b, r1a);
    }

    // Add rounded spherical joint ball at interior vertices so consecutive cylinders meet seamlessly
    if (i > 0 && vertsPerRing > 0) {
      const latSteps = 5;
      const lonSteps = Math.max(8, radialSegments);
      const jointBase = positions.length / 3;
      for (let lat = 0; lat <= latSteps; lat++) {
        const theta = (lat / latSteps) * Math.PI;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        for (let lon = 0; lon <= lonSteps; lon++) {
          const phi = (lon / lonSteps) * Math.PI * 2;
          const nx = sinT * Math.cos(phi);
          const ny = sinT * Math.sin(phi);
          const nz = cosT;
          positions.push(a.x + nx * radius, a.y + ny * radius, a.z + nz * radius);
          normals.push(nx, ny, nz);
          colors.push(colorA.r, colorA.g, colorA.b);
        }
      }
      const stride = lonSteps + 1;
      for (let lat = 0; lat < latSteps; lat++) {
        for (let lon = 0; lon < lonSteps; lon++) {
          const p0 = jointBase + lat * stride + lon;
          const p1 = p0 + stride;
          indices.push(p0, p1, p0 + 1, p1, p1 + 1, p0 + 1);
        }
      }
    }
  }

  if (!indices.length) return null;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

export function buildAltitudeCurtainGeometry(
  points: LocalTrajectoryPoint[],
): THREE.BufferGeometry | null {
  if (points.length < 2) return null;
  const positions = new Float32Array((points.length - 1) * 18);
  let cursor = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    // Triangle 1: aTop -> aGround -> bTop
    positions[cursor++] = a.x;
    positions[cursor++] = a.y;
    positions[cursor++] = a.z;
    positions[cursor++] = a.x;
    positions[cursor++] = a.y;
    positions[cursor++] = 0;
    positions[cursor++] = b.x;
    positions[cursor++] = b.y;
    positions[cursor++] = b.z;
    // Triangle 2: bTop -> aGround -> bGround
    positions[cursor++] = b.x;
    positions[cursor++] = b.y;
    positions[cursor++] = b.z;
    positions[cursor++] = a.x;
    positions[cursor++] = a.y;
    positions[cursor++] = 0;
    positions[cursor++] = b.x;
    positions[cursor++] = b.y;
    positions[cursor++] = 0;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geometry;
}

export function buildDropRibsGeometry(
  points: LocalTrajectoryPoint[],
  targetRibCount = 14,
): THREE.BufferGeometry | null {
  if (points.length < 3) return null;
  const cumDist: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    cumDist.push(
      cumDist[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
    );
  }
  const totalDist = cumDist[cumDist.length - 1] ?? 0;
  if (totalDist <= 0.1) return null;

  const spacing = totalDist / (targetRibCount + 1);
  let nextThreshold = spacing;
  const selected: LocalTrajectoryPoint[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    if ((cumDist[i] ?? 0) >= nextThreshold && (points[i]?.z ?? 0) > 0.15) {
      selected.push(points[i]!);
      nextThreshold += spacing;
    }
  }
  if (!selected.length) return null;

  const positions = new Float32Array(selected.length * 6);
  let cursor = 0;
  for (const pt of selected) {
    positions[cursor++] = pt.x;
    positions[cursor++] = pt.y;
    positions[cursor++] = pt.z;
    positions[cursor++] = pt.x;
    positions[cursor++] = pt.y;
    positions[cursor++] = 0.02;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geometry;
}

export function projectMercatorPointToScreen(
  mainMatrix: ArrayLike<number>,
  mercX: number,
  mercY: number,
  mercZ: number,
  canvasWidthCss: number,
  canvasHeightCss: number,
): { x: number; y: number } | null {
  if (canvasWidthCss <= 0 || canvasHeightCss <= 0) return null;
  const cx =
    mainMatrix[0]! * mercX +
    mainMatrix[4]! * mercY +
    mainMatrix[8]! * mercZ +
    mainMatrix[12]!;
  const cy =
    mainMatrix[1]! * mercX +
    mainMatrix[5]! * mercY +
    mainMatrix[9]! * mercZ +
    mainMatrix[13]!;
  const cw =
    mainMatrix[3]! * mercX +
    mainMatrix[7]! * mercY +
    mainMatrix[11]! * mercZ +
    mainMatrix[15]!;
  if (!Number.isFinite(cw) || cw <= 1e-6) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  return {
    x: (ndcX * 0.5 + 0.5) * canvasWidthCss,
    y: (-ndcY * 0.5 + 0.5) * canvasHeightCss,
  };
}

export function pickNearestSampleIdx(
  trajectory: PreparedTrajectory,
  cursorX: number,
  cursorY: number,
  canvasWidthCss: number,
  canvasHeightCss: number,
  is3D: boolean,
  mainMatrix: ArrayLike<number> | null,
  project2D: (lon: number, lat: number) => { x: number; y: number },
  maxDistancePx = 15,
): number | null {
  const { samples } = trajectory;
  if (!samples.length) return null;

  let bestIdx: number | null = null;
  let bestDistSq = maxDistancePx * maxDistancePx;

  for (const s of samples) {
    const pt =
      is3D && mainMatrix
        ? projectMercatorPointToScreen(
            mainMatrix,
            s.mercX,
            s.mercY,
            s.mercZ,
            canvasWidthCss,
            canvasHeightCss,
          )
        : project2D(s.longitude, s.latitude);
    if (!pt) continue;
    const dx = pt.x - cursorX;
    const dy = pt.y - cursorY;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      bestIdx = s.idx;
    }
  }
  return bestIdx;
}

export interface TrajectoryThreeController {
  layer: maplibregl.CustomLayerInterface;
  setVisible: (visible: boolean) => void;
  updateData: (trajectory: PreparedTrajectory, activeIdx: number | null) => void;
  updateActiveIdx: (activeIdx: number | null) => void;
  getLatestMainMatrix: () => Float64Array | null;
  dispose: () => void;
}

function disposeGroupChildren(group: THREE.Group) {
  for (const child of [...group.children]) {
    group.remove(child);
    if (child instanceof THREE.Group) {
      disposeGroupChildren(child);
      continue;
    }
    const meshOrLine = child as THREE.Mesh | THREE.Line | THREE.LineSegments;
    meshOrLine.geometry?.dispose();
    const mat = meshOrLine.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else {
      mat?.dispose();
    }
  }
}

function buildPinEndpoint(
  point: LocalTrajectoryPoint,
  colorHex: number,
  emissiveHex: number,
  sphereRadius: number,
  ringInnerScale: number,
  ringOuterScale: number,
): THREE.Group {
  const group = new THREE.Group();

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(sphereRadius, 22, 16),
    new THREE.MeshLambertMaterial({
      color: colorHex,
      emissive: emissiveHex,
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  sphere.position.set(point.x, point.y, Math.max(0.05, point.z));
  sphere.frustumCulled = false;
  group.add(sphere);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(
      sphereRadius * ringInnerScale,
      sphereRadius * ringOuterScale,
      28,
    ),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  ring.position.set(point.x, point.y, 0.03);
  ring.frustumCulled = false;
  group.add(ring);

  if (point.z > 0.08) {
    const stemGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(point.x, point.y, point.z),
      new THREE.Vector3(point.x, point.y, 0.03),
    ]);
    const stem = new THREE.Line(
      stemGeo,
      new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.85,
      }),
    );
    stem.frustumCulled = false;
    group.add(stem);
  }

  return group;
}

export function createTrajectoryThreeController(
  initialTrajectory: PreparedTrajectory,
  initialActiveIdx: number | null,
  initialVisible: boolean,
): TrajectoryThreeController {
  let mapRef: maplibregl.Map | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.Camera | null = null;
  let pathGroup: THREE.Group | null = null;
  let activeSphere: THREE.Mesh | null = null;
  let activeRing: THREE.Mesh | null = null;
  let activeStem: THREE.Line | null = null;

  let currentTrajectory = initialTrajectory;
  let currentActiveIdx = initialActiveIdx;
  let isVisible = initialVisible;
  let latestMainMatrix: Float64Array | null = null;

  const modelMatrix = new THREE.Matrix4();
  const projMatrix = new THREE.Matrix4();
  const scaleMatrix = new THREE.Matrix4();

  const applyActiveMarker = () => {
    if (!activeSphere || !activeRing || !activeStem) return;
    const match =
      currentActiveIdx == null
        ? null
        : currentTrajectory.samples.find((s) => s.idx === currentActiveIdx) ?? null;

    if (!match) {
      activeSphere.visible = false;
      activeRing.visible = false;
      activeStem.visible = false;
      return;
    }

    const r = currentTrajectory.markerRadiusM * 1.25;
    activeSphere.position.set(match.x, match.y, Math.max(0.05, match.z));
    activeSphere.scale.setScalar(r);
    activeSphere.visible = true;

    activeRing.position.set(match.x, match.y, 0.04);
    activeRing.scale.setScalar(r * 1.5);
    activeRing.visible = true;

    const posAttr = activeStem.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, match.x, match.y, Math.max(0.05, match.z));
    posAttr.setXYZ(1, match.x, match.y, 0.04);
    posAttr.needsUpdate = true;
    activeStem.visible = match.z > 0.08;
  };

  const rebuildPathMeshes = () => {
    if (!pathGroup) return;
    disposeGroupChildren(pathGroup);

    const { samples, tubeRadiusM, markerRadiusM, minVisualAlt, maxVisualAlt } =
      currentTrajectory;
    if (!samples.length) {
      applyActiveMarker();
      return;
    }

    const filtered = filterDense3DPoints(samples, Math.max(0.06, tubeRadiusM * 0.55));

    // 1. Translucent altitude curtain linking elevated path cleanly to ground track
    const curtainGeo = buildAltitudeCurtainGeometry(filtered);
    if (curtainGeo) {
      const curtain = new THREE.Mesh(
        curtainGeo,
        new THREE.MeshBasicMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0.13,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      curtain.frustumCulled = false;
      curtain.renderOrder = 1;
      pathGroup.add(curtain);
    }

    // 2. Sparse vertical height-reference ribs
    const ribsGeo = buildDropRibsGeometry(filtered, 14);
    if (ribsGeo) {
      const ribs = new THREE.LineSegments(
        ribsGeo,
        new THREE.LineBasicMaterial({
          color: 0x0284c7,
          transparent: true,
          opacity: 0.32,
        }),
      );
      ribs.frustumCulled = false;
      ribs.renderOrder = 2;
      pathGroup.add(ribs);
    }

    // 3. Smooth continuous altitude-colored 3D flight tube
    const tubeGeo = buildMiteredTubeGeometry(
      filtered,
      tubeRadiusM,
      minVisualAlt,
      maxVisualAlt,
      10,
    );
    if (tubeGeo) {
      const tube = new THREE.Mesh(
        tubeGeo,
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
        }),
      );
      tube.frustumCulled = false;
      tube.renderOrder = 3;
      pathGroup.add(tube);
    }

    // 4. Dedicated Start (#10b981) and End (#f97316) 3D pin markers
    const startPt = samples[0]!;
    const endPt = samples[samples.length - 1]!;
    const startGroup = buildPinEndpoint(startPt, 0x10b981, 0x059669, markerRadiusM, 0.55, 1.25);
    pathGroup.add(startGroup);

    if (samples.length > 1) {
      const closeIn3D =
        Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y, endPt.z - startPt.z) <
        markerRadiusM * 2.2;
      const endGroup = buildPinEndpoint(
        endPt,
        0xf97316,
        0xea580c,
        markerRadiusM,
        closeIn3D ? 1.4 : 0.55,
        closeIn3D ? 1.95 : 1.25,
      );
      pathGroup.add(endGroup);
    }

    applyActiveMarker();
  };

  const cleanupResources = () => {
    if (pathGroup) {
      disposeGroupChildren(pathGroup);
    }
    activeSphere?.geometry.dispose();
    (activeSphere?.material as THREE.Material | undefined)?.dispose();
    activeRing?.geometry.dispose();
    (activeRing?.material as THREE.Material | undefined)?.dispose();
    activeStem?.geometry.dispose();
    (activeStem?.material as THREE.Material | undefined)?.dispose();
    renderer?.dispose();
    renderer = null;
    scene = null;
    camera = null;
    pathGroup = null;
    activeSphere = null;
    activeRing = null;
    activeStem = null;
    mapRef = null;
  };

  const layer: maplibregl.CustomLayerInterface = {
    id: 'flight-3d-custom',
    type: 'custom',
    renderingMode: '3d',

    onAdd(map, gl) {
      mapRef = map;
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.35);
      // Key light from camera's South-West side so path tubes and Start/End spheres stay bright and legible
      const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.95);
      dirLight1.position.set(-1.2, -1.6, 2.2);
      const dirLight2 = new THREE.DirectionalLight(0xe0f2fe, 0.55);
      dirLight2.position.set(1.4, 1.0, 1.4);
      scene.add(hemiLight, dirLight1, dirLight2);

      pathGroup = new THREE.Group();
      scene.add(pathGroup);

      // Pre-allocated unit geometries scaled dynamically on hover without rebuilding
      activeSphere = new THREE.Mesh(
        new THREE.SphereGeometry(1, 22, 16),
        new THREE.MeshLambertMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.4,
          side: THREE.DoubleSide,
        }),
      );
      activeSphere.frustumCulled = false;
      activeSphere.visible = false;

      activeRing = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 1.0, 28),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
        }),
      );
      activeRing.frustumCulled = false;
      activeRing.visible = false;

      const stemGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, 0),
      ]);
      activeStem = new THREE.Line(
        stemGeo,
        new THREE.LineBasicMaterial({ color: 0xf59e0b }),
      );
      activeStem.frustumCulled = false;
      activeStem.visible = false;

      scene.add(activeSphere, activeRing, activeStem);

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;

      rebuildPathMeshes();
    },

    render(gl, options) {
      latestMainMatrix = Float64Array.from(options.defaultProjectionData.mainMatrix);
      if (!isVisible || !renderer || !scene || !camera) return;

      const s = currentTrajectory.meterScale;
      modelMatrix.makeTranslation(
        currentTrajectory.originMercX,
        currentTrajectory.originMercY,
        0,
      );
      scaleMatrix.makeScale(s, -s, s);
      modelMatrix.multiply(scaleMatrix);

      projMatrix.fromArray(options.defaultProjectionData.mainMatrix);
      camera.projectionMatrix.multiplyMatrices(projMatrix, modelMatrix);

      renderer.resetState();
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.render(scene, camera);
    },

    onRemove() {
      cleanupResources();
    },
  };

  return {
    layer,
    setVisible(visible: boolean) {
      isVisible = visible;
      mapRef?.triggerRepaint();
    },
    updateData(trajectory: PreparedTrajectory, activeIdx: number | null) {
      currentTrajectory = trajectory;
      currentActiveIdx = activeIdx;
      rebuildPathMeshes();
      mapRef?.triggerRepaint();
    },
    updateActiveIdx(activeIdx: number | null) {
      if (currentActiveIdx === activeIdx) return;
      currentActiveIdx = activeIdx;
      applyActiveMarker();
      mapRef?.triggerRepaint();
    },
    getLatestMainMatrix() {
      return latestMainMatrix;
    },
    dispose() {
      cleanupResources();
    },
  };
}
