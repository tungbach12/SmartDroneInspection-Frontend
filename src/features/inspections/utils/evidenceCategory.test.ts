import { describe, expect, it } from 'vitest';
import {
  UNCATEGORIZED_CATEGORY,
  formatEvidenceCategoryLabel,
  getCategoryOptionsForInspection,
  groupAndSortByCategory,
  normalizeEvidenceCategory,
  resolveCategoryMatch,
} from './evidenceCategory';

const IDENTITY_T = (key: string) => key;

describe('evidenceCategory helpers', () => {
  it('normalizes blanks and sentinel values to null', () => {
    expect(normalizeEvidenceCategory(null)).toBeNull();
    expect(normalizeEvidenceCategory('   ')).toBeNull();
    expect(normalizeEvidenceCategory(UNCATEGORIZED_CATEGORY)).toBeNull();
    expect(normalizeEvidenceCategory('  Roof Deck  ')).toBe('Roof Deck');
  });

  it('groups and sorts items by planned inspectionItems order, custom alphabetically, then uncategorized', () => {
    const planned = ['Main Rooftop Deck, Parapet Wall & Lightning Protection System', 'Curtain Wall Glass Facade & Exterior Tempered Glazing'];
    const items = [
      { id: 'uncat', cat: null },
      { id: 'custom-z', cat: 'West Canopy' },
      { id: 'curtain-en', cat: 'Curtain Wall Glass Facade & Exterior Tempered Glazing' },
      { id: 'roof-vi', cat: 'Sàn mái thượng, Tường chắn mái (Parapet) & Hệ thống chống sét' },
      { id: 'custom-a', cat: 'Access Stair' },
      { id: 'roof-en', cat: 'Main Rooftop Deck, Parapet Wall & Lightning Protection System' },
    ];

    const groups = groupAndSortByCategory(
      items,
      planned,
      (x) => x.cat,
      'en',
      IDENTITY_T,
    );

    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([
      ['roof-vi', 'roof-en'],
      ['curtain-en'],
      ['custom-a'],
      ['custom-z'],
      ['uncat'],
    ]);
    expect(groups.at(-1)?.key).toBe(UNCATEGORIZED_CATEGORY);
    expect(groups.at(-1)?.label).toBe('Uncategorized / General');
  });

  it('deduplicates bilingual equivalent options cleanly', () => {
    const options = getCategoryOptionsForInspection(
      { inspectionItems: ['Curtain Wall Glass Facade & Exterior Tempered Glazing'] },
      [
        'Hệ vách kính mặt dựng (Curtain Wall) & Kính cường lực ngoài trời',
        'Service Corridor',
        null,
      ],
    );
    expect(options).toEqual([
      'Curtain Wall Glass Facade & Exterior Tempered Glazing',
      'Service Corridor',
    ]);
  });

  it('resolves uncategorized labels cleanly in English and Vietnamese fallback', () => {
    expect(formatEvidenceCategoryLabel(null, 'en', IDENTITY_T)).toBe('Uncategorized / General');
    expect(resolveCategoryMatch('', []).compareKey).toBe(UNCATEGORIZED_CATEGORY);
  });
});
