import { formatLocationLabel } from '@/shared/ui/formatLocation';
import { getCachedCambayFeaturesNearPoint, type DecodedCambayGeoPolygon } from './cambayTilesClient';

export type AirspaceZoneType = 'NO_FLY_ZONE' | 'RESTRICTED_ZONE';
export type AirspaceClassification = 'NO_FLY_ZONE' | 'RESTRICTED_ZONE' | 'CLEAR_ZONE';

export interface GeoPointDto {
  latitude: number;
  longitude: number;
}

export interface AirspaceZone {
  code: string;
  name: string;
  region: 'TP. Hồ Chí Minh' | 'Hà Nội' | 'Đà Nẵng' | 'Việt Nam (BQP)';
  zoneType: AirspaceZoneType;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  maxAltitudeMetersAgl: number;
  authority: string;
  legalBasis: string;
  description: string;
  distanceMeters?: number;
  geometryType?: 'POLYGON' | 'CIRCLE';
  polygonCoordinates?: GeoPointDto[];
}

export interface AirspaceEvaluation {
  latitude: number;
  longitude: number;
  classification: AirspaceClassification;
  messageCode: 'MSG28' | 'AIRSPACE_CLEAR';
  advisoryMessage: string;
  portalUrl: string;
  matchingZones: AirspaceZone[];
  nearbyZones: AirspaceZone[];
  boundaryPolygon?: GeoPointDto[];
}

export const CAMBAY_PORTAL_URL = 'https://cambay.mod.gov.vn';

export const MSG28_ADVISORY_MESSAGE =
  'A possible restriction is indicated. Verify current applicable authority permission; this lookup is not a flight permit.';

export const CLEAR_ADVISORY_MESSAGE =
  'Coordinates are outside published static no-fly and restricted zones. Verify current NOTAM and authority permission before flight; this lookup is not a flight permit.';

const pts = (...latLonPairs: number[]): GeoPointDto[] => {
  const out: GeoPointDto[] = [];
  for (let i = 0; i + 1 < latLonPairs.length; i += 2) {
    out.push({ latitude: latLonPairs[i]!, longitude: latLonPairs[i + 1]! });
  }
  return out;
};

