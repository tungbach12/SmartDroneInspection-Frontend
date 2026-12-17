import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type WheelEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloseRounded from '@mui/icons-material/CloseRounded';
import MyLocationRounded from '@mui/icons-material/MyLocationRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import SatelliteAltOutlined from '@mui/icons-material/SatelliteAltOutlined';
import MapOutlined from '@mui/icons-material/MapOutlined';
import ClearRounded from '@mui/icons-material/ClearRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PolylineOutlined from '@mui/icons-material/PolylineOutlined';
import { api } from '@/shared/api/client';
import { CambayTileCanvasOverlay } from '@/shared/airspace/CambayTileCanvasOverlay';
import type { CambayLayerId } from '@/shared/airspace/cambayTilesClient';
import { SlippyAirspaceMap } from '@/shared/airspace/SlippyAirspaceMap';
import { useRemoteAirspaceEvaluation } from '@/shared/airspace/useRemoteAirspaceEvaluation';
import {
  MERCATOR_TILE_SIZE,
  computeVisibleTileGrid,
  latToWorldY,
  lonToWorldX,
  slippyTileUrl,
  worldXToLon,
  worldYToLat,
} from '@/shared/airspace/webMercator';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  POPULAR_VIETNAM_LANDMARKS,
  VIETNAM_AIRSPACE_ZONES,
  calculatePolygonPerimeterAndArea,
  computePolygonCentroid,
  evaluateAirspace,
  evaluateAirspacePolygon,
  formatReadableAirspaceZoneName,
  haversineDistanceMeters,
  isPointInPolygon,
  toGeoPointDtos,
  toLatLonPoints,
  type AirspaceZone,
  type GeoPointDto,
  type LatLonPoint,
} from '@/shared/airspace/airspaceZones';

interface LocationSuggestion {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lon: number;
  distanceMeters: number;
  isNoFly: boolean;
  isRestricted: boolean;
}

function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function formatDistanceLabel(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  if (meters < 10000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters / 1000)} km`;
}

export interface BoundarySelectionMeta {
  boundaryPolygon: GeoPointDto[];
  footprintAreaSquareMeters: number | null;
}

export interface AssetLocationPickerModalProps {
  open: boolean;
  onClose: () => void;
  initialLatitude?: number | null | undefined;
  initialLongitude?: number | null | undefined;
  initialBoundaryPolygon?: GeoPointDto[] | null | undefined;
  assetName?: string | undefined;
  onApplyCoordinates: (
    latitude: number,
    longitude: number,
    placeName?: string,
    boundaryMeta?: BoundarySelectionMeta,
  ) => void;
}

export interface GoogleMapsLocationCardProps {
  latitude: number | null;
  longitude: number | null;
  boundaryPolygon?: GeoPointDto[] | null | undefined;
  placeLabel?: string | null | undefined;
  gpsLoading?: boolean;
  gpsFeedback?: string | null | undefined;
  onUseMyGps: () => void;
  onOpenMapPicker: () => void;
  onClearLocation?: (() => void) | undefined;
}

export function buildGoogleMapsExternalUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${latitude},${longitude}`;
}

export function parseGoogleMapsCoordinates(input: string): { lat: number; lon: number } | null {
  const trimmed = input.trim();
  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match) {
      const lat = Number(match[1]);
      const lon = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        lat >= -90 &&
        lat <= 90 &&
        lon >= -180 &&
        lon <= 180
      ) {
        return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) };
      }
    }
  }
  return null;
}

let cachedRemoteZones: AirspaceZone[] | null = null;
let inflightRemoteZones: Promise<AirspaceZone[]> | null = null;

function loadRemoteAirspaceZones(): Promise<AirspaceZone[]> {
  if (cachedRemoteZones) {
    return Promise.resolve(cachedRemoteZones);
  }
  if (inflightRemoteZones) {
    return inflightRemoteZones;
  }
  const pending: Promise<AirspaceZone[]> = api
    .get<AirspaceZone[]>('/airspace/zones')
    .then((res) => {
      if (Array.isArray(res.data) && res.data.length > 0) {
        cachedRemoteZones = res.data;
        return res.data;
      }
      return [...VIETNAM_AIRSPACE_ZONES];
    })
    .finally(() => {
      inflightRemoteZones = null;
    });
  inflightRemoteZones = pending;
  return pending;
}

function LocationPinMarker({
  left,
  top,
  compact = false,
}: {
  left: number;
  top: number;
  compact?: boolean;
}) {
  const width = compact ? 28 : 34;
  const height = compact ? 35 : 42;
  return (
    <Box
      sx={{
        position: 'absolute',
        left: `${left}px`,
        top: `${top}px`,
        transform: 'translate(-50%, -100%)',
        pointerEvents: 'none',
        zIndex: 20,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.35))',
      }}
    >
      <svg width={width} height={height} viewBox="0 0 34 42" fill="none">
        <path
          d="M17 0C7.61 0 0 7.61 0 17C0 27.5 14.5 40.5 16.2 41.8C16.7 42.1 17.3 42.1 17.8 41.8C19.5 40.5 34 27.5 34 17C34 7.61 26.39 0 17 0Z"
          fill="#ef4444"
        />
        <circle cx="17" cy="16" r="6.5" fill="#ffffff" />
        <circle cx="17" cy="16" r="3.5" fill="#ef4444" />
      </svg>
    </Box>
  );
}

function buildVisibleCambayLayerIds(
  showNoFlyZones: boolean,
  showRestrictedZones: boolean,
): Set<CambayLayerId> {
  const next = new Set<CambayLayerId>();
  if (showNoFlyZones) next.add(1);
  if (showRestrictedZones) next.add(2);
  return next;
}

interface AirspaceZoneVisibilityControlsProps {
  showNoFlyZones: boolean;
  showRestrictedZones: boolean;
  onToggleNoFlyZones: () => void;
  onToggleRestrictedZones: () => void;
  locale: string;
}

/**
 * Compact interactive legend pill to show/hide BQP no-fly and restricted airspace layers.
 */
