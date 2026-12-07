import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import { postWithBrowserCsrf } from '@/shared/api/client';
import type { AirspaceEvaluation, AirspaceZoneType, GeoPointDto } from './airspaceZones';
import {
  latToWorldY,
  lonToWorldX,
  MERCATOR_TILE_SIZE,
  worldXToLon,
  worldYToLat,
} from './webMercator';

export const CAMBAY_PMTILES_URL = '/airspace/vietnam-cambay.pmtiles';
export const CAMBAY_MIN_ZOOM = 0;
export const CAMBAY_MAX_ZOOM = 11;
const MAX_CACHED_TILES = 160;

export type CambayLayerId = 1 | 2;

export interface CambayTilePoint {
  x: number;
  y: number;
}

export interface CambayVectorFeature {
  id: number;
  layerId: CambayLayerId;
  rings: CambayTilePoint[][];
}

export interface DecodedCambayTile {
  extent: number;
  features: CambayVectorFeature[];
}

let sharedArchive: PMTiles | null = null;
const decodedTileCache = new Map<string, DecodedCambayTile | null>();
const inflightTileFetches = new Map<string, Promise<DecodedCambayTile | null>>();

export interface DecodedCambayGeoPolygon {
  id: number;
  layerId: CambayLayerId;
  zoneType: AirspaceZoneType;
  code: string;
  name: string;
  rings: Array<Array<{ lat: number; lon: number }>>;
}

const geoPolygonTileCache = new Map<string, DecodedCambayGeoPolygon[]>();

function getArchive(): PMTiles {
  if (!sharedArchive) {
    sharedArchive = new PMTiles(CAMBAY_PMTILES_URL);
  }
  return sharedArchive;
}

export function decodeCambayVectorTile(buffer: ArrayBuffer | Uint8Array): DecodedCambayTile | null {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength === 0) {
    return null;
  }
  const vt = new VectorTile(new PbfReader(bytes));
  const layer = vt.layers.features;
  if (!layer || layer.length === 0) {
    return null;
  }

  const features: CambayVectorFeature[] = [];
  for (let i = 0; i < layer.length; i++) {
    const feat = layer.feature(i);
    if (feat.type !== 3) {
      continue;
    }
    const rawLayerId = Number(feat.properties.layer_id);
    const layerId: CambayLayerId = rawLayerId === 2 ? 2 : 1;
    const rawId = Number(feat.properties.id ?? feat.id ?? i);
    const rings = feat.loadGeometry().map((ring) => ring.map((pt) => ({ x: pt.x, y: pt.y })));
    if (rings.length > 0) {
      features.push({
        id: Number.isFinite(rawId) ? rawId : i,
        layerId,
        rings,
      });
    }
  }

  return features.length > 0 ? { extent: layer.extent || 4096, features } : null;
}

function cachePut(key: string, value: DecodedCambayTile | null): void {
  if (decodedTileCache.size >= MAX_CACHED_TILES) {
    const oldestKey = decodedTileCache.keys().next().value;
    if (oldestKey !== undefined) {
      decodedTileCache.delete(oldestKey);
      geoPolygonTileCache.delete(oldestKey);
    }
  }
  decodedTileCache.set(key, value);
  geoPolygonTileCache.delete(key);
}

export function tileCoordsAroundPoint(
  lat: number,
  lon: number,
  radiusMeters = 500,
  zoom = CAMBAY_MAX_ZOOM,
): Array<{ z: number; x: number; y: number }> {
  const safeRadius = Math.max(0, radiusMeters);
  const cosLat = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  const dLat = safeRadius / 111_320;
  const dLon = safeRadius / (111_320 * cosLat);
  const scale = Math.pow(2, zoom);

  const minTileX = Math.floor(lonToWorldX(lon - dLon, zoom) / MERCATOR_TILE_SIZE);
  const maxTileX = Math.floor(lonToWorldX(lon + dLon, zoom) / MERCATOR_TILE_SIZE);
  const minTileY = Math.max(0, Math.floor(latToWorldY(lat + dLat, zoom) / MERCATOR_TILE_SIZE));
  const maxTileY = Math.min(scale - 1, Math.floor(latToWorldY(lat - dLat, zoom) / MERCATOR_TILE_SIZE));

  const coords: Array<{ z: number; x: number; y: number }> = [];
  for (let tx = minTileX; tx <= maxTileX; tx += 1) {
    const wrappedX = ((tx % scale) + scale) % scale;
    for (let ty = minTileY; ty <= maxTileY; ty += 1) {
      coords.push({ z: zoom, x: wrappedX, y: ty });
    }
  }
  return coords;
}