export const VIETNAM_AIRSPACE_ZONES: readonly AirspaceZone[] = [
  {
    code: 'VN-NFZ-SGN-TSN-CORE',
    name: 'Cảng HKQT Tân Sơn Nhất — Vùng Cấm Bay Tuyệt Đối',
    region: 'TP. Hồ Chí Minh',
    zoneType: 'NO_FLY_ZONE',
    latitude: 10.8188,
    longitude: 106.6519,
    radiusMeters: 3500,
    maxAltitudeMetersAgl: 0,
    authority: 'Cục Tác chiến - Bộ Tổng Tham mưu (Bộ Quốc phòng)',
    legalBasis: 'Quyết định 18/2020/QĐ-TTg & Nghị định 288/2025/NĐ-CP',
    description: 'Khu vực đường băng và vùng phụ cận trực tiếp sân bay quốc tế Tân Sơn Nhất.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      10.827817, 106.581530,
      10.866724, 106.703437,
      10.809783, 106.722272,
      10.770876, 106.600363,
    ),
  },
  {
    code: 'VN-RES-SGN-TSN-CTR',
    name: 'Vùng Kiểm Soát Tiếp Cận Tân Sơn Nhất (CTR)',
    region: 'TP. Hồ Chí Minh',
    zoneType: 'RESTRICTED_ZONE',
    latitude: 10.8188,
    longitude: 106.6519,
    radiusMeters: 8000,
    maxAltitudeMetersAgl: 50,
    authority: 'Cục Tác chiến & Sư đoàn Không quân 370',
    legalBasis: 'Quyết định 18/2020/QĐ-TTg & Luật Phòng không nhân dân 2024',
    description:
      'Hành lang tiếp cận hạ cánh sân bay Tân Sơn Nhất; bắt buộc có giấy phép hiệp đồng tác chiến.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      10.828217, 106.533252,
      10.894914, 106.742250,
      10.809383, 106.770548,
      10.742686, 106.561550,
    ),
  },
  {
    code: 'VN-NFZ-SGN-GOV-CORE',
    name: 'Khu Trung Tâm Hành Chính - Dinh Độc Lập & Quân Khu 7',
    region: 'TP. Hồ Chí Minh',
    zoneType: 'NO_FLY_ZONE',
    latitude: 10.7769,
    longitude: 106.6953,
    radiusMeters: 1100,
    maxAltitudeMetersAgl: 0,
    authority: 'Bộ Tư lệnh TP. Hồ Chí Minh',
    legalBasis: 'Quyết định 18/2020/QĐ-TTg & Nghị định 288/2025/NĐ-CP',
    description:
      'Khu vực cơ quan trọng yếu, Dinh Độc Lập và trụ sở quốc phòng trung tâm Quận 1.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      10.7832, 106.6936,
      10.7794, 106.7008,
      10.7736, 106.7002,
      10.7714, 106.6948,
      10.7752, 106.6882,
      10.7810, 106.6894,
    ),
  },
  {
    code: 'VN-RES-SGN-SAIGON-RIVER',
    name: 'Hành Lang An Toàn Hàng Không & Cầu Trọng Điểm Sông Sài Gòn',
    region: 'TP. Hồ Chí Minh',
    zoneType: 'RESTRICTED_ZONE',
    latitude: 10.7789,
    longitude: 106.7082,
    radiusMeters: 2200,
    maxAltitudeMetersAgl: 120,
    authority: 'Bộ Tư lệnh TP. Hồ Chí Minh',
    legalBasis: 'Nghị định 288/2025/NĐ-CP (Khu vực hạn chế bay đô thị)',
    description:
      'Khu vực cầu Thủ Thiêm, cầu Ba Son và luồng tàu thủy sông Sài Gòn; yêu cầu giấy phép bay hợp lệ trước khi vận hành.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      10.7915, 106.7168,
      10.7898, 106.7235,
      10.7826, 106.7145,
      10.7720, 106.7142,
      10.7638, 106.7148,
      10.7632, 106.7065,
      10.7735, 106.7042,
      10.7830, 106.7052,
    ),
  },
  {
    code: 'VN-RES-SGN-CATLAI-500KV',
    name: 'Hành Lang Bảo Vệ Lưới Điện Cao Thế 500kV & Cảng Cát Lái',
    region: 'TP. Hồ Chí Minh',
    zoneType: 'RESTRICTED_ZONE',
    latitude: 10.7615,
    longitude: 106.7754,
    radiusMeters: 1800,
    maxAltitudeMetersAgl: 100,
    authority: 'Bộ Tư lệnh TP.HCM & Đơn vị Quản lý Lưới điện',
    legalBasis: 'Nghị định 288/2025/NĐ-CP & Quy định an toàn hành lang lưới điện cao áp',
    description:
      'Hành lang trạm và trụ vượt sông 500kV Cát Lái; yêu cầu giấy phép bay và phương án chống nhiễu từ trường.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      10.7685, 106.7625,
      10.7742, 106.7918,
      10.7618, 106.7945,
      10.7545, 106.7652,
    ),
  },
  {
    code: 'VN-NFZ-HAN-BADINH',
    name: 'Khu Vực Cấm Bay Đặc Biệt Ba Đình - Trung Tâm Chính Trị Quốc Gia',
    region: 'Hà Nội',
    zoneType: 'NO_FLY_ZONE',
    latitude: 21.0369,
    longitude: 105.8342,
    radiusMeters: 2500,
    maxAltitudeMetersAgl: 0,
    authority: 'Cục Tác chiến - Bộ Tổng Tham mưu (Bộ Quốc phòng)',
    legalBasis: 'Quyết định 18/2020/QĐ-TTg & Luật Phòng không nhân dân 2024',
    description:
      'Khu vực Lăng Chủ tịch Hồ Chí Minh, Tòa nhà Quốc hội, Phủ Chủ tịch và trụ sở Bộ Quốc phòng.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      21.0455, 105.8260,
      21.0468, 105.8385,
      21.0385, 105.8442,
      21.0288, 105.8425,
      21.0278, 105.8275,
      21.0365, 105.8228,
    ),
  },
  {
    code: 'VN-NFZ-HAN-NOIBAI-CORE',
    name: 'Cảng HKQT Nội Bài — Vùng Cấm Bay Tuyệt Đối',
    region: 'Hà Nội',
    zoneType: 'NO_FLY_ZONE',
    latitude: 21.2187,
    longitude: 105.8042,
    radiusMeters: 4000,
    maxAltitudeMetersAgl: 0,
    authority: 'Cục Tác chiến & Sư đoàn Không quân 371',
    legalBasis: 'Quyết định 18/2020/QĐ-TTg',
    description: 'Khu vực đường cất hạ cánh và đài chỉ huy Cảng hàng không quốc tế Nội Bài.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      21.2614, 105.7490,
      21.2183, 105.8758,
      21.1760, 105.8594,
      21.2191, 105.7326,
    ),
  },
  {
    code: 'VN-NFZ-DAD-AIRPORT-CORE',
    name: 'Cảng HKQT Đà Nẵng & Khu Quân Sự Sư Đoàn 372',
    region: 'Đà Nẵng',
    zoneType: 'NO_FLY_ZONE',
    latitude: 16.0539,
    longitude: 108.1994,
    radiusMeters: 3500,
    maxAltitudeMetersAgl: 0,
    authority: 'Cục Tác chiến & Sư đoàn Không quân 372',
    legalBasis: 'Quyết định 18/2020/QĐ-TTg & Nghị định 288/2025/NĐ-CP',
    description: 'Khu vực sân bay hỗn hợp dân sự - quân sự Đà Nẵng.',
    geometryType: 'POLYGON',
    polygonCoordinates: pts(
      16.0901, 108.1792,
      16.0930, 108.2127,
      16.0177, 108.2196,
      16.0148, 108.1861,
    ),
  },
] as const;

