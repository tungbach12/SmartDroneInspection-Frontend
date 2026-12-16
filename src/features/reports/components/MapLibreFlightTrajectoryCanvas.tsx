import { useEffect, useMemo, useRef } from 'react';
import { Box, IconButton, Stack, Tooltip } from '@mui/material';
import { alpha } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import MyLocationRounded from '@mui/icons-material/MyLocationRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import RotateRightRounded from '@mui/icons-material/RotateRightRounded';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { EvidenceItem } from '@/features/inspections/api/inspectionApi';
import type { SmartDroneHubFlightTracePoint } from '@/features/inspections/api/smartDroneHubApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  build2DGeoJson,
  CLEAN_GOOGLE_STREET_TILES,
  createTrajectoryThreeController,
  GOOGLE_HYBRID_SATELLITE_TILES,
  pickNearestSampleIdx,
  prepareTrajectoryData,
  type TrajectoryThreeController,
} from './flightTrajectory3d';

maplibregl.setWorkerUrl(workerUrl);

const WEBGL_SUPPORTED =
  typeof window !== 'undefined' &&
  typeof window.WebGLRenderingContext !== 'undefined' &&
  !import.meta.env.VITEST;

function formatElapsedSec(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export interface TrajectoryEnrichedSample extends SmartDroneHubFlightTracePoint {
  idx: number;
  elapsedSec: number | null;
  altitude: number | null;
  speed: number | null;
  battery: number | null;
  mode: string;
}

export interface MapLibreFlightTrajectoryCanvasProps {
  samples: TrajectoryEnrichedSample[];
  geoEvidence: EvidenceItem[];
  height: number;
  isDialog?: boolean;
  viewDimension: '2d' | '3d';
  mapStyle: 'street' | 'satellite';
  activeIdx: number | null;
  onSelectIdx: (idx: number | null) => void;
  onHoverIdx: (idx: number | null) => void;
}

export function MapLibreFlightTrajectoryCanvas({
  samples,
  geoEvidence,
  height,
  isDialog = false,
  viewDimension,
  mapStyle,
  activeIdx,
  onSelectIdx,
  onHoverIdx,
}: MapLibreFlightTrajectoryCanvasProps) {
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const threeControllerRef = useRef<TrajectoryThreeController | null>(null);
  const activeSample =
    activeIdx != null && samples[activeIdx] ? samples[activeIdx] : null;

  const trajectory = useMemo(() => {
    const extraCoords = geoEvidence
      .map((e) => ({ lat: Number(e.latitude), lon: Number(e.longitude) }))
      .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lon));
    return prepareTrajectoryData(samples, extraCoords);
  }, [samples, geoEvidence]);

  const geo2D = useMemo(
    () => build2DGeoJson(trajectory, activeIdx),
    [trajectory, activeIdx],
  );

  // Refs for fresh state inside MapLibre DOM event callbacks without re-binding listeners
  const trajectoryRef = useRef(trajectory);
  const viewDimensionRef = useRef(viewDimension);
  const onSelectIdxRef = useRef(onSelectIdx);
  const onHoverIdxRef = useRef(onHoverIdx);
  trajectoryRef.current = trajectory;
  viewDimensionRef.current = viewDimension;
  onSelectIdxRef.current = onSelectIdx;
  onHoverIdxRef.current = onHoverIdx;

  const fitTrajectoryCamera = (
    map: maplibregl.Map,
    dim: '2d' | '3d',
    duration = 0,
  ) => {
    const traj = trajectoryRef.current;
    const is3D = dim === '3d';
    const altPadDeg = is3D
      ? Math.max(0.000025, (traj.maxVisualAlt || 6) / 220000)
      : 0.00002;
    map.fitBounds(
      [
        [traj.minLon - altPadDeg * 0.65, traj.minLat - altPadDeg * 0.3],
        [traj.maxLon + altPadDeg * 0.65, traj.maxLat + altPadDeg * 1.4],
      ],
      {
        padding: is3D
          ? {
              top: isDialog ? 92 : 52,
              bottom: isDialog ? 36 : 20,
              left: isDialog ? 48 : 22,
              right: isDialog ? 48 : 22,
            }
          : isDialog
            ? 44
            : 24,
        maxZoom: is3D ? (isDialog ? 19.8 : 19.35) : 19.6,
        pitch: is3D ? 44 : 0,
        bearing: is3D ? -25 : 0,
        duration,
      },
    );
  };

  // Initialize single MapLibre GL instance
  useEffect(() => {
    if (!containerRef.current || !WEBGL_SUPPORTED) return;

    const isSat = mapStyle === 'satellite';
    const is3D = viewDimension === '3d';

    const controller = createTrajectoryThreeController(
      trajectory,
      activeIdx,
      is3D,
    );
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
          'trajectory-line': {
            type: 'geojson',
            data: geo2D.lineFeature,
          },
          'trajectory-points': {
            type: 'geojson',
            data: geo2D.pointsFeature,
          },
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
            id: 'ground-track-casing',
            type: 'line',
            source: 'trajectory-line',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#ffffff',
              'line-width': is3D ? 3 : 6.5,
              'line-opacity': is3D ? 0.35 : 0.95,
            },
          },
          {
            id: 'ground-track-core',
            type: 'line',
            source: 'trajectory-line',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': is3D ? '#64748b' : '#2563eb',
              'line-width': is3D ? 1.8 : 3.5,
              'line-opacity': is3D ? 0.5 : 1,
            },
          },
          {
            id: 'ground-waypoints',
            type: 'circle',
            source: 'trajectory-points',
            layout: { visibility: is3D ? 'none' : 'visible' },
            paint: {
              'circle-radius': ['get', 'radius'],
              'circle-color': ['get', 'color'],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#ffffff',
              'circle-opacity': 1,
            },
          },
        ],
      },
      center: [trajectory.centerLon, trajectory.centerLat],
      zoom: 16,
      pitch: is3D ? 44 : 0,
      bearing: is3D ? -25 : 0,
      maxPitch: 75,
      attributionControl: false,
    });

    map.on('load', () => {
      if (!map.getLayer(controller.layer.id)) {
        map.addLayer(controller.layer);
      }
      styleReadyRef.current = true;
      fitTrajectoryCamera(map, viewDimensionRef.current, 0);
    });

    const resolveHitIdx = (point: { x: number; y: number }): number | null => {
      const container = map.getContainer();
      return pickNearestSampleIdx(
        trajectoryRef.current,
        point.x,
        point.y,
        container.clientWidth,
        container.clientHeight,
        viewDimensionRef.current === '3d',
        controller.getLatestMainMatrix(),
        (lon, lat) => map.project([lon, lat]),
        15,
      );
    };

    map.on('mousemove', (e) => {
      if (!styleReadyRef.current) return;
      const idx = resolveHitIdx(e.point);
      if (idx != null) {
        map.getCanvas().style.cursor = 'pointer';
        onHoverIdxRef.current(idx);
      } else {
        map.getCanvas().style.cursor = '';
        onHoverIdxRef.current(null);
      }
    });

    map.on('click', (e) => {
      if (!styleReadyRef.current) return;
      const idx = resolveHitIdx(e.point);
      if (idx != null) {
        onSelectIdxRef.current(idx);
        onHoverIdxRef.current(idx);
      }
    });

    mapRef.current = map;

    return () => {
      styleReadyRef.current = false;
      controller.dispose();
      threeControllerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trajectory.centerLat, trajectory.centerLon, isDialog]);

  // Update 2D GeoJSON + 3D Three.js meshes when samples change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    (map.getSource('trajectory-line') as maplibregl.GeoJSONSource | undefined)?.setData(
      geo2D.lineFeature,
    );
    (map.getSource('trajectory-points') as maplibregl.GeoJSONSource | undefined)?.setData(
      geo2D.pointsFeature,
    );
    threeControllerRef.current?.updateData(trajectory, activeIdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trajectory, geo2D]);

  // Fast hover / selection update without rebuilding 3D tube meshes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    (map.getSource('trajectory-points') as maplibregl.GeoJSONSource | undefined)?.setData(
      geo2D.pointsFeature,
    );
    threeControllerRef.current?.updateActiveIdx(activeIdx);
  }, [activeIdx, geo2D.pointsFeature]);

  // Toggle 2D <-> 3D smoothly on the same single MapLibre instance
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const is3D = viewDimension === '3d';

    threeControllerRef.current?.setVisible(is3D);

    if (map.getLayer('ground-waypoints')) {
      map.setLayoutProperty(
        'ground-waypoints',
        'visibility',
        is3D ? 'none' : 'visible',
      );
    }
    if (map.getLayer('ground-track-casing')) {
      map.setPaintProperty('ground-track-casing', 'line-width', is3D ? 3 : 6.5);
      map.setPaintProperty('ground-track-casing', 'line-opacity', is3D ? 0.35 : 0.95);
    }
    if (map.getLayer('ground-track-core')) {
      map.setPaintProperty(
        'ground-track-core',
        'line-color',
        is3D ? '#64748b' : '#2563eb',
      );
      map.setPaintProperty('ground-track-core', 'line-width', is3D ? 1.8 : 3.5);
      map.setPaintProperty('ground-track-core', 'line-opacity', is3D ? 0.5 : 1);
    }

    fitTrajectoryCamera(map, viewDimension, 450);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewDimension]);

  // Toggle Map <-> Satellite smoothly on the same single MapLibre instance
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const isSat = mapStyle === 'satellite';
    if (map.getLayer('street-layer')) {
      map.setLayoutProperty(
        'street-layer',
        'visibility',
        isSat ? 'none' : 'visible',
      );
    }
    if (map.getLayer('satellite-layer')) {
      map.setLayoutProperty(
        'satellite-layer',
        'visibility',
        isSat ? 'visible' : 'none',
      );
    }
  }, [mapStyle]);

  if (!WEBGL_SUPPORTED) {
    return (
      <Box
        sx={{
          position: 'relative',
          width: '100%',
          height,
          borderRadius: '10px',
          border: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'background.default',
        }}
      >
        <Box component="svg" viewBox="0 0 400 180" sx={{ width: '100%', height: '100%' }}>
          <text x="20" y="30" fontSize="12">
            {`${samples.length} GPS samples`}
          </text>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height,
        borderRadius: '10px',
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.default',
      }}
    >
      <Box
        ref={containerRef}
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          '& .maplibregl-canvas:focus': {
            outline: 'none',
          },
          '& .maplibregl-canvas:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: '-2px',
          },
        }}
      />

      {/* Minimal top-left active-sample HUD pill so hovering never wraps the card header */}
      {activeSample && (
        <Box
          data-testid="trajectory-active-sample-hud"
          sx={(theme) => ({
            position: 'absolute',
            top: 8,
            left: 8,
            zIndex: 2,
            pointerEvents: 'none',
            px: 1,
            py: 0.35,
            borderRadius: '8px',
            bgcolor: alpha(theme.palette.background.paper, 0.92),
            backdropFilter: 'blur(6px)',
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: '0 2px 6px rgba(0,0,0,0.16)',
            fontSize: '0.75rem',
            fontWeight: 600,
            lineHeight: 1.4,
            color: 'text.primary',
            fontVariantNumeric: 'tabular-nums',
          })}
        >
          {`${formatElapsedSec(activeSample.elapsedSec)} · ${activeSample.altitude == null ? '—' : `${activeSample.altitude.toFixed(1)} m`}`}
        </Box>
      )}

      {/* Minimal bottom-right map controls */}
      <Stack
        direction="row"
        spacing={0.25}
        sx={(theme) => ({
          position: 'absolute',
          bottom: 8,
          right: 8,
          zIndex: 2,
          bgcolor: alpha(theme.palette.background.paper, 0.92),
          backdropFilter: 'blur(6px)',
          borderRadius: '8px',
          p: 0.35,
          boxShadow: '0 2px 6px rgba(0,0,0,0.16)',
          border: '1px solid',
          borderColor: 'divider',
        })}
      >
        <Tooltip title={t('Zoom in')}>
          <IconButton
            size="small"
            aria-label={t('Zoom in')}
            onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
            sx={{ p: 0.4, color: 'text.primary' }}
          >
            <AddRounded sx={{ fontSize: 17 }} />
          </IconButton>
        </Tooltip>
        <Tooltip title={t('Zoom out')}>
          <IconButton
            size="small"
            aria-label={t('Zoom out')}
            onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
            sx={{ p: 0.4, color: 'text.primary' }}
          >
            <RemoveRounded sx={{ fontSize: 17 }} />
          </IconButton>
        </Tooltip>
        {viewDimension === '3d' && (
          <Tooltip title={t('Rotate 45°')}>
            <IconButton
              size="small"
              aria-label={t('Rotate 45°')}
              onClick={() => {
                const map = mapRef.current;
                if (!map) return;
                map.easeTo({
                  bearing: map.getBearing() + 45,
                  duration: 380,
                });
              }}
              sx={{ p: 0.4, color: 'text.primary' }}
            >
              <RotateRightRounded sx={{ fontSize: 17 }} />
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title={t('Center flight path')}>
          <IconButton
            size="small"
            aria-label={t('Center flight path')}
            onClick={() => {
              onSelectIdx(null);
              const map = mapRef.current;
              if (!map) return;
              fitTrajectoryCamera(map, viewDimension, 450);
            }}
            sx={{ p: 0.4, color: 'text.primary' }}
          >
            <MyLocationRounded sx={{ fontSize: 17 }} />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  );
}
