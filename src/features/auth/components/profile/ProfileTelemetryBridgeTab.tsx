import DownloadRounded from '@mui/icons-material/DownloadRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { smartDroneHubApi } from '@/features/inspections/api/smartDroneHubApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export function ProfileTelemetryBridgeTab() {
  const { locale } = useLocale();
  const isVi = locale === 'vi';

  const bridgeStatus = useQuery({
    queryKey: ['smartdronehub', 'local-bridge', 'settings'],
    queryFn: () => smartDroneHubApi.probeLocalBridge(),
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const bridge = bridgeStatus.data ?? null;

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 3 },
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '10px',
        bgcolor: 'background.paper',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 1.5 }}
      >
        <Box>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
            {isVi ? 'Cầu nối Telemetry (Windows Tray Bridge)' : 'Flight Telemetry Bridge'}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {isVi
              ? 'Cài một lần trên Windows để stream MAVLink trực tiếp từ Mission Planner hoặc radio mặt đất về hệ thống — nhiều Inspector bay cùng lúc mà không cần mở cổng hay nhập IP.'
              : 'Install once on Windows to stream live MAVLink telemetry from Mission Planner or your ground radio — supports concurrent inspectors without port or IP setup.'}
          </Typography>
        </Box>

        <Button
          size="small"
          variant="outlined"
          color="inherit"
          startIcon={<RefreshRounded />}
          onClick={() => bridgeStatus.refetch()}
          disabled={bridgeStatus.isFetching}
          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, flexShrink: 0 }}
        >
          {isVi ? 'Kiểm tra lại' : 'Refresh status'}
        </Button>
      </Stack>

      <Box
        sx={{
          p: 2,
          borderRadius: '10px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'action.hover',
          mb: 2,
        }}
      >
        <Stack spacing={1.25}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip
              size="small"
              color={
                bridge?.installed
                  ? bridge.mavlinkConnected
                    ? 'success'
                    : 'warning'
                  : 'default'
              }
              variant={bridge?.installed ? 'filled' : 'outlined'}
              label={
                bridge?.installed
                  ? bridge.mavlinkConnected
                    ? `${isVi ? 'Cầu nối cục bộ sẵn sàng' : 'Local Bridge ready'} · ${bridge.mavlinkSource ?? 'MAVLink'}`
                    : isVi
                      ? 'Cầu nối đang chạy · Đang chờ Mission Planner / SITL'
                      : 'Local Bridge running · Waiting for Mission Planner / SITL'
                  : isVi
                    ? 'Chưa phát hiện cầu nối trên máy này'
                    : 'Local Bridge not running on this PC'
              }
              sx={{ fontWeight: 600 }}
            />
            {bridge?.version && (
              <Chip
                size="small"
                variant="outlined"
                label={`v${bridge.version}`}
                sx={{ fontWeight: 600 }}
              />
            )}
          </Stack>

          {bridge?.installed && bridge.mavlinkConnected && (
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
              {bridge.flightMode && (
                <Chip size="small" variant="outlined" label={`${isVi ? 'Chế độ' : 'Mode'}: ${bridge.flightMode}`} />
              )}
              {typeof bridge.batteryPercent === 'number' && (
                <Chip size="small" variant="outlined" label={`${isVi ? 'Pin' : 'Battery'}: ${bridge.batteryPercent}%`} />
              )}
              {typeof bridge.armed === 'boolean' && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${isVi ? 'Trạng thái' : 'Armed'}: ${bridge.armed ? (isVi ? 'Đã arm' : 'Yes') : isVi ? 'Chưa arm' : 'No'}`}
                />
              )}
            </Stack>
          )}

          <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', pt: 0.5 }}>
            <Button
              component="a"
              href="/downloads/SmartDroneHubBridge.exe"
              download="SmartDroneHubBridge.exe"
              variant="contained"
              size="medium"
              startIcon={<DownloadRounded />}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
            >
              {isVi ? 'Tải Bridge (.exe)' : 'Download Bridge (.exe)'}
            </Button>

            <Button
              variant="outlined"
              size="medium"
              startIcon={<OpenInNewRounded />}
              onClick={() => {
                smartDroneHubApi.launchBridgeDeepLink('smartdronehub://ping');
                void bridgeStatus.refetch();
              }}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
            >
              {isVi ? 'Mở cầu nối cục bộ' : 'Open Local Bridge'}
            </Button>
          </Stack>
        </Stack>
      </Box>

      <Divider sx={{ my: 2 }} />

      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
        {isVi ? 'Hướng dẫn sử dụng nhanh' : 'Quick setup steps'}
      </Typography>
      <Stack spacing={0.75} sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.secondary">
          {isVi
            ? '1. Tải và mở SmartDroneHubBridge.exe một lần trên Windows (ứng dụng sẽ chạy gọn ở khay hệ thống).'
            : '1. Download and run SmartDroneHubBridge.exe once on Windows (it stays ready in the System Tray).'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {isVi
            ? '2. Mở Mission Planner / GCS (hoặc gắn Telemetry Radio COM / UDP 14551) để phát MAVLink.'
            : '2. Connect your drone via Mission Planner / GCS (UDP 14551 or Telemetry Radio COM port).'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {isVi
            ? '3. Trong phiên bay của từng đợt kiểm định, bạn chỉ cần bấm Connect Flight Operations để tự động stream dữ liệu.'
            : '3. Inside an active inspection Field Operation step, simply click Connect Flight Operations.'}
        </Typography>
      </Stack>

      <Alert severity="info" sx={{ borderRadius: '8px' }}>
        {isVi
          ? 'Khi ứng dụng khay hệ thống đang bật, màn hình Flight Operation sẽ tự nhận cầu nối cục bộ ngay lập tức mà không cần thiết lập thêm.'
          : 'Once the Windows Tray Bridge is running, Flight Operation automatically pairs over secure WebSocket with zero extra configuration.'}
      </Alert>
    </Box>
  );
}