const EARTH_RADIUS_METERS = 6_371_000;
const NEARBY_BUFFER_METERS = 5_000;

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function evaluateAirspace(
  latitude: number,
  longitude: number,
  zones: readonly AirspaceZone[] = VIETNAM_AIRSPACE_ZONES,
): AirspaceEvaluation {
  const withDistances: AirspaceZone[] = zones
    .map((zone) => {
      const poly = resolveZonePolygon(zone).map((p) => ({ lat: p.latitude, lon: p.longitude }));
      const edgeDist =
        poly.length >= 3
          ? distancePointToPolygonMeters(poly, latitude, longitude)
          : Math.max(
              0,
              haversineDistanceMeters(latitude, longitude, zone.latitude, zone.longitude) -
                zone.radiusMeters,
            );
      return {
        ...zone,
        distanceMeters: Math.round(edgeDist),
      };
    })
    .sort((a, b) => {
      const rankA = a.zoneType === 'NO_FLY_ZONE' ? 0 : 1;
      const rankB = b.zoneType === 'NO_FLY_ZONE' ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      return (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
    });

  const matchingZones = withDistances.filter((z) => (z.distanceMeters ?? Infinity) === 0);
  const nearbyZones = withDistances.filter(
    (z) =>
      (z.distanceMeters ?? Infinity) > 0 &&
      (z.distanceMeters ?? Infinity) <= NEARBY_BUFFER_METERS,
  );

  const inNoFly = matchingZones.some((z) => z.zoneType === 'NO_FLY_ZONE');
  const inRestricted = !inNoFly && matchingZones.length > 0;

  const classification: AirspaceClassification = inNoFly
    ? 'NO_FLY_ZONE'
    : inRestricted
      ? 'RESTRICTED_ZONE'
      : 'CLEAR_ZONE';

  const isRestrictedOrProhibited = inNoFly || inRestricted;

  return {
    latitude,
    longitude,
    classification,
    messageCode: isRestrictedOrProhibited ? 'MSG28' : 'AIRSPACE_CLEAR',
    advisoryMessage: isRestrictedOrProhibited ? MSG28_ADVISORY_MESSAGE : CLEAR_ADVISORY_MESSAGE,
    portalUrl: CAMBAY_PORTAL_URL,
    matchingZones,
    nearbyZones,
  };
}

export interface RestrictedAirspaceSummary {
  zoneCode: string;
  zoneName: string;
  authority: string;
  maxAltitudeMetersAgl: number;
  advisoryMessage: string;
}

export function getRestrictedAirspaceSummary(
  latitude?: number | null,
  longitude?: number | null,
): RestrictedAirspaceSummary | null {
  if (
    typeof latitude !== 'number' ||
    Number.isNaN(latitude) ||
    typeof longitude !== 'number' ||
    Number.isNaN(longitude)
  ) {
    return null;
  }
  const evaluation = evaluateAirspace(latitude, longitude);
  if (evaluation.classification !== 'RESTRICTED_ZONE') {
    return null;
  }
  const primary = evaluation.matchingZones[0];
  if (!primary) {
    return null;
  }
  return {
    zoneCode: primary.code,
    zoneName: primary.name,
    authority: primary.authority,
    maxAltitudeMetersAgl: primary.maxAltitudeMetersAgl,
    advisoryMessage: evaluation.advisoryMessage,
  };
}

export interface FootprintNoFlyOverlap {
  zoneCode: string;
  zoneName: string;
  authority: string;
  edgeDistanceMeters: number;
  footprintRadiusMeters: number;
  overlapMeters: number;
}

export function estimateFootprintRadiusMeters(
  footprintAreaSquareMeters?: number | null,
): number {
  if (
    typeof footprintAreaSquareMeters !== 'number' ||
    !Number.isFinite(footprintAreaSquareMeters) ||
    footprintAreaSquareMeters <= 0
  ) {
    return 0;
  }
  return Math.sqrt(footprintAreaSquareMeters / Math.PI);
}

/**
 * Checks whether an asset's estimated circular footprint around its pinned center touches
 * or crosses into an adjacent NO_FLY_ZONE boundary.
 */
export function evaluateFootprintNoFlyOverlap(
  latitude?: number | null,
  longitude?: number | null,
  footprintAreaSquareMeters?: number | null,
): FootprintNoFlyOverlap | null {
  if (
    typeof latitude !== 'number' ||
    Number.isNaN(latitude) ||
    typeof longitude !== 'number' ||
    Number.isNaN(longitude)
  ) {
    return null;
  }
  const footprintRadiusMeters = estimateFootprintRadiusMeters(footprintAreaSquareMeters);
  if (footprintRadiusMeters <= 0) {
    return null;
  }

  let closest: FootprintNoFlyOverlap | null = null;
  for (const zone of VIETNAM_AIRSPACE_ZONES) {
    if (zone.zoneType !== 'NO_FLY_ZONE') continue;
    const poly = resolveZonePolygon(zone).map((p) => ({ lat: p.latitude, lon: p.longitude }));
    const edgeDistanceMeters = Math.round(
      poly.length >= 3
        ? distancePointToPolygonMeters(poly, latitude, longitude)
        : Math.max(
            0,
            haversineDistanceMeters(latitude, longitude, zone.latitude, zone.longitude) -
              zone.radiusMeters,
          ),
    );
    if (edgeDistanceMeters === 0) {
      // Center is already inside the no-fly zone; standard NO_FLY_ZONE blocking handles it.
      continue;
    }
    if (edgeDistanceMeters <= footprintRadiusMeters) {
      const candidate: FootprintNoFlyOverlap = {
        zoneCode: zone.code,
        zoneName: zone.name,
        authority: zone.authority,
        edgeDistanceMeters,
        footprintRadiusMeters: Math.round(footprintRadiusMeters),
        overlapMeters: Math.max(1, Math.round(footprintRadiusMeters - edgeDistanceMeters)),
      };
      if (!closest || candidate.edgeDistanceMeters < closest.edgeDistanceMeters) {
        closest = candidate;
      }
    }
  }
  return closest;
}

export function extractCoordinates(
  locationText?: string | null,
  explicitLatitude?: number | null,
  explicitLongitude?: number | null,
): { latitude: number | null; longitude: number | null; label: string } {
  let parsedLat: number | null =
    typeof explicitLatitude === 'number' && !Number.isNaN(explicitLatitude)
      ? explicitLatitude
      : null;
  let parsedLon: number | null =
    typeof explicitLongitude === 'number' && !Number.isNaN(explicitLongitude)
      ? explicitLongitude
      : null;
  let label = locationText ?? '';

  if (locationText) {
    try {
      const parsed = JSON.parse(locationText);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.label === 'string') {
          label = parsed.label;
        }
        if (parsedLat == null && parsed.latitude != null && !Number.isNaN(Number(parsed.latitude))) {
          parsedLat = Number(parsed.latitude);
        }
        if (
          parsedLon == null &&
          parsed.longitude != null &&
          !Number.isNaN(Number(parsed.longitude))
        ) {
          parsedLon = Number(parsed.longitude);
        }
      }
    } catch {
      // plain text location
    }
  }

  return {
    latitude: parsedLat,
    longitude: parsedLon,
    label: label || 'Chưa cập nhật địa chỉ',
  };
}

