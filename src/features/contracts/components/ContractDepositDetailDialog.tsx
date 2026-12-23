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
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import { useQuery } from '@tanstack/react-query';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { StatusChip } from '@/shared/ui/StatusChip';
import {
  contractApi,
  contractQueryKeys,
  type ContractDepositHistoryItem,
  type ServiceRequestOccurrence,
} from '../api/contractApi';
import { buildDepositReceiptFileName, money } from './finance/financeFormatters';
import { resolvePaymentMethodLabel } from './managerRevenueLedger';

interface ContractDepositDetailDialogProps {
  deposit: ContractDepositHistoryItem | null;
  onClose: () => void;
  onDownloadReceipt: (requestId: string, fileName: string) => void;
  onOpenContract: (requestId: string) => void;
  onDownloadOccurrenceBill?: ((occurrence: ServiceRequestOccurrence) => void) | undefined;
  onDownloadStatement?: ((requestId: string) => void) | undefined;
  onOpenOccurrenceSettlement?: ((inspectionId: string) => void) | undefined;
}

function getOccurrenceAllocatedDeposit(
  occurrence: ServiceRequestOccurrence,
  fallbackRate: number | null,
): number {
  const total = occurrence.totalPrice ?? 0;
  return (
    occurrence.depositAllocatedAmount ??
    occurrence.payment?.depositAmount ??
    (fallbackRate != null && fallbackRate > 0 ? Math.round((total * fallbackRate) / 100) : 0)
  );
}

function getOccurrenceRemainingDue(
  occurrence: ServiceRequestOccurrence,
  fallbackRate: number | null,
): number {
  if (occurrence.payment?.balanceAmount != null) {
    return occurrence.payment.balanceAmount;
  }
  const total = occurrence.totalPrice ?? 0;
  const allocated = getOccurrenceAllocatedDeposit(occurrence, fallbackRate);
  return Math.max(0, total - allocated);
}

/**
 * UI-first contract billing & deposit reconciliation dialog.
 * Displays the full contract breakdown directly in UI while keeping PDF actions strictly for
 * direct download/export.
 */