function AirspaceZoneVisibilityControls({
  showNoFlyZones,
  showRestrictedZones,
  onToggleNoFlyZones,
  onToggleRestrictedZones,
  locale,
}: AirspaceZoneVisibilityControlsProps) {
  const isVi = locale === 'vi';
  const zoneToggles = [
    {
      key: 'no-fly',
      visible: showNoFlyZones,
      onToggle: onToggleNoFlyZones,
      label: isVi ? 'Vùng cấm bay' : 'No-fly zone',
      tooltip: isVi ? 'Bấm để ẩn/hiện vùng cấm bay' : 'Click to show/hide no-fly zones',
      dotColor: '#dc2626',
      activeBg: 'rgba(220, 38, 38, 0.10)',
      activeText: '#991b1b',
    },
    {
      key: 'restricted',
      visible: showRestrictedZones,
      onToggle: onToggleRestrictedZones,
      label: isVi ? 'Vùng hạn chế bay' : 'Restricted zone',
      tooltip: isVi ? 'Bấm để ẩn/hiện vùng hạn chế bay' : 'Click to show/hide restricted zones',
      dotColor: '#d97706',
      activeBg: 'rgba(217, 119, 6, 0.11)',
      activeText: '#92400e',
    },
  ] as const;

  return (
    <Stack direction="row" sx={{ alignItems: 'center' }}>
      {zoneToggles.map((item, idx) => (
        <Box key={item.key} sx={{ display: 'inline-flex', alignItems: 'center' }}>
          {idx > 0 && (
            <Box
              aria-hidden="true"
              sx={{ width: '1px', height: 12, bgcolor: 'rgba(15, 23, 42, 0.14)', mx: 0.35 }}
            />
          )}
          <Tooltip title={item.tooltip} describeChild>
            <ButtonBase
              type="button"
              aria-pressed={item.visible}
              onClick={item.onToggle}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.55,
                px: 0.75,
                py: 0.3,
                borderRadius: '6px',
                fontSize: '0.72rem',
                lineHeight: 1.2,
                fontWeight: item.visible ? 600 : 500,
                color: item.visible ? item.activeText : 'text.secondary',
                bgcolor: item.visible ? item.activeBg : 'transparent',
                opacity: item.visible ? 1 : 0.65,
                transition: 'background-color 140ms ease, opacity 140ms ease',
                '&:hover': {
                  bgcolor: item.visible ? item.activeBg : 'rgba(15, 23, 42, 0.06)',
                },
              }}
            >
              <Box
                component="span"
                aria-hidden="true"
                sx={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  bgcolor: item.visible ? item.dotColor : 'transparent',
                  border: item.visible ? 'none' : '1.5px solid #94a3b8',
                  flexShrink: 0,
                }}
              />
              {item.label}
            </ButtonBase>
          </Tooltip>
        </Box>
      ))}
    </Stack>
  );
}

function renderAssetBoundaryShapes(
  vertices: LatLonPoint[],
  projectLatLon: (lat: number, lon: number) => { x: number; y: number },
  classification?: string,
  showVertices = true,
  isInvalid = false,
) {
  if (vertices.length === 0) return null;
  const isNoFly = isInvalid || classification === 'NO_FLY_ZONE';
  const isRestricted = !isInvalid && classification === 'RESTRICTED_ZONE';
  const fillColor = isNoFly
    ? 'rgba(239, 68, 68, 0.24)'
    : isRestricted
      ? 'rgba(245, 158, 11, 0.20)'
      : 'rgba(2, 132, 199, 0.20)';
  const strokeColor = isNoFly ? '#dc2626' : isRestricted ? '#d97706' : '#0284c7';
  const projected = vertices.map((pt) => projectLatLon(pt.lat, pt.lon));
  const pointsAttr = projected.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');

  return (
    <>
      {vertices.length >= 3 && (
        <polygon points={pointsAttr} fill={fillColor} stroke={strokeColor} strokeWidth={2.5} />
      )}
      {vertices.length === 2 && (
        <polyline points={pointsAttr} fill="none" stroke="#0284c7" strokeWidth={2} />
      )}
      {showVertices &&
        projected.map((pt, idx) => (
          <circle
            key={`vertex-${idx}-${vertices[idx]?.lat}-${vertices[idx]?.lon}`}
            cx={pt.x}
            cy={pt.y}
            r={5}
            fill="#ffffff"
            stroke={strokeColor}
            strokeWidth={2.5}
          />
        ))}
    </>
  );
}

