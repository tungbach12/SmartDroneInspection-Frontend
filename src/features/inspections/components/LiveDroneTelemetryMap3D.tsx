import AddIcon from '@mui/icons-material/Add';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import GpsFixedRoundedIcon from '@mui/icons-material/GpsFixedRounded';
import LayersIcon from '@mui/icons-material/Layers';
import MyLocationRoundedIcon from '@mui/icons-material/MyLocationRounded';
import RemoveIcon from '@mui/icons-material/Remove';
import VolumeOffOutlinedIcon from '@mui/icons-material/VolumeOffOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import { Box, Button, ButtonGroup, IconButton, Tooltip, Typography } from '@mui/material';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  build2DGeoJson,
  CLEAN_GOOGLE_STREET_TILES,
  createTrajectoryThreeController,
  GOOGLE_HYBRID_SATELLITE_TILES,
  prepareTrajectoryData,
  projectMercatorPointToScreen,
  type TrajectoryThreeController,
} from '@/features/reports/components/flightTrajectory3d';
import {
  resolveZonePolygon,
  VIETNAM_AIRSPACE_ZONES,
} from '@/shared/airspace/airspaceZones';
import { BqpAirspaceLegend, type AirspaceLegendItem } from '@/shared/airspace/BqpAirspaceLegend';
import {
  ensureCambayTilesForPoint,
  getCachedCambayFeaturesNearPoint,
} from '@/shared/airspace/cambayTilesClient';
import type { SlippyMapTileStyle } from '@/shared/airspace/webMercator';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { SmartDroneHubFlightTracePoint } from '../api/smartDroneHubApi';
import { DroneTelemetryMarker } from './DroneTelemetryMarker';

if (typeof window !== 'undefined' && !import.meta.env.VITEST) {
  maplibregl.setWorkerUrl(workerUrl);
}

const WEBGL_SUPPORTED =
  typeof window !== 'undefined' &&
  typeof window.WebGLRenderingContext !== 'undefined' &&
  !import.meta.env.VITEST;

const DEFAULT_PITCH = 54;
const DEFAULT_BEARING = -20;

function closeRingLonLat(points: Array<{ lat: number; lon: number }>): Array<[number, number]> {
  const coords = points.map((p): [number, number] => [p.lon, p.lat]);
  if (coords.length >= 3) {
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    if (first[0] !== last[0] || first[1] !== last[1]) {
      coords.push([first[0], first[1]]);
    }
  }
  return coords;
}

function buildCircleFeatureCollection(
  lat: number | null,
  lon: number | null,
  radiusMeters: number,
  showHalo: boolean,
) {
  if (!showHalo || lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLat = radiusMeters / 111_320;
  const dLon = radiusMeters / (111_320 * cosLat);
  const ring: Array<[number, number]> = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const theta = (2 * Math.PI * i) / steps;
    ring.push([lon + dLon * Math.cos(theta), lat + dLat * Math.sin(theta)]);
  }
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Polygon' as const, coordinates: [ring] },
      },
    ],
  };
}

function buildAirspaceGeoJson(centerLat: number, centerLon: number) {
  const features: Array<{
    type: 'Feature';
    properties: { zoneType: 'NO_FLY_ZONE' | 'RESTRICTED_ZONE' };
    geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  }> = [];

  for (const zone of VIETNAM_AIRSPACE_ZONES) {
    const poly = resolveZonePolygon(zone).map((p) => ({ lat: p.latitude, lon: p.longitude }));
    const ring = closeRingLonLat(poly);
    if (ring.length >= 4) {
      features.push({
        type: 'Feature',
        properties: { zoneType: zone.zoneType === 'NO_FLY_ZONE' ? 'NO_FLY_ZONE' : 'RESTRICTED_ZONE' },
        geometry: { type: 'Polygon', coordinates: [ring] },
      });
    }
  }

  const bqpFeatures = getCachedCambayFeaturesNearPoint(centerLat, centerLon, 10_000);
  for (const feat of bqpFeatures) {
    const coords = feat.rings
      .map(closeRingLonLat)
      .filter((ring) => ring.length >= 4);
    if (coords.length > 0) {
      features.push({
        type: 'Feature',
        properties: { zoneType: feat.zoneType === 'NO_FLY_ZONE' ? 'NO_FLY_ZONE' : 'RESTRICTED_ZONE' },
        geometry: { type: 'Polygon', coordinates: coords },
      });
    }
  }

  return { type: 'FeatureCollection' as const, features };
}

