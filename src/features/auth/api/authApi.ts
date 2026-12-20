import { AxiosError } from 'axios';
import {
  api,
  postWithBrowserCsrf,
  withBrowserRefreshLock,
} from '@/shared/api/client';
import {
  normalizeRole,
  type AuthUser,
  type Role,
} from '../store/authStore';

export type AuthStep =
  | 'AUTHENTICATED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'OTP_REQUIRED';

export interface AuthFlowResponse {
  step: AuthStep;
  accessToken: string | null;
  accessTokenExpiresInSeconds: number;
  user?: AuthUser | null;
  challengeToken?: string;
  availableOtpChannels?: Array<'EMAIL' | 'SMS'>;
}

export interface FirstAssetRegistrationInput {
  code: string;
  name: string;
  categoryId: string;
  locationText: string;
  latitude: number;
  longitude: number;
  structureHeightMeters?: number | null;
  footprintAreaSquareMeters?: number | null;
}

export interface OrganizationRegistrationRequest {
  email: string;
  fullName: string;
  phoneNumber?: string | undefined;
  organizationName: string;
  organizationCode: string;
  password: string;
  firstAsset?: FirstAssetRegistrationInput | undefined;
  otpChallengeToken?: string | undefined;
  otpCode?: string | undefined;
}

export interface InspectorRegistrationRequest {
  email: string;
  fullName: string;
  phoneNumber?: string | undefined;
  password: string;
  citizenId?: string | undefined;
  address?: string | undefined;
  pilotLicenseNumber?: string | undefined;
  pilotLicenseClass?: string | undefined;
  pilotLicenseExpiresAt?: string | undefined;
  otpChallengeToken?: string | undefined;
  otpCode?: string | undefined;
}

export interface SendRegistrationOtpInput {
  email: string;
  phoneNumber?: string | undefined;
  channel?: 'EMAIL' | 'SMS' | undefined;
}

export interface SendRegistrationOtpResponse {
  challengeToken: string;
  channel: string;
  expiresInSeconds: number;
}

export async function sendRegistrationOtp(
  input: SendRegistrationOtpInput,
): Promise<SendRegistrationOtpResponse> {
  const { data } = await postWithBrowserCsrf<SendRegistrationOtpResponse>(
    '/auth/registration/otp/send',
    input,
  );
  return data;
}

export interface SendPasswordResetOtpResponse {
  challengeToken: string;
  expiresInSeconds: number;
}

export async function sendPasswordResetOtp(
  email: string,
): Promise<SendPasswordResetOtpResponse> {
  const { data } = await postWithBrowserCsrf<SendPasswordResetOtpResponse>(
    '/auth/password-reset/otp/send',
    { email },
  );
  return data;
}

export interface ConfirmPasswordResetInput {
  email: string;
  challengeToken: string;
  code: string;
  newPassword: string;
}

export async function confirmPasswordReset(
  input: ConfirmPasswordResetInput,
): Promise<void> {
  await postWithBrowserCsrf<void>('/auth/password-reset/confirm', input);
}

interface ApiUser {
  id: string;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  roles: unknown;
  avatarUrl?: string | null;
  visionFallbackEnabled?: boolean;
  pilotLicenseNumber?: string;
  pilotLicenseClass?: string;
  pilotLicenseExpiresAt?: string;
  pilotLicenseFileKey?: string;
  payoutBankName?: string | null;
  payoutBankAccountNumber?: string | null;
  payoutBankAccountHolder?: string | null;
  payoutBankBranch?: string | null;
}

interface ApiAuthFlow {
  step: unknown;
  accessToken: unknown;
  accessTokenExpiresInSeconds: unknown;
  user: unknown;
  challengeToken?: unknown;
  availableOtpChannels?: unknown;
}

export interface OrganizationRegistrationResponse {
  registrationStatus?: 'ACTIVE' | string;
  organizationName: string;
  organizationCode: string;
  airspaceClassification?: string;
  airspaceReviewId?: string;
  reviewMessage?: string;
  user: AuthUser;
}

