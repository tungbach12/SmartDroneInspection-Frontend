import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, Box, Divider, Stack, Typography } from '@mui/material';
import { useColorScheme } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { getProblemCode } from '@/shared/api/problem';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  fetchGoogleSignInClientId,
  getAuthErrorMessage,
  loginWithGoogle,
  logoutCurrentSession,
  registerWithGoogle,
} from '../api/authApi';
import { useAuthStore } from '../store/authStore';
import { getAuthRedirectTarget } from '../utils/authRedirect';
import { loadGoogleIdentity } from './googleIdentity';

interface CustomerGoogleSignInProps {
  returnTo?: string | null;
  disabled: boolean;
  onPendingChange: (pending: boolean) => void;
  followColorScheme?: boolean;
  registration?: { termsAccepted: boolean };
}

export function CustomerGoogleSignIn({
  returnTo,
  disabled,
  onPendingChange,
  followColorScheme = false,
  registration,
}: CustomerGoogleSignInProps) {
  const { locale, t } = useLocale();
  const { mode, systemMode } = useColorScheme();
  const dark = followColorScheme && (mode === 'system' ? systemMode : mode) === 'dark';
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const buttonRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isRegistration = registration !== undefined;
  const termsRequired = registration?.termsAccepted === false;
  const googleError = isRegistration
    ? 'Google registration failed. Please try again.'
    : 'Google Sign-In failed. Please try again.';

  useEffect(() => {
    let active = true;
    void fetchGoogleSignInClientId()
      .then((id) => { if (active) setClientId(id); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const signIn = useEffectEvent(async (credential: string) => {
    if (disabled || termsRequired || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    onPendingChange(true);
    setErrorMessage(null);
    try {
      const result = registration
        ? await registerWithGoogle(credential, registration.termsAccepted)
        : await loginWithGoogle(credential);
      if (result.step !== 'AUTHENTICATED' || !result.accessToken || !result.user) {
        throw new Error(googleError);
      }
      if (result.user.roles.length !== 1 || result.user.roles[0] !== 'CUSTOMER') {
        await logoutCurrentSession(result.accessToken).catch(() => undefined);
        throw new Error('Use the Gmail address of an active Customer account.');
      }
      setSession({ accessToken: result.accessToken, user: result.user });
      navigate(getAuthRedirectTarget(returnTo, result.user.roles), { replace: true });
    } catch (error) {
      setErrorMessage(
        isRegistration && getProblemCode(error) === 'EMAIL_ALREADY_EXISTS'
          ? 'This email is already registered. Sign in or use a different email.'
          : getAuthErrorMessage(error, googleError),
      );
    } finally {
      pendingRef.current = false;
      setPending(false);
      onPendingChange(false);
    }
  });

  useEffect(() => {
    const button = buttonRef.current;
    if (!button || !clientId) return;
    let active = true;
    void loadGoogleIdentity()
      .then((identity) => {
        if (!active) return;
        identity.initialize({
          client_id: clientId,
          callback: ({ credential }) => { if (active && credential) void signIn(credential); },
          use_fedcm_for_button: true,
        });
        identity.renderButton(button, {
          theme: dark ? 'filled_black' : 'outline',
          size: 'large',
          locale,
          text: isRegistration ? 'signup_with' : 'signin_with',
        });
      })
      .catch(() => { if (active) setErrorMessage(googleError); });
    return () => {
      active = false;
      button.replaceChildren();
    };
  }, [clientId, dark, locale, isRegistration, googleError]);

  if (!clientId) return null;

  const hint = termsRequired
    ? 'Accept the Terms & Conditions to create an account.'
    : isRegistration
      ? 'Create a Customer account with your Gmail address.'
      : 'Use the Gmail address you registered with.';

  return (
    <Stack spacing={1.5} sx={{ mt: 2.5 }}>
      <Divider sx={{ color: 'var(--sdi-auth-muted, #526C66)', fontSize: '13px' }}>{t('Or')}</Divider>
      <Box
        ref={buttonRef}
        inert={disabled || termsRequired || pending}
        sx={{ alignSelf: 'center', maxWidth: '100%', minHeight: 40 }}
      />
      <Typography variant="caption" align="center" sx={{ color: 'var(--sdi-auth-muted, #526C66)' }}>
        {t(pending ? (isRegistration ? 'Creating account…' : 'Completing Google Sign-In…') : hint)}
      </Typography>
      {errorMessage && <Alert severity="error">{t(errorMessage)}</Alert>}
    </Stack>
  );
}
