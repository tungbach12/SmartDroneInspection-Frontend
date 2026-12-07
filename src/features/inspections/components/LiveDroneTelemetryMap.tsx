import GpsFixedRoundedIcon from '@mui/icons-material/GpsFixedRounded';
import MyLocationRoundedIcon from '@mui/icons-material/MyLocationRounded';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import { computePolygonCentroid, toLatLonPoints, type GeoPointDto } from '@/shared/airspace/airspaceZones';
import { SlippyAirspaceMap, type SlippyMapRenderContext } from '@/shared/airspace/SlippyAirspaceMap';
import type { AirspaceLegendItem } from '@/shared/airspace/BqpAirspaceLegend';
import { metersToPixels, type SlippyMapTileStyle } from '@/shared/airspace/webMercator';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { SmartDroneHubFlightTracePoint } from '../api/smartDroneHubApi';

export interface LiveDroneTelemetryMapProps {
  latitude: number | null;
  longitude: number | null;
  headingDeg?: number | null | undefined;
  altitudeMeters?: number | null | undefined;
  groundSpeedMps?: number | null | undefined;
  batteryPercent?: number | null | undefined;
  connected: boolean;
  signalState?: string | null | undefined;
  flightTrace?: SmartDroneHubFlightTracePoint[] | undefined;
  assetName?: string | null | undefined;
  assetLatitude?: number | null | undefined;
  assetLongitude?: number | null | undefined;
  assetBoundaryPolygon?: GeoPointDto[] | null | undefined;
  proximityBufferMeters?: number | undefined;
  geofenceSeverity?: 'NO_FLY_BREACH' | 'PROXIMITY_50M' | 'NONE' | undefined;
  distanceToNoFlyMeters?: number | null | undefined;
  nearestZoneName?: string | null | undefined;
  realtimeConnected?: boolean | undefined;
}

const DEFAULT_FALLBACK_CENTER = { lat: 10.7769, lon: 106.7009 };

function formatMapMetric(value: number): string {
  const normalized = Math.abs(value) < 0.05 ? 0 : value;
  return normalized.toFixed(1);
}