/**
 * Formats a location string which might be a JSON object like:
 * {"label": "Hẻm 40 Đường Hàng Tre", "latitude": 10.847804, "longitude": 106.812573}
 * or a plain text string into a clean, human-readable address.
 */
export function formatLocation(locationText?: string | null | undefined): string {
  return formatLocationLabel(locationText);
}

/**
 * Automatically finds an optimal take-off point around the target asset that is OUTSIDE all
 * prohibited NO_FLY_ZONE circles (with a safety margin), preferring close VLOS distances.
 */
export function findSafeTakeoffPoint(
  targetLat: number,
  targetLon: number,
): { lat: number; lon: number; distanceMeters: number } {
  const candidateDistancesMeters = [260, 380, 550, 800, 1200, 1800, 2500];
  // Prioritize East / Southeast / Northeast bearings (e.g. Thủ Thiêm riverbank) before West
  const bearingsDeg = [115, 90, 135, 65, 155, 40, 180, 15, 205, 345, 230, 315, 255, 285];
  const cosLat = Math.max(0.2, Math.cos((targetLat * Math.PI) / 180));

  for (const dist of candidateDistancesMeters) {
    for (const deg of bearingsDeg) {
      const rad = (deg * Math.PI) / 180;
      const dNorthMeters = Math.cos(rad) * dist;
      const dEastMeters = Math.sin(rad) * dist;
      const candLat = Number((targetLat + dNorthMeters / 111_320).toFixed(6));
      const candLon = Number((targetLon + dEastMeters / (111_320 * cosLat)).toFixed(6));

      // Check that the candidate is outside all NO_FLY_ZONE radii plus an 80m safety buffer
      const insideAnyNoFlyWithBuffer = VIETNAM_AIRSPACE_ZONES.some((zone) => {
        if (zone.zoneType !== 'NO_FLY_ZONE') return false;
        const d = haversineDistanceMeters(candLat, candLon, zone.latitude, zone.longitude);
        return d <= zone.radiusMeters + 80;
      });

      if (!insideAnyNoFlyWithBuffer) {
        return {
          lat: candLat,
          lon: candLon,
          distanceMeters: Math.round(
            haversineDistanceMeters(candLat, candLon, targetLat, targetLon),
          ),
        };
      }
    }
  }

  // Fallback if target is deep inside a gigantic no-fly zone: push outside the nearest NO_FLY_ZONE boundary
  const activeNoFly = VIETNAM_AIRSPACE_ZONES.find((zone) => {
    if (zone.zoneType !== 'NO_FLY_ZONE') return false;
    return (
      haversineDistanceMeters(targetLat, targetLon, zone.latitude, zone.longitude) <=
      zone.radiusMeters
    );
  });

  if (activeNoFly) {
    const safeOffsetMeters = activeNoFly.radiusMeters + 150;
    const candLat = Number(activeNoFly.latitude.toFixed(6));
    const candLon = Number(
      (activeNoFly.longitude + safeOffsetMeters / (111_320 * cosLat)).toFixed(6),
    );
    return {
      lat: candLat,
      lon: candLon,
      distanceMeters: Math.round(haversineDistanceMeters(candLat, candLon, targetLat, targetLon)),
    };
  }

  return {
    lat: Number((targetLat - 0.0012).toFixed(6)),
    lon: Number((targetLon + 0.0022).toFixed(6)),
    distanceMeters: 280,
  };
}

export interface LatLonPoint {
  lat: number;
  lon: number;
}

export interface PolygonMetrics {
  pointCount: number;
  perimeterMeters: number;
  areaSquareMeters: number;
  areaHectares: number;
}

/**
 * Calculates geodesic perimeter and enclosed surface area for a set of perimeter boundary points.
 */
