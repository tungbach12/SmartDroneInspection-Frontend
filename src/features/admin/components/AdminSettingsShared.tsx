import { useContext, useEffect, type ReactNode } from 'react';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export function SettingsRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(280px, 380px)' },
        gap: { xs: 1.5, md: 4 },
        alignItems: { xs: 'stretch', md: 'start' },
        px: { xs: 2, sm: 3 },
        py: { xs: 2, sm: 2.5 },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', color: 'text.primary' }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 520 }}>
          {description}
        </Typography>
      </Box>
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Box>
  );
}

function DataRouterLeaveBlocker({ isDirty }: { isDirty: boolean }) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const blocker = useBlocker(isDirty);

  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      title={vi ? 'Có thay đổi chưa lưu' : 'Unsaved changes'}
      message={
        vi
          ? 'Bạn có thay đổi chưa lưu. Rời khỏi trang này và hủy các chỉnh sửa?'
          : 'You have unsaved changes. Leave this page and discard your edits?'
      }
      confirmLabel={vi ? 'Rời trang' : 'Leave page'}
      cancelLabel={vi ? 'Ở lại' : 'Stay'}
      confirmColor="warning"
      onCancel={() => blocker.reset?.()}
      onConfirm={() => blocker.proceed?.()}
    />
  );
}

export function UnsavedSettingsGuard({ isDirty }: { isDirty: boolean }) {
  const hasDataRouter = useContext(UNSAFE_DataRouterContext) !== null;

  useEffect(() => {
    if (!isDirty) return undefined;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  if (!hasDataRouter) {
    return null;
  }

  return <DataRouterLeaveBlocker isDirty={isDirty} />;
}
