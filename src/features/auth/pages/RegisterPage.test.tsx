import { ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import { useAuthStore } from '../store/authStore';
import RegisterPage from './RegisterPage';

const mocks = vi.hoisted(() => ({
  fetchGoogleSignInClientId: vi.fn(),
  getAuthErrorMessage: vi.fn(() => 'Registration failed.'),
  registerWithGoogle: vi.fn(),
  registerOrganization: vi.fn(),
  sendRegistrationOtp: vi.fn(),
}));

const duplicateEmailMessage = 'This email is already registered. Sign in or use a different email.';

function duplicateEmailError() {
  return new AxiosError('Email is already in use.', 'ERR_BAD_REQUEST', undefined, undefined, {
    data: { code: 'EMAIL_ALREADY_EXISTS' },
    status: 409,
    statusText: 'Conflict',
    headers: {},
    config: { headers: new AxiosHeaders() },
  });
}

vi.mock('../api/authApi', () => ({
  fetchGoogleSignInClientId: mocks.fetchGoogleSignInClientId,
  getAuthErrorMessage: mocks.getAuthErrorMessage,
  registerWithGoogle: mocks.registerWithGoogle,
  registerOrganization: mocks.registerOrganization,
  sendRegistrationOtp: mocks.sendRegistrationOtp,
}));

function LocationProbe() {
  const location = useLocation();
  return <output aria-label="Current location">{location.pathname}{location.search}</output>;
}

function renderRegister() {
  return render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div>Login page</div>} />
          <Route path="/client/dashboard" element={<div>Customer dashboard</div>} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

async function fillRegistrationForm() {
  const fields = [
    ['Your full name', 'Customer Admin'],
    ['Work email', 'customer@example.test'],
    ['Password', 'SecurePass1!'],
    ['Confirm password', 'SecurePass1!'],
  ];
  for (const [label, value] of fields) {
    fireEvent.change(screen.getByLabelText(label!), { target: { value } });
  }
}

describe('customer organization registration', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchGoogleSignInClientId.mockResolvedValue(null);
    useAuthStore.getState().clearSession();
    mocks.sendRegistrationOtp.mockResolvedValue({
      challengeToken: 'challenge-token-1',
      expiresInSeconds: 300,
    });
  });

  it('creates a Customer with Google from the registration page', async () => {
    mocks.fetchGoogleSignInClientId.mockResolvedValue('customer-client-id');
    mocks.registerWithGoogle.mockResolvedValueOnce({
      step: 'AUTHENTICATED',
      accessToken: 'access-token',
      user: { id: 'google-customer-1', email: 'customer@gmail.com', fullName: 'Customer', roles: ['CUSTOMER'] },
    });
    const initialize = vi.fn();
    const renderButton = vi.fn();
    vi.stubGlobal('google', { accounts: { id: { initialize, renderButton } } });
    renderRegister();
    await screen.findByText('Create a Customer account with your Gmail address.');
    await waitFor(() => expect(renderButton).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ text: 'signup_with' }),
    ));
    initialize.mock.lastCall?.[0].callback({ credential: 'google-credential' });

    expect(await screen.findByText('Customer dashboard')).toBeTruthy();
    expect(mocks.registerWithGoogle).toHaveBeenCalledWith('google-credential', true);
    expect(mocks.sendRegistrationOtp).not.toHaveBeenCalled();
  });

  it('keeps the registration page open when the Google email already exists', async () => {
    mocks.fetchGoogleSignInClientId.mockResolvedValue('customer-client-id');
    mocks.registerWithGoogle.mockRejectedValueOnce(duplicateEmailError());
    const initialize = vi.fn();
    vi.stubGlobal('google', { accounts: { id: { initialize, renderButton: vi.fn() } } });
    renderRegister();
    await waitFor(() => expect(initialize).toHaveBeenCalledOnce());
    initialize.mock.lastCall?.[0].callback({ credential: 'google-credential' });

    expect(await screen.findByText(duplicateEmailMessage)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login');
    expect(useAuthStore.getState().status).toBe('anonymous');
  });

  it('requires accepted terms for Google registration', async () => {
    mocks.fetchGoogleSignInClientId.mockResolvedValue('customer-client-id');
    const initialize = vi.fn();
    vi.stubGlobal('google', { accounts: { id: { initialize, renderButton: vi.fn() } } });
    renderRegister();
    await waitFor(() => expect(initialize).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('checkbox', { name: 'I agree to the Terms & Conditions' }));
    expect(screen.getByText('Accept the Terms & Conditions to create an account.')).toBeTruthy();
    initialize.mock.lastCall?.[0].callback({ credential: 'google-credential' });
    expect(mocks.registerWithGoogle).not.toHaveBeenCalled();
  });

  it('requires account details and valid password as part of registration', async () => {
    renderRegister();
    expect(screen.queryByRole('link', { name: /inspector/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter your full name.')).toBeTruthy();
    expect(mocks.sendRegistrationOtp).not.toHaveBeenCalled();
    expect(mocks.registerOrganization).not.toHaveBeenCalled();
  });

  it('verifies OTP and registers account without organization/asset form fields', async () => {
    mocks.registerOrganization.mockResolvedValue({
      registrationStatus: 'ACTIVE',
      user: { id: 'customer-1', email: 'customer@example.test', fullName: 'Customer Admin', roles: ['CUSTOMER'] },
    });
    renderRegister();
    await fillRegistrationForm();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(mocks.sendRegistrationOtp).toHaveBeenCalledWith({
        email: 'customer@example.test',
        channel: 'EMAIL',
      });
    });

    const otpInput = await screen.findByLabelText(/Mã OTP \(6 chữ số\)/i);
    fireEvent.change(otpInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & Tạo tài khoản' }));

    await waitFor(() => {
      expect(mocks.registerOrganization).toHaveBeenCalled();
      expect(screen.getByLabelText('Current location').textContent).toContain('/login?registered=1');
    });
    expect(mocks.registerOrganization).toHaveBeenCalledWith(expect.objectContaining({
      fullName: 'Customer Admin',
      email: 'customer@example.test',
      organizationName: 'Customer Admin',
      organizationCode: expect.stringMatching(/^CUSTOMER_[A-Z0-9]+$/),
      otpChallengeToken: 'challenge-token-1',
      otpCode: '123456',
    }));
  });

  it('surfaces error and blocks registration when OTP dispatch fails', async () => {
    mocks.sendRegistrationOtp.mockRejectedValue(new Error('OTP error'));
    renderRegister();
    await fillRegistrationForm();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(mocks.sendRegistrationOtp).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('Registration failed.')).toBeTruthy());
    expect(mocks.registerOrganization).not.toHaveBeenCalled();
  });

  it('marks a registered email invalid before opening OTP verification', async () => {
    mocks.sendRegistrationOtp.mockRejectedValueOnce(duplicateEmailError());
    renderRegister();
    await fillRegistrationForm();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText(duplicateEmailMessage)).toBeTruthy();
    expect(screen.getByLabelText('Work email').getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.registerOrganization).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'new@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(mocks.sendRegistrationOtp).toHaveBeenLastCalledWith({
      email: 'new@example.test',
      channel: 'EMAIL',
    });
  });

  it('returns to the email field when the address is taken during OTP verification', async () => {
    mocks.registerOrganization.mockRejectedValueOnce(duplicateEmailError());
    renderRegister();
    await fillRegistrationForm();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    fireEvent.change(await screen.findByLabelText(/Mã OTP \(6 chữ số\)/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & Tạo tài khoản' }));

    expect(await screen.findByText(duplicateEmailMessage)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText('Work email').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('Current location').textContent).toBe('/register');
  });

  it('omits maintenance copy and uses unified primary button color', () => {
    renderRegister();
    expect(screen.queryByText(/maintenance/i)).toBeNull();
    const submitButton = screen.getByRole('button', { name: 'Create account' });
    expect(getComputedStyle(submitButton).backgroundColor).toBe('rgb(43, 132, 235)');
  });
});
