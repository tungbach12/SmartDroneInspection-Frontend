import {
  CURSOR_STYLE_OPTIONS,
  type CursorStyleId,
} from './cursorDesigns';
import {
  DEFAULT_DEMO_WEATHER_OVERRIDE,
  sanitizeDemoWeatherOverride,
  type DemoWeatherOverride,
} from './demoWeather';
import type { PetModelId } from '@/features/pets3d/petModels';

export type ThemePresetId =
  | 'default'
  | 'aero-teal'
  | 'emerald-field'
  | 'cobalt-sky'
  | 'slate-steel'
  | 'amber-horizon';

export type BackgroundSource = 'default' | 'preset' | 'custom';
export type BackgroundTarget = 'both' | 'sidebar' | 'workspace';
export type CursorEffectId = 'none' | 'trail' | 'spotlight' | 'reticle' | 'ripple';
export type PetCompanionId = 'none' | PetModelId;
export type { CursorStyleId };

export interface PetCompanionOption {
  id: PetCompanionId;
  nameEn: string;
  nameVi: string;
  badgeColor: string;
}

export const PET_COMPANION_OPTIONS: readonly PetCompanionOption[] = [
  { id: 'none', nameEn: 'Off', nameVi: 'Tắt', badgeColor: '#64748B' },
  { id: 'aero-shiba', nameEn: 'Aero Shiba', nameVi: 'Aero Shiba', badgeColor: '#D97706' },
  { id: 'cyber-cat', nameEn: 'Cyber Kitty', nameVi: 'Mèo Cyber', badgeColor: '#06B6D4' },
  { id: 'spot-rover', nameEn: 'Spot Rover', nameVi: 'Robot Spot', badgeColor: '#F59E0B' },
  { id: 'drone-buddy', nameEn: 'Drone Buddy', nameVi: 'Drone Buddy', badgeColor: '#0EA5E9' },
  { id: 'sky-owl', nameEn: 'Sky Owl', nameVi: 'Cú Sky Owl', badgeColor: '#14B8A6' },
] as const;

export interface CursorEffectOption {
  id: CursorEffectId;
  labelEn: string;
  labelVi: string;
}

export const CURSOR_EFFECT_OPTIONS: readonly CursorEffectOption[] = [
  { id: 'trail', labelEn: 'Flight Trail', labelVi: 'Vệt bay' },
  { id: 'spotlight', labelEn: 'Spotlight Glow', labelVi: 'Quầng sáng' },
  { id: 'reticle', labelEn: 'Drone Reticle', labelVi: 'Tâm ngắm' },
  { id: 'ripple', labelEn: 'Click Ripple', labelVi: 'Sóng chạm' },
  { id: 'none', labelEn: 'Off', labelVi: 'Tắt' },
] as const;

export interface ThemePresetDefinition {
  id: ThemePresetId;
  labelEn: string;
  labelVi: string;
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primarySoft: string;
  lightCanvas: string;
  lightSurface: string;
  darkCanvas: string;
  darkSurface: string;
  darkInset: string;
}

export interface BackgroundPresetDefinition {
  id: string;
  labelEn: string;
  labelVi: string;
  imageUrl: string;
  category: 'eastern-art' | 'scenic-art';
}

