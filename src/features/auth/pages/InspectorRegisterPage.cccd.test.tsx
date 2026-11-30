import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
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

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <InspectorRegisterPage />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('InspectorRegisterPage CCCD front and back scan auto-fill', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:cccd-preview');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it('uploads and requires both front and back CCCD photos while auto-filling fields', async () => {
    vi.mocked(inspectorApplicationApi.uploadCitizenIdScan)
      .mockResolvedValueOnce('inspector-partner-applications/citizen-id/front-1.jpg')
      .mockResolvedValueOnce('inspector-partner-applications/citizen-id/back-1.jpg');
    vi.mocked(extractCccdImageText)
      .mockResolvedValueOnce(
        'CĂN CƯỚC\nSố định danh cá nhân: 079204012345\nHọ và tên: LÊ MINH PHI CÔNG',
      )
      .mockResolvedValueOnce(
        'Nơi cư trú / Place of residence: Khu Công Nghệ Cao\nTP. Thủ Đức, TP. Hồ Chí Minh\nIDVNM040123450079204012345<<1',
      );

    renderPage();

    fireEvent.change(screen.getByLabelText(/Họ và tên đầy đủ/i), {
      target: { value: 'Lê Minh Phi Công' },
    });
    fireEvent.change(screen.getByLabelText(/Email đăng ký/i), {
      target: { value: 'pilot@sdi.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu \*/i), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), {
      target: { value: 'StrongPass1!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));

    expect(await screen.findByText(/Ảnh CCCD mặt trước & mặt sau \*/i)).toBeTruthy();
    expect(screen.queryByText(/Quét CCCD/i)).toBeNull();
    expect(screen.queryByText(/\(bắt buộc\)/i)).toBeNull();

    const nextButton = screen.getByRole('button', { name: /Tiếp tục/i }) as HTMLButtonElement;
    await waitFor(() => expect(nextButton.disabled).toBe(false));

    fireEvent.click(nextButton);
    expect(
      await screen.findByText(/Vui lòng chụp hoặc tải lên ảnh CCCD mặt trước\./i),
    ).toBeTruthy();

    const frontInput = document.getElementById('cccd-front-scan-input') as HTMLInputElement;
    const frontFile = new File(['front-img'], 'cccd-front.jpg', { type: 'image/jpeg' });
    fireEvent.change(frontInput, { target: { files: [frontFile] } });

    await waitFor(() => {
      expect((screen.getByLabelText(/Số CCCD \/ Hộ chiếu/i) as HTMLInputElement).value).toBe(
        '079204012345',
      );
    });
    expect(inspectorApplicationApi.uploadCitizenIdScan).toHaveBeenCalledWith(frontFile);

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));
    expect(
      await screen.findByText(/Vui lòng chụp hoặc tải lên ảnh CCCD mặt sau\./i),
    ).toBeTruthy();

    const backInput = document.getElementById('cccd-back-scan-input') as HTMLInputElement;
    const backFile = new File(['back-img'], 'cccd-back.jpg', { type: 'image/jpeg' });
    fireEvent.change(backInput, { target: { files: [backFile] } });

    await waitFor(() => {
      expect(
        (screen.getByLabelText(/Địa chỉ thường trú \/ Khu vực hoạt động/i) as HTMLInputElement)
          .value,
      ).toBe('Khu Công Nghệ Cao, TP. Thủ Đức, TP. Hồ Chí Minh');
    });
    expect(inspectorApplicationApi.uploadCitizenIdScan).toHaveBeenCalledWith(backFile);
    expect(screen.getByText('Mặt trước')).toBeTruthy();
    expect(screen.getByText('Mặt sau')).toBeTruthy();
  });

  it('sends OTP via EMAIL only and omits SMS option even when phoneNumber is provided', async () => {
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

    fireEvent.change(screen.getByLabelText(/Họ và tên đầy đủ/i), {
      target: { value: 'Lê Minh Phi Công' },
    });
    fireEvent.change(screen.getByLabelText(/Email đăng ký/i), {
      target: { value: 'pilot@sdi.vn' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu \*/i), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), {
      target: { value: 'StrongPass1!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));
    await screen.findByText(/Ảnh CCCD mặt trước & mặt sau/i);

    fireEvent.change(document.getElementById('cccd-front-scan-input') as HTMLInputElement, {
      target: { files: [new File(['front'], 'front.jpg', { type: 'image/jpeg' })] },
    });
    fireEvent.change(document.getElementById('cccd-back-scan-input') as HTMLInputElement, {
      target: { files: [new File(['back'], 'back.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => expect(inspectorApplicationApi.uploadCitizenIdScan).toHaveBeenCalledTimes(2));

    fireEvent.change(screen.getByLabelText(/Số Giấy phép \/ Bằng lái UAV/i), {
      target: { value: 'DC-2026-01' },
    });
    fireEvent.mouseDown(screen.getByLabelText(/Hạng bằng lái UAV/i));
    fireEvent.click(await screen.findByText('CLASS_B'));

    const licenseInput = document.querySelector('input[accept*=".pdf"]') as HTMLInputElement;
    fireEvent.change(licenseInput, {
      target: { files: [new File(['%PDF'], 'license.pdf', { type: 'application/pdf' })] },
    });
    await waitFor(() => expect(inspectorApplicationApi.uploadLicenseScan).toHaveBeenCalledTimes(1));

    const nextButton = screen.getByRole('button', { name: /Tiếp tục/i }) as HTMLButtonElement;
    await waitFor(() => expect(nextButton.disabled).toBe(false));
    fireEvent.click(nextButton);

    expect(await screen.findByLabelText(/Nhập mã OTP/i)).toBeTruthy();
    expect(sendRegistrationOtp).toHaveBeenCalledWith({
      email: 'pilot@sdi.vn',
      phoneNumber: '0901234567',
      channel: 'EMAIL',
    });
    expect(screen.queryByText(/Nhận qua SMS/i)).toBeNull();
    expect(screen.queryByText(/Nhận qua Email/i)).toBeNull();
  });
});