export function calculatePolygonPerimeterAndArea(points: LatLonPoint[]): PolygonMetrics {
  if (points.length < 3) {
    return {
      pointCount: points.length,
      perimeterMeters: 0,
      areaSquareMeters: 0,
      areaHectares: 0,
    };
  }

  // 1. Calculate Perimeter using Haversine
  let perimeterMeters = 0;
  for (let i = 0; i < points.length; i++) {
    const nextIdx = (i + 1) % points.length;
    const p1 = points[i];
    const p2 = points[nextIdx];
    if (p1 && p2) {
      perimeterMeters += haversineDistanceMeters(p1.lat, p1.lon, p2.lat, p2.lon);
    }
  }

  // 2. Calculate Area using Planar projection relative to centroid (Shoelace)
  const centroidLat = points.reduce((acc, p) => acc + p.lat, 0) / points.length;
  const centroidLon = points.reduce((acc, p) => acc + p.lon, 0) / points.length;
  const cosLat = Math.cos((centroidLat * Math.PI) / 180);
  const R = 6371000; // Earth mean radius in meters

  const xyMeters = points.map((p) => ({
    x: (((p.lon - centroidLon) * Math.PI) / 180) * R * cosLat,
    y: (((p.lat - centroidLat) * Math.PI) / 180) * R,
  }));

  let shoelaceSum = 0;
  for (let i = 0; i < xyMeters.length; i++) {
    const j = (i + 1) % xyMeters.length;
    const p1 = xyMeters[i];
    const p2 = xyMeters[j];
    if (p1 && p2) {
      shoelaceSum += p1.x * p2.y - p2.x * p1.y;
    }
  }
  const areaSquareMeters = Math.abs(shoelaceSum) / 2;
  const areaHectares = areaSquareMeters / 10000;

  return {
    pointCount: points.length,
    perimeterMeters: Math.round(perimeterMeters),
    areaSquareMeters: Math.round(areaSquareMeters),
    areaHectares: Number(areaHectares.toFixed(2)),
  };
}

export interface LandmarkLocation {
  name: string;
  category: 'CẦU' | 'CÔNG TRÌNH' | 'NĂNG LƯỢNG' | 'CẢNG' | 'ĐỊA DANH';
  latitude: number;
  longitude: number;
  region: string;
}

export const POPULAR_VIETNAM_LANDMARKS: LandmarkLocation[] = [
  { name: 'Cầu Ba Son (Cầu Thủ Thiêm 2)', category: 'CẦU', latitude: 10.7805, longitude: 106.7108, region: 'Quận 1 / TP. Thủ Đức, TP.HCM' },
  { name: 'Cầu Phú Mỹ', category: 'CẦU', latitude: 10.7492, longitude: 106.7456, region: 'Quận 7 / TP. Thủ Đức, TP.HCM' },
  { name: 'Cầu Sài Gòn', category: 'CẦU', latitude: 10.7997, longitude: 106.7214, region: 'Bình Thạnh / TP. Thủ Đức, TP.HCM' },
  { name: 'Cầu Thủ Thiêm 1', category: 'CẦU', latitude: 10.7876, longitude: 106.7175, region: 'Bình Thạnh / TP. Thủ Đức, TP.HCM' },
  { name: 'Cầu Đồng Nai', category: 'CẦU', latitude: 10.8920, longitude: 106.8402, region: 'TP. Biên Hòa, Đồng Nai' },
  { name: 'Cầu Cần Thơ', category: 'CẦU', latitude: 10.0333, longitude: 105.8167, region: 'TP. Cần Thơ / Vĩnh Long' },
  { name: 'Cầu Rồng Đà Nẵng', category: 'CẦU', latitude: 16.0610, longitude: 108.2270, region: 'Hải Châu / Sơn Trà, TP. Đà Nẵng' },
  { name: 'Cầu Thuận Phước', category: 'CẦU', latitude: 16.0964, longitude: 108.2231, region: 'Hải Châu / Sơn Trà, TP. Đà Nẵng' },
  { name: 'Cầu Nhật Tân (Hà Nội)', category: 'CẦU', latitude: 21.0945, longitude: 105.8189, region: 'Tây Hồ / Đông Anh, Hà Nội' },
  { name: 'Cầu Long Biên (Hà Nội)', category: 'CẦU', latitude: 21.0425, longitude: 105.8569, region: 'Hoàn Kiếm / Long Biên, Hà Nội' },
  { name: 'Nhà máy Điện Hiệp Phước', category: 'NĂNG LƯỢNG', latitude: 10.6350, longitude: 106.7450, region: 'Huyện Nhà Bè, TP.HCM' },
  { name: 'Trụ điện 500kV Cát Lái', category: 'NĂNG LƯỢNG', latitude: 10.7615, longitude: 106.7754, region: 'TP. Thủ Đức, TP.HCM' },
  { name: 'Nhà máy Nhiệt điện Duyên Hải', category: 'NĂNG LƯỢNG', latitude: 9.6050, longitude: 106.5200, region: 'Trà Vinh' },
  { name: 'Cảng Cát Lái', category: 'CẢNG', latitude: 10.7620, longitude: 106.7890, region: 'TP. Thủ Đức, TP.HCM' },
  { name: 'Cảng Hiệp Phước', category: 'CẢNG', latitude: 10.6450, longitude: 106.7580, region: 'Nhà Bè, TP.HCM' },
  { name: 'Tòa nhà Landmark 81', category: 'CÔNG TRÌNH', latitude: 10.7950, longitude: 106.7218, region: 'Bình Thạnh, TP.HCM' },
  { name: 'Tòa nhà Bitexco Financial Tower', category: 'CÔNG TRÌNH', latitude: 10.7715, longitude: 106.7044, region: 'Quận 1, TP.HCM' },
  { name: 'Dinh Độc Lập / Trung tâm Quận 1', category: 'ĐỊA DANH', latitude: 10.7769, longitude: 106.6953, region: 'Quận 1, TP.HCM' },
  { name: 'Hồ Hoàn Kiếm / Trung tâm Hà Nội', category: 'ĐỊA DANH', latitude: 21.0285, longitude: 105.8542, region: 'Hoàn Kiếm, Hà Nội' },
  { name: 'Khu Công Nghệ Cao TP.HCM (SHTP)', category: 'CÔNG TRÌNH', latitude: 10.8544, longitude: 106.7925, region: 'TP. Thủ Đức, TP.HCM' },
];

