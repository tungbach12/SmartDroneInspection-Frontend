import { useEffect, useState, type FormEvent } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { StatusChip } from '@/shared/ui/StatusChip';
import { SettingsRow, UnsavedSettingsGuard } from '../components/AdminSettingsShared';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  mediaSettingsApi,
  type UpdatePlatformMediaSettingsPayload,
} from '../api/mediaSettingsApi';

const DEFAULT_FORM_VALUES: UpdatePlatformMediaSettingsPayload = {
  imageCompressionEnabled: true,
  imageMaxLongEdge: 1920,
  imageJpegQuality: 85,
  imageReencodeThresholdKb: 500,
  thumbnailLongEdge: 480,
  thumbnailJpegQuality: 80,
  pdfImageMaxLongEdge: 1024,
  pdfImageJpegQuality: 80,
  videoCompressionEnabled: true,
  videoMaxWidth: 1920,
  videoMaxHeight: 1080,
  videoCrf: 23,
  videoPreset: 'veryfast',
  videoAudioBitrateKbps: 128,
};

type NumericFieldKey =
  | 'imageMaxLongEdge'
  | 'imageJpegQuality'
  | 'imageReencodeThresholdKb'
  | 'thumbnailLongEdge'
  | 'thumbnailJpegQuality'
  | 'pdfImageMaxLongEdge'
  | 'pdfImageJpegQuality'
  | 'videoMaxWidth'
  | 'videoMaxHeight'
  | 'videoCrf'
  | 'videoAudioBitrateKbps';

interface MediaSettingsDraft {
  imageCompressionEnabled?: boolean;
  videoCompressionEnabled?: boolean;
  videoPreset?: string;
  numeric?: Partial<Record<NumericFieldKey, string>>;
}

const IMAGE_RESOLUTION_PRESETS = [
  { labelEn: 'HD (1280 px)', labelVi: 'HD (1280 px)', value: 1280 },
  { labelEn: 'Full HD (1920 px · Default)', labelVi: 'Full HD (1920 px · Mặc định)', value: 1920 },
  { labelEn: '2K (2048 px)', labelVi: '2K (2048 px)', value: 2048 },
  { labelEn: '4K (3840 px)', labelVi: '4K (3840 px)', value: 3840 },
] as const;

const VIDEO_RESOLUTION_PRESETS = [
  { labelEn: 'HD 720p (1280×720)', labelVi: 'HD 720p (1280×720)', width: 1280, height: 720 },
  {
    labelEn: 'Full HD 1080p (1920×1080 · Default)',
    labelVi: 'Full HD 1080p (1920×1080 · Mặc định)',
    width: 1920,
    height: 1080,
  },
  { labelEn: '2K 1440p (2560×1440)', labelVi: '2K 1440p (2560×1440)', width: 2560, height: 1440 },
  { labelEn: '4K 2160p (3840×2160)', labelVi: '4K 2160p (3840×2160)', width: 3840, height: 2160 },
] as const;

const FFMPEG_PRESETS = [
  'ultrafast',
  'superfast',
  'veryfast',
  'faster',
  'fast',
  'medium',
  'slow',
] as const;

function parseWholeNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return Number.NaN;
  }
  return Number(trimmed);
}

function isIntInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

