import { Alert, Snackbar } from '@mui/material';
import type { AlertColor } from '@mui/material';
import { create } from 'zustand';
import { useLocale } from '@/shared/i18n/LocaleProvider';

interface ToastState {
  open: boolean;
  message: string;
  severity: AlertColor;
  showToast: (message: string, severity?: AlertColor) => void;
  hideToast: () => void;
}

export const useToastStore = create<ToastState>((set) => ({
  open: false,
  message: '',
  severity: 'success',
  showToast: (message, severity = 'success') =>
    set({ open: true, message, severity }),
  hideToast: () => set({ open: false }),
}));

export function ToastHost() {
  const { open, message, severity, hideToast } = useToastStore();
  const { t } = useLocale();

  return (
    <Snackbar
      open={open}
      autoHideDuration={4_000}
      onClose={hideToast}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    >
      <Alert
        severity={severity}
        variant="filled"
        onClose={hideToast}
        sx={{ minWidth: 280 }}
      >
        {t(message)}
      </Alert>
    </Snackbar>
  );
}
