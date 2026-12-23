import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { StatusChip } from '@/shared/ui/StatusChip';
import { SettingsRow, UnsavedSettingsGuard } from '../components/AdminSettingsShared';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { contractQueryKeys } from '@/features/contracts/api/contractApi';
import {
  DEFAULT_BLOCK_EARLY_INSPECTION_START,
  DEFAULT_GEOFENCE_PROXIMITY_BUFFER_METERS,
  DEFAULT_PRE_FLIGHT_VALIDITY_HOURS,
  GEOCODING_BUFFER_QUERY_KEY,
  operationsSettingsApi,
} from '../api/operationsSettingsApi';

const MIN_TIMEOUT_HOURS = 1;
const MAX_TIMEOUT_HOURS = 720;
const MIN_LEAD_DAYS = 0;
const MAX_LEAD_DAYS = 365;
const DEFAULT_LEAD_DAYS = 20;
const MIN_API_TIMEOUT_SECONDS = 10;
const MAX_API_TIMEOUT_SECONDS = 600;
const DEFAULT_API_TIMEOUT_SECONDS = 120;
const MIN_GEOFENCE_BUFFER_METERS = 10;
const MAX_GEOFENCE_BUFFER_METERS = 5000;
const MIN_PRE_FLIGHT_HOURS = 0;
const MAX_PRE_FLIGHT_HOURS = 24;

