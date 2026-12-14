import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Add, EditOutlined, PriceChangeOutlined, CategoryOutlined } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { getErrorMessage } from '@/shared/api/errorMessage';
import {
  localizeCategoryDescription,
  localizeCategoryName,
} from '@/shared/i18n/inspectionItemsI18n';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { paginateItems } from '@/shared/ui/pagination';
import { QueryState } from '@/shared/ui/QueryState';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { AdminTableToolbar } from '@/features/admin/components/AdminTableToolbar';
import { ChecklistTemplateCrudList } from '../components/ChecklistTemplateCrudList';
import { UnifiedPriceCatalogPanel } from '../components/UnifiedPriceCatalogPanel';
import {
  useCategories,
  useChecklistTemplates,
  useCreateCategory,
  useUpdateCategory,
} from '../hooks/useCatalog';
import type { Category } from '../api/catalogApi';

type CheckpointFilter = 'ALL' | 'HAS_ITEMS' | 'EMPTY';
type SortOption = 'NAME_ASC' | 'MOST_ITEMS' | 'CODE_ASC';
type CatalogViewMode = 'categories' | 'pricing';

export default function AssetCatalogPage() {
  const { locale, t } = useLocale();
  const isVi = locale === 'vi';
  const categoriesQuery = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  // One request powers the per-category checkpoint counts in the table.
  const checklistQuery = useChecklistTemplates({ type: 'CATEGORY_INSPECTION_ITEM' }, true);

  const [viewMode, setViewMode] = useState<CatalogViewMode>('categories');
  const [search, setSearch] = useState('');
  const [checkpointFilter, setCheckpointFilter] = useState<CheckpointFilter>('ALL');
  const [sort, setSort] = useState<SortOption>('NAME_ASC');
  const [page, setPage] = useState(1);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  // New category form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nameVi, setNameVi] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionVi, setDescriptionVi] = useState('');

  // Edit category form
  const [editName, setEditName] = useState('');
  const [editNameVi, setEditNameVi] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDescriptionVi, setEditDescriptionVi] = useState('');

  const categoryList = useMemo(
    () => (categoriesQuery.data ?? []).filter((category) => category.active),
    [categoriesQuery.data],
  );

  const checkpointCounts = useMemo(() => {
    const counts = new Map<string, number>();
    (checklistQuery.data ?? []).forEach((item) => {
      if (!item.categoryId) return;
      counts.set(item.categoryId, (counts.get(item.categoryId) ?? 0) + 1);
    });
    return counts;
  }, [checklistQuery.data]);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const withCounts = categoryList.map((category) => ({
      category,
      count: checkpointCounts.get(category.id) ?? 0,
    }));

    const filtered = withCounts.filter(({ category, count }) => {
      if (query) {
        const matches =
          category.name.toLowerCase().includes(query) ||
          (category.nameVi ?? '').toLowerCase().includes(query) ||
          category.code.toLowerCase().includes(query) ||
          (category.description ?? '').toLowerCase().includes(query) ||
          (category.descriptionVi ?? '').toLowerCase().includes(query);
        if (!matches) return false;
      }
      if (checkpointFilter === 'HAS_ITEMS') return count > 0;
      if (checkpointFilter === 'EMPTY') return count === 0;
      return true;
    });

    return [...filtered].sort((left, right) => {
      const leftLabel = localizeCategoryName(left.category, locale);
      const rightLabel = localizeCategoryName(right.category, locale);
      if (sort === 'MOST_ITEMS') {
        return right.count - left.count || leftLabel.localeCompare(rightLabel);
      }
      if (sort === 'CODE_ASC') {
        return left.category.code.localeCompare(right.category.code);
      }
      return leftLabel.localeCompare(rightLabel);
    });
  }, [categoryList, checkpointCounts, checkpointFilter, locale, search, sort]);

  const paginatedRows = useMemo(() => paginateItems(rows, page, 10), [rows, page]);

  const selectedCategory = categoryList.find((category) => category.id === selectedCategoryId) ?? null;

  const openCategory = (category: Category) => {
    setSelectedCategoryId(category.id);
    setEditing(false);
    setEditName(category.name);
    setEditNameVi(category.nameVi ?? '');
    setEditDescription(category.description ?? '');
    setEditDescriptionVi(category.descriptionVi ?? '');
    updateCategory.reset();
  };

  const closeCategory = () => {
    setSelectedCategoryId(null);
    setEditing(false);
  };

  const submitCategory = (event: FormEvent) => {
    event.preventDefault();
    createCategory.mutate(
      {
        code: code.trim(),
        name: name.trim(),
        nameVi: nameVi.trim() || null,
        description: description.trim() || null,
        descriptionVi: descriptionVi.trim() || null,
      },
      {
        onSuccess: (category) => {
          setCode('');
          setName('');
          setNameVi('');
          setDescription('');
          setDescriptionVi('');
          setCreateDialogOpen(false);
          openCategory(category);
        },
      },
    );
  };

  const submitEditCategory = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCategory) return;
    updateCategory.mutate(
      {
        id: selectedCategory.id,
        input: {
          code: selectedCategory.code,
          name: editName.trim(),
          nameVi: editNameVi.trim() || null,
          description: editDescription.trim() || null,
          descriptionVi: editDescriptionVi.trim() || null,
        },
      },
      {
        onSuccess: (category) => {
          setEditName(category.name);
          setEditNameVi(category.nameVi ?? '');
          setEditDescription(category.description ?? '');
          setEditDescriptionVi(category.descriptionVi ?? '');
          setEditing(false);
        },
      },
    );
  };

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, category: Category) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openCategory(category);
    }
  };

  return (
    <Box className="workspace-page workspace-page--catalog">
      <PageHeader
        title={t('Asset catalog')}
        subtitle={t(
          'Manage asset categories and the standard inspection items inspectors apply to each asset type.',
        )}
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: t('Asset catalog') },
        ]}
        actions={
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => {
              createCategory.reset();
              setCreateDialogOpen(true);
            }}
          >
            {t('New category')}
          </Button>
        }
      />

      <Box
        role="group"
        aria-label={t('Catalog views')}
        sx={{
          display: 'inline-flex',
          gap: 0.5,
          p: 0.5,
          mb: 2,
          borderRadius: '10px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.default',
        }}
      >
        <Button
          size="small"
          variant={viewMode === 'categories' ? 'contained' : 'text'}
          color={viewMode === 'categories' ? 'primary' : 'inherit'}
          disableElevation
          startIcon={<CategoryOutlined fontSize="small" />}
          onClick={() => setViewMode('categories')}
          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 650 }}
        >
          {t('Categories')}
        </Button>
        <Button
          size="small"
          variant={viewMode === 'pricing' ? 'contained' : 'text'}
          color={viewMode === 'pricing' ? 'primary' : 'inherit'}
          disableElevation
          startIcon={<PriceChangeOutlined fontSize="small" />}
          onClick={() => setViewMode('pricing')}
          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 650 }}
        >
          {t('Master price catalog')}
        </Button>
      </Box>

      {viewMode === 'pricing' ? (
        <UnifiedPriceCatalogPanel
          categories={categoryList}
          templates={checklistQuery.data ?? []}
          isLoading={categoriesQuery.isLoading || checklistQuery.isLoading}
          error={categoriesQuery.error ?? checklistQuery.error}
          onRetry={() => {
            void categoriesQuery.refetch();
            void checklistQuery.refetch();
          }}
        />
      ) : (
        <>
          <AdminTableToolbar
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder={t('Search name, code, or description')}
        searchLabel={t('Search categories')}
        visibleCount={rows.length}
        totalCount={categoryList.length}
        filters={[
          {
            key: 'checkpoints',
            label: t('Inspection items'),
            value: checkpointFilter,
            options: [
              { value: 'ALL', label: t('All items') },
              { value: 'HAS_ITEMS', label: t('Has items') },
              { value: 'EMPTY', label: t('Empty') },
            ],
            onChange: (value) => {
              setCheckpointFilter(value as CheckpointFilter);
              setPage(1);
            },
          },
          {
            key: 'sort',
            label: t('Sort'),
            value: sort,
            allValue: 'NAME_ASC',
            options: [
              { value: 'NAME_ASC', label: t('Name A–Z') },
              { value: 'MOST_ITEMS', label: t('Most items') },
              { value: 'CODE_ASC', label: t('Code A–Z') },
            ],
            onChange: (value) => {
              setSort(value as SortOption);
              setPage(1);
            },
          },
        ]}
      />

      <QueryState
        isLoading={categoriesQuery.isLoading}
        error={categoriesQuery.error}
        onRetry={() => void categoriesQuery.refetch()}
        isEmpty={categoryList.length === 0}
        empty={
          <Alert severity="info">
            {t('No categories yet. Use "New category" to create the first one.')}
          </Alert>
        }
      >
        <Paper
          variant="outlined"
          sx={{ borderRadius: '10px', overflow: 'hidden', borderColor: 'divider' }}
        >
          <TableContainer>
            <Table aria-label={t('Asset catalog')} sx={{ tableLayout: { md: 'fixed' } }}>
              <TableHead>
                <TableRow>
                  {[t('Category'), t('Code'), t('Inspection items'), ''].map((label, index) => (
                    <TableCell
                      key={label || 'manage'}
                      align={index === 3 ? 'right' : 'left'}
                      sx={{
                        width: index === 1 ? 190 : index === 2 ? 155 : index === 3 ? 120 : undefined,
                        bgcolor: (muiTheme) =>
                          muiTheme.palette.mode === 'dark'
                            ? 'rgba(255, 255, 255, 0.03)'
                            : '#F9FAFB',
                        color: 'text.secondary',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        letterSpacing: '0.02em',
                        py: 1.25,
                        px: 2,
                      }}
                    >
                      {label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>
                        {t('No categories match the current filters.')}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedRows.items.map(({ category, count }) => (
                    <TableRow
                      key={category.id}
                      hover
                      tabIndex={0}
                      onClick={() => openCategory(category)}
                      onKeyDown={(event) => handleRowKeyDown(event, category)}
                      sx={{
                        cursor: 'pointer',
                        '&:hover': { bgcolor: 'action.hover' },
                        '&:focus-visible': {
                          outline: '2px solid',
                          outlineColor: 'primary.main',
                          outlineOffset: -2,
                        },
                      }}
                    >
                      <TableCell sx={{ py: 1.5, px: 2, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 650, fontSize: '0.875rem' }}>
                          {localizeCategoryName(category, locale)}
                        </Typography>
                        {(isVi ? category.name : category.nameVi) && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', fontWeight: 500 }}
                          >
                            {isVi ? category.name : category.nameVi}
                          </Typography>
                        )}
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            display: 'block',
                            mt: 0.25,
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {localizeCategoryDescription(category, locale) || t('No description yet.')}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, px: 2 }}>
                        <Box
                          component="span"
                          sx={{
                            px: 0.75,
                            py: 0.125,
                            borderRadius: '6px',
                            border: '1px solid',
                            borderColor: 'divider',
                            bgcolor: 'background.default',
                            fontFamily: 'monospace',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: 'text.primary',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {category.code}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, px: 2 }}>
                        <Typography variant="body2" color={count > 0 ? 'text.primary' : 'text.secondary'}>
                          {count} {t('items')}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ py: 1.5, px: 2 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<EditOutlined sx={{ fontSize: 16 }} />}
                          aria-label={`${t('Manage')} ${category.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openCategory(category);
                          }}
                          sx={{ borderColor: 'divider', whiteSpace: 'nowrap' }}
                        >
                          {t('Manage')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <PaginationFooter
            page={paginatedRows.page}
            pageSize={paginatedRows.pageSize}
            totalCount={paginatedRows.totalCount}
            onPageChange={setPage}
            ariaLabel={t('Asset catalog pagination')}
          />
        </Paper>
      </QueryState>
        </>
      )}

      <Dialog open={Boolean(selectedCategory)} onClose={closeCategory} fullWidth maxWidth="md">
        {selectedCategory && (
          <>
            <DialogTitle sx={{ fontWeight: 700, pr: 6 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography component="span" sx={{ fontWeight: 700, fontSize: '1rem' }}>
                    {t('Category profile')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {t('Category identity used across inspections and reports.')}
                  </Typography>
                </Box>
                <Box
                  component="span"
                  sx={{
                    alignSelf: { xs: 'flex-start', sm: 'center' },
                    px: 1,
                    py: 0.375,
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.default',
                    fontFamily: 'monospace',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: 'text.primary',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {selectedCategory.code}
                </Box>
              </Stack>
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack spacing={2.5}>
                {updateCategory.isError && (
                  <Alert severity="error">
                    {getErrorMessage(
                      updateCategory.error,
                      t('Could not update the category.'),
                    )}
                  </Alert>
                )}
                {updateCategory.isSuccess && !editing && (
                  <Alert severity="success">{t('Category updated successfully.')}</Alert>
                )}

                <Box>
                  <Stack
                    direction="row"
                    sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}
                  >
                    <Typography variant="h6" component="h2" sx={{ fontWeight: 700, fontSize: '1rem' }}>
                      {t('Category details')}
                    </Typography>
                    {!editing && (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<EditOutlined sx={{ fontSize: 16 }} />}
                        onClick={() => setEditing(true)}
                        sx={{ borderColor: 'divider' }}
                      >
                        {t('Edit details')}
                      </Button>
                    )}
                  </Stack>

                  {editing ? (
                    <Box component="form" onSubmit={submitEditCategory}>
                      <Stack spacing={2}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                          <TextField
                            required
                            autoFocus
                            fullWidth
                            size="small"
                            label={t('Name (English)')}
                            value={editName}
                            onChange={(event) => setEditName(event.target.value)}
                          />
                          <TextField
                            fullWidth
                            size="small"
                            label={t('Name (Vietnamese)')}
                            value={editNameVi}
                            onChange={(event) => setEditNameVi(event.target.value)}
                          />
                        </Stack>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                          <TextField
                            size="small"
                            fullWidth
                            multiline
                            minRows={3}
                            label={t('Description (English)')}
                            value={editDescription}
                            onChange={(event) => setEditDescription(event.target.value)}
                          />
                          <TextField
                            size="small"
                            fullWidth
                            multiline
                            minRows={3}
                            label={t('Description (Vietnamese)')}
                            value={editDescriptionVi}
                            onChange={(event) => setEditDescriptionVi(event.target.value)}
                          />
                        </Stack>
                        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                          <Button
                            type="button"
                            size="small"
                            color="inherit"
                            onClick={() => {
                              setEditing(false);
                              setEditName(selectedCategory.name);
                              setEditNameVi(selectedCategory.nameVi ?? '');
                              setEditDescription(selectedCategory.description ?? '');
                              setEditDescriptionVi(selectedCategory.descriptionVi ?? '');
                            }}
                          >
                            {t('Cancel')}
                          </Button>
                          <Button
                            type="submit"
                            size="small"
                            variant="contained"
                            disabled={
                              updateCategory.isPending ||
                              !editName.trim() ||
                              (editName.trim() === selectedCategory.name &&
                                editNameVi.trim() === (selectedCategory.nameVi ?? '').trim() &&
                                editDescription.trim() ===
                                  (selectedCategory.description ?? '').trim() &&
                                editDescriptionVi.trim() ===
                                  (selectedCategory.descriptionVi ?? '').trim())
                            }
                          >
                            {updateCategory.isPending ? t('Saving…') : t('Save changes')}
                          </Button>
                        </Stack>
                      </Stack>
                    </Box>
                  ) : (
                    <Stack spacing={1.25}>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                            {t('Name (English)')}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {selectedCategory.name}
                          </Typography>
                        </Box>
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                            {t('Name (Vietnamese)')}
                          </Typography>
                          <Typography
                            variant="body2"
                            color={selectedCategory.nameVi ? 'text.primary' : 'text.secondary'}
                            sx={{ fontWeight: selectedCategory.nameVi ? 600 : 400 }}
                          >
                            {selectedCategory.nameVi || t('Not set')}
                          </Typography>
                        </Box>
                      </Stack>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                            {t('Description (English)')}
                          </Typography>
                          <Typography
                            variant="body2"
                            color={selectedCategory.description ? 'text.primary' : 'text.secondary'}
                          >
                            {selectedCategory.description || t('No description yet.')}
                          </Typography>
                        </Box>
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                            {t('Description (Vietnamese)')}
                          </Typography>
                          <Typography
                            variant="body2"
                            color={
                              selectedCategory.descriptionVi ? 'text.primary' : 'text.secondary'
                            }
                          >
                            {selectedCategory.descriptionVi || t('No description yet.')}
                          </Typography>
                        </Box>
                      </Stack>
                    </Stack>
                  )}
                </Box>

                <Divider />

                <ChecklistTemplateCrudList
                  title={t('Standard Inspection Items')}
                  subtitle={t('Default inspection items for this category.')}
                  templateType="CATEGORY_INSPECTION_ITEM"
                  categoryId={selectedCategory.id}
                  placeholder={t('Add standard inspection item...')}
                  collapsibleAdd
                  addButtonLabel={t('+ Add inspection item')}
                />
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={closeCategory}>{t('Close')}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <form onSubmit={submitCategory}>
          <DialogTitle>{t('New category')}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {createCategory.isError && (
                <Alert severity="error">
                  {getErrorMessage(createCategory.error, t('Could not save the category.'))}
                </Alert>
              )}
              <TextField
                required
                autoFocus
                size="small"
                label={t('Code')}
                placeholder="HIGH_RISE_OFFICE"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  required
                  fullWidth
                  size="small"
                  label={t('Name (English)')}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                <TextField
                  fullWidth
                  size="small"
                  label={t('Name (Vietnamese)')}
                  value={nameVi}
                  onChange={(event) => setNameVi(event.target.value)}
                />
              </Stack>
              <TextField
                size="small"
                multiline
                minRows={2}
                label={t('Description (English)')}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              <TextField
                size="small"
                multiline
                minRows={2}
                label={t('Description (Vietnamese)')}
                value={descriptionVi}
                onChange={(event) => setDescriptionVi(event.target.value)}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCreateDialogOpen(false)}>{t('Cancel')}</Button>
            <Button
              type="submit"
              variant="contained"
              startIcon={<Add />}
              disabled={createCategory.isPending || !code.trim() || !name.trim()}
            >
              {createCategory.isPending ? t('Saving…') : t('Save category')}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
