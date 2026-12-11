export function savedUploadEntryKey(fileName: string, sizeBytes: number): string {
  return `${fileName}::${sizeBytes}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatCompactMediaType(contentType: string): string {
  const lower = contentType.toLowerCase();
  if (lower === 'image/jpeg' || lower === 'image/jpg') return 'JPG';
  if (lower === 'image/png') return 'PNG';
  if (lower === 'image/webp') return 'WEBP';
  if (lower === 'image/tiff') return 'TIFF';
  if (lower === 'application/pdf') return 'PDF';
  if (lower.startsWith('video/')) {
    return (lower.slice(6).toUpperCase() || 'VIDEO').split(';')[0] ?? 'VIDEO';
  }
  if (lower.startsWith('image/')) return lower.slice(6).toUpperCase();
  return contentType;
}

export function formatMmSs(seconds: number | null | undefined): string {
  const safe = Math.max(0, Math.floor(seconds ?? 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMmSsTenths(seconds: number | null | undefined): string {
  const safe = Math.max(0, seconds ?? 0);
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
}

export const EVIDENCE_FILE_ACCEPT =
  'image/png,image/jpeg,image/webp,image/tiff,video/mp4,application/pdf';

export function hasValidGps(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): boolean {
  return (
    latitude != null &&
    longitude != null &&
    Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude))
  );
}
