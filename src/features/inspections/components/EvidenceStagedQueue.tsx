import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined';
import { Alert, Box, Button, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { DuplicateFilenameResolution } from '../utils/evidenceFileName';
import { formatBytes, savedUploadEntryKey } from '../utils/evidenceFormatting';
import { CategorySelectField } from './CategorySelectField';

export interface QueuedUploadFile {
  id: string;
  file: File;
  inspectionItem?: string | null;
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
  uploading?: boolean | undefined;
  onUploadQueue?: (() => void) | undefined;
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
  uploading = false,
  onUploadQueue,
  onUpdateQueueItemCategory,
  onCancelResumableUpload,
  onRemoveFromQueue,
}: EvidenceStagedQueueProps) {
  const { t } = useLocale();

  if (queue.length === 0) return null;

  const showBarHeader = Boolean(onUploadQueue);

  return (
    <Box
      sx={(theme) => ({
        borderRadius: '10px',
        border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
        bgcolor: alpha(theme.palette.primary.main, 0.03),
        overflow: 'hidden',
      })}
    >
      {showBarHeader && (
        <Stack
          direction="row"
          spacing={1}
          sx={(theme) => ({
            px: 1.25,
            py: 0.7,
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
            bgcolor: alpha(theme.palette.primary.main, 0.04),
          })}
        >
          <Chip
            size="small"
            color="primary"
            variant="filled"
            label={`${queue.length} ${t('staged')}`}
            sx={(theme) => ({
              height: 22,
              borderRadius: '6px',
              fontWeight: 700,
              fontSize: '0.72rem',
              bgcolor: alpha(theme.palette.primary.main, 0.14),
              color: theme.palette.primary.main,
            })}
          />
          <Button
            variant="contained"
            size="small"
            startIcon={<CloudUploadOutlined sx={{ fontSize: 16 }} />}
            disabled={uploading}
            onClick={onUploadQueue}
            sx={{
              borderRadius: '8px',
              textTransform: 'none',
              fontWeight: 600,
              minHeight: 30,
              px: 1.5,
            }}
          >
            {uploading ? t('Uploading files…') : t('Upload')}
          </Button>
        </Stack>
      )}

      <Stack spacing={0}>
        {queue.map((item, idx) => {
          const { file } = item;
          const pct = fileProgress[item.id];
          const isActiveResumable = activeUploadSession?.queueId === item.id;
          const hasSavedSession = Boolean(savedUploads[savedUploadEntryKey(file.name, file.size)]);
          const resolution = stagedResolutionById.get(item.id);
          const itemError = fileErrors[item.id];

          return (
            <Box
              key={item.id}
              sx={(theme) => ({
                px: 1.25,
                py: 0.7,
                borderTop:
                  idx > 0 ? `1px solid ${alpha(theme.palette.text.primary, 0.07)}` : 'none',
              })}
            >
              <Stack
                direction="row"
                useFlexGap
                spacing={1}
                sx={{
                  alignItems: 'center',
                  flexWrap: { xs: 'wrap', sm: 'nowrap' },
                }}
              >
                <InsertDriveFileOutlined
                  fontSize="small"
                  sx={{ color: 'primary.main', flexShrink: 0 }}
                />
                <Box sx={{ minWidth: 0, flex: '1 1 0%', display: 'flex', alignItems: 'baseline', gap: 0.75 }}>
                  <Typography
                    variant="body2"
                    noWrap
                    title={file.name}
                    sx={{ fontWeight: 600, fontSize: '0.82rem', minWidth: 0 }}
                  >
                    {file.name}
                  </Typography>
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.secondary"
                    sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                  >
                    ({formatBytes(file.size)})
                    {resolution?.isDuplicate
                      ? ` · ${t('Will save as')}: ${resolution.resolvedName}`
                      : ''}
                    {typeof pct === 'number' ? ` · ${pct}%` : ''}
                    {hasSavedSession && !isActiveResumable ? ` · ${t('Resumable')}` : ''}
                  </Typography>
                </Box>
                {showCategorySelect && !isActiveResumable && (
                  <CategorySelectField
                    ariaLabel={`${t('Category')} ${file.name}`}
                    value={item.inspectionItem}
                    categoryOptions={categoryOptions}
                    extraOptions={[item.inspectionItem]}
                    sx={{
                      width: { xs: '100%', sm: 220 },
                      maxWidth: { sm: 240 },
                      flexShrink: 0,
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                        height: 32,
                        fontSize: '0.78rem',
                        bgcolor: 'background.paper',
                      },
                      '& .MuiSelect-select': {
                        py: 0.4,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      },
                    }}
                    onChange={(nextCat) => onUpdateQueueItemCategory(item.id, nextCat)}
                  />
                )}
                {isActiveResumable ? (
                  <Button
                    size="small"
                    color="warning"
                    onClick={() => onCancelResumableUpload(item)}
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      fontWeight: 600,
                      minHeight: 30,
                      px: 1,
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {t('Cancel upload')}
                  </Button>
                ) : (
                  <Button
                    size="small"
                    color="error"
                    onClick={() => onRemoveFromQueue(item.id)}
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      fontWeight: 600,
                      minHeight: 30,
                      px: 1,
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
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
    </Box>
  );
}
