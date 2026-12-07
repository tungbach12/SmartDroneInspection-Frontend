import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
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

function isIntInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

interface PlatformMediaSettingsPageProps {
  embedded?: boolean;
}

export default function PlatformMediaSettingsPage({
  embedded = false,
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

  const [draft, setDraft] = useState<Partial<UpdatePlatformMediaSettingsPayload>>({});
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const serverData = settingsQuery.data;
  const effective: UpdatePlatformMediaSettingsPayload = {
    imageCompressionEnabled:
      draft.imageCompressionEnabled ??
      serverData?.imageCompressionEnabled ??
      DEFAULT_FORM_VALUES.imageCompressionEnabled,
    imageMaxLongEdge:
      draft.imageMaxLongEdge ?? serverData?.imageMaxLongEdge ?? DEFAULT_FORM_VALUES.imageMaxLongEdge,
    imageJpegQuality:
      draft.imageJpegQuality ?? serverData?.imageJpegQuality ?? DEFAULT_FORM_VALUES.imageJpegQuality,
    imageReencodeThresholdKb:
      draft.imageReencodeThresholdKb ??
      serverData?.imageReencodeThresholdKb ??
      DEFAULT_FORM_VALUES.imageReencodeThresholdKb,
    thumbnailLongEdge:
      draft.thumbnailLongEdge ?? serverData?.thumbnailLongEdge ?? DEFAULT_FORM_VALUES.thumbnailLongEdge,
    thumbnailJpegQuality:
      draft.thumbnailJpegQuality ??
      serverData?.thumbnailJpegQuality ??
      DEFAULT_FORM_VALUES.thumbnailJpegQuality,
    pdfImageMaxLongEdge:
      draft.pdfImageMaxLongEdge ??
      serverData?.pdfImageMaxLongEdge ??
      DEFAULT_FORM_VALUES.pdfImageMaxLongEdge,
    pdfImageJpegQuality:
      draft.pdfImageJpegQuality ??
      serverData?.pdfImageJpegQuality ??
      DEFAULT_FORM_VALUES.pdfImageJpegQuality,
    videoCompressionEnabled:
      draft.videoCompressionEnabled ??
      serverData?.videoCompressionEnabled ??
      DEFAULT_FORM_VALUES.videoCompressionEnabled,
    videoMaxWidth:
      draft.videoMaxWidth ?? serverData?.videoMaxWidth ?? DEFAULT_FORM_VALUES.videoMaxWidth,
    videoMaxHeight:
      draft.videoMaxHeight ?? serverData?.videoMaxHeight ?? DEFAULT_FORM_VALUES.videoMaxHeight,
    videoCrf: draft.videoCrf ?? serverData?.videoCrf ?? DEFAULT_FORM_VALUES.videoCrf,
    videoPreset: draft.videoPreset ?? serverData?.videoPreset ?? DEFAULT_FORM_VALUES.videoPreset,
    videoAudioBitrateKbps:
      draft.videoAudioBitrateKbps ??
      serverData?.videoAudioBitrateKbps ??
      DEFAULT_FORM_VALUES.videoAudioBitrateKbps,
  };

  const invalidImageMaxEdge = !isIntInRange(effective.imageMaxLongEdge, 720, 4096);
  const invalidImageQuality = !isIntInRange(effective.imageJpegQuality, 40, 95);
  const invalidThresholdKb = !isIntInRange(effective.imageReencodeThresholdKb, 50, 10240);
  const invalidThumbEdge = !isIntInRange(effective.thumbnailLongEdge, 160, 1080);
  const invalidThumbQuality = !isIntInRange(effective.thumbnailJpegQuality, 40, 95);
  const invalidPdfEdge = !isIntInRange(effective.pdfImageMaxLongEdge, 480, 1920);
  const invalidPdfQuality = !isIntInRange(effective.pdfImageJpegQuality, 40, 95);
  const invalidVideoWidth = !isIntInRange(effective.videoMaxWidth, 640, 3840);
  const invalidVideoHeight = !isIntInRange(effective.videoMaxHeight, 360, 2160);
  const invalidVideoCrf = !isIntInRange(effective.videoCrf, 18, 35);
  const invalidAudioBitrate = !isIntInRange(effective.videoAudioBitrateKbps, 64, 320);

  const hasInvalid =
    invalidImageMaxEdge ||
    invalidImageQuality ||
    invalidThresholdKb ||
    invalidThumbEdge ||
    invalidThumbQuality ||
    invalidPdfEdge ||
    invalidPdfQuality ||
    invalidVideoWidth ||
    invalidVideoHeight ||
    invalidVideoCrf ||
    invalidAudioBitrate;

  const setField = <K extends keyof UpdatePlatformMediaSettingsPayload>(
    key: K,
    value: UpdatePlatformMediaSettingsPayload[K],
  ) => {
    setSaveSuccess(false);
    setValidationError(null);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetDefaults = () => {
    setSaveSuccess(false);
    setValidationError(null);
    setDraft({ ...DEFAULT_FORM_VALUES });
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaveSuccess(false);
    setValidationError(null);

    if (hasInvalid) {
      setValidationError(
        locale === 'vi'
          ? 'Vui lòng kiểm tra lại các thông số nén ảnh và video nằm trong giới hạn hợp lệ.'
          : 'Please check that all image and video compression values are within their allowed ranges.',
      );
      return;
    }

    await updateMutation.mutateAsync(effective);
    setDraft({});
    setSaveSuccess(true);
  };

  return (
    <Box sx={embedded ? undefined : { width: '100%', maxWidth: 960, mx: 'auto' }}>
      {!embedded && (
        <PageHeader
          title={t('Media & Compression')}
          breadcrumbs={[
            { label: t('Governance'), to: '/admin/dashboard' },
            { label: t('Media & Compression') },
          ]}
        />
      )}

      <QueryState
        isLoading={settingsQuery.isLoading}
        error={settingsQuery.error}
        onRetry={() => void settingsQuery.refetch()}
      >
        <Stack spacing={2.5}>
          {saveSuccess && (
            <Alert severity="success" onClose={() => setSaveSuccess(false)}>
              {locale === 'vi'
                ? 'Đã lưu cấu hình nén ảnh và video thành công.'
                : 'Media compression settings updated successfully.'}
            </Alert>
          )}

          {validationError && (
            <Alert severity="error" onClose={() => setValidationError(null)}>
              {validationError}
            </Alert>
          )}

          <Paper
            variant="outlined"
            component="form"
            onSubmit={(e) => void handleSave(e)}
            sx={{ p: { xs: 2, sm: 3 }, borderRadius: '8px' }}
          >
            <Stack spacing={2.5}>
              <Box>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1}
                  sx={{
                    justifyContent: 'space-between',
                    alignItems: { xs: 'flex-start', sm: 'center' },
                  }}
                >
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {locale === 'vi'
                        ? 'Nén & chuẩn hóa hình ảnh (ImageIO)'
                        : 'Image compression & normalization (ImageIO)'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {locale === 'vi'
                        ? 'Áp dụng cho ảnh bằng chứng hiện trường, ảnh tài sản, ảnh cắt từ video và ảnh nhúng trong báo cáo PDF. Tự động chuyển WebP/TIFF sang JPEG/PNG.'
                        : 'Applies to field evidence photos, asset photos, video frame crops, and PDF report plates. Automatically converts WebP/TIFF to browser-safe JPEG/PNG.'}
                    </Typography>
                  </Box>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={effective.imageCompressionEnabled}
                        onChange={(e) => setField('imageCompressionEnabled', e.target.checked)}
                      />
                    }
                    label={
                      locale === 'vi' ? 'Bật nén ảnh' : 'Enable image compression'
                    }
                  />
                </Stack>

                <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.5, flexWrap: 'wrap' }}>
                  {IMAGE_RESOLUTION_PRESETS.map((preset) => (
                    <Chip
                      key={preset.value}
                      size="small"
                      label={locale === 'vi' ? preset.labelVi : preset.labelEn}
                      color={effective.imageMaxLongEdge === preset.value ? 'primary' : 'default'}
                      variant={effective.imageMaxLongEdge === preset.value ? 'filled' : 'outlined'}
                      onClick={() => setField('imageMaxLongEdge', preset.value)}
                    />
                  ))}
                </Stack>
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                  gap: 2,
                }}
              >
                <TextField
                  label={
                    locale === 'vi'
                      ? 'Cạnh dài tối đa ảnh chính (px)'
                      : 'Primary image max long edge (px)'
                  }
                  type="number"
                  value={effective.imageMaxLongEdge}
                  onChange={(e) => setField('imageMaxLongEdge', Number(e.target.value))}
                  error={invalidImageMaxEdge}
                  helperText={
                    locale === 'vi'
                      ? '720–4096 px (mặc định Full HD 1920 px)'
                      : '720–4096 px (Full HD 1920 px default)'
                  }
                  slotProps={{ htmlInput: { min: 720, max: 4096, step: 1 } }}
                />

                <TextField
                  label={
                    locale === 'vi'
                      ? 'Chất lượng JPEG ảnh chính (%)'
                      : 'Primary JPEG quality (%)'
                  }
                  type="number"
                  value={effective.imageJpegQuality}
                  onChange={(e) => setField('imageJpegQuality', Number(e.target.value))}
                  error={invalidImageQuality}
                  helperText={locale === 'vi' ? '40–95% (mặc định 85%)' : '40–95% (default 85%)'}
                  slotProps={{ htmlInput: { min: 40, max: 95, step: 1 } }}
                />

                <TextField
                  label={
                    locale === 'vi'
                      ? 'Ngưỡng dung lượng nén lại (KB)'
                      : 'Re-encode size threshold (KB)'
                  }
                  type="number"
                  value={effective.imageReencodeThresholdKb}
                  onChange={(e) => setField('imageReencodeThresholdKb', Number(e.target.value))}
                  error={invalidThresholdKb}
                  helperText={
                    locale === 'vi'
                      ? 'Nén ảnh ≤ Full HD nếu vượt ngưỡng (50–10240 KB)'
                      : 'Re-compress smaller-dimension files above threshold (50–10240 KB)'
                  }
                  slotProps={{ htmlInput: { min: 50, max: 10240, step: 1 } }}
                />

                <TextField
                  label={
                    locale === 'vi'
                      ? 'Cạnh dài thumbnail (px)'
                      : 'Thumbnail max long edge (px)'
                  }
                  type="number"
                  value={effective.thumbnailLongEdge}
                  onChange={(e) => setField('thumbnailLongEdge', Number(e.target.value))}
                  error={invalidThumbEdge}
                  helperText={
                    locale === 'vi' ? '160–1080 px (mặc định 480 px)' : '160–1080 px (default 480 px)'
                  }
                  slotProps={{ htmlInput: { min: 160, max: 1080, step: 1 } }}
                />

                <TextField
                  label={
                    locale === 'vi'
                      ? 'Chất lượng JPEG thumbnail (%)'
                      : 'Thumbnail JPEG quality (%)'
                  }
                  type="number"
                  value={effective.thumbnailJpegQuality}
                  onChange={(e) => setField('thumbnailJpegQuality', Number(e.target.value))}
                  error={invalidThumbQuality}
                  helperText={locale === 'vi' ? '40–95% (mặc định 80%)' : '40–95% (default 80%)'}
                  slotProps={{ htmlInput: { min: 40, max: 95, step: 1 } }}
                />

                <TextField
                  label={
                    locale === 'vi'
                      ? 'Cạnh dài ảnh trong PDF (px)'
                      : 'PDF report image max edge (px)'
                  }
                  type="number"
                  value={effective.pdfImageMaxLongEdge}
                  onChange={(e) => setField('pdfImageMaxLongEdge', Number(e.target.value))}
                  error={invalidPdfEdge}
                  helperText={
                    locale === 'vi' ? '480–1920 px (mặc định 1024 px)' : '480–1920 px (default 1024 px)'
                  }
                  slotProps={{ htmlInput: { min: 480, max: 1920, step: 1 } }}
                />

                <TextField
                  label={
                    locale === 'vi'
                      ? 'Chất lượng JPEG trong PDF (%)'
                      : 'PDF report JPEG quality (%)'
                  }
                  type="number"
                  value={effective.pdfImageJpegQuality}
                  onChange={(e) => setField('pdfImageJpegQuality', Number(e.target.value))}
                  error={invalidPdfQuality}
                  helperText={locale === 'vi' ? '40–95% (mặc định 80%)' : '40–95% (default 80%)'}
                  slotProps={{ htmlInput: { min: 40, max: 95, step: 1 } }}
                />
              </Box>

              <Divider />

              <Box>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1}
                  sx={{
                    justifyContent: 'space-between',
                    alignItems: { xs: 'flex-start', sm: 'center' },
                  }}
                >
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {locale === 'vi'
                        ? 'Nén & chuyển mã video (FFmpeg H.264)'
                        : 'Video transcoding & compression (FFmpeg H.264)'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {locale === 'vi'
                        ? 'Chuyển video bay sang MP4 faststart (yuv420p + AAC). Khi tắt nén, hệ thống giữ nguyên stream gốc và chỉ đóng gói faststart + tạo ảnh poster.'
                        : 'Transcodes uploaded flight videos to faststart MP4 (yuv420p + AAC). When disabled, streams are remuxed without re-encoding while still generating a poster thumbnail.'}
                    </Typography>
                  </Box>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={effective.videoCompressionEnabled}
                        onChange={(e) => setField('videoCompressionEnabled', e.target.checked)}
                      />
                    }
                    label={
                      locale === 'vi' ? 'Bật nén video' : 'Enable video compression'
                    }
                  />
                </Stack>

                <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.5, flexWrap: 'wrap' }}>
                  {VIDEO_RESOLUTION_PRESETS.map((preset) => {
                    const active =
                      effective.videoMaxWidth === preset.width &&
                      effective.videoMaxHeight === preset.height;
                    return (
                      <Chip
                        key={preset.labelEn}
                        size="small"
                        label={locale === 'vi' ? preset.labelVi : preset.labelEn}
                        color={active ? 'primary' : 'default'}
                        variant={active ? 'filled' : 'outlined'}
                        onClick={() => {
                          setField('videoMaxWidth', preset.width);
                          setField('videoMaxHeight', preset.height);
                        }}
                      />
                    );
                  })}
                </Stack>
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                  gap: 2,
                }}
              >
                <TextField
                  label={
                    locale === 'vi' ? 'Chiều rộng video tối đa (px)' : 'Video max width (px)'
                  }
                  type="number"
                  value={effective.videoMaxWidth}
                  onChange={(e) => setField('videoMaxWidth', Number(e.target.value))}
                  error={invalidVideoWidth}
                  helperText={
                    locale === 'vi' ? '640–3840 px (mặc định 1920 px)' : '640–3840 px (default 1920 px)'
                  }
                  slotProps={{ htmlInput: { min: 640, max: 3840, step: 2 } }}
                />

                <TextField
                  label={
                    locale === 'vi' ? 'Chiều cao video tối đa (px)' : 'Video max height (px)'
                  }
                  type="number"
                  value={effective.videoMaxHeight}
                  onChange={(e) => setField('videoMaxHeight', Number(e.target.value))}
                  error={invalidVideoHeight}
                  helperText={
                    locale === 'vi' ? '360–2160 px (mặc định 1080 px)' : '360–2160 px (default 1080 px)'
                  }
                  slotProps={{ htmlInput: { min: 360, max: 2160, step: 2 } }}
                />

                <TextField
                  label={
                    locale === 'vi' ? 'Hệ số nén CRF (H.264)' : 'H.264 CRF quality factor'
                  }
                  type="number"
                  value={effective.videoCrf}
                  onChange={(e) => setField('videoCrf', Number(e.target.value))}
                  error={invalidVideoCrf}
                  helperText={
                    locale === 'vi'
                      ? '18–35 (thấp = nét hơn, cao = nhẹ hơn; mặc định 23)'
                      : '18–35 (lower = sharper, higher = smaller; default 23)'
                  }
                  slotProps={{ htmlInput: { min: 18, max: 35, step: 1 } }}
                />

                <TextField
                  select
                  label={locale === 'vi' ? 'FFmpeg encoding preset' : 'FFmpeg encoding preset'}
                  value={effective.videoPreset}
                  onChange={(e) => setField('videoPreset', e.target.value)}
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
                  label={
                    locale === 'vi' ? 'Bitrate âm thanh AAC (kbps)' : 'AAC audio bitrate (kbps)'
                  }
                  type="number"
                  value={effective.videoAudioBitrateKbps}
                  onChange={(e) => setField('videoAudioBitrateKbps', Number(e.target.value))}
                  error={invalidAudioBitrate}
                  helperText={
                    locale === 'vi' ? '64–320 kbps (mặc định 128 kbps)' : '64–320 kbps (default 128 kbps)'
                  }
                  slotProps={{ htmlInput: { min: 64, max: 320, step: 16 } }}
                />
              </Box>

              {serverData?.updatedAt && (
                <Typography variant="caption" color="text.secondary">
                  {locale === 'vi' ? 'Cập nhật gần nhất:' : 'Last updated:'}{' '}
                  {new Date(serverData.updatedAt).toLocaleString()}
                </Typography>
              )}

              <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={updateMutation.isPending || hasInvalid}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700, boxShadow: 'none' }}
                >
                  {updateMutation.isPending
                    ? locale === 'vi'
                      ? 'Đang lưu…'
                      : 'Saving…'
                    : locale === 'vi'
                      ? 'Lưu cấu hình'
                      : 'Save settings'}
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  disabled={updateMutation.isPending}
                  onClick={handleResetDefaults}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                >
                  {locale === 'vi' ? 'Khôi phục mặc định Full HD' : 'Reset to Full HD defaults'}
                </Button>
              </Stack>
            </Stack>
          </Paper>
        </Stack>
      </QueryState>
    </Box>
  );
}
