import type { DroneSpecExtractionResult, DroneSpecPreset } from '../api/mf1DroneApi';

const SERIAL_PATTERN =
  /(?:serial(?:\s*(?:no|number|#|s\/n))?(?:\s*\([^)]+\))?|s\/n|số\s*serial(?:\s*thân\s*máy)?(?:\s*\([^)]+\))?)\s*[-:]?\s*([A-Z0-9][A-Z0-9-]{4,39})/i;
const REG_NO_PATTERN =
  /(?:registration(?:\s*(?:no\.?|number|#))?(?:\s*\([^)]+\))?|certificate(?:\s*(?:no\.?|number|#))?|số\s*(?:đăng\s*ký|dk|hiệu)(?:\s*\([^)]+\))?|số\s*giấy\s*(?:chứng\s*nhận|phép))\s*[-:]\s*([A-Z0-9Đđ][A-Z0-9Đđ/-]*\d[A-Z0-9/-]{0,31})/i;
const EXPIRY_PATTERN =
  /(?:expir(?:y|es|ation)(?:\s*date)?|expires\s*on|valid\s*(?:until|to)|ngày\s*hết\s*hạn(?:\s*đăng\s*ký)?|có\s*giá\s*trị\s*đến|hiệu\s*lực\s*(?:đến|kiểm\s*định))\s*[-:]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})/i;
const MODEL_PATTERN =
  /(?:(?:drone|aircraft|uav)\s*model|model|tên\s*(?:drone|thiết\s*bị)|kiểu\s*loại)\s*[-:]\s*([^\r\n,;]{2,80})/i;
const MANUFACTURER_PATTERN =
  /(?:manufacturer|hãng\s*(?:sản\s*xuất|sx)(?:\s*\([^)]+\))?|nhà\s*sản\s*xuất)\s*[-:]\s*([^\r\n,;]{2,60})/i;
const MTOW_PATTERN =
  /(?:mtow|max(?:imum)?\s*take\s*-?off\s*weight(?:\s*\([^)]+\))?|trọng\s*lượng\s*cất\s*cánh(?:\s*\([^)]+\))?)\s*[-:]?\s*(\d+(?:[.,]\d+)?)\s*(kg|g\b)?/i;
const FLIGHT_TIME_PATTERN =
  /(?:max(?:imum)?\s*flight\s*time|thời\s*gian\s*bay(?:\s*tối\s*đa)?)\s*[-:]?\s*(\d{1,4})/;
const WIND_PATTERN =
  /(?:max(?:imum)?\s*wind\s*resistance|kháng\s*gió(?:\s*tối\s*đa)?)\s*[-:]?\s*(\d+(?:[.,]\d+)?)/;
const ALTITUDE_PATTERN =
  /(?:max(?:imum)?\s*(?:service\s*)?(?:ceiling|altitude)|trần\s*bay(?:\s*(?:tối\s*đa|nsx))?)\s*[-:]?\s*(\d+(?:[.,]\d+)?)/;
const ZOOM_PATTERN =
  /(?:optical\s*zoom|hybrid\s*zoom|zoom\s*quang\s*học)\s*[-:]?\s*(\d{1,3})\s*x?/i;
const CAMERA_PATTERN =
  /(?:camera(?:\s*(?:sensor|resolution))?|cảm\s*biến|độ\s*phân\s*giải\s*camera)\s*[-:]\s*([^\r\n]{2,60})/i;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseIsoOrDmyDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return trimmed;
  }
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const probe = new Date(year, month - 1, day);
    if (
      probe.getFullYear() !== year ||
      probe.getMonth() !== month - 1 ||
      probe.getDate() !== day
    ) {
      return null;
    }
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }
  return null;
}