interface PlatformOperationsSettingsPageProps {
  /** Rendered inside the Platform settings hub, which owns the page header. */
  embedded?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

export default function PlatformOperationsSettingsPage({
  embedded = false,
  onDirtyChange,
}: PlatformOperationsSettingsPageProps) {
  const { locale, t } = useLocale();
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ['admin', 'operations-settings'],
    queryFn: operationsSettingsApi.getSettings,
  });

  const updateMutation = useMutation({
    mutationFn: (payload: Parameters<typeof operationsSettingsApi.updateSettings>[0]) =>
      operationsSettingsApi.updateSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(['admin', 'operations-settings'], updated);
      void queryClient.invalidateQueries({ queryKey: contractQueryKeys.schedulingPolicy() });
      void queryClient.invalidateQueries({ queryKey: GEOCODING_BUFFER_QUERY_KEY });
    },
  });

  const [hoursInput, setHoursInput] = useState<string | null>(null);
  const [leadDaysInput, setLeadDaysInput] = useState<string | null>(null);
  const [apiTimeoutInput, setApiTimeoutInput] = useState<string | null>(null);
  const [geofenceBufferInput, setGeofenceBufferInput] = useState<string | null>(null);
  const [preFlightHoursInput, setPreFlightHoursInput] = useState<string | null>(null);
  const [blockEarlyStartInput, setBlockEarlyStartInput] = useState<boolean | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingPayload, setPendingPayload] = useState<
    Parameters<typeof operationsSettingsApi.updateSettings>[0] | null
  >(null);

  const savedHours =
    settingsQuery.data?.assignmentAcceptanceTimeoutHours != null
      ? String(settingsQuery.data.assignmentAcceptanceTimeoutHours)
      : '24';
  const savedLeadDays =
    settingsQuery.data?.serviceRequestLeadDays != null
      ? String(settingsQuery.data.serviceRequestLeadDays)
      : String(DEFAULT_LEAD_DAYS);
  const savedApiTimeout =
    settingsQuery.data?.apiRequestTimeoutSeconds != null
      ? String(settingsQuery.data.apiRequestTimeoutSeconds)
      : String(DEFAULT_API_TIMEOUT_SECONDS);
  const savedGeofenceBuffer =
    settingsQuery.data?.geofenceProximityBufferMeters != null
      ? String(settingsQuery.data.geofenceProximityBufferMeters)
      : String(DEFAULT_GEOFENCE_PROXIMITY_BUFFER_METERS);
  const savedPreFlightHours =
    settingsQuery.data?.preFlightValidityHours != null
      ? String(settingsQuery.data.preFlightValidityHours)
      : String(DEFAULT_PRE_FLIGHT_VALIDITY_HOURS);
  const savedBlockEarlyStart =
    typeof settingsQuery.data?.blockEarlyInspectionStart === 'boolean'
      ? settingsQuery.data.blockEarlyInspectionStart
      : DEFAULT_BLOCK_EARLY_INSPECTION_START;

  const effectiveValue = hoursInput !== null ? hoursInput : savedHours;
  const effectiveLeadDaysValue = leadDaysInput !== null ? leadDaysInput : savedLeadDays;
  const effectiveApiTimeoutValue = apiTimeoutInput !== null ? apiTimeoutInput : savedApiTimeout;
  const effectiveGeofenceBufferValue =
    geofenceBufferInput !== null ? geofenceBufferInput : savedGeofenceBuffer;
  const effectivePreFlightHoursValue =
    preFlightHoursInput !== null ? preFlightHoursInput : savedPreFlightHours;
  const effectiveBlockEarlyStart =
    blockEarlyStartInput !== null ? blockEarlyStartInput : savedBlockEarlyStart;

  const isDirty = Boolean(
    effectiveValue !== savedHours ||
      effectiveLeadDaysValue !== savedLeadDays ||
      effectiveApiTimeoutValue !== savedApiTimeout ||
      effectiveGeofenceBufferValue !== savedGeofenceBuffer ||
      effectivePreFlightHoursValue !== savedPreFlightHours ||
      effectiveBlockEarlyStart !== savedBlockEarlyStart,
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const discardChanges = () => {
    setHoursInput(null);
    setLeadDaysInput(null);
    setApiTimeoutInput(null);
    setGeofenceBufferInput(null);
    setPreFlightHoursInput(null);
    setBlockEarlyStartInput(null);
    setValidationError(null);
  };

  const parsedHours = Number(effectiveValue);
  const isHoursInvalid =
    effectiveValue.trim() !== '' &&
    (!Number.isInteger(parsedHours) ||
      parsedHours < MIN_TIMEOUT_HOURS ||
      parsedHours > MAX_TIMEOUT_HOURS);

  const parsedLeadDays = Number(effectiveLeadDaysValue);
  const isLeadDaysInvalid =
    effectiveLeadDaysValue.trim() !== '' &&
    (!Number.isInteger(parsedLeadDays) ||
      parsedLeadDays < MIN_LEAD_DAYS ||
      parsedLeadDays > MAX_LEAD_DAYS);

  const parsedApiTimeout = Number(effectiveApiTimeoutValue);
  const isApiTimeoutInvalid =
    effectiveApiTimeoutValue.trim() !== '' &&
    (!Number.isInteger(parsedApiTimeout) ||
      parsedApiTimeout < MIN_API_TIMEOUT_SECONDS ||
      parsedApiTimeout > MAX_API_TIMEOUT_SECONDS);

  const parsedGeofenceBuffer = Number(effectiveGeofenceBufferValue);
  const isGeofenceBufferInvalid =
    effectiveGeofenceBufferValue.trim() !== '' &&
    (!Number.isInteger(parsedGeofenceBuffer) ||
      parsedGeofenceBuffer < MIN_GEOFENCE_BUFFER_METERS ||
      parsedGeofenceBuffer > MAX_GEOFENCE_BUFFER_METERS);

  const parsedPreFlightHours = Number(effectivePreFlightHoursValue);
  const isPreFlightHoursInvalid =
    effectivePreFlightHoursValue.trim() !== '' &&
    (!Number.isInteger(parsedPreFlightHours) ||
      parsedPreFlightHours < MIN_PRE_FLIGHT_HOURS ||
      parsedPreFlightHours > MAX_PRE_FLIGHT_HOURS);

  const isInvalid =
    isHoursInvalid ||
    isLeadDaysInvalid ||
    isApiTimeoutInvalid ||
    isGeofenceBufferInvalid ||
    isPreFlightHoursInvalid;

  const handleSaveRequest = (event: FormEvent) => {
    event.preventDefault();
    setSaveSuccess(false);
    setValidationError(null);

    if (
      effectiveValue.trim() === '' ||
      !Number.isInteger(parsedHours) ||
      parsedHours < MIN_TIMEOUT_HOURS ||
      parsedHours > MAX_TIMEOUT_HOURS
    ) {
      setValidationError(
        locale === 'vi'
          ? `Thời hạn xác nhận phân công phải là số nguyên từ ${MIN_TIMEOUT_HOURS} đến ${MAX_TIMEOUT_HOURS} giờ.`
          : `Assignment acceptance timeout must be a whole number between ${MIN_TIMEOUT_HOURS} and ${MAX_TIMEOUT_HOURS} hours.`,
      );
      return;
    }

    if (
      effectiveLeadDaysValue.trim() === '' ||
      !Number.isInteger(parsedLeadDays) ||
      parsedLeadDays < MIN_LEAD_DAYS ||
      parsedLeadDays > MAX_LEAD_DAYS
    ) {
      setValidationError(
        locale === 'vi'
          ? `Số ngày đặt lịch trước tối thiểu phải là số nguyên từ ${MIN_LEAD_DAYS} đến ${MAX_LEAD_DAYS} ngày.`
          : `Minimum service request lead time must be a whole number between ${MIN_LEAD_DAYS} and ${MAX_LEAD_DAYS} days.`,
      );
      return;
    }

    if (
      effectiveApiTimeoutValue.trim() === '' ||
      !Number.isInteger(parsedApiTimeout) ||
      parsedApiTimeout < MIN_API_TIMEOUT_SECONDS ||
      parsedApiTimeout > MAX_API_TIMEOUT_SECONDS
    ) {
      setValidationError(
        locale === 'vi'
          ? `Thời gian chờ phản hồi API phải là số nguyên từ ${MIN_API_TIMEOUT_SECONDS} đến ${MAX_API_TIMEOUT_SECONDS} giây.`
          : `API request timeout must be a whole number between ${MIN_API_TIMEOUT_SECONDS} and ${MAX_API_TIMEOUT_SECONDS} seconds.`,
      );
      return;
    }

    if (
      effectiveGeofenceBufferValue.trim() === '' ||
      !Number.isInteger(parsedGeofenceBuffer) ||
      parsedGeofenceBuffer < MIN_GEOFENCE_BUFFER_METERS ||
      parsedGeofenceBuffer > MAX_GEOFENCE_BUFFER_METERS
    ) {
      setValidationError(
        locale === 'vi'
          ? `Ngưỡng cảnh báo vùng cấm bay phải là số nguyên từ ${MIN_GEOFENCE_BUFFER_METERS} đến ${MAX_GEOFENCE_BUFFER_METERS} mét.`
          : `No-fly zone proximity threshold must be a whole number between ${MIN_GEOFENCE_BUFFER_METERS} and ${MAX_GEOFENCE_BUFFER_METERS} meters.`,
      );
      return;
    }

    if (
      effectivePreFlightHoursValue.trim() === '' ||
      !Number.isInteger(parsedPreFlightHours) ||
      parsedPreFlightHours < MIN_PRE_FLIGHT_HOURS ||
      parsedPreFlightHours > MAX_PRE_FLIGHT_HOURS
    ) {
      setValidationError(
        locale === 'vi'
          ? `Thời hạn hiệu lực Pre-flight phải là số nguyên từ ${MIN_PRE_FLIGHT_HOURS} đến ${MAX_PRE_FLIGHT_HOURS} giờ.`
          : `Pre-flight validity window must be a whole number between ${MIN_PRE_FLIGHT_HOURS} and ${MAX_PRE_FLIGHT_HOURS} hours.`,
      );
      return;
    }

    setPendingPayload({
      assignmentAcceptanceTimeoutHours: parsedHours,
      serviceRequestLeadDays: parsedLeadDays,
      apiRequestTimeoutSeconds: parsedApiTimeout,
      geofenceProximityBufferMeters: parsedGeofenceBuffer,
      preFlightValidityHours: parsedPreFlightHours,
      blockEarlyInspectionStart: effectiveBlockEarlyStart,
    });
  };

  const handleConfirmSave = async () => {
    if (!pendingPayload) return;
    await updateMutation.mutateAsync(pendingPayload);
    setHoursInput(null);
    setLeadDaysInput(null);
    setApiTimeoutInput(null);
    setGeofenceBufferInput(null);
    setPreFlightHoursInput(null);
    setBlockEarlyStartInput(null);
    setPendingPayload(null);
    setSaveSuccess(true);
  };

  return (
    <Box sx={embedded ? undefined : { width: '100%', maxWidth: 1200, mx: 'auto' }}>
      {!embedded && (
        <PageHeader
          title={t('Operations settings')}
          breadcrumbs={[
            { label: t('Dashboard'), to: '/admin/dashboard' },
            { label: t('Operations settings') },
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
                ? 'Đã lưu cấu hình điều phối thành công.'
                : 'Operations settings updated successfully.'}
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
            onSubmit={handleSaveRequest}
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
                  {locale === 'vi' ? 'Chính sách Điều phối & An toàn bay' : 'Dispatch & Flight Safety Policy'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {settingsQuery.data?.updatedAt
                    ? `${locale === 'vi' ? 'Cập nhật gần nhất:' : 'Last updated:'} ${new Date(settingsQuery.data.updatedAt).toLocaleString()}`
                    : locale === 'vi'
                      ? 'Áp dụng cho phân công và phiên bay mới.'
                      : 'Applies to new assignments, schedules, and field sorties.'}
                </Typography>
              </Box>
              {isDirty && <StatusChip status="pending" label={t('Unsaved changes')} />}
            </Box>

            <SettingsRow
              title={
                locale === 'vi'
                  ? 'Thời hạn xác nhận phân công'
                  : 'Assignment acceptance window'
              }
              description={
                locale === 'vi'
                  ? 'Tự động hủy phân công và báo lại cho Manager nếu Inspector không xác nhận kịp thời hạn.'
                  : 'Auto-cancels an assignment and notifies the Manager if the Inspector does not accept in time.'
              }
            >
              <TextField
                label={
                  locale === 'vi'
                    ? 'Thời hạn xác nhận (giờ)'
                    : 'Assignment acceptance timeout (hours)'
                }
                type="number"
                size="small"
                fullWidth
                value={effectiveValue}
                onChange={(e) => setHoursInput(e.target.value)}
                error={isHoursInvalid}
                helperText={
                  locale === 'vi'
                    ? `Giá trị hợp lệ: ${MIN_TIMEOUT_HOURS}–${MAX_TIMEOUT_HOURS} giờ (mặc định 24 giờ).`
                    : `Allowed range: ${MIN_TIMEOUT_HOURS}–${MAX_TIMEOUT_HOURS} hours (default 24 hours).`
                }
                slotProps={{
                  htmlInput: {
                    min: MIN_TIMEOUT_HOURS,
                    max: MAX_TIMEOUT_HOURS,
                    step: 1,
                  },
                }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={
                locale === 'vi'
                  ? 'Thời gian đặt lịch trước tối thiểu'
                  : 'Service request scheduling lead time'
              }
              description={
                locale === 'vi'
                  ? 'Số ngày tối thiểu tính từ hôm nay cho ngày kiểm định đầu tiên khi Customer tạo yêu cầu.'
                  : 'Minimum days from today before a Customer’s first requested inspection date.'
              }
            >
              <TextField
                label={
                  locale === 'vi'
                    ? 'Số ngày đặt trước tối thiểu (ngày)'
                    : 'Minimum scheduling lead time (days)'
                }
                type="number"
                size="small"
                fullWidth
                value={effectiveLeadDaysValue}
                onChange={(e) => setLeadDaysInput(e.target.value)}
                error={isLeadDaysInvalid}
                helperText={
                  locale === 'vi'
                    ? `Giá trị hợp lệ: ${MIN_LEAD_DAYS}–${MAX_LEAD_DAYS} ngày (mặc định ${DEFAULT_LEAD_DAYS} ngày).`
                    : `Allowed range: ${MIN_LEAD_DAYS}–${MAX_LEAD_DAYS} days (default ${DEFAULT_LEAD_DAYS} days).`
                }
                slotProps={{
                  htmlInput: {
                    min: MIN_LEAD_DAYS,
                    max: MAX_LEAD_DAYS,
                    step: 1,
                  },
                }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={
                locale === 'vi'
                  ? 'Thời gian chờ phản hồi API'
                  : 'API request timeout'
              }
              description={
                locale === 'vi'
                  ? 'Thời gian tối đa trình duyệt chờ phản hồi API (bao gồm phân tích ảnh và soạn nháp AI) trước khi báo quá thời gian.'
                  : 'Maximum time the web client waits for API responses (including AI analysis and drafting requests) before timing out.'
              }
            >
              <TextField
                label={
                  locale === 'vi'
                    ? 'Thời gian chờ API (giây)'
                    : 'API request timeout (seconds)'
                }
                type="number"
                size="small"
                fullWidth
                value={effectiveApiTimeoutValue}
                onChange={(e) => setApiTimeoutInput(e.target.value)}
                error={isApiTimeoutInvalid}
                helperText={
                  locale === 'vi'
                    ? `Giá trị hợp lệ: ${MIN_API_TIMEOUT_SECONDS}–${MAX_API_TIMEOUT_SECONDS} giây (mặc định ${DEFAULT_API_TIMEOUT_SECONDS} giây).`
                    : `Allowed range: ${MIN_API_TIMEOUT_SECONDS}–${MAX_API_TIMEOUT_SECONDS} seconds (default ${DEFAULT_API_TIMEOUT_SECONDS} seconds).`
                }
                slotProps={{
                  htmlInput: {
                    min: MIN_API_TIMEOUT_SECONDS,
                    max: MAX_API_TIMEOUT_SECONDS,
                    step: 1,
                  },
                }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={
                locale === 'vi'
                  ? 'Ngưỡng cảnh báo tiếp cận vùng cấm bay'
                  : 'No-fly zone proximity threshold'
              }
              description={
                locale === 'vi'
                  ? 'Khoảng cách bảo vệ tính bằng mét quanh các vùng cấm bay BQP (cambay.mod.gov.vn) để bật cảnh báo tức thì và vòng bảo vệ trên bản đồ telemetry Step 3.'
                  : 'Safety buffer in meters around official BQP no-fly zones before triggering real-time telemetry proximity alerts and map warning halos in Step 3.'
              }
            >
              <TextField
                label={
                  locale === 'vi'
                    ? 'Ngưỡng cảnh báo vùng cấm bay (mét)'
                    : 'No-fly zone proximity threshold (meters)'
                }
                type="number"
                size="small"
                fullWidth
                value={effectiveGeofenceBufferValue}
                onChange={(e) => setGeofenceBufferInput(e.target.value)}
                error={isGeofenceBufferInvalid}
                helperText={
                  locale === 'vi'
                    ? `Giá trị hợp lệ: ${MIN_GEOFENCE_BUFFER_METERS}–${MAX_GEOFENCE_BUFFER_METERS} mét (mặc định ${DEFAULT_GEOFENCE_PROXIMITY_BUFFER_METERS} m).`
                    : `Allowed range: ${MIN_GEOFENCE_BUFFER_METERS}–${MAX_GEOFENCE_BUFFER_METERS} meters (default ${DEFAULT_GEOFENCE_PROXIMITY_BUFFER_METERS} m).`
                }
                slotProps={{
                  htmlInput: {
                    min: MIN_GEOFENCE_BUFFER_METERS,
                    max: MAX_GEOFENCE_BUFFER_METERS,
                    step: 1,
                  },
                }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={
                locale === 'vi'
                  ? 'Thời hạn hiệu lực kiểm tra Pre-flight'
                  : 'Pre-flight check validity window'
              }
              description={
                locale === 'vi'
                  ? 'Số giờ tối đa cho phép thêm chuyến bay con liên tiếp (thay pin) trước khi yêu cầu kiểm tra nhanh lại thời tiết và thiết bị (đặt 0 để kiểm tra lại ở mọi chuyến bay mới).'
                  : 'Hours before adding another sortie (Flight #2+) prompts a quick weather & turnaround re-check (set 0 to require a quick check on every additional flight).'
              }
            >
              <TextField
                label={
                  locale === 'vi'
                    ? 'Thời hạn Pre-flight (giờ)'
                    : 'Pre-flight validity window (hours)'
                }
                type="number"
                size="small"
                fullWidth
                value={effectivePreFlightHoursValue}
                onChange={(e) => setPreFlightHoursInput(e.target.value)}
                error={isPreFlightHoursInvalid}
                helperText={
                  locale === 'vi'
                    ? `Giá trị hợp lệ: ${MIN_PRE_FLIGHT_HOURS}–${MAX_PRE_FLIGHT_HOURS} giờ (mặc định ${DEFAULT_PRE_FLIGHT_VALIDITY_HOURS} giờ).`
                    : `Allowed range: ${MIN_PRE_FLIGHT_HOURS}–${MAX_PRE_FLIGHT_HOURS} hours (default ${DEFAULT_PRE_FLIGHT_VALIDITY_HOURS} hours).`
                }
                slotProps={{
                  htmlInput: {
                    min: MIN_PRE_FLIGHT_HOURS,
                    max: MAX_PRE_FLIGHT_HOURS,
                    step: 1,
                  },
                }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={
                locale === 'vi'
                  ? 'Chặn bắt đầu phiên bay trước giờ hẹn'
                  : 'Block early field session start'
              }
              description={
                locale === 'vi'
                  ? 'Mặc định tắt (cho phép bắt đầu trước giờ hẹn). Khi bật, Inspector không thể bắt đầu phiên bay thường trước thời điểm đã lên lịch.'
                  : 'Disabled by default (allows starting ahead of schedule). When enabled, Inspectors cannot start a normal field session before the scheduled start time.'
              }
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={effectiveBlockEarlyStart}
                    onChange={(event) => setBlockEarlyStartInput(event.target.checked)}
                    slotProps={{
                      input: {
                        'aria-label':
                          locale === 'vi'
                            ? 'Chặn bắt đầu phiên bay trước giờ hẹn'
                            : 'Block early field session start',
                      },
                    }}
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {effectiveBlockEarlyStart
                      ? locale === 'vi'
                        ? 'Đang bật — chặn bắt đầu sớm'
                        : 'Enabled — block early start'
                      : locale === 'vi'
                        ? 'Đang tắt — cho phép bắt đầu sớm'
                        : 'Disabled — allow early start'}
                  </Typography>
                }
              />
            </SettingsRow>

            <Divider />

            <Stack
              direction="row"
              spacing={1.25}
              sx={{
                px: { xs: 2, sm: 3 },
                py: 2,
                justifyContent: 'flex-end',
                bgcolor: 'background.default',
              }}
            >
              {isDirty && (
                <Button
                  type="button"
                  variant="outlined"
                  color="inherit"
                  disabled={updateMutation.isPending}
                  onClick={discardChanges}
                >
                  {t('Reset')}
                </Button>
              )}
              <Button
                type="submit"
                variant="contained"
                disabled={updateMutation.isPending || isInvalid}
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
          </Box>
        </Stack>
      </QueryState>

      <UnsavedSettingsGuard isDirty={isDirty} />

      <ConfirmDialog
        open={Boolean(pendingPayload)}
        title={locale === 'vi' ? 'Cập nhật cấu hình điều phối?' : 'Update operations settings?'}
        message={
          locale === 'vi'
            ? 'Thay đổi này áp dụng cho các phân công, lịch hẹn và chuyến bay tạo mới trên toàn hệ thống.'
            : 'These policy updates take effect for newly dispatched assignments, requests, and field sorties.'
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