interface PlatformMediaSettingsPageProps {
  embedded?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

export default function PlatformMediaSettingsPage({
  embedded = false,
  onDirtyChange,
}: PlatformMediaSettingsPageProps) {
  const { locale, t } = useLocale();
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ['admin', 'media-settings'],
    queryFn: mediaSettingsApi.getSettings,
  });

  const updateMutation = useMutation({
    mutationFn: (payload: UpdatePlatformMediaSettingsPayload) =>
      mediaSettingsApi.updateSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(['admin', 'media-settings'], updated);
    },
  });

  const [draft, setDraft] = useState<MediaSettingsDraft>({});
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingPayload, setPendingPayload] =
    useState<UpdatePlatformMediaSettingsPayload | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const serverData = settingsQuery.data;

  const isDirty = Boolean(
    draft.imageCompressionEnabled !== undefined ||
      draft.videoCompressionEnabled !== undefined ||
      draft.videoPreset !== undefined ||
      (draft.numeric && Object.keys(draft.numeric).length > 0),
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const numericText = (key: NumericFieldKey): string =>
    draft.numeric?.[key] ?? String(serverData?.[key] ?? DEFAULT_FORM_VALUES[key]);

  const numericValue = (key: NumericFieldKey): number => parseWholeNumber(numericText(key));

  const isFieldInvalid = (key: NumericFieldKey, min: number, max: number): boolean => {
    const raw = numericText(key).trim();
    if (raw === '') {
      return hasAttemptedSave;
    }
    return !isIntInRange(Number(raw), min, max);
  };

  const imageCompressionEnabled =
    draft.imageCompressionEnabled ??
    serverData?.imageCompressionEnabled ??
    DEFAULT_FORM_VALUES.imageCompressionEnabled;
  const videoCompressionEnabled =
    draft.videoCompressionEnabled ??
    serverData?.videoCompressionEnabled ??
    DEFAULT_FORM_VALUES.videoCompressionEnabled;
  const videoPreset = draft.videoPreset ?? serverData?.videoPreset ?? DEFAULT_FORM_VALUES.videoPreset;

  const imageMaxLongEdge = numericValue('imageMaxLongEdge');
  const imageJpegQuality = numericValue('imageJpegQuality');
  const imageReencodeThresholdKb = numericValue('imageReencodeThresholdKb');
  const thumbnailLongEdge = numericValue('thumbnailLongEdge');
  const thumbnailJpegQuality = numericValue('thumbnailJpegQuality');
  const pdfImageMaxLongEdge = numericValue('pdfImageMaxLongEdge');
  const pdfImageJpegQuality = numericValue('pdfImageJpegQuality');
  const videoMaxWidth = numericValue('videoMaxWidth');
  const videoMaxHeight = numericValue('videoMaxHeight');
  const videoCrf = numericValue('videoCrf');
  const videoAudioBitrateKbps = numericValue('videoAudioBitrateKbps');

  const thumbnailExceedsPrimary =
    Number.isInteger(thumbnailLongEdge) &&
    Number.isInteger(imageMaxLongEdge) &&
    thumbnailLongEdge > imageMaxLongEdge;

  const invalidImageMaxEdge = isFieldInvalid('imageMaxLongEdge', 720, 4096);
  const invalidImageQuality = isFieldInvalid('imageJpegQuality', 40, 95);
  const invalidThresholdKb = isFieldInvalid('imageReencodeThresholdKb', 50, 10240);
  const invalidThumbEdge = isFieldInvalid('thumbnailLongEdge', 160, 1080);
  const invalidThumbQuality = isFieldInvalid('thumbnailJpegQuality', 40, 95);
  const invalidPdfEdge = isFieldInvalid('pdfImageMaxLongEdge', 480, 1920);
  const invalidPdfQuality = isFieldInvalid('pdfImageJpegQuality', 40, 95);
  const invalidVideoWidth = isFieldInvalid('videoMaxWidth', 640, 3840);
  const invalidVideoHeight = isFieldInvalid('videoMaxHeight', 360, 2160);
  const invalidVideoCrf = isFieldInvalid('videoCrf', 18, 35);
  const invalidAudioBitrate = isFieldInvalid('videoAudioBitrateKbps', 64, 320);

  const hasRangeOrEmptyInvalid =
    !isIntInRange(imageMaxLongEdge, 720, 4096) ||
    !isIntInRange(imageJpegQuality, 40, 95) ||
    !isIntInRange(imageReencodeThresholdKb, 50, 10240) ||
    !isIntInRange(thumbnailLongEdge, 160, 1080) ||
    !isIntInRange(thumbnailJpegQuality, 40, 95) ||
    !isIntInRange(pdfImageMaxLongEdge, 480, 1920) ||
    !isIntInRange(pdfImageJpegQuality, 40, 95) ||
    !isIntInRange(videoMaxWidth, 640, 3840) ||
    !isIntInRange(videoMaxHeight, 360, 2160) ||
    !isIntInRange(videoCrf, 18, 35) ||
    !isIntInRange(videoAudioBitrateKbps, 64, 320);

  const setNumericField = (key: NumericFieldKey, value: string) => {
    setSaveSuccess(false);
    setValidationError(null);
    setDraft((prev) => ({
      ...prev,
      numeric: { ...prev.numeric, [key]: value },
    }));
  };

  const handleResetDefaults = () => {
    setSaveSuccess(false);
    setHasAttemptedSave(false);
    setValidationError(null);
    setDraft({
      imageCompressionEnabled: DEFAULT_FORM_VALUES.imageCompressionEnabled,
      videoCompressionEnabled: DEFAULT_FORM_VALUES.videoCompressionEnabled,
      videoPreset: DEFAULT_FORM_VALUES.videoPreset,
      numeric: {
        imageMaxLongEdge: String(DEFAULT_FORM_VALUES.imageMaxLongEdge),
        imageJpegQuality: String(DEFAULT_FORM_VALUES.imageJpegQuality),
        imageReencodeThresholdKb: String(DEFAULT_FORM_VALUES.imageReencodeThresholdKb),
        thumbnailLongEdge: String(DEFAULT_FORM_VALUES.thumbnailLongEdge),
        thumbnailJpegQuality: String(DEFAULT_FORM_VALUES.thumbnailJpegQuality),
        pdfImageMaxLongEdge: String(DEFAULT_FORM_VALUES.pdfImageMaxLongEdge),
        pdfImageJpegQuality: String(DEFAULT_FORM_VALUES.pdfImageJpegQuality),
        videoMaxWidth: String(DEFAULT_FORM_VALUES.videoMaxWidth),
        videoMaxHeight: String(DEFAULT_FORM_VALUES.videoMaxHeight),
        videoCrf: String(DEFAULT_FORM_VALUES.videoCrf),
        videoAudioBitrateKbps: String(DEFAULT_FORM_VALUES.videoAudioBitrateKbps),
      },
    });
  };

  const handleDiscardChanges = () => {
    setDraft({});
    setHasAttemptedSave(false);
    setValidationError(null);
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    setSaveSuccess(false);
    setHasAttemptedSave(true);
    setValidationError(null);

    if (thumbnailExceedsPrimary) {
      setValidationError(
        locale === 'vi'
          ? 'Cạnh dài thumbnail không được lớn hơn cạnh dài tối đa ảnh chính.'
          : 'Thumbnail max long edge must be less than or equal to the primary image max long edge.',
      );
      return;
    }

    if (hasRangeOrEmptyInvalid) {
      setValidationError(
        locale === 'vi'
          ? 'Vui lòng kiểm tra lại các thông số nén ảnh và video nằm trong giới hạn hợp lệ.'
          : 'Please check that all image and video compression values are within their allowed ranges.',
      );
      return;
    }

    setPendingPayload({
      imageCompressionEnabled,
      imageMaxLongEdge,
      imageJpegQuality,
      imageReencodeThresholdKb,
      thumbnailLongEdge,
      thumbnailJpegQuality,
      pdfImageMaxLongEdge,
      pdfImageJpegQuality,
      videoCompressionEnabled,
      videoMaxWidth,
      videoMaxHeight,
      videoCrf,
      videoPreset,
      videoAudioBitrateKbps,
    });
  };

  const handleConfirmSave = async () => {
    if (!pendingPayload) return;
    await updateMutation.mutateAsync(pendingPayload);
    setPendingPayload(null);
    setDraft({});
    setHasAttemptedSave(false);
    setSaveSuccess(true);
  };

  return (
    <Box sx={embedded ? undefined : { width: '100%', maxWidth: 1200, mx: 'auto' }}>
      {!embedded && (
        <PageHeader
          title={t('Media & Compression')}
          breadcrumbs={[
            { label: t('Dashboard'), to: '/admin/dashboard' },
            { label: t('Media & Compression') },
          ]}
        />
      )}

      <QueryState
        isLoading={settingsQuery.isLoading}
        error={settingsQuery.error}
        onRetry={() => void settingsQuery.refetch()}
      >
        <Stack spacing={2}>
          {saveSuccess && (
            <Alert severity="success" onClose={() => setSaveSuccess(false)}>
              {locale === 'vi'
                ? 'Đã lưu cấu hình tối ưu ảnh và video thành công.'
                : 'Media optimization settings updated successfully.'}
            </Alert>
          )}

          {validationError && (
            <Alert severity="error" onClose={() => setValidationError(null)}>
              {validationError}
            </Alert>
          )}

          <Box
            component="form"
            noValidate
            onSubmit={handleSave}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '10px',
              bgcolor: 'background.paper',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                px: { xs: 2, sm: 3 },
                py: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default',
              }}
            >
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem' }}>
                  {locale === 'vi' ? 'Tối ưu hình ảnh & video' : 'Image & Video Optimization'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {serverData?.updatedAt
                    ? `${locale === 'vi' ? 'Cập nhật gần nhất:' : 'Last updated:'} ${new Date(serverData.updatedAt).toLocaleString()}`
                    : locale === 'vi'
                      ? 'Áp dụng cho tệp bằng chứng và báo cáo tải lên mới.'
                      : 'Applies to newly uploaded evidence photos, videos, and PDF plates.'}
                </Typography>
              </Box>
              {isDirty && <StatusChip status="pending" label={t('Unsaved changes')} />}
            </Box>

            <SettingsRow
              title={locale === 'vi' ? 'Tối ưu & đổi kích thước ảnh' : 'Image optimization & resizing'}
              description={
                locale === 'vi'
                  ? 'Áp dụng cho ảnh hiện trường, ảnh công trình, khung hình video và ảnh trong PDF. Tự động chuyển định dạng tương thích trình duyệt.'
                  : 'Optimizes field evidence, asset photos, video frames, and PDF report plates with automatic browser-safe formatting.'
              }
            >
              <Stack spacing={2}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={imageCompressionEnabled}
                      onChange={(e) => {
                        setSaveSuccess(false);
                        setValidationError(null);
                        setDraft((prev) => ({
                          ...prev,
                          imageCompressionEnabled: e.target.checked,
                        }));
                      }}
                    />
                  }
                  label={locale === 'vi' ? 'Bật nén ảnh' : 'Enable image compression'}
                  sx={{ m: 0 }}
                />

                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {IMAGE_RESOLUTION_PRESETS.map((preset) => (
                    <Chip
                      key={preset.value}
                      size="small"
                      label={locale === 'vi' ? preset.labelVi : preset.labelEn}
                      color={imageMaxLongEdge === preset.value ? 'primary' : 'default'}
                      variant={imageMaxLongEdge === preset.value ? 'filled' : 'outlined'}
                      onClick={() => setNumericField('imageMaxLongEdge', String(preset.value))}
                    />
                  ))}
                </Stack>

                <TextField
                  size="small"
                  fullWidth
                  label={
                    locale === 'vi'
                      ? 'Cạnh dài tối đa ảnh chính (px)'
                      : 'Primary image max long edge (px)'
                  }
                  type="number"
                  value={numericText('imageMaxLongEdge')}
                  onChange={(e) => setNumericField('imageMaxLongEdge', e.target.value)}
                  error={invalidImageMaxEdge}
                  helperText={
                    locale === 'vi'
                      ? '720–4096 px (mặc định Full HD 1920 px)'
                      : '720–4096 px (Full HD 1920 px default)'
                  }
                  slotProps={{ htmlInput: { min: 720, max: 4096, step: 1 } }}
                />

                <TextField
                  size="small"
                  fullWidth
                  label={
                    locale === 'vi'
                      ? 'Chất lượng JPEG ảnh chính (%)'
                      : 'Primary JPEG quality (%)'
                  }
                  type="number"
                  value={numericText('imageJpegQuality')}
                  onChange={(e) => setNumericField('imageJpegQuality', e.target.value)}
                  error={invalidImageQuality}
                  helperText={locale === 'vi' ? '40–95% (mặc định 85%)' : '40–95% (default 85%)'}
                  slotProps={{ htmlInput: { min: 40, max: 95, step: 1 } }}
                />
              </Stack>
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={locale === 'vi' ? 'Tối ưu & chuẩn hóa video MP4' : 'Video optimization & MP4 delivery'}
              description={
                locale === 'vi'
                  ? 'Chuyển video bay sang MP4 phát mượt trên trình duyệt. Khi tắt, giữ luồng gốc và chỉ tạo ảnh đại diện.'
                  : 'Converts uploaded flight videos to web-ready MP4. When disabled, keeps original video streams and generates a preview poster.'
              }
            >
              <Stack spacing={2}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={videoCompressionEnabled}
                      onChange={(e) => {
                        setSaveSuccess(false);
                        setValidationError(null);
                        setDraft((prev) => ({
                          ...prev,
                          videoCompressionEnabled: e.target.checked,
                        }));
                      }}
                    />
                  }
                  label={locale === 'vi' ? 'Bật nén video' : 'Enable video compression'}
                  sx={{ m: 0 }}
                />

                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {VIDEO_RESOLUTION_PRESETS.map((preset) => {
                    const active = videoMaxWidth === preset.width && videoMaxHeight === preset.height;
                    return (
                      <Chip
                        key={preset.labelEn}
                        size="small"
                        label={locale === 'vi' ? preset.labelVi : preset.labelEn}
                        color={active ? 'primary' : 'default'}
                        variant={active ? 'filled' : 'outlined'}
                        onClick={() => {
                          setSaveSuccess(false);
                          setValidationError(null);
                          setDraft((prev) => ({
                            ...prev,
                            numeric: {
                              ...prev.numeric,
                              videoMaxWidth: String(preset.width),
                              videoMaxHeight: String(preset.height),
                            },
                          }));
                        }}
                      />
                    );
                  })}
                </Stack>
              </Stack>
            </SettingsRow>

            <Accordion
              expanded={advancedOpen}
              onChange={(_, expanded) => setAdvancedOpen(expanded)}
              disableGutters
              elevation={0}
              sx={{
                borderTop: '1px solid',
                borderColor: 'divider',
                bgcolor: 'transparent',
                '&:before': { display: 'none' },
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreRounded />}
                sx={{ px: { xs: 2, sm: 3 }, py: 0.75 }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {locale === 'vi'
                    ? 'Thông số nén & kích thước nâng cao'
                    : 'Advanced encoding & sizing parameters'}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: { xs: 2, sm: 3 }, pb: 2.5 }}>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                    gap: 2,
                  }}
                >
                  <TextField
                    size="small"
                    label={
                      locale === 'vi'
                        ? 'Ngưỡng dung lượng nén lại (KB)'
                        : 'Re-encode size threshold (KB)'
                    }
                    type="number"
                    value={numericText('imageReencodeThresholdKb')}
                    onChange={(e) => setNumericField('imageReencodeThresholdKb', e.target.value)}
                    error={invalidThresholdKb}
                    helperText={
                      locale === 'vi'
                        ? 'Nén ảnh ≤ Full HD nếu vượt ngưỡng (50–10240 KB)'
                        : 'Re-compress smaller files above threshold (50–10240 KB)'
                    }
                    slotProps={{ htmlInput: { min: 50, max: 10240, step: 1 } }}
                  />

                  <TextField
                    size="small"
                    label={
                      locale === 'vi'
                        ? 'Cạnh dài thumbnail (px)'
                        : 'Thumbnail max long edge (px)'
                    }
                    type="number"
                    value={numericText('thumbnailLongEdge')}
                    onChange={(e) => setNumericField('thumbnailLongEdge', e.target.value)}
                    error={invalidThumbEdge || thumbnailExceedsPrimary}
                    helperText={
                      thumbnailExceedsPrimary
                        ? locale === 'vi'
                          ? 'Không được lớn hơn cạnh dài tối đa ảnh chính'
                          : 'Must be ≤ primary image max long edge'
                        : locale === 'vi'
                          ? '160–1080 px (mặc định 480 px)'
                          : '160–1080 px (default 480 px)'
                    }
                    slotProps={{ htmlInput: { min: 160, max: 1080, step: 1 } }}
                  />

                  <TextField
                    size="small"
                    label={
                      locale === 'vi'
                        ? 'Chất lượng JPEG thumbnail (%)'
                        : 'Thumbnail JPEG quality (%)'
                    }
                    type="number"
                    value={numericText('thumbnailJpegQuality')}
                    onChange={(e) => setNumericField('thumbnailJpegQuality', e.target.value)}
                    error={invalidThumbQuality}
                    helperText={locale === 'vi' ? '40–95% (mặc định 80%)' : '40–95% (default 80%)'}
                    slotProps={{ htmlInput: { min: 40, max: 95, step: 1 } }}
                  />

                  <TextField
                    size="small"
                    label={
                      locale === 'vi'
                        ? 'Cạnh dài ảnh trong PDF (px)'
                        : 'PDF report image max edge (px)'
                    }
                    type="number"
                    value={numericText('pdfImageMaxLongEdge')}
                    onChange={(e) => setNumericField('pdfImageMaxLongEdge', e.target.value)}
                    error={invalidPdfEdge}
                    helperText={
                      locale === 'vi' ? '480–1920 px (mặc định 1024 px)' : '480–1920 px (default 1024 px)'
                    }
                    slotProps={{ htmlInput: { min: 480, max: 1920, step: 1 } }}
                  />

                  <TextField
                    size="small"
                    label={
                      locale === 'vi'
                        ? 'Chất lượng JPEG trong PDF (%)'
                        : 'PDF report JPEG quality (%)'
                    }
                    type="number"
                    value={numericText('pdfImageJpegQuality')}
                    onChange={(e) => setNumericField('pdfImageJpegQuality', e.target.value)}
                    error={invalidPdfQuality}
                    helperText={locale === 'vi' ? '40–95% (mặc định 80%)' : '40–95% (default 80%)'}
                    slotProps={{ htmlInput: { min: 40, max: 95, step: 1 } }}
                  />

                  <TextField
                    size="small"
                    label={
                      locale === 'vi' ? 'Chiều rộng video tối đa (px)' : 'Video max width (px)'
                    }
                    type="number"
                    value={numericText('videoMaxWidth')}
                    onChange={(e) => setNumericField('videoMaxWidth', e.target.value)}
                    error={invalidVideoWidth}
                    helperText={
                      locale === 'vi' ? '640–3840 px (mặc định 1920 px)' : '640–3840 px (default 1920 px)'
                    }
                    slotProps={{ htmlInput: { min: 640, max: 3840, step: 2 } }}
                  />

                  <TextField
                    size="small"
                    label={
                      locale === 'vi' ? 'Chiều cao video tối đa (px)' : 'Video max height (px)'
                    }
                    type="number"
                    value={numericText('videoMaxHeight')}
                    onChange={(e) => setNumericField('videoMaxHeight', e.target.value)}
                    error={invalidVideoHeight}
                    helperText={
                      locale === 'vi' ? '360–2160 px (mặc định 1080 px)' : '360–2160 px (default 1080 px)'
                    }
                    slotProps={{ htmlInput: { min: 360, max: 2160, step: 2 } }}
                  />

                  <TextField
                    size="small"
                    label={
                      locale === 'vi' ? 'Hệ số chất lượng video (CRF)' : 'Video quality factor (CRF)'
                    }
                    type="number"
                    value={numericText('videoCrf')}
                    onChange={(e) => setNumericField('videoCrf', e.target.value)}
                    error={invalidVideoCrf}
                    helperText={
                      locale === 'vi'
                        ? '18–35 (thấp = nét hơn, cao = nhẹ hơn; mặc định 23)'
                        : '18–35 (lower = sharper, higher = smaller; default 23)'
                    }
                    slotProps={{ htmlInput: { min: 18, max: 35, step: 1 } }}
                  />

                  <TextField
                    size="small"
                    select
                    label={locale === 'vi' ? 'Tốc độ nén video' : 'Encoding speed preset'}
                    value={videoPreset}
                    onChange={(e) => {
                      setSaveSuccess(false);
                      setValidationError(null);
                      setDraft((prev) => ({ ...prev, videoPreset: e.target.value }));
                    }}
                    helperText={
                      locale === 'vi'
                        ? 'Nhanh hơn = tốn ít CPU hơn; chậm hơn = nén tốt hơn'
                        : 'Faster uses less CPU; slower achieves higher compression'
                    }
                  >
                    {FFMPEG_PRESETS.map((preset) => (
                      <MenuItem key={preset} value={preset}>
                        {preset}
                      </MenuItem>
                    ))}
                  </TextField>

                  <TextField
                    size="small"
                    label={
                      locale === 'vi' ? 'Chất lượng âm thanh (kbps)' : 'Audio bitrate (kbps)'
                    }
                    type="number"
                    value={numericText('videoAudioBitrateKbps')}
                    onChange={(e) => setNumericField('videoAudioBitrateKbps', e.target.value)}
                    error={invalidAudioBitrate}
                    helperText={
                      locale === 'vi' ? '64–320 kbps (mặc định 128 kbps)' : '64–320 kbps (default 128 kbps)'
                    }
                    slotProps={{ htmlInput: { min: 64, max: 320, step: 16 } }}
                  />
                </Box>
              </AccordionDetails>
            </Accordion>

            <Divider />

            <Stack
              direction="row"
              spacing={1.25}
              useFlexGap
              sx={{
                px: { xs: 2, sm: 3 },
                py: 2,
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                bgcolor: 'background.default',
              }}
            >
              <Button
                type="button"
                variant="text"
                color="inherit"
                disabled={updateMutation.isPending}
                onClick={handleResetDefaults}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                {locale === 'vi' ? 'Nạp mặc định Full HD' : 'Restore Full HD defaults'}
              </Button>
              <Stack direction="row" spacing={1.25}>
                {isDirty && (
                  <Button
                    type="button"
                    variant="outlined"
                    color="inherit"
                    disabled={updateMutation.isPending}
                    onClick={handleDiscardChanges}
                  >
                    {t('Discard changes')}
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  disabled={updateMutation.isPending}
                  sx={{ px: 3 }}
                >
                  {updateMutation.isPending
                    ? locale === 'vi'
                      ? 'Đang lưu…'
                      : 'Saving…'
                    : locale === 'vi'
                      ? 'Lưu cấu hình'
                      : 'Save settings'}
                </Button>
              </Stack>
            </Stack>
          </Box>
        </Stack>
      </QueryState>

      <UnsavedSettingsGuard isDirty={isDirty} />

      <ConfirmDialog
        open={Boolean(pendingPayload)}
        title={locale === 'vi' ? 'Cập nhật cấu hình media?' : 'Update media optimization settings?'}
        message={
          locale === 'vi'
            ? 'Thông số mới sẽ áp dụng cho ảnh và video tải lên sau khi lưu.'
            : 'Updated sizing and encoding limits will apply to newly uploaded photos and videos.'
        }
        confirmLabel={t('Confirm save')}
        cancelLabel={t('Cancel')}
        loading={updateMutation.isPending}
        onCancel={() => setPendingPayload(null)}
        onConfirm={() => void handleConfirmSave()}
      />
    </Box>
  );
}
