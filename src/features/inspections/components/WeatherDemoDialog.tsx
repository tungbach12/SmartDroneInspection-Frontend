import CloseRounded from '@mui/icons-material/CloseRounded';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Slider,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  DEFAULT_DEMO_WEATHER_OVERRIDE,
  defaultCloudCoverForWmo,
  DEMO_WEATHER_CONDITIONS,
  DEMO_WEATHER_PRESETS,
  evaluateDemoWeather,
  type DemoSceneTimeOfDay,
  type DemoWeatherOverride,
  type DemoWeatherPresetId,
} from '@/app/theme/demoWeather';
import { useCustomTheme } from '@/app/theme/CustomThemeContext';
import { useLocale } from '@/shared/i18n/LocaleProvider';

interface WeatherDemoDialogProps {
  open: boolean;
  onClose: () => void;
  droneMaxWindMps?: number | null;
}

const SLIDER_FIELDS: ReadonlyArray<{
  key: keyof Omit<DemoWeatherOverride, 'enabled' | 'wmoWeatherCode' | 'sceneTimeOfDay'>;
  labelEn: string;
  labelVi: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'windSpeedMs', labelEn: 'Wind speed', labelVi: 'Gió duy trì', unit: 'm/s', min: 0, max: 25, step: 0.5 },
  { key: 'windGustsMs', labelEn: 'Wind gusts', labelVi: 'Gió giật', unit: 'm/s', min: 0, max: 35, step: 0.5 },
  { key: 'precipitationMm', labelEn: 'Rain', labelVi: 'Lượng mưa', unit: 'mm', min: 0, max: 20, step: 0.1 },
  { key: 'visibilityKm', labelEn: 'Visibility', labelVi: 'Tầm nhìn', unit: 'km', min: 0.2, max: 20, step: 0.2 },
  { key: 'temperatureC', labelEn: 'Temperature', labelVi: 'Nhiệt độ', unit: '°C', min: -15, max: 50, step: 1 },
  { key: 'humidityPercent', labelEn: 'Humidity', labelVi: 'Độ ẩm', unit: '%', min: 15, max: 100, step: 1 },
  { key: 'cloudCoverPercent', labelEn: 'Cloud cover', labelVi: 'Mật độ mây', unit: '%', min: 0, max: 100, step: 5 },
];

