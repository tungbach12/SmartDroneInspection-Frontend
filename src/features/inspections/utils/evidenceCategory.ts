import { localizeInspectionItemLabel } from '@/shared/i18n/inspectionItemsI18n';

export const UNCATEGORIZED_CATEGORY = '__UNCATEGORIZED__';
export const MAX_EVIDENCE_CATEGORY_LENGTH = 300;

export interface EvidenceCategoryGroup<T> {
  key: string;
  rawValue: string | null;
  label: string;
  rank: number;
  items: T[];
}

/** Trims a raw category string and collapses blank/sentinel values to `null`. */
export function normalizeEvidenceCategory(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toUpperCase() === UNCATEGORIZED_CATEGORY) {
    return null;
  }
  return trimmed;
}

function bilingualCompareKey(raw: string): string {
  const trimmed = raw.trim();
  const canonicalEn = localizeInspectionItemLabel(trimmed, 'en').trim().toLowerCase();
  return canonicalEn || trimmed.toLowerCase();
}

/** Resolves a category value to its canonical slot within `inspectionItems` if present. */
export function resolveCategoryMatch(
  raw: string | null | undefined,
  inspectionItems?: ReadonlyArray<string> | null,
): { compareKey: string; rawValue: string | null; rank: number } {
  const normalized = normalizeEvidenceCategory(raw);
  if (!normalized) {
    return {
      compareKey: UNCATEGORIZED_CATEGORY,
      rawValue: null,
      rank: Number.MAX_SAFE_INTEGER,
    };
  }
  const needleDirect = normalized.toLowerCase();
  const needleBilingual = bilingualCompareKey(normalized);

  if (inspectionItems && inspectionItems.length > 0) {
    for (let i = 0; i < inspectionItems.length; i += 1) {
      const candidate = normalizeEvidenceCategory(inspectionItems[i]);
      if (!candidate) continue;
      if (
        candidate.toLowerCase() === needleDirect ||
        bilingualCompareKey(candidate) === needleBilingual
      ) {
        return {
          compareKey: `planned:${i}`,
          rawValue: candidate,
          rank: i,
        };
      }
    }
  }

  return {
    compareKey: `custom:${needleBilingual}`,
    rawValue: normalized,
    rank: Number.MAX_SAFE_INTEGER - 1,
  };
}

export function formatEvidenceCategoryLabel(
  raw: string | null | undefined,
  locale: string,
  t: (key: string) => string,
): string {
  const normalized = normalizeEvidenceCategory(raw);
  if (!normalized) {
    return t('Uncategorized / General');
  }
  return localizeInspectionItemLabel(normalized, locale);
}

/** Builds ordered unique category options from an inspection (including RE_INSPECTION target items fallback if none). */
export function getCategoryOptionsForInspection(
  inspection?: { inspectionItems?: ReadonlyArray<string> | null } | null,
  extraValues: ReadonlyArray<string | null | undefined> = [],
): string[] {
  const result: string[] = [];
  const seenKeys = new Set<string>();
  const add = (val: string | null | undefined) => {
    const clean = normalizeEvidenceCategory(val);
    if (!clean) return;
    const key = bilingualCompareKey(clean);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    result.push(clean);
  };
  for (const item of inspection?.inspectionItems ?? []) {
    add(item);
  }
  for (const extra of extraValues) {
    add(extra);
  }
  return result;
}

/** Groups and sorts items in canonical `inspectionItems` -> custom alphabetical -> Uncategorized order. */
export function groupAndSortByCategory<T>(
  items: ReadonlyArray<T>,
  inspectionItems: ReadonlyArray<string> | null | undefined,
  getCategory: (item: T) => string | null | undefined,
  locale: string,
  t: (key: string) => string,
): EvidenceCategoryGroup<T>[] {
  const groupMap = new Map<string, EvidenceCategoryGroup<T>>();

  for (const item of items) {
    const match = resolveCategoryMatch(getCategory(item), inspectionItems);
    let group = groupMap.get(match.compareKey);
    if (!group) {
      group = {
        key: match.rawValue ?? UNCATEGORIZED_CATEGORY,
        rawValue: match.rawValue,
        label: formatEvidenceCategoryLabel(match.rawValue, locale, t),
        rank: match.rank,
        items: [],
      };
      groupMap.set(match.compareKey, group);
    }
    group.items.push(item);
  }

  return Array.from(groupMap.values()).sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.label.localeCompare(b.label, locale.startsWith('vi') ? 'vi' : 'en');
  });
}
