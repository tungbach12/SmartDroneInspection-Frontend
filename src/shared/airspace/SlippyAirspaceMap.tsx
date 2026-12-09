import AddIcon from '@mui/icons-material/Add';
import LayersIcon from '@mui/icons-material/Layers';
import RemoveIcon from '@mui/icons-material/Remove';
import { Box, Button, ButtonGroup, IconButton, Tooltip } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { BqpAirspaceLegend, type AirspaceLegendItem } from './BqpAirspaceLegend';
import { CambayTileCanvasOverlay } from './CambayTileCanvasOverlay';
import { useSlippyMapViewport, type LatLonCoord } from './useSlippyMapViewport';
import { slippyTileUrl, type SlippyMapTileStyle } from './webMercator';

export interface SlippyMapRenderContext {
  width: number;
  height: number;
  zoom: number;
  center: LatLonCoord;
  projectLatLon: (lat: number, lon: number) => { x: number; y: number };
  unprojectPixel: (px: number, py: number) => { lat: number; lon: number };
}

export interface SlippyAirspaceMapProps {
  center: LatLonCoord;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  onCenterChange?: ((next: LatLonCoord) => void) | undefined;
  onZoomChange?: ((nextZoom: number) => void) | undefined;
  onUserPan?: (() => void) | undefined;
  onMapClick?:
    | ((coord: LatLonCoord, event: React.MouseEvent<HTMLDivElement>) => void)
    | undefined;
  tileStyle?: SlippyMapTileStyle;
  onTileStyleChange?: ((style: SlippyMapTileStyle) => void) | undefined;
  styleOptions?: Array<{ value: SlippyMapTileStyle; label: string }>;
  language?: string;
  showBqpOverlay?: boolean;
  showBqpDefaultLegendItems?: boolean;
  bqpVisibleLayerIds?: ReadonlySet<import('./cambayTilesClient').CambayLayerId> | undefined;
  bqpFillOpacityScale?: number | undefined;
  showControls?: boolean;
  wheelZoom?: boolean;
  showLegend?: boolean;
  legendDarkSurface?: boolean;
  controlsLight?: boolean;
  legendItems?: AirspaceLegendItem[] | undefined;
  legendLeadingNode?: ReactNode;
  legendBorderTone?: 'error' | 'warning' | 'none' | undefined;
  height?: number | string | undefined;
  fallbackWidth?: number | undefined;
  fallbackHeight?: number | undefined;
  testId?: string | undefined;
  cursor?: string | undefined;
  sx?: SxProps<Theme> | undefined;
  topLeftOverlay?: ReactNode;
  topRightExtraControls?: ReactNode;
  bottomLeftOverlay?: ReactNode;
  bottomRightOverlay?: ReactNode;
  renderSvgLayer?: (ctx: SlippyMapRenderContext) => ReactNode;
  renderMarkers?: (ctx: SlippyMapRenderContext) => ReactNode;
}

const DEFAULT_STYLE_OPTIONS: Array<{ value: SlippyMapTileStyle; label: string }> = [
  { value: 'roadmap', label: 'Bản đồ' },
  { value: 'satellite_hybrid', label: 'Vệ tinh' },
];