export function ContractDepositDetailDialog({
  deposit,
  onClose,
  onDownloadReceipt,
  onOpenContract,
  onDownloadOccurrenceBill,
  onDownloadStatement,
  onOpenOccurrenceSettlement,
}: ContractDepositDetailDialogProps) {
  const { locale, t, formatDateTime } = useLocale();
  const requestId = deposit?.requestId;

  const requestQuery = useQuery({
    queryKey: contractQueryKeys?.request
      ? contractQueryKeys.request(requestId ?? '')
      : ['contracts', 'request', requestId ?? ''],
    enabled: Boolean(requestId && typeof contractApi.getRequest === 'function'),
    queryFn: async () => (await contractApi.getRequest(requestId as string)) ?? null,
  });

  if (!deposit) return null;

  const request = requestQuery.data;
  const allOccurrences = request?.occurrences ?? [];
  const activeOccurrences = allOccurrences.filter((occ) => occ.status !== 'CANCELLED');
  const occurrenceCount =
    allOccurrences.length > 0 ? allOccurrences.length : Math.max(1, deposit.occurrenceCount ?? 1);

  const occurrenceTotalSum = allOccurrences.reduce((sum, occ) => sum + (occ.totalPrice ?? 0), 0);
  const depositAmount = deposit.amount ?? 0;
  const contractTotal =
    (deposit.contractTotalAmount != null && deposit.contractTotalAmount > 0
      ? deposit.contractTotalAmount
      : null) ??
    (occurrenceTotalSum > 0 ? occurrenceTotalSum : null) ??
    (deposit.depositRate != null && deposit.depositRate > 0
      ? Math.round(depositAmount / (deposit.depositRate / 100))
      : null);

  const remainingTotal = contractTotal != null ? Math.max(0, contractTotal - depositAmount) : null;
  const remainingPaidSoFar = activeOccurrences.reduce((sum, occ) => {
    if ((occ.paymentStatus ?? '').toUpperCase() !== 'PAID') return sum;
    return sum + getOccurrenceRemainingDue(occ, deposit.depositRate);
  }, 0);
  const remainingUnpaid =
    remainingTotal != null ? Math.max(0, remainingTotal - remainingPaidSoFar) : null;

  const receiptFileName = buildDepositReceiptFileName(
    deposit.requestId,
    deposit.receiptFileName,
  );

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
                  {money(depositAmount, locale, deposit.currency)}
                </Typography>
              </Box>
              <Box sx={{ textAlign: { sm: 'right' } }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  {t('Contract total (100%)')}
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {money(contractTotal, locale, deposit.currency)}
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
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
            >
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase' }}>
                {t('1. Upfront contract deposit')}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                startIcon={<DownloadRoundedIcon fontSize="small" />}
                onClick={() => onDownloadReceipt(deposit.requestId, receiptFileName)}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, fontSize: '0.75rem' }}
              >
                {t('Download deposit receipt')}
              </Button>
            </Stack>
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
              value={money(remainingTotal, locale, deposit.currency)}
            />
            {requestQuery.isLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5 }}>
                <CircularProgress size={20} />
              </Box>
            ) : (
              <>
                <DetailRow
                  label={t('Remaining balance collected')}
                  value={money(remainingPaidSoFar, locale, deposit.currency)}
                />
                <DetailRow
                  label={t('Awaiting settlement')}
                  value={money(remainingUnpaid, locale, deposit.currency)}
                />
                <DetailRow
                  label={t('Total paid')}
                  value={money(depositAmount + remainingPaidSoFar, locale, deposit.currency)}
                  bold
                />
                {activeOccurrences.length > 0 && (
                  <Stack spacing={0.75} sx={{ pt: 0.5 }}>
                    {activeOccurrences.map((occ) => {
                      const occPaid = (occ.paymentStatus ?? '').toUpperCase() === 'PAID';
                      const occDue = (occ.paymentStatus ?? '').toUpperCase() === 'PAYMENT_DUE';
                      const allocatedDeposit = getOccurrenceAllocatedDeposit(occ, deposit.depositRate);
                      const remainingDue = getOccurrenceRemainingDue(occ, deposit.depositRate);
                      const canDownloadCombinedBill = Boolean(
                        occ.inspectionId && (occPaid || occ.reportAcceptedAt) && onDownloadOccurrenceBill,
                      );
                      const inspectionId = occ.inspectionId;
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
                          <Stack spacing={1}>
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
                                  {locale === 'vi' ? 'Giá trị đợt kiểm định' : t('Order')}: {money(occ.totalPrice, locale, deposit.currency)}
                                  {allocatedDeposit > 0
                                    ? ` · ${t('Deposit')}: −${money(allocatedDeposit, locale, deposit.currency)}`
                                    : ''}
                                  {' · '}
                                  {occPaid ? t('Final balance settled') : t('Remaining')}:{' '}
                                  {money(remainingDue, locale, deposit.currency)}
                                </Typography>
                              </Box>
                              <StatusChip
                                status={occPaid ? 'paid' : occDue ? 'payment_due' : 'pending'}
                                tone={occPaid ? 'success' : occDue ? 'warning' : 'default'}
                                label={occPaid ? t('Paid') : occDue ? t('Payment Due') : locale === 'vi' ? t('Not yet payable') : t('Pending')}
                              />
                            </Stack>
                            {(canDownloadCombinedBill || (inspectionId && onOpenOccurrenceSettlement)) && (
                              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                                {canDownloadCombinedBill && onDownloadOccurrenceBill && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<DownloadRoundedIcon fontSize="small" />}
                                    onClick={() => onDownloadOccurrenceBill(occ)}
                                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, fontSize: '0.75rem' }}
                                  >
                                    {t('Download receipt (PDF)')}
                                  </Button>
                                )}
                                {inspectionId && onOpenOccurrenceSettlement && (
                                  <Button
                                    size="small"
                                    endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                                    onClick={() => onOpenOccurrenceSettlement(inspectionId)}
                                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, fontSize: '0.75rem' }}
                                  >
                                    {occDue ? t('Pay now') : t('Open inspection')}
                                  </Button>
                                )}
                              </Stack>
                            )}
                          </Stack>
                        </Paper>
                      );
                    })}
                  </Stack>
                )}
              </>
            )}
          </Stack>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.75, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {onDownloadStatement && (
            <Button
              size="small"
              variant="contained"
              startIcon={<ReceiptLongOutlinedIcon fontSize="small" />}
              onClick={() => onDownloadStatement(deposit.requestId)}
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 600,
                boxShadow: 'none',
              }}
            >
              {locale === 'vi' ? 'Tải bảng kê hợp đồng (PDF)' : 'Download statement (PDF)'}
            </Button>
          )}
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
        </Stack>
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
  bold = false,
}: {
  label: string;
  value: string;
  monospace?: boolean;
  bold?: boolean;
}) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
      <Typography
        variant="body2"
        color={bold ? 'text.primary' : 'text.secondary'}
        sx={{ fontWeight: bold ? 700 : 400 }}
      >
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          textAlign: 'right',
          fontWeight: bold ? 700 : 500,
          fontFamily: monospace ? 'monospace' : undefined,
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}
