import { MediaQuotaFields } from '@/shared/ui/MediaQuotaFields';
import { emptyMediaQuotas, isMediaQuotaValid, type MediaQuotaValues } from '@/shared/ui/mediaQuotaValues';
import { useMemo, useState, type FormEvent } from 'react';
import { Add, CheckRounded, CloseRounded, EditOutlined } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { getErrorMessage } from '@/shared/api/errorMessage';
import {
  localizeCategoryName,
  localizeChecklistTemplateLabel,
} from '@/shared/i18n/inspectionItemsI18n';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { paginateItems } from '@/shared/ui/pagination';
import { QueryState } from '@/shared/ui/QueryState';
import {
  DEFAULT_UNIT_BASIS_VALUES,
  formatUnitBasisShortLabel,
  normalizeDefaultUnitBasis,
  type Category,
  type ChecklistTemplate,
  type DefaultUnitBasis,
} from '../api/catalogApi';
import { useCreateChecklistTemplate, useUpdateChecklistTemplate } from '../hooks/useCatalog';

type PriceStatusFilter = 'ALL' | 'PRICED' | 'UNPRICED';

interface UnifiedPriceCatalogPanelProps {
  categories: Category[];
  templates: ChecklistTemplate[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
}

function parseOptionalPriceInput(raw: string): number | null {
  const cleaned = raw.trim().replaceAll(',', '').replaceAll('.', '');
  if (!cleaned || !/^\d+$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Unified master price catalog across all active asset categories. Lets Platform Admin view,
 * filter, add, and update default pricing & unit basis (`Fixed`, `m²`, `block 100 m²`, `H (m)`)
 * in one place without opening categories one by one.
 */
export function UnifiedPriceCatalogPanel({
  categories,
  templates,
  isLoading,
  error,
  onRetry,
}: UnifiedPriceCatalogPanelProps) {
  const { locale, t } = useLocale();
  const localeTag = locale === 'vi' ? 'vi-VN' : 'en-US';
  const createTemplate = useCreateChecklistTemplate();
  const updateTemplate = useUpdateChecklistTemplate();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState<PriceStatusFilter>('ALL');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newUnitBasis, setNewUnitBasis] = useState<DefaultUnitBasis>('FIXED');
  const [newQuotas, setNewQuotas] = useState<MediaQuotaValues>(emptyMediaQuotas);
  const [newUnitPriceVnd, setNewUnitPriceVnd] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [editingUnitBasis, setEditingUnitBasis] = useState<DefaultUnitBasis>('FIXED');
  const [editingQuotas, setEditingQuotas] = useState<MediaQuotaValues>(emptyMediaQuotas);
  const [editingUnitPriceVnd, setEditingUnitPriceVnd] = useState('');

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const checkpointItems = useMemo(() => {
    return templates
      .filter(
        (item) =>
          item.templateType === 'CATEGORY_INSPECTION_ITEM' &&
          item.active &&
          Boolean(item.categoryId) &&
          categoryById.has(item.categoryId!),
      )
      .sort((left, right) => {
        const leftCat = categoryById.get(left.categoryId ?? '')?.name ?? '';
        const rightCat = categoryById.get(right.categoryId ?? '')?.name ?? '';
        return (
          leftCat.localeCompare(rightCat) ||
          left.sortOrder - right.sortOrder ||
          left.label.localeCompare(right.label)
        );
      });
  }, [categoryById, templates]);

  const pricedCount = useMemo(
    () =>
      checkpointItems.filter(
        (item) => item.defaultUnitPriceVnd != null && item.defaultUnitPriceVnd > 0,
      ).length,
    [checkpointItems],
  );

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return checkpointItems.filter((item) => {
      if (categoryFilter !== 'ALL' && item.categoryId !== categoryFilter) {
        return false;
      }
      const hasPrice = item.defaultUnitPriceVnd != null && item.defaultUnitPriceVnd > 0;
      if (priceFilter === 'PRICED' && !hasPrice) return false;
      if (priceFilter === 'UNPRICED' && hasPrice) return false;
      if (!query) return true;
      const cat = item.categoryId ? categoryById.get(item.categoryId) : undefined;
      return (
        item.label.toLowerCase().includes(query) ||
        (item.labelVi ?? '').toLowerCase().includes(query) ||
        (cat?.name ?? '').toLowerCase().includes(query) ||
        (cat?.nameVi ?? '').toLowerCase().includes(query) ||
        (cat?.code ?? '').toLowerCase().includes(query)
      );
    });
  }, [categoryById, categoryFilter, checkpointItems, priceFilter, search]);

