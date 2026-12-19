import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  getDemoClockOffsetMs,
  getEffectiveNowMs,
  resetDemoClock,
  setDemoClockTargetDate,
  shiftDemoClockByMs,
  subscribeDemoClock,
} from '@/shared/utils/demoClock';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function toDateTimeLocalInput(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatOffsetLabel(offsetMs: number, isVi: boolean): string {
  if (offsetMs === 0) {
    return isVi ? 'Không lệch (giờ thực)' : 'No offset (live clock)';
  }
  const sign = offsetMs > 0 ? '+' : '-';
  const abs = Math.abs(offsetMs);
  const days = Math.floor(abs / DAY_MS);
  const hours = Math.floor((abs % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((abs % HOUR_MS) / 60_000);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${isVi ? ' ngày' : 'd'}`);
  if (hours > 0) parts.push(`${hours}${isVi ? ' giờ' : 'h'}`);
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}${isVi ? ' phút' : 'm'}`);
  return `${sign}${parts.join(' ')}`;
}

export function ProfileDemoClockTab() {
  const { locale } = useLocale();
  const isVi = locale === 'vi';
  const queryClient = useQueryClient();

  const [offsetMs, setOffsetMs] = useState(() => getDemoClockOffsetMs());
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [targetInput, setTargetInput] = useState(() => toDateTimeLocalInput(getEffectiveNowMs()));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const syncOffset = () => {
      const nextOffset = getDemoClockOffsetMs();
      setOffsetMs(nextOffset);
      setTargetInput(toDateTimeLocalInput(Date.now() + nextOffset));
    };
    const unsubscribe = subscribeDemoClock(syncOffset);
    const timerId = window.setInterval(() => setTickMs(Date.now()), 1000);
    return () => {
      unsubscribe();
      window.clearInterval(timerId);
    };
  }, []);

  const refreshClockQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['system', 'demo-clock'] });
    void queryClient.invalidateQueries({ queryKey: ['inspections'] });
    void queryClient.invalidateQueries({ queryKey: ['field-sessions'] });
  };

  const handleApplyTarget = () => {
    setError(null);
    const parsed = new Date(targetInput).getTime();
    if (!targetInput || Number.isNaN(parsed)) {
      setError(
        isVi
          ? 'Vui lòng chọn ngày giờ hợp lệ.'
          : 'Please choose a valid date and time.',
      );
      return;
    }
    setDemoClockTargetDate(parsed);
    refreshClockQueries();
    setFeedback(
      isVi
        ? `Đã cập nhật ngày giờ demo thành ${new Date(parsed).toLocaleString('vi-VN')}.`
        : `Demo clock updated to ${new Date(parsed).toLocaleString()}.`,
    );
  };

  const handleShift = (deltaMs: number, label: string) => {
    setError(null);
    shiftDemoClockByMs(deltaMs);
    refreshClockQueries();
    setFeedback(
      isVi
        ? `Đã dịch chuyển đồng hồ demo (${label}).`
        : `Shifted demo clock (${label}).`,
    );
  };

  const handleReset = () => {
    setError(null);
    resetDemoClock();
    refreshClockQueries();
    setFeedback(
      isVi
        ? 'Đã khôi phục về đồng hồ thực.'
        : 'Demo clock reset to live time.',
    );
  };

  const effectiveMs = tickMs + offsetMs;
  const active = offsetMs !== 0;

  const quickShifts = [
    { key: '-1d', deltaMs: -DAY_MS, label: isVi ? '-1 ngày' : '-1 day' },
    { key: '+1h', deltaMs: HOUR_MS, label: isVi ? '+1 giờ' : '+1 hour' },
    { key: '+1d', deltaMs: DAY_MS, label: isVi ? '+1 ngày' : '+1 day' },
    { key: '+3d', deltaMs: 3 * DAY_MS, label: isVi ? '+3 ngày' : '+3 days' },
    { key: '+7d', deltaMs: 7 * DAY_MS, label: isVi ? '+7 ngày' : '+7 days' },
  ];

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
        direction="row"
        spacing={1.5}
        sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', mb: 1.5 }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ScheduleRounded color={active ? 'warning' : 'action'} fontSize="small" />
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
            {isVi ? 'Giả lập ngày giờ (Demo)' : 'Demo Date'}
          </Typography>
        </Stack>
        <Chip
          size="small"
          data-testid="demo-clock-status-chip"
          color={active ? 'warning' : 'default'}
          variant="outlined"
          label={
            active
              ? isVi
                ? `Đang giả lập · ${formatOffsetLabel(offsetMs, true)}`
                : `Override active · ${formatOffsetLabel(offsetMs, false)}`
              : isVi
                ? 'Giờ thực'
                : 'Live clock'
          }
          sx={{ fontWeight: 600, borderRadius: '6px' }}
        />
      </Stack>

      <Alert severity={active ? 'warning' : 'info'} sx={{ mb: 2.5, borderRadius: '8px' }}>
        {isVi
          ? 'Ngày giờ giả lập áp dụng qua header X-Demo-Now cho các kiểm tra giấy phép bay, phiên bay và chuyến bay; không ảnh hưởng JWT, đăng nhập hay thanh toán.'
          : 'Overrides inspection, flight permit, session, and flight time checks via the X-Demo-Now header without affecting JWT, login, or payment expiry.'}
      </Alert>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        divider={<Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />}
        sx={{
          p: 2,
          mb: 2.5,
          borderRadius: '8px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'action.hover',
        }}
      >
        <Box sx={{ flex: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block' }}>
            {isVi ? 'Giờ hệ thống thực' : 'Real clock'}
          </Typography>
          <Typography variant="body1" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            {new Date(tickMs).toLocaleString(isVi ? 'vi-VN' : undefined)}
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block' }}>
            {isVi ? 'Giờ demo hiệu lực' : 'Effective demo time'}
          </Typography>
          <Typography
            variant="body1"
            data-testid="demo-clock-effective-time"
            color={active ? 'warning.main' : 'text.primary'}
            sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
          >
            {new Date(effectiveMs).toLocaleString(isVi ? 'vi-VN' : undefined)}
          </Typography>
        </Box>
      </Stack>

      <Stack spacing={2}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'flex-end' } }}>
          <TextField
            type="datetime-local"
            label={isVi ? 'Ngày giờ mục tiêu' : 'Target date & time'}
            value={targetInput}
            onChange={(event) => setTargetInput(event.target.value)}
            size="small"
            fullWidth
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { 'data-testid': 'demo-clock-target-input' },
            }}
          />
          <Button
            variant="contained"
            onClick={handleApplyTarget}
            data-testid="demo-clock-apply-button"
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', flexShrink: 0, minWidth: 112 }}
          >
            {isVi ? 'Áp dụng' : 'Apply'}
          </Button>
          <Button
            variant="outlined"
            color="inherit"
            disabled={!active}
            startIcon={<RestartAltRounded fontSize="small" />}
            onClick={handleReset}
            data-testid="demo-clock-reset-button"
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', flexShrink: 0 }}
          >
            {isVi ? 'Về giờ thực' : 'Reset to live'}
          </Button>
        </Stack>

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 1 }}>
            {isVi ? 'Dịch chuyển nhanh' : 'Quick adjust'}
          </Typography>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {quickShifts.map((item) => (
              <Button
                key={item.key}
                size="small"
                variant="outlined"
                onClick={() => handleShift(item.deltaMs, item.label)}
                data-testid={`demo-clock-shift-${item.key}`}
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
              >
                {item.label}
              </Button>
            ))}
          </Stack>
        </Box>

        {error && (
          <Alert severity="error" sx={{ borderRadius: '8px' }}>
            {error}
          </Alert>
        )}
        {feedback && !error && (
          <Alert severity="success" sx={{ borderRadius: '8px' }}>
            {feedback}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}
