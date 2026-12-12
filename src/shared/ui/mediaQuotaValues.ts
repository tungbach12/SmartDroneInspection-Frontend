export interface MediaQuotaValues {
  minPhotos?: string;
  minVideos?: string;
}

export const emptyMediaQuotas = { minPhotos: '', minVideos: '' };

export function isMediaQuotaValid(value: string | undefined) {
  const quota = Number(value ?? 0);
  return Number.isInteger(quota) && quota >= 0 && quota <= 2_147_483_647;
}
