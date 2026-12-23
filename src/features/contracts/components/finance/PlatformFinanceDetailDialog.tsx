import { refundLabels, paymentLabels } from './financeFormatters';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { formatVietQrBankDisplay } from '@/shared/constants/vietQrBanks';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { SepayVietQrLogoMark } from '@/shared/ui/PaymentBrandLogos';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type {
  ManagerFinanceHistoryItem,
  OccurrenceFinanceHistoryDetail,
} from '../../api/contractApi';
import { resolvePaymentMethodLabel } from '../managerRevenueLedger';
import { money, resolvePayoutChipMeta } from './financeFormatters';

interface PlatformFinanceDetailDialogProps {
  open: boolean;
  loading: boolean;
  detail: OccurrenceFinanceHistoryDetail | null;
  selectedItem: ManagerFinanceHistoryItem | null;
  isPayoutView?: boolean;
  readOnly?: boolean;
  payoutBusy?: boolean;
  payoutError?: string | null;
  onClearPayoutError?: () => void;
  onOpenSepayPayoutQr?: (() => void) | undefined;
  onDownloadInvoicePdf?: (() => void) | undefined;
  downloadingPdf?: boolean | undefined;
  onOpenInspection?: ((inspectionId: string) => void) | undefined;
  onOpenServiceRequest: (requestId: string) => void;
  onClose: () => void;
}

