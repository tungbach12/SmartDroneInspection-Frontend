import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, Box, Divider, Stack, Typography } from '@mui/material';
import { useColorScheme } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  fetchGoogleSignInClientId,
  getAuthErrorMessage,
  loginWithGoogle,
  logoutCurrentSession,
} from '../api/authApi';
import { useAuthStore } from '../store/authStore';
import { getAuthRedirectTarget } from '../utils/authRedirect';
import { loadGoogleIdentity } from './googleIdentity';

interface CustomerGoogleSignInProps {
  returnTo?: string | null;
  disabled: boolean;
  onPendingChange: (pending: boolean) => void;
  followColorScheme?: boolean;
}

export function CustomerGoogleSignIn({
  returnTo,
  disabled,
  onPendingChange,
  followColorScheme = false,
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

  useEffect(() => {
    let active = true;
    void fetchGoogleSignInClientId()
      .then((id) => { if (active) setClientId(id); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const signIn = useEffectEvent(async (credential: string) => {
    if (disabled || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    onPendingChange(true);
    setErrorMessage(null);
    try {
      const result = await loginWithGoogle(credential);
      if (result.step !== 'AUTHENTICATED' || !result.accessToken || !result.user) {
        throw new Error('Google Sign-In failed. Please try again.');
      }
      if (result.user.roles.length !== 1 || result.user.roles[0] !== 'CUSTOMER') {
        await logoutCurrentSession(result.accessToken).catch(() => undefined);
        throw new Error('Use the Gmail address of an active Customer account.');
      }
      setSession({ accessToken: result.accessToken, user: result.user });
      navigate(getAuthRedirectTarget(returnTo, result.user.roles), { replace: true });
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error, 'Google Sign-In failed. Please try again.'));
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
        identity.renderButton(button, { theme: dark ? 'filled_black' : 'outline', size: 'large', locale });
      })
      .catch(() => { if (active) setErrorMessage('Google Sign-In failed. Please try again.'); });
    return () => {
      active = false;
      button.replaceChildren();
    };
  }, [clientId, dark, locale]);

  if (!clientId) return null;

  return (
    <Stack spacing={1.5} sx={{ mt: 2.5 }}>
      <Divider sx={{ color: 'var(--sdi-auth-muted, #526C66)', fontSize: '13px' }}>{t('Or')}</Divider>
      <Box
        ref={buttonRef}
        inert={disabled || pending}
        sx={{ alignSelf: 'center', maxWidth: '100%', minHeight: 40 }}
      />
      <Typography variant="caption" align="center" sx={{ color: 'var(--sdi-auth-muted, #526C66)' }}>
        {t(pending ? 'Completing Google Sign-In…' : 'Use the Gmail address you registered with.')}
      </Typography>
      {errorMessage && <Alert severity="error">{t(errorMessage)}</Alert>}
    </Stack>
  );
}
