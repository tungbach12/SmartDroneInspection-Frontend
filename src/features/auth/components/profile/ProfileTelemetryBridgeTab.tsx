import DownloadRounded from '@mui/icons-material/DownloadRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import {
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
              {bridge.signalState === 'DEGRADED' && (
                <Chip
                  size="small"
                  color="warning"
                  variant="filled"
                  label={isVi ? 'Tín hiệu yếu' : 'Weak signal'}
                />
              )}
              {bridge.flightMode && (
                <Chip size="small" variant="outlined" label={`${isVi ? 'Chế độ' : 'Mode'}: ${bridge.flightMode}`} />
              )}
              {typeof bridge.batteryPercent === 'number' && (
                <Chip size="small" variant="outlined" label={`${isVi ? 'Pin' : 'Battery'}: ${bridge.batteryPercent}%`} />
              )}
              {typeof bridge.gpsFixType === 'number' && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`GPS: ${bridge.gpsFixType >= 3 ? `${bridge.gpsFixType}D` : 'No 3D'}${typeof bridge.satellitesVisible === 'number' ? ` · ${bridge.satellitesVisible} sat` : ''}`}
                />
              )}
              {typeof bridge.armed === 'boolean' && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${isVi ? 'Trạng thái' : 'Armed'}: ${bridge.armed ? (isVi ? 'Đã arm' : 'Yes') : isVi ? 'Chưa arm' : 'No'}`}
                />
              )}
              {bridge.udpTarget && (
                <Chip size="small" variant="outlined" label={`UDP Target: ${bridge.udpTarget}`} />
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
          {!bridge?.installed && typeof window !== 'undefined' && window.location.protocol === 'https:' && (
            <Typography variant="caption" color="text.secondary">
              {isVi
                ? 'Trên trang HTTPS, trình duyệt chặn kiểm tra cổng 127.0.0.1:18551; bấm "Mở cầu nối cục bộ" để kiểm tra khay hệ thống hoặc kết nối trực tiếp ở Bước 3 qua liên kết smartdronehub://.'
                : 'On HTTPS origins, the browser blocks localhost checks on 127.0.0.1:18551; click "Open Local Bridge" to test the tray app or connect directly in Step 3 via the smartdronehub:// link.'}
            </Typography>
          )}
        </Stack>
      </Box>

      <Divider sx={{ my: 2 }} />

      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
        {isVi ? 'Thiết lập nhanh' : 'Quick setup'}
      </Typography>
      <Stack spacing={0.5} sx={{ mb: 1.5 }}>
        <Typography variant="body2" color="text.secondary">
          {isVi
            ? '1. Chạy SmartDroneHubBridge.exe trên Windows.'
            : '1. Run SmartDroneHubBridge.exe on Windows.'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {isVi
            ? '2. Chọn một trong hai cách nhận MAVLink: cắm USB/Mission Planner (UDP 14551) hoặc kết nối trực tiếp tay cầm RadioMaster GX12 / ELRS Wi-Fi TX Backpack qua UDP 14550 (cài IP mục tiêu ngay trong khay hệ thống mà không cần bật Mission Planner). Tránh chạy trùng container smartdronehub trên cùng cổng.'
            : '2. Choose one MAVLink source: USB/Mission Planner (UDP 14551) or direct RadioMaster GX12 / ELRS Wi-Fi TX Backpack telemetry over UDP 14550 (configure the target IP from the system tray menu without opening Mission Planner). Avoid binding a duplicate smartdronehub container on those ports.'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {isVi
            ? '3. Nhấn “Kiểm tra bridge cục bộ” bên trên để xác nhận bridge đang chạy (hỗ trợ gửi kèm log MAVLink chi tiết vào cuối báo cáo bay).'
            : '3. Click “Check local bridge” above to verify the bridge is running (also streams detailed MAVLink diagnostics into the bottom debug section of the flight report).'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {isVi
            ? '3. Mở phiên bay và bấm Connect Flight Operations.'
            : '3. Open Field Operation and click Connect Flight Operations.'}
        </Typography>
      </Stack>
    </Box>
  );
}
