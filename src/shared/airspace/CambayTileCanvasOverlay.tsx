import { useLayoutEffect, useRef } from 'react';
import {
  CAMBAY_MAX_ZOOM,
  CAMBAY_MIN_ZOOM,
  getCachedCambayTile,
  loadCambayTile,
  type CambayLayerId,
  type DecodedCambayTile,
} from './cambayTilesClient';
import { MERCATOR_TILE_SIZE } from './webMercator';

export interface CambayTileCanvasOverlayProps {
  width: number;
  height: number;
  zoom: number;
  topLeftWorldX: number;
  topLeftWorldY: number;
  visibleLayerIds?: ReadonlySet<CambayLayerId> | undefined;
  fillOpacityScale?: number | undefined;
  zIndex?: number | undefined;
  stretchToContainer?: boolean | undefined;
}

interface VisibleSourceTile {
  z: number;
  x: number;
  y: number;
  left: number;
  top: number;
}

function traceTileFeaturesForLayer(
  ctx: CanvasRenderingContext2D,
  tile: DecodedCambayTile,
  targetLayerId: CambayLayerId,
  leftPx: number,
  topPx: number,
  displaySizePx: number,
  fillMask: boolean,
  strokeEdges: boolean,
): void {
  const scale = displaySizePx / tile.extent;
  ctx.save();
  ctx.beginPath();
  ctx.rect(leftPx, topPx, displaySizePx, displaySizePx);
  ctx.clip();

  for (const feature of tile.features) {
    if (feature.layerId !== targetLayerId) {
      continue;
    }
    ctx.beginPath();
    for (const ring of feature.rings) {
      if (ring.length < 3) {
        continue;
      }
      const first = ring[0];
      if (!first) {
        continue;
      }
      ctx.moveTo(leftPx + first.x * scale, topPx + first.y * scale);
      for (let i = 1; i < ring.length; i++) {
        const pt = ring[i];
        if (pt) {
          ctx.lineTo(leftPx + pt.x * scale, topPx + pt.y * scale);
        }
      }
      ctx.closePath();
    }
    if (fillMask) {
      ctx.fill('evenodd');
    }
    if (strokeEdges) {
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function CambayTileCanvasOverlay({
  width,
  height,
  zoom,
  topLeftWorldX,
  topLeftWorldY,
  visibleLayerIds,
  fillOpacityScale = 1,
  zIndex = 5,
  stretchToContainer = false,
}: CambayTileCanvasOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) {
      return;
    }
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) {
      return;
    }

    if (!scratchCanvasRef.current && typeof document !== 'undefined') {
      scratchCanvasRef.current = document.createElement('canvas');
    }
    const scratchCanvas = scratchCanvasRef.current;
    const scratchCtx = scratchCanvas?.getContext('2d') ?? null;

    let cancelled = false;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const targetW = Math.max(1, Math.round(width * dpr));
    const targetH = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    if (scratchCanvas) {
      if (scratchCanvas.width !== targetW) scratchCanvas.width = targetW;
      if (scratchCanvas.height !== targetH) scratchCanvas.height = targetH;
    }

    const srcZoom = Math.max(CAMBAY_MIN_ZOOM, Math.min(CAMBAY_MAX_ZOOM, Math.floor(zoom)));
    const tileDisplaySize = MERCATOR_TILE_SIZE * Math.pow(2, zoom - srcZoom);
    const maxTileIdx = Math.pow(2, srcZoom) - 1;

    const minTx = Math.max(0, Math.floor(topLeftWorldX / tileDisplaySize));
    const maxTx = Math.min(maxTileIdx, Math.floor((topLeftWorldX + width) / tileDisplaySize));
    const minTy = Math.max(0, Math.floor(topLeftWorldY / tileDisplaySize));
    const maxTy = Math.min(maxTileIdx, Math.floor((topLeftWorldY + height) / tileDisplaySize));

    const visibleTiles: VisibleSourceTile[] = [];
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        visibleTiles.push({
          z: srcZoom,
          x: tx,
          y: ty,
          left: tx * tileDisplaySize - topLeftWorldX,
          top: ty * tileDisplaySize - topLeftWorldY,
        });
      }
    }

    const renderLayer = (
      layerId: CambayLayerId,
      solidColor: string,
      fillOpacity: number,
      strokeColor: string,
      lineWidth: number,
      decodedTiles: Array<{ meta: VisibleSourceTile; tile: DecodedCambayTile }>,
    ) => {
      if (visibleLayerIds && !visibleLayerIds.has(layerId)) {
        return;
      }

      if (scratchCanvas && scratchCtx) {
        scratchCtx.setTransform(1, 0, 0, 1, 0, 0);
        scratchCtx.clearRect(0, 0, targetW, targetH);
        scratchCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        scratchCtx.fillStyle = solidColor;
        for (const item of decodedTiles) {
          traceTileFeaturesForLayer(
            scratchCtx,
            item.tile,
            layerId,
            item.meta.left,
            item.meta.top,
            tileDisplaySize,
            true,
            false,
          );
        }
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = fillOpacity;
        ctx.drawImage(scratchCanvas, 0, 0);
        ctx.restore();
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      for (const item of decodedTiles) {
        traceTileFeaturesForLayer(
          ctx,
          item.tile,
          layerId,
          item.meta.left,
          item.meta.top,
          tileDisplaySize,
          false,
          true,
        );
      }
    };

    const paintVisible = () => {
      if (cancelled || !ctx) {
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const decodedTiles: Array<{ meta: VisibleSourceTile; tile: DecodedCambayTile }> = [];
      for (const meta of visibleTiles) {
        const cached = getCachedCambayTile(meta.z, meta.x, meta.y);
        if (cached) {
          decodedTiles.push({ meta, tile: cached });
        }
      }
      if (decodedTiles.length === 0) {
        return;
      }

      const opacityScale = Number.isFinite(fillOpacityScale)
        ? Math.max(0, Math.min(1, fillOpacityScale))
        : 1;
      // Crisp palette matching cambay.mod.gov.vn: rich amber HCB underneath vibrant crimson CB
      renderLayer(
        2,
        '#f59e0b',
        0.28 * opacityScale,
        opacityScale < 1 ? 'rgba(180, 83, 9, 0.68)' : 'rgba(180, 83, 9, 0.85)',
        zoom >= 12 ? 1.15 : 0.95,
        decodedTiles,
      );
      renderLayer(
        1,
        '#ef4444',
        0.34 * opacityScale,
        opacityScale < 1 ? 'rgba(185, 28, 28, 0.72)' : 'rgba(185, 28, 28, 0.90)',
        zoom >= 12 ? 1.25 : 1.0,
        decodedTiles,
      );
    };

    paintVisible();

    const missing = visibleTiles.filter(
      (t) => getCachedCambayTile(t.z, t.x, t.y) === undefined,
    );
    if (missing.length > 0 && typeof fetch !== 'undefined') {
      void Promise.all(missing.map((t) => loadCambayTile(t.z, t.x, t.y))).then(() => {
        paintVisible();
      });
    }

    return () => {
      cancelled = true;
    };
  }, [width, height, zoom, topLeftWorldX, topLeftWorldY, visibleLayerIds, fillOpacityScale]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="cambay-vector-canvas"
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: stretchToContainer ? '100%' : `${width}px`,
        height: stretchToContainer ? '100%' : `${height}px`,
        pointerEvents: 'none',
        zIndex,
      }}
    />
  );
}