export async function ensureCambayTilesForPoint(
  lat: number,
  lon: number,
  radiusMeters = 500,
): Promise<void> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  const coords = tileCoordsAroundPoint(lat, lon, radiusMeters, CAMBAY_MAX_ZOOM);
  await Promise.all(coords.map((coord) => loadCambayTile(coord.z, coord.x, coord.y)));
}

function resolveDecodedGeoPolygonsForTile(
  z: number,
  x: number,
  y: number,
): DecodedCambayGeoPolygon[] {
  const key = `${z}/${x}/${y}`;
  const cachedGeo = geoPolygonTileCache.get(key);
  if (cachedGeo) {
    return cachedGeo;
  }
  const tile = decodedTileCache.get(key);
  if (!tile || tile.features.length === 0) {
    return [];
  }
  const extent = tile.extent > 0 ? tile.extent : 4096;
  const originWorldX = x * MERCATOR_TILE_SIZE;
  const originWorldY = y * MERCATOR_TILE_SIZE;

  const converted: DecodedCambayGeoPolygon[] = tile.features.map((feature, index) => {
    const featureId = feature.id || index + 1;
    const isNoFly = feature.layerId === 1;
    const rings = feature.rings
      .filter((ring) => ring.length >= 3)
      .map((ring) =>
        ring.map((pt) => ({
          lat: worldYToLat(originWorldY + (pt.y / extent) * MERCATOR_TILE_SIZE, z),
          lon: worldXToLon(originWorldX + (pt.x / extent) * MERCATOR_TILE_SIZE, z),
        })),
      )
      .filter((ring) => ring.length >= 3);

    return {
      id: featureId,
      layerId: feature.layerId,
      zoneType: isNoFly ? 'NO_FLY_ZONE' : 'RESTRICTED_ZONE',
      code: `BQP-CB-${featureId}`,
      name: isNoFly
        ? `Vùng cấm bay BQP #${featureId} (cambay.mod.gov.vn)`
        : `Vùng hạn chế bay BQP #${featureId} (cambay.mod.gov.vn)`,
      rings,
    };
  });
  geoPolygonTileCache.set(key, converted);
  return converted;
}

export function getCachedCambayFeaturesNearPoint(
  lat: number,
  lon: number,
  radiusMeters = 500,
): DecodedCambayGeoPolygon[] {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
  const coords = tileCoordsAroundPoint(lat, lon, radiusMeters, CAMBAY_MAX_ZOOM);
  const features: DecodedCambayGeoPolygon[] = [];
  for (const coord of coords) {
    const tileFeatures = resolveDecodedGeoPolygonsForTile(coord.z, coord.x, coord.y);
    if (tileFeatures.length > 0) {
      features.push(...tileFeatures);
    }
  }
  return features;
}

export function getCachedCambayTile(z: number, x: number, y: number): DecodedCambayTile | null | undefined {
  return decodedTileCache.get(`${z}/${x}/${y}`);
}

export function loadCambayTile(z: number, x: number, y: number): Promise<DecodedCambayTile | null> {
  const key = `${z}/${x}/${y}`;
  if (decodedTileCache.has(key)) {
    return Promise.resolve(decodedTileCache.get(key) ?? null);
  }
  const existing = inflightTileFetches.get(key);
  if (existing) {
    return existing;
  }

  const pending = getArchive()
    .getZxy(z, x, y)
    .then((result) => {
      const decoded = result?.data ? decodeCambayVectorTile(result.data) : null;
      cachePut(key, decoded);
      return decoded;
    })
    .catch(() => null)
    .finally(() => {
      inflightTileFetches.delete(key);
    });

  inflightTileFetches.set(key, pending);
  return pending;
}

export function seedCambayTileForTests(
  z: number,
  x: number,
  y: number,
  tile: DecodedCambayTile | null,
): void {
  cachePut(`${z}/${x}/${y}`, tile);
}

export function clearCambayTileCacheForTests(): void {
  decodedTileCache.clear();
  inflightTileFetches.clear();
  geoPolygonTileCache.clear();
}

export async function evaluateAirspaceRemote(
  latitude: number,
  longitude: number,
  boundaryPolygon?: GeoPointDto[],
): Promise<AirspaceEvaluation> {
  const payload =
    boundaryPolygon && boundaryPolygon.length >= 3
      ? { latitude, longitude, boundaryPolygon }
      : { latitude, longitude };
  const { data } = await postWithBrowserCsrf<AirspaceEvaluation>('/airspace/evaluate', payload);
  return data;
}