function buildAssetGeoJson(
  boundaryLatLon: Array<{ lat: number; lon: number }>,
  assetPos: { lat: number; lon: number } | null,
) {
  const polyFeatures =
    boundaryLatLon.length >= 3
      ? [
          {
            type: 'Feature' as const,
            properties: {},
            geometry: {
              type: 'Polygon' as const,
              coordinates: [closeRingLonLat(boundaryLatLon)],
            },
          },
        ]
      : [];
  const pointFeatures = assetPos
    ? [
        {
          type: 'Feature' as const,
          properties: {},
          geometry: {
            type: 'Point' as const,
            coordinates: [assetPos.lon, assetPos.lat],
          },
        },
      ]
    : [];

  return {
    polygons: { type: 'FeatureCollection' as const, features: polyFeatures },
    points: { type: 'FeatureCollection' as const, features: pointFeatures },
  };
}

export interface LiveDroneTelemetryMap3DProps {
  latitude: number | null;
  longitude: number | null;
  headingDeg?: number | null | undefined;
  altitudeMeters?: number | null | undefined;
  groundSpeedMps?: number | null | undefined;
  validTracePoints: SmartDroneHubFlightTracePoint[];
  boundaryLatLon: Array<{ lat: number; lon: number }>;
  assetPoint: { lat: number; lon: number } | null;
  activeCenter: { lat: number; lon: number };
  zoom: number;
  onZoomChange: (zoom: number) => void;
  tileStyle: SlippyMapTileStyle;
  onTileStyleChange: (style: SlippyMapTileStyle) => void;
  followDrone: boolean;
  onFollowChange: (follow: boolean) => void;
  proximityBufferMeters: number;
  geofenceSeverity: 'NO_FLY_BREACH' | 'PROXIMITY_50M' | 'NONE';
  geofenceMuted: boolean;
  showMuteControl: boolean;
  onToggleGeofenceMute?: (() => void) | undefined;
  onExit3D: () => void;
  geofenceBannerNode: ReactNode;
  legendItems: AirspaceLegendItem[];
  legendBorderTone: 'error' | 'warning' | 'none';
}