export function GoogleMapsLocationCard({
  latitude,
  longitude,
  boundaryPolygon,
  gpsLoading = false,
  gpsFeedback,
  onUseMyGps,
  onOpenMapPicker,
  onClearLocation,
}: GoogleMapsLocationCardProps) {
  const { locale, t } = useLocale();
  const hasCoordinates = latitude != null && longitude != null;
  const mapLang = locale === 'vi' ? 'vi' : 'en';
  const polyPoints = toLatLonPoints(boundaryPolygon);
  const previewCenter = useMemo(
    () => ({
      lat: latitude ?? DEFAULT_CENTER.lat,
      lon: longitude ?? DEFAULT_CENTER.lon,
    }),
    [latitude, longitude],
  );
  const showErrorFeedback = Boolean(gpsFeedback && !gpsFeedback.startsWith('✓'));

  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: '10px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'action.hover',
      }}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1, flexWrap: 'wrap', gap: 0.75 }}
      >
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <PlaceRounded sx={{ fontSize: 18, color: 'primary.main' }} />
          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
            {t('Google Maps Location')}
          </Typography>
          {polyPoints.length >= 3 && (
            <Typography variant="caption" color="primary.main" sx={{ fontWeight: 600 }}>
              · {polyPoints.length} {locale === 'vi' ? 'điểm' : 'pts'}
            </Typography>
          )}
        </Stack>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          {hasCoordinates && onClearLocation && (
            <Tooltip title={t('Clear')}>
              <IconButton
                size="small"
                aria-label={t('Clear')}
                onClick={onClearLocation}
                sx={{ color: 'text.secondary' }}
              >
                <ClearRounded sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          )}
          <Button
            size="small"
            variant="outlined"
            startIcon={gpsLoading ? <CircularProgress size={14} /> : <MyLocationRounded sx={{ fontSize: 15 }} />}
            onClick={onUseMyGps}
            disabled={gpsLoading}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.75rem',
              borderRadius: '8px',
            }}
          >
            {gpsLoading ? t('Locating…') : t('Use my GPS')}
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<PlaceRounded sx={{ fontSize: 15 }} />}
            onClick={onOpenMapPicker}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.75rem',
              borderRadius: '8px',
              bgcolor: 'primary.main',
              boxShadow: 'none',
              '&:hover': { bgcolor: 'primary.dark' },
            }}
          >
            {t('Pick on Google Maps')}
          </Button>
        </Stack>
      </Stack>

      {showErrorFeedback && (
        <Alert
          severity="info"
          sx={{ mb: 1, py: 0.25, borderRadius: '8px', fontSize: '0.75rem' }}
        >
          {gpsFeedback}
        </Alert>
      )}

      {hasCoordinates ? (
        <Box
          sx={{
            borderRadius: '8px',
            overflow: 'hidden',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            height: 200,
          }}
        >
          <SlippyAirspaceMap
            testId="asset-location-preview-map"
            center={previewCenter}
            zoom={15}
            minZoom={7}
            maxZoom={19}
            wheelZoom={false}
            tileStyle="street_clean"
            language={mapLang}
            showBqpOverlay
            bqpFillOpacityScale={0.55}
            showControls={false}
            showLegend={false}
            height={200}
            fallbackWidth={560}
            fallbackHeight={200}
            cursor="pointer"
            onMapClick={() => onOpenMapPicker()}
            sx={{ borderRadius: 0 }}
            renderSvgLayer={({ projectLatLon }) =>
              renderAssetBoundaryShapes(polyPoints, projectLatLon, undefined, false)
            }
            renderMarkers={({ projectLatLon }) => {
              const pinPx = projectLatLon(latitude, longitude);
              return <LocationPinMarker left={pinPx.x} top={pinPx.y} compact />;
            }}
          />
        </Box>
      ) : (
        <Box
          onClick={onOpenMapPicker}
          sx={{
            p: 2,
            borderRadius: '8px',
            border: '1px dashed',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            textAlign: 'center',
            cursor: 'pointer',
            '&:hover': { borderColor: 'primary.main' },
          }}
        >
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
            {t('Pick on Google Maps')}
          </Typography>
        </Box>
      )}
    </Box>
  );
}

const DEFAULT_CENTER = { lat: 10.7805, lon: 106.7108 }; // Cầu Ba Son / Cầu Thủ Thiêm 2
const TILE_SIZE = MERCATOR_TILE_SIZE;

