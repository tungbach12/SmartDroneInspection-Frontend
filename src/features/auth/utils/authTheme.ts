export const AUTH_PRIMARY_COLOR = '#2B84EB';
export const AUTH_PRIMARY_HOVER = '#1F71D4';

export const DEFAULT_AUTH_HERO_TAGLINE = {
  line1: 'Smart Drone Infrastructure Inspection',
  line2:
    'AI-assisted defect detection, certified field evidence, and inspection reports in one unified platform.',
} as const;

export const authPrimaryButtonSx = {
  minHeight: 48,
  borderRadius: '10px',
  bgcolor: AUTH_PRIMARY_COLOR,
  fontSize: '15px',
  fontWeight: 600,
  textTransform: 'none',
  color: '#FFFFFF',
  boxShadow: '0 2px 10px rgba(43, 132, 235, 0.20)',
  transition: 'all 0.2s ease',
  '&:hover': {
    bgcolor: AUTH_PRIMARY_HOVER,
    boxShadow: '0 4px 14px rgba(43, 132, 235, 0.26)',
  },
} as const;

export const authInputSx = {
  '& .MuiOutlinedInput-root': {
    '--sdi-auth-input-bg': 'var(--sdi-auth-field, #F3F5F8)',
    bgcolor: 'var(--sdi-auth-input-bg)',
    borderRadius: '10px',
    color: 'var(--sdi-auth-text, #0F172A)',
    fontSize: '14px',
    '& fieldset': {
      borderColor: 'var(--sdi-auth-outline, #E2E8F0)',
      transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
    },
    '&:hover fieldset': {
      borderColor: 'var(--sdi-auth-muted, #CBD5E1)',
    },
    '&.Mui-focused': {
      '--sdi-auth-input-bg': 'var(--sdi-auth-surface, #FFFFFF)',
    },
    '& .MuiInputBase-input:-webkit-autofill': {
      WebkitBoxShadow: '0 0 0 100px var(--sdi-auth-input-bg) inset',
      WebkitTextFillColor: 'var(--sdi-auth-text, #0F172A)',
      caretColor: 'var(--sdi-auth-text, #0F172A)',
    },
    '&.Mui-focused fieldset': {
      borderColor: AUTH_PRIMARY_COLOR,
      borderWidth: '1.5px',
      boxShadow: '0 0 0 3px rgba(43, 132, 235, 0.12)',
    },
  },
  '& .MuiInputLabel-root': {
    color: 'var(--sdi-auth-muted, #52525B)',
    fontSize: '14px',
    '&.Mui-focused': {
      color: `var(--sdi-auth-link, ${AUTH_PRIMARY_COLOR})`,
    },
  },
  '& .MuiInputBase-input': {
    py: '13.5px',
    fontSize: '14px',
    '&::placeholder': {
      color: 'var(--sdi-auth-muted, #94A3B8)',
      opacity: 1,
    },
  },
  '& .MuiFormHelperText-root': {
    color: 'var(--sdi-auth-error, #DC2626)',
    fontSize: '12px',
    mx: 0.5,
    mt: 0.5,
  },
} as const;