export function SlippyAirspaceMap({
  center,
  zoom,
  minZoom = 5,
  maxZoom = 20,
  onCenterChange,
  onZoomChange,
  onUserPan,
  onMapClick,
  tileStyle = 'satellite_hybrid',
  onTileStyleChange,
  styleOptions = DEFAULT_STYLE_OPTIONS,
  language = 'vi',
  showBqpOverlay = true,
  showBqpDefaultLegendItems,
  bqpVisibleLayerIds,
  bqpFillOpacityScale,
  showControls = true,
  wheelZoom = true,
  showLegend = true,
  legendDarkSurface = true,
  controlsLight = false,
  legendItems,
  legendLeadingNode,
  legendBorderTone,
  height = 380,
  fallbackWidth = 680,
  fallbackHeight = 360,
  testId,
  cursor,
  sx,
  topLeftOverlay,
  topRightExtraControls,
  bottomLeftOverlay,
  bottomRightOverlay,
  renderSvgLayer,
  renderMarkers,
}: SlippyAirspaceMapProps) {
  const {
    containerRef,
    width,
    height: viewportHeight,
    grid,
    isDragging,
    zoomIn,
    zoomOut,
    surfaceHandlers,
  } = useSlippyMapViewport({
    center,
    zoom,
    minZoom,
    maxZoom,
    wheelZoom,
    fallbackWidth,
    fallbackHeight,
    onCenterChange,
    onZoomChange,
    onUserPan,
    onMapClick,
  });

  const isLightTileStyle =
    tileStyle === 'roadmap' || tileStyle === 'street_clean' || tileStyle === 'osm';
  const zoomInLabel = language.startsWith('vi') ? 'Phóng to' : 'Zoom in';
  const zoomOutLabel = language.startsWith('vi') ? 'Thu nhỏ' : 'Zoom out';

  const renderContext: SlippyMapRenderContext = {
    width,
    height: viewportHeight,
    zoom,
    center,
    projectLatLon: grid.projectLatLon,
    unprojectPixel: grid.unprojectPixel,
  };

  return (
    <Box
      ref={containerRef}
      data-testid={testId}
      {...surfaceHandlers}
      sx={{
        position: 'relative',
        width: '100%',
        height,
        overflow: 'hidden',
        borderRadius: 2,
        bgcolor: isLightTileStyle ? '#e5e7eb' : '#0f172a',
        userSelect: 'none',
        cursor: cursor ?? (isDragging ? 'grabbing' : onMapClick ? 'crosshair' : 'grab'),
        ...sx,
      }}
    >
      {/* Keep tile <img> elements as direct children of containerRef so testing helpers inspecting img.parentElement work uniformly */}
      {grid.tiles.map((tile) => (
        <img
          key={tile.key}
          src={slippyTileUrl(tile.z, tile.wrappedX, tile.y, tileStyle, language)}
          alt=""
          draggable={false}
          decoding="async"
          style={{
            position: 'absolute',
            left: tile.left,
            top: tile.top,
            width: 256,
            height: 256,
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        />
      ))}

      {showBqpOverlay && (
        <CambayTileCanvasOverlay
          width={width}
          height={viewportHeight}
          zoom={zoom}
          topLeftWorldX={grid.topLeftWorldX}
          topLeftWorldY={grid.topLeftWorldY}
          visibleLayerIds={bqpVisibleLayerIds}
          fillOpacityScale={bqpFillOpacityScale}
          zIndex={2}
        />
      )}

      {renderSvgLayer && (
        <svg
          width={width}
          height={viewportHeight}
          viewBox={`0 0 ${width} ${viewportHeight}`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        >
          {renderSvgLayer(renderContext)}
        </svg>
      )}

      {renderMarkers && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 4,
          }}
        >
          {renderMarkers(renderContext)}
        </Box>
      )}

      {topLeftOverlay && (
        <Box
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          sx={{
            position: 'absolute',
            top: 10,
            left: 10,
            zIndex: 5,
            maxWidth: 'calc(100% - 170px)',
          }}
        >
          {topLeftOverlay}
        </Box>
      )}

      {(showControls || topRightExtraControls) && (
        <Box
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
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
          {showControls && onTileStyleChange && styleOptions.length > 0 && (
            <ButtonGroup
              size="small"
              variant="contained"
              sx={{
                bgcolor: controlsLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(15, 23, 42, 0.88)',
                backdropFilter: controlsLight ? 'blur(8px)' : undefined,
                border: controlsLight ? '1px solid rgba(15, 23, 42, 0.12)' : undefined,
                borderRadius: controlsLight ? '8px' : 1.5,
                overflow: 'hidden',
                boxShadow: controlsLight
                  ? '0 2px 8px rgba(15, 23, 42, 0.12)'
                  : '0 4px 12px rgba(0,0,0,0.28)',
                '& .MuiButton-root': {
                  textTransform: 'none',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  px: 1,
                  py: 0.35,
                  height: controlsLight ? 30 : undefined,
                  minWidth: 'auto',
                  borderRadius: 0,
                  boxShadow: 'none',
                  borderColor: controlsLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255,255,255,0.16)',
                },
              }}
            >
              {styleOptions.map((opt) => (
                <Button
                  key={opt.value}
                  onClick={() => onTileStyleChange(opt.value)}
                  startIcon={
                    opt.value === 'roadmap' || opt.value === 'street_clean' || opt.value === 'osm'
                      ? undefined
                      : <LayersIcon sx={{ fontSize: 13 }} />
                  }
                  sx={{
                    bgcolor:
                      tileStyle === opt.value
                        ? 'primary.main'
                        : controlsLight
                          ? 'transparent'
                          : 'rgba(15, 23, 42, 0.72)',
                    color:
                      tileStyle === opt.value
                        ? '#ffffff'
                        : controlsLight
                          ? '#18181b'
                          : '#ffffff',
                    '&:hover': {
                      bgcolor:
                        tileStyle === opt.value
                          ? 'primary.dark'
                          : controlsLight
                            ? 'rgba(15, 23, 42, 0.06)'
                            : 'rgba(30, 41, 59, 0.92)',
                    },
                  }}
                >
                  {opt.label}
                </Button>
              ))}
            </ButtonGroup>
          )}

          {showControls && onZoomChange && (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                width: controlsLight ? 34 : undefined,
                overflow: 'hidden',
                bgcolor: controlsLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(15, 23, 42, 0.88)',
                backdropFilter: controlsLight ? 'blur(8px)' : undefined,
                borderRadius: controlsLight ? '8px' : 1.5,
                border: controlsLight
                  ? '1px solid rgba(15, 23, 42, 0.12)'
                  : '1px solid rgba(255,255,255,0.14)',
                boxShadow: controlsLight
                  ? '0 2px 8px rgba(15, 23, 42, 0.12)'
                  : '0 4px 12px rgba(0,0,0,0.28)',
              }}
            >
              <Tooltip title={zoomInLabel} placement="left">
                <span>
                  <IconButton
                    size="small"
                    aria-label="Zoom in"
                    disabled={zoom >= maxZoom}
                    onClick={zoomIn}
                    sx={{
                      width: controlsLight ? 34 : undefined,
                      height: controlsLight ? 32 : undefined,
                      borderRadius: 0,
                      color: controlsLight ? '#18181b' : '#f8fafc',
                      '& .MuiSvgIcon-root': { color: controlsLight ? '#18181b' : '#f8fafc' },
                      '&.Mui-disabled': { opacity: 0.38 },
                    }}
                  >
                    <AddIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Box
                sx={{
                  height: '1px',
                  bgcolor: controlsLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255,255,255,0.14)',
                }}
              />
              <Tooltip title={zoomOutLabel} placement="left">
                <span>
                  <IconButton
                    size="small"
                    aria-label="Zoom out"
                    disabled={zoom <= minZoom}
                    onClick={zoomOut}
                    sx={{
                      width: controlsLight ? 34 : undefined,
                      height: controlsLight ? 32 : undefined,
                      borderRadius: 0,
                      color: controlsLight ? '#18181b' : '#f8fafc',
                      '& .MuiSvgIcon-root': { color: controlsLight ? '#18181b' : '#f8fafc' },
                      '&.Mui-disabled': { opacity: 0.38 },
                    }}
                  >
                    <RemoveIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          )}

          {topRightExtraControls}
        </Box>
      )}

      {(bottomLeftOverlay || showLegend) && (
        <Box
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          sx={{
            position: 'absolute',
            bottom: 10,
            left: 10,
            zIndex: 5,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.75,
            maxWidth: bottomRightOverlay ? 'calc(100% - 140px)' : 'calc(100% - 20px)',
          }}
        >
          {bottomLeftOverlay}
          {showLegend && (
            <BqpAirspaceLegend
              showBqpDefaultItems={showBqpDefaultLegendItems ?? showBqpOverlay}
              darkSurface={legendDarkSurface}
              items={legendItems}
              leadingNode={legendLeadingNode}
              borderTone={legendBorderTone}
            />
          )}
        </Box>
      )}

      {bottomRightOverlay && (
        <Box
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          sx={{
            position: 'absolute',
            bottom: 10,
            right: 10,
            zIndex: 5,
          }}
        >
          {bottomRightOverlay}
        </Box>
      )}
    </Box>
  );
}
