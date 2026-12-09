import { useState, type ReactNode } from 'react';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import InboxOutlined from '@mui/icons-material/InboxOutlined';
import MovieOutlined from '@mui/icons-material/MovieOutlined';
import {
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Chip,
  Stack,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { EvidenceItem } from '../api/inspectionApi';
import type { DuplicateFilenameResolution } from '../utils/evidenceFileName';
import {
  EVIDENCE_FILE_ACCEPT,
  formatBytes,
  formatCompactMediaType,
  formatMmSs,
} from '../utils/evidenceFormatting';
import {
  EvidenceStagedQueue,
  type QueuedUploadFile,
  type SavedUploadRef,
} from './EvidenceStagedQueue';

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
  buckets: EvidenceItemBucket[];
  activeBucketKey: string;
  onSelectBucket: (bucketKey: string) => void;
  selectedEvidence: EvidenceItem | null;
  onSelectEvidence: (item: EvidenceItem) => void;
  selectedBatchIds: string[];
  onToggleBatchItem: (itemId: string, checked: boolean) => void;
  onToggleSelectAllInBucket: (activeItems: EvidenceItem[]) => void;
  allBucketActiveSelected: boolean;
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
  renderPreviewStage: (selected: EvidenceItem) => ReactNode;
}

/**
 * Style 02 Master-Detail Step 5 workspace:
 * - Left column: clickable item bucket cards (`01..0N` + `Others`) with coverage badges and direct drop support
 * - Right column: active bucket header, bucket-scoped file chooser/dropzone, capture selector strip, and Preview Stage
 */