export function PlatformFinanceDetailDialog({
  open,
  loading,
  detail,
  selectedItem,
  isPayoutView = false,
  readOnly = false,
  payoutBusy = false,
  payoutError = null,
  onClearPayoutError,
  onOpenSepayPayoutQr,
  onDownloadInvoicePdf,
  downloadingPdf = false,
  onOpenInspection,
  onOpenServiceRequest,
  onClose,
}: PlatformFinanceDetailDialogProps) {
  const { locale, t, formatDateTime } = useLocale();
  const formatTime = (value: string | null) => (value ? formatDateTime(value) : '—');

  const matchingItem = selectedItem?.occurrenceId === detail?.occurrenceId ? selectedItem : null;
  const payoutAmount = matchingItem?.inspectorNetPayout ?? detail?.inspectorNetPayout ?? null;
  const commissionAmount = matchingItem?.netCommissionAmount ?? detail?.commissionAmount ?? null;
  const detailPayoutStatus = (
    detail?.payout?.status ??
    detail?.payoutStatus ??
    'PENDING'
  ).toUpperCase();
  const payoutChip = resolvePayoutChipMeta(payoutAmount === 0 && detailPayoutStatus !== 'PAID' ? 'NO_PAYOUT' : detailPayoutStatus);
  const detailHasCompleteBankDetails = Boolean(
    detail?.payout?.bankName?.trim() &&
      detail?.payout?.bankAccountNumber?.trim() &&
      detail?.payout?.bankAccountHolder?.trim(),
  );
  const detailCanSettlePayout = Boolean(
    isPayoutView &&
      !readOnly &&
      detail &&
      payoutAmount !== 0 &&
      detail.payout &&
      (detailPayoutStatus === 'ELIGIBLE' ||
        (detail.paymentOverdue === true &&
          detailPayoutStatus !== 'PAID' &&
          !detail.payout.advance) ||
        Boolean(detail.payout.reference?.startsWith('AUTO-DISBURSE')) ||
        Boolean(detail.payoutReference?.startsWith('AUTO-DISBURSE'))),
  );

  return (
    <Dialog
      open={open}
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
          {isPayoutView ? t('Inspector payout details') : t('Platform finance details')}
        </Typography>
        {selectedItem && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
            {selectedItem.assetName ?? t('Asset')}
            {isPayoutView && selectedItem.inspectorName
              ? ` · ${selectedItem.inspectorName}`
              : !isPayoutView && selectedItem.customerName
                ? ` · ${selectedItem.customerName}`
                : ''}
          </Typography>
        )}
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
        {loading && (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 5 }}>
            <CircularProgress />
          </Box>
        )}
        {detail && (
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
              {isPayoutView ? (
                <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      {t('Inspector net payout')}
                    </Typography>
                    <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                      {money(payoutAmount, locale, detail.currency)}
                    </Typography>
                  </Box>
                  <StatusChip
                    status={payoutChip.status}
                    label={payoutChip.label}
                    tone={payoutChip.tone}
                  />
                </Stack>
              ) : (
                (() => {
                  const detailDepositApplied =
                    detail.payment?.depositStatus === 'PAID' &&
                    detail.payment.depositAmount != null &&
                    detail.payment.depositAmount > 0;
                  const detailSettlementAmount =
                    detailDepositApplied && detail.payment.balanceAmount != null
                      ? detail.payment.balanceAmount
                      : (detail.paymentAmount ?? detail.totalPrice);
                  return (
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                          {detailDepositApplied ? t('Final balance settled') : t('Total collected')}
                        </Typography>
                        <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {money(detailSettlementAmount, locale, detail.currency)}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: { sm: 'right' } }}>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                          {t('Platform commission')}
                        </Typography>
                        <Typography variant="h5" sx={{ fontWeight: 700, color: 'success.main', fontVariantNumeric: 'tabular-nums' }}>
                          {money(commissionAmount, locale, detail.currency)}
                        </Typography>
                      </Box>
                    </Stack>
                  );
                })()
              )}
            </Box>

            {detailCanSettlePayout && onOpenSepayPayoutQr && (
              <Box
                sx={{
                  borderRadius: '10px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                  overflow: 'hidden',
                }}
              >
                <Box
                  sx={{
                    px: 2,
                    py: 1.5,
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {t('Recipient bank account')}
                  </Typography>
                </Box>

                <Stack spacing={1.5} sx={{ p: 2 }}>
                  {detailHasCompleteBankDetails ? (
                    <Stack spacing={0.75}>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                        <Typography variant="body2" color="text.secondary">{t('Bank name')}</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>
                          {formatVietQrBankDisplay(detail.payout?.bankName)}
                        </Typography>
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                        <Typography variant="body2" color="text.secondary">{t('Bank account number')}</Typography>
                        <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 650 }}>
                          {detail.payout?.bankAccountNumber}
                        </Typography>
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                        <Typography variant="body2" color="text.secondary">{t('Account holder name')}</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>
                          {detail.payout?.bankAccountHolder}
                          {detail.payout?.bankBranch ? ` · ${detail.payout.bankBranch}` : ''}
                        </Typography>
                      </Stack>
                    </Stack>
                  ) : (
                    <Alert severity="warning" sx={{ borderRadius: '8px' }}>
                      {t('Inspector has not entered payout bank details yet.')}
                    </Alert>
                  )}

                  {payoutError && (
                    <Alert severity="error" onClose={onClearPayoutError} sx={{ borderRadius: '8px' }}>
                      {payoutError}
                    </Alert>
                  )}

                  <Divider sx={{ borderStyle: 'dashed' }} />

                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
                    <LoadingButton
                      size="small"
                      variant="outlined"
                      loading={payoutBusy}
                      disabled={!detailHasCompleteBankDetails}
                      onClick={onOpenSepayPayoutQr}
                      sx={{
                        justifyContent: 'flex-start',
                        alignItems: 'center',
                        minHeight: 50,
                        textTransform: 'none',
                        fontWeight: 650,
                        whiteSpace: 'nowrap',
                        borderRadius: '10px',
                        boxShadow: 'none',
                        px: 1.75,
                        py: 0.75,
                        borderColor: 'divider',
                        bgcolor: 'background.paper',
                        color: 'text.primary',
                        '&:hover': {
                          borderColor: 'primary.main',
                          bgcolor: 'action.hover',
                        },
                      }}
                    >
                      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                        <SepayVietQrLogoMark />
                        <Typography variant="body2" sx={{ fontWeight: 650, color: 'inherit' }}>
                          {t('Pay Inspector via SePay (VietQR)')}
                        </Typography>
                      </Stack>
                    </LoadingButton>
                  </Stack>
                </Stack>
              </Box>
            )}

            {detail.payout?.advance && (
              <Stack spacing={0.9}>
                <DetailRow label={t('Paid in advance')} value={money(detail.payout.advance.amount, locale, detail.currency)} />
                <DetailRow label={t('Advance transfer reference')} value={detail.payout.advance.reference} />
                <DetailRow label={t('Advance recorded')} value={formatTime(detail.payout.advance.recordedAt)} />
                <DetailRow label={t('Advance recovered from Customer payment')} value={money(detail.payout.advance.recoveredAmount, locale, detail.currency)} />
                <DetailRow label={t('Remaining to pay Inspector')} value={money(detail.payout.advance.remainingToPay, locale, detail.currency)} />
              </Stack>
            )}
            {isPayoutView ? (
              <Stack spacing={0.9}>
                <DetailRow label={t('Inspector net payout')} value={money(payoutAmount, locale, detail.currency)} />
                <DetailRow label={t('Payout status')} value={t(payoutChip.label)} />
                {detail.payout?.method && (
                  <DetailRow label={t('Payment method')} value={resolvePaymentMethodLabel(detail.payout.method, t)} />
                )}
                <DetailRow label={t('Payout reference')} value={detail.payout?.reference ?? detail.payoutReference} />
                <DetailRow label={t('Payout recorded')} value={formatTime(detail.payoutRecordedAt)} />
                <DetailRow label={t('Customer payment')} value={locale === 'vi' ? paymentLabels[detail.paymentStatus] ?? detail.paymentStatus : detail.paymentStatus} />
                <DetailRow label={t('Payment confirmed')} value={formatTime(detail.paymentConfirmedAt)} />
              </Stack>
            ) : (
              <Stack spacing={0.9}>
                <DetailRow label={t('Status')} value={locale === 'vi' ? paymentLabels[detail.paymentStatus] ?? detail.paymentStatus : detail.paymentStatus} />
                <DetailRow label={t('Payment method')} value={resolvePaymentMethodLabel(detail.payment?.method, t)} />
                <DetailRow label={t('Payment confirmed')} value={formatTime(detail.paymentConfirmedAt)} />
                <DetailRow label={t('Payment reference')} value={detail.payment?.reference} />
                <DetailRow label={t('Contract value')} value={money(detail.totalPrice, locale, detail.currency)} />
                {detail.payment?.depositStatus === 'PAID' &&
                  detail.payment.depositAmount != null &&
                  detail.payment.depositAmount > 0 && (
                    <>
                      <DetailRow
                        label={
                          detail.payment.depositRate != null
                            ? `${t('Deposit deducted')} (${detail.payment.depositRate}%)`
                            : t('Deposit deducted')
                        }
                        value={`−${money(detail.payment.depositAmount, locale, detail.currency)}`}
                      />
                      <DetailRow
                        label={t('Final balance settled')}
                        value={money(detail.payment.balanceAmount, locale, detail.currency)}
                      />
                    </>
                  )}
                <DetailRow
                  label={
                    detail.commissionRate != null
                      ? `${t('Platform commission')} (${detail.commissionRate}%)`
                      : t('Platform commission')
                  }
                  value={money(commissionAmount, locale, detail.currency)}
                />
                <DetailRow label={t('Inspector net payout')} value={money(payoutAmount, locale, detail.currency)} />
                {((detail.refundStatus && detail.refundStatus !== 'NONE') ||
                  (detail.refundedAmount ?? 0) > 0) && (
                  <>
                    <DetailRow label={t('Refund status')} value={locale === 'vi' && detail.refundStatus ? refundLabels[detail.refundStatus] ?? detail.refundStatus : detail.refundStatus} />
                    <DetailRow label={t('Refunded amount')} value={money(detail.refundedAmount, locale, detail.currency)} />
                  </>
                )}
              </Stack>
            )}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.75, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          {detail?.inspectionId && onOpenInspection && (
            <Button
              size="small"
              variant="outlined"
              color="primary"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={() => onOpenInspection(detail.inspectionId!)}
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              {t('Open inspection')}
            </Button>
          )}
          {detail && (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={() => onOpenServiceRequest(detail.requestId)}
              sx={{
                borderRadius: '8px',
                borderColor: 'divider',
                color: 'text.secondary',
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              {t('Open service request')}
            </Button>
          )}
          {onDownloadInvoicePdf && (
            <LoadingButton
              size="small"
              variant="outlined"
              color="primary"
              loading={downloadingPdf}
              startIcon={<DownloadRoundedIcon fontSize="small" />}
              onClick={onDownloadInvoicePdf}
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              {t('Download payment receipt')}
            </LoadingButton>
          )}
        </Stack>
        <Button size="small" onClick={onClose} sx={{ textTransform: 'none', fontWeight: 600 }}>
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function DetailRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
      <Typography color="text.secondary">{label}</Typography>
      <Typography sx={{ textAlign: 'right', fontWeight: 500 }}>{value ?? '—'}</Typography>
    </Stack>
  );
}
