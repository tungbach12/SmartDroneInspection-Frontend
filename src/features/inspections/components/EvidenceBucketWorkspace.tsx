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
import type { DuplicateFilenameResolution } from '../utils/evidenceFileName';
import { EVIDENCE_FILE_ACCEPT, formatMmSs } from '../utils/evidenceFormatting';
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
 * Option 01 2-Column Step 5 workspace:
 * - Left rail: `All captures (View all)` + clickable/droppable item bucket cards (`01..0N` + `Others`)
 * - Right stage: Header actions, clean borderless media stage, 1-row thumbnail filmstrip + `1 / N` stepper
 * - Bottom bar: Scoped pagination footer (`Showing 1–8 of 8 in Item 02` / `All captures`)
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
  const { t } = useLocale();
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
  const scopeShortName = isAllScope
    ? t('All captures')
    : activeBucket!.isUncategorized
      ? t('Others')
      : `${t('Item')} ${activeBucket!.code}`;

  const activeItemsInScope = scopeItems.filter((item) => !item.isDeleted);
  const showMultiSelect = activeItemsInScope.length >= 2;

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

  const selectedScopeIndex = selectedInPage
    ? scopeItems.findIndex((item) => item.id === selectedInPage.id)
    : -1;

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
      sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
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

  const rightToolbarActions = (
    <>
      {canEditEvidence && showMultiSelect && (
        <Button
          size="small"
          variant="outlined"
          onClick={() => onToggleSelectAllInScope(activeItemsInScope)}
          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
        >
          {allScopeActiveSelected
            ? t('Deselect all')
            : `${t('Select all')} (${activeItemsInScope.length})`}
        </Button>
      )}
      {canEditEvidence && hasBatchSelection && (
        <>
          <Button
            size="small"
            variant="outlined"
            onClick={onOpenAssignCategory}
            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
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
            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
          >
            {deleting ? t('Deleting…') : deleteButtonLabel}
          </Button>
        </>
      )}
      {chooseFilesButton}
    </>
  );

  const switchPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setPageState({ scopeKey, page: clamped });
    const nextStart = (clamped - 1) * effectivePageSize;
    const firstOnNextPage = scopeItems[nextStart];
    if (firstOnNextPage) {
      onSelectEvidence(firstOnNextPage);
    }
  };

  const stepCapture = (delta: number) => {
    if (selectedScopeIndex < 0) return;
    const nextIdx = selectedScopeIndex + delta;
    const nextItem = scopeItems[nextIdx];
    if (!nextItem) return;
    const targetPage = Math.floor(nextIdx / effectivePageSize) + 1;
    if (targetPage !== currentPage) {
      setPageState({ scopeKey, page: targetPage });
    }
    onSelectEvidence(nextItem);
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box
        sx={{
          width: '100%',
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '275px minmax(0, 1fr)', lg: '295px minmax(0, 1fr)' },
          alignItems: 'stretch',
        }}
      >
        {/* Left Column: All captures + 01..05 + Others */}
        <Stack
          spacing={0.85}
          aria-label={t('Inspection items')}
          sx={(theme) => ({
            p: { xs: 1.5, sm: 1.75 },
            bgcolor: alpha(theme.palette.text.primary, 0.015),
            borderRight: { md: `1px solid ${alpha(theme.palette.text.primary, 0.08)}` },
            borderBottom: { xs: `1px solid ${alpha(theme.palette.text.primary, 0.08)}`, md: 'none' },
          })}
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
              px: 1.15,
              py: 0.9,
              mb: 0.25,
              borderRadius: '8px',
              border: '1px',
              borderStyle: isAllScope || dragOverKey === ALL_BUCKETS_KEY ? 'solid' : 'dashed',
              borderColor:
                isAllScope || dragOverKey === ALL_BUCKETS_KEY
                  ? theme.palette.primary.main
                  : alpha(theme.palette.text.primary, 0.14),
              bgcolor: isAllScope
                ? alpha(theme.palette.primary.main, 0.07)
                : theme.palette.background.paper,
              boxShadow: isAllScope ? `0 0 0 1px ${alpha(theme.palette.primary.main, 0.15)}` : 'none',
              transition: 'border-color 140ms ease, background-color 140ms ease',
              '&:hover': {
                borderColor: isAllScope
                  ? theme.palette.primary.main
                  : alpha(theme.palette.text.primary, 0.28),
                bgcolor: isAllScope
                  ? alpha(theme.palette.primary.main, 0.09)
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
                bgcolor: alpha(theme.palette.text.primary, 0.06),
                color: theme.palette.text.secondary,
                whiteSpace: 'nowrap',
              })}
            >
              {allItems.length} {t('total')}
            </Box>
          </ButtonBase>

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
                  px: 1.1,
                  py: 0.9,
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor:
                    isSelected || isDragHover
                      ? theme.palette.primary.main
                      : alpha(theme.palette.text.primary, 0.09),
                  bgcolor: isSelected
                    ? alpha(theme.palette.primary.main, 0.06)
                    : isDragHover
                      ? alpha(theme.palette.primary.main, 0.04)
                      : theme.palette.background.paper,
                  boxShadow: isSelected
                    ? `0 0 0 1px ${alpha(theme.palette.primary.main, 0.16)}`
                    : 'none',
                  transition: 'border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease',
                  '&:hover': {
                    borderColor: isSelected
                      ? theme.palette.primary.main
                      : alpha(theme.palette.text.primary, 0.22),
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
                        ? alpha(theme.palette.text.primary, 0.05)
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
                      fontSize: '0.8rem',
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

        {/* Right Column: Clean Preview Stage + Horizontal Thumbnail Filmstrip */}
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
            p: { xs: 1.5, sm: 2.25 },
            minWidth: 0,
            width: '100%',
            minHeight: { md: 458 },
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

          {scopeItems.length === 0 ? (
            <Stack
              spacing={1.25}
              sx={(theme) => ({
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                py: 6,
                px: 3,
                flex: 1,
                borderRadius: '10px',
                border: '1px dashed',
                borderColor:
                  dragOverKey === 'stage'
                    ? 'primary.main'
                    : alpha(theme.palette.text.primary, 0.12),
                bgcolor: alpha(theme.palette.text.primary, 0.02),
              })}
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
            <Stack spacing={1.5} sx={{ flex: 1 }}>
              {selectedInPage && renderPreviewStage(selectedInPage, rightToolbarActions, isAllScope)}

              {/* Option 01 Filmstrip Row + 1 / N Counter (shown when >= 2 captures in scope) */}
              {scopeItems.length >= 2 && (
                <Stack
                  direction="row"
                  spacing={1.25}
                  sx={{ alignItems: 'center', justifyContent: 'space-between', pt: 0.25 }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ overflowX: 'auto', flex: 1, py: 0.25, px: 0.25 }}
                  >
                    {pagedItems.map((item, idx) => {
                      const isSelected = selectedInPage?.id === item.id;
                      const isChecked = selectedBatchIds.includes(item.id);
                      const isImage = item.contentType.startsWith('image/');
                      const isVideo = item.contentType.startsWith('video/');

                      return (
                        <Box
                          key={item.id}
                          sx={(theme) => ({
                            position: 'relative',
                            width: 68,
                            height: 52,
                            borderRadius: '8px',
                            flexShrink: 0,
                            overflow: 'hidden',
                            border: isSelected ? '2px solid' : '1px solid',
                            borderColor: isSelected
                              ? theme.palette.primary.main
                              : alpha(theme.palette.text.primary, 0.14),
                            bgcolor: alpha(theme.palette.text.primary, 0.03),
                            boxShadow: isSelected
                              ? `0 0 0 2px ${alpha(theme.palette.primary.main, 0.18)}`
                              : 'none',
                            transition: 'border-color 120ms ease, box-shadow 120ms ease',
                            '&:hover': {
                              borderColor: isSelected
                                ? theme.palette.primary.main
                                : alpha(theme.palette.text.primary, 0.3),
                            },
                          })}
                        >
                          <ButtonBase
                            type="button"
                            aria-label={item.fileName}
                            aria-pressed={isSelected}
                            title={item.fileName}
                            onClick={() => onSelectEvidence(item)}
                            sx={{
                              width: '100%',
                              height: '100%',
                              display: 'grid',
                              placeItems: 'center',
                            }}
                          >
                            {isImage ? (
                              <AuthenticatedMedia
                                src={inspectionApi.evidenceContentUrl(inspectionId, item.id)}
                                alt=""
                                contentType={item.contentType}
                                maxHeight={52}
                                sx={{
                                  width: 68,
                                  height: 52,
                                  borderRadius: 0,
                                  objectFit: 'cover',
                                  display: 'block',
                                }}
                              />
                            ) : isVideo && item.hasThumbnail ? (
                              <AuthenticatedMedia
                                src={inspectionApi.evidenceContentUrl(inspectionId, item.id, 'thumb')}
                                alt=""
                                contentType="image/jpeg"
                                maxHeight={52}
                                sx={{
                                  width: 68,
                                  height: 52,
                                  borderRadius: 0,
                                  objectFit: 'cover',
                                  display: 'block',
                                }}
                              />
                            ) : isVideo ? (
                              <MovieOutlined sx={{ fontSize: 20, color: 'text.secondary' }} />
                            ) : (
                              <DescriptionOutlined sx={{ fontSize: 20, color: 'text.secondary' }} />
                            )}
                          </ButtonBase>

                          {canEditEvidence && showMultiSelect && !item.isDeleted && (
                            <Checkbox
                              size="small"
                              checked={isChecked}
                              slotProps={{
                                input: { 'aria-label': `${t('Select')} ${item.fileName}` },
                              }}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) => onToggleBatchItem(item.id, event.target.checked)}
                              sx={{
                                position: 'absolute',
                                top: 2,
                                left: 2,
                                p: 0,
                                borderRadius: '4px',
                                bgcolor: 'rgba(255, 255, 255, 0.85)',
                                '& .MuiSvgIcon-root': { fontSize: 16 },
                              }}
                            />
                          )}

                          <Box
                            component="span"
                            sx={{
                              position: 'absolute',
                              bottom: 2,
                              right: 3,
                              px: 0.45,
                              borderRadius: '4px',
                              fontSize: '0.625rem',
                              fontWeight: 700,
                              lineHeight: 1.4,
                              bgcolor: item.isDeleted
                                ? 'rgba(220, 38, 38, 0.85)'
                                : 'rgba(15, 23, 42, 0.72)',
                              color: '#ffffff',
                              pointerEvents: 'none',
                            }}
                          >
                            {item.sourceVideoEvidenceId
                              ? formatMmSs(item.sourceTimestampSeconds)
                              : `#${startDisplay + idx}`}
                          </Box>
                        </Box>
                      );
                    })}
                  </Stack>

                  {/* Filmstrip Counter Stepper ‹ 1 / 8 › */}
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    <IconButton
                      size="small"
                      aria-label={t('Previous capture')}
                      disabled={selectedScopeIndex <= 0}
                      onClick={() => stepCapture(-1)}
                      sx={(theme) => ({
                        width: 28,
                        height: 28,
                        borderRadius: '7px',
                        border: `1px solid ${alpha(theme.palette.text.primary, 0.14)}`,
                      })}
                    >
                      <ChevronLeftRounded fontSize="small" />
                    </IconButton>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        minWidth: 38,
                        textAlign: 'center',
                      }}
                    >
                      {`${selectedScopeIndex + 1} / ${scopeItems.length}`}
                    </Typography>
                    <IconButton
                      size="small"
                      aria-label={t('Next capture')}
                      disabled={selectedScopeIndex < 0 || selectedScopeIndex >= scopeItems.length - 1}
                      onClick={() => stepCapture(1)}
                      sx={(theme) => ({
                        width: 28,
                        height: 28,
                        borderRadius: '7px',
                        border: `1px solid ${alpha(theme.palette.text.primary, 0.14)}`,
                      })}
                    >
                      <ChevronRightRounded fontSize="small" />
                    </IconButton>
                  </Stack>
                </Stack>
              )}
            </Stack>
          )}
        </Stack>
      </Box>

      {/* Scoped Bottom Pagination Footer Bar */}
      <Stack
        direction="row"
        useFlexGap
        spacing={1.5}
        sx={(theme) => ({
          px: { xs: 1.5, sm: 2.25 },
          py: 1,
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          borderTop: `1px solid ${alpha(theme.palette.text.primary, 0.08)}`,
          bgcolor: 'background.paper',
        })}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums' }}
        >
          {t('Showing')}{' '}
          <Box component="strong" sx={{ color: 'text.primary', fontWeight: 700 }}>
            {`${startDisplay}–${endDisplay} of ${scopeItems.length}`}
          </Box>{' '}
          {t('in')}{' '}
          <Box component="strong" sx={{ color: 'text.primary', fontWeight: 700 }}>
            {scopeShortName}
          </Box>
          {selectedBatchIds.length > 0 && (
            <>
              {' · '}
              <Box component="strong" sx={{ color: 'primary.main', fontWeight: 700 }}>
                {`${selectedBatchIds.length} ${t('selected')}`}
              </Box>
            </>
          )}
        </Typography>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>
              {t('Per page:')}
            </Typography>
            <Select
              size="small"
              value={listPageSize}
              inputProps={{ 'aria-label': t('Rows per page') }}
              onChange={(event) => {
                setListPageSize(Number(event.target.value));
                setPageState({ scopeKey, page: 1 });
              }}
              sx={{
                height: 28,
                fontSize: '0.78rem',
                borderRadius: '7px',
                '& .MuiSelect-select': { py: 0.25, px: 1 },
              }}
            >
              <MenuItem value={4}>4</MenuItem>
              <MenuItem value={8}>8</MenuItem>
              <MenuItem value={12}>12</MenuItem>
              <MenuItem value={24}>24</MenuItem>
              <MenuItem value={999}>{t('All')}</MenuItem>
            </Select>
          </Stack>
          <IconButton
            size="small"
            aria-label={t('Previous page')}
            disabled={currentPage <= 1}
            onClick={() => switchPage(currentPage - 1)}
            sx={(theme) => ({
              width: 28,
              height: 28,
              borderRadius: '7px',
              border: `1px solid ${alpha(theme.palette.text.primary, 0.14)}`,
            })}
          >
            <ChevronLeftRounded fontSize="small" />
          </IconButton>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ minWidth: 36, textAlign: 'center', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
          >
            {`${currentPage} / ${totalPages}`}
          </Typography>
          <IconButton
            size="small"
            aria-label={t('Next page')}
            disabled={currentPage >= totalPages}
            onClick={() => switchPage(currentPage + 1)}
            sx={(theme) => ({
              width: 28,
              height: 28,
              borderRadius: '7px',
              border: `1px solid ${alpha(theme.palette.text.primary, 0.14)}`,
            })}
          >
            <ChevronRightRounded fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>
    </Box>
  );
}