export function EvidenceBucketWorkspace({
  buckets,
  activeBucketKey,
  onSelectBucket,
  selectedEvidence,
  onSelectEvidence,
  selectedBatchIds,
  onToggleBatchItem,
  onToggleSelectAllInBucket,
  allBucketActiveSelected,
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

  const activeBucket = buckets.find((b) => b.key === activeBucketKey) ?? buckets[0];
  if (!activeBucket) return null;

  const activeItemsInBucket = activeBucket.items.filter((item) => !item.isDeleted);
  const selectedInBucket =
    (selectedEvidence &&
      activeBucket.items.find((item) => item.id === selectedEvidence.id)) ??
    activeBucket.items[0] ??
    null;

  const emptyTitle =
    totalEvidenceCount === 0
      ? t('No evidence recorded')
      : displayedEvidenceCount === 0
        ? t('No evidence matches these filters')
        : t('No captures in this inspection item yet');

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '330px minmax(0, 1fr)' },
        alignItems: 'stretch',
      }}
    >
      {/* Left Column: Item Bucket Cards */}
      <Stack
        spacing={1}
        aria-label={t('Inspection items')}
        sx={{
          p: { xs: 1.5, sm: 2 },
          bgcolor: 'background.default',
          borderRight: { md: '1px solid' },
          borderBottom: { xs: '1px solid', md: 'none' },
          borderColor: { xs: 'divider', md: 'divider' },
        }}
      >
        {buckets.map((bucket) => {
          const isSelected = bucket.key === activeBucket.key;
          const isDragHover = dragOverKey === bucket.key;
          const savedCount = bucket.items.length;
          const stagedCount = bucket.stagedItems.length;

          return (
            <ButtonBase
              key={bucket.key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectBucket(bucket.key)}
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
                alignItems: 'flex-start',
                gap: 1.25,
                p: 1.25,
                borderRadius: '10px',
                border: '1px solid',
                borderColor:
                  isSelected || isDragHover ? theme.palette.primary.main : theme.palette.divider,
                bgcolor: isSelected
                  ? alpha(theme.palette.primary.main, 0.06)
                  : isDragHover
                    ? alpha(theme.palette.primary.main, 0.04)
                    : theme.palette.background.paper,
                boxShadow: isSelected ? `0 0 0 1px ${alpha(theme.palette.primary.main, 0.25)}` : 'none',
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
              <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', minWidth: 0, flex: 1 }}>
                <Box
                  component="span"
                  sx={(theme) => ({
                    width: 24,
                    height: 24,
                    borderRadius: '7px',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    fontFamily: 'monospace',
                    bgcolor: bucket.isUncategorized
                      ? alpha(theme.palette.text.primary, 0.07)
                      : alpha(theme.palette.primary.main, 0.12),
                    color: bucket.isUncategorized
                      ? theme.palette.text.secondary
                      : theme.palette.primary.main,
                  })}
                >
                  {bucket.code}
                </Box>
                <Typography
                  variant="body2"
                  sx={{
                    fontSize: '0.82rem',
                    fontWeight: isSelected ? 650 : 500,
                    lineHeight: 1.35,
                    color: 'text.primary',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {bucket.label}
                </Typography>
              </Stack>

              <Stack spacing={0.5} sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
                {savedCount > 0 && (
                  <Box
                    component="span"
                    sx={(theme) => ({
                      px: 0.85,
                      py: 0.15,
                      borderRadius: '6px',
                      fontSize: '0.7rem',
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
                      px: 0.85,
                      py: 0.15,
                      borderRadius: '6px',
                      fontSize: '0.7rem',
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
                  <Box
                    component="span"
                    sx={(theme) => ({
                      px: 0.85,
                      py: 0.15,
                      borderRadius: '6px',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      bgcolor: alpha(theme.palette.text.primary, 0.06),
                      color: theme.palette.text.secondary,
                      whiteSpace: 'nowrap',
                    })}
                  >
                    0 {t('files')}
                  </Box>
                )}
              </Stack>
            </ButtonBase>
          );
        })}
      </Stack>

      {/* Right Column: Active Bucket Workspace + Preview Stage */}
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
                  onStageFilesForBucket(files, activeBucket.inspectionItemValue);
                }
              }
            : undefined
        }
        sx={{
          p: { xs: 1.5, sm: 2.25 },
          minWidth: 0,
          bgcolor:
            dragOverKey === 'stage'
              ? 'color-mix(in srgb, var(--mui-palette-primary-main) 4%, var(--mui-palette-background-paper))'
              : 'background.paper',
          transition: 'background-color 140ms ease',
        }}
      >
        {/* Active Bucket Subheader + Batch Controls + Scoped File Picker */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          useFlexGap
          spacing={1.25}
          sx={{
            alignItems: { sm: 'center' },
            justifyContent: 'space-between',
            pb: 1.25,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
            <Box
              component="span"
              sx={(theme) => ({
                width: 26,
                height: 26,
                borderRadius: '7px',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                fontSize: '0.74rem',
                fontWeight: 700,
                fontFamily: 'monospace',
                bgcolor: activeBucket.isUncategorized
                  ? alpha(theme.palette.text.primary, 0.08)
                  : alpha(theme.palette.primary.main, 0.12),
                color: activeBucket.isUncategorized
                  ? theme.palette.text.secondary
                  : theme.palette.primary.main,
              })}
            >
              {activeBucket.code}
            </Box>
            <Typography
              variant="subtitle2"
              sx={{ fontWeight: 700, fontSize: '0.9rem', lineHeight: 1.35, minWidth: 0 }}
            >
              {activeBucket.label}
            </Typography>
          </Stack>

          <Stack
            direction="row"
            useFlexGap
            spacing={0.85}
            sx={{ alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}
          >
            {canEditEvidence && activeItemsInBucket.length > 0 && (
              <>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => onToggleSelectAllInBucket(activeItemsInBucket)}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
                >
                  {allBucketActiveSelected
                    ? t('Deselect all')
                    : `${t('Select all')} (${activeItemsInBucket.length})`}
                </Button>
                {hasBatchSelection && (
                  <>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={onOpenAssignCategory}
                      sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontWeight: 600,
                        minHeight: 34,
                      }}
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
                      sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontWeight: 600,
                        minHeight: 34,
                      }}
                    >
                      {deleting ? t('Deleting…') : deleteButtonLabel}
                    </Button>
                  </>
                )}
              </>
            )}

            {canUploadEvidence && (
              <Button
                component="label"
                variant="outlined"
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
                    onStageFilesForBucket(chosen, activeBucket.inspectionItemValue);
                    event.target.value = '';
                  }}
                />
              </Button>
            )}
          </Stack>
        </Stack>

        {/* Staged Queue for Active Bucket */}
        <EvidenceStagedQueue
          queue={activeBucket.stagedItems}
          categoryOptions={categoryOptions}
          savedUploads={savedUploads}
          stagedResolutionById={stagedResolutionById}
          fileErrors={fileErrors}
          fileProgress={fileProgress}
          activeUploadSession={activeUploadSession}
          showCategorySelect={false}
          onUpdateQueueItemCategory={onUpdateQueueItemCategory}
          onCancelResumableUpload={onCancelResumableUpload}
          onRemoveFromQueue={onRemoveFromQueue}
        />

        {/* Capture Strip + Preview Stage OR Empty Bucket Dropzone */}
        {activeBucket.items.length === 0 ? (
          <Stack
            spacing={1}
            sx={{
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              py: 6,
              px: 3,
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
              <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 420 }}>
                {t(
                  'Drop photos or MP4 video here, or click Choose files to add evidence to this inspection item.',
                )}
              </Typography>
            )}
          </Stack>
        ) : (
          <Stack spacing={1.5}>
            {/* Compact Horizontal Capture Selector Strip */}
            <Stack direction="row" useFlexGap spacing={0.85} sx={{ flexWrap: 'wrap' }}>
              {activeBucket.items.map((item) => {
                const isSelected = selectedInBucket?.id === item.id;
                const isChecked = selectedBatchIds.includes(item.id);
                return (
                  <Box
                    key={item.id}
                    sx={(theme) => ({
                      display: 'inline-flex',
                      alignItems: 'center',
                      maxWidth: '100%',
                      borderRadius: '9px',
                      border: '1px solid',
                      borderColor: isSelected
                        ? theme.palette.primary.main
                        : theme.palette.divider,
                      bgcolor: isSelected
                        ? alpha(theme.palette.primary.main, 0.08)
                        : theme.palette.background.default,
                      transition: 'border-color 140ms ease, background-color 140ms ease',
                      '&:hover': {
                        borderColor: isSelected
                          ? theme.palette.primary.main
                          : theme.palette.text.disabled,
                      },
                    })}
                  >
                    {canEditEvidence && !item.isDeleted && (
                      <Checkbox
                        size="small"
                        checked={isChecked}
                        slotProps={{
                          input: { 'aria-label': `${t('Select')} ${item.fileName}` },
                        }}
                        onChange={(e) => onToggleBatchItem(item.id, e.target.checked)}
                        sx={{ ml: 0.25, p: 0.5 }}
                      />
                    )}
                    <ButtonBase
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectEvidence(item)}
                      sx={{
                        px: canEditEvidence && !item.isDeleted ? 0.75 : 1.25,
                        pr: 1.25,
                        py: 0.75,
                        borderRadius: '9px',
                        textAlign: 'left',
                        minWidth: 0,
                      }}
                    >
                      <Stack spacing={0.15} sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={0.65} sx={{ alignItems: 'center' }}>
                          <Typography
                            variant="caption"
                            noWrap
                            title={item.fileName}
                            sx={{
                              maxWidth: 210,
                              fontWeight: isSelected ? 700 : 600,
                              fontSize: '0.8rem',
                              color: isSelected ? 'primary.main' : 'text.primary',
                            }}
                          >
                            {item.fileName}
                          </Typography>
                          {item.isDeleted && (
                            <Chip
                              size="small"
                              color="error"
                              variant="outlined"
                              label={t('Deleted')}
                              sx={{ height: 18, fontSize: '0.675rem', borderRadius: '5px' }}
                            />
                          )}
                          {!item.isDeleted &&
                            (item.processingStatus === 'PENDING' ||
                              item.processingStatus === 'PROCESSING') && (
                              <Chip
                                size="small"
                                color="info"
                                variant="outlined"
                                label={t('Processing')}
                                sx={{ height: 18, fontSize: '0.675rem', borderRadius: '5px' }}
                              />
                            )}
                          {!item.isDeleted && item.processingStatus === 'FAILED' && (
                            <Chip
                              size="small"
                              color="error"
                              variant="outlined"
                              label={t('Failed')}
                              sx={{ height: 18, fontSize: '0.675rem', borderRadius: '5px' }}
                            />
                          )}
                          {item.sourceVideoEvidenceId && (
                            <Chip
                              size="small"
                              icon={<MovieOutlined sx={{ fontSize: 12 }} />}
                              label={formatMmSs(item.sourceTimestampSeconds)}
                              color="secondary"
                              variant="outlined"
                              sx={{ height: 18, fontSize: '0.675rem', borderRadius: '5px' }}
                            />
                          )}
                        </Stack>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}
                        >
                          {formatCompactMediaType(item.contentType)} · {formatBytes(item.sizeBytes)}
                        </Typography>
                      </Stack>
                    </ButtonBase>
                  </Box>
                );
              })}
            </Stack>

            {/* Full EvidencePreviewStage Inside Active Bucket Pane */}
            {selectedInBucket && (
              <Box
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: '10px',
                  overflow: 'hidden',
                }}
              >
                {renderPreviewStage(selectedInBucket)}
              </Box>
            )}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