function parsePositiveDecimal(raw: string | undefined): number | null {
  if (!raw) return null;
  const parsed = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseMtow(rawText: string): number | null {
  const match = MTOW_PATTERN.exec(rawText);
  if (!match) return null;
  const val = parsePositiveDecimal(match[1]);
  if (val == null) return null;
  if (match[2]?.toLowerCase() === 'g') {
    return Math.round((val / 1000) * 1000) / 1000;
  }
  return val;
}

function captureTrimmed(pattern: RegExp, input: string): string | null {
  const match = pattern.exec(input);
  const val = match?.[1]?.trim();
  return val && val.length > 0 ? val : null;
}

function extractFeaturesFromText(rawText: string): string[] {
  const lower = rawText.toLowerCase();
  const features = new Set<string>();
  if (lower.includes('rtk')) features.add('RTK_POSITIONING');
  if (lower.includes('thermal') || lower.includes('camera nhiệt')) features.add('THERMAL_CAMERA');
  if (lower.includes('lidar')) features.add('LIDAR_SCANNER');
  if (lower.includes('night vision') || lower.includes('nhìn đêm')) features.add('NIGHT_VISION');
  if (lower.includes('obstacle') || lower.includes('tránh va chạm')) {
    features.add('OBSTACLE_AVOIDANCE');
  }
  if (
    lower.includes('rth') ||
    lower.includes('return-to-home') ||
    lower.includes('return to home')
  ) {
    features.add('FAILSAFE_RTH');
  }
  if (
    lower.includes('ip54') ||
    lower.includes('ip55') ||
    lower.includes('ip45') ||
    lower.includes('weatherproof')
  ) {
    features.add('WEATHERPROOF_IP');
  }
  return Array.from(features);
}

function findMatchingPreset(
  model: string | null,
  rawText: string,
  fileName: string,
  presets: DroneSpecPreset[],
): DroneSpecPreset | null {
  if (presets.length === 0) return null;
  const haystack = `${model ?? ''} ${rawText} ${fileName}`.toLowerCase();
  if (model) {
    const modelLower = model.toLowerCase();
    const direct = presets.find((p) => {
      const pm = p.model.toLowerCase();
      return modelLower.includes(pm) || pm.includes(modelLower);
    });
    if (direct) return direct;
  }
  let best: DroneSpecPreset | null = null;
  let bestScore = 0;
  for (const p of presets) {
    const tokens = p.model
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    const hits = tokens.filter((t) => haystack.includes(t)).length;
    if (hits >= Math.min(2, tokens.length) && hits > bestScore) {
      best = p;
      bestScore = hits;
    }
  }
  return best;
}

/**
 * Parses technical drone specifications and catalog defaults directly in the browser from
 * extracted PDF text to skip slow Vision round-trips when digital documents already contain
 * complete metadata.
 */
export function parseDroneSpecDocumentText(
  rawText: string,
  fileName = '',
  presets: DroneSpecPreset[] = [],
): DroneSpecExtractionResult {
  const normalized = rawText.replace(/\u00A0/g, ' ').replace(/\u00AD/g, '-');
  const textModel = captureTrimmed(MODEL_PATTERN, normalized);
  const textManufacturer = captureTrimmed(MANUFACTURER_PATTERN, normalized);
  const serialNumber = captureTrimmed(SERIAL_PATTERN, normalized);
  const registrationNumber = captureTrimmed(REG_NO_PATTERN, normalized);
  const expiryRaw = EXPIRY_PATTERN.exec(normalized)?.[1];
  const registrationExpiresAt = parseIsoOrDmyDate(expiryRaw);
  const textMtowKg = parseMtow(normalized);
  const textFlightTime = parsePositiveDecimal(FLIGHT_TIME_PATTERN.exec(normalized)?.[1]);
  const maxFlightTimeMinutes = textFlightTime != null ? Math.round(textFlightTime) : null;
  const textWind = parsePositiveDecimal(WIND_PATTERN.exec(normalized)?.[1]);
  const textAltitude = parsePositiveDecimal(ALTITUDE_PATTERN.exec(normalized)?.[1]);
  const textZoom = captureTrimmed(ZOOM_PATTERN, normalized);
  const textCamera = captureTrimmed(CAMERA_PATTERN, normalized);

  const preset = findMatchingPreset(textModel, normalized, fileName, presets);

  const model = textModel ?? preset?.model ?? null;
  const manufacturer = textManufacturer ?? preset?.manufacturer ?? null;
  const mtowKg = textMtowKg ?? preset?.mtowKg ?? null;
  const flightTime = maxFlightTimeMinutes ?? preset?.maxFlightTimeMinutes ?? null;
  const maxWindResistanceMps = textWind ?? preset?.maxWindResistanceMps ?? null;
  const maxAltitudeMeters = textAltitude ?? preset?.maxAltitudeMeters ?? null;
  const opticalZoomLevel = textZoom ?? preset?.opticalZoomLevel ?? null;
  const cameraSensor = textCamera ?? preset?.cameraSensor ?? null;

  const featureSet = new Set<string>(extractFeaturesFromText(normalized));
  preset?.features.forEach((f) => featureSet.add(f));
  const features = Array.from(featureSet);

  const suggestedFields: string[] = [];
  if (model) suggestedFields.push('droneName');
  if (manufacturer) suggestedFields.push('manufacturer');
  if (serialNumber) suggestedFields.push('serialNumber');
  if (registrationNumber) suggestedFields.push('registrationNumber');
  if (registrationExpiresAt) suggestedFields.push('registrationExpiresAt');
  if (mtowKg != null) suggestedFields.push('mtowKg');
  if (flightTime != null) suggestedFields.push('maxFlightTimeMinutes');
  if (maxWindResistanceMps != null) suggestedFields.push('maxWindResistanceMps');
  if (maxAltitudeMeters != null) suggestedFields.push('maxAltitudeMeters');
  if (opticalZoomLevel) suggestedFields.push('opticalZoomLevel');
  if (cameraSensor) suggestedFields.push('cameraSensor');
  if (features.length > 0) suggestedFields.push('features');

  const today = new Date().toISOString().slice(0, 10);
  const documentExpired = Boolean(registrationExpiresAt && registrationExpiresAt <= today);
  const validationWarnings: string[] = [];
  if (documentExpired) {
    validationWarnings.push('DOCUMENT_EXPIRED');
  }
  if (preset && preset.mtowKg > 0 && textMtowKg != null) {
    const delta = Math.abs(textMtowKg - preset.mtowKg);
    if (delta > preset.mtowKg * 0.3) {
      validationWarnings.push('MTOW_MISMATCH_WITH_MODEL_PRESET');
    }
  }

  return {
    model,
    manufacturer,
    serialNumber,
    registrationNumber,
    registrationExpiresAt,
    mtowKg,
    maxFlightTimeMinutes: flightTime,
    maxWindResistanceMps,
    maxAltitudeMeters,
    opticalZoomLevel,
    cameraSensor,
    features,
    visionEnabled: false,
    extractionSource: preset ? 'PDF_TEXT_AND_PRESET' : 'PDF_TEXT',
    matchedPresetModel: preset?.model ?? null,
    suggestedFields,
    notices: [],
    validationWarnings,
    documentExpired,
  };
}

/**
 * Returns true when browser-extracted PDF metadata already covers all core registration identity
 * and MTOW fields so slow remote Vision calls can be skipped safely.
 */
export function isDroneSpecCoreComplete(result: DroneSpecExtractionResult): boolean {
  return Boolean(
    result.model &&
      result.manufacturer &&
      result.serialNumber &&
      result.registrationNumber &&
      result.registrationExpiresAt &&
      result.mtowKg != null,
  );
}
