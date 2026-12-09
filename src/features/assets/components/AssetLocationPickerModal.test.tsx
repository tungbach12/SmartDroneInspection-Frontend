import { ThemeProvider } from '@mui/material/styles';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { AssetLocationPickerModal, GoogleMapsLocationCard } from './AssetLocationPickerModal';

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

  it('supports polygon boundary drawing with area/perimeter metrics and confirm output', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const onApply = vi.fn();
    window.localStorage.setItem('sdi-locale', 'en');
    render(
      <LocaleProvider>
        <ThemeProvider theme={theme}>
          <AssetLocationPickerModal
            open
            onClose={vi.fn()}
            initialLatitude={10.5505}
            initialLongitude={106.8505}
            onApplyCoordinates={onApply}
          />
        </ThemeProvider>
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Polygon Boundary' }));
    expect(screen.getByText('0 pts')).toBeTruthy();

    const confirmBtn = screen.getByRole('button', { name: 'Confirm this location' }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const tileImg = document.querySelector('img[src*="mt1.google.com"]');
    const mapBox = tileImg?.parentElement as HTMLDivElement;
    expect(mapBox).toBeTruthy();

    Object.defineProperty(mapBox, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 700, height: 420, right: 700, bottom: 420 }),
    });

    const clicks = [
      { x: 250, y: 150 },
      { x: 420, y: 150 },
      { x: 420, y: 290 },
      { x: 250, y: 290 },
    ];
    for (const pt of clicks) {
      fireEvent.mouseDown(mapBox, { button: 0, clientX: pt.x, clientY: pt.y });
      fireEvent.mouseUp(mapBox, { button: 0, clientX: pt.x, clientY: pt.y });
    }

    expect(screen.getByText('4 pts')).toBeTruthy();
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('3 pts')).toBeTruthy();

    fireEvent.click(confirmBtn);
    expect(onApply).toHaveBeenCalledTimes(1);
    const meta = onApply.mock.calls[0]?.[3];
    expect(meta?.boundaryPolygon).toHaveLength(3);
    expect(meta?.footprintAreaSquareMeters).toBeGreaterThan(0);
  });

  it('preserves both explicit Point GPS pin and drawn Polygon Boundary across mode switches', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const onApply = vi.fn();
    window.localStorage.setItem('sdi-locale', 'en');
    render(
      <LocaleProvider>
        <ThemeProvider theme={theme}>
          <AssetLocationPickerModal
            open
            onClose={vi.fn()}
            initialLatitude={10.5505}
            initialLongitude={106.8505}
            onApplyCoordinates={onApply}
          />
        </ThemeProvider>
      </LocaleProvider>,
    );

    const tileImg = document.querySelector('img[src*="mt1.google.com"]');
    const mapBox = tileImg?.parentElement as HTMLDivElement;
    Object.defineProperty(mapBox, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 700, height: 420, right: 700, bottom: 420 }),
    });

    // 1. Pick Point GPS pin cleanly away from map center
    fireEvent.mouseDown(mapBox, { button: 0, clientX: 200, clientY: 140 });
    fireEvent.mouseUp(mapBox, { button: 0, clientX: 200, clientY: 140 });

    // 2. Switch to Polygon Boundary and draw 3 vertices
    fireEvent.click(screen.getByRole('button', { name: 'Polygon Boundary' }));
    for (const pt of [
      { x: 320, y: 180 },
      { x: 460, y: 180 },
      { x: 460, y: 310 },
    ]) {
      fireEvent.mouseDown(mapBox, { button: 0, clientX: pt.x, clientY: pt.y });
      fireEvent.mouseUp(mapBox, { button: 0, clientX: pt.x, clientY: pt.y });
    }

    // 3. Switch back to Point GPS without losing the polygon
    fireEvent.click(screen.getByRole('button', { name: 'Point GPS' }));
    expect(screen.getByText('3 pts')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm this location' }));
    expect(onApply).toHaveBeenCalledTimes(1);
    const [savedLat, savedLon, , meta] = onApply.mock.calls[0]!;
    // Pin must stay near the explicit click (upper-left of 10.5505,106.8505), NOT overwritten by lower-right centroid
    expect(savedLat).toBeGreaterThan(10.5505);
    expect(savedLon).toBeLessThan(106.8505);
    expect(meta?.boundaryPolygon).toHaveLength(3);
    expect(meta?.footprintAreaSquareMeters).toBeGreaterThan(0);
  });
});