export function searchVietnamLandmarks(query: string): LandmarkLocation[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return POPULAR_VIETNAM_LANDMARKS.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      item.region.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q),
  );
}

export function regularPolygonFromCircle(
  centerLat: number,
  centerLon: number,
  radiusMeters: number,
  sides = 16,
): GeoPointDto[] {
  if (radiusMeters <= 0) return [];
  const count = Math.max(3, sides);
  const cosLat = Math.max(1e-6, Math.cos((centerLat * Math.PI) / 180));
  const out: GeoPointDto[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i * 2 * Math.PI) / count;
    const dLat = ((radiusMeters / EARTH_RADIUS_METERS) * Math.cos(angle) * 180) / Math.PI;
    const dLon = ((radiusMeters / (EARTH_RADIUS_METERS * cosLat)) * Math.sin(angle) * 180) / Math.PI;
    out.push({
      latitude: Number((centerLat + dLat).toFixed(6)),
      longitude: Number((centerLon + dLon).toFixed(6)),
    });
  }
  return out;
}

export function resolveZonePolygon(zone: AirspaceZone): GeoPointDto[] {
  if (zone.polygonCoordinates && zone.polygonCoordinates.length >= 3) {
    return zone.polygonCoordinates;
  }
  return regularPolygonFromCircle(zone.latitude, zone.longitude, zone.radiusMeters, 16);
}

function projectPlanar(lat: number, lon: number, originLat: number, originLon: number) {
  const cosOrigin = Math.max(1e-6, Math.cos((originLat * Math.PI) / 180));
  return {
    x: (((lon - originLon) * Math.PI) / 180) * EARTH_RADIUS_METERS * cosOrigin,
    y: (((lat - originLat) * Math.PI) / 180) * EARTH_RADIUS_METERS,
  };
}

function pointToSegmentDist(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function isPointInPolygon(
  polygon: readonly LatLonPoint[],
  lat: number,
  lon: number,
): boolean {
  if (polygon.length < 3) return false;
  const origin = polygon[0]!;
  const pts = polygon.map((v) => projectPlanar(v.lat, v.lon, origin.lat, origin.lon));
  const p = projectPlanar(lat, lon, origin.lat, origin.lon);
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j]!;
    const b = pts[i]!;
    if (pointToSegmentDist(p, a, b) <= 0.1) return true;
    if (b.y > p.y !== a.y > p.y && p.x < ((a.x - b.x) * (p.y - b.y)) / (a.y - b.y) + b.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function distancePointToPolygonMeters(
  polygon: readonly LatLonPoint[],
  lat: number,
  lon: number,
): number {
  if (polygon.length < 3) return Infinity;
  if (isPointInPolygon(polygon, lat, lon)) return 0;
  const pts = polygon.map((v) => projectPlanar(v.lat, v.lon, lat, lon));
  const p = { x: 0, y: 0 };
  let minDist = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const dist = pointToSegmentDist(p, pts[j]!, pts[i]!);
    if (dist < minDist) minDist = dist;
  }
  return Math.round(minDist * 100) / 100;
}

function segmentsIntersect(
  a1: { x: number; y: number },
  a2: { x: number; y: number },
  b1: { x: number; y: number },
  b2: { x: number; y: number },
): boolean {
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const onSeg = (a: { x: number; y: number }, b: { x: number; y: number }, p: { x: number; y: number }) =>
    p.x >= Math.min(a.x, b.x) - 1e-6 &&
    p.x <= Math.max(a.x, b.x) + 1e-6 &&
    p.y >= Math.min(a.y, b.y) - 1e-6 &&
    p.y <= Math.max(a.y, b.y) + 1e-6;
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  if (((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) &&
      ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))) {
    return true;
  }
  return (
    (Math.abs(d1) <= 1e-6 && onSeg(b1, b2, a1)) ||
    (Math.abs(d2) <= 1e-6 && onSeg(b1, b2, a2)) ||
    (Math.abs(d3) <= 1e-6 && onSeg(a1, a2, b1)) ||
    (Math.abs(d4) <= 1e-6 && onSeg(a1, a2, b2))
  );
}

