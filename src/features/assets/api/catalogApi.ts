import { api } from '@/shared/api/client';

export interface Category {
  id: string;
  code: string;
  name: string;
  nameVi?: string | null;
  description: string | null;
  descriptionVi?: string | null;
  active: boolean;
}

export interface CategoryInput {
  code: string;
  name: string;
  nameVi?: string | null;
  description?: string | null;
  descriptionVi?: string | null;
}

export type ChecklistTemplateType = 'CATEGORY_INSPECTION_ITEM' | 'PRE_FLIGHT' | 'POST_FLIGHT';

export type DefaultUnitBasis = 'FIXED' | 'AREA_M2' | 'AREA_BLOCK_100' | 'HEIGHT_M';

export const DEFAULT_UNIT_BASIS_VALUES: readonly DefaultUnitBasis[] = [
  'FIXED',
  'AREA_M2',
  'AREA_BLOCK_100',
  'HEIGHT_M',
] as const;

export function normalizeDefaultUnitBasis(value?: string | null): DefaultUnitBasis {
  const normalized = value?.trim().toUpperCase();
  if (
    normalized === 'AREA_M2' ||
    normalized === 'AREA_BLOCK_100' ||
    normalized === 'HEIGHT_M'
  ) {
    return normalized;
  }
  return 'FIXED';
}

export function formatUnitBasisShortLabel(
  basis: DefaultUnitBasis | string | null | undefined,
  locale: 'en' | 'vi' = 'en',
): string {
  const normalized = normalizeDefaultUnitBasis(basis);
  if (normalized === 'AREA_M2') return 'm²';
  if (normalized === 'AREA_BLOCK_100') return 'block 100 m²';
  if (normalized === 'HEIGHT_M') return 'H (m)';
  return locale === 'vi' ? 'Trọn gói' : 'Fixed';
}

export function resolveCatalogLineSizing(
  basis: DefaultUnitBasis | string | null | undefined,
  dims: { areaM2?: number | null | undefined; heightM?: number | null | undefined },
): { unitBasis: DefaultUnitBasis; quantity: number; unitLabel: string } {
  const unitBasis = normalizeDefaultUnitBasis(basis);
  if (unitBasis === 'AREA_M2') {
    const quantity =
      dims.areaM2 != null && Number.isFinite(dims.areaM2) && dims.areaM2 > 0
        ? Math.max(1, Math.round(dims.areaM2))
        : 1;
    return { unitBasis, quantity, unitLabel: 'm²' };
  }
  if (unitBasis === 'AREA_BLOCK_100') {
    const quantity =
      dims.areaM2 != null && Number.isFinite(dims.areaM2) && dims.areaM2 > 0
        ? Math.max(1, Math.ceil(dims.areaM2 / 100))
        : 1;
    return { unitBasis, quantity, unitLabel: 'block 100 m²' };
  }
  if (unitBasis === 'HEIGHT_M') {
    const quantity =
      dims.heightM != null && Number.isFinite(dims.heightM) && dims.heightM > 0
        ? Math.max(1, Math.round(dims.heightM))
        : 1;
    return { unitBasis, quantity, unitLabel: 'm' };
  }
  return { unitBasis: 'FIXED', quantity: 1, unitLabel: '' };
}

export interface ChecklistTemplate {
  id: string;
  templateType: ChecklistTemplateType;
  categoryId: string | null;
  category?: string | null;
  label: string;
  labelVi?: string | null;
  details?: string | null;
  detailsVi?: string | null;
  referenceThreshold?: string | null;
  safetyCritical?: boolean;
  sortOrder: number;
  active: boolean;
  required: boolean;
  defaultUnitPriceVnd?: number | null;
  defaultUnitBasis?: DefaultUnitBasis | null;
  defaultMinPhotos?: number;
  defaultMinVideos?: number;
}

export interface CreateChecklistTemplateInput {
  templateType: ChecklistTemplateType;
  categoryId?: string | null;
  category?: string | null;
  label: string;
  labelVi?: string | null;
  details?: string | null;
  detailsVi?: string | null;
  referenceThreshold?: string | null;
  safetyCritical?: boolean;
  sortOrder?: number;
  required?: boolean;
  defaultUnitPriceVnd?: number | null;
  defaultUnitBasis?: DefaultUnitBasis | null;
  defaultMinPhotos?: number;
  defaultMinVideos?: number;
}

export interface UpdateChecklistTemplateInput {
  category?: string | null;
  label: string;
  labelVi?: string | null;
  details?: string | null;
  detailsVi?: string | null;
  referenceThreshold?: string | null;
  safetyCritical?: boolean;
  sortOrder?: number;
  active?: boolean;
  required?: boolean;
  defaultUnitPriceVnd?: number | null;
  clearDefaultUnitPrice?: boolean;
  defaultUnitBasis?: DefaultUnitBasis | null;
  defaultMinPhotos?: number;
  defaultMinVideos?: number;
}

export const catalogKeys = {
  all: ['catalog'] as const,
  categories: () => [...catalogKeys.all, 'categories'] as const,
  checklistTemplates: (type?: ChecklistTemplateType, categoryId?: string | null) =>
    [...catalogKeys.all, 'checklist-templates', type ?? 'ALL', categoryId ?? 'GLOBAL'] as const,
};

export const catalogApi = {
  listCategories: () => api.get<Category[]>('/asset-categories').then((r) => r.data),

  createCategory: (input: CategoryInput) =>
    api.post<Category>('/asset-categories', input).then((r) => r.data),

  updateCategory: (id: string, input: CategoryInput) =>
    api.put<Category>(`/asset-categories/${id}`, input).then((r) => r.data),

  listChecklistTemplates: (params?: { type?: ChecklistTemplateType; categoryId?: string | null }) =>
    api
      .get<ChecklistTemplate[]>('/asset-categories/checklist-templates', {
        params: {
          ...(params?.type ? { type: params.type } : {}),
          ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
        },
      })
      .then((r) => r.data),

  createChecklistTemplate: (input: CreateChecklistTemplateInput) =>
    api
      .post<ChecklistTemplate>('/asset-categories/checklist-templates', input)
      .then((r) => r.data),

  updateChecklistTemplate: (id: string, input: UpdateChecklistTemplateInput) =>
    api
      .put<ChecklistTemplate>(`/asset-categories/checklist-templates/${id}`, input)
      .then((r) => r.data),

  deleteChecklistTemplate: (id: string) =>
    api.delete(`/asset-categories/checklist-templates/${id}`).then(() => undefined),
};
