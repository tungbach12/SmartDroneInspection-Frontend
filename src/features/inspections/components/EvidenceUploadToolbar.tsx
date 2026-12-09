import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { DuplicateFilenameResolution } from '../utils/evidenceFileName';
import { formatBytes, savedUploadEntryKey } from '../utils/evidenceFormatting';
import { CategorySelectField } from './CategorySelectField';

export interface QueuedUploadFile {
  id: string;
  file: File;
  inspectionItem?: string | null;
}

export interface DuplicateUploadNotice {
  id: string;
  originalName: string;
  resolvedName: string;
}

export interface SavedUploadRef {
  sessionId: string;
  fileName: string;
  sizeBytes: number;
}

interface EvidenceUploadToolbarProps {
  canUploadEvidence: boolean;
  categoryOptions: string[];
  uploadCategory: string | null;
  onChangeUploadCategory: (nextCategory: string | null) => void;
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
  onStageFiles: (files: File[]) => void;
  onUploadQueue: () => void;
  onUpdateQueueItemCategory: (itemId: string, nextCategory: string | null) => void;
  onCancelResumableUpload: (item: QueuedUploadFile) => void;
  onRemoveFromQueue: (itemId: string) => void;
}

/** Top header and category-scoped upload queue for the Step 5 Evidence register. */
export function EvidenceUploadToolbar({
  canUploadEvidence,
  categoryOptions,
  uploadCategory,
  onChangeUploadCategory,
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
        px: { xs: 1.5, sm: 2.25 },
        py: { xs: 1.5, sm: 1.75 },
        borderBottom: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.default',
      }}
    >
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        useFlexGap
        spacing={1.5}
        sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
      >
        <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700, fontSize: '1rem' }}>
            {t('Evidence register')}
          </Typography>
          {canUploadEvidence && queue.length > 0 && (
            <Chip
              size="small"
              color="primary"
              variant="outlined"
              label={`${queue.length} ${t('staged')}`}
              sx={{ borderRadius: '6px', fontWeight: 600 }}
            />
          )}
        </Stack>

        {canUploadEvidence && (
          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <CategorySelectField
              label={t('Upload category')}
              value={uploadCategory}
              categoryOptions={categoryOptions}
              sx={{ minWidth: { xs: '100%', sm: 220 }, maxWidth: { xs: '100%', sm: 320 } }}
              onChange={(nextCategory) => onChangeUploadCategory(nextCategory)}
            />
            <Button
              component="label"
              variant="outlined"
              size="small"
              startIcon={<CloudUploadOutlined fontSize="small" />}
              aria-label={t('Choose files')}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 38 }}
            >
              {t('Choose files')}
              <input
                hidden
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/tiff,video/mp4,application/pdf"
                onChange={(event) => {
                  const chosen = Array.from(event.target.files ?? []);
                  onStageFiles(chosen);
                  event.target.value = '';
                }}
              />
            </Button>
            <Button
              variant={queue.length > 0 ? 'contained' : 'outlined'}
              size="small"
              disabled={queue.length === 0 || uploading}
              onClick={onUploadQueue}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 38 }}
            >
              {uploading ? t('Uploading files…') : t('Upload')}
            </Button>
          </Stack>
        )}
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

      {canUploadEvidence && queue.length > 0 && (
        <Stack
          spacing={0.75}
          sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}
        >
          {queue.map((item) => {
            const { file } = item;
            const pct = fileProgress[item.id];
            const isActiveResumable = activeUploadSession?.queueId === item.id;
            const hasSavedSession = Boolean(savedUploads[savedUploadEntryKey(file.name, file.size)]);
            const resolution = stagedResolutionById.get(item.id);
            const itemError = fileErrors[item.id];
            return (
              <Box key={item.id}>
                <Stack
                  direction="row"
                  useFlexGap
                  spacing={1}
                  sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                >
                  <InsertDriveFileOutlined fontSize="small" sx={{ color: 'text.secondary' }} />
                  <Typography variant="body2" sx={{ fontWeight: 600, flexGrow: 1, minWidth: 160 }}>
                    {file.name}{' '}
                    <Typography component="span" variant="caption" color="text.secondary">
                      ({formatBytes(file.size)})
                      {resolution?.isDuplicate
                        ? ` · ${t('Will save as')}: ${resolution.resolvedName}`
                        : ''}
                      {typeof pct === 'number' ? ` · ${pct}%` : ''}
                      {hasSavedSession && !isActiveResumable ? ` · ${t('Resumable')}` : ''}
                    </Typography>
                  </Typography>
                  {!isActiveResumable && (
                    <CategorySelectField
                      ariaLabel={`${t('Category')} ${file.name}`}
                      value={item.inspectionItem}
                      categoryOptions={categoryOptions}
                      extraOptions={[item.inspectionItem]}
                      sx={{ minWidth: 185 }}
                      onChange={(nextCat) => onUpdateQueueItemCategory(item.id, nextCat)}
                    />
                  )}
                  {isActiveResumable ? (
                    <Button
                      size="small"
                      color="warning"
                      onClick={() => onCancelResumableUpload(item)}
                      sx={{ borderRadius: '8px' }}
                    >
                      {t('Cancel upload')}
                    </Button>
                  ) : (
                    <Button
                      size="small"
                      color="error"
                      onClick={() => onRemoveFromQueue(item.id)}
                      sx={{ borderRadius: '8px' }}
                    >
                      {t('Remove')}
                    </Button>
                  )}
                </Stack>
                {typeof pct === 'number' && (
                  <LinearProgress
                    variant="determinate"
                    value={pct}
                    sx={{ mt: 0.5, borderRadius: 1 }}
                  />
                )}
                {itemError && (
                  <Alert severity="error" sx={{ mt: 0.5, borderRadius: '8px' }}>
                    {itemError.message}
                  </Alert>
                )}
              </Box>
            );
          })}
        </Stack>
      )}
    </Box>
  );
}