export function doPolygonsIntersect(
  polyA: readonly LatLonPoint[],
  polyB: readonly LatLonPoint[],
): boolean {
  if (polyA.length < 3 || polyB.length < 3) return false;
  if (polyA.some((v) => isPointInPolygon(polyB, v.lat, v.lon))) return true;
  if (polyB.some((v) => isPointInPolygon(polyA, v.lat, v.lon))) return true;
  const origin = polyA[0]!;
  const pA = polyA.map((v) => projectPlanar(v.lat, v.lon, origin.lat, origin.lon));
  const pB = polyB.map((v) => projectPlanar(v.lat, v.lon, origin.lat, origin.lon));
  for (let i = 0; i < pA.length; i++) {
    const a1 = pA[i]!;
    const a2 = pA[(i + 1) % pA.length]!;
    for (let j = 0; j < pB.length; j++) {
      const b1 = pB[j]!;
      const b2 = pB[(j + 1) % pB.length]!;
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

export function computePolygonCentroid(points: readonly LatLonPoint[]): LatLonPoint | null {
  if (points.length === 0) return null;
  if (points.length < 3) {
    const lat = points.reduce((acc, p) => acc + p.lat, 0) / points.length;
    const lon = points.reduce((acc, p) => acc + p.lon, 0) / points.length;
    return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) };
  }
  const originLat = points.reduce((acc, p) => acc + p.lat, 0) / points.length;
  const originLon = points.reduce((acc, p) => acc + p.lon, 0) / points.length;
  const pts = points.map((v) => projectPlanar(v.lat, v.lon, originLat, originLon));
  let signedArea2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i]!;
    const p1 = pts[(i + 1) % pts.length]!;
    const cross = p0.x * p1.y - p1.x * p0.y;
    signedArea2 += cross;
    cx += (p0.x + p1.x) * cross;
    cy += (p0.y + p1.y) * cross;
  }
  if (Math.abs(signedArea2) <= 1e-6) {
    return { lat: Number(originLat.toFixed(6)), lon: Number(originLon.toFixed(6)) };
  }
  const finalX = cx / (3 * signedArea2);
  const finalY = cy / (3 * signedArea2);
  const cosOrigin = Math.max(1e-6, Math.cos((originLat * Math.PI) / 180));
  return {
    lat: Number((originLat + (finalY / EARTH_RADIUS_METERS) * (180 / Math.PI)).toFixed(6)),
    lon: Number(
      (originLon + (finalX / (EARTH_RADIUS_METERS * cosOrigin)) * (180 / Math.PI)).toFixed(6),
    ),
  };
}

export function toLatLonPoints(points?: readonly GeoPointDto[] | null): LatLonPoint[] {
  if (!points?.length) return [];
  return points.map((p) => ({ lat: p.latitude, lon: p.longitude }));
}

export function toGeoPointDtos(points: readonly LatLonPoint[]): GeoPointDto[] {
  return points.map((p) => ({
    latitude: Number(p.lat.toFixed(6)),
    longitude: Number(p.lon.toFixed(6)),
  }));
}