function parseUser(value: unknown): AuthUser {
  if (!value || typeof value !== 'object') {
    throw new Error('The server returned an invalid account profile.');
  }

  const user = value as ApiUser;
  if (
    typeof user.id !== 'string' ||
    typeof user.email !== 'string' ||
    typeof user.fullName !== 'string' ||
    !Array.isArray(user.roles)
  ) {
    throw new Error('The server returned an invalid account profile.');
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    ...(typeof user.phoneNumber === 'string' || user.phoneNumber === null
      ? { phoneNumber: user.phoneNumber }
      : {}),
    roles: user.roles.map(normalizeRole).filter((role): role is Role => role !== null),
    avatarUrl: typeof user.avatarUrl === 'string' ? user.avatarUrl : null,
    visionFallbackEnabled:
      typeof user.visionFallbackEnabled === 'boolean'
        ? user.visionFallbackEnabled
        : true,
    pilotLicenseNumber:
      typeof user.pilotLicenseNumber === 'string'
        ? user.pilotLicenseNumber
        : undefined,
    pilotLicenseClass:
      typeof user.pilotLicenseClass === 'string'
        ? user.pilotLicenseClass
        : undefined,
    pilotLicenseExpiresAt:
      typeof user.pilotLicenseExpiresAt === 'string'
        ? user.pilotLicenseExpiresAt
        : undefined,
    pilotLicenseFileKey:
      typeof user.pilotLicenseFileKey === 'string'
        ? user.pilotLicenseFileKey
        : undefined,
    payoutBankName:
      typeof user.payoutBankName === 'string' ? user.payoutBankName : undefined,
    payoutBankAccountNumber:
      typeof user.payoutBankAccountNumber === 'string'
        ? user.payoutBankAccountNumber
        : undefined,
    payoutBankAccountHolder:
      typeof user.payoutBankAccountHolder === 'string'
        ? user.payoutBankAccountHolder
        : undefined,
    payoutBankBranch:
      typeof user.payoutBankBranch === 'string' ? user.payoutBankBranch : undefined,
  };
}

function parseAuthFlow(value: unknown): AuthFlowResponse {
  if (!value || typeof value !== 'object') {
    throw new Error('The server returned an invalid authentication response.');
  }

  const flow = value as ApiAuthFlow;
  if (
    (flow.step !== 'AUTHENTICATED' &&
      flow.step !== 'PASSWORD_CHANGE_REQUIRED' &&
      flow.step !== 'OTP_REQUIRED') ||
    (flow.accessToken !== null &&
      flow.accessToken !== undefined &&
      typeof flow.accessToken !== 'string') ||
    typeof flow.accessTokenExpiresInSeconds !== 'number'
  ) {
    throw new Error('The server returned an invalid authentication response.');
  }

  const otpChannels = Array.isArray(flow.availableOtpChannels)
    ? flow.availableOtpChannels.filter(
        (channel): channel is 'EMAIL' | 'SMS' => channel === 'EMAIL' || channel === 'SMS',
      )
    : undefined;
  const user =
    flow.user === null || flow.user === undefined ? null : parseUser(flow.user);
  if (flow.step === 'AUTHENTICATED' || flow.step === 'PASSWORD_CHANGE_REQUIRED') {
    if (!user) throw new Error('The server returned an invalid account profile.');
  }

  return {
    step: flow.step,
    accessToken: typeof flow.accessToken === 'string' ? flow.accessToken : null,
    accessTokenExpiresInSeconds: flow.accessTokenExpiresInSeconds,
    user,
    ...(typeof flow.challengeToken === 'string' && { challengeToken: flow.challengeToken }),
    ...(otpChannels && { availableOtpChannels: otpChannels }),
  };
}

async function postAuthFlow(
  path: string,
  body?: unknown,
  timeout = 30_000,
): Promise<AuthFlowResponse> {
  const { data } = await postWithBrowserCsrf<unknown>(path, body, timeout);
  return parseAuthFlow(data);
}

export function login(email: string, password: string): Promise<AuthFlowResponse> {
  return postAuthFlow('/auth/login', { email, password });
}

export function loginWithGoogle(idToken: string): Promise<AuthFlowResponse> {
  return postAuthFlow('/auth/google', { idToken });
}

export function registerWithGoogle(idToken: string, termsAccepted: boolean): Promise<AuthFlowResponse> {
  return postAuthFlow('/auth/google/register', { idToken, termsAccepted });
}

export async function fetchGoogleSignInClientId(): Promise<string | null> {
  const { data } = await api.get<{ clientId?: string | null }>('/auth/google', { timeout: 5_000 });
  return data.clientId?.trim() || null;
}

export function sendLoginOtp(
  challengeToken: string,
  channel: 'EMAIL' | 'SMS',
): Promise<void> {
  return postWithBrowserCsrf('/auth/otp/send', { challengeToken, channel }).then(() => undefined);
}

export function verifyLoginOtp(
  challengeToken: string,
  code: string,
): Promise<AuthFlowResponse> {
  return postAuthFlow('/auth/otp/verify', { challengeToken, code });
}

export function completeInitialPasswordSetup(
  email: string,
  currentPassword: string,
  password: string,
): Promise<AuthFlowResponse> {
  return postAuthFlow('/auth/password/setup', {
    email,
    currentPassword,
    password,
  });
}

export async function restoreBrowserSession(): Promise<AuthFlowResponse> {
  return withBrowserRefreshLock(() =>
    postAuthFlow('/auth/refresh', undefined, 5_000),
  );
}

export async function registerOrganization(
  request: OrganizationRegistrationRequest,
): Promise<OrganizationRegistrationResponse> {
  const { data } = await postWithBrowserCsrf<{
    registrationStatus?: string;
    organizationName: string;
    organizationCode: string;
    airspaceClassification?: string;
    airspaceReviewId?: string;
    reviewMessage?: string;
    user: unknown;
  }>('/auth/register', request);

  return {
    ...(data.registrationStatus !== undefined && {
      registrationStatus: data.registrationStatus,
    }),
    organizationName: data.organizationName,
    organizationCode: data.organizationCode,
    ...(data.airspaceClassification !== undefined && {
      airspaceClassification: data.airspaceClassification,
    }),
    ...(data.airspaceReviewId !== undefined && {
      airspaceReviewId: data.airspaceReviewId,
    }),
    ...(data.reviewMessage !== undefined && { reviewMessage: data.reviewMessage }),
    user: parseUser(data.user),
  };
}

