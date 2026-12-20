import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  Box,
  Button,
  ButtonGroup,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import MyLocationRounded from '@mui/icons-material/MyLocationRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import {
  toLatLonPoints,
  type GeoPointDto,
} from '@/shared/airspace/airspaceZones';
import {
  computeVisibleTileGrid,
  latToWorldY,
  lonToWorldX,
  slippyTileUrl,
  worldXToLon,
  worldYToLat,
} from '@/shared/airspace/webMercator';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export interface CleanMapMarker {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
  ariaLabel: string;
  color: string;
  variant?: 'pill' | 'pin' | undefined;
  selected?: boolean | undefined;
  onClick?: (() => void) | undefined;
}

export interface CleanTileMapViewProps {
  centerLat: number;
  centerLon: number;
  resetLat?: number | undefined;
  resetLon?: number | undefined;
  mapStyle: 'satellite' | 'street';
  markers: CleanMapMarker[];
  boundaryPolygon?: GeoPointDto[] | null | undefined;
  width?: number | undefined;
  height?: number | undefined;
  initialZoom?: number | undefined;
  focusNonce?: number | undefined;
  title?: string | undefined;
  testId?: string | undefined;
  minHeight?: number | undefined;
  maxHeight?: number | undefined;
}

const DEFAULT_MIN_ZOOM = 15;
const DEFAULT_MAX_ZOOM = 20;