/** Interactive 3D MapLibre + Three.js view of live drone telemetry, altitude path, and BQP airspace. */
export default function LiveDroneTelemetryMap3D({
  latitude,
  longitude,
  headingDeg,
  altitudeMeters,
  groundSpeedMps,
  validTracePoints,
  boundaryLatLon,
  assetPoint,
  activeCenter,
  zoom,
  onZoomChange,
  tileStyle,
  onTileStyleChange,
  followDrone,
  onFollowChange,
  proximityBufferMeters,
  geofenceSeverity,
  geofenceMuted,
  showMuteControl,
  onToggleGeofenceMute,
  onExit3D,
  geofenceBannerNode,
  legendItems,
  legendBorderTone,
}: LiveDroneTelemetryMap3DProps) {
  const { locale, t } = useLocale();
  const isVi = locale === 'vi';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const threeControllerRef = useRef<TrajectoryThreeController | null>(null);
  const uavOverlayRef = useRef<HTMLDivElement | null>(null);
  const uavHeadingBoxRef = useRef<HTMLDivElement | null>(null);
  const lastBqpFetchRef = useRef<{ lat: number; lon: number } | null>(null);
  const [bqpTick, setBqpTick] = useState(0);

  const hasDronePosition =
    latitude != null &&
    longitude != null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const trajectorySamples = useMemo(
    () =>
      validTracePoints.map((pt, idx) => ({
        idx,
        latitude: pt.latitude,
        longitude: pt.longitude,
        altitude: pt.altitudeMeters ?? null,
      })),
    [validTracePoints],
  );

  const trajectory = useMemo(() => {
    const extraCoords = [
      ...boundaryLatLon,
      ...(assetPoint ? [assetPoint] : []),
      ...(hasDronePosition && latitude != null && longitude != null
        ? [{ lat: latitude, lon: longitude }]
        : []),
    ];
    const prepared = prepareTrajectoryData(trajectorySamples, extraCoords);
    const sleekTubeRadius = Math.min(prepared.tubeRadiusM, 0.42);
    return {
      ...prepared,
      tubeRadiusM: sleekTubeRadius,
      markerRadiusM: Math.min(prepared.markerRadiusM, 0.72),
    };
  }, [assetPoint, boundaryLatLon, hasDronePosition, latitude, longitude, trajectorySamples]);

  const geo2D = useMemo(() => build2DGeoJson(trajectory, null), [trajectory]);
  const airspaceGeo = useMemo(
    () => buildAirspaceGeoJson(activeCenter.lat, activeCenter.lon),
    // bqpTick refreshes GeoJSON once async PMTiles finish decoding
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCenter.lat, activeCenter.lon, bqpTick],
  );
  const assetGeo = useMemo(
    () => buildAssetGeoJson(boundaryLatLon, assetPoint),
    [assetPoint, boundaryLatLon],
  );
  const haloGeo = useMemo(
    () =>
      buildCircleFeatureCollection(
        latitude,
        longitude,
        proximityBufferMeters,
        geofenceSeverity !== 'NONE',
      ),
    [geofenceSeverity, latitude, longitude, proximityBufferMeters],
  );

  const latestUavSample = trajectory.samples.length
    ? trajectory.samples[trajectory.samples.length - 1]!
    : null;
  const latestUavRef = useRef(latestUavSample);
  const headingRef = useRef(headingDeg ?? 0);
  const trajectoryRef = useRef(trajectory);
  const geo2DRef = useRef(geo2D);
  const airspaceGeoRef = useRef(airspaceGeo);
  const assetGeoRef = useRef(assetGeo);
  const haloGeoRef = useRef(haloGeo);
  latestUavRef.current = latestUavSample;
  headingRef.current = typeof headingDeg === 'number' && Number.isFinite(headingDeg) ? headingDeg : 0;
  trajectoryRef.current = trajectory;
  geo2DRef.current = geo2D;
  airspaceGeoRef.current = airspaceGeo;
  assetGeoRef.current = assetGeo;
  haloGeoRef.current = haloGeo;

  const onZoomChangeRef = useRef(onZoomChange);
  const onFollowChangeRef = useRef(onFollowChange);
  onZoomChangeRef.current = onZoomChange;
  onFollowChangeRef.current = onFollowChange;

  const ensureAirspaceAround = useCallback((lat: number, lon: number) => {
    const prev = lastBqpFetchRef.current;
    if (prev && Math.hypot(lat - prev.lat, lon - prev.lon) < 0.02) {
      return;
    }
    lastBqpFetchRef.current = { lat, lon };
    void ensureCambayTilesForPoint(lat, lon, 10_000).then(() => {
      setBqpTick((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    ensureAirspaceAround(activeCenter.lat, activeCenter.lon);
  }, [activeCenter.lat, activeCenter.lon, ensureAirspaceAround]);

  const syncUavScreenPosition = useCallback(() => {
    const overlayEl = uavOverlayRef.current;
    const map = mapRef.current;
    const controller = threeControllerRef.current;
    const uav = latestUavRef.current;
    if (!overlayEl || !map || !uav) {
      if (overlayEl) overlayEl.style.opacity = '0';
      return;
    }

    const container = map.getContainer();
    const matrix = controller?.getLatestMainMatrix() ?? null;
    const screenPt =
      matrix != null
        ? projectMercatorPointToScreen(
            matrix,
            uav.mercX,
            uav.mercY,
            uav.mercZ,
            container.clientWidth,
            container.clientHeight,
          )
        : map.project([uav.longitude, uav.latitude]);

    if (!screenPt) {
      overlayEl.style.opacity = '0';
      return;
    }

    overlayEl.style.opacity = '1';
    overlayEl.style.transform = `translate3d(${screenPt.x}px, ${screenPt.y}px, 0) translate(-50%, -50%)`;

    if (uavHeadingBoxRef.current) {
      const relativeHeading = headingRef.current - map.getBearing();
      uavHeadingBoxRef.current.style.transform = `rotate(${relativeHeading}deg)`;
    }
  }, []);

  useEffect(() => {
    if (!containerRef.current || !WEBGL_SUPPORTED) return;

    const isSat = tileStyle === 'satellite_hybrid';
    const controller = createTrajectoryThreeController(trajectory, null, true);
    threeControllerRef.current = controller;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          'google-street': {
            type: 'raster',
            tiles: CLEAN_GOOGLE_STREET_TILES,
            tileSize: 256,
            maxzoom: 20,
          },
          'google-satellite': {
            type: 'raster',
            tiles: GOOGLE_HYBRID_SATELLITE_TILES,
            tileSize: 256,
            maxzoom: 20,
          },
          'bqp-airspace': { type: 'geojson', data: airspaceGeo },
          'asset-polygons': { type: 'geojson', data: assetGeo.polygons },
          'asset-points': { type: 'geojson', data: assetGeo.points },
          'drone-halo': { type: 'geojson', data: haloGeo },
          'trajectory-line': { type: 'geojson', data: geo2D.lineFeature },
        },
        layers: [
          {
            id: 'street-layer',
            type: 'raster',
            source: 'google-street',
            layout: { visibility: isSat ? 'none' : 'visible' },
          },
          {
            id: 'satellite-layer',
            type: 'raster',
            source: 'google-satellite',
            layout: { visibility: isSat ? 'visible' : 'none' },
          },
          {
            id: 'bqp-airspace-fill',
            type: 'fill',
            source: 'bqp-airspace',
            paint: {
              'fill-color': [
                'match',
                ['get', 'zoneType'],
                'NO_FLY_ZONE',
                '#dc2626',
                '#d97706',
              ],
              'fill-opacity': [
                'match',
                ['get', 'zoneType'],
                'NO_FLY_ZONE',
                0.22,
                0.15,
              ],
            },
          },
          {
            id: 'bqp-airspace-line',
            type: 'line',
            source: 'bqp-airspace',
            paint: {
              'line-color': [
                'match',
                ['get', 'zoneType'],
                'NO_FLY_ZONE',
                '#dc2626',
                '#d97706',
              ],
              'line-width': 1.5,
              'line-opacity': 0.85,
            },
          },
          {
            id: 'asset-extrusion',
            type: 'fill-extrusion',
            source: 'asset-polygons',
            paint: {
              'fill-extrusion-color': '#38bdf8',
              'fill-extrusion-height': 10,
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.24,
            },
          },
          {
            id: 'asset-outline',
            type: 'line',
            source: 'asset-polygons',
            paint: {
              'line-color': '#38bdf8',
              'line-width': 2,
              'line-dasharray': [3, 2],
            },
          },
          {
            id: 'asset-marker',
            type: 'circle',
            source: 'asset-points',
            paint: {
              'circle-radius': 6.5,
              'circle-color': '#a855f7',
              'circle-stroke-width': 2,
              'circle-stroke-color': '#ffffff',
            },
          },
          {
            id: 'drone-halo-fill',
            type: 'fill',
            source: 'drone-halo',
            paint: {
              'fill-color': geofenceSeverity === 'NO_FLY_BREACH' ? '#ef4444' : '#f59e0b',
              'fill-opacity': 0.16,
            },
          },
          {
            id: 'drone-halo-line',
            type: 'line',
            source: 'drone-halo',
            paint: {
              'line-color': geofenceSeverity === 'NO_FLY_BREACH' ? '#ef4444' : '#f59e0b',
              'line-width': 2,
            },
          },
          {
            id: 'ground-track-casing',
            type: 'line',
            source: 'trajectory-line',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#ffffff',
              'line-width': 3,
              'line-opacity': 0.35,
            },
          },
          {
            id: 'ground-track-core',
            type: 'line',
            source: 'trajectory-line',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#0284c7',
              'line-width': 1.8,
              'line-opacity': 0.65,
            },
          },
        ],
      },
      center: [activeCenter.lon, activeCenter.lat],
      zoom: Math.min(zoom, 16.5),
      pitch: DEFAULT_PITCH,
      bearing: DEFAULT_BEARING,
      maxPitch: 78,
      attributionControl: false,
    });

    map.on('load', () => {
      if (!map.getLayer(controller.layer.id)) {
        map.addLayer(controller.layer);
      }
      styleReadyRef.current = true;
      (map.getSource('bqp-airspace') as maplibregl.GeoJSONSource | undefined)?.setData(
        airspaceGeoRef.current,
      );
      (map.getSource('asset-polygons') as maplibregl.GeoJSONSource | undefined)?.setData(
        assetGeoRef.current.polygons,
      );
      (map.getSource('asset-points') as maplibregl.GeoJSONSource | undefined)?.setData(
        assetGeoRef.current.points,
      );
      (map.getSource('drone-halo') as maplibregl.GeoJSONSource | undefined)?.setData(
        haloGeoRef.current,
      );
      (map.getSource('trajectory-line') as maplibregl.GeoJSONSource | undefined)?.setData(
        geo2DRef.current.lineFeature,
      );
      controller.updateData(trajectoryRef.current, null);
      map.easeTo({
        center: [activeCenter.lon, activeCenter.lat],
        padding: { top: 88, bottom: 20, left: 0, right: 0 },
        duration: 0,
      });
      syncUavScreenPosition();
    });

    map.on('render', syncUavScreenPosition);

    map.on('dragstart', (e) => {
      if (e.originalEvent) {
        onFollowChangeRef.current(false);
      }
    });

    map.on('zoomend', () => {
      onZoomChangeRef.current(Math.round(map.getZoom()));
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      ensureAirspaceAround(c.lat, c.lng);
    });

    mapRef.current = map;

    return () => {
      styleReadyRef.current = false;
      controller.dispose();
      threeControllerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Single MapLibre lifecycle mounted while 3D mode is active; updates flow via sources/camera effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    (map.getSource('trajectory-line') as maplibregl.GeoJSONSource | undefined)?.setData(
      geo2D.lineFeature,
    );
    threeControllerRef.current?.updateData(trajectory, null);
    syncUavScreenPosition();
  }, [geo2D.lineFeature, syncUavScreenPosition, trajectory]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    (map.getSource('bqp-airspace') as maplibregl.GeoJSONSource | undefined)?.setData(airspaceGeo);
  }, [airspaceGeo]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    (map.getSource('asset-polygons') as maplibregl.GeoJSONSource | undefined)?.setData(
      assetGeo.polygons,
    );
    (map.getSource('asset-points') as maplibregl.GeoJSONSource | undefined)?.setData(
      assetGeo.points,
    );
  }, [assetGeo]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    (map.getSource('drone-halo') as maplibregl.GeoJSONSource | undefined)?.setData(haloGeo);
    const color = geofenceSeverity === 'NO_FLY_BREACH' ? '#ef4444' : '#f59e0b';
    if (map.getLayer('drone-halo-fill')) {
      map.setPaintProperty('drone-halo-fill', 'fill-color', color);
    }
    if (map.getLayer('drone-halo-line')) {
      map.setPaintProperty('drone-halo-line', 'line-color', color);
    }
  }, [geofenceSeverity, haloGeo]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const isSat = tileStyle === 'satellite_hybrid';
    if (map.getLayer('street-layer')) {
      map.setLayoutProperty('street-layer', 'visibility', isSat ? 'none' : 'visible');
    }
    if (map.getLayer('satellite-layer')) {
      map.setLayoutProperty('satellite-layer', 'visibility', isSat ? 'visible' : 'none');
    }
  }, [tileStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !followDrone || !hasDronePosition || latitude == null || longitude == null) {
      return;
    }
    map.easeTo({
      center: [longitude, latitude],
      padding: { top: 88, bottom: 20, left: 0, right: 0 },
      duration: 350,
    });
  }, [followDrone, hasDronePosition, latitude, longitude]);

  const droneAccent =
    geofenceSeverity === 'NO_FLY_BREACH'
      ? '#dc2626'
      : geofenceSeverity === 'PROXIMITY_50M'
        ? '#d97706'
        : '#3758F9';
  const droneGlow =
    geofenceSeverity === 'NO_FLY_BREACH'
      ? 'rgba(220, 38, 38, 0.28)'
      : geofenceSeverity === 'PROXIMITY_50M'
        ? 'rgba(217, 119, 6, 0.28)'
        : 'rgba(55, 88, 249, 0.22)';
  const alertInkColor = geofenceSeverity === 'NO_FLY_BREACH' ? '#dc2626' : '#d97706';
  const followLabel = followDrone
    ? isVi
      ? 'Đang bám'
      : 'Following'
    : isVi
      ? 'Về UAV'
      : 'Recenter';

  return (
    <Box
      data-testid="live-drone-telemetry-map-3d"
      sx={{
        position: 'relative',
        height: 480,
        overflow: 'hidden',
        bgcolor: '#0f172a',
      }}
    >
      {WEBGL_SUPPORTED ? (
        <Box
          ref={containerRef}
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            '& .maplibregl-canvas:focus': { outline: 'none' },
          }}
        />
      ) : (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            color: 'rgba(248, 250, 252, 0.72)',
            px: 2,
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            {isVi ? 'Bản đồ 3D cần WebGL' : '3D map requires WebGL'}
          </Typography>
        </Box>
      )}

      {hasDronePosition && (
        <Box
          ref={uavOverlayRef}
          data-testid="live-drone-marker-3d"
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 4,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            opacity: WEBGL_SUPPORTED ? 0 : 1,
            transform: WEBGL_SUPPORTED
              ? 'translate3d(-9999px, -9999px, 0)'
              : 'translate3d(50%, 50%, 0) translate(-50%, -50%)',
          }}
        >
          <Box
            ref={uavHeadingBoxRef}
            sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}
          >
            <DroneTelemetryMarker
              altitudeMeters={altitudeMeters}
              groundSpeedMps={groundSpeedMps}
              headingDeg={0}
              droneAccent={droneAccent}
              droneGlow={droneGlow}
              hasGeofenceAlert={geofenceSeverity !== 'NONE'}
            />
          </Box>
        </Box>
      )}

      {geofenceBannerNode && (
        <Box
          sx={{
            position: 'absolute',
            top: 10,
            left: 10,
            zIndex: 5,
            maxWidth: 'calc(100% - 170px)',
          }}
        >
          {geofenceBannerNode}
        </Box>
      )}

      <Box
        sx={{
          position: 'absolute',
          top: 10,
          right: 10,
          zIndex: 5,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 0.75,
        }}
      >
        <ButtonGroup
          size="small"
          variant="contained"
          sx={{
            bgcolor: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            borderRadius: '8px',
            overflow: 'hidden',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
            '& .MuiButton-root': {
              textTransform: 'none',
              fontSize: '0.72rem',
              fontWeight: 700,
              px: 1,
              py: 0.35,
              height: 30,
              minWidth: 'auto',
              borderRadius: 0,
              boxShadow: 'none',
              borderColor: 'rgba(15, 23, 42, 0.10)',
            },
          }}
        >
          {[
            { value: 'satellite_hybrid' as const, label: isVi ? 'Vệ tinh' : 'Satellite' },
            { value: 'roadmap' as const, label: isVi ? 'Bản đồ' : 'Map' },
          ].map((opt) => (
            <Button
              key={opt.value}
              onClick={() => onTileStyleChange(opt.value)}
              startIcon={opt.value === 'roadmap' ? undefined : <LayersIcon sx={{ fontSize: 13 }} />}
              sx={{
                bgcolor: tileStyle === opt.value ? 'primary.main' : 'transparent',
                color: tileStyle === opt.value ? '#ffffff' : '#18181b',
                '&:hover': {
                  bgcolor: tileStyle === opt.value ? 'primary.dark' : 'rgba(15, 23, 42, 0.06)',
                },
              }}
            >
              {opt.label}
            </Button>
          ))}
        </ButtonGroup>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            width: 34,
            overflow: 'hidden',
            bgcolor: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(8px)',
            borderRadius: '8px',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
          }}
        >
          <Tooltip title={t('Zoom in')} placement="left">
            <IconButton
              size="small"
              aria-label="Zoom in"
              onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
              sx={{
                width: 34,
                height: 32,
                borderRadius: 0,
                color: '#18181b',
                '& .MuiSvgIcon-root': { color: '#18181b' },
              }}
            >
              <AddIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Box sx={{ height: '1px', bgcolor: 'rgba(15, 23, 42, 0.10)' }} />
          <Tooltip title={t('Zoom out')} placement="left">
            <IconButton
              size="small"
              aria-label="Zoom out"
              onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
              sx={{
                width: 34,
                height: 32,
                borderRadius: 0,
                color: '#18181b',
                '& .MuiSvgIcon-root': { color: '#18181b' },
              }}
            >
              <RemoveIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Box sx={{ height: '1px', bgcolor: 'rgba(15, 23, 42, 0.10)' }} />
          <Tooltip title={isVi ? 'Đặt lại góc nhìn 3D' : 'Reset 3D angle'} placement="left">
            <IconButton
              size="small"
              aria-label={isVi ? 'Đặt lại góc nhìn 3D' : 'Reset 3D angle'}
              onClick={() =>
                mapRef.current?.easeTo({
                  pitch: DEFAULT_PITCH,
                  bearing: DEFAULT_BEARING,
                  duration: 320,
                })
              }
              sx={{
                width: 34,
                height: 32,
                borderRadius: 0,
                color: '#18181b',
                '& .MuiSvgIcon-root': { color: '#18181b' },
              }}
            >
              <ExploreOutlinedIcon sx={{ fontSize: 17 }} />
            </IconButton>
          </Tooltip>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            width: 34,
            overflow: 'hidden',
            borderRadius: '8px',
            bgcolor: 'rgba(255, 255, 255, 0.92)',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            backdropFilter: 'blur(8px)',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
          }}
        >
          <Tooltip title={isVi ? 'Chuyển bản đồ 2D' : 'Switch to 2D map'} placement="left">
            <IconButton
              size="small"
              aria-label={isVi ? 'Chế độ 2D' : '2D View'}
              aria-pressed
              onClick={onExit3D}
              sx={{
                width: 34,
                height: 32,
                borderRadius: 0,
                bgcolor: '#EFF3FF',
                color: '#3758F9',
                fontSize: '0.72rem',
                fontWeight: 800,
                '&:hover': { bgcolor: '#E0E8FF' },
              }}
            >
              3D
            </IconButton>
          </Tooltip>
          <Box sx={{ height: '1px', bgcolor: 'rgba(15, 23, 42, 0.10)' }} />
          <Tooltip title={followLabel} placement="left">
            <IconButton
              size="small"
              aria-label={followLabel}
              aria-pressed={followDrone}
              onClick={() => {
                if (hasDronePosition && latitude != null && longitude != null) {
                  mapRef.current?.easeTo({
                    center: [longitude, latitude],
                    padding: { top: 88, bottom: 20, left: 0, right: 0 },
                    duration: 300,
                  });
                }
                onFollowChange(!followDrone);
              }}
              sx={{
                width: 34,
                height: 32,
                borderRadius: 0,
                bgcolor: followDrone ? '#EFF3FF' : 'transparent',
                color: followDrone ? '#3758F9' : '#18181b',
                '&:hover': { bgcolor: followDrone ? '#E0E8FF' : 'rgba(15, 23, 42, 0.06)' },
              }}
            >
              {followDrone ? (
                <GpsFixedRoundedIcon sx={{ fontSize: 17 }} />
              ) : (
                <MyLocationRoundedIcon sx={{ fontSize: 17 }} />
              )}
            </IconButton>
          </Tooltip>
          {showMuteControl && (
            <>
              <Box sx={{ height: '1px', bgcolor: 'rgba(15, 23, 42, 0.10)' }} />
              <Tooltip title={geofenceMuted ? t('Unmute') : t('Mute')} placement="left">
                <IconButton
                  size="small"
                  aria-label={geofenceMuted ? t('Unmute') : t('Mute')}
                  aria-pressed={geofenceMuted}
                  onClick={onToggleGeofenceMute}
                  sx={{
                    width: 34,
                    height: 32,
                    borderRadius: 0,
                    bgcolor: geofenceMuted
                      ? 'transparent'
                      : geofenceSeverity === 'NO_FLY_BREACH'
                        ? 'rgba(254, 242, 242, 0.85)'
                        : 'rgba(255, 251, 235, 0.85)',
                    color: geofenceMuted ? '#64748b' : alertInkColor,
                  }}
                >
                  {geofenceMuted ? (
                    <VolumeOffOutlinedIcon sx={{ fontSize: 17 }} />
                  ) : (
                    <VolumeUpOutlinedIcon sx={{ fontSize: 17 }} />
                  )}
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      </Box>

      <Box
        sx={{
          position: 'absolute',
          bottom: 10,
          left: 10,
          zIndex: 5,
          maxWidth: 'calc(100% - 140px)',
        }}
      >
        <BqpAirspaceLegend
          showBqpDefaultItems={false}
          darkSurface={false}
          items={legendItems}
          borderTone={legendBorderTone}
        />
      </Box>
    </Box>
  );
}
