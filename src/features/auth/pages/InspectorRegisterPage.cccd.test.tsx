import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import InspectorRegisterPage from './InspectorRegisterPage';
import { sendRegistrationOtp } from '../api/authApi';
import { inspectorApplicationApi } from '../api/inspectorApplicationApi';
import { extractCccdImageText } from '../utils/cccdOcr';

const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;

vi.mock('../api/authApi', () => ({
  getAuthErrorMessage: (err: unknown) => (err instanceof Error ? err.message : 'Error'),
  sendRegistrationOtp: vi.fn(),
}));

vi.mock('../utils/cccdOcr', async () => {
  const actual = await vi.importActual<typeof import('../utils/cccdOcr')>('../utils/cccdOcr');
  return {
    ...actual,
    extractCccdImageText: vi.fn(),
  };
});

vi.mock('../api/inspectorApplicationApi', () => ({
  inspectorApplicationApi: {
    uploadCitizenIdScan: vi.fn(),
    uploadLicenseScan: vi.fn(),
    submit: vi.fn(),
  },
}));

vi.mock('../api/pilotLicenseClassApi', () => ({
  pilotLicenseClassApi: {
    listActive: vi.fn().mockResolvedValue([
      { id: 'class-b', name: 'CLASS_B', description: 'Class B', active: true },
    ]),
  },
}));

vi.mock('@/features/auth/store/authStore', () => ({
  useAuthStore: (selector: (state: { status: string; roles: string[] }) => unknown) =>
    selector({ status: 'unauthenticated', roles: [] }),
}));

