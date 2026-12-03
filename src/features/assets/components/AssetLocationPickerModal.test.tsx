import { ThemeProvider } from '@mui/material/styles';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { AssetLocationPickerModal } from './AssetLocationPickerModal';

function renderPicker(initialLocale: 'en' | 'vi' = 'en') {
  window.localStorage.setItem('sdi-locale', initialLocale);
  return render(
    <LocaleProvider>
      <ThemeProvider theme={theme}>
        <AssetLocationPickerModal
          open
          onClose={vi.fn()}
          initialLatitude={10.7789}
          initialLongitude={106.7082}
          onApplyCoordinates={vi.fn()}
        />
      </ThemeProvider>
    </LocaleProvider>,
  );
}

describe('AssetLocationPickerModal localization', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('renders English labels by default', () => {
    renderPicker('en');

    expect(screen.getByText('Pick location on Google Maps')).toBeTruthy();
    expect(screen.getByPlaceholderText('Search address, building name, or paste a Google Maps link...')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'My GPS location' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirm this location' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(2);
    const firstTile = document.querySelector('img[src*="mt1.google.com"]') as HTMLImageElement | null;
    expect(firstTile?.getAttribute('src')).toContain('&hl=en&');
  });

  it('renders Vietnamese labels when locale is set to vi', () => {
    renderPicker('vi');

    expect(screen.getByText('Chọn vị trí trên Google Maps')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tìm kiếm' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Vị trí GPS của tôi' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xác nhận vị trí này' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Đóng' })).toHaveLength(2);
    const firstTile = document.querySelector('img[src*="mt1.google.com"]') as HTMLImageElement | null;
    expect(firstTile?.getAttribute('src')).toContain('&hl=vi&');
  });
});
