import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeVisibleTileGrid,
  latToWorldY,
  lonToWorldX,
  worldXToLon,
  worldYToLat,
  type VisibleTileGrid,
} from './webMercator';

export interface LatLonCoord {
  lat: number;
  lon: number;
}

export interface UseSlippyMapViewportOptions {
  center: LatLonCoord;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  wheelZoom?: boolean;
  fallbackWidth?: number;
  fallbackHeight?: number;
  onCenterChange?: ((next: LatLonCoord) => void) | undefined;
  onZoomChange?: ((nextZoom: number) => void) | undefined;
  onUserPan?: (() => void) | undefined;
  onMapClick?:
    | ((coord: LatLonCoord, event: React.MouseEvent<HTMLDivElement>) => void)
    | undefined;
}

export function useSlippyMapViewport({
  center,
  zoom,
  minZoom = 5,
  maxZoom = 20,
  wheelZoom = true,
  fallbackWidth = 680,
  fallbackHeight = 360,
  onCenterChange,
  onZoomChange,
  onUserPan,
  onMapClick,
}: UseSlippyMapViewportOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: fallbackWidth,
    height: fallbackHeight,
  });
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    startWorldX: number;
    startWorldY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => updateSize());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const grid: VisibleTileGrid = useMemo(
    () => computeVisibleTileGrid(center.lat, center.lon, zoom, size.width, size.height),
    [center.lat, center.lon, zoom, size.width, size.height],
  );

  const clientPointToLatLon = useCallback(
    (clientX: number, clientY: number): LatLonCoord => {
      const el = containerRef.current;
      const rect = el?.getBoundingClientRect();
      const width = rect && rect.width > 0 ? rect.width : size.width;
      const height = rect && rect.height > 0 ? rect.height : size.height;
      const localX = clientX - (rect?.left ?? 0);
      const localY = clientY - (rect?.top ?? 0);
      const worldCenterX = lonToWorldX(center.lon, zoom);
      const worldCenterY = latToWorldY(center.lat, zoom);
      return {
        lat: worldYToLat(worldCenterY - height / 2 + localY, zoom),
        lon: worldXToLon(worldCenterX - width / 2 + localX, zoom),
      };
    },
    [center.lat, center.lon, zoom, size.width, size.height],
  );

  const handleMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      dragStateRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        startWorldX: lonToWorldX(center.lon, zoom),
        startWorldY: latToWorldY(center.lat, zoom),
        moved: false,
      };
      setIsDragging(false);
    },
    [center.lat, center.lon, zoom],
  );

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (!state) return;
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      if (!state.moved && Math.hypot(dx, dy) > 4) {
        state.moved = true;
        setIsDragging(true);
        onUserPan?.();
      }
      if (state.moved && onCenterChange) {
        onCenterChange({
          lat: Math.max(-85, Math.min(85, worldYToLat(state.startWorldY - dy, zoom))),
          lon: worldXToLon(state.startWorldX - dx, zoom),
        });
      }
    },
    [zoom, onCenterChange, onUserPan],
  );

  const handleMouseUp = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      dragStateRef.current = null;
      setIsDragging(false);
      if (!state) return;
      if (state.moved) {
        suppressNextClickRef.current = true;
        return;
      }
      if (onMapClick) {
        suppressNextClickRef.current = true;
        onMapClick(clientPointToLatLon(event.clientX, event.clientY), event);
      }
    },
    [clientPointToLatLon, onMapClick],
  );

  const handleMouseLeave = useCallback(() => {
    dragStateRef.current = null;
    setIsDragging(false);
  }, []);

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (onMapClick) {
        onMapClick(clientPointToLatLon(event.clientX, event.clientY), event);
      }
    },
    [clientPointToLatLon, onMapClick],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onZoomChange || !wheelZoom) return undefined;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 1 : -1;
      const nextZoom = Math.max(minZoom, Math.min(maxZoom, zoom + delta));
      if (nextZoom !== zoom) {
        onZoomChange(nextZoom);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom, minZoom, maxZoom, onZoomChange, wheelZoom]);

  const zoomIn = useCallback(() => {
    onZoomChange?.(Math.min(maxZoom, zoom + 1));
  }, [maxZoom, zoom, onZoomChange]);

  const zoomOut = useCallback(() => {
    onZoomChange?.(Math.max(minZoom, zoom - 1));
  }, [minZoom, zoom, onZoomChange]);

  return {
    containerRef,
    width: size.width,
    height: size.height,
    grid,
    isDragging,
    zoomIn,
    zoomOut,
    surfaceHandlers: {
      onMouseDown: handleMouseDown,
      onMouseMove: handleMouseMove,
      onMouseUp: handleMouseUp,
      onMouseLeave: handleMouseLeave,
      onClick: handleClick,
    },
  };
}