export interface UserThemePreferences {
  presetId: ThemePresetId;
  backgroundSource: BackgroundSource;
  backgroundPresetId: string | null;
  customBackgroundDataUrl: string | null;
  customBackgroundName: string | null;
  backgroundTarget: BackgroundTarget;
  surfaceOpacity: number;
  cursorStyle: CursorStyleId;
  cursorColor: string;
  cursorEffect: CursorEffectId;
  petCompanionId: PetCompanionId;
  demoWeather: DemoWeatherOverride;
}

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: 'default',
    labelEn: 'Default Indigo',
    labelVi: 'Mặc định (Indigo)',
    primary: '#3758F9',
    primaryDark: '#2237EE',
    primaryLight: '#06B6D4',
    primarySoft: '#EFF3FF',
    lightCanvas: '#F4F4F5',
    lightSurface: '#FFFFFF',
    darkCanvas: '#09090B',
    darkSurface: '#18181B',
    darkInset: '#111114',
  },
  {
    id: 'aero-teal',
    labelEn: 'Aero Teal',
    labelVi: 'Xanh Aero Teal',
    primary: '#087E8B',
    primaryDark: '#06626C',
    primaryLight: '#22D3EE',
    primarySoft: '#ECFEFF',
    lightCanvas: '#EDF5F6',
    lightSurface: '#FFFFFF',
    darkCanvas: '#071216',
    darkSurface: '#102026',
    darkInset: '#0B191F',
  },
  {
    id: 'emerald-field',
    labelEn: 'Emerald Ops',
    labelVi: 'Xanh Emerald',
    primary: '#15803D',
    primaryDark: '#166534',
    primaryLight: '#34D399',
    primarySoft: '#ECFDF5',
    lightCanvas: '#EEF5F0',
    lightSurface: '#FFFFFF',
    darkCanvas: '#07140D',
    darkSurface: '#102118',
    darkInset: '#0B1A12',
  },
  {
    id: 'cobalt-sky',
    labelEn: 'Cobalt Sky',
    labelVi: 'Xanh Cobalt',
    primary: '#0284C7',
    primaryDark: '#0369A1',
    primaryLight: '#38BDF8',
    primarySoft: '#F0F9FF',
    lightCanvas: '#EEF5FA',
    lightSurface: '#FFFFFF',
    darkCanvas: '#08111D',
    darkSurface: '#111E2F',
    darkInset: '#0C1625',
  },
  {
    id: 'slate-steel',
    labelEn: 'Industrial Slate',
    labelVi: 'Xám Thép (Slate)',
    primary: '#334155',
    primaryDark: '#1E293B',
    primaryLight: '#94A3B8',
    primarySoft: '#F1F5F9',
    lightCanvas: '#F1F5F9',
    lightSurface: '#FFFFFF',
    darkCanvas: '#0B0F17',
    darkSurface: '#161D2B',
    darkInset: '#111722',
  },
  {
    id: 'amber-horizon',
    labelEn: 'Safety Amber',
    labelVi: 'Vàng Hổ Phách',
    primary: '#B45309',
    primaryDark: '#92400E',
    primaryLight: '#F59E0B',
    primarySoft: '#FFFBEB',
    lightCanvas: '#F6F3EE',
    lightSurface: '#FFFFFF',
    darkCanvas: '#14100A',
    darkSurface: '#211B12',
    darkInset: '#19140D',
  },
] as const;

export const BACKGROUND_PRESETS: readonly BackgroundPresetDefinition[] = [
  {
    id: 'shuimo-mist',
    labelEn: 'Shan Shui Ink Wash',
    labelVi: 'Thủy mặc Giang Nam',
    imageUrl: '/images/wallpapers/shuimo-mist.jpg',
    category: 'eastern-art',
  },
  {
    id: 'ukiyo-indigo',
    labelEn: 'Ukiyo-e Indigo Dawn',
    labelVi: 'Bình minh Ukiyo-e',
    imageUrl: '/images/wallpapers/ukiyo-indigo.jpg',
    category: 'eastern-art',
  },
  {
    id: 'kyoto-twilight',
    labelEn: 'Kyoto Anime Twilight',
    labelVi: 'Hoàng hôn Kyoto',
    imageUrl: '/images/wallpapers/kyoto-twilight.jpg',
    category: 'scenic-art',
  },
  {
    id: 'dunhuang-fresco',
    labelEn: 'Dunhuang Mineral Mural',
    labelVi: 'Bích họa Đôn Hoàng',
    imageUrl: '/images/wallpapers/dunhuang-fresco.jpg',
    category: 'eastern-art',
  },
  {
    id: 'lacquer-lotus',
    labelEn: 'Gold-Leaf Lacquer Lotus',
    labelVi: 'Sơn mài Đầm Sen',
    imageUrl: '/images/wallpapers/lacquer-lotus.jpg',
    category: 'eastern-art',
  },
  {
    id: 'nordic-aurora',
    labelEn: 'Nordic Gouache Aurora',
    labelVi: 'Sơn bột Bắc Âu',
    imageUrl: '/images/wallpapers/nordic-aurora.jpg',
    category: 'scenic-art',
  },
] as const;

const LEGACY_BACKGROUND_PRESET_MAP: Readonly<Record<string, string>> = {
  'teal-mesh': 'shuimo-mist',
  'blueprint-pattern': 'ukiyo-indigo',
  'carbon-surface': 'lacquer-lotus',
  'flight-mission': 'kyoto-twilight',
  'hero-asset': 'dunhuang-fresco',
  'drone-sunset': 'nordic-aurora',
};