export function AssetLocationPickerModal({
  open,
  onClose,
  initialLatitude,
  initialLongitude,
  initialBoundaryPolygon,
  onApplyCoordinates,
}: AssetLocationPickerModalProps) {
  const { locale, t } = useLocale();
  const mapLang = locale === 'vi' ? 'vi' : 'en';

  const [zones, setZones] = useState<AirspaceZone[]>(
    () => cachedRemoteZones ?? [...VIETNAM_AIRSPACE_ZONES],
  );
  const [pickMode, setPickMode] = useState<'point' | 'polygon'>(() =>
    (initialBoundaryPolygon?.length ?? 0) >= 3 ? 'polygon' : 'point',
  );
  const [polygonVertices, setPolygonVertices] = useState<LatLonPoint[]>(() =>
    toLatLonPoints(initialBoundaryPolygon),
  );

  const [pinLat, setPinLat] = useState<number>(() => {
    return typeof initialLatitude === 'number' && !Number.isNaN(initialLatitude)
      ? initialLatitude
      : DEFAULT_CENTER.lat;
  });

  const [pinLon, setPinLon] = useState<number>(() => {
    return typeof initialLongitude === 'number' && !Number.isNaN(initialLongitude)
      ? initialLongitude
      : DEFAULT_CENTER.lon;
  });
  const [hasExplicitPin, setHasExplicitPin] = useState<boolean>(
    () =>
      typeof initialLatitude === 'number' &&
      !Number.isNaN(initialLatitude) &&
      typeof initialLongitude === 'number' &&
      !Number.isNaN(initialLongitude),
  );

  const [centerLat, setCenterLat] = useState<number>(pinLat);
  const [centerLon, setCenterLon] = useState<number>(pinLon);
  const [zoom, setZoom] = useState<number>(16);
  const [mapLayer, setMapLayer] = useState<'m' | 'y'>('m');
  const [showNoFlyZones, setShowNoFlyZones] = useState(true);
  const [showRestrictedZones, setShowRestrictedZones] = useState(true);
  const visibleLayerIds = useMemo(
    () => buildVisibleCambayLayerIds(showNoFlyZones, showRestrictedZones),
    [showNoFlyZones, showRestrictedZones],
  );

  const [gpsLoading, setGpsLoading] = useState(false);
  const [userGpsCoords, setUserGpsCoords] = useState<{ lat: number; lon: number } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [placeLabel, setPlaceLabel] = useState<string>('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [hasSearchedOnce, setHasSearchedOnce] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const skipNextLiveSearchRef = useRef(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const mapCenterRef = useRef({ lat: centerLat, lon: centerLon });

  useEffect(() => {
    mapCenterRef.current = { lat: centerLat, lon: centerLon };
  }, [centerLat, centerLon]);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const [mapSize, setMapSize] = useState({ width: 700, height: 420 });

  // Update center when initial coordinates change
  useEffect(() => {
    if (open) {
      const lat =
        typeof initialLatitude === 'number' && !Number.isNaN(initialLatitude)
          ? initialLatitude
          : DEFAULT_CENTER.lat;
      const lon =
        typeof initialLongitude === 'number' && !Number.isNaN(initialLongitude)
          ? initialLongitude
          : DEFAULT_CENTER.lon;
      const hasInit =
        typeof initialLatitude === 'number' &&
        !Number.isNaN(initialLatitude) &&
        typeof initialLongitude === 'number' &&
        !Number.isNaN(initialLongitude);
      setPinLat(lat);
      setPinLon(lon);
      setHasExplicitPin(hasInit);
      setCenterLat(lat);
      setCenterLon(lon);
      setPolygonVertices(toLatLonPoints(initialBoundaryPolygon));
      setPickMode((initialBoundaryPolygon?.length ?? 0) >= 3 && !hasInit ? 'polygon' : 'point');
      setSuggestions([]);
      setSuggestionsOpen(false);
      setHasSearchedOnce(false);
      void loadRemoteAirspaceZones()
        .then((loaded) => {
          setZones(loaded);
        })
        .catch(() => undefined);

      // Silently grab GPS proximity anchor if permission was already granted
      if (typeof navigator !== 'undefined' && navigator.geolocation && navigator.permissions?.query) {
        navigator.permissions
          .query({ name: 'geolocation' })
          .then((perm) => {
            if (perm.state === 'granted') {
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  setUserGpsCoords({
                    lat: Number(pos.coords.latitude.toFixed(6)),
                    lon: Number(pos.coords.longitude.toFixed(6)),
                  });
                },
                () => undefined,
                { maximumAge: 60000, timeout: 4000 },
              );
            }
          })
          .catch(() => undefined);
      }
    }
  }, [open, initialLatitude, initialLongitude]);

  // Close suggestions dropdown when clicking outside the search box
  useEffect(() => {
    if (!suggestionsOpen) return;
    const handleClickOutside = (event: globalThis.MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [suggestionsOpen]);

  // Track map container size accurately across dialog transition & viewport changes
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const updateSize = () => {
      const el = mapContainerRef.current;
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setMapSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h },
        );
      }
    };
    updateSize();
    rafId = requestAnimationFrame(updateSize);
    const el = mapContainerRef.current;
    const observer =
      el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    if (el && observer) {
      observer.observe(el);
    }
    window.addEventListener('resize', updateSize);
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [open]);

  // Request current device GPS
  const handleRequestMyGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        setUserGpsCoords({ lat, lon });
        setPinLat(lat);
        setPinLon(lon);
        setHasExplicitPin(true);
        setCenterLat(lat);
        setCenterLon(lon);
        setZoom(17);
      },
      () => {
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  // Drag and pan state
  const dragRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    startWorldX: number;
    startWorldY: number;
    moved: boolean;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    startWorldX: 0,
    startWorldY: 0,
    moved: false,
  });

  const polygonMetrics = calculatePolygonPerimeterAndArea(polygonVertices);
  const polygonCentroid = computePolygonCentroid(polygonVertices);
  const hasValidPolygon = polygonVertices.length >= 3 && polygonCentroid != null;
  const effectivePinLat = hasValidPolygon && !hasExplicitPin ? polygonCentroid.lat : pinLat;
  const effectivePinLon = hasValidPolygon && !hasExplicitPin ? polygonCentroid.lon : pinLon;

  const tileGrid = computeVisibleTileGrid(centerLat, centerLon, zoom, mapSize.width, mapSize.height);
  const { topLeftWorldX, topLeftWorldY } = tileGrid;
  const { x: pinPixelX, y: pinPixelY } = tileGrid.projectLatLon(effectivePinLat, effectivePinLon);

  // Mouse pan handlers
  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWorldX: lonToWorldX(centerLon, zoom),
      startWorldY: latToWorldY(centerLat, zoom),
      moved: false,
    };
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startClientX;
    const dy = e.clientY - dragRef.current.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }
    const newWorldX = dragRef.current.startWorldX - dx;
    const newWorldY = dragRef.current.startWorldY - dy;
    setCenterLat(worldYToLat(newWorldY, zoom));
    setCenterLon(worldXToLon(newWorldX, zoom));
  };

  const handleMouseUp = (e: MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;

    // If user clicked without dragging, update point pin or add polygon vertex
    if (!wasMoved && mapContainerRef.current) {
      const rect = mapContainerRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const picked = tileGrid.unprojectPixel(clickX, clickY);
      const newLat = Number(picked.lat.toFixed(6));
      const newLon = Number(picked.lon.toFixed(6));
      if (pickMode === 'polygon') {
        setPolygonVertices((prev) => [...prev, { lat: newLat, lon: newLon }]);
      } else {
        setPinLat(newLat);
        setPinLon(newLon);
        setHasExplicitPin(true);
      }
    }
  };

  // Mouse wheel zoom
  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      setZoom((z) => Math.min(19, z + 1));
    } else if (e.deltaY > 0) {
      setZoom((z) => Math.max(7, z - 1));
    }
  };

  // Fetch and rank nearby suggestions from local registry + proximity-biased Nominatim geocoder
  const fetchNearbySuggestions = useCallback(
    async (rawQuery: string, signal?: AbortSignal): Promise<LocationSuggestion[]> => {
      const trimmed = rawQuery.trim();
      if (!trimmed) return [];

      const anchorLat = userGpsCoords?.lat ?? mapCenterRef.current.lat;
      const anchorLon = userGpsCoords?.lon ?? mapCenterRef.current.lon;
      const normalizedQuery = normalizeSearchText(trimmed);

      const candidates: LocationSuggestion[] = [];

      // 1. Local Vietnam landmarks (buildings, factories, substations, campuses)
      for (const landmark of POPULAR_VIETNAM_LANDMARKS) {
        const haystack = normalizeSearchText(`${landmark.name} ${landmark.region} ${landmark.category}`);
        if (haystack.includes(normalizedQuery)) {
          const airspace = evaluateAirspace(landmark.latitude, landmark.longitude);
          candidates.push({
            id: `landmark-${landmark.name}-${landmark.latitude}`,
            title: landmark.name,
            subtitle: `${landmark.region} · ${landmark.category}`,
            lat: landmark.latitude,
            lon: landmark.longitude,
            distanceMeters: haversineDistanceMeters(anchorLat, anchorLon, landmark.latitude, landmark.longitude),
            isNoFly: airspace.classification === 'NO_FLY_ZONE',
            isRestricted: airspace.classification === 'RESTRICTED_ZONE',
          });
        }
      }

      // 2. Known airspace zones & airports (especially useful for queries like "sân bay")
      for (const zone of VIETNAM_AIRSPACE_ZONES) {
        const haystack = normalizeSearchText(`${zone.name} ${zone.region} ${zone.description} ${zone.zoneType}`);
        const matchesAirportAlias =
          (normalizedQuery.includes('san bay') || normalizedQuery.includes('airport')) &&
          haystack.includes('san bay');
        if (haystack.includes(normalizedQuery) || matchesAirportAlias) {
          candidates.push({
            id: `zone-${zone.code}`,
            title: zone.name,
            subtitle: `${zone.region} · ${zone.description}`,
            lat: zone.latitude,
            lon: zone.longitude,
            distanceMeters: haversineDistanceMeters(anchorLat, anchorLon, zone.latitude, zone.longitude),
            isNoFly: zone.zoneType === 'NO_FLY_ZONE',
            isRestricted: zone.zoneType === 'RESTRICTED_ZONE',
          });
        }
      }

      // 3. Nominatim OpenStreetMap search biased around user's GPS / current map view
      try {
        const delta = 0.55; // ~60km radius bias box around anchor
        const viewbox = `${(anchorLon - delta).toFixed(4)},${(anchorLat + delta).toFixed(4)},${(
          anchorLon + delta
        ).toFixed(4)},${(anchorLat - delta).toFixed(4)}`;
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&addressdetails=1&limit=8&viewbox=${encodeURIComponent(
          viewbox,
        )}&bounded=0&q=${encodeURIComponent(trimmed)}`;
        const res = await fetch(url, {
          headers: { 'Accept-Language': locale === 'vi' ? 'vi,en' : 'en,vi' },
          ...(signal ? { signal } : {}),
        });
        const data: Array<{
          place_id?: number;
          lat?: string;
          lon?: string;
          name?: string;
          display_name?: string;
        }> = await res.json();

        if (Array.isArray(data)) {
          for (const item of data) {
            const lat = Number(item.lat);
            const lon = Number(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const roundedLat = Number(lat.toFixed(6));
            const roundedLon = Number(lon.toFixed(6));
            const displayParts = (item.display_name ?? '').split(',').map((s) => s.trim()).filter(Boolean);
            const title = item.name?.trim() || displayParts[0] || trimmed;
            const subtitle = displayParts.slice(1, 5).join(', ') || item.display_name || '';

            const duplicate = candidates.some(
              (existing) =>
                haversineDistanceMeters(existing.lat, existing.lon, roundedLat, roundedLon) < 250 &&
                normalizeSearchText(existing.title).includes(normalizeSearchText(title).slice(0, 12)),
            );
            if (duplicate) continue;

            const airspace = evaluateAirspace(roundedLat, roundedLon);
            candidates.push({
              id: `osm-${item.place_id ?? `${roundedLat}-${roundedLon}`}`,
              title,
              subtitle,
              lat: roundedLat,
              lon: roundedLon,
              distanceMeters: haversineDistanceMeters(anchorLat, anchorLon, roundedLat, roundedLon),
              isNoFly: airspace.classification === 'NO_FLY_ZONE',
              isRestricted: airspace.classification === 'RESTRICTED_ZONE',
            });
          }
        }
      } catch {
        // Keep local landmark / zone matches if Nominatim is temporarily unavailable or aborted
      }

      candidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
      return candidates.slice(0, 8);
    },
    [locale, userGpsCoords],
  );

  // Live debounced autocomplete as user types
  useEffect(() => {
    if (!open) return;
    if (skipNextLiveSearchRef.current) {
      skipNextLiveSearchRef.current = false;
      return;
    }

    const trimmed = searchQuery.trim();
    if (!trimmed || trimmed.length < 2 || parseGoogleMapsCoordinates(trimmed)) {
      searchAbortRef.current?.abort();
      return;
    }

    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearchLoading(true);
      const results = await fetchNearbySuggestions(trimmed, controller.signal);
      if (!controller.signal.aborted) {
        setSuggestions(results);
        setSuggestionsOpen(true);
        setHasSearchedOnce(true);
        setSearchLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, searchQuery, fetchNearbySuggestions]);

  const handleSelectSuggestion = (item: LocationSuggestion) => {
    skipNextLiveSearchRef.current = true;
    setSearchQuery(item.title);
    setSuggestionsOpen(false);
    setPinLat(item.lat);
    setPinLon(item.lon);
    setHasExplicitPin(true);
    setCenterLat(item.lat);
    setCenterLon(item.lon);
    setZoom(17);
    setPlaceLabel(item.title);
  };

  // Search location via Google Maps link/coordinates or open ranked suggestions dropdown
  const handleSearchSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    const parsedFromUrl = parseGoogleMapsCoordinates(query);
    if (parsedFromUrl) {
      setSuggestionsOpen(false);
      setPinLat(parsedFromUrl.lat);
      setPinLon(parsedFromUrl.lon);
      setHasExplicitPin(true);
      setCenterLat(parsedFromUrl.lat);
      setCenterLon(parsedFromUrl.lon);
      setZoom(17);
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearchLoading(true);
    try {
      const results = await fetchNearbySuggestions(query, controller.signal);
      if (controller.signal.aborted) return;
      setSuggestions(results);
      setSuggestionsOpen(true);
      setHasSearchedOnce(true);
    } finally {
      if (!controller.signal.aborted) {
        setSearchLoading(false);
      }
    }
  };

  const tiles = tileGrid.tiles.filter(
    (t) => t.x >= 0 && t.x < Math.pow(2, zoom),
  );

  const localPointAirspace = evaluateAirspace(effectivePinLat, effectivePinLon, zones);
  const localPolygonAirspace = hasValidPolygon
    ? evaluateAirspacePolygon(polygonVertices, zones)
    : null;
  const localPinAirspace =
    localPolygonAirspace == null
      ? localPointAirspace
      : localPointAirspace.classification === 'NO_FLY_ZONE'
        ? localPointAirspace
        : localPolygonAirspace.classification === 'NO_FLY_ZONE'
          ? localPolygonAirspace
          : localPointAirspace.classification === 'RESTRICTED_ZONE'
            ? localPointAirspace
            : localPolygonAirspace;
  const remotePinAirspace = useRemoteAirspaceEvaluation(
    effectivePinLat,
    effectivePinLon,
    hasValidPolygon ? polygonVertices : undefined,
    open,
  );
  const pinAirspace = remotePinAirspace ?? localPinAirspace;
  const isPinNoFlyZone = pinAirspace.classification === 'NO_FLY_ZONE';
  const isPinRestrictedZone = pinAirspace.classification === 'RESTRICTED_ZONE';
  const isPinOutsidePolygon =
    hasValidPolygon && !isPointInPolygon(polygonVertices, effectivePinLat, effectivePinLon);
  const polygonIncomplete =
    (pickMode === 'polygon' && polygonVertices.length < 3) ||
    (polygonVertices.length > 0 && polygonVertices.length < 3);
  const matchingZone = pinAirspace.matchingZones[0];
  const readableZoneName = formatReadableAirspaceZoneName(
    matchingZone?.name,
    matchingZone?.code,
  );
  const locationBanner = useMemo(() => {
    const isVi = locale === 'vi';
    if (isPinNoFlyZone) {
      return {
        severity: 'error' as const,
        message: readableZoneName
          ? isVi
            ? `Vùng cấm bay (${readableZoneName}) — di chuyển ra ngoài vùng đỏ.`
            : `No-Fly Zone (${readableZoneName}) — move outside the red area.`
          : isVi
            ? 'Vùng cấm bay — di chuyển ra ngoài vùng đỏ.'
            : 'No-Fly Zone — move outside the red area.',
      };
    }
    if (isPinOutsidePolygon) {
      return {
        severity: 'error' as const,
        message: isVi
          ? 'Điểm GPS phải nằm bên trong vùng khoanh.'
          : 'GPS point must be inside the polygon boundary.',
      };
    }
    if (isPinRestrictedZone) {
      return {
        severity: 'warning' as const,
        message: readableZoneName
          ? isVi
            ? `Vùng hạn chế bay (${readableZoneName}) — áp dụng quy định hạn chế riêng.`
            : `Restricted Zone (${readableZoneName}) — special airspace restrictions apply.`
          : isVi
            ? 'Vùng hạn chế bay — áp dụng quy định hạn chế riêng.'
            : 'Restricted Zone — special airspace restrictions apply.',
      };
    }
    return null;
  }, [isPinNoFlyZone, isPinOutsidePolygon, isPinRestrictedZone, locale, readableZoneName]);

  const handleConfirm = () => {
    if (isPinNoFlyZone || isPinOutsidePolygon || polygonIncomplete) return;
    if (hasValidPolygon) {
      onApplyCoordinates(effectivePinLat, effectivePinLon, placeLabel || undefined, {
        boundaryPolygon: toGeoPointDtos(polygonVertices),
        footprintAreaSquareMeters:
          polygonMetrics.areaSquareMeters > 0
            ? Number(polygonMetrics.areaSquareMeters.toFixed(2))
            : null,
      });
      onClose();
      return;
    }
    onApplyCoordinates(
      effectivePinLat,
      effectivePinLon,
      placeLabel || undefined,
      (initialBoundaryPolygon?.length ?? 0) > 0
        ? { boundaryPolygon: [], footprintAreaSquareMeters: null }
        : undefined,
    );
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <PlaceRounded sx={{ color: 'error.main', fontSize: 24 }} />
          <Box>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.2 }}>
              {t('Pick location on Google Maps')}
            </Typography>
          </Box>
        </Box>
        <IconButton size="small" onClick={onClose} aria-label={t('Close')}>
          <CloseRounded />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          {/* SEARCH BAR & GPS CURRENT BUTTON */}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} component="form" onSubmit={handleSearchSubmit}>
            <Box ref={searchContainerRef} sx={{ position: 'relative', flex: 1 }}>
              <TextField
                size="small"
                fullWidth
                placeholder={t('Search address, building name, or paste a Google Maps link...')}
                value={searchQuery}
                onChange={(e) => {
                  const next = e.target.value;
                  setSearchQuery(next);
                  const trimmedNext = next.trim();
                  if (!trimmedNext || trimmedNext.length < 2 || parseGoogleMapsCoordinates(trimmedNext)) {
                    setSuggestions([]);
                    setSuggestionsOpen(false);
                    setHasSearchedOnce(false);
                  }
                }}
                onFocus={() => {
                  if (suggestions.length > 0 || (hasSearchedOnce && searchQuery.trim().length >= 2)) {
                    setSuggestionsOpen(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSuggestionsOpen(false);
                  }
                }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRounded sx={{ fontSize: 18, color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        {searchLoading ? (
                          <CircularProgress size={16} />
                        ) : searchQuery ? (
                          <IconButton
                            size="small"
                            aria-label={t('Clear search')}
                            onClick={() => {
                              setSearchQuery('');
                              setSuggestions([]);
                              setSuggestionsOpen(false);
                              setHasSearchedOnce(false);
                            }}
                          >
                            <ClearRounded sx={{ fontSize: 16 }} />
                          </IconButton>
                        ) : null}
                      </InputAdornment>
                    ),
                  },
                }}
              />

              {suggestionsOpen && (suggestions.length > 0 || (hasSearchedOnce && !searchLoading)) && (
                <Paper
                  elevation={8}
                  sx={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: 0,
                    right: 0,
                    zIndex: 50,
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'divider',
                    maxHeight: 280,
                    overflowY: 'auto',
                  }}
                >
                  {suggestions.length === 0 ? (
                    <Box sx={{ px: 2, py: 1.5 }}>
                      <Typography variant="body2" color="text.secondary">
                        {t('No matching locations found nearby. Try another search term or paste a Google Maps link.')}
                      </Typography>
                    </Box>
                  ) : (
                    <List dense disablePadding>
                      {suggestions.map((item) => (
                        <ListItemButton
                          key={item.id}
                          onClick={() => handleSelectSuggestion(item)}
                          divider
                          sx={{
                            py: 1,
                            px: 1.5,
                            alignItems: 'flex-start',
                            '&:last-child': { borderBottom: 'none' },
                          }}
                        >
                          <PlaceRounded
                            sx={{
                              fontSize: 18,
                              mt: 0.25,
                              mr: 1,
                              flexShrink: 0,
                              color: item.isNoFly
                                ? 'error.main'
                                : item.isRestricted
                                  ? 'warning.main'
                                  : 'primary.main',
                            }}
                          />
                          <ListItemText
                            primary={
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                  {item.title}
                                </Typography>
                                <Chip
                                  size="small"
                                  label={formatDistanceLabel(item.distanceMeters)}
                                  sx={{
                                    height: 20,
                                    fontSize: '0.7rem',
                                    fontWeight: 600,
                                    bgcolor: 'action.hover',
                                  }}
                                />
                                {item.isNoFly && (
                                  <Chip
                                    size="small"
                                    color="error"
                                    label={t('No-Fly Zone')}
                                    sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
                                  />
                                )}
                                {!item.isNoFly && item.isRestricted && (
                                  <Chip
                                    size="small"
                                    color="warning"
                                    label={t('Restricted Zone')}
                                    sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
                                  />
                                )}
                              </Box>
                            }
                            secondary={
                              item.subtitle ? (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{
                                    display: '-webkit-box',
                                    WebkitLineClamp: 1,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                  }}
                                >
                                  {item.subtitle}
                                </Typography>
                              ) : null
                            }
                          />
                        </ListItemButton>
                      ))}
                    </List>
                  )}
                </Paper>
              )}
            </Box>
            <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
              <Button
                variant="outlined"
                size="small"
                type="submit"
                disabled={searchLoading || !searchQuery.trim()}
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
              >
                {t('Search')}
              </Button>
              <Button
                variant="contained"
                size="small"
                startIcon={gpsLoading ? <CircularProgress size={14} color="inherit" /> : <MyLocationRounded sx={{ fontSize: 16 }} />}
                onClick={handleRequestMyGps}
                disabled={gpsLoading}
                sx={{
                  bgcolor: '#0284c7',
                  '&:hover': { bgcolor: '#0369a1' },
                  textTransform: 'none',
                  fontWeight: 600,
                  borderRadius: '8px',
                  whiteSpace: 'nowrap',
                }}
              >
                {t('My GPS location')}
              </Button>
            </Stack>
          </Stack>

          {/* MODE TOGGLE & POLYGON TOOLS */}
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
          >
            <Stack direction="row" spacing={0.75}>
              <Button
                size="small"
                variant={pickMode === 'point' ? 'contained' : 'outlined'}
                startIcon={<PlaceRounded sx={{ fontSize: 15 }} />}
                onClick={() => setPickMode('point')}
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', boxShadow: 'none' }}
              >
                {locale === 'vi' ? 'Chấm điểm GPS' : 'Point GPS'}
              </Button>
              <Button
                size="small"
                variant={pickMode === 'polygon' ? 'contained' : 'outlined'}
                startIcon={<PolylineOutlined sx={{ fontSize: 15 }} />}
                onClick={() => setPickMode('polygon')}
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', boxShadow: 'none' }}
              >
                {locale === 'vi' ? 'Khoanh vùng (Polygon)' : 'Polygon Boundary'}
              </Button>
            </Stack>

            {(pickMode === 'polygon' || polygonVertices.length > 0) && (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography
                  variant="caption"
                  sx={{
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    color: polygonVertices.length >= 3 ? 'primary.main' : 'text.secondary',
                  }}
                >
                  {polygonVertices.length} {locale === 'vi' ? 'đỉnh' : 'pts'}
                </Typography>
                {polygonVertices.length >= 3 && (
                  <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    · {Math.round(polygonMetrics.areaSquareMeters).toLocaleString()} m² · {Math.round(polygonMetrics.perimeterMeters).toLocaleString()} m
                  </Typography>
                )}
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<UndoRounded sx={{ fontSize: 15 }} />}
                  disabled={polygonVertices.length === 0}
                  onClick={() => setPolygonVertices((prev) => prev.slice(0, -1))}
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
                >
                  {locale === 'vi' ? 'Hoàn tác' : 'Undo'}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteOutlineRounded sx={{ fontSize: 15 }} />}
                  disabled={polygonVertices.length === 0}
                  onClick={() => setPolygonVertices([])}
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
                >
                  {locale === 'vi' ? 'Xóa vùng' : 'Clear'}
                </Button>
              </Stack>
            )}
          </Stack>

          {/* INTERACTIVE MAP CONTAINER */}
          <Box
            ref={mapContainerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleWheel}
            sx={{
              position: 'relative',
              height: 390,
              width: '100%',
              bgcolor: '#e5e7eb',
              overflow: 'hidden',
              borderRadius: '10px',
              border: '1.5px solid',
              borderColor: 'divider',
              cursor: dragRef.current.active ? 'grabbing' : 'grab',
              userSelect: 'none',
            }}
          >
            {/* Google Maps Tiles */}
            {tiles.map((tile) => (
              <img
                key={`${mapLayer}-${tile.key}`}
                src={slippyTileUrl(
                  tile.z,
                  tile.wrappedX,
                  tile.y,
                  mapLayer === 'm' ? 'roadmap' : 'satellite_hybrid',
                  mapLang,
                )}
                alt=""
                draggable={false}
                decoding="async"
                style={{
                  position: 'absolute',
                  left: `${tile.left}px`,
                  top: `${tile.top}px`,
                  width: `${TILE_SIZE}px`,
                  height: `${TILE_SIZE}px`,
                  pointerEvents: 'none',
                }}
              />
            ))}

            {/* BQP official cambay.mod.gov.vn PMTiles vector overlay (18,716 zones, z0-z11) */}
            {(showNoFlyZones || showRestrictedZones) && (
              <CambayTileCanvasOverlay
                width={mapSize.width}
                height={mapSize.height}
                zoom={zoom}
                topLeftWorldX={topLeftWorldX}
                topLeftWorldY={topLeftWorldY}
                visibleLayerIds={visibleLayerIds}
                zIndex={6}
              />
            )}

            {/* Asset Boundary Polygon SVG Overlay */}
            <svg
              width={mapSize.width}
              height={mapSize.height}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                pointerEvents: 'none',
                zIndex: 10,
              }}
            >
              {renderAssetBoundaryShapes(
                polygonVertices,
                tileGrid.projectLatLon,
                pinAirspace.classification,
                true,
                isPinOutsidePolygon,
              )}
            </svg>

            {/* THE MOVABLE PIN (KIM ĐỊNH VỊ CÔNG TRÌNH) */}
            <LocationPinMarker left={pinPixelX} top={pinPixelY} />

            {/* MAP CONTROLS (+ / - ZOOM, SATELLITE TOGGLE, RE-CENTER) */}
            <Stack
              spacing={0.5}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              sx={{
                position: 'absolute',
                right: 12,
                top: 12,
                zIndex: 30,
              }}
            >
              <Tooltip title={mapLayer === 'm' ? t('Satellite view') : t('Map view')}>
                <IconButton
                  size="small"
                  onClick={() => setMapLayer((prev) => (prev === 'm' ? 'y' : 'm'))}
                  sx={{ bgcolor: '#ffffff', boxShadow: 2, '&:hover': { bgcolor: '#f8fafc' } }}
                >
                  {mapLayer === 'm' ? <SatelliteAltOutlined fontSize="small" /> : <MapOutlined fontSize="small" />}
                </IconButton>
              </Tooltip>
              <Tooltip title={t('Zoom in')}>
                <IconButton
                  size="small"
                  onClick={() => setZoom((z) => Math.min(19, z + 1))}
                  sx={{ bgcolor: '#ffffff', boxShadow: 2, '&:hover': { bgcolor: '#f8fafc' } }}
                >
                  <AddRounded fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t('Zoom out')}>
                <IconButton
                  size="small"
                  onClick={() => setZoom((z) => Math.max(7, z - 1))}
                  sx={{ bgcolor: '#ffffff', boxShadow: 2, '&:hover': { bgcolor: '#f8fafc' } }}
                >
                  <RemoveRounded fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t('Center map on pin')}>
                <IconButton
                  size="small"
                  onClick={() => {
                    setCenterLat(effectivePinLat);
                    setCenterLon(effectivePinLon);
                  }}
                  sx={{ bgcolor: '#ffffff', boxShadow: 2, '&:hover': { bgcolor: '#f8fafc' } }}
                >
                  <PlaceRounded fontSize="small" sx={{ color: '#ef4444' }} />
                </IconButton>
              </Tooltip>
            </Stack>

            {/* Airspace Zone Show/Hide Legend Controls */}
            <Box
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              sx={{
                position: 'absolute',
                left: 10,
                bottom: 10,
                zIndex: 30,
                px: 0.45,
                py: 0.35,
                borderRadius: '8px',
                bgcolor: 'rgba(255, 255, 255, 0.92)',
                border: '1px solid rgba(15, 23, 42, 0.12)',
                backdropFilter: 'blur(8px)',
                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
              }}
            >
              <AirspaceZoneVisibilityControls
                showNoFlyZones={showNoFlyZones}
                showRestrictedZones={showRestrictedZones}
                onToggleNoFlyZones={() => setShowNoFlyZones((prev) => !prev)}
                onToggleRestrictedZones={() => setShowRestrictedZones((prev) => !prev)}
                locale={locale}
              />
            </Box>
          </Box>

          {locationBanner && (
            <Alert
              severity={locationBanner.severity}
              sx={(theme) => {
                const tone =
                  locationBanner.severity === 'error'
                    ? theme.palette.error.main
                    : theme.palette.warning.main;
                return {
                  borderRadius: '10px',
                  py: 0.75,
                  '&&': {
                    bgcolor: alpha(tone, 0.08),
                    borderColor: alpha(tone, 0.35),
                  },
                };
              }}
            >
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: locationBanner.severity === 'error' ? 'error.dark' : 'warning.dark',
                  lineHeight: 1.35,
                }}
              >
                {locationBanner.message}
              </Typography>
            </Alert>
          )}
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: 2,
          py: 1.5,
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 1.5,
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          {polygonIncomplete ? (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {locale === 'vi' ? 'Chọn ít nhất 3 điểm trên bản đồ' : 'Click at least 3 points on map'}
            </Typography>
          ) : !locationBanner && placeLabel ? (
            <Typography
              variant="caption"
              noWrap
              sx={{ fontWeight: 600, display: 'block', color: 'text.secondary' }}
            >
              {placeLabel}
            </Typography>
          ) : null}
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <Button onClick={onClose} color="inherit" sx={{ textTransform: 'none', fontWeight: 600 }}>
            {t('Close')}
          </Button>
          <Button
            variant="contained"
            size="medium"
            startIcon={<CheckRounded />}
            disabled={isPinNoFlyZone || isPinOutsidePolygon || polygonIncomplete}
            onClick={handleConfirm}
            sx={{
              borderRadius: '8px',
              px: 2.5,
              bgcolor: 'primary.main',
              fontWeight: 700,
              textTransform: 'none',
              boxShadow: 'none',
              '&:hover': { bgcolor: 'primary.dark' },
            }}
          >
            {t('Confirm this location')}
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
