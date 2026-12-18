import type { PropsWithChildren, ReactNode } from 'react';
import { Box, Link, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { NextAdminLogoMark } from '@/shared/ui/NextAdminIcons';
import { AUTH_PRIMARY_COLOR, AUTH_PRIMARY_HOVER } from '../utils/authTheme';
import { DroneScene3D } from './DroneScene3D';

function BrandLogo() {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.15 }}>
      <NextAdminLogoMark width={32} height={32} style={{ display: 'block' }} />
      <Typography
        sx={{
          fontSize: '20px',
          fontWeight: 700,
          letterSpacing: '-0.03em',
          color: 'var(--sdi-auth-text, #18181B)',
          fontFamily: 'inherit',
        }}
      >
        SDI<Box component="span" sx={{ color: AUTH_PRIMARY_COLOR }}>.</Box>
      </Typography>
    </Box>
  );
}

interface AuthPageLayoutProps extends PropsWithChildren {
  eyebrow?: string;
  title: string;
  description?: string | null;
  subtitleText?: string;
  subtitleLinkText?: string;
  subtitleLinkTo?: string;
  backLabel?: string;
  backTo?: string;
  heroTagline?: { line1: string; line2: string };
  footer?: ReactNode;
  workspaceCopy?: { sideLabel: string; sideTitle: string; sideBody: string };
  sideLabels?: readonly string[];
  formMaxWidth?: number | string;
  followColorScheme?: boolean;
}

export function AuthPageLayout({
  eyebrow,
  title,
  description,
  subtitleText,
  subtitleLinkText,
  subtitleLinkTo,
  backLabel = 'Back to website',
  backTo = '/',
  heroTagline = {
    line1: 'Autonomous Aerial Inspection',
    line2: 'Precision 3D Infrastructure Telemetry',
  },
  footer,
  formMaxWidth = '400px',
  followColorScheme = false,
  children,
}: AuthPageLayoutProps) {
  return (
    <Box
      component="main"
      sx={(theme) => ({
        minHeight: '100vh',
        width: '100%',
        bgcolor: 'var(--sdi-auth-surface, #FFFFFF)',
        colorScheme: 'light',
        ...(followColorScheme && theme.applyStyles('dark', {
          colorScheme: 'dark',
          '--sdi-auth-surface': 'var(--mui-palette-background-paper)',
          '--sdi-auth-field': 'var(--mui-palette-background-default)',
          '--sdi-auth-text': 'var(--mui-palette-text-primary)',
          '--sdi-auth-muted': 'var(--mui-palette-text-secondary)',
          '--sdi-auth-outline': 'var(--mui-palette-divider)',
          '--sdi-auth-link': '#8EC5FF',
          '--sdi-auth-error': 'var(--mui-palette-error-main)',
        })),
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '60fr 40fr', lg: '64fr 36fr' },
        alignItems: 'stretch',
        fontFamily: 'var(--lytic-font, "Geist Sans", sans-serif)',
      })}
    >
      {/* Left Pane: Interactive Three.js 3D Drone Inspection Animation */}
      <DroneScene3D
        backLabel={backLabel}
        backTo={backTo}
        heroTagline={heroTagline}
      />

      {/* Right Pane: Clean Form */}
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          px: { xs: 2.5, sm: 3.5, md: 4, lg: 4.5 },
          py: { xs: 3, md: 4 },
          bgcolor: 'var(--sdi-auth-surface, #FFFFFF)',
          color: 'var(--sdi-auth-text, #0F172A)',
        }}
      >
        <Box sx={{ width: '100%', maxWidth: formMaxWidth }}>
          {/* Top-Left Brand Logo */}
          <Box sx={{ mb: 3.5 }}>
            <Link
              component={RouterLink}
              to="/"
              underline="none"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                transition: 'opacity 0.2s ease',
                '&:hover': { opacity: 0.85 },
              }}
            >
              <BrandLogo />
            </Link>
          </Box>

          {/* Left-Aligned Bold Heading & Subtitle */}
          <Box sx={{ mb: 3 }}>
            {eyebrow && (
              <Typography
                sx={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.09em',
                  color: AUTH_PRIMARY_COLOR,
                  mb: 0.75,
                }}
              >
                {eyebrow}
              </Typography>
            )}
            <Typography
              component="h1"
              sx={{
                fontSize: { xs: '28px', sm: '32px' },
                fontWeight: 700,
                letterSpacing: '-0.03em',
                color: 'var(--sdi-auth-text, #18181B)',
                lineHeight: 1.2,
                mb: 0.75,
              }}
            >
              {title}
            </Typography>
            {description !== null && (
              <Typography sx={{ fontSize: '14px', color: 'var(--sdi-auth-muted, #64748B)', lineHeight: 1.5 }}>
                {description || 'Enter to get unlimited access to data & information.'}
              </Typography>
            )}
          </Box>

          {/* Form Fields & Primary Submit Button */}
          <Box>{children}</Box>

          {/* Bottom Register/Login Switch Link */}
          {subtitleText && (
            <Typography
              sx={{
                mt: 3,
                textAlign: 'center',
                fontSize: '13.5px',
                color: 'var(--sdi-auth-text, #0F172A)',
                fontWeight: 500,
              }}
            >
              {subtitleText}{' '}
              {subtitleLinkText && subtitleLinkTo && (
                <Link
                  component={RouterLink}
                  to={subtitleLinkTo}
                  underline="hover"
                  sx={{
                    color: `var(--sdi-auth-link, ${AUTH_PRIMARY_COLOR})`,
                    fontWeight: 600,
                    transition: 'color 0.2s ease',
                    '&:hover': { color: `var(--sdi-auth-link, ${AUTH_PRIMARY_HOVER})` },
                  }}
                >
                  {subtitleLinkText}
                </Link>
              )}
            </Typography>
          )}

          {footer && (
            <Box sx={{ pt: 2, textAlign: 'center' }}>
              {footer}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}