describe('GoogleMapsLocationCard inline preview', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('renders clean slippy map preview with airspace zones and no alert banners or extra overlay buttons', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const onOpenPicker = vi.fn();
    window.localStorage.setItem('sdi-locale', 'en');
    render(
      <LocaleProvider>
        <ThemeProvider theme={theme}>
          <GoogleMapsLocationCard
            latitude={10.7789}
            longitude={106.7082}
            boundaryPolygon={[
              { latitude: 10.7785, longitude: 106.7078 },
              { latitude: 10.7793, longitude: 106.7078 },
              { latitude: 10.7793, longitude: 106.7086 },
            ]}
            onUseMyGps={vi.fn()}
            onOpenMapPicker={onOpenPicker}
          />
        </ThemeProvider>
      </LocaleProvider>,
    );

    expect(document.querySelector('iframe')).toBeNull();
    const previewMap = screen.getByTestId('asset-location-preview-map');
    const previewTileSrc = previewMap.querySelector('img[src*="mt1.google.com"]')?.getAttribute('src');
    expect(previewTileSrc).toContain('&hl=en&');
    expect(previewTileSrc).toContain('apistyle=');
    expect(previewMap.querySelector('[data-testid="cambay-vector-canvas"]')).toBeTruthy();
    const boundaryPolygon = previewMap.querySelector('polygon');
    expect(boundaryPolygon).toBeTruthy();
    expect(boundaryPolygon?.parentElement?.querySelectorAll('circle')).toHaveLength(0);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Map view' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Satellite view' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'No-fly zone' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restricted zone' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Open Google Maps/i })).toBeNull();

    fireEvent.mouseDown(previewMap, { button: 0, clientX: 220, clientY: 100 });
    fireEvent.mouseUp(previewMap, { button: 0, clientX: 220, clientY: 100 });
    fireEvent.click(previewMap);
    expect(onOpenPicker).toHaveBeenCalledTimes(1);
  });

  it('toggles restricted and no-fly airspace zones in AssetLocationPickerModal without eye button or pin drift', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const onApply = vi.fn();
    window.localStorage.setItem('sdi-locale', 'en');
    render(
      <LocaleProvider>
        <ThemeProvider theme={theme}>
          <AssetLocationPickerModal
            open
            onClose={vi.fn()}
            initialLatitude={10.5505}
            initialLongitude={106.8505}
            onApplyCoordinates={onApply}
          />
        </ThemeProvider>
      </LocaleProvider>,
    );

    expect(screen.getByTestId('cambay-vector-canvas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Hide no-fly/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Show no-fly/i })).toBeNull();

    const extLink = screen.getByRole('link', { name: /Open Google Maps/i });
    expect(extLink.getAttribute('href')).toContain('10.5505,106.8505');

    const noFlyBtn = screen.getByRole('button', { name: 'No-fly zone' });
    const restrictedBtn = screen.getByRole('button', { name: 'Restricted zone' });

    expect(noFlyBtn.getAttribute('aria-pressed')).toBe('true');
    expect(restrictedBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.mouseDown(noFlyBtn, { button: 0 });
    fireEvent.mouseUp(noFlyBtn, { button: 0 });
    fireEvent.click(noFlyBtn);
    expect(noFlyBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('cambay-vector-canvas')).toBeTruthy();

    fireEvent.mouseDown(restrictedBtn, { button: 0 });
    fireEvent.mouseUp(restrictedBtn, { button: 0 });
    fireEvent.click(restrictedBtn);
    expect(restrictedBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByTestId('cambay-vector-canvas')).toBeNull();

    fireEvent.click(noFlyBtn);
    expect(noFlyBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('cambay-vector-canvas')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm this location' }));
    expect(onApply).toHaveBeenCalledWith(10.5505, 106.8505, undefined, undefined);
  });
});
