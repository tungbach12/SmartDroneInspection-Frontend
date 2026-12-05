import { Component, type MouseEvent, type ReactNode } from 'react';
import {
  Box,
  Button,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SearchOffRoundedIcon from '@mui/icons-material/SearchOffRounded';
import SystemUpdateAltRoundedIcon from '@mui/icons-material/SystemUpdateAltRounded';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { getPortalEntryPath } from '@/app/permissions/accessPolicy';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { isChunkLoadError } from './lazyWithRetry';

export interface RouteErrorViewProps {
  error: unknown;
  onReload?: (() => void) | undefined;
  onNavigateHome?: ((path: string) => void) | undefined;
}

export function RouteErrorView({
  error,
  onReload,
  onNavigateHome,
}: RouteErrorViewProps) {
  const { t } = useLocale();
  const theme = useTheme();
  const status = useAuthStore((s) => s.status);
  const roles = useAuthStore((s) => s.roles);

  const isAuthenticated = status === 'authenticated' && roles.length > 0;
  const homePath = isAuthenticated ? getPortalEntryPath(roles) : '/';

  const isChunkError = isChunkLoadError(error);
  const isNotFound = !isChunkError && isRouteErrorResponse(error) && error.status === 404;

  const accentColor = isChunkError
    ? theme.palette.info.main
    : isNotFound
      ? theme.palette.warning.main
      : theme.palette.error.main;

  const eyebrow = isChunkError
    ? t('App update')
    : isNotFound
      ? t('404 · Not found')
      : t('Application error');

  const title = isChunkError
    ? t('A new version is available')
    : isNotFound
      ? t('Page not found')
      : t('We could not open this screen');

  const description = isChunkError
    ? t(
        'SmartDroneInspection was updated while this tab was open. Reload the page to continue with the latest version.',
      )
    : isNotFound
      ? t('The page you opened does not exist or may have moved.')
      : t(
          'An unexpected error prevented this page from rendering. Reload the page or return to home.',
        );

  const StatusIcon = isChunkError
    ? SystemUpdateAltRoundedIcon
    : isNotFound
      ? SearchOffRoundedIcon
      : ErrorOutlineRoundedIcon;

  const handleReload = () => {
    if (onReload) {
      onReload();
      return;
    }
    window.location.reload();
  };

  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigateHome) return;
    event.preventDefault();
    onNavigateHome(homePath);
  };

  const reloadButton = (
    <Button
      type="button"
      variant={isNotFound ? 'outlined' : 'contained'}
      startIcon={<RefreshRoundedIcon />}
      onClick={handleReload}
      sx={{ borderRadius: '8px', minHeight: 40, fontWeight: 600 }}
    >
      {t('Reload page')}
    </Button>
  );

  const homeButton = (
    <Button
      component="a"
      href={homePath}
      variant={isNotFound ? 'contained' : 'outlined'}
      startIcon={<HomeRoundedIcon />}
      onClick={handleHomeClick}
      sx={{ borderRadius: '8px', minHeight: 40, fontWeight: 600 }}
    >
      {t('Back to home')}
    </Button>
  );

  return (
    <Box
      role="alert"
      sx={{
        minHeight: '100vh',
        width: '100%',
        display: 'grid',
        placeItems: 'center',
        px: { xs: 2, sm: 3 },
        py: 4,
        bgcolor: 'background.default',
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          width: '100%',
          maxWidth: 480,
          p: { xs: 3, sm: 4 },
          borderRadius: '12px',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          boxShadow: 'none',
        }}
      >
        <Stack spacing={2.5}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 44,
                height: 44,
                flexShrink: 0,
                borderRadius: '10px',
                display: 'grid',
                placeItems: 'center',
                bgcolor: alpha(accentColor, 0.1),
                color: accentColor,
              }}
            >
              <StatusIcon fontSize="small" />
            </Box>
            <Typography
              variant="overline"
              sx={{
                color: accentColor,
                fontWeight: 700,
                letterSpacing: '0.06em',
                lineHeight: 1.3,
              }}
            >
              {eyebrow}
            </Typography>
          </Stack>

          <Stack spacing={1}>
            <Typography
              variant="h4"
              component="h1"
              sx={{
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: 'text.primary',
              }}
            >
              {title}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                color: 'text.secondary',
                lineHeight: 1.6,
              }}
            >
              {description}
            </Typography>
          </Stack>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ pt: 0.5 }}>
            {isNotFound ? (
              <>
                {homeButton}
                {reloadButton}
              </>
            ) : (
              <>
                {reloadButton}
                {homeButton}
              </>
            )}
          </Stack>
        </Stack>
      </Paper>
    </Box>
  );
}

export function RouteErrorFallback({
  onReload,
  onNavigateHome,
}: Omit<RouteErrorViewProps, 'error'>) {
  const error = useRouteError();
  return (
    <RouteErrorView
      error={error}
      onReload={onReload}
      onNavigateHome={onNavigateHome}
    />
  );
}

interface AppErrorBoundaryProps {
  children: ReactNode;
  onReload?: (() => void) | undefined;
  onNavigateHome?: ((path: string) => void) | undefined;
}

interface AppErrorBoundaryState {
  error: unknown;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return { error };
  }

  override render() {
    if (this.state.error !== null) {
      return (
        <RouteErrorView
          error={this.state.error}
          onReload={this.props.onReload}
          onNavigateHome={this.props.onNavigateHome}
        />
      );
    }
    return this.props.children;
  }
}
