export const MERCATOR_TILE_SIZE = 256;

export function lonToWorldX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * MERCATOR_TILE_SIZE * Math.pow(2, zoom);
}

export function latToWorldY(lat: number, zoom: number): number {
  const sin = Math.sin((lat * Math.PI) / 180);
  const clamped = Math.max(-0.9999, Math.min(0.9999, sin));
  return (
    (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) *
    MERCATOR_TILE_SIZE *
    Math.pow(2, zoom)
  );
}

export function worldXToLon(worldX: number, zoom: number): number {
  return (worldX / (MERCATOR_TILE_SIZE * Math.pow(2, zoom))) * 360 - 180;
}

export function worldYToLat(worldY: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * worldY) / (MERCATOR_TILE_SIZE * Math.pow(2, zoom));
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
}

export function metersToPixels(meters: number, lat: number, zoom: number): number {
  const mpp = metersPerPixel(lat, zoom);
  return mpp > 0 ? meters / mpp : 0;
}

export type SlippyMapTileStyle =
  | 'roadmap'
  | 'satellite_hybrid'
  | 'satellite'
  | 'street_clean'
  | 'osm';

export interface VisibleTileDescriptor {
  z: number;
  x: number;
  y: number;
  wrappedX: number;
  left: number;
  top: number;
  key: string;
}

export interface VisibleTileGrid {
  worldCenterX: number;
  worldCenterY: number;
  topLeftWorldX: number;
  topLeftWorldY: number;
  startTileX: number;
  endTileX: number;
  startTileY: number;
  endTileY: number;
  tiles: VisibleTileDescriptor[];
  projectLatLon: (lat: number, lon: number) => { x: number; y: number };
  unprojectPixel: (px: number, py: number) => { lat: number; lon: number };
}

export function slippyTileUrl(
  z: number,
  wrappedX: number,
  y: number,
  style: SlippyMapTileStyle,
  language = 'vi',
): string {
  if (style === 'osm') {
    const subdomains = ['a', 'b', 'c'];
    const sub = subdomains[Math.abs(wrappedX + y) % subdomains.length] ?? 'a';
    return `https://${sub}.tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`;
  }
  if (style === 'street_clean') {
    // Street tiles with POI (`s.t:2`) and transit (`s.t:4`) markers hidden.
    return `https://mt1.google.com/vt/lyrs=m&hl=${language}&x=${wrappedX}&y=${y}&z=${z}&apistyle=s.t:2%7Cs.e:a%7Cp.v:off,s.t:4%7Cs.e:a%7Cp.v:off`;
  }
  const lyrs = style === 'roadmap' ? 'm' : style === 'satellite' ? 's' : 'y';
  return `https://mt1.google.com/vt/lyrs=${lyrs}&hl=${language}&x=${wrappedX}&y=${y}&z=${z}`;
}

export function computeVisibleTileGrid(
  centerLat: number,
  centerLon: number,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number,
  tileSize = MERCATOR_TILE_SIZE,
): VisibleTileGrid {
  const scale = Math.pow(2, zoom);
  const worldCenterX = lonToWorldX(centerLon, zoom);
  const worldCenterY = latToWorldY(centerLat, zoom);
  const halfW = viewportWidth / 2;
  const halfH = viewportHeight / 2;
  const topLeftWorldX = worldCenterX - halfW;
  const topLeftWorldY = worldCenterY - halfH;

  const startTileX = Math.floor(topLeftWorldX / tileSize);
  const endTileX = Math.floor((worldCenterX + halfW) / tileSize);
  const startTileY = Math.max(0, Math.floor(topLeftWorldY / tileSize));
  const endTileY = Math.min(scale - 1, Math.floor((worldCenterY + halfH) / tileSize));

  const tiles: VisibleTileDescriptor[] = [];
  for (let tx = startTileX; tx <= endTileX; tx += 1) {
    const wrappedX = ((tx % scale) + scale) % scale;
    for (let ty = startTileY; ty <= endTileY; ty += 1) {
      tiles.push({
        z: zoom,
        x: tx,
        y: ty,
        wrappedX,
        left: tx * tileSize - topLeftWorldX,
        top: ty * tileSize - topLeftWorldY,
        key: `${zoom}-${tx}-${ty}`,
      });
    }
  }

  return {
    worldCenterX,
    worldCenterY,
    topLeftWorldX,
    topLeftWorldY,
    startTileX,
    endTileX,
    startTileY,
    endTileY,
    tiles,
    projectLatLon: (lat: number, lon: number) => ({
      x: lonToWorldX(lon, zoom) - topLeftWorldX,
      y: latToWorldY(lat, zoom) - topLeftWorldY,
    }),
    unprojectPixel: (px: number, py: number) => ({
      lat: worldYToLat(topLeftWorldY + py, zoom),
      lon: worldXToLon(topLeftWorldX + px, zoom),
    }),
  };
}
