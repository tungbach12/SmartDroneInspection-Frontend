import type { RefObject } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonGroup,
  Chip,
  Stack,
  Typography,
} from '@mui/material';
import CropRounded from '@mui/icons-material/CropRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DriveFileMoveOutlined from '@mui/icons-material/DriveFileMoveOutlined';
import MovieOutlined from '@mui/icons-material/MovieOutlined';
import PauseRounded from '@mui/icons-material/PauseRounded';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import PlayCircleOutlineRounded from '@mui/icons-material/PlayCircleOutlineRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { AuthenticatedMedia, type MediaSeekRequest } from '@/shared/ui/AuthenticatedMedia';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { inspectionApi, type EvidenceItem } from '../api/inspectionApi';
import { formatEvidenceCategoryLabel } from '../utils/evidenceCategory';
import {
  formatBytes,
  formatCompactMediaType,
  formatMmSs,
  formatMmSsTenths,
} from '../utils/evidenceFormatting';
import { CategorySelectField } from './CategorySelectField';

interface EvidencePreviewStageProps {
  previewStageRef: RefObject<HTMLDivElement | null>;
  inspectionId: string;
  selectedEvidence: EvidenceItem;
  displayedEvidenceItems: EvidenceItem[];
  categoryOptions: string[];
  canUploadEvidence: boolean;
  canEditEvidence: boolean;
  hasBatchSelection: boolean;
  selectedHasGps: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  seekRequest: MediaSeekRequest | null;
  activeVideoTime: number;
  activeVideoDuration: number;
  activeVideoPaused: boolean;
  videoCaptureNotice: string | null;
  videoActionError: string | null;
  retryingProcessing: boolean;
  updatingCategory: boolean;
  deleting: boolean;
  deleteButtonLabel: string;
  retireErrorMessage: string | null;
  bulkRetireErrorMessage: string | null;
  onVideoStateChange: (state: {
    evidenceId: string;
    currentTime: number;
    duration: number;
    paused: boolean;
  }) => void;
  onOpenVideoAtTimestamp: (videoEvidenceId: string, timestampSeconds: number) => void;
  onSeekCurrentVideo: (timestampSeconds: number) => void;
  onStepVideoTime: (deltaSeconds: number) => void;
  onToggleVideoPlayPause: () => void;
  onOpenCropFromVideo: () => void;
  onDismissVideoCaptureNotice: () => void;
  onDismissVideoActionError: () => void;
  onRetryProcessing: (evidenceId: string) => void;
  onOpenMapDialog: (evidence: EvidenceItem) => void;
  onUpdateCategory: (evidenceId: string, inspectionItem: string | null) => void;
  onOpenDeleteConfirm: () => void;
}

