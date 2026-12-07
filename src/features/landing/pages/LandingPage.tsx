import { useEffect } from 'react';
import { Box, Button, Link, Stack, Typography } from '@mui/material';
import NorthEastIcon from '@mui/icons-material/NorthEast';
import FlightTakeoffIcon from '@mui/icons-material/FlightTakeoff';
import DocumentScannerOutlined from '@mui/icons-material/DocumentScannerOutlined';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import LanguageRounded from '@mui/icons-material/LanguageRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { LOGIN_PAGES } from '@/features/auth/utils/loginAudience';
import { NextAdminLogoMark } from '@/shared/ui/NextAdminIcons';
import { LANDING_PATHS, type LandingAudience } from '../landingAudience';

const services = [
  {
    number: '01',
    title: 'Inspect hard-to-reach areas',
    description:
      'Check rooftops, high-rise facades, curtain walls, and mechanical penthouses safely without stopping your daily operations.',
    Icon: FlightTakeoffIcon,
  },
  {
    number: '02',
    title: 'Find damage early with AI',
    description:
      'Detect cracks, concrete leaks, and rust early before small defects turn into expensive structural failures.',
    Icon: DocumentScannerOutlined,
  },
  {
    number: '03',
    title: 'Centralized asset records',
    description:
      'Access your inspection history, high-res photos, and official engineering reports online anytime, in one secure portal.',
    Icon: AccountTreeIcon,
  },
  {
    number: '04',
    title: 'Certified tamper-proof reports',
    description:
      'Receive official stamped engineering deliverables accepted by regulators and insurers, with transparent fee settlement.',
    Icon: TaskAltIcon,
  },
];

const navLinks = [
  { label: 'Services', href: '#services' },
  { label: 'About us', href: '#about' },
  { label: 'How it works', href: '#how-it-works' },
];

const customerRegistrationPath = '/register';
const inspectorRegistrationPath = '/inspector/register';

const actionSx = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 1,
  minHeight: 46,
  px: 2.75,
  borderRadius: 0,
  bgcolor: '#2B84EB',
  color: '#FFFFFF',
  fontSize: 13.5,
  fontWeight: 600,
  textDecoration: 'none',
  boxShadow: '0 2px 10px rgba(43, 132, 235, 0.20)',
  transition: 'background-color 160ms ease, box-shadow 160ms ease',
  '&:hover': {
    bgcolor: '#1F71D4',
    boxShadow: '0 4px 14px rgba(43, 132, 235, 0.28)',
  },
  '&:focus-visible': { outline: '2px solid #38BDF8', outlineOffset: 3 },
};

