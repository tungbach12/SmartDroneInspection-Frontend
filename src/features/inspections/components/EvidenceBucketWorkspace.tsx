import { useState, type ReactNode } from 'react';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import InboxOutlined from '@mui/icons-material/InboxOutlined';
import MovieOutlined from '@mui/icons-material/MovieOutlined';
import {
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Divider,
  IconButton,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { AuthenticatedMedia } from '@/shared/ui/AuthenticatedMedia';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { inspectionApi, type EvidenceItem } from '../api/inspectionApi';
import { formatEvidenceCategoryLabel } from '../utils/evidenceCategory';
import type { DuplicateFilenameResolution } from '../utils/evidenceFileName';
import { EVIDENCE_FILE_ACCEPT, formatBytes, formatMmSs } from '../utils/evidenceFormatting';
import {
  EvidenceStagedQueue,
  type QueuedUploadFile,
  type SavedUploadRef,
} from './EvidenceStagedQueue';

export const ALL_BUCKETS_KEY = '__ALL__';

export interface EvidenceItemBucket {
  key: string;
  code: string;
  label: string;
  inspectionItemValue: string | null;
  isUncategorized?: boolean;
  items: EvidenceItem[];
  stagedItems: QueuedUploadFile[];
}

interface EvidenceBucketWorkspaceProps {
  inspectionId: string;
  buckets: EvidenceItemBucket[];
  allItems: EvidenceItem[];
  allStagedItems: QueuedUploadFile[];
  activeBucketKey: string;
  onSelectBucket: (bucketKey: string) => void;
  selectedEvidence: EvidenceItem | null;
  onSelectEvidence: (item: EvidenceItem) => void;
  selectedBatchIds: string[];
  onToggleBatchItem: (itemId: string, checked: boolean) => void;
  onToggleSelectAllInScope: (activeItems: EvidenceItem[]) => void;
  allScopeActiveSelected: boolean;
  hasBatchSelection: boolean;
  onOpenAssignCategory: () => void;
  onOpenDeleteConfirm: () => void;
  deleteButtonLabel: string;
  deleting: boolean;
  canUploadEvidence: boolean;
  canEditEvidence: boolean;
  totalEvidenceCount: number;
  displayedEvidenceCount: number;
  categoryOptions: string[];
  savedUploads: Record<string, SavedUploadRef>;
  stagedResolutionById: Map<string, DuplicateFilenameResolution>;
  fileErrors: Record<string, { label: string; message: string }>;
  fileProgress: Record<string, number>;
  activeUploadSession: { queueId: string; fileName: string; sessionId: string } | null;
  onStageFilesForBucket: (files: File[], targetCategory: string | null) => void;
  onUpdateQueueItemCategory: (itemId: string, nextCategory: string | null) => void;
  onCancelResumableUpload: (item: QueuedUploadFile) => void;
  onRemoveFromQueue: (itemId: string) => void;
  renderPreviewStage: (
    selected: EvidenceItem,
    toolbarAction?: ReactNode,
    showCategoryBadge?: boolean,
  ) => ReactNode;
}

/**
 * Option 03 3-Column Master-List-Detail Step 5 workspace:
 * - Column 1: `All captures (View all)` + clickable/droppable item bucket cards (`01..0N` + `Others`)
 * - Column 2: Scoped file list with thumbnails, batch selection, and true per-scope pagination (`1–8 of 8`, `1–8 of 12`)
 * - Column 3: Staging queue, batch actions, and fixed-height Preview Stage
 */
export function EvidenceBucketWorkspace({
  inspectionId,
  buckets,
  allItems,
  allStagedItems,
  activeBucketKey,
  onSelectBucket,
  selectedEvidence,
  onSelectEvidence,
  selectedBatchIds,
  onToggleBatchItem,
  onToggleSelectAllInScope,
  allScopeActiveSelected,
  hasBatchSelection,
  onOpenAssignCategory,
  onOpenDeleteConfirm,
  deleteButtonLabel,
  deleting,
  canUploadEvidence,
  canEditEvidence,
  totalEvidenceCount,
  displayedEvidenceCount,
  categoryOptions,
  savedUploads,
  stagedResolutionById,
  fileErrors,
  fileProgress,
  activeUploadSession,
  onStageFilesForBucket,
  onUpdateQueueItemCategory,
  onCancelResumableUpload,
  onRemoveFromQueue,
  renderPreviewStage,
}: EvidenceBucketWorkspaceProps) {
  const { t, locale } = useLocale();
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [pageState, setPageState] = useState<{ scopeKey: string; page: number }>({
    scopeKey: activeBucketKey,
    page: 1,
  });
  const [listPageSize, setListPageSize] = useState<number>(8);

  const isAllScope = activeBucketKey === ALL_BUCKETS_KEY;
  const activeBucket = !isAllScope
    ? (buckets.find((b) => b.key === activeBucketKey) ?? buckets[0] ?? null)
    : null;
  if (!isAllScope && !activeBucket) return null;

  const scopeKey = isAllScope ? ALL_BUCKETS_KEY : activeBucket!.key;
  const scopeItems = isAllScope ? allItems : activeBucket!.items;
  const scopeStagedItems = isAllScope ? allStagedItems : activeBucket!.stagedItems;
  const targetDropCategory = isAllScope ? null : activeBucket!.inspectionItemValue;

  const activeItemsInScope = scopeItems.filter((item) => !item.isDeleted);
  const showMultiSelect = activeItemsInScope.length >= 2;

  // Compute scoped page synchronously from active scopeKey without cascading effects.
  const requestedPage = pageState.scopeKey === scopeKey ? pageState.page : 1;
  const effectivePageSize =
    listPageSize >= 999 ? Math.max(scopeItems.length, 1) : Math.max(1, listPageSize);
  const totalPages = Math.max(1, Math.ceil(scopeItems.length / effectivePageSize));
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = (currentPage - 1) * effectivePageSize;
  const pagedItems = scopeItems.slice(startIndex, startIndex + effectivePageSize);
  const startDisplay = scopeItems.length === 0 ? 0 : startIndex + 1;
  const endDisplay = startIndex + pagedItems.length;

  const selectedInPage =
    (selectedEvidence && pagedItems.find((item) => item.id === selectedEvidence.id)) ??
    pagedItems[0] ??
    null;

  const emptyTitle =
    totalEvidenceCount === 0
      ? t('No evidence recorded')
      : displayedEvidenceCount === 0
        ? t('No evidence matches these filters')
        : isAllScope
          ? t('No captures match the active filters')
          : t('No captures in this inspection item yet');

  const chooseFilesButton = canUploadEvidence ? (
    <Button
      component="label"
      variant={scopeItems.length === 0 ? 'contained' : 'outlined'}
      size="small"
      startIcon={<CloudUploadOutlined fontSize="small" />}
      aria-label={t('Choose files')}
      sx={{
        borderRadius: '8px',
        textTransform: 'none',
        fontWeight: 600,
        minHeight: 34,
        ...(scopeItems.length > 0 && {
          borderColor: 'divider',
          color: 'text.primary',
        }),
      }}
    >
      {t('Choose files')}
      <input
        hidden
        type="file"
        multiple
        accept={EVIDENCE_FILE_ACCEPT}
        onChange={(event) => {
          const chosen = Array.from(event.target.files ?? []);
          onStageFilesForBucket(chosen, targetDropCategory);
          event.target.value = '';
        }}
      />
    </Button>
  ) : null;

  const switchPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setPageState({ scopeKey, page: clamped });
    const nextStart = (clamped - 1) * effectivePageSize;
    const firstOnNextPage = scopeItems[nextStart];
    if (firstOnNextPage) {
      onSelectEvidence(firstOnNextPage);
    }
  };

  return (
    <Box
      sx={{
        width: '100%',
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          md: '220px 235px minmax(0, 1fr)',
          lg: '250px 260px minmax(0, 1fr)',
        },
        alignItems: 'stretch',
      }}
    >
      {/* Column 1: View All + Item Buckets */}
      <Stack
        spacing={0.75}
        aria-label={t('Inspection items')}
        sx={{
          p: { xs: 1.25, sm: 1.5 },
          bgcolor: 'background.default',
          borderRight: { md: '1px solid' },
          borderBottom: { xs: '1px solid', md: 'none' },
          borderColor: 'divider',
        }}
      >
        <ButtonBase
          type="button"
          aria-pressed={isAllScope}
          onClick={() => {
            setPageState({ scopeKey: ALL_BUCKETS_KEY, page: 1 });
            onSelectBucket(ALL_BUCKETS_KEY);
          }}
          onDragOver={
            canUploadEvidence
              ? (event) => {
                  event.preventDefault();
                  if (dragOverKey !== ALL_BUCKETS_KEY) setDragOverKey(ALL_BUCKETS_KEY);
                }
              : undefined
          }
          onDragLeave={
            canUploadEvidence
              ? () => {
                  if (dragOverKey === ALL_BUCKETS_KEY) setDragOverKey(null);
                }
              : undefined
          }
          onDrop={
            canUploadEvidence
              ? (event) => {
                  event.preventDefault();
                  setDragOverKey(null);
                  const files = Array.from(event.dataTransfer?.files ?? []);
                  if (files.length > 0) {
                    setPageState({ scopeKey: ALL_BUCKETS_KEY, page: 1 });
                    onSelectBucket(ALL_BUCKETS_KEY);
                    onStageFilesForBucket(files, null);
                  }
                }
              : undefined
          }
          sx={(theme) => ({
            width: '100%',
            textAlign: 'left',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            px: 1.1,
            py: 0.85,
            borderRadius: '8px',
            border: '1px',
            borderStyle: isAllScope || dragOverKey === ALL_BUCKETS_KEY ? 'solid' : 'dashed',
            borderColor:
              isAllScope || dragOverKey === ALL_BUCKETS_KEY
                ? theme.palette.primary.main
                : theme.palette.divider,
            bgcolor: isAllScope
              ? alpha(theme.palette.primary.main, 0.08)
              : theme.palette.background.paper,
            boxShadow: isAllScope ? `0 0 0 1px ${alpha(theme.palette.primary.main, 0.2)}` : 'none',
            transition: 'border-color 140ms ease, background-color 140ms ease',
            '&:hover': {
              borderColor: isAllScope
                ? theme.palette.primary.main
                : theme.palette.text.disabled,
              bgcolor: isAllScope
                ? alpha(theme.palette.primary.main, 0.1)
                : theme.palette.action.hover,
            },
          })}
        >
          <Stack direction="row" spacing={0.9} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
            <Box
              component="span"
              sx={(theme) => ({
                px: 0.65,
                height: 22,
                borderRadius: '6px',
                display: 'inline-grid',
                placeItems: 'center',
                flexShrink: 0,
                fontSize: '0.67rem',
                fontWeight: 700,
                fontFamily: 'monospace',
                bgcolor: isAllScope
                  ? alpha(theme.palette.primary.main, 0.14)
                  : alpha(theme.palette.text.primary, 0.06),
                color: isAllScope ? theme.palette.primary.main : theme.palette.text.secondary,
              })}
            >
              ALL
            </Box>
            <Typography
              variant="body2"
              sx={{
                fontSize: '0.8rem',
                fontWeight: isAllScope ? 650 : 600,
                lineHeight: 1.25,
                color: 'text.primary',
              }}
            >
              {t('All captures (View all)')}
            </Typography>
          </Stack>
          <Box
            component="span"
            sx={(theme) => ({
              px: 0.75,
              py: 0.15,
              borderRadius: '5px',
              fontSize: '0.68rem',
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              bgcolor: alpha(theme.palette.text.primary, 0.07),
              color: theme.palette.text.secondary,
              whiteSpace: 'nowrap',
            })}
          >
            {allItems.length} {t('total')}
          </Box>
        </ButtonBase>

        <Divider sx={{ my: 0.25 }} />

        {buckets.map((bucket) => {
          const isSelected = !isAllScope && bucket.key === activeBucket?.key;
          const isDragHover = dragOverKey === bucket.key;
          const savedCount = bucket.items.length;
          const stagedCount = bucket.stagedItems.length;

          return (
            <ButtonBase
              key={bucket.key}
              type="button"
              aria-pressed={isSelected}
              title={bucket.label}
              onClick={() => {
                setPageState({ scopeKey: bucket.key, page: 1 });
                onSelectBucket(bucket.key);
              }}
              onDragOver={
                canUploadEvidence
                  ? (event) => {
                      event.preventDefault();
                      if (dragOverKey !== bucket.key) setDragOverKey(bucket.key);
                    }
                  : undefined
              }
              onDragLeave={
                canUploadEvidence
                  ? () => {
                      if (dragOverKey === bucket.key) setDragOverKey(null);
                    }
                  : undefined
              }
              onDrop={
                canUploadEvidence
                  ? (event) => {
                      event.preventDefault();
                      setDragOverKey(null);
                      const files = Array.from(event.dataTransfer?.files ?? []);
                      if (files.length > 0) {
                        setPageState({ scopeKey: bucket.key, page: 1 });
                        onSelectBucket(bucket.key);
                        onStageFilesForBucket(files, bucket.inspectionItemValue);
                      }
                    }
                  : undefined
              }
              sx={(theme) => ({
                width: '100%',
                textAlign: 'left',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 0.9,
                px: 1.05,
                py: 0.85,
                borderRadius: '8px',
                border: '1px solid',
                borderColor:
                  isSelected || isDragHover ? theme.palette.primary.main : theme.palette.divider,
                bgcolor: isSelected
                  ? alpha(theme.palette.primary.main, 0.06)
                  : isDragHover
                    ? alpha(theme.palette.primary.main, 0.04)
                    : theme.palette.background.paper,
                boxShadow: isSelected ? `0 0 0 1px ${alpha(theme.palette.primary.main, 0.2)}` : 'none',
                transition: 'border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease',
                '&:hover': {
                  borderColor: isSelected
                    ? theme.palette.primary.main
                    : theme.palette.text.disabled,
                  bgcolor: isSelected
                    ? alpha(theme.palette.primary.main, 0.08)
                    : theme.palette.action.hover,
                },
              })}
            >
              <Stack direction="row" spacing={0.9} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                <Box
                  component="span"
                  sx={(theme) => ({
                    width: 22,
                    height: 22,
                    borderRadius: '6px',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    fontFamily: 'monospace',
                    bgcolor: bucket.isUncategorized
                      ? alpha(theme.palette.text.primary, 0.06)
                      : isSelected
                        ? alpha(theme.palette.primary.main, 0.14)
                        : alpha(theme.palette.text.primary, 0.05),
                    color: bucket.isUncategorized
                      ? theme.palette.text.secondary
                      : isSelected
                        ? theme.palette.primary.main
                        : theme.palette.text.secondary,
                  })}
                >
                  {bucket.code}
                </Box>
                <Typography
                  variant="body2"
                  sx={{
                    fontSize: '0.79rem',
                    fontWeight: isSelected ? 600 : 500,
                    lineHeight: 1.3,
                    color: 'text.primary',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {bucket.label}
                </Typography>
              </Stack>

              <Stack spacing={0.35} sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
                {savedCount > 0 && (
                  <Box
                    component="span"
                    sx={(theme) => ({
                      px: 0.7,
                      py: 0.15,
                      borderRadius: '5px',
                      fontSize: '0.675rem',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      bgcolor: alpha(theme.palette.success.main, 0.12),
                      color: theme.palette.success.dark,
                      whiteSpace: 'nowrap',
                    })}
                  >
                    {savedCount} {t('saved')}
                  </Box>
                )}
                {stagedCount > 0 && (
                  <Box
                    component="span"
                    sx={(theme) => ({
                      px: 0.7,
                      py: 0.15,
                      borderRadius: '5px',
                      fontSize: '0.675rem',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      bgcolor: alpha(theme.palette.primary.main, 0.12),
                      color: theme.palette.primary.main,
                      whiteSpace: 'nowrap',
                    })}
                  >
                    {stagedCount} {t('staged')}
                  </Box>
                )}
                {savedCount === 0 && stagedCount === 0 && (
                  <Typography
                    component="span"
                    variant="caption"
                    sx={{
                      px: 0.5,
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'text.disabled',
                    }}
                  >
                    0
                  </Typography>
                )}
              </Stack>
            </ButtonBase>
          );
        })}
      </Stack>

      {/* Column 2: Scoped Compact Capture List with Thumbnails + Per-Scope Pagination */}
      <Box
        sx={{
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'background.paper',
          borderRight: { md: '1px solid' },
          borderBottom: { xs: '1px solid', md: 'none' },
          borderColor: 'divider',
          maxHeight: { md: 520 },
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{
            px: 1.35,
            py: 1,
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid',
            borderColor: 'divider',
            flexShrink: 0,
          }}
        >
          <Typography
            variant="caption"
            sx={{ fontWeight: 700, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
          >
            {scopeItems.length} {scopeItems.length === 1 ? t('capture') : t('captures')}
          </Typography>
          {canEditEvidence && showMultiSelect && (
            <Button
              size="small"
              variant="outlined"
              onClick={() => onToggleSelectAllInScope(activeItemsInScope)}
              sx={{
                borderRadius: '7px',
                textTransform: 'none',
                fontWeight: 600,
                minHeight: 28,
                py: 0,
                px: 1,
                fontSize: '0.74rem',
                borderColor: 'divider',
                color: 'text.primary',
              }}
            >
              {allScopeActiveSelected ? t('Deselect all') : t('Select all')}
            </Button>
          )}
        </Stack>

        <Box sx={{ flex: 1, overflowY: 'auto', p: 0.75 }}>
          {scopeItems.length === 0 ? (
            <Box
              sx={{
                height: '100%',
                minHeight: 140,
                display: 'grid',
                placeItems: 'center',
                px: 2,
                textAlign: 'center',
              }}
            >
              <Typography variant="caption" color="text.disabled">
                0 {t('captures')}
              </Typography>
            </Box>
          ) : (
            <Stack spacing={0.5}>
              {pagedItems.map((item) => {
                const isSelected = selectedInPage?.id === item.id;
                const isChecked = selectedBatchIds.includes(item.id);
                const isImage = item.contentType.startsWith('image/');
                const isVideo = item.contentType.startsWith('video/');

                return (
                  <Box
                    key={item.id}
                    sx={(theme) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.5,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: isSelected ? theme.palette.primary.main : 'transparent',
                      bgcolor: isSelected
                        ? alpha(theme.palette.primary.main, 0.08)
                        : 'transparent',
                      transition: 'background-color 120ms ease, border-color 120ms ease',
                      '&:hover': {
                        bgcolor: isSelected
                          ? alpha(theme.palette.primary.main, 0.1)
                          : theme.palette.action.hover,
                      },
                    })}
                  >
                    {showMultiSelect && canEditEvidence && !item.isDeleted && (
                      <Checkbox
                        size="small"
                        checked={isChecked}
                        slotProps={{
                          input: { 'aria-label': `${t('Select')} ${item.fileName}` },
                        }}
                        onChange={(e) => onToggleBatchItem(item.id, e.target.checked)}
                        sx={{ ml: 0.25, p: 0.35 }}
                      />
                    )}
                    <ButtonBase
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectEvidence(item)}
                      sx={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        gap: 0.9,
                        px: showMultiSelect && canEditEvidence && !item.isDeleted ? 0.5 : 0.9,
                        pr: 0.9,
                        py: 0.7,
                        borderRadius: '8px',
                        textAlign: 'left',
                      }}
                    >
                      {/* Miniature Thumbnail */}
                      <Box
                        sx={{
                          width: 36,
                          height: 28,
                          borderRadius: '5px',
                          overflow: 'hidden',
                          flexShrink: 0,
                          border: '1px solid',
                          borderColor: 'divider',
                          bgcolor: 'background.default',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {isImage ? (
                          <AuthenticatedMedia
                            src={inspectionApi.evidenceContentUrl(inspectionId, item.id)}
                            alt=""
                            contentType={item.contentType}
                            maxHeight={28}
                            sx={{
                              width: 36,
                              height: 28,
                              borderRadius: '4px',
                              objectFit: 'cover',
                              display: 'block',
                            }}
                          />
                        ) : isVideo && item.hasThumbnail ? (
                          <AuthenticatedMedia
                            src={inspectionApi.evidenceContentUrl(inspectionId, item.id, 'thumb')}
                            alt=""
                            contentType="image/jpeg"
                            maxHeight={28}
                            sx={{
                              width: 36,
                              height: 28,
                              borderRadius: '4px',
                              objectFit: 'cover',
                              display: 'block',
                            }}
                          />
                        ) : isVideo ? (
                          <MovieOutlined sx={{ fontSize: 16, color: 'text.secondary' }} />
                        ) : (
                          <DescriptionOutlined sx={{ fontSize: 16, color: 'text.secondary' }} />
                        )}
                      </Box>

                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography
                          variant="caption"
                          noWrap
                          title={item.fileName}
                          sx={{
                            display: 'block',
                            fontWeight: isSelected ? 700 : 550,
                            fontSize: '0.78rem',
                            lineHeight: 1.25,
                            color: isSelected ? 'primary.main' : 'text.primary',
                          }}
                        >
                          {item.fileName}
                        </Typography>
                        <Typography
                          variant="caption"
                          noWrap
                          color={item.isDeleted ? 'error.main' : 'text.secondary'}
                          sx={{ display: 'block', fontSize: '0.68rem', lineHeight: 1.2 }}
                        >
                          {formatBytes(item.sizeBytes)}
                          {item.isDeleted ? ` · ${t('Deleted')}` : ''}
                          {!item.isDeleted &&
                          (item.processingStatus === 'PENDING' ||
                            item.processingStatus === 'PROCESSING')
                            ? ` · ${t('Processing')}`
                            : ''}
                          {!item.isDeleted && item.processingStatus === 'FAILED'
                            ? ` · ${t('Failed')}`
                            : ''}
                          {item.sourceVideoEvidenceId
                            ? ` · @${formatMmSs(item.sourceTimestampSeconds)}`
                            : ''}
                          {isAllScope && item.inspectionItem
                            ? ` · ${formatEvidenceCategoryLabel(item.inspectionItem, locale, t)}`
                            : ''}
                        </Typography>
                      </Box>
                    </ButtonBase>
                  </Box>
                );
              })}
            </Stack>
          )}
        </Box>

        {/* Scoped Column 2 Pagination Footer */}
        <Stack
          direction="row"
          spacing={0.75}
          sx={{
            px: 1.15,
            py: 0.75,
            minHeight: 42,
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            flexShrink: 0,
          }}
        >
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 600, fontSize: '0.73rem', fontVariantNumeric: 'tabular-nums' }}
          >
            {`${startDisplay}–${endDisplay} of ${scopeItems.length}`}
          </Typography>
          <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center' }}>
            {scopeItems.length > 8 && (
              <Select
                size="small"
                variant="standard"
                disableUnderline
                value={listPageSize}
                inputProps={{ 'aria-label': t('Rows per page') }}
                onChange={(event) => {
                  setListPageSize(Number(event.target.value));
                  setPageState({ scopeKey, page: 1 });
                }}
                sx={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: 'text.secondary',
                  mr: 0.25,
                  '& .MuiSelect-select': { py: 0.25, pr: 2.25 },
                }}
              >
                <MenuItem value={8}>8</MenuItem>
                <MenuItem value={12}>12</MenuItem>
                <MenuItem value={24}>24</MenuItem>
                <MenuItem value={999}>{t('All')}</MenuItem>
              </Select>
            )}
            <IconButton
              size="small"
              aria-label={t('Previous page')}
              disabled={currentPage <= 1}
              onClick={() => switchPage(currentPage - 1)}
              sx={{ p: 0.35 }}
            >
              <ChevronLeftRounded fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              aria-label={t('Next page')}
              disabled={currentPage >= totalPages}
              onClick={() => switchPage(currentPage + 1)}
              sx={{ p: 0.35 }}
            >
              <ChevronRightRounded fontSize="small" />
            </IconButton>
          </Stack>
        </Stack>
      </Box>

      {/* Column 3: Staged Queue + Batch Actions + Locked Preview Stage */}
      <Stack
        spacing={1.5}
        onDragOver={
          canUploadEvidence
            ? (event) => {
                event.preventDefault();
                if (dragOverKey !== 'stage') setDragOverKey('stage');
              }
            : undefined
        }
        onDragLeave={
          canUploadEvidence
            ? () => {
                if (dragOverKey === 'stage') setDragOverKey(null);
              }
            : undefined
        }
        onDrop={
          canUploadEvidence
            ? (event) => {
                event.preventDefault();
                setDragOverKey(null);
                const files = Array.from(event.dataTransfer?.files ?? []);
                if (files.length > 0) {
                  onStageFilesForBucket(files, targetDropCategory);
                }
              }
            : undefined
        }
        sx={{
          p: { xs: 1.5, sm: 2 },
          minWidth: 0,
          width: '100%',
          minHeight: { md: 485 },
          display: 'flex',
          flexDirection: 'column',
          bgcolor:
            dragOverKey === 'stage'
              ? 'color-mix(in srgb, var(--mui-palette-primary-main) 4%, var(--mui-palette-background-paper))'
              : 'background.paper',
          transition: 'background-color 140ms ease',
        }}
      >
        <EvidenceStagedQueue
          queue={scopeStagedItems}
          categoryOptions={categoryOptions}
          savedUploads={savedUploads}
          stagedResolutionById={stagedResolutionById}
          fileErrors={fileErrors}
          fileProgress={fileProgress}
          activeUploadSession={activeUploadSession}
          showCategorySelect={isAllScope}
          onUpdateQueueItemCategory={onUpdateQueueItemCategory}
          onCancelResumableUpload={onCancelResumableUpload}
          onRemoveFromQueue={onRemoveFromQueue}
        />

        {canEditEvidence && hasBatchSelection && (
          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{
              px: 1.25,
              py: 0.75,
              borderRadius: '8px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.default',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 700, color: 'primary.main' }}>
              {`${selectedBatchIds.length} ${t('selected')}`}
            </Typography>
            <Stack direction="row" spacing={0.85}>
              <Button
                size="small"
                variant="outlined"
                onClick={onOpenAssignCategory}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 30 }}
              >
                {t('Assign category')}
              </Button>
              <Button
                size="small"
                color="error"
                variant="outlined"
                startIcon={<DeleteOutlineRounded fontSize="small" />}
                disabled={deleting}
                onClick={onOpenDeleteConfirm}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 30 }}
              >
                {deleting ? t('Deleting…') : deleteButtonLabel}
              </Button>
            </Stack>
          </Stack>
        )}

        {scopeItems.length === 0 ? (
          <Stack
            spacing={1.25}
            sx={{
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              py: 6,
              px: 3,
              flex: 1,
              borderRadius: '10px',
              border: '1px dashed',
              borderColor: dragOverKey === 'stage' ? 'primary.main' : 'divider',
              bgcolor: 'background.default',
            }}
          >
            <Box
              sx={(theme) => ({
                width: 38,
                height: 38,
                borderRadius: '10px',
                display: 'grid',
                placeItems: 'center',
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                color: 'primary.main',
              })}
            >
              <InboxOutlined fontSize="small" />
            </Box>
            <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
              {emptyTitle}
            </Typography>
            {canUploadEvidence && (
              <>
                <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 400 }}>
                  {isAllScope
                    ? t('Drop photos or MP4 video here, or click Choose files to stage captures.')
                    : t(
                        'Drop photos or MP4 video here, or click Choose files to add evidence to this inspection item.',
                      )}
                </Typography>
                <Box sx={{ pt: 0.5 }}>{chooseFilesButton}</Box>
              </>
            )}
          </Stack>
        ) : (
          selectedInPage && renderPreviewStage(selectedInPage, chooseFilesButton, isAllScope)
        )}
      </Stack>
    </Box>
  );
}
