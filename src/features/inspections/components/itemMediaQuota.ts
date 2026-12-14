import { localizeInspectionItemLabel } from '@/shared/i18n/inspectionItemsI18n';
import type { ItemEvidenceProgress } from '../api/inspectionApi';

export function formatItemMediaQuotaMessage(
  progress: ReadonlyArray<ItemEvidenceProgress> | null | undefined,
  locale: string,
): string | null {
  const missing = progress?.filter((item) => !item.met);
  if (!missing?.length) return null;

  const vi = locale === 'vi';
  const missingPhotos = missing.reduce(
    (sum, item) => sum + Math.max(0, item.minPhotos - item.uploadedPhotos),
    0,
  );
  const missingVideos = missing.reduce(
    (sum, item) => sum + Math.max(0, item.minVideos - item.uploadedVideos),
    0,
  );
  const parts: string[] = [];
  if (missingPhotos > 0) {
    parts.push(
      vi ? `${missingPhotos} ảnh` : `${missingPhotos} ${missingPhotos === 1 ? 'photo' : 'photos'}`,
    );
  }
  if (missingVideos > 0) {
    parts.push(
      vi ? `${missingVideos} video` : `${missingVideos} ${missingVideos === 1 ? 'video' : 'videos'}`,
    );
  }
  const detail = parts.join(', ');

  const singleMissing = missing.length === 1 ? missing[0] : undefined;
  if (singleMissing) {
    const label = localizeInspectionItemLabel(singleMissing.itemLabel, locale);
    return detail
      ? vi
        ? `${label}: còn thiếu ${detail}.`
        : `${label}: missing ${detail}.`
      : vi
        ? `Còn thiếu bằng chứng cho hạng mục ${label}.`
        : `Missing required evidence for ${label}.`;
  }

  return detail
    ? vi
      ? `${missing.length} hạng mục chưa đủ bằng chứng yêu cầu (còn thiếu ${detail}).`
      : `${missing.length} inspection items are missing required evidence (${detail} remaining).`
    : vi
      ? `${missing.length} hạng mục chưa đủ bằng chứng yêu cầu.`
      : `${missing.length} inspection items are missing required evidence.`;
}
