import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined';
import { Alert, Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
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

interface EvidenceStagedQueueProps {
  queue: QueuedUploadFile[];
  categoryOptions: string[];
  savedUploads: Record<string, SavedUploadRef>;
  stagedResolutionById: Map<string, DuplicateFilenameResolution>;
  fileErrors: Record<string, { label: string; message: string }>;
  fileProgress: Record<string, number>;
  activeUploadSession: { queueId: string; fileName: string; sessionId: string } | null;
  showCategorySelect?: boolean;
  onUpdateQueueItemCategory: (itemId: string, nextCategory: string | null) => void;
  onCancelResumableUpload: (item: QueuedUploadFile) => void;
  onRemoveFromQueue: (itemId: string) => void;
}

/** Shared list of staged files awaiting upload with duplicate rename hints and chunked progress. */
export function EvidenceStagedQueue({
  queue,
  categoryOptions,
  savedUploads,
  stagedResolutionById,
  fileErrors,
  fileProgress,
  activeUploadSession,
  showCategorySelect = true,
  onUpdateQueueItemCategory,
  onCancelResumableUpload,
  onRemoveFromQueue,
}: EvidenceStagedQueueProps) {
  const { t } = useLocale();

  if (queue.length === 0) return null;

  return (
    <Stack spacing={0.75}>
      {queue.map((item) => {
        const { file } = item;
        const pct = fileProgress[item.id];
        const isActiveResumable = activeUploadSession?.queueId === item.id;
        const hasSavedSession = Boolean(savedUploads[savedUploadEntryKey(file.name, file.size)]);
        const resolution = stagedResolutionById.get(item.id);
        const itemError = fileErrors[item.id];

        return (
          <Box
            key={item.id}
            sx={{
              px: 1.25,
              py: 0.75,
              borderRadius: '8px',
              border: '1px dashed',
              borderColor: 'primary.main',
              bgcolor: 'color-mix(in srgb, var(--mui-palette-primary-main) 5%, var(--mui-palette-background-paper))',
            }}
          >
            <Stack
              direction="row"
              useFlexGap
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            >
              <InsertDriveFileOutlined fontSize="small" sx={{ color: 'primary.main' }} />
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
              {showCategorySelect && !isActiveResumable && (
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
                  sx={{ borderRadius: '8px', textTransform: 'none' }}
                >
                  {t('Cancel upload')}
                </Button>
              ) : (
                <Button
                  size="small"
                  color="error"
                  onClick={() => onRemoveFromQueue(item.id)}
                  sx={{ borderRadius: '8px', textTransform: 'none' }}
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
              <Alert severity="error" sx={{ mt: 0.5 }}>
                {itemError.message}
              </Alert>
            )}
          </Box>
        );
      })}
    </Stack>
  );
}
