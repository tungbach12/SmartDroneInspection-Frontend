import { Alert } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppTheme } from '@/app/theme/theme';
import { LOCALE_STORAGE_KEY, LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { ToastHost, useToastStore } from './Toast';

describe('ToastHost & inset soft icon alerts', () => {
  beforeEach(() => {
    useToastStore.setState({ open: false, message: '', severity: 'success' });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders ToastHost with theme inset icon badge and closes on dismiss', () => {
    const theme = createAppTheme();
    render(
      <ThemeProvider theme={theme}>
        <ToastHost />
      </ThemeProvider>,
    );

    act(() => {
      useToastStore.getState().showToast('Telemetry saved successfully', 'success');
    });

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Telemetry saved successfully');
    expect(alert.querySelector('.MuiAlert-icon svg')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useToastStore.getState().open).toBe(false);
  });

  it('uses crisp thin-stroke icon mapping across all alert severities without left accent border', () => {
    const theme = createAppTheme();
    render(
      <ThemeProvider theme={theme}>
        <Alert severity="info">Connecting to drone</Alert>
        <Alert severity="warning">No signal</Alert>
        <Alert severity="error">No-Fly Zone</Alert>
        <Alert severity="success">Ready</Alert>
      </ThemeProvider>,
    );

    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(4);
    for (const el of alerts) {
      const iconSvg = el.querySelector('.MuiAlert-icon svg');
      expect(iconSvg).not.toBeNull();
      expect(iconSvg?.getAttribute('stroke')).toBe('currentColor');
    }

    const alertRootStyle = (theme.components?.MuiAlert?.styleOverrides?.root ?? {}) as Record<
      string,
      unknown
    >;
    expect(alertRootStyle.borderRadius).toBe(10);
    expect(alertRootStyle.borderLeft).toBeUndefined();
  });

  it('translates contract toast messages when locale is Vietnamese', () => {
    const theme = createAppTheme();
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'vi');
    try {
      render(
        <ThemeProvider theme={theme}>
          <LocaleProvider>
            <ToastHost />
          </LocaleProvider>
        </ThemeProvider>,
      );

      act(() => {
        useToastStore.getState().showToast('Inspection request submitted.', 'success');
      });

      expect(screen.getByRole('alert').textContent).toContain('Đã gửi yêu cầu kiểm định.');
    } finally {
      window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });
});
