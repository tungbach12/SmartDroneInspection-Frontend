import { Box } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';

const timeZone = 'Asia/Ho_Chi_Minh';

export function TransactionDateTime({ value }: { value: string | null }) {
  const { formatDate } = useLocale();
  if (!value) return <>—</>;

  return (
    <Box
      component="time"
      dateTime={value}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: '2px',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
        color: 'text.secondary',
        fontSize: '0.8125rem',
      }}
    >
      <span>{formatDate(value, { dateStyle: 'medium', timeZone })}</span>
      <Box
        component="span"
        sx={{
          fontSize: '12px',
          lineHeight: '16px',
          fontWeight: 400,
          color: (theme) => theme.palette.mode === 'dark' ? '#b0b8c4' : '#64748b',
        }}
      >
        {formatDate(value, { timeStyle: 'medium', hourCycle: 'h23', timeZone })}
      </Box>
    </Box>
  );
}