export const DEFAULT_USER_THEME_PREFERENCES: UserThemePreferences = {
  presetId: 'default',
  backgroundSource: 'default',
  backgroundPresetId: null,
  customBackgroundDataUrl: null,
  customBackgroundName: null,
  backgroundTarget: 'both',
  surfaceOpacity: 0.88,
  cursorStyle: 'system',
  cursorColor: 'theme',
  cursorEffect: 'none',
  petCompanionId: 'none',
  demoWeather: { ...DEFAULT_DEMO_WEATHER_OVERRIDE },
};

export const THEME_STORAGE_KEY_PREFIX = 'sdi_custom_theme_v1';
export const MAX_BACKGROUND_FILE_BYTES = 5 * 1024 * 1024;
const COMPRESS_THRESHOLD_BYTES = 350 * 1024;
const MAX_UPLOAD_DIMENSION = 1920;

export function getUserThemeStorageKey(userId: string | null | undefined): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'guest';
  return `${THEME_STORAGE_KEY_PREFIX}:${scope}`;
}

export function getThemePreset(presetId: ThemePresetId): ThemePresetDefinition {
  return THEME_PRESETS.find((preset) => preset.id === presetId) ?? THEME_PRESETS[0]!;
}

export function getBackgroundPreset(
  backgroundPresetId: string | null,
): BackgroundPresetDefinition | null {
  if (!backgroundPresetId) return null;
  const resolvedId = LEGACY_BACKGROUND_PRESET_MAP[backgroundPresetId] ?? backgroundPresetId;
  return BACKGROUND_PRESETS.find((preset) => preset.id === resolvedId) ?? null;
}

export function resolveActiveBackgroundUrl(prefs: UserThemePreferences): string | null {
  if (prefs.backgroundSource === 'default') return null;
  if (prefs.backgroundSource === 'preset') {
    return getBackgroundPreset(prefs.backgroundPresetId)?.imageUrl ?? null;
  }
  if (prefs.backgroundSource === 'custom') {
    return prefs.customBackgroundDataUrl || null;
  }
  return null;
}

export function clampSurfaceOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_USER_THEME_PREFERENCES.surfaceOpacity;
  return Math.min(0.96, Math.max(0.72, Math.round(value * 100) / 100));
}

function isValidThemePresetId(value: unknown): value is ThemePresetId {
  return typeof value === 'string' && THEME_PRESETS.some((preset) => preset.id === value);
}

function isValidBackgroundSource(value: unknown): value is BackgroundSource {
  return value === 'default' || value === 'preset' || value === 'custom';
}

function isValidBackgroundTarget(value: unknown): value is BackgroundTarget {
  return value === 'both' || value === 'sidebar' || value === 'workspace';
}

function isValidCursorStyleId(value: unknown): value is CursorStyleId {
  return (
    typeof value === 'string' &&
    CURSOR_STYLE_OPTIONS.some((option) => option.id === value)
  );
}

function isValidCursorColor(value: unknown): value is string {
  return (
    value === 'theme' ||
    (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value))
  );
}

function isValidCursorEffectId(value: unknown): value is CursorEffectId {
  return (
    typeof value === 'string' &&
    CURSOR_EFFECT_OPTIONS.some((option) => option.id === value)
  );
}

function isValidPetCompanionId(value: unknown): value is PetCompanionId {
  return (
    typeof value === 'string' &&
    PET_COMPANION_OPTIONS.some((option) => option.id === value)
  );
}

