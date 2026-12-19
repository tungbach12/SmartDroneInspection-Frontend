import { useEffect, useState } from 'react';
import { Alert, Stack, Typography } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';

import { getEffectiveNowMs, subscribeDemoClock } from '@/shared/utils/demoClock';

const DAY = 86_400_000;
const VIETNAM_OFFSET = 7 * 60 * 60 * 1000;
const vietnamDay = (ms: number) => Math.floor((ms + VIETNAM_OFFSET) / DAY);

export function PaymentDeadline({ dueAt }: { dueAt: string }) {
  const { t, formatDateTime } = useLocale();
  const due = Date.parse(dueAt);
  const [now, setNow] = useState(getEffectiveNowMs);

  useEffect(() => {
    if (!Number.isFinite(due)) return;
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const current = getEffectiveNowMs();
      setNow(current);
      const midnight = (vietnamDay(current) + 1) * DAY - VIETNAM_OFFSET;
      const next = current <= due ? Math.min(midnight, due + 1) : midnight;
      timer = window.setTimeout(refresh, next - current);
    }
    refresh();
    const unsubscribe = subscribeDemoClock(refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [due]);

  if (!Number.isFinite(due)) return null;
  const days = vietnamDay(due) - vietnamDay(now);
  const overdue = now > due;
  const label = () => {
    if (days === 0) return overdue ? t('Overdue by less than a day') : t('Payment is due today');
    if (days === 1) return t('1 day left to pay');
    if (days === -1) return t('1 day overdue');
    return (overdue ? t('{days} days overdue') : t('{days} days left to pay'))
      .replace('{days}', String(Math.abs(days)));
  };

  return (
    <Alert role="status" severity={overdue ? 'error' : days <= 3 ? 'warning' : 'info'}
      sx={{ borderRadius: '8px', '& .MuiAlert-message': { width: '100%' } }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>{label()}</Typography>
        <Typography component="time" dateTime={dueAt} variant="body2">
          {t('Payment deadline: {date} (Vietnam time)').replace(
            '{date}', formatDateTime(due, { timeZone: 'Asia/Ho_Chi_Minh' }),
          )}
        </Typography>
      </Stack>
    </Alert>
  );
}