export function WeatherDemoDialog({
  open,
  onClose,
  droneMaxWindMps,
}: WeatherDemoDialogProps) {
  const { locale } = useLocale();
  const isVi = locale === 'vi';
  const {
    preferences: { demoWeather },
    setDemoWeather,
  } = useCustomTheme();

  const maxWindLimit = droneMaxWindMps && droneMaxWindMps > 0 ? droneMaxWindMps : 12;
  const evaluation = evaluateDemoWeather(demoWeather, maxWindLimit);
  const activePreset: DemoWeatherPresetId = !demoWeather.enabled ? 'live' : evaluation.verdict;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="weather-demo-dialog-title"
    >
      <DialogTitle
        id="weather-demo-dialog-title"
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, pb: 1 }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Typography component="span" sx={{ fontWeight: 700, fontSize: '1.0625rem' }}>
            {isVi ? 'Giả lập thời tiết bay (Demo)' : 'Demo Weather Simulator'}
          </Typography>
          <Chip
            size="small"
            data-testid="demo-weather-status-chip"
            color={
              !demoWeather.enabled
                ? 'default'
                : evaluation.verdict === 'UNSAFE'
                  ? 'error'
                  : evaluation.verdict === 'CAUTION'
                    ? 'warning'
                    : 'success'
            }
            label={
              !demoWeather.enabled
                ? isVi
                  ? 'Live API'
                  : 'Live API'
                : `${evaluation.verdict} (≤${maxWindLimit} m/s)`
            }
            sx={{ fontWeight: 700, height: 22 }}
          />
        </Stack>
        <IconButton
          size="small"
          onClick={onClose}
          aria-label={isVi ? 'Đóng giả lập thời tiết' : 'Close weather simulator'}
        >
          <CloseRounded fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="caption" color="text.secondary">
            {isVi
              ? 'Ghi đè tạm thời dữ liệu Open-Meteo trên trình duyệt để demo nhanh trạng thái Safe / Caution / Unsafe.'
              : 'Temporarily override live Open-Meteo values in the browser to demonstrate Safe / Caution / Unsafe thresholds.'}
          </Typography>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={activePreset}
            onChange={(_e, preset: DemoWeatherPresetId | null) => {
              if (!preset) return;
              if (preset === 'live') {
                setDemoWeather({ ...DEFAULT_DEMO_WEATHER_OVERRIDE, enabled: false });
                return;
              }
              setDemoWeather({ ...DEMO_WEATHER_PRESETS[preset] });
            }}
            aria-label={isVi ? 'Chế độ thời tiết demo' : 'Demo weather preset'}
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 0.75,
              '& .MuiToggleButtonGroup-grouped': {
                borderRadius: '8px !important',
                border: '1px solid var(--mui-palette-divider) !important',
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.75rem',
                px: 1.25,
                py: 0.625,
              },
              '& .MuiToggleButton-root.Mui-selected': {
                borderColor: 'var(--mui-palette-primary-main) !important',
              },
            }}
          >
            <ToggleButton value="live" data-testid="demo-weather-preset-live">
              {isVi ? 'Thực tế (Live)' : 'Live API'}
            </ToggleButton>
            <ToggleButton value="SAFE" data-testid="demo-weather-preset-safe">
              {isVi ? 'Đạt chuẩn (Safe)' : 'Safe'}
            </ToggleButton>
            <ToggleButton value="CAUTION" data-testid="demo-weather-preset-caution">
              {isVi ? 'Cần lưu ý (Caution)' : 'Caution'}
            </ToggleButton>
            <ToggleButton value="UNSAFE" data-testid="demo-weather-preset-unsafe">
              {isVi ? 'Không an toàn (Unsafe)' : 'Unsafe'}
            </ToggleButton>
          </ToggleButtonGroup>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.25}
            sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
          >
            <TextField
              select
              size="small"
              sx={{ flex: 1 }}
              label={isVi ? 'Hiện tượng thời tiết (WMO)' : 'Weather condition (WMO)'}
              value={demoWeather.wmoWeatherCode}
              onChange={(event) => {
                const code = Number(event.target.value);
                setDemoWeather((prev) => ({
                  ...prev,
                  enabled: true,
                  wmoWeatherCode: code,
                  cloudCoverPercent: defaultCloudCoverForWmo(code),
                }));
              }}
              slotProps={{
                select: {
                  inputProps: { 'data-testid': 'demo-weather-condition-select' },
                },
              }}
            >
              {DEMO_WEATHER_CONDITIONS.map((opt) => (
                <MenuItem key={opt.code} value={opt.code}>
                  {isVi ? `${opt.labelVi} (${opt.labelEn})` : opt.labelEn}
                </MenuItem>
              ))}
            </TextField>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', fontWeight: 600, mb: 0.375 }}
              >
                {isVi ? 'Khung cảnh ánh sáng' : 'Atmosphere light'}
              </Typography>
              <ToggleButtonGroup
                size="small"
                exclusive
                value={demoWeather.sceneTimeOfDay}
                onChange={(_e, val: DemoSceneTimeOfDay | null) => {
                  if (!val) return;
                  setDemoWeather((prev) => ({
                    ...prev,
                    enabled: true,
                    sceneTimeOfDay: val,
                  }));
                }}
                aria-label={isVi ? 'Khung cảnh ánh sáng' : 'Atmosphere light'}
                sx={{
                  flexWrap: 'wrap',
                  '& .MuiToggleButton-root': {
                    textTransform: 'none',
                    fontWeight: 600,
                    fontSize: '0.72rem',
                    px: 0.9,
                    py: 0.45,
                  },
                }}
              >
                <ToggleButton value="auto">{isVi ? 'Tự động' : 'Auto'}</ToggleButton>
                <ToggleButton value="dawn">{isVi ? 'Bình minh' : 'Dawn'}</ToggleButton>
                <ToggleButton value="day">{isVi ? 'Ngày' : 'Day'}</ToggleButton>
                <ToggleButton value="sunset">{isVi ? 'Hoàng hôn' : 'Sunset'}</ToggleButton>
                <ToggleButton value="night">{isVi ? 'Đêm' : 'Night'}</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Stack>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
              gap: 1.5,
            }}
          >
            {SLIDER_FIELDS.map((field) => {
              const label = isVi ? field.labelVi : field.labelEn;
              return (
                <Box key={field.key}>
                  <Stack
                    direction="row"
                    sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.25 }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      {label}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                    >
                      {demoWeather[field.key]} {field.unit}
                    </Typography>
                  </Stack>
                  <Slider
                    size="small"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={demoWeather[field.key]}
                    aria-label={label}
                    onChange={(_event, val) => {
                      const nextVal = Array.isArray(val) ? (val[0] ?? 0) : val;
                      setDemoWeather((prev) => ({
                        ...prev,
                        enabled: true,
                        [field.key]: nextVal,
                      }));
                    }}
                  />
                </Box>
              );
            })}
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ justifyContent: 'space-between', px: 3 }}>
        <Button
          size="small"
          color="inherit"
          disabled={!demoWeather.enabled}
          onClick={() => setDemoWeather({ ...DEFAULT_DEMO_WEATHER_OVERRIDE, enabled: false })}
          data-testid="demo-weather-reset-live"
        >
          {isVi ? 'Khôi phục Live API' : 'Reset to Live API'}
        </Button>
        <Button size="small" variant="contained" onClick={onClose}>
          {isVi ? 'Xong' : 'Done'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