export async function registerInspector(
  request: InspectorRegistrationRequest,
): Promise<AuthUser> {
  const { data } = await postWithBrowserCsrf<unknown>(
    '/auth/register-inspector',
    request,
  );
  return parseUser(data);
}

export interface AirspaceEvaluationResponse {
  latitude: number;
  longitude: number;
  classification: 'NO_FLY_ZONE' | 'RESTRICTED_ZONE' | 'UNKNOWN' | 'CLEAR_ZONE' | string;
  messageCode: string;
  advisoryMessage: string;
  portalUrl: string;
  matchingZones: unknown[];
  nearbyZones: unknown[];
}

export async function evaluateAirspace(
  latitude: number,
  longitude: number,
): Promise<AirspaceEvaluationResponse> {
  const { data } = await postWithBrowserCsrf<AirspaceEvaluationResponse>(
    '/airspace/evaluate',
    { latitude, longitude },
  );
  return data;
}

export async function logoutCurrentSession(accessToken?: string): Promise<void> {
  if (accessToken) {
    await postWithBrowserCsrf('/auth/logout', undefined, undefined, accessToken);
  } else {
    await postWithBrowserCsrf('/auth/logout');
  }
}

export async function fetchCurrentUser(accessToken?: string): Promise<AuthUser> {
  const config = accessToken
    ? { headers: { Authorization: `Bearer ${accessToken}` } }
    : undefined;
  const { data } = await api.get<unknown>('/users/me', config);
  return parseUser(data);
}

export async function logoutAllSessions(): Promise<void> {
  await postWithBrowserCsrf('/auth/logout-all');
}

export async function updateAvatar(avatarUrl: string): Promise<AuthUser> {
  const { data } = await api.patch<AuthUser>('/auth/profile/avatar', {
    avatarUrl,
  });
  return parseUser(data);
}

export interface UpdateProfileInput {
  fullName: string;
  phoneNumber?: string | null | undefined;
}

export async function updateProfile(input: UpdateProfileInput): Promise<AuthUser> {
  const trimmedPhone = input.phoneNumber?.trim();
  const { data } = await api.patch<AuthUser>('/users/me', {
    fullName: input.fullName.trim(),
    phoneNumber: trimmedPhone ? trimmedPhone : null,
  });
  return parseUser(data);
}

export async function updateVisionFallbackPreference(visionFallbackEnabled: boolean): Promise<AuthUser> {
  const { data } = await api.put<AuthUser>('/users/me/ai-fallback-preference', {
    visionFallbackEnabled,
  });
  return parseUser(data);
}

export interface UpdatePilotLicenseInput {
  pilotLicenseNumber: string;
  pilotLicenseClass?: string | undefined;
  pilotLicenseExpiresAt?: string | undefined;
  pilotLicenseFileKey?: string | undefined;
}

export async function updatePilotLicense(input: UpdatePilotLicenseInput): Promise<AuthUser> {
  const { data } = await api.put<AuthUser>('/users/me/pilot-license', input);
  return parseUser(data);
}

export interface UpdatePayoutBankDetailsInput {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  bankBranch?: string | undefined;
}

export async function updatePayoutBankDetails(
  input: UpdatePayoutBankDetailsInput,
): Promise<AuthUser> {
  const { data } = await api.put<AuthUser>('/users/me/payout-bank-details', input);
  return parseUser(data);
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await postWithBrowserCsrf('/auth/password/change', {
    currentPassword,
    newPassword,
  });
}

export function getAuthErrorMessage(
  error: unknown,
  unauthorizedMessage = 'We could not sign you in with those details. Check your email and password.',
): string {
  if (!(error instanceof AxiosError)) {
    return error instanceof Error
      ? error.message
      : 'Something went wrong. Please try again.';
  }

  const status = error.response?.status;
  const response = error.response?.data as
    | { detail?: unknown; code?: unknown }
    | undefined;

  if (status === 401) {
    return unauthorizedMessage;
  }

  if (status === 429) {
    const retryAfter = error.response?.headers['retry-after'];
    const seconds = Number(retryAfter);
    return Number.isFinite(seconds) && seconds > 0
      ? `Too many attempts. Please wait ${seconds} seconds and try again.`
      : 'Too many attempts. Please wait a little while and try again.';
  }

  if (typeof response?.detail === 'string' && response.detail.trim()) {
    return response.detail;
  }

  if (status === 403) {
    return 'This account is not allowed to complete that action.';
  }

  if (status && status >= 500) {
    return 'The service is temporarily unavailable. Please try again shortly.';
  }

  return 'We could not complete that request. Check the information and try again.';
}
