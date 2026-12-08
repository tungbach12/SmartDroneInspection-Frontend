import GpsFixedRoundedIcon from '@mui/icons-material/GpsFixedRounded';
import MyLocationRoundedIcon from '@mui/icons-material/MyLocationRounded';
import VolumeOffOutlinedIcon from '@mui/icons-material/VolumeOffOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import { Box, Button, IconButton, Stack, Tooltip, Typography } from '@mui/material';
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
  geofenceMuted?: boolean | undefined;
  onToggleGeofenceMute?: (() => void) | undefined;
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
  nearestZoneName,
  realtimeConnected = false,
  geofenceMuted = false,
  onToggleGeofenceMute,
}: LiveDroneTelemetryMapProps) {
  const { locale, t } = useLocale();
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
        label: isVi ? 'Cấm bay' : 'No-fly',
        color: '#dc2626',
        variant: 'dot',
      },
      {
        label: isVi ? 'Hạn chế bay' : 'Restricted',
        color: '#d97706',
        variant: 'dot',
      },
      {
        label: isVi ? 'Đường bay' : 'Path',
        color: '#0284c7',
        variant: 'line',
      },
    ];
    if (geofenceSeverity !== 'NONE') {
      items.push({
        label: isVi ? `Cảnh báo ≤ ${proximityBufferMeters}m` : `Alert ≤ ${proximityBufferMeters}m`,
        color: bufferColor,
        variant: 'dashed',
      });
    }
    if (boundaryLatLon.length >= 3) {
      items.push({
        label: isVi ? 'Công trình' : 'Asset',
        color: '#0284c7',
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

        {dronePoint && geofenceSeverity !== 'NONE' && bufferRadiusPx > 0 && (
          <circle
            cx={dronePoint.x}
            cy={dronePoint.y}
            r={bufferRadiusPx}
            fill={haloFill}
            stroke={haloStroke}
            strokeWidth={1.75}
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
            style={{
              left: `${dronePos.x}px`,
              top: `${dronePos.y}px`,
            }}
            sx={{
              position: 'absolute',
              zIndex: 2,
              transform: 'translate(-50%, -50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <Box
              sx={{
                width: 38,
                height: 38,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transform: `rotate(${heading}deg)`,
                transition: 'transform 0.25s ease',
                filter: `drop-shadow(0 2px 5px rgba(15, 23, 42, 0.42)) drop-shadow(0 0 6px ${droneGlow})`,
              }}
            >
              {/* Top-down quadcopter UAV SVG pointing North at 0 deg */}
              <svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                {/* Diagonal quadcopter arms */}
                <path
                  d="M9.5 9.5L30.5 30.5M30.5 9.5L9.5 30.5"
                  stroke="#1e293b"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M9.5 9.5L30.5 30.5M30.5 9.5L9.5 30.5"
                  stroke="#f8fafc"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                {/* Four propeller discs */}
                <circle cx="9" cy="9" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
                <circle cx="31" cy="9" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
                <circle cx="9" cy="31" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
                <circle cx="31" cy="31" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
                <circle cx="9" cy="9" r="1.7" fill={droneAccent} stroke="#ffffff" strokeWidth="0.9" />
                <circle cx="31" cy="9" r="1.7" fill={droneAccent} stroke="#ffffff" strokeWidth="0.9" />
                <circle cx="9" cy="31" r="1.7" fill="#334155" stroke="#ffffff" strokeWidth="0.9" />
                <circle cx="31" cy="31" r="1.7" fill="#334155" stroke="#ffffff" strokeWidth="0.9" />
                {/* Central aerodynamic chassis */}
                <path
                  d="M20 9.5C22.4 9.5 24 12.2 24 16.5V25.5C24 28.1 22.2 29.8 20 29.8C17.8 29.8 16 28.1 16 25.5V16.5C16 12.2 17.6 9.5 20 9.5Z"
                  fill="#ffffff"
                  stroke="#1e293b"
                  strokeWidth="1.4"
                />
                {/* Forward nose gimbal & direction chevron */}
                <path
                  d="M20 7.2L22.9 13.8H17.1L20 7.2Z"
                  fill={droneAccent}
                  stroke="#ffffff"
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
                <rect x="18.2" y="18.2" width="3.6" height="6.2" rx="1.6" fill="#334155" />
              </svg>
            </Box>
            <Typography
              variant="caption"
              sx={{
                mt: 0.2,
                px: 0.65,
                py: 0.1,
                borderRadius: 1,
                bgcolor: 'rgba(255, 255, 255, 0.92)',
                color: '#18181b',
                fontSize: '0.67rem',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                border: `1px solid ${geofenceSeverity === 'NONE' ? 'rgba(15, 23, 42, 0.14)' : droneAccent}`,
                boxShadow: '0 1px 4px rgba(15, 23, 42, 0.16)',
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

  const alertInkColor =
    geofenceSeverity === 'NO_FLY_BREACH' ? '#dc2626' : '#b45309';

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
        onUserPan={() => {
          if (followDrone && hasDronePosition && latitude != null && longitude != null) {
            setManualCenter({ lat: latitude, lon: longitude });
          }
          setFollowDrone(false);
        }}
        tileStyle={tileStyle}
        onTileStyleChange={setTileStyle}
        language={locale}
        styleOptions={[
          { value: 'satellite_hybrid', label: isVi ? 'Vệ tinh' : 'Satellite' },
          { value: 'roadmap', label: isVi ? 'Bản đồ' : 'Map' },
        ]}
        showBqpOverlay
        showBqpDefaultLegendItems={false}
        legendDarkSurface={false}
        controlsLight
        height={480}
        fallbackHeight={480}
        legendItems={legendItems}
        renderSvgLayer={renderSvgLayer}
        renderMarkers={renderMarkers}
        topLeftOverlay={
          <Box
            sx={{
              px: 1,
              py: 0.45,
              borderRadius: 1.5,
              bgcolor: 'rgba(255, 255, 255, 0.90)',
              color: '#18181b',
              border: '1px solid rgba(15, 23, 42, 0.10)',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                }}
              >
                <Box
                  sx={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    bgcolor: !connected
                      ? '#94a3b8'
                      : signalState === 'DEGRADED'
                        ? '#d97706'
                        : '#16a34a',
                    flexShrink: 0,
                  }}
                />
                <Typography
                  variant="caption"
                  sx={{
                    fontWeight: 700,
                    fontSize: '0.68rem',
                    color: '#18181b',
                    letterSpacing: '0.02em',
                  }}
                >
                  {!connected
                    ? isVi
                      ? 'Mất kết nối'
                      : 'Offline'
                    : signalState === 'DEGRADED'
                      ? isVi
                        ? 'Tín hiệu yếu'
                        : 'Degraded'
                      : realtimeConnected
                        ? 'LIVE WS'
                        : 'LIVE'}
                </Typography>
              </Box>
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 600,
                  fontSize: '0.7rem',
                  color: '#475569',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {hasDronePosition && latitude != null && longitude != null
                  ? `${latitude.toFixed(6)}°N, ${longitude.toFixed(6)}°E`
                  : isVi
                    ? 'Đang chờ GPS drone…'
                    : 'Waiting for GPS…'}
              </Typography>
              {geofenceSeverity !== 'NONE' && (
                <Typography
                  variant="caption"
                  title={nearestZoneName ?? undefined}
                  sx={{ fontWeight: 700, color: alertInkColor, fontSize: '0.7rem' }}
                >
                  {geofenceSeverity === 'NO_FLY_BREACH'
                    ? isVi
                      ? '· Vùng cấm bay'
                      : '· No-fly zone'
                    : isVi
                      ? `· Cận cấm bay ≤ ${proximityBufferMeters}m${distanceToNoFlyMeters != null && Number.isFinite(distanceToNoFlyMeters) ? ` (${Math.round(distanceToNoFlyMeters)}m)` : ''}`
                      : `· No-Fly Proximity ≤ ${proximityBufferMeters}m${distanceToNoFlyMeters != null && Number.isFinite(distanceToNoFlyMeters) ? ` (${Math.round(distanceToNoFlyMeters)}m)` : ''}`}
                </Typography>
              )}
            </Stack>
          </Box>
        }
        topRightExtraControls={
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            {onToggleGeofenceMute && (geofenceSeverity !== 'NONE' || geofenceMuted) && (
              <Tooltip title={geofenceMuted ? t('Unmute') : t('Mute')} placement="left">
                <IconButton
                  size="small"
                  aria-label={geofenceMuted ? t('Unmute') : t('Mute')}
                  aria-pressed={geofenceMuted}
                  onClick={onToggleGeofenceMute}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: 1.5,
                    bgcolor: geofenceMuted
                      ? 'rgba(255, 255, 255, 0.90)'
                      : geofenceSeverity === 'NO_FLY_BREACH'
                        ? 'rgba(254, 242, 242, 0.95)'
                        : 'rgba(255, 251, 235, 0.95)',
                    color: geofenceMuted ? '#475569' : alertInkColor,
                    border: '1px solid',
                    borderColor: geofenceMuted
                      ? 'rgba(15, 23, 42, 0.10)'
                      : geofenceSeverity === 'NO_FLY_BREACH'
                        ? 'rgba(220, 38, 38, 0.35)'
                        : 'rgba(217, 119, 6, 0.35)',
                    backdropFilter: 'blur(8px)',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
                    '&:hover': {
                      bgcolor: geofenceMuted
                        ? 'rgba(241, 245, 249, 0.96)'
                        : geofenceSeverity === 'NO_FLY_BREACH'
                          ? 'rgba(254, 226, 226, 0.98)'
                          : 'rgba(254, 243, 199, 0.98)',
                    },
                  }}
                >
                  {geofenceMuted ? (
                    <VolumeOffOutlinedIcon sx={{ fontSize: 16 }} />
                  ) : (
                    <VolumeUpOutlinedIcon sx={{ fontSize: 16 }} />
                  )}
                </IconButton>
              </Tooltip>
            )}
            <Button
              size="small"
              variant="contained"
              startIcon={
                followDrone ? (
                  <GpsFixedRoundedIcon sx={{ fontSize: 14 }} />
                ) : (
                  <MyLocationRoundedIcon sx={{ fontSize: 14 }} />
                )
              }
              onClick={() => {
                if (hasDronePosition && latitude != null && longitude != null) {
                  setManualCenter({ lat: latitude, lon: longitude });
                }
                setFollowDrone((prev) => !prev);
              }}
              sx={{
                textTransform: 'none',
                fontSize: '0.72rem',
                fontWeight: 700,
                px: 1,
                py: 0.35,
                minHeight: 28,
                borderRadius: 1.5,
                bgcolor: followDrone ? '#EFF3FF' : 'rgba(255, 255, 255, 0.90)',
                color: followDrone ? '#2237EE' : '#18181b',
                border: '1px solid',
                borderColor: followDrone ? 'rgba(55, 88, 249, 0.35)' : 'rgba(15, 23, 42, 0.10)',
                backdropFilter: 'blur(8px)',
                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
                '&:hover': {
                  bgcolor: followDrone ? '#E0E8FF' : 'rgba(248, 250, 252, 0.96)',
                  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.16)',
                },
              }}
            >
              {followDrone
                ? isVi
                  ? 'Đang bám'
                  : 'Following'
                : isVi
                  ? 'Về UAV'
                  : 'Recenter'}
            </Button>
          </Stack>
        }
      />
    </Box>
  );
}