export function CleanTileMapView({
  centerLat,
  centerLon,
  resetLat,
  resetLon,
  mapStyle,
  markers,
  boundaryPolygon,
  width = 680,
  height = 360,
  initialZoom = 18,
  focusNonce = 0,
  title,
  testId,
  minHeight = 280,
  maxHeight = 400,
}: CleanTileMapViewProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState<number>(initialZoom);
  const [customCenter, setCustomCenter] = useState<{ lat: number; lon: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [prevFocusNonce, setPrevFocusNonce] = useState(focusNonce);
  if (prevFocusNonce !== focusNonce) {
    setPrevFocusNonce(focusNonce);
    setCustomCenter(null);
  }

  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (Math.abs(event.deltaY) < 4) return;
      setZoom((z) =>
        event.deltaY < 0
          ? Math.min(DEFAULT_MAX_ZOOM, z + 1)
          : Math.max(DEFAULT_MIN_ZOOM, z - 1),
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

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

  const activeLat = customCenter?.lat ?? centerLat;
  const activeLon = customCenter?.lon ?? centerLon;
  const tileGrid = computeVisibleTileGrid(activeLat, activeLon, zoom, width, height);
  const { worldCenterX: centerWorldX, worldCenterY: centerWorldY, topLeftWorldX, topLeftWorldY } =
    tileGrid;
  const tileStyle = mapStyle === 'satellite' ? 'satellite' : 'street_clean';
  const tiles = tileGrid.tiles.map((t) => ({
    ...t,
    key: `${mapStyle}-${t.key}`,
    url: slippyTileUrl(t.z, t.wrappedX, t.y, tileStyle, 'vi'),
  }));

  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    dragRef.current = {
      active: true,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startWorldX: centerWorldX,
      startWorldY: centerWorldY,
      moved: false,
    };
  };

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const rawDx = event.clientX - dragRef.current.startClientX;
    const rawDy = event.clientY - dragRef.current.startClientY;
    if (!dragRef.current.moved && Math.hypot(rawDx, rawDy) > 4) {
      dragRef.current.moved = true;
      setIsDragging(true);
    }
    if (dragRef.current.moved) {
      const rect = event.currentTarget.getBoundingClientRect();
      const scaleX = width / (rect.width || width);
      const scaleY = height / (rect.height || height);
      const nextWorldX = dragRef.current.startWorldX - rawDx * scaleX;
      const nextWorldY = dragRef.current.startWorldY - rawDy * scaleY;
      setCustomCenter({
        lat: Number(worldYToLat(nextWorldY, zoom).toFixed(6)),
        lon: Number(worldXToLon(nextWorldX, zoom).toFixed(6)),
      });
    }
  };

  const handleMouseUpOrLeave = () => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      setIsDragging(false);
    }
  };

  const boundaryPoints = toLatLonPoints(boundaryPolygon);
  const boundaryPointsAttr =
    boundaryPoints.length >= 3
      ? boundaryPoints
          .map((pt) => {
            const px = lonToWorldX(pt.lon, zoom) - topLeftWorldX;
            const py = latToWorldY(pt.lat, zoom) - topLeftWorldY;
            return `${px.toFixed(1)},${py.toFixed(1)}`;
          })
          .join(' ')
      : '';

  return (
    <Box
      ref={surfaceRef}
      title={title}
      data-testid={testId}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUpOrLeave}
      onMouseLeave={handleMouseUpOrLeave}
      sx={{
        position: 'relative',
        width: '100%',
        aspectRatio: `${width} / ${height}`,
        minHeight,
        maxHeight,
        borderRadius: '10px',
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: '#1e293b',
        cursor: isDragging ? 'grabbing' : 'grab',
        userSelect: 'none',
        overscrollBehavior: 'contain',
        touchAction: 'none',
      }}
    >
      <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {tiles.map((tile) => (
          <Box
            key={tile.key}
            component="img"
            src={tile.url}
            alt=""
            draggable={false}
            sx={{
              position: 'absolute',
              left: `${(tile.left / width) * 100}%`,
              top: `${(tile.top / height) * 100}%`,
              width: `${(256 / width) * 100}%`,
              height: `${(256 / height) * 100}%`,
              objectFit: 'fill',
            }}
          />
        ))}
      </Box>

      {boundaryPointsAttr && (
        <Box
          component="svg"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 2,
          }}
        >
          <polygon
            data-testid="asset-boundary-polygon"
            points={boundaryPointsAttr}
            fill="rgba(56, 189, 248, 0.16)"
            stroke="#38bdf8"
            strokeWidth={2.25}
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
        </Box>
      )}

      {markers.map((marker) => {
        const px = lonToWorldX(marker.longitude, zoom) - topLeftWorldX;
        const py = latToWorldY(marker.latitude, zoom) - topLeftWorldY;
        const leftPct = (px / width) * 100;
        const topPct = (py / height) * 100;
        const isSelected = Boolean(marker.selected);

        if (marker.variant === 'pin') {
          return (
            <Box
              key={marker.id}
              component="button"
              type="button"
              title={marker.label}
              aria-label={marker.ariaLabel}
              onMouseDown={(e: MouseEvent<HTMLButtonElement>) => e.stopPropagation()}
              onClick={(e: MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                marker.onClick?.();
              }}
              sx={{
                position: 'absolute',
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transform: 'translate(-50%, -100%)',
                zIndex: isSelected ? 5 : 3,
                p: 0,
                border: 'none',
                bgcolor: 'transparent',
                cursor: marker.onClick ? 'pointer' : 'default',
                lineHeight: 0,
                filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45))',
              }}
            >
              <svg width="28" height="38" viewBox="0 0 28 38" fill="none" aria-hidden="true">
                <path
                  d="M14 0C6.268 0 0 6.268 0 14c0 10.5 14 24 14 24s14-13.5 14-24C28 6.268 21.732 0 14 0z"
                  fill={marker.color || '#EA4335'}
                />
                <circle cx="14" cy="14" r="5.5" fill="#B31412" />
              </svg>
            </Box>
          );
        }

        return (
          <Box
            key={marker.id}
            component="button"
            type="button"
            aria-label={marker.ariaLabel}
            aria-pressed={isSelected}
            onMouseDown={(e: MouseEvent<HTMLButtonElement>) => e.stopPropagation()}
            onClick={(e: MouseEvent<HTMLButtonElement>) => {
              e.stopPropagation();
              marker.onClick?.();
            }}
            sx={{
              position: 'absolute',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: isSelected ? 5 : 3,
              border: '2px solid #ffffff',
              bgcolor: marker.color,
              color: '#ffffff',
              px: 1,
              py: 0.35,
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700,
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              cursor: marker.onClick ? 'pointer' : 'default',
              boxShadow: isSelected
                ? '0 0 0 4px rgba(59, 130, 246, 0.55), 0 4px 12px rgba(0, 0, 0, 0.4)'
                : '0 2px 6px rgba(0, 0, 0, 0.35)',
              transition: 'transform 0.12s ease, box-shadow 0.12s ease',
              ...(marker.onClick
                ? {
                    '&:hover': {
                      transform: 'translate(-50%, -50%) scale(1.06)',
                    },
                  }
                : {}),
            }}
          >
            {marker.label}
          </Box>
        );
      })}

      <Paper
        elevation={2}
        onMouseDown={(e) => e.stopPropagation()}
        sx={{
          position: 'absolute',
          right: 10,
          bottom: 10,
          zIndex: 6,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '8px',
          overflow: 'hidden',
          bgcolor: 'background.paper',
        }}
      >
        <Tooltip title="Zoom in">
          <IconButton
            size="small"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(DEFAULT_MAX_ZOOM, z + 1))}
            disabled={zoom >= DEFAULT_MAX_ZOOM}
          >
            <AddRounded fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Zoom out">
          <IconButton
            size="small"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(DEFAULT_MIN_ZOOM, z - 1))}
            disabled={zoom <= DEFAULT_MIN_ZOOM}
          >
            <RemoveRounded fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Reset view">
          <IconButton
            size="small"
            aria-label="Reset map view"
            onClick={() => {
              setCustomCenter({
                lat: resetLat ?? centerLat,
                lon: resetLon ?? centerLon,
              });
              setZoom(initialZoom);
            }}
          >
            <MyLocationRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Paper>
    </Box>
  );
}