export function evaluateAirspacePolygon(
  polygon: readonly LatLonPoint[],
  zones: readonly AirspaceZone[] = VIETNAM_AIRSPACE_ZONES,
): AirspaceEvaluation {
  const centroid = computePolygonCentroid(polygon) ?? { lat: 0, lon: 0 };
  if (polygon.length < 3) {
    return evaluateAirspace(centroid.lat, centroid.lon);
  }
  const withDistances: AirspaceZone[] = zones
    .map((zone) => {
      const zonePoly = toLatLonPoints(resolveZonePolygon(zone));
      let minDist = Infinity;
      if (doPolygonsIntersect(zonePoly, polygon)) {
        minDist = 0;
      } else {
        for (const v of polygon) {
          minDist = Math.min(minDist, distancePointToPolygonMeters(zonePoly, v.lat, v.lon));
        }
        for (const zv of zonePoly) {
          minDist = Math.min(minDist, distancePointToPolygonMeters(polygon, zv.lat, zv.lon));
        }
      }
      if (Number.isFinite(minDist)) {
        return {
          ...zone,
          distanceMeters: Math.round(minDist),
        };
      }
      return zone;
    })
    .sort((a, b) => {
      const rankA = a.zoneType === 'NO_FLY_ZONE' ? 0 : 1;
      const rankB = b.zoneType === 'NO_FLY_ZONE' ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      return (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
    });

  const matchingZones = withDistances.filter((z) => (z.distanceMeters ?? Infinity) === 0);
  const nearbyZones = withDistances.filter(
    (z) => (z.distanceMeters ?? Infinity) > 0 && (z.distanceMeters ?? Infinity) <= NEARBY_BUFFER_METERS,
  );
  const inNoFly = matchingZones.some((z) => z.zoneType === 'NO_FLY_ZONE');
  const inRestricted = !inNoFly && matchingZones.length > 0;
  const classification: AirspaceClassification = inNoFly
    ? 'NO_FLY_ZONE'
    : inRestricted
      ? 'RESTRICTED_ZONE'
      : 'CLEAR_ZONE';
  const restricted = inNoFly || inRestricted;
  return {
    latitude: centroid.lat,
    longitude: centroid.lon,
    classification,
    messageCode: restricted ? 'MSG28' : 'AIRSPACE_CLEAR',
    advisoryMessage: restricted ? MSG28_ADVISORY_MESSAGE : CLEAR_ADVISORY_MESSAGE,
    portalUrl: CAMBAY_PORTAL_URL,
    matchingZones,
    nearbyZones,
    boundaryPolygon: toGeoPointDtos(polygon),
  };
}

function distanceToPolygonRingsMeters(
  rings: readonly (readonly LatLonPoint[])[],
  lat: number,
  lon: number,
): number {
  if (rings.length === 0) return Infinity;
  let inside = false;
  let minDist = Infinity;
  for (const ring of rings) {
    if (ring.length < 3) continue;
    if (isPointInPolygon(ring, lat, lon)) {
      inside = !inside;
    }
    const d = distancePointToPolygonMeters(ring, lat, lon);
    if (d < minDist) minDist = d;
  }
  return inside ? 0 : minDist;
}

function toBqpAirspaceZone(feature: DecodedCambayGeoPolygon, lat: number, lon: number): AirspaceZone {
  return {
    code: feature.code,
    name: feature.name,
    region: 'Việt Nam (BQP)',
    zoneType: feature.zoneType,
    latitude: lat,
    longitude: lon,
    radiusMeters: 0,
    maxAltitudeMetersAgl: feature.zoneType === 'NO_FLY_ZONE' ? 0 : 120,
    authority: 'Cục Tác chiến — Bộ Quốc phòng (cambay.mod.gov.vn)',
    legalBasis: 'Nghị định 288/2025/NĐ-CP & Cổng thông tin cambay.mod.gov.vn',
    description:
      feature.zoneType === 'NO_FLY_ZONE'
        ? 'Khu vực cấm bay chính thức BQP.'
        : 'Khu vực hạn chế bay chính thức BQP.',
  };
}

export function evaluateTelemetryAirspaceProximity(
  latitude: number,
  longitude: number,
  proximityBufferMeters = 50,
  zones: readonly AirspaceZone[] = VIETNAM_AIRSPACE_ZONES,
): {
  insideNoFlyZone: boolean;
  withinBuffer: boolean;
  insideRestrictedZone: boolean;
  distanceMeters: number;
  zone: AirspaceZone | null;
} {
  let nearestNoFly: AirspaceZone | null = null;
  let nearestNoFlyDist = Infinity;
  let matchingRestricted: AirspaceZone | null = null;

  for (const zone of zones) {
    const dist = distancePointToPolygonMeters(resolveZonePolygon(zone).map((p) => ({
      lat: p.latitude,
      lon: p.longitude,
    })), latitude, longitude);
    if (zone.zoneType === 'NO_FLY_ZONE') {
      if (dist < nearestNoFlyDist) {
        nearestNoFlyDist = dist;
        nearestNoFly = zone;
      }
    } else if (zone.zoneType === 'RESTRICTED_ZONE' && dist === 0 && !matchingRestricted) {
      matchingRestricted = zone;
    }
  }

  if (zones === VIETNAM_AIRSPACE_ZONES) {
    const bqpFeatures = getCachedCambayFeaturesNearPoint(
      latitude,
      longitude,
      Math.max(500, proximityBufferMeters),
    );
    for (const feature of bqpFeatures) {
      const dist = distanceToPolygonRingsMeters(feature.rings, latitude, longitude);
      if (feature.zoneType === 'NO_FLY_ZONE') {
        if (dist < nearestNoFlyDist) {
          nearestNoFlyDist = dist;
          nearestNoFly = toBqpAirspaceZone(feature, latitude, longitude);
        }
      } else if (feature.zoneType === 'RESTRICTED_ZONE' && dist === 0 && !matchingRestricted) {
        matchingRestricted = toBqpAirspaceZone(feature, latitude, longitude);
      }
    }
  }

  if (nearestNoFly && nearestNoFlyDist === 0) {
    return {
      insideNoFlyZone: true,
      withinBuffer: true,
      insideRestrictedZone: Boolean(matchingRestricted),
      distanceMeters: 0,
      zone: nearestNoFly,
    };
  }
  if (nearestNoFly && nearestNoFlyDist <= proximityBufferMeters) {
    return {
      insideNoFlyZone: false,
      withinBuffer: true,
      insideRestrictedZone: Boolean(matchingRestricted),
      distanceMeters: Math.round(nearestNoFlyDist * 10) / 10,
      zone: nearestNoFly,
    };
  }
  return {
    insideNoFlyZone: false,
    withinBuffer: false,
    insideRestrictedZone: Boolean(matchingRestricted),
    distanceMeters: Number.isFinite(nearestNoFlyDist) ? Math.round(nearestNoFlyDist * 10) / 10 : Infinity,
    zone: matchingRestricted ?? nearestNoFly,
  };
}

/** Strips internal BQP authority catalog identifiers (e.g. `Vùng Cấm Bay BQP #44238`) while keeping real named places. */
export function formatReadableAirspaceZoneName(
  zoneName: string | null | undefined,
  zoneCode: string | null | undefined,
): string | null {
  const raw = (zoneName ?? '').trim();
  if (!raw) return null;
  if (/^(?:Vùng\s+(?:Cấm|Hạn\s*Chế)\s+Bay\s+)?BQP\b/i.test(raw)) return null;
  if (/^BQP[-_ ]?(?:CB|HCB)?[-_ ]?\d+$/i.test(raw)) return null;
  if (zoneCode && /^BQP[-_ ]/i.test(zoneCode) && /BQP\s*#?\d+/i.test(raw)) return null;
  const cleaned = raw
    .replace(/\s*\(cambay\.mod\.gov\.vn\)\s*/gi, ' ')
    .replace(/\s*\(?BQP(?:\s*#\d+)?\)?\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || null;
}
