import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import {
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Typography,
} from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export interface StakeholderSummaryRow {
  label: string;
  value: string;
  monospace?: boolean;
}

interface StakeholderSummaryDialogProps {
  open: boolean;
  onClose: () => void;
  displayName: string;
  avatarUrl?: string | null | undefined;
  roleLabel: string;
  subtitle: string;
  rows: StakeholderSummaryRow[];
  loading?: boolean;
}

/**
 * Shared read-only stakeholder modal (Customer / Inspector) matching the flat bordered
 * table layout in Request Overview so contract screens stay strictly non-editable.
 */
export function StakeholderSummaryDialog({
  open,
  onClose,
  displayName,
  avatarUrl,
  roleLabel,
  subtitle,
  rows,
  loading = false,
}: StakeholderSummaryDialogProps) {
  const { t } = useLocale();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: {
            borderRadius: '10px',
            boxShadow: 'none',
            border: '1px solid',
            borderColor: 'divider',
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
          py: 1.75,
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Avatar
            src={avatarUrl || undefined}
            alt={displayName}
            sx={{ width: 40, height: 40, fontWeight: 700, flexShrink: 0 }}
          >
            {displayName.slice(0, 1).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700 }}>
                {displayName}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={roleLabel}
                sx={{ height: 22, borderRadius: '6px', fontSize: '0.75rem', fontWeight: 600 }}
              />
            </Stack>
            <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block' }}>
              {subtitle}
            </Typography>
          </Box>
        </Stack>
        <IconButton size="small" aria-label={t('Close')} onClick={onClose}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      {loading && <LinearProgress sx={{ height: 2 }} />}

      <DialogContent sx={{ pt: 2.25, pb: 2 }}>
        <Box
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '8px',
            overflow: 'hidden',
          }}
        >
          <Table size="small" sx={{ tableLayout: { xs: 'fixed', sm: 'auto' } }}>
            <TableBody>
              {rows.map((row, index) => {
                const isLast = index === rows.length - 1;
                return (
                  <TableRow key={row.label}>
                    <TableCell
                      sx={{
                        width: { xs: '42%', sm: 185 },
                        fontWeight: 600,
                        color: 'text.secondary',
                        verticalAlign: 'top',
                        borderBottom: isLast ? 0 : undefined,
                      }}
                    >
                      {row.label}
                    </TableCell>
                    <TableCell
                      sx={{
                        borderBottom: isLast ? 0 : undefined,
                        fontFamily: row.monospace ? 'monospace' : undefined,
                        fontSize: row.monospace ? '0.8rem' : undefined,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {row.value}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button onClick={onClose} size="small" sx={{ textTransform: 'none', fontWeight: 600 }}>
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
