import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import {
  Alert,
  Box,
  Button,
  Chip,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { EvidenceQueryFilters } from '../hooks/useInspections';
import type { DuplicateFilenameResolution } from '../utils/evidenceFileName';
import { EVIDENCE_FILE_ACCEPT, formatBytes, savedUploadEntryKey } from '../utils/evidenceFormatting';
import {
  EvidenceStagedQueue,
  type DuplicateUploadNotice,
  type QueuedUploadFile,
  type SavedUploadRef,
} from './EvidenceStagedQueue';

export type { DuplicateUploadNotice, QueuedUploadFile, SavedUploadRef };

interface EvidenceUploadToolbarProps {
  canUploadEvidence: boolean;
  bucketMode: boolean;
  coveredTargetCount: number;
  totalTargetCount: number;
  categoryOptions: string[];
  queue: QueuedUploadFile[];
  uploading: boolean;
  savedUploads: Record<string, SavedUploadRef>;
  stagedDuplicates: Array<{ item: QueuedUploadFile; resolution: DuplicateFilenameResolution }>;
  stagedResolutionById: Map<string, DuplicateFilenameResolution>;
  duplicateUploadNotices: DuplicateUploadNotice[];
  onClearDuplicateNotices: () => void;
  fileErrors: Record<string, { label: string; message: string }>;
  onDismissFileError: (key: string) => void;
  fileProgress: Record<string, number>;
  activeUploadSession: { queueId: string; fileName: string; sessionId: string } | null;
  searchQuery: string;
  onSearchChange: (nextSearch: string) => void;
  fileTypeFilter: NonNullable<EvidenceQueryFilters['mediaType']>;
  onFileTypeChange: (nextType: NonNullable<EvidenceQueryFilters['mediaType']>) => void;
  filterMode: NonNullable<EvidenceQueryFilters['status']>;
  onFilterModeChange: (nextMode: NonNullable<EvidenceQueryFilters['status']>) => void;
  activeCount: number;
  retiredCount: number;
  onStageFiles: (files: File[]) => void;
  onUploadQueue: () => void;
  onUpdateQueueItemCategory: (itemId: string, nextCategory: string | null) => void;
  onCancelResumableUpload: (item: QueuedUploadFile) => void;
  onRemoveFromQueue: (itemId: string) => void;
}

/** Unified top bar for the Step 5 Evidence register integrating search, filters, coverage, and upload CTA. */
export function EvidenceUploadToolbar({
  canUploadEvidence,
  bucketMode,
  coveredTargetCount,
  totalTargetCount,
  categoryOptions,
  queue,
  uploading,
  savedUploads,
  stagedDuplicates,
  stagedResolutionById,
  duplicateUploadNotices,
  onClearDuplicateNotices,
  fileErrors,
  onDismissFileError,
  fileProgress,
  activeUploadSession,
  searchQuery,
  onSearchChange,
  fileTypeFilter,
  onFileTypeChange,
  filterMode,
  onFilterModeChange,
  activeCount,
  retiredCount,
  onStageFiles,
  onUploadQueue,
  onUpdateQueueItemCategory,
  onCancelResumableUpload,
  onRemoveFromQueue,
}: EvidenceUploadToolbarProps) {
  const { t } = useLocale();

  return (
    <Box
      sx={{
        px: { xs: 1.5, sm: 2 },
        py: 1.25,
        borderBottom: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Stack
        direction={{ xs: 'column', lg: 'row' }}
        useFlexGap
        spacing={1.25}
        sx={{ alignItems: { lg: 'center' }, justifyContent: 'space-between' }}
      >
        <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700, fontSize: '0.98rem' }}>
            {t('Evidence register')}
          </Typography>
          {bucketMode && totalTargetCount > 0 && (
            <Chip
              size="small"
              color={coveredTargetCount >= totalTargetCount ? 'success' : 'default'}
              variant="filled"
              label={`${coveredTargetCount}/${totalTargetCount} ${t('items covered')}`}
              sx={(theme) => ({
                height: 24,
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.75rem',
                bgcolor:
                  coveredTargetCount >= totalTargetCount
                    ? alpha(theme.palette.success.main, 0.12)
                    : alpha(theme.palette.text.primary, 0.06),
                color:
                  coveredTargetCount >= totalTargetCount
                    ? theme.palette.success.dark
                    : theme.palette.text.secondary,
              })}
            />
          )}
          {canUploadEvidence && queue.length > 0 && (
            <Chip
              size="small"
              color="primary"
              variant="outlined"
              label={`${queue.length} ${t('staged')}`}
              sx={{ height: 24, borderRadius: '6px', fontWeight: 600, fontSize: '0.75rem' }}
            />
          )}
        </Stack>

        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: { xs: 'flex-start', lg: 'flex-end' },
          }}
        >
          <TextField
            size="small"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t('Search evidence')}
            slotProps={{
              htmlInput: { 'aria-label': t('Search evidence') },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded fontSize="small" sx={{ color: 'text.secondary' }} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              minWidth: { xs: '100%', sm: 195 },
              maxWidth: { sm: 240 },
              '& .MuiOutlinedInput-root': { borderRadius: '8px', height: 36, fontSize: '0.84rem' },
            }}
          />
          <TextField
            select
            size="small"
            label={t('File type')}
            value={fileTypeFilter}
            onChange={(event) =>
              onFileTypeChange(
                event.target.value as NonNullable<EvidenceQueryFilters['mediaType']>,
              )
            }
            sx={{
              minWidth: 128,
              '& .MuiOutlinedInput-root': { borderRadius: '8px', height: 36, fontSize: '0.84rem' },
            }}
          >
            <MenuItem value="ALL">{t('All types')}</MenuItem>
            <MenuItem value="IMAGE">{t('Images')}</MenuItem>
            <MenuItem value="VIDEO">Video</MenuItem>
            <MenuItem value="DOCUMENT">{t('Documents')}</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label={t('Evidence status')}
            value={filterMode}
            onChange={(event) =>
              onFilterModeChange(
                event.target.value as NonNullable<EvidenceQueryFilters['status']>,
              )
            }
            sx={{
              minWidth: 146,
              '& .MuiOutlinedInput-root': { borderRadius: '8px', height: 36, fontSize: '0.84rem' },
            }}
          >
            <MenuItem value="ACTIVE">
              {t('Active only (')}
              {activeCount})
            </MenuItem>
            <MenuItem value="RETIRED">
              {t('Deleted (')}
              {retiredCount})
            </MenuItem>
            <MenuItem value="ALL">
              {t('All evidence (')}
              {activeCount + retiredCount})
            </MenuItem>
          </TextField>

          {canUploadEvidence && !bucketMode && (
            <Button
              component="label"
              variant="outlined"
              size="small"
              startIcon={<CloudUploadOutlined fontSize="small" />}
              aria-label={t('Choose files')}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 36 }}
            >
              {t('Choose files')}
              <input
                hidden
                type="file"
                multiple
                accept={EVIDENCE_FILE_ACCEPT}
                onChange={(event) => {
                  const chosen = Array.from(event.target.files ?? []);
                  onStageFiles(chosen);
                  event.target.value = '';
                }}
              />
            </Button>
          )}
          {canUploadEvidence && queue.length > 0 && (
            <Button
              variant="contained"
              size="small"
              disabled={uploading}
              onClick={onUploadQueue}
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 600,
                minHeight: 36,
                px: 1.75,
              }}
            >
              {uploading ? t('Uploading files…') : t('Upload')}
            </Button>
          )}
        </Stack>
      </Stack>

      {canUploadEvidence &&
        Object.values(savedUploads)
          .filter(
            (entry) =>
              !queue.some(
                (q) =>
                  savedUploadEntryKey(q.file.name, q.file.size) ===
                  savedUploadEntryKey(entry.fileName, entry.sizeBytes),
              ),
          )
          .map((entry) => (
            <Alert key={entry.sessionId} severity="info" sx={{ mt: 1.5, borderRadius: '8px' }}>
              {t('Interrupted upload found for')} <strong>{entry.fileName}</strong> (
              {formatBytes(entry.sizeBytes)}).{' '}
              {t('Reselect the exact same file to resume uploading remaining chunks.')}
            </Alert>
          ))}

      {canUploadEvidence && stagedDuplicates.length > 0 && (
        <Alert severity="info" sx={{ mt: 1.5, borderRadius: '8px' }}>
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {t(
                'Duplicate filename detected — existing captures are preserved and upload is not blocked. Will be auto-numbered as:',
              )}
            </Typography>
            <Stack spacing={0.25} sx={{ mt: 0.5 }}>
              {stagedDuplicates.map(({ item, resolution }) => (
                <Typography key={item.id} variant="caption" component="div">
                  <strong>{resolution.originalName}</strong> →{' '}
                  <strong>{resolution.resolvedName}</strong>
                </Typography>
              ))}
            </Stack>
          </Box>
        </Alert>
      )}

      {canUploadEvidence && duplicateUploadNotices.length > 0 && (
        <Alert
          severity="info"
          sx={{ mt: 1.5, borderRadius: '8px' }}
          onClose={onClearDuplicateNotices}
        >
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {t('Duplicate filename notice — automatically renamed on upload:')}
            </Typography>
            <Stack spacing={0.25} sx={{ mt: 0.5 }}>
              {duplicateUploadNotices.map((notice) => (
                <Typography key={notice.id} variant="caption" component="div">
                  <strong>{notice.originalName}</strong> → <strong>{notice.resolvedName}</strong>
                </Typography>
              ))}
            </Stack>
          </Box>
        </Alert>
      )}

      {canUploadEvidence &&
        Object.entries(fileErrors)
          .filter(([key]) => !queue.some((q) => q.id === key))
          .map(([key, err]) => (
            <Alert
              key={key}
              severity="error"
              sx={{ mt: 1.5, borderRadius: '8px' }}
              onClose={() => onDismissFileError(key)}
            >
              <strong>{err.label}:</strong> {err.message}
            </Alert>
          ))}

      {canUploadEvidence && !bucketMode && queue.length > 0 && (
        <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
          <EvidenceStagedQueue
            queue={queue}
            categoryOptions={categoryOptions}
            savedUploads={savedUploads}
            stagedResolutionById={stagedResolutionById}
            fileErrors={fileErrors}
            fileProgress={fileProgress}
            activeUploadSession={activeUploadSession}
            onUpdateQueueItemCategory={onUpdateQueueItemCategory}
            onCancelResumableUpload={onCancelResumableUpload}
            onRemoveFromQueue={onRemoveFromQueue}
          />
        </Box>
      )}
    </Box>
  );
}