function renderPage(initialLocale: 'en' | 'vi' = 'en') {
  window.localStorage.setItem('sdi-locale', initialLocale);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ThemeProvider theme={theme}>
          <MemoryRouter>
            <InspectorRegisterPage />
          </MemoryRouter>
        </ThemeProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

describe('InspectorRegisterPage CCCD front and back scan auto-fill', () => {
  beforeEach(() => {
    window.localStorage.clear();
    URL.createObjectURL = vi.fn().mockReturnValue('blob:cccd-preview');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it('requires both photos, auto-fills the citizen ID and keeps the address manual', async () => {
    vi.mocked(inspectorApplicationApi.uploadCitizenIdScan)
      .mockResolvedValueOnce('inspector-partner-applications/citizen-id/front-1.jpg')
      .mockResolvedValueOnce('inspector-partner-applications/citizen-id/back-1.jpg');
    vi.mocked(extractCccdImageText)
      .mockResolvedValueOnce(
        'CĂN CƯỚC\nSố định danh cá nhân: 079204012345\nHọ và tên: LÊ MINH PHI CÔNG\nNơi thường trú: 45 Lê Lợi, TP. Hồ Chí Minh',
      )
      .mockResolvedValueOnce(
        'Nơi cư trú / Place of residence: Khu Công Nghệ Cao\nTP. Thủ Đức, TP. Hồ Chí Minh\nIDVNM040123450079204012345<<1',
      );

    renderPage();

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Lê Minh Phi Công' },
    });
    fireEvent.change(screen.getByLabelText(/Registration email/i), {
      target: { value: 'pilot@sdi.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Password \*/i), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), {
      target: { value: 'StrongPass1!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));

    expect(await screen.findByText(/Citizen ID front & back photos \*/i)).toBeTruthy();

    const nextButton = screen.getByRole('button', { name: /^Continue$/i }) as HTMLButtonElement;
    await waitFor(() => expect(nextButton.disabled).toBe(false));

    fireEvent.click(nextButton);
    expect(
      await screen.findByText(/Please capture or upload the front citizen ID photo\./i),
    ).toBeTruthy();

    const frontInput = document.getElementById('cccd-front-scan-input') as HTMLInputElement;
    const frontFile = new File(['front-img'], 'cccd-front.jpg', { type: 'image/jpeg' });
    fireEvent.change(frontInput, { target: { files: [frontFile] } });

    await waitFor(() => {
      expect((screen.getByLabelText(/Citizen ID \/ Passport number/i) as HTMLInputElement).value).toBe(
        '079204012345',
      );
    });
    expect(inspectorApplicationApi.uploadCitizenIdScan).toHaveBeenCalledWith(frontFile);
    const address = screen.getByLabelText(/Residential address \/ Operating area/i) as HTMLInputElement;
    expect(address.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    expect(
      await screen.findByText(/Please capture or upload the back citizen ID photo\./i),
    ).toBeTruthy();

    const backInput = document.getElementById('cccd-back-scan-input') as HTMLInputElement;
    const backFile = new File(['back-img'], 'cccd-back.jpg', { type: 'image/jpeg' });
    fireEvent.change(address, { target: { value: 'Cầu Giấy, Hà Nội' } });
    fireEvent.change(backInput, { target: { files: [backFile] } });

    await waitFor(() => {
      expect(screen.getAllByText('Saved to system')).toHaveLength(2);
    });
    expect(address.value).toBe('Cầu Giấy, Hà Nội');
    expect(inspectorApplicationApi.uploadCitizenIdScan).toHaveBeenCalledWith(backFile);
    expect(screen.getByText('Front side')).toBeTruthy();
    expect(screen.getByText('Back side')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the manual entry notice when an uploaded photo has unreadable text', async () => {
    vi.mocked(inspectorApplicationApi.uploadCitizenIdScan)
      .mockResolvedValueOnce('inspector-partner-applications/citizen-id/unreadable.jpg');
    vi.mocked(extractCccdImageText).mockResolvedValueOnce('');

    renderPage();

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Lê Minh Phi Công' },
    });
    fireEvent.change(screen.getByLabelText(/Registration email/i), {
      target: { value: 'pilot@sdi.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Password \*/i), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    await screen.findByText(/Citizen ID front & back photos/i);

    const frontInput = document.getElementById('cccd-front-scan-input') as HTMLInputElement;
    fireEvent.change(frontInput, {
      target: { files: [new File(['unreadable'], 'unreadable.jpg', { type: 'image/jpeg' })] },
    });

    expect((await screen.findByRole('alert')).textContent).toMatch(/enter or edit the details manually/i);
    expect(screen.getByText('Saved to system')).toBeTruthy();
  });

  it('requires a future licence expiry before sending the email OTP', async () => {
    vi.mocked(inspectorApplicationApi.uploadCitizenIdScan)
      .mockResolvedValueOnce('inspector-partner-applications/citizen-id/front-2.jpg')
      .mockResolvedValueOnce('inspector-partner-applications/citizen-id/back-2.jpg');
    vi.mocked(inspectorApplicationApi.uploadLicenseScan).mockResolvedValueOnce(
      'inspector-partner-applications/pending/license-2.pdf',
    );
    vi.mocked(extractCccdImageText).mockResolvedValue('079204012345');
    vi.mocked(sendRegistrationOtp).mockResolvedValueOnce({
      challengeToken: 'otp-token-1',
      channel: 'EMAIL',
      expiresInSeconds: 300,
    });

    renderPage();

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Lê Minh Phi Công' },
    });
    fireEvent.change(screen.getByLabelText(/Registration email/i), {
      target: { value: 'pilot@sdi.vn' },
    });
    fireEvent.change(screen.getByLabelText(/Phone number/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByLabelText(/^Password \*/i), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), {
      target: { value: 'StrongPass1!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    await screen.findByText(/Citizen ID front & back photos/i);

    fireEvent.change(document.getElementById('cccd-front-scan-input') as HTMLInputElement, {
      target: { files: [new File(['front'], 'front.jpg', { type: 'image/jpeg' })] },
    });
    fireEvent.change(document.getElementById('cccd-back-scan-input') as HTMLInputElement, {
      target: { files: [new File(['back'], 'back.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => expect(inspectorApplicationApi.uploadCitizenIdScan).toHaveBeenCalledTimes(2));

    fireEvent.change(screen.getByLabelText(/UAV licence \/ certificate number/i), {
      target: { value: 'DC-2026-01' },
    });
    fireEvent.mouseDown(screen.getByLabelText(/UAV licence class/i));
    fireEvent.click(await screen.findByText('CLASS_B'));

    const licenseInput = document.querySelector('input[accept*=".pdf"]') as HTMLInputElement;
    fireEvent.change(licenseInput, {
      target: { files: [new File(['%PDF'], 'license.pdf', { type: 'application/pdf' })] },
    });
    await waitFor(() => expect(inspectorApplicationApi.uploadLicenseScan).toHaveBeenCalledTimes(1));

    const nextButton = screen.getByRole('button', { name: /^Continue$/i }) as HTMLButtonElement;
    await waitFor(() => expect(nextButton.disabled).toBe(false));
    const expiry = screen.getByLabelText(/Licence expiry date/i) as HTMLInputElement;
    expect(expiry.min).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const invalidDates = ['', '2020-01-01', new Date(Date.parse(expiry.min) - 86_400_000).toISOString().slice(0, 10)];
    for (const value of invalidDates) {
      fireEvent.change(expiry, { target: { value } });
      fireEvent.click(nextButton);
      expect(screen.getByText('Licence expiry date must be after today.')).toBeTruthy();
      expect(sendRegistrationOtp).not.toHaveBeenCalled();
    }

    fireEvent.change(expiry, { target: { value: expiry.min } });
    fireEvent.click(nextButton);

    expect(await screen.findByLabelText(/Enter OTP code/i)).toBeTruthy();
    expect(sendRegistrationOtp).toHaveBeenCalledWith({
      email: 'pilot@sdi.vn',
      phoneNumber: '0901234567',
      channel: 'EMAIL',
    });
    expect(screen.queryByText(/Receive via SMS/i)).toBeNull();
  });

  it('renders Vietnamese labels when the user switches to Vietnamese locale', () => {
    renderPage('vi');
    expect(screen.getByText('Đăng ký Đối tác Phi công')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeTruthy();
  });
});