export default function LandingPage({ audience }: { audience?: LandingAudience }) {
  const { locale, setLocale, t } = useLocale();
  const homePath = audience ? LANDING_PATHS[audience] : '/';
  const signInPath = audience ? LOGIN_PAGES[audience].path : LOGIN_PAGES.customer.path;
  const signUpPath = audience === 'inspector' ? inspectorRegistrationPath : customerRegistrationPath;
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'SDI';
    if (!window.sessionStorage.getItem('sdi_locale_explicit')) {
      setLocale('en');
    }

    return () => {
      document.title = previousTitle;
    };
  }, [setLocale]);

  return (
    <Box
      sx={{
        minHeight: '100vh',
        overflowX: 'hidden',
        bgcolor: '#050605',
        color: '#f5f5f3',
        fontFamily: '"Geist Sans", sans-serif',
      }}
    >
      <Box
        component="header"
        sx={{
          position: 'absolute',
          zIndex: 2,
          inset: '0 0 auto',
          px: { xs: 1.5, sm: 2.5, md: 6 },
          py: { xs: 2, md: 2.5 },
        }}
      >
        <Box
          sx={{
            maxWidth: 1440,
            mx: 'auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: { xs: 1, sm: 2, md: 3 },
          }}
        >
          <Link
            href={homePath}
            underline="none"
            aria-label={t('SDI home')}
            sx={{ color: '#fff', fontSize: 15, fontWeight: 650, letterSpacing: '-0.04em' }}
          >
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
              <NextAdminLogoMark width={34} height={34} />
              <Typography component="span" sx={{ color: 'inherit', fontWeight: 'inherit', letterSpacing: 'inherit' }}>
                SDI
              </Typography>
            </Stack>
          </Link>
          <Stack
            component="nav"
            direction="row"
            spacing={{ xs: 2, md: 4 }}
            aria-label={t('Main navigation')}
            sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center' }}
          >
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                underline="none"
                sx={{
                  color: 'rgba(255,255,255,.66)',
                  fontSize: 11,
                  fontWeight: 550,
                  letterSpacing: '.1em',
                  textTransform: 'uppercase',
                  '&:hover': { color: '#fff' },
                }}
              >
                {t(item.label)}
              </Link>
            ))}
          </Stack>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <Button
              size="small"
              aria-label={t('Language')}
              title={locale === 'en' ? 'Tiếng Việt' : 'English'}
              onClick={() => {
                const next = locale === 'en' ? 'vi' : 'en';
                setLocale(next);
                window.sessionStorage.setItem('sdi_locale_explicit', 'true');
              }}
              sx={{
                minWidth: 'auto',
                px: 1.25,
                py: 0.6,
                color: 'rgba(255,255,255,.75)',
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '.06em',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.6,
                transition: 'color .15s ease, background-color .15s ease',
                '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,.08)' },
              }}
            >
              <LanguageRounded sx={{ fontSize: 16 }} />
              {locale === 'en' ? 'VI' : 'EN'}
            </Button>
            <Link
              href={signInPath}
              underline="none"
              sx={{
                color: 'rgba(255,255,255,.8)',
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: '.04em',
                px: 1.75,
                py: 0.9,
                borderRadius: '6px',
                transition: 'color .15s ease, background-color .15s ease',
                '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,.08)' },
              }}
            >
              {t('Sign in')}
            </Link>
            <Box
              component="a"
              href={signUpPath}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 36,
                px: 2.25,
                bgcolor: '#ffffff',
                color: '#0c1110',
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: '.03em',
                textDecoration: 'none',
                borderRadius: '6px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.18)',
                transition: 'background-color .15s ease, opacity .15s ease',
                '&:hover': {
                  bgcolor: '#e8eaed',
                },
              }}
            >
              {t('Sign up')}
            </Box>
          </Stack>
        </Box>
      </Box>

      <Box
        component="section"
        sx={{
          minHeight: '100vh',
          '@supports (height: 100svh)': { minHeight: '100svh' },
          position: 'relative',
          display: 'flex',
          alignItems: 'flex-end',
          px: { xs: 3, md: 8 },
          pt: { xs: 15, md: 20 },
          pb: { xs: 9, md: 14 },
          isolation: 'isolate',
          overflow: 'hidden',
          backgroundImage: 'linear-gradient(90deg, rgba(3,5,4,.78) 0%, rgba(3,5,4,.46) 43%, rgba(3,5,4,.12) 100%), linear-gradient(0deg, rgba(3,5,4,.32) 0%, rgba(3,5,4,.04) 55%), url(/images/landing/akor-drone-hero.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center 48%',
          backgroundRepeat: 'no-repeat',
          '&::after': {
            content: '""',
            position: 'absolute',
            inset: 0,
            zIndex: -1,
            background: 'radial-gradient(ellipse at 72% 38%, rgba(46,51,48,.46), transparent 42%), linear-gradient(90deg, rgba(3,5,4,.18) 0%, rgba(3,5,4,.03) 65%, rgba(3,5,4,.28) 100%)',
          },
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 1440, mx: 'auto', position: 'relative' }}>
          <Typography
            component="h1"
            sx={{
              maxWidth: 1050,
              fontSize: 'clamp(52px, 6.7vw, 88px)',
              fontWeight: 400,
              lineHeight: 0.98,
              letterSpacing: '-0.065em',
              textWrap: 'balance',
            }}
          >
            {t('Clearer asset inspections')}
            <br />
            {t('with drones and AI.')}
          </Typography>
          <Typography
            sx={{
              maxWidth: 580,
              mt: 3,
              color: 'rgba(255,255,255,.76)',
              fontSize: { xs: 14, md: 16 },
              lineHeight: 1.7,
            }}
          >
            {t('Inspect your building rooftops, facades, and high-rise structures without dangerous climbing or costly scaffolding. Receive detailed photo reports and certified defect findings in days, not weeks.')}
          </Typography>
          <Stack direction="row" spacing={3} sx={{ alignItems: 'center', mt: 3.5, flexWrap: 'wrap', rowGap: 2 }}>
            <Box component="a" href="/register" sx={actionSx}>
              {t('Get a consultation')} <NorthEastIcon sx={{ fontSize: 16 }} />
            </Box>
            <Link
              href="#how-it-works"
              underline="none"
              sx={{
                color: '#f5f5f3',
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: '.12em',
                textTransform: 'uppercase',
                borderBottom: '1px solid #2B84EB',
                pb: 0.5,
              }}
            >
              {t('How it works')}
            </Link>
          </Stack>
        </Box>
      </Box>

      <Box
        id="services"
        component="section"
        sx={{
          minHeight: '100vh',
          '@supports (height: 100svh)': { minHeight: '100svh' },
          display: 'flex',
          alignItems: 'center',
          bgcolor: '#f5f5f3',
          color: '#111310',
          px: { xs: 3, md: 8 },
          py: { xs: 7, md: 8 },
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 1440, mx: 'auto' }}>
          <Typography
            sx={{
              color: '#868a83',
              fontSize: 10,
              letterSpacing: '.22em',
              textTransform: 'uppercase',
              pb: 2,
              borderBottom: '1px solid #d9dbd6',
            }}
          >
            {t('What we do')}
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '0.86fr 1.5fr' },
              columnGap: { xs: 5, md: 10 },
              rowGap: 5,
              alignItems: 'center',
              pt: { xs: 5, md: 6 },
            }}
          >
            <Box>
              <Typography
                component="h2"
                sx={{
                  maxWidth: 440,
                  fontSize: 'clamp(34px, 4.4vw, 58px)',
                  fontWeight: 450,
                  lineHeight: 1.02,
                  letterSpacing: '-.06em',
                  textWrap: 'balance',
                }}
              >
                {t('One platform for the assets you’re responsible for.')}
              </Typography>
              <Box component="a" href="/register" sx={{ ...actionSx, mt: 3.5 }}>
                {t('Get a consultation')} <NorthEastIcon sx={{ fontSize: 16 }} />
              </Box>
            </Box>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                borderTop: { xs: '1px solid #d9dbd6', sm: 0 },
              }}
            >
              {services.map((item, index) => (
                <Box
                  key={item.number}
                  sx={{
                    minHeight: { xs: 0, sm: 260 },
                    py: { xs: 3, sm: 3 },
                    px: { xs: 0, sm: 4 },
                    borderTop: { xs: '0', sm: '1px solid #d9dbd6' },
                    borderLeft: { xs: 0, sm: index % 2 === 1 ? '1px solid #d9dbd6' : 0 },
                    borderBottom: { xs: '1px solid #d9dbd6', sm: index < 2 ? 0 : '1px solid #d9dbd6' },
                  }}
                >
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 54,
                      height: 54,
                      mb: 2.5,
                      display: 'grid',
                      placeItems: 'center',
                      bgcolor: '#EFF6FF',
                      color: '#2B84EB',
                    }}
                  >
                    <item.Icon sx={{ fontSize: 29, strokeWidth: 1 }} />
                  </Box>
                  <Typography sx={{ color: '#a5a8a2', fontSize: 10, letterSpacing: '.1em' }}>
                    {item.number}
                  </Typography>
                  <Typography component="h3" sx={{ mt: 1.5, fontSize: 19, fontWeight: 550, lineHeight: 1.2, letterSpacing: '-.04em' }}>
                    {t(item.title)}
                  </Typography>
                  <Typography sx={{ mt: 1.25, maxWidth: 270, color: '#777b75', fontSize: 12, lineHeight: 1.65 }}>
                    {t(item.description)}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </Box>

      <Box
        id="about"
        component="section"
        sx={{
          minHeight: '100vh',
          '@supports (height: 100svh)': { minHeight: '100svh' },
          display: 'flex',
          alignItems: 'center',
          bgcolor: '#050605',
          color: '#f5f5f3',
          px: { xs: 3, md: 8 },
          py: { xs: 7, md: 8 },
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 1440, mx: 'auto' }}>
          <Typography sx={{ color: '#777b75', fontSize: 10, letterSpacing: '.22em', textTransform: 'uppercase', pb: 2, borderBottom: '1px solid #252724' }}>
            {t('About us')}
          </Typography>
          <Box
            id="how-it-works"
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: { xs: 5, md: 8 },
              pt: { xs: 5, md: 8 },
              alignItems: 'stretch',
            }}
          >
            <Box
              sx={{
                minHeight: { xs: 320, md: 500 },
                position: 'relative',
                overflow: 'hidden',
                display: 'grid',
                alignItems: 'end',
                borderRight: { md: '1px solid #252724' },
                pr: { md: 8 },
                bgcolor: '#111411',
              }}
            >
              <Box
                component="img"
                src="/images/landing/ai-defect-review.jpg"
                alt={t('Illustrative AI-assisted inspection highlighting a possible concrete crack and surface corrosion')}
                sx={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center',
                  filter: 'brightness(.94) saturate(.86)',
                }}
              />
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(0deg, rgba(3,5,4,.7) 0%, rgba(3,5,4,.08) 44%, transparent 76%)',
                }}
              />
              <Box sx={{ position: 'relative', left: { xs: 14, md: 30 }, bottom: { xs: 14, md: 30 }, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#38BDF8', boxShadow: '0 0 10px rgba(56,189,248,.78)' }} />
                <Typography sx={{ color: 'rgba(255,255,255,.8)', fontSize: 9, letterSpacing: '.14em', textTransform: 'uppercase' }}>
                  {t('Illustrative AI confidence — not a risk score')}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', py: { md: 3 }, maxWidth: 570 }}>
              <Typography
                component="h2"
                sx={{ fontSize: 'clamp(34px, 4.3vw, 58px)', fontWeight: 430, lineHeight: 1.03, letterSpacing: '-.065em', textWrap: 'balance' }}
              >
                {t('Technology brings it into view. People decide what it means.')}
              </Typography>
              <Typography sx={{ mt: 3, maxWidth: 510, color: 'rgba(255,255,255,.7)', fontSize: 14, lineHeight: 1.8 }}>
                {t('Stop guessing damage from the ground or waiting weeks for scaffolding. Get crystal-clear aerial photos of your entire asset, reviewed by certified experts, so you get accurate condition assessments you can trust.')}
              </Typography>
              <Box component="a" href="/register" sx={{ ...actionSx, mt: 3.5, alignSelf: 'flex-start' }}>
                {t('See how the platform works')} <NorthEastIcon sx={{ fontSize: 16 }} />
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      <Box
        component="section"
        aria-labelledby="partner-inspector-heading"
        sx={{
          bgcolor: '#fff',
          color: '#111310',
          px: { xs: 3, md: 8 },
          py: { xs: 6, md: 8 },
        }}
      >
        <Box
          sx={{
            maxWidth: 1440,
            mx: 'auto',
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.2fr) minmax(0, 1fr)' },
            border: '1px solid #d9dbd6',
          }}
        >
          <Box sx={{ alignSelf: 'center', p: { xs: 3, sm: 5, lg: 7 } }}>
            <Typography
              id="partner-inspector-heading"
              component="h2"
              sx={{
                fontSize: 'clamp(28px, 4vw, 52px)',
                fontWeight: 450,
                lineHeight: 1.07,
                letterSpacing: '-.055em',
                textWrap: 'balance',
              }}
            >
              {t('Become a Partner Inspector')}
            </Typography>
            <Typography sx={{ mt: 2, maxWidth: 510, color: '#555a53', fontSize: 14, lineHeight: 1.75 }}>
              {t('Use your drone piloting skills to inspect buildings with SDI.')}
            </Typography>
            <Box
              component="a"
              href={customerRegistrationPath}
              sx={{
                ...actionSx,
                mt: 3.5,
                bgcolor: '#1f63b6',
                '&:hover': { bgcolor: '#1a5297' },
                '&:focus-visible': { outline: '2px solid #1f63b6', outlineOffset: 3 },
              }}
            >
              {t('Create an account')}
              <NorthEastIcon data-glass-icon="true" sx={{ fontSize: 16 }} />
            </Box>
          </Box>
          <Box sx={{ position: 'relative', minHeight: { xs: 180, sm: 240, md: 320 } }}>
            <Box
              component="img"
              src="/images/landing/inspection-context.jpg"
              alt=""
              loading="lazy"
              sx={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: '32% center',
              }}
            />
          </Box>
        </Box>
      </Box>

      <Box
        component="footer"
        sx={{
          minHeight: { xs: 220, md: 260 },
          px: { xs: 3, md: 8 },
          py: { xs: 4, md: 5 },
          bgcolor: '#050605',
          borderTop: '1px solid #252724',
          display: 'flex',
          alignItems: 'stretch',
        }}
      >
        <Box
          sx={{
            width: '100%',
            maxWidth: 1440,
            mx: 'auto',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 5,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', md: 'center' },
              flexDirection: { xs: 'column', md: 'row' },
              gap: 4,
            }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <NextAdminLogoMark width={38} height={38} />
              <Typography sx={{ color: '#f5f5f3', fontSize: 18, fontWeight: 650, letterSpacing: '-.04em' }}>
                SDI
              </Typography>
            </Stack>
            <Stack
              component="nav"
              aria-label={t('Footer navigation')}
              direction="row"
              spacing={{ xs: 2, md: 3.5 }}
              sx={{ flexWrap: 'wrap', rowGap: 1.5 }}
            >
              {navLinks.map((item) => (
                <Link key={item.href} href={item.href} underline="none" sx={{ color: '#858982', fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase', '&:hover': { color: '#fff' } }}>
                  {t(item.label)}
                </Link>
              ))}
              <Link href={signInPath} underline="none" sx={{ color: '#858982', fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase', '&:hover': { color: '#fff' } }}>
                {t('Sign in')}
              </Link>
            </Stack>
          </Box>
          <Typography sx={{ color: '#686c66', fontSize: 12 }}>
            {t('© 2026 SDI. All rights reserved.')}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