export function LiveDroneTelemetryMap({
  latitude,
  longitude,
  headingDeg,
  altitudeMeters,
  groundSpeedMps,
  connected,
  signalState,
  flightTrace = [],
  assetName,
  assetLatitude,
  assetLongitude,
  assetBoundaryPolygon,
  proximityBufferMeters = 50,
  geofenceSeverity = 'NONE',
  distanceToNoFlyMeters,
  realtimeConnected = false,
}: LiveDroneTelemetryMapProps) {
  const { locale } = useLocale();
  const isVi = locale === 'vi';

  const boundaryLatLon = useMemo(
    () => toLatLonPoints(assetBoundaryPolygon),
    [assetBoundaryPolygon],
  );
  const boundaryCentroid = useMemo(
    () => computePolygonCentroid(boundaryLatLon),
    [boundaryLatLon],
  );

  const initialCenter = useMemo(() => {
    if (latitude != null && longitude != null) {
      return { lat: latitude, lon: longitude };
    }
    if (assetLatitude != null && assetLongitude != null) {
      return { lat: assetLatitude, lon: assetLongitude };
    }
    if (boundaryCentroid) {
      return boundaryCentroid;
    }
    return DEFAULT_FALLBACK_CENTER;
  }, [assetLatitude, assetLongitude, boundaryCentroid, latitude, longitude]);

  const [zoom, setZoom] = useState(17);
  const [tileStyle, setTileStyle] = useState<SlippyMapTileStyle>('satellite_hybrid');
  const [followDrone, setFollowDrone] = useState(true);
  const [manualCenter, setManualCenter] = useState(initialCenter);

  const hasDronePosition =
    latitude != null &&
    longitude != null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const activeCenter =
    followDrone && hasDronePosition && latitude != null && longitude != null
      ? { lat: latitude, lon: longitude }
      : manualCenter;

  const validTracePoints = useMemo(() => {
    const pts = flightTrace.filter(
      (pt) => Number.isFinite(pt.latitude) && Number.isFinite(pt.longitude),
    );
    if (
      hasDronePosition &&
      latitude != null &&
      longitude != null &&
      (pts.length === 0 ||
        Math.abs(pts[pts.length - 1]!.latitude - latitude) > 1e-6 ||
        Math.abs(pts[pts.length - 1]!.longitude - longitude) > 1e-6)
    ) {
      return [
        ...pts,
        {
          latitude,
          longitude,
          altitudeMeters: altitudeMeters ?? null,
          groundSpeedMps: groundSpeedMps ?? null,
          headingDeg: headingDeg ?? null,
          waypoint: null,
          recordedAt: null,
        },
      ];
    }
    return pts;
  }, [altitudeMeters, flightTrace, groundSpeedMps, hasDronePosition, headingDeg, latitude, longitude]);

  const legendItems = useMemo<AirspaceLegendItem[]>(() => {
    const bufferColor =
      geofenceSeverity === 'NO_FLY_BREACH'
        ? '#ef4444'
        : geofenceSeverity === 'PROXIMITY_50M'
          ? '#f59e0b'
          : '#10b981';
    const items: AirspaceLegendItem[] = [
      {
        label: isVi ? 'Đường bay thực tế' : 'Flight path',
        color: '#00e5ff',
        variant: 'line',
      },
      {
        label: isVi ? `Vòng cảnh báo ≤ ${proximityBufferMeters}m` : `Safety halo ≤ ${proximityBufferMeters}m`,
        color: bufferColor,
        variant: 'dashed',
      },
    ];
    if (boundaryLatLon.length >= 3) {
      items.push({
        label: isVi ? 'Ranh giới công trình' : 'Asset boundary',
        color: '#38bdf8',
        variant: 'dashed',
      });
    }
    return items;
  }, [boundaryLatLon.length, geofenceSeverity, isVi, proximityBufferMeters]);

  const renderSvgLayer = (ctx: SlippyMapRenderContext) => {
    const boundaryPtsAttr =
      boundaryLatLon.length >= 3
        ? boundaryLatLon
            .map((pt) => {
              const p = ctx.projectLatLon(pt.lat, pt.lon);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ')
        : '';

    const projectedTrace = validTracePoints.map((pt) => ctx.projectLatLon(pt.latitude, pt.longitude));
    const tracePtsAttr = projectedTrace.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    const dronePoint =
      hasDronePosition && latitude != null && longitude != null
        ? ctx.projectLatLon(latitude, longitude)
        : null;
    const bufferRadiusPx =
      hasDronePosition && latitude != null
        ? Math.max(8, metersToPixels(proximityBufferMeters, latitude, ctx.zoom))
        : 0;

    const haloStroke =
      geofenceSeverity === 'NO_FLY_BREACH'
        ? '#ef4444'
        : geofenceSeverity === 'PROXIMITY_50M'
          ? '#f59e0b'
          : 'rgba(16, 185, 129, 0.72)';
    const haloFill =
      geofenceSeverity === 'NO_FLY_BREACH'
        ? 'rgba(239, 68, 68, 0.10)'
        : geofenceSeverity === 'PROXIMITY_50M'
          ? 'rgba(245, 158, 11, 0.10)'
          : 'rgba(16, 185, 129, 0.05)';

    return (
      <>
        {boundaryPtsAttr && (
          <polygon
            points={boundaryPtsAttr}
            fill="rgba(56, 189, 248, 0.14)"
            stroke="#38bdf8"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}

        {dronePoint && bufferRadiusPx > 0 && (
          <circle
            cx={dronePoint.x}
            cy={dronePoint.y}
            r={bufferRadiusPx}
            fill={haloFill}
            stroke={haloStroke}
            strokeWidth={geofenceSeverity === 'NONE' ? 1.5 : 1.75}
            strokeDasharray={geofenceSeverity === 'NO_FLY_BREACH' ? undefined : '6 4'}
          />
        )}

        {projectedTrace.length >= 2 && (
          <>
            <polyline
              points={tracePtsAttr}
              fill="none"
              stroke="rgba(15, 23, 42, 0.72)"
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={tracePtsAttr}
              fill="none"
              stroke="#00e5ff"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {projectedTrace.length >= 1 && (
          <circle
            cx={projectedTrace[0]!.x}
            cy={projectedTrace[0]!.y}
            r={4.5}
            fill="#22c55e"
            stroke="#ffffff"
            strokeWidth={1.5}
          />
        )}
      </>
    );
  };

  const renderMarkers = (ctx: SlippyMapRenderContext) => {
    const assetPos =
      assetLatitude != null && assetLongitude != null
        ? ctx.projectLatLon(assetLatitude, assetLongitude)
        : boundaryCentroid
          ? ctx.projectLatLon(boundaryCentroid.lat, boundaryCentroid.lon)
          : null;

    const dronePos =
      hasDronePosition && latitude != null && longitude != null
        ? ctx.projectLatLon(latitude, longitude)
        : null;

    const heading = typeof headingDeg === 'number' && Number.isFinite(headingDeg) ? headingDeg : 0;
    const droneFill =
      geofenceSeverity === 'NO_FLY_BREACH'
        ? '#ef4444'
        : geofenceSeverity === 'PROXIMITY_50M'
          ? '#f59e0b'
          : '#0ea5e9';

    return (
      <>
        {assetPos && (
          <Box
            title={assetName ?? (isVi ? 'Mục tiêu công trình' : 'Target asset')}
            sx={{
              position: 'absolute',
              left: assetPos.x,
              top: assetPos.y,
              zIndex: 1,
              transform: 'translate(-50%, -50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <Box
              sx={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                bgcolor: '#a855f7',
                border: '2px solid #ffffff',
                boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
              }}
            />
            {assetName && !hasDronePosition && (
              <Typography
                variant="caption"
                sx={{
                  mt: 0.25,
                  px: 0.65,
                  py: 0.1,
                  borderRadius: 1,
                  bgcolor: 'rgba(15, 23, 42, 0.82)',
                  color: '#f3e8ff',
                  fontSize: '0.65rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  maxWidth: 160,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {assetName}
              </Typography>
            )}
          </Box>
        )}

        {dronePos && (
          <Box
            data-testid="live-drone-marker"
            sx={{
              position: 'absolute',
              left: dronePos.x,
              top: dronePos.y,
              zIndex: 2,
              transform: 'translate(-50%, -50%)',
              transition: 'left 0.45s linear, top 0.45s linear',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                bgcolor: 'rgba(15, 23, 42, 0.86)',
                border: `2px solid ${droneFill}`,
                boxShadow: `0 0 0 4px ${
                  geofenceSeverity === 'NO_FLY_BREACH'
                    ? 'rgba(239,68,68,0.35)'
                    : geofenceSeverity === 'PROXIMITY_50M'
                      ? 'rgba(245,158,11,0.35)'
                      : 'rgba(14,165,233,0.3)'
                }`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transform: `rotate(${heading}deg)`,
                transition: 'transform 0.35s ease',
              }}
            >
              {/* Directional UAV icon pointing North at 0 deg */}
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2L17 19L12 15.5L7 19L12 2Z"
                  fill={droneFill}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </Box>
            <Typography
              variant="caption"
              sx={{
                mt: 0.35,
                px: 0.7,
                py: 0.1,
                borderRadius: 1,
                bgcolor: 'rgba(15, 23, 42, 0.9)',
                color: '#f8fafc',
                fontSize: '0.68rem',
                fontWeight: 700,
                border: `1px solid ${droneFill}`,
                whiteSpace: 'nowrap',
              }}
            >
              {altitudeMeters != null && Number.isFinite(altitudeMeters)
                ? `${formatMapMetric(altitudeMeters)}m`
                : 'UAV'}
              {typeof groundSpeedMps === 'number' && Number.isFinite(groundSpeedMps)
                ? ` · ${formatMapMetric(groundSpeedMps)} m/s`
                : ''}
            </Typography>
          </Box>
        )}
      </>
    );
  };

  const statusColor =
    geofenceSeverity === 'NO_FLY_BREACH'
      ? '#fca5a5'
      : geofenceSeverity === 'PROXIMITY_50M'
        ? '#fde68a'
        : '#86efac';

  return (
    <Box
      data-testid="live-drone-telemetry-map"
      sx={{
        borderRadius: '10px',
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <SlippyAirspaceMap
        center={activeCenter}
        zoom={zoom}
        onCenterChange={(next) => setManualCenter(next)}
        onZoomChange={setZoom}
        onUserPan={() => setFollowDrone(false)}
        tileStyle={tileStyle}
        onTileStyleChange={setTileStyle}
        language={locale}
        styleOptions={[
          { value: 'satellite_hybrid', label: isVi ? 'Vệ tinh' : 'Satellite' },
          { value: 'roadmap', label: isVi ? 'Bản đồ' : 'Map' },
        ]}
        showBqpOverlay
        height={360}
        legendItems={legendItems}
        renderSvgLayer={renderSvgLayer}
        renderMarkers={renderMarkers}
        topLeftOverlay={
          <Box
            sx={{
              px: 1.25,
              py: 0.7,
              borderRadius: 1.5,
              bgcolor: 'rgba(15, 23, 42, 0.84)',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.12)',
              backdropFilter: 'blur(6px)',
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Chip
                size="small"
                label={
                  !connected
                    ? isVi
                      ? 'Mất kết nối'
                      : 'Offline'
                    : signalState === 'DEGRADED'
                      ? isVi
                        ? 'Tín hiệu yếu'
                        : 'Degraded'
                      : realtimeConnected
                        ? 'LIVE WS'
                        : 'LIVE'
                }
                sx={{
                  height: 20,
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  bgcolor: !connected
                    ? 'rgba(148, 163, 184, 0.28)'
                    : signalState === 'DEGRADED'
                      ? 'rgba(245, 158, 11, 0.28)'
                      : 'rgba(34, 197, 94, 0.28)',
                  color: '#ffffff',
                }}
              />
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, color: '#e2e8f0', fontVariantNumeric: 'tabular-nums' }}
              >
                {hasDronePosition && latitude != null && longitude != null
                  ? `${latitude.toFixed(6)}°N, ${longitude.toFixed(6)}°E`
                  : isVi
                    ? 'Đang chờ tọa độ GPS drone…'
                    : 'Waiting for drone GPS…'}
              </Typography>
              {distanceToNoFlyMeters != null && Number.isFinite(distanceToNoFlyMeters) && (
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, color: statusColor, fontSize: '0.7rem' }}
                >
                  {geofenceSeverity === 'NO_FLY_BREACH'
                    ? isVi
                      ? '· Vùng cấm bay'
                      : '· No-fly zone'
                    : `· BQP ${Math.round(distanceToNoFlyMeters)}m`}
                </Typography>
              )}
              {distanceToNoFlyMeters == null && geofenceSeverity === 'NONE' && (
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, color: statusColor, fontSize: '0.7rem' }}
                >
                  {isVi ? `· An toàn (≤ ${proximityBufferMeters}m)` : `· Clear (${proximityBufferMeters}m)`}
                </Typography>
              )}
            </Stack>
          </Box>
        }
        topRightExtraControls={
          <Button
            size="small"
            variant="contained"
            startIcon={
              followDrone ? (
                <GpsFixedRoundedIcon sx={{ fontSize: 15 }} />
              ) : (
                <MyLocationRoundedIcon sx={{ fontSize: 15 }} />
              )
            }
            onClick={() => {
              setFollowDrone((prev) => {
                const next = !prev;
                if (next && hasDronePosition && latitude != null && longitude != null) {
                  setManualCenter({ lat: latitude, lon: longitude });
                }
                return next;
              });
            }}
            sx={{
              textTransform: 'none',
              fontSize: '0.72rem',
              fontWeight: 700,
              px: 1.1,
              py: 0.45,
              borderRadius: 1.5,
              bgcolor: followDrone ? 'primary.main' : 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.28)',
              '&:hover': {
                bgcolor: followDrone ? 'primary.dark' : 'rgba(30, 41, 59, 0.94)',
              },
            }}
          >
            {followDrone
              ? isVi
                ? 'Đang bám drone'
                : 'Following UAV'
              : isVi
                ? 'Về vị trí drone'
                : 'Recenter UAV'}
          </Button>
        }
      />
    </Box>
  );
}