  const paginated = useMemo(() => paginateItems(filteredItems, page, 15), [filteredItems, page]);

  const startEdit = (item: ChecklistTemplate) => {
    setEditingId(item.id);
    setEditingLabel(item.label);
    setEditingUnitBasis(normalizeDefaultUnitBasis(item.defaultUnitBasis));
    setEditingQuotas({ minPhotos: String(item.defaultMinPhotos ?? 0), minVideos: String(item.defaultMinVideos ?? 0) });
    setEditingUnitPriceVnd(
      item.defaultUnitPriceVnd != null && item.defaultUnitPriceVnd > 0
        ? String(Math.round(item.defaultUnitPriceVnd))
        : '',
    );
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingLabel('');
    setEditingUnitBasis('FIXED');
    setEditingUnitPriceVnd('');
  };

  const saveEdit = (item: ChecklistTemplate) => {
    const trimmedLabel = editingLabel.trim();
    if (!trimmedLabel) return;
    const parsedPrice = parseOptionalPriceInput(editingUnitPriceVnd);
    updateTemplate.mutate(
      {
        id: item.id,
        input: {
          label: trimmedLabel,
          ...(item.labelVi !== undefined ? { labelVi: item.labelVi } : {}),
          sortOrder: item.sortOrder,
          active: item.active,
          defaultUnitBasis: editingUnitBasis,
  ...((Number(editingQuotas.minPhotos || 0) !== (item.defaultMinPhotos ?? 0) || Number(editingQuotas.minVideos || 0) !== (item.defaultMinVideos ?? 0)) ? { defaultMinPhotos: Number(editingQuotas.minPhotos || 0), defaultMinVideos: Number(editingQuotas.minVideos || 0) } : {}),
          ...(parsedPrice !== null
            ? { defaultUnitPriceVnd: parsedPrice, clearDefaultUnitPrice: false }
            : { defaultUnitPriceVnd: null, clearDefaultUnitPrice: true }),
        },
      },
      { onSuccess: cancelEdit },
    );
  };

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    const targetCategoryId = newCategoryId || categories[0]?.id || '';
    const trimmedLabel = newLabel.trim();
    if (!targetCategoryId || !trimmedLabel) return;
    const categoryItems = checkpointItems.filter((item) => item.categoryId === targetCategoryId);
    const nextSortOrder =
      categoryItems.reduce((highest, item) => Math.max(highest, item.sortOrder), 0) + 1;
    const parsedPrice = parseOptionalPriceInput(newUnitPriceVnd);
    createTemplate.mutate(
      {
        templateType: 'CATEGORY_INSPECTION_ITEM',
        categoryId: targetCategoryId,
        label: trimmedLabel,
        sortOrder: nextSortOrder,
        defaultUnitBasis: newUnitBasis,
  ...((newQuotas.minPhotos || newQuotas.minVideos) ? { defaultMinPhotos: Number(newQuotas.minPhotos || 0), defaultMinVideos: Number(newQuotas.minVideos || 0) } : {}),
        ...(parsedPrice !== null ? { defaultUnitPriceVnd: parsedPrice } : {}),
      },
      {
        onSuccess: () => {
          setNewLabel('');
          setNewUnitBasis('FIXED');
          setNewUnitPriceVnd('');
        },
      },
    );
  };

  const mutationError = createTemplate.error ?? updateTemplate.error;
  const mutationIsError = createTemplate.isError || updateTemplate.isError;
  const effectiveNewCategoryId = newCategoryId || categories[0]?.id || '';

  return (
    <Stack spacing={2}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
          gap: 1.5,
        }}
      >
        {[
          {
            label: t('Total checkpoints'),
            value: checkpointItems.length.toLocaleString(localeTag),
          },
          {
            label: t('Listed price configured'),
            value: `${pricedCount.toLocaleString(localeTag)} / ${checkpointItems.length.toLocaleString(localeTag)}`,
          },
          {
            label: t('Active categories'),
            value: categories.length.toLocaleString(localeTag),
          },
        ].map((metric) => (
          <Paper
            key={metric.label}
            variant="outlined"
            sx={{
              px: 2,
              py: 1.5,
              borderRadius: '10px',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {metric.label}
            </Typography>
            <Typography
              variant="h6"
              sx={{ mt: 0.25, fontWeight: 750, fontVariantNumeric: 'tabular-nums' }}
            >
              {metric.value}
            </Typography>
          </Paper>
        ))}
      </Box>

      <Paper
        variant="outlined"
        sx={{ p: 1.5, borderRadius: '10px', borderColor: 'divider', bgcolor: 'background.paper' }}
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1.25}
          sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{ flex: 1, flexWrap: 'wrap' }}
          >
            <TextField
              size="small"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={t('Search checkpoint or category...')}
              slotProps={{ htmlInput: { 'aria-label': t('Search price catalog') } }}
              sx={{ minWidth: { xs: '100%', sm: 240 }, flex: 1 }}
            />
            <Select
              size="small"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
                setPage(1);
              }}
              inputProps={{ 'aria-label': t('Filter by category') }}
              sx={{ minWidth: { xs: '100%', sm: 200 } }}
            >
              <MenuItem value="ALL">{t('All categories')}</MenuItem>
              {categories.map((category) => (
                <MenuItem key={category.id} value={category.id}>
                  {localizeCategoryName(category, locale)}
                </MenuItem>
              ))}
            </Select>
            <Select
              size="small"
              value={priceFilter}
              onChange={(event) => {
                setPriceFilter(event.target.value as PriceStatusFilter);
                setPage(1);
              }}
              inputProps={{ 'aria-label': t('Filter by price status') }}
              sx={{ minWidth: { xs: '100%', sm: 165 } }}
            >
              <MenuItem value="ALL">{t('All pricing states')}</MenuItem>
              <MenuItem value="PRICED">{t('Priced only')}</MenuItem>
              <MenuItem value="UNPRICED">{t('Unpriced only')}</MenuItem>
            </Select>
          </Stack>

          {categories.length > 0 && (
            <Button
              size="small"
              variant={addOpen ? 'outlined' : 'contained'}
              startIcon={<Add />}
              onClick={() => setAddOpen((prev) => !prev)}
              sx={{ fontWeight: 600, flexShrink: 0, height: 38 }}
            >
              {t('Add pricing item')}
            </Button>
          )}
        </Stack>

        {addOpen && categories.length > 0 && (
          <Box
            component="form"
            onSubmit={handleCreate}
            sx={{
              mt: 1.5,
              p: 1.5,
              border: '1px dashed',
              borderColor: 'divider',
              borderRadius: '10px',
              bgcolor: 'background.default',
            }}
          >
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1}
              sx={{ alignItems: { md: 'center' } }}
            >
              <Select
                size="small"
                value={effectiveNewCategoryId}
                onChange={(event) => setNewCategoryId(event.target.value)}
                inputProps={{ 'aria-label': t('New item category') }}
                sx={{ minWidth: { xs: '100%', md: 200 }, bgcolor: 'background.paper', height: 38 }}
              >
                {categories.map((category) => (
                  <MenuItem key={category.id} value={category.id}>
                    {localizeCategoryName(category, locale)}
                  </MenuItem>
                ))}
              </Select>
              <TextField
                size="small"
                fullWidth
                placeholder={t('Add standard inspection checkpoint...')}
                value={newLabel}
                onChange={(event) => setNewLabel(event.target.value)}
                slotProps={{ htmlInput: { 'aria-label': t('New catalog checkpoint label') } }}
                sx={{ '& .MuiOutlinedInput-root': { height: 38, bgcolor: 'background.paper' } }}
              />
              <Select
                size="small"
                value={newUnitBasis}
                onChange={(event) =>
                  setNewUnitBasis(normalizeDefaultUnitBasis(event.target.value))
                }
                inputProps={{ 'aria-label': t('Default unit basis') }}
                sx={{ width: { xs: '100%', md: 140 }, height: 38, bgcolor: 'background.paper', flexShrink: 0 }}
              >
                {DEFAULT_UNIT_BASIS_VALUES.map((basisOption) => (
                  <MenuItem key={basisOption} value={basisOption}>
                    {formatUnitBasisShortLabel(basisOption, locale)}
                  </MenuItem>
                ))}
              </Select>
              <TextField
                size="small"
                placeholder={t('Unit price (VND)')}
                value={newUnitPriceVnd}
                onChange={(event) => setNewUnitPriceVnd(event.target.value.replace(/[^\d]/g, ''))}
                slotProps={{
                  htmlInput: {
                    inputMode: 'numeric',
                    'aria-label': t('Default unit price (VND)'),
                  },
                }}
                sx={{
                  width: { xs: '100%', md: 165 },
                  flexShrink: 0,
                  '& .MuiOutlinedInput-root': { height: 38, bgcolor: 'background.paper' },
                }}
              />
              <Button
                type="submit"
                size="small"
                variant="contained"
                startIcon={<Add />}
                disabled={createTemplate.isPending || !newLabel.trim() || !isMediaQuotaValid(newQuotas.minPhotos) || !isMediaQuotaValid(newQuotas.minVideos)}
                sx={{ flexShrink: 0, fontWeight: 600, height: 38, px: 2 }}
              >
                {t('Add item')}
              </Button>
            </Stack>
            <Box sx={{ mt: 1.5, maxWidth: 450 }}><MediaQuotaFields suggested value={newQuotas} onChange={setNewQuotas} /></Box>
          </Box>
        )}
      </Paper>

      {mutationIsError && (
        <Alert severity="error">
          {getErrorMessage(mutationError, t('Could not save the checklist change.'))}
        </Alert>
      )}

      <QueryState
        isLoading={isLoading}
        error={error}
        onRetry={onRetry}
        isEmpty={checkpointItems.length === 0}
        empty={
          <Alert severity="info">
            {t('No checklist items defined yet. Add the first item above.')}
          </Alert>
        }
      >
        <Paper
          variant="outlined"
          sx={{ borderRadius: '10px', overflow: 'hidden', borderColor: 'divider' }}
        >
          <TableContainer>
            <Table aria-label={t('Master price catalog')}>
              <TableHead>
                <TableRow>
                  {[
                    t('Category'),
                    t('Checkpoint item'),
                    t('Unit basis'),
                    t('Listed unit price (VND)'),
                    '',
                  ].map((heading, idx) => (
                    <TableCell
                      key={heading || 'actions'}
                      align={idx === 3 || idx === 4 ? 'right' : 'left'}
                      sx={{
                        bgcolor: 'action.hover',
                        color: 'text.secondary',
                        fontSize: '0.75rem',
                        fontWeight: 650,
                        py: 1.25,
                        px: 2,
                        width: idx === 0 ? 190 : idx === 2 ? 150 : idx === 3 ? 190 : idx === 4 ? 110 : undefined,
                      }}
                    >
                      {heading}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography color="text.secondary" sx={{ py: 5, textAlign: 'center' }}>
                        {t('No checkpoints match the current filters.')}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.items.map((item) => {
                    const cat = item.categoryId ? categoryById.get(item.categoryId) : undefined;
                    const isEditing = editingId === item.id;
                    const hasPrice =
                      item.defaultUnitPriceVnd != null && item.defaultUnitPriceVnd > 0;
                    return (
                      <TableRow key={item.id} hover>
                        <TableCell sx={{ py: 1.25, px: 2, verticalAlign: 'middle' }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {cat ? localizeCategoryName(cat, locale) : '—'}
                          </Typography>
                          {cat?.code && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ fontFamily: 'monospace', fontSize: '0.7rem' }}
                            >
                              {cat.code}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ py: 1.25, px: 2, verticalAlign: 'middle' }}>
                          {isEditing ? (
                            <Stack spacing={1} sx={{ minWidth: 260 }}>
<TextField
                              size="small"
                              fullWidth
                              value={editingLabel}
                              onChange={(event) => setEditingLabel(event.target.value)}
                              slotProps={{ htmlInput: { 'aria-label': t('Edit item') } }}
                              sx={{ '& .MuiOutlinedInput-root': { height: 36 } }}
                            />
<MediaQuotaFields suggested value={editingQuotas} onChange={setEditingQuotas} />
</Stack>
                          ) : (
                            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                              {localizeChecklistTemplateLabel(item, locale)}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ py: 1.25, px: 2, verticalAlign: 'middle' }}>
                          {isEditing ? (
                            <Select
                              size="small"
                              fullWidth
                              value={editingUnitBasis}
                              onChange={(event) =>
                                setEditingUnitBasis(normalizeDefaultUnitBasis(event.target.value))
                              }
                              inputProps={{ 'aria-label': t('Edit default unit basis') }}
                              sx={{ height: 36 }}
                            >
                              {DEFAULT_UNIT_BASIS_VALUES.map((basisOption) => (
                                <MenuItem key={basisOption} value={basisOption}>
                                  {formatUnitBasisShortLabel(basisOption, locale)}
                                </MenuItem>
                              ))}
                            </Select>
                          ) : (
                            <Chip
                              size="small"
                              variant="outlined"
                              label={formatUnitBasisShortLabel(item.defaultUnitBasis, locale)}
                              sx={{
                                borderRadius: '6px',
                                fontWeight: 600,
                                borderColor: 'divider',
                                bgcolor: 'background.default',
                              }}
                            />
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ py: 1.25, px: 2, verticalAlign: 'middle' }}>
                          {isEditing ? (
                            <TextField
                              size="small"
                              fullWidth
                              value={editingUnitPriceVnd}
                              onChange={(event) =>
                                setEditingUnitPriceVnd(event.target.value.replace(/[^\d]/g, ''))
                              }
                              placeholder={t('Unit price (VND)')}
                              slotProps={{
                                htmlInput: {
                                  inputMode: 'numeric',
                                  'aria-label': t('Edit default unit price (VND)'),
                                },
                              }}
                              sx={{
                                '& .MuiOutlinedInput-root': { height: 36 },
                                '& input': {
                                  textAlign: 'right',
                                  fontVariantNumeric: 'tabular-nums',
                                },
                              }}
                            />
                          ) : hasPrice ? (
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 700,
                                color: 'primary.main',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {Number(item.defaultUnitPriceVnd).toLocaleString(localeTag)} ₫ /{' '}
                              {formatUnitBasisShortLabel(item.defaultUnitBasis, locale)}
                            </Typography>
                          ) : (
                            <Typography variant="caption" color="text.secondary">
                              {t('Not priced')}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ py: 1.25, px: 2, verticalAlign: 'middle' }}>
                          {isEditing ? (
                            <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
                              <Tooltip title={t('Save item')}>
                                <span>
                                  <IconButton
                                    size="small"
                                    color="primary"
                                    onClick={() => saveEdit(item)}
                                    disabled={updateTemplate.isPending || !editingLabel.trim() || !isMediaQuotaValid(editingQuotas.minPhotos) || !isMediaQuotaValid(editingQuotas.minVideos)}
                                    aria-label={t('Save item')}
                                  >
                                    <CheckRounded fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                              <Tooltip title={t('Cancel edit')}>
                                <IconButton
                                  size="small"
                                  onClick={cancelEdit}
                                  aria-label={t('Cancel edit')}
                                >
                                  <CloseRounded fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          ) : (
                            <Tooltip title={t('Edit item')}>
                              <IconButton
                                size="small"
                                onClick={() => startEdit(item)}
                                aria-label={`${t('Edit item')} ${item.label}`}
                              >
                                <EditOutlined fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <PaginationFooter
            page={paginated.page}
            pageSize={paginated.pageSize}
            totalCount={paginated.totalCount}
            onPageChange={setPage}
            ariaLabel={t('Price catalog pagination')}
          />
        </Paper>
      </QueryState>
    </Stack>
  );
}