/** Right-column preview stage and metadata/action footer for the Step 5 Evidence ledger. */
export function EvidencePreviewStage({
  previewStageRef,
  inspectionId,
  selectedEvidence,
  displayedEvidenceItems,
  categoryOptions,
  canUploadEvidence,
  canEditEvidence,
  hasBatchSelection,
  selectedHasGps,
  videoRef,
  seekRequest,
  activeVideoTime,
  activeVideoDuration,
  activeVideoPaused,
  videoCaptureNotice,
  videoActionError,
  retryingProcessing,
  updatingCategory,
  deleting,
  deleteButtonLabel,
  retireErrorMessage,
  bulkRetireErrorMessage,
  onVideoStateChange,
  onOpenVideoAtTimestamp,
  onSeekCurrentVideo,
  onStepVideoTime,
  onToggleVideoPlayPause,
  onOpenCropFromVideo,
  onDismissVideoCaptureNotice,
  onDismissVideoActionError,
  onRetryProcessing,
  onOpenMapDialog,
  onUpdateCategory,
  onOpenDeleteConfirm,
}: EvidencePreviewStageProps) {
  const { t, locale, formatDateTime } = useLocale();
  const isImage = selectedEvidence.contentType.startsWith('image/');
  const isVideo = selectedEvidence.contentType.startsWith('video/');
  const isVideoPendingOrFailed = Boolean(
    isVideo && selectedEvidence.processingStatus && selectedEvidence.processingStatus !== 'READY',
  );
  const extractedFrames = isVideo
    ? displayedEvidenceItems
        .filter((ev) => ev.sourceVideoEvidenceId === selectedEvidence.id)
        .sort((a, b) => (a.sourceTimestampSeconds ?? 0) - (b.sourceTimestampSeconds ?? 0))
    : [];

  return (
    <Box
      ref={previewStageRef}
      sx={{ minWidth: 0, p: { xs: 1.5, sm: 2.25 }, bgcolor: 'background.paper' }}
    >
      <Stack spacing={1.75}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          useFlexGap
          spacing={1.5}
          sx={{
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
            pb: 1.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              variant="subtitle2"
              component="h3"
              sx={{ fontWeight: 700, color: 'text.primary', wordBreak: 'break-word' }}
            >
              {selectedEvidence.fileName}
            </Typography>
            <Stack
              direction="row"
              useFlexGap
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.25 }}
            >
              <Typography variant="caption" color="text.secondary">
                {formatCompactMediaType(selectedEvidence.contentType)} ·{' '}
                {formatBytes(selectedEvidence.sizeBytes)}
                {selectedEvidence.captureTime
                  ? ` · ${formatDateTime(new Date(selectedEvidence.captureTime))}`
                  : ''}
              </Typography>
              {selectedHasGps && (
                <Button
                  size="small"
                  variant="text"
                  color="primary"
                  startIcon={<PlaceOutlined sx={{ fontSize: 15 }} />}
                  onClick={() => onOpenMapDialog(selectedEvidence)}
                  sx={{
                    minHeight: 26,
                    px: 0.75,
                    py: 0,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textTransform: 'none',
                    borderRadius: '6px',
                  }}
                >
                  {t('View on map')}
                </Button>
              )}
            </Stack>
          </Box>

          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}
          >
            {canEditEvidence && !selectedEvidence.isDeleted ? (
              <CategorySelectField
                disabled={updatingCategory}
                label={t('Move to category')}
                startIcon={<DriveFileMoveOutlined sx={{ fontSize: 17 }} />}
                value={selectedEvidence.inspectionItem}
                categoryOptions={categoryOptions}
                sx={{ minWidth: { xs: '100%', sm: 230 } }}
                onChange={(nextCategory) => onUpdateCategory(selectedEvidence.id, nextCategory)}
              />
            ) : (
              selectedEvidence.inspectionItem && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={formatEvidenceCategoryLabel(selectedEvidence.inspectionItem, locale, t)}
                  sx={{ borderRadius: '6px', fontWeight: 600 }}
                />
              )
            )}

            {canEditEvidence && !selectedEvidence.isDeleted && !hasBatchSelection && (
              <Button
                size="small"
                color="error"
                variant="outlined"
                startIcon={<DeleteOutlineRounded fontSize="small" />}
                disabled={deleting}
                onClick={onOpenDeleteConfirm}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 38 }}
              >
                {deleting ? t('Deleting…') : deleteButtonLabel}
              </Button>
            )}
          </Stack>
        </Stack>

        {selectedEvidence.sourceVideoEvidenceId && (
          <Alert
            severity="info"
            icon={<MovieOutlined fontSize="small" />}
            action={
              <Button
                size="small"
                color="primary"
                variant="outlined"
                startIcon={<PlayCircleOutlineRounded fontSize="small" />}
                onClick={() =>
                  onOpenVideoAtTimestamp(
                    selectedEvidence.sourceVideoEvidenceId!,
                    selectedEvidence.sourceTimestampSeconds ?? 0,
                  )
                }
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                }}
              >
                {`${t('Watch in video')} @ ${formatMmSs(selectedEvidence.sourceTimestampSeconds)}`}
              </Button>
            }
            sx={{ borderRadius: '8px', alignItems: 'center' }}
          >
            {`${t('Captured from video frame')} (${formatMmSs(selectedEvidence.sourceTimestampSeconds)})`}
          </Alert>
        )}

        {isImage || isVideo ? (
          <Stack spacing={1.5}>
            <Box
              sx={{
                p: isVideo ? 0.5 : 0,
                borderRadius: '8px',
                bgcolor: isVideo ? 'common.black' : 'transparent',
                border: '1px solid',
                borderColor: 'divider',
                overflow: 'hidden',
              }}
            >
              {isVideoPendingOrFailed ? (
                <Alert
                  severity={selectedEvidence.processingStatus === 'FAILED' ? 'error' : 'info'}
                  sx={{ borderRadius: '8px' }}
                  action={
                    selectedEvidence.processingStatus === 'FAILED' && canUploadEvidence ? (
                      <Button
                        size="small"
                        color="inherit"
                        startIcon={<RefreshRounded fontSize="small" />}
                        disabled={retryingProcessing}
                        onClick={() => onRetryProcessing(selectedEvidence.id)}
                        sx={{ borderRadius: '8px' }}
                      >
                        {t('Retry processing')}
                      </Button>
                    ) : undefined
                  }
                >
                  {selectedEvidence.processingStatus === 'FAILED'
                    ? selectedEvidence.processingError ||
                      t('Video transcoding failed. Retry processing to try again.')
                    : t(
                        'Video is being processed into a streamable 1080p rendition. Playback will become available once ready.',
                      )}
                </Alert>
              ) : (
                <AuthenticatedMedia
                  src={inspectionApi.evidenceContentUrl(inspectionId, selectedEvidence.id)}
                  posterSrc={
                    isVideo && selectedEvidence.hasThumbnail
                      ? inspectionApi.evidenceContentUrl(inspectionId, selectedEvidence.id, 'thumb')
                      : undefined
                  }
                  alt={selectedEvidence.fileName}
                  contentType={selectedEvidence.contentType}
                  videoRef={videoRef}
                  seekRequest={seekRequest}
                  onVideoStateChange={(state) =>
                    onVideoStateChange({
                      evidenceId: selectedEvidence.id,
                      ...state,
                    })
                  }
                  maxHeight={480}
                  sx={{ borderRadius: '8px' }}
                />
              )}
            </Box>

            {isVideo && canUploadEvidence && (
              <Box
                sx={{
                  p: 1.25,
                  borderRadius: '8px',
                  bgcolor: 'background.default',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Stack spacing={1}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    useFlexGap
                    spacing={1}
                    sx={{
                      alignItems: { sm: 'center' },
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                    }}
                  >
                    <Stack
                      direction="row"
                      useFlexGap
                      spacing={1}
                      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        {t('Video tools')}
                      </Typography>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={
                          activeVideoDuration > 0
                            ? `${formatMmSsTenths(activeVideoTime)} / ${formatMmSsTenths(activeVideoDuration)}`
                            : formatMmSsTenths(activeVideoTime)
                        }
                        sx={{
                          height: 24,
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 600,
                        }}
                      />
                    </Stack>
                    <Stack
                      direction="row"
                      useFlexGap
                      spacing={1}
                      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                    >
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={
                          activeVideoPaused ? (
                            <PlayArrowRounded fontSize="small" />
                          ) : (
                            <PauseRounded fontSize="small" />
                          )
                        }
                        disabled={isVideoPendingOrFailed}
                        onClick={onToggleVideoPlayPause}
                        sx={{
                          borderRadius: '8px',
                          textTransform: 'none',
                          fontWeight: 600,
                          bgcolor: 'background.paper',
                        }}
                      >
                        {activeVideoPaused ? t('Play') : t('Pause')}
                      </Button>
                      <ButtonGroup
                        size="small"
                        variant="outlined"
                        disabled={isVideoPendingOrFailed}
                        sx={{ bgcolor: 'background.paper', borderRadius: '8px' }}
                      >
                        <Button onClick={() => onStepVideoTime(-1)} sx={{ px: 1 }}>
                          -1s
                        </Button>
                        <Button onClick={() => onStepVideoTime(-0.1)} sx={{ px: 1 }}>
                          -0.1s
                        </Button>
                        <Button onClick={() => onStepVideoTime(0.1)} sx={{ px: 1 }}>
                          +0.1s
                        </Button>
                        <Button onClick={() => onStepVideoTime(1)} sx={{ px: 1 }}>
                          +1s
                        </Button>
                      </ButtonGroup>
                      <Button
                        size="small"
                        variant="contained"
                        aria-label={t('Capture frame')}
                        startIcon={<CropRounded fontSize="small" />}
                        disabled={isVideoPendingOrFailed}
                        onClick={onOpenCropFromVideo}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                      >
                        {`${t('Capture frame')} · ${formatMmSs(activeVideoTime)}`}
                      </Button>
                    </Stack>
                  </Stack>

                  {extractedFrames.length > 0 && (
                    <Stack
                      direction="row"
                      useFlexGap
                      spacing={0.75}
                      sx={{
                        pt: 1,
                        borderTop: '1px solid',
                        borderColor: 'divider',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        {t('Extracted frames:')}
                      </Typography>
                      {extractedFrames.map((child) => (
                        <Chip
                          key={child.id}
                          size="small"
                          variant="outlined"
                          color="secondary"
                          icon={<PlayCircleOutlineRounded sx={{ fontSize: 15 }} />}
                          label={`${formatMmSs(child.sourceTimestampSeconds)} · ${child.fileName}`}
                          onClick={() => onSeekCurrentVideo(child.sourceTimestampSeconds ?? 0)}
                          sx={{ cursor: 'pointer', bgcolor: 'background.paper', borderRadius: '6px' }}
                        />
                      ))}
                    </Stack>
                  )}

                  {videoCaptureNotice && (
                    <Alert
                      severity="success"
                      onClose={onDismissVideoCaptureNotice}
                      sx={{ borderRadius: '8px' }}
                    >
                      {videoCaptureNotice}
                    </Alert>
                  )}

                  {videoActionError && (
                    <Alert
                      severity="error"
                      onClose={onDismissVideoActionError}
                      sx={{ borderRadius: '8px' }}
                    >
                      {videoActionError}
                    </Alert>
                  )}
                </Stack>
              </Box>
            )}

            {isVideo && !canUploadEvidence && extractedFrames.length > 0 && (
              <Stack
                direction="row"
                useFlexGap
                spacing={0.75}
                sx={{ flexWrap: 'wrap', alignItems: 'center' }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  {t('Extracted frames:')}
                </Typography>
                {extractedFrames.map((child) => (
                  <Chip
                    key={child.id}
                    size="small"
                    variant="outlined"
                    color="secondary"
                    icon={<PlayCircleOutlineRounded sx={{ fontSize: 15 }} />}
                    label={`${formatMmSs(child.sourceTimestampSeconds)} · ${child.fileName}`}
                    onClick={() => onSeekCurrentVideo(child.sourceTimestampSeconds ?? 0)}
                    sx={{ cursor: 'pointer', borderRadius: '6px' }}
                  />
                ))}
              </Stack>
            )}
          </Stack>
        ) : (
          <Alert severity="info" sx={{ borderRadius: '8px' }}>
            {selectedEvidence.contentType} {t('has no inline preview.')}
          </Alert>
        )}

        {selectedEvidence.isDeleted && (
          <Alert severity="warning" sx={{ borderRadius: '8px' }}>
            {t('Deleted from the active evidence set. The original bytes remain available for audit.')}
          </Alert>
        )}

        {retireErrorMessage && (
          <Alert severity="error" sx={{ borderRadius: '8px' }}>
            {retireErrorMessage}
          </Alert>
        )}

        {bulkRetireErrorMessage && (
          <Alert severity="error" sx={{ borderRadius: '8px' }}>
            {bulkRetireErrorMessage}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}
