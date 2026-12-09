import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useQuery } from '@tanstack/react-query';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { StatusChip } from '@/shared/ui/StatusChip';
import {
  contractApi,
  contractQueryKeys,
  type ContractDepositHistoryItem,
  type ServiceRequestOccurrence,
} from '../api/contractApi';
import { resolvePaymentMethodLabel } from './managerRevenueLedger';

interface ContractDepositDetailDialogProps {
  deposit: ContractDepositHistoryItem | null;
  onClose: () => void;
  onViewReceipt: (deposit: ContractDepositHistoryItem, fileName: string) => void;
  onDownloadReceipt: (requestId: string, fileName: string) => void;
  onOpenContract: (requestId: string) => void;
}

function formatMoney(value: number | null | undefined, locale: string, currency = 'VND'): string {
  if (value == null) return '—';
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function getOccurrenceRemainingDue(
  occurrence: ServiceRequestOccurrence,
  fallbackRate: number | null,
): number {
  if (occurrence.payment?.balanceAmount != null) {
    return occurrence.payment.balanceAmount;
  }
  const total = occurrence.totalPrice ?? 0;
  const allocated =
    occurrence.depositAllocatedAmount ??
    occurrence.payment?.depositAmount ??
    (fallbackRate != null && fallbackRate > 0 ? Math.round((total * fallbackRate) / 100) : 0);
  return Math.max(0, total - allocated);
}

export function ContractDepositDetailDialog({
  deposit,
  onClose,
  onViewReceipt,
  onDownloadReceipt,
  onOpenContract,
}: ContractDepositDetailDialogProps) {
  const { locale, t, formatDateTime } = useLocale();
  const requestId = deposit?.requestId;

  const requestQuery = useQuery({
    queryKey: contractQueryKeys?.request
      ? contractQueryKeys.request(requestId ?? '')
      : ['contracts', 'request', requestId ?? ''],
    enabled: Boolean(requestId && typeof contractApi.getRequest === 'function'),
    queryFn: () => contractApi.getRequest(requestId as string),
  });

  if (!deposit) return null;

  const request = requestQuery.data;
  const allOccurrences = request?.occurrences ?? [];
  const activeOccurrences = allOccurrences.filter(
    (occ) => occ.status !== 'CANCELLED',
  );
  const occurrenceCount =
    allOccurrences.length > 0
      ? allOccurrences.length
      : Math.max(1, deposit.occurrenceCount ?? 1);

  const occurrenceTotalSum = allOccurrences.reduce(
    (sum, occ) => sum + (occ.totalPrice ?? 0),
    0,
  );
  const depositAmount = deposit.amount ?? 0;
  const contractTotal =
    (deposit.contractTotalAmount != null && deposit.contractTotalAmount > 0
      ? deposit.contractTotalAmount
      : null) ??
    (occurrenceTotalSum > 0 ? occurrenceTotalSum : null) ??
    (deposit.depositRate != null && deposit.depositRate > 0
      ? Math.round(depositAmount / (deposit.depositRate / 100))
      : null);

  const remainingTotal =
    contractTotal != null ? Math.max(0, contractTotal - depositAmount) : null;
  const remainingPaidSoFar = activeOccurrences.reduce((sum, occ) => {
    if ((occ.paymentStatus ?? '').toUpperCase() !== 'PAID') return sum;
    return sum + getOccurrenceRemainingDue(occ, deposit.depositRate);
  }, 0);
  const remainingUnpaid =
    remainingTotal != null ? Math.max(0, remainingTotal - remainingPaidSoFar) : null;

  const receiptFileName =
    deposit.receiptFileName ?? `contract-deposit-receipt-${deposit.requestId.slice(0, 8)}.pdf`;

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: {
            borderRadius: '12px',
            bgcolor: 'background.paper',
          },
        },
      }}
    >
      <DialogTitle sx={{ pr: 6 }}>
        <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700, display: 'block' }}>
          {t('Contract deposit & reconciliation')}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
          {deposit.assetName ?? t('Asset')}
          {deposit.customerName ? ` · ${deposit.customerName}` : ''}
        </Typography>
        <IconButton
          size="small"
          onClick={onClose}
          aria-label={t('Close')}
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2}>
          <Box
            sx={{
              p: 1.75,
              borderRadius: '10px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.default',
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              sx={{ justifyContent: 'space-between' }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  {deposit.depositRate != null
                    ? `${t('Upfront deposit')} (${deposit.depositRate}%)`
                    : t('Upfront deposit')}
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(depositAmount, locale, deposit.currency)}
                </Typography>
              </Box>
              <Box sx={{ textAlign: { sm: 'right' } }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  {t('Contract total (100%)')}
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(contractTotal, locale, deposit.currency)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {request?.requestType === 'ONE_TIME'
                    ? `${occurrenceCount} ${occurrenceCount > 1 ? t('flights') : t('flight')}`
                    : `${occurrenceCount} ${occurrenceCount > 1 ? t('occurrences') : t('occurrence')}`}
                </Typography>
              </Box>
            </Stack>
          </Box>

          <Stack spacing={0.9}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase' }}>
              {t('1. Upfront contract deposit')}
            </Typography>
            <DetailRow label={t('Status')} value={t('Deposit paid')} />
            <DetailRow
              label={t('Payment method')}
              value={resolvePaymentMethodLabel(deposit.depositMethod, t)}
            />
            <DetailRow label={t('Payment reference')} value={deposit.reference ?? '—'} monospace />
            <DetailRow
              label={t('Confirmed at')}
              value={deposit.confirmedAt ? formatDateTime(deposit.confirmedAt) : '—'}
            />
          </Stack>

          <Divider />

          <Stack spacing={1.25}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase' }}>
              {t('2. Remaining balance & settlement schedule')}
            </Typography>
            <DetailRow
              label={t('Expected remaining balance')}
              value={formatMoney(remainingTotal, locale, deposit.currency)}
            />
            {requestQuery.isLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5 }}>
                <CircularProgress size={20} />
              </Box>
            ) : (
              <>
                <DetailRow
                  label={t('Remaining balance collected')}
                  value={formatMoney(remainingPaidSoFar, locale, deposit.currency)}
                />
                <DetailRow
                  label={t('Awaiting settlement')}
                  value={formatMoney(remainingUnpaid, locale, deposit.currency)}
                />
                {activeOccurrences.length > 0 && (
                  <Stack spacing={0.75} sx={{ pt: 0.5 }}>
                    {activeOccurrences.map((occ) => {
                      const occPaid = (occ.paymentStatus ?? '').toUpperCase() === 'PAID';
                      const occDue = (occ.paymentStatus ?? '').toUpperCase() === 'PAYMENT_DUE';
                      const remainingDue = getOccurrenceRemainingDue(occ, deposit.depositRate);
                      return (
                        <Paper
                          key={occ.id}
                          variant="outlined"
                          sx={{
                            px: 1.5,
                            py: 1,
                            borderRadius: '8px',
                            borderColor: 'divider',
                            bgcolor: 'background.default',
                            boxShadow: 'none',
                          }}
                        >
                          <Stack
                            direction={{ xs: 'column', sm: 'row' }}
                            spacing={1}
                            sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
                          >
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 650 }}>
                                {request?.requestType === 'ONE_TIME'
                                  ? activeOccurrences.length <= 1
                                    ? t('Inspection flight')
                                    : `${t('Flight')} #${occ.occurrenceIndex}${occ.assetCode ? ` · ${occ.assetCode}` : ''}`
                                  : `${t('Occurrence')} #${occ.occurrenceIndex}`}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                {t('Order')}: {formatMoney(occ.totalPrice, locale, deposit.currency)} ·{' '}
                                {t('Remaining')}: {formatMoney(remainingDue, locale, deposit.currency)}
                              </Typography>
                            </Box>
                            <StatusChip
                              status={occPaid ? 'paid' : occDue ? 'payment_due' : 'pending'}
                              tone={occPaid ? 'success' : occDue ? 'warning' : 'default'}
                              label={
                                occPaid
                                  ? t('Paid')
                                  : occDue
                                    ? t('Payment Due')
                                    : t('Pending')
                              }
                            />
                          </Stack>
                        </Paper>
                      );
                    })}
                  </Stack>
                )}
              </>
            )}
          </Stack>

          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', pt: 0.5 }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<VisibilityOutlinedIcon fontSize="small" />}
              onClick={() => onViewReceipt(deposit, receiptFileName)}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
            >
              {t('View receipt')}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<DownloadRoundedIcon fontSize="small" />}
              onClick={() => onDownloadReceipt(deposit.requestId, receiptFileName)}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
            >
              {t('Download')}
            </Button>
          </Stack>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.75, justifyContent: 'space-between' }}>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          startIcon={<OpenInNewRoundedIcon fontSize="small" />}
          onClick={() => onOpenContract(deposit.requestId)}
          sx={{
            borderRadius: '8px',
            borderColor: 'divider',
            color: 'text.secondary',
            textTransform: 'none',
            fontWeight: 600,
          }}
        >
          {t('Open contract')}
        </Button>
        <Button size="small" onClick={onClose} sx={{ textTransform: 'none', fontWeight: 600 }}>
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function DetailRow({
  label,
  value,
  monospace = false,
}: {
  label: string;
  value: string;
  monospace?: boolean;
}) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          textAlign: 'right',
          fontWeight: 500,
          fontFamily: monospace ? 'monospace' : undefined,
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}