export interface EvidenceGpsMapDialogProps {
  open: boolean;
  onClose: () => void;
  fileName: string;
  latitude: number;
  longitude: number;
  captureTime?: string | null | undefined;
  locationDescription?: string | null | undefined;
  assetBoundaryPolygon?: GeoPointDto[] | null | undefined;
}

function formatDmsDecimalLabel(latitude: number, longitude: number): string {
  const latDir = latitude >= 0 ? 'N' : 'S';
  const lonDir = longitude >= 0 ? 'E' : 'W';
  return `${Math.abs(latitude).toFixed(6)}° ${latDir}, ${Math.abs(longitude).toFixed(6)}° ${lonDir}`;
}

export function EvidenceGpsMapDialog({
  open,
  onClose,
  fileName,
  latitude,
  longitude,
  captureTime,
  locationDescription,
  assetBoundaryPolygon,
}: EvidenceGpsMapDialogProps) {
  const { t } = useLocale();
  const [mapMode, setMapMode] = useState<'satellite' | 'street'>('satellite');

  const coordLabel = formatDmsDecimalLabel(latitude, longitude);
  const externalUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1.5,
          pb: 1,
        }}
      >
        <Box component="span" sx={{ minWidth: 0 }}>
          <Typography
            component="span"
            variant="h6"
            sx={{ display: 'block', fontWeight: 700, fontSize: '1.05rem' }}
          >
            {t('Capture location on map')}
          </Typography>
          <Typography
            component="span"
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', wordBreak: 'break-word', mt: 0.25 }}
          >
            {fileName}
          </Typography>
        </Box>
        <IconButton size="small" aria-label={t('Close')} onClick={onClose}>
          <CloseRounded fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{
              alignItems: { xs: 'flex-start', sm: 'center' },
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 1,
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                icon={<PlaceOutlined sx={{ fontSize: 15 }} />}
                label={coordLabel}
                sx={{ fontWeight: 600 }}
              />
              {captureTime && (
                <Typography variant="caption" color="text.secondary">
                  {t('Captured')} {captureTime}
                </Typography>
              )}
            </Stack>

            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <ButtonGroup size="small" variant="outlined">
                <Button
                  variant={mapMode === 'satellite' ? 'contained' : 'outlined'}
                  onClick={() => setMapMode('satellite')}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  {t('Satellite')}
                </Button>
                <Button
                  variant={mapMode === 'street' ? 'contained' : 'outlined'}
                  onClick={() => setMapMode('street')}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  {t('Street map')}
                </Button>
              </ButtonGroup>

              <Button
                component="a"
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                size="small"
                variant="outlined"
                endIcon={<OpenInNewRounded sx={{ fontSize: 15 }} />}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                {t('Open in Google Maps')}
              </Button>
            </Stack>
          </Stack>

          {locationDescription && (
            <Typography variant="body2" color="text.secondary">
              {locationDescription}
            </Typography>
          )}

          <CleanTileMapView
            centerLat={latitude}
            centerLon={longitude}
            mapStyle={mapMode}
            boundaryPolygon={assetBoundaryPolygon}
            title={`Map location for ${fileName}`}
            testId="evidence-gps-map-surface"
            width={760}
            height={420}
            minHeight={320}
            maxHeight={420}
            markers={[
              {
                id: 'capture',
                latitude,
                longitude,
                label: fileName,
                ariaLabel: `Capture pin ${fileName}`,
                color: '#dc2626',
                selected: true,
              },
            ]}
          />
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} sx={{ textTransform: 'none', fontWeight: 600 }}>
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
