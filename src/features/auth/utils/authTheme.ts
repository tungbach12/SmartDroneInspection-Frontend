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
    bgcolor: '#F3F5F8',
    borderRadius: '10px',
    color: '#0F172A',
    fontSize: '14px',
    '& fieldset': {
      borderColor: '#E2E8F0',
      transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
    },
    '&:hover fieldset': {
      borderColor: '#CBD5E1',
    },
    '&.Mui-focused': {
      bgcolor: '#FFFFFF',
    },
    '&.Mui-focused fieldset': {
      borderColor: AUTH_PRIMARY_COLOR,
      borderWidth: '1.5px',
      boxShadow: '0 0 0 3px rgba(43, 132, 235, 0.12)',
    },
  },
  '& .MuiInputLabel-root': {
    color: '#52525B',
    fontSize: '14px',
    '&.Mui-focused': {
      color: AUTH_PRIMARY_COLOR,
    },
  },
  '& .MuiInputBase-input': {
    py: '13.5px',
    fontSize: '14px',
    '&::placeholder': {
      color: '#94A3B8',
      opacity: 1,
    },
  },
  '& .MuiFormHelperText-root': {
    color: '#DC2626',
    fontSize: '12px',
    mx: 0.5,
    mt: 0.5,
  },
} as const;