export function sanitizeThemePreferences(raw: unknown): UserThemePreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_USER_THEME_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  const presetId = isValidThemePresetId(obj.presetId)
    ? obj.presetId
    : DEFAULT_USER_THEME_PREFERENCES.presetId;
  const backgroundSource = isValidBackgroundSource(obj.backgroundSource)
    ? obj.backgroundSource
    : DEFAULT_USER_THEME_PREFERENCES.backgroundSource;
  const resolvedBackgroundPreset =
    typeof obj.backgroundPresetId === 'string'
      ? getBackgroundPreset(obj.backgroundPresetId)
      : null;
  const backgroundPresetId = resolvedBackgroundPreset?.id ?? null;
  const customBackgroundDataUrl =
    typeof obj.customBackgroundDataUrl === 'string' &&
    obj.customBackgroundDataUrl.startsWith('data:image/')
      ? obj.customBackgroundDataUrl
      : null;
  const customBackgroundName =
    typeof obj.customBackgroundName === 'string' && obj.customBackgroundName.trim().length > 0
      ? obj.customBackgroundName.trim().slice(0, 120)
      : null;
  const backgroundTarget = isValidBackgroundTarget(obj.backgroundTarget)
    ? obj.backgroundTarget
    : DEFAULT_USER_THEME_PREFERENCES.backgroundTarget;
  const surfaceOpacity =
    typeof obj.surfaceOpacity === 'number'
      ? clampSurfaceOpacity(obj.surfaceOpacity)
      : DEFAULT_USER_THEME_PREFERENCES.surfaceOpacity;
  const cursorStyle = isValidCursorStyleId(obj.cursorStyle)
    ? obj.cursorStyle
    : DEFAULT_USER_THEME_PREFERENCES.cursorStyle;
  const cursorColor = isValidCursorColor(obj.cursorColor)
    ? obj.cursorColor
    : DEFAULT_USER_THEME_PREFERENCES.cursorColor;
  const cursorEffect = isValidCursorEffectId(obj.cursorEffect)
    ? obj.cursorEffect
    : DEFAULT_USER_THEME_PREFERENCES.cursorEffect;
  const petCompanionId = isValidPetCompanionId(obj.petCompanionId)
    ? obj.petCompanionId
    : DEFAULT_USER_THEME_PREFERENCES.petCompanionId;
  const demoWeather = sanitizeDemoWeatherOverride(obj.demoWeather);

  const normalizedSource: BackgroundSource =
    backgroundSource === 'preset' && !backgroundPresetId
      ? 'default'
      : backgroundSource === 'custom' && !customBackgroundDataUrl
        ? 'default'
        : backgroundSource;

  return {
    presetId,
    backgroundSource: normalizedSource,
    backgroundPresetId,
    customBackgroundDataUrl,
    customBackgroundName,
    backgroundTarget,
    surfaceOpacity,
    cursorStyle,
    cursorColor,
    cursorEffect,
    petCompanionId,
    demoWeather,
  };
}

export function readUserThemePreferences(
  userId: string | null | undefined,
): UserThemePreferences {
  try {
    const raw = window.localStorage.getItem(getUserThemeStorageKey(userId));
    if (!raw) return { ...DEFAULT_USER_THEME_PREFERENCES };
    const sanitized = sanitizeThemePreferences(JSON.parse(raw));
    // Demo weather overrides apply to the active session only; always boot on Live GPS weather.
    return {
      ...sanitized,
      demoWeather: { ...sanitized.demoWeather, enabled: false },
    };
  } catch {
    return { ...DEFAULT_USER_THEME_PREFERENCES };
  }
}

export function writeUserThemePreferences(
  userId: string | null | undefined,
  prefs: UserThemePreferences,
): { ok: boolean; error?: 'quota_exceeded' | 'storage_unavailable' } {
  try {
    const sanitized = sanitizeThemePreferences(prefs);
    const toPersist: UserThemePreferences = {
      ...sanitized,
      demoWeather: { ...sanitized.demoWeather, enabled: false },
    };
    window.localStorage.setItem(getUserThemeStorageKey(userId), JSON.stringify(toPersist));
    return { ok: true };
  } catch (error) {
    if (
      error instanceof DOMException &&
      (error.name === 'QuotaExceededError' || error.code === 22)
    ) {
      return { ok: false, error: 'quota_exceeded' };
    }
    return { ok: false, error: 'storage_unavailable' };
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function compressDataUrlIfPossible(dataUrl: string, mimeType: string): Promise<string> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(
          1,
          MAX_UPLOAD_DIMENSION / Math.max(img.width || 1, img.height || 1),
        );
        const targetWidth = Math.max(1, Math.round((img.width || 1) * scale));
        const targetHeight = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const outputType = mimeType === 'image/png' ? 'image/webp' : 'image/jpeg';
        const compressed = canvas.toDataURL(outputType, 0.82);
        resolve(compressed.startsWith('data:image/') && compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function processBackgroundImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('INVALID_IMAGE_TYPE');
  }
  if (file.size > MAX_BACKGROUND_FILE_BYTES) {
    throw new Error('IMAGE_TOO_LARGE');
  }
  const dataUrl = await readFileAsDataUrl(file);
  if (file.size <= COMPRESS_THRESHOLD_BYTES) {
    return dataUrl;
  }
  return compressDataUrlIfPossible(dataUrl, file.type);
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(255, 255, 255, ${alpha})`;
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
