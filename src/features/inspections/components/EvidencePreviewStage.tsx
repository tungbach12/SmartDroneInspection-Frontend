import { useState, type ReactNode, type RefObject } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonGroup,
  Chip,
  Divider,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CropRounded from '@mui/icons-material/CropRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DriveFileMoveOutlined from '@mui/icons-material/DriveFileMoveOutlined';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import MovieOutlined from '@mui/icons-material/MovieOutlined';
import PauseRounded from '@mui/icons-material/PauseRounded';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import PlayCircleOutlineRounded from '@mui/icons-material/PlayCircleOutlineRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { AuthenticatedMedia, type MediaSeekRequest } from '@/shared/ui/AuthenticatedMedia';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { inspectionApi, type EvidenceItem } from '../api/inspectionApi';
import {
  UNCATEGORIZED_CATEGORY,
  formatEvidenceCategoryLabel,
  resolveCategoryMatch,
} from '../utils/evidenceCategory';
import {
  formatBytes,
  formatCompactMediaType,
  formatMmSs,
  formatMmSsTenths,
} from '../utils/evidenceFormatting';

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
  compact?: boolean;
  hideCategoryChip?: boolean;
  toolbarAction?: ReactNode;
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
  compact = false,
  hideCategoryChip = false,
  toolbarAction,
}: EvidencePreviewStageProps) {
  const { t, locale, formatDateTime } = useLocale();
  const [moveAnchorEl, setMoveAnchorEl] = useState<HTMLElement | null>(null);
  const currentCategoryKey = resolveCategoryMatch(
    selectedEvidence.inspectionItem,
    categoryOptions,
  ).compareKey;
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
      sx={{
        minWidth: 0,
        p: compact ? 0 : { xs: 1.5, sm: 2 },
        bgcolor: 'background.paper',
      }}
    >
      <Stack spacing={1.5}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          useFlexGap
          spacing={1.25}
          sx={{
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
            pb: 1.25,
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
              {!hideCategoryChip && selectedEvidence.inspectionItem && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={formatEvidenceCategoryLabel(selectedEvidence.inspectionItem, locale, t)}
                  sx={{
                    height: 22,
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    borderRadius: '6px',
                    borderColor: 'divider',
                  }}
                />
              )}
            </Stack>
          </Box>

          <Stack
            direction="row"
            useFlexGap
            spacing={0.85}
            sx={{ alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}
          >
            {toolbarAction}

            {canEditEvidence && !selectedEvidence.isDeleted && categoryOptions.length > 0 ? (
              <>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={updatingCategory}
                  startIcon={<DriveFileMoveOutlined sx={{ fontSize: 16 }} />}
                  endIcon={<KeyboardArrowDownRounded sx={{ fontSize: 16 }} />}
                  aria-label={t('Move to category')}
                  onClick={(event) => setMoveAnchorEl(event.currentTarget)}
                  sx={{
                    borderRadius: '8px',
                    textTransform: 'none',
                    fontWeight: 600,
                    minHeight: 34,
                    borderColor: 'divider',
                    color: 'text.primary',
                  }}
                >
                  {t('Move')}
                </Button>
                <Menu
                  anchorEl={moveAnchorEl}
                  open={Boolean(moveAnchorEl)}
                  onClose={() => setMoveAnchorEl(null)}
                  slotProps={{
                    paper: {
                      sx: { borderRadius: '10px', maxWidth: 360, mt: 0.5 },
                    },
                  }}
                >
                  {categoryOptions.map((option) => {
                    const optionKey = resolveCategoryMatch(option, categoryOptions).compareKey;
                    const isCurrent = optionKey === currentCategoryKey;
                    return (
                      <MenuItem
                        key={option}
                        selected={isCurrent}
                        onClick={() => {
                          setMoveAnchorEl(null);
                          if (!isCurrent) {
                            onUpdateCategory(selectedEvidence.id, option);
                          }
                        }}
                        sx={{ whiteSpace: 'normal', fontSize: '0.84rem', py: 0.9 }}
                      >
                        <ListItemIcon sx={{ minWidth: 26 }}>
                          {isCurrent ? <CheckRounded fontSize="small" color="primary" /> : null}
                        </ListItemIcon>
                        <ListItemText
                          primary={formatEvidenceCategoryLabel(option, locale, t)}
                          slotProps={{
                            primary: {
                              variant: 'body2',
                              sx: { fontWeight: isCurrent ? 600 : 400 },
                            },
                          }}
                        />
                      </MenuItem>
                    );
                  })}
                  <Divider />
                  <MenuItem
                    selected={currentCategoryKey === UNCATEGORIZED_CATEGORY}
                    onClick={() => {
                      setMoveAnchorEl(null);
                      if (currentCategoryKey !== UNCATEGORIZED_CATEGORY) {
                        onUpdateCategory(selectedEvidence.id, null);
                      }
                    }}
                    sx={{ fontSize: '0.84rem', py: 0.9 }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      {currentCategoryKey === UNCATEGORIZED_CATEGORY ? (
                        <CheckRounded fontSize="small" color="primary" />
                      ) : null}
                    </ListItemIcon>
                    <ListItemText
                      primary={t('Others (Uncategorized)')}
                      slotProps={{
                        primary: {
                          variant: 'body2',
                          sx: {
                            fontWeight: currentCategoryKey === UNCATEGORIZED_CATEGORY ? 600 : 400,
                          },
                        },
                      }}
                    />
                  </MenuItem>
                </Menu>
              </>
            ) : null}

            {canEditEvidence && !selectedEvidence.isDeleted && !hasBatchSelection && (
              <Button
                size="small"
                color="error"
                variant="outlined"
                startIcon={<DeleteOutlineRounded fontSize="small" />}
                disabled={deleting}
                aria-label={deleting ? t('Deleting…') : deleteButtonLabel}
                onClick={onOpenDeleteConfirm}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
              >
                {deleting ? t('Deleting…') : t('Delete')}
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
              sx={(theme) => ({
                width: '100%',
                height: compact ? { xs: 260, sm: 335 } : 'auto',
                display: compact ? 'flex' : 'block',
                alignItems: 'center',
                justifyContent: 'center',
                p: isVideo ? 0.5 : compact ? 1 : 0,
                borderRadius: '10px',
                bgcolor: isVideo
                  ? '#0f172a'
                  : compact
                    ? alpha(theme.palette.text.primary, 0.03)
                    : 'transparent',
                border: 'none',
                overflow: 'hidden',
              })}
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
                  maxHeight={compact ? 315 : 480}
                  sx={compact ? { borderRadius: '6px' } : { borderRadius: '8px' }}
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
