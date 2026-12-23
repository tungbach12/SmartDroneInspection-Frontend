import { ManualPayout } from '../ManualPayout';
import { ReceiptMenu, FinanceSummary, FinanceTimeline } from '../FinanceTimeline';
import { useQuery } from '@tanstack/react-query';
import { contractApi } from '../../api/contractApi';
import { FullRefundPanel } from '../FullRefundPanel';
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
import { resolvePayoutChipMeta } from './financeFormatters';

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
  onRefundChanged?: () => void;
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
  onRefundChanged,
  onClose,
}: PlatformFinanceDetailDialogProps) {
  const { t, locale } = useLocale();
  const vi = locale === 'vi';
  const request = useQuery({
    queryKey: ['finance-parties', detail?.requestId, readOnly],
    queryFn: () => contractApi.getRequest(detail!.requestId),
    enabled: Boolean(open && detail?.requestId && (!selectedItem?.assetName || !selectedItem?.customerName || !selectedItem?.inspectorName)),
    retry: false,
  }).data;
  const occurrence = request?.occurrences?.find(row => row.id === detail?.occurrenceId);
  const assetName = selectedItem?.assetName ?? occurrence?.assetName ?? request?.assetName;
  const customerName = selectedItem?.customerName ?? request?.ownerCustomerName;
  const inspectorName = selectedItem?.inspectorName ?? occurrence?.inspectorName;
  const collection = useQuery({
    queryKey: ['mf4-collection', detail?.requestId, detail?.occurrenceId],
    queryFn: () => contractApi.getCollection(detail!.requestId, detail!.occurrenceId),
    enabled: Boolean(open && isPayoutView && !readOnly && detail?.paymentOverdue && detail.requestId && detail.occurrenceId),
    retry: false,
  });
  const canAdvance = collection.data?.advanceStatus === 'READY' || collection.data?.advanceStatus === 'PENDING';
  const originalPayoutStatus = (
    detail?.payout?.status ??
    detail?.payoutStatus ??
    'PENDING'
  ).toUpperCase();
  const detailPayoutStatus = originalPayoutStatus;
  const detailHasCompleteBankDetails = Boolean(
    detail?.payout?.bankName?.trim() &&
      detail?.payout?.bankAccountNumber?.trim() &&
      detail?.payout?.bankAccountHolder?.trim(),
  );
  const detailCanSettlePayout = Boolean(
    isPayoutView &&
      !readOnly &&
      detail &&
      detail.payout &&
      detailPayoutStatus !== 'PAID' &&
      (!detail.paymentOverdue || canAdvance) &&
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
            m:{xs:1,sm:4},width:{xs:'calc(100% - 16px)',sm:'calc(100% - 64px)'},maxHeight:{xs:'calc(100% - 16px)',sm:'calc(100% - 48px)'},
            bgcolor: 'background.paper',
          },
        },
      }}
    >
      <DialogTitle sx={{ pr: 6 }}>
        <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700, display: 'block' }}>
          {vi ? 'Chi tiết thu chi' : t('Platform finance details')}
        </Typography>
        {assetName && <Typography variant="body2" sx={{fontWeight:600,overflowWrap:'anywhere'}}>{assetName}</Typography>}
        {(customerName || inspectorName) && <Stack direction="row" sx={{flexWrap:'wrap',columnGap:2,mt:0.5}}>
          {customerName && <Typography variant="caption" color="text.secondary">{vi?'Khách hàng':'Customer'} · {customerName}</Typography>}
          {inspectorName && <Typography variant="caption" color="text.secondary">{vi?'Kiểm định viên':'Inspector'} · {inspectorName}</Typography>}
        </Stack>}
        <IconButton
          size="small"
          onClick={onClose}
          aria-label={t('Close')}
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{px:{xs:1.75,sm:3},py:1.5}}>
        {loading && (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 5 }}>
            <CircularProgress />
          </Box>
        )}
        {detail && (
          <Stack spacing={2}>
            <FinanceSummary viewer={readOnly ? 'admin' : 'manager'} detail={detail} />
            {isPayoutView && <StatusChip
              status={resolvePayoutChipMeta(detailPayoutStatus).status}
              tone={resolvePayoutChipMeta(detailPayoutStatus).tone}
              label={resolvePayoutChipMeta(detailPayoutStatus).label} />}

            {detailCanSettlePayout && detailHasCompleteBankDetails && !detail.paymentOverdue && (
              <ManualPayout key={'payout-'+detail.occurrenceId} detail={detail} refresh={() => onRefundChanged?.()} />
            )}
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

            <FinanceTimeline key={'timeline-'+detail.occurrenceId} viewer={readOnly ? 'admin' : 'manager'} occurrenceId={detail.occurrenceId} />
            {!readOnly && detail.paymentStatus === 'PAID' && (
              <FullRefundPanel actionsOnly key={detail.occurrenceId} requestId={detail.requestId}
                occurrenceId={detail.occurrenceId} onChanged={() => onRefundChanged?.()} />
            )}
          </Stack>
        )}
      </DialogContent>

      <DialogActions disableSpacing sx={{
        display: {xs:'grid',sm:'flex'}, gridTemplateColumns:'repeat(2,minmax(0,1fr))',
        px: {xs:1.5,sm:3}, py: 1.25, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1,
      }}>
        <Stack direction="row" sx={{ display:{xs:'contents',sm:'flex'}, alignItems: 'center', flexWrap: 'wrap', gap:1 }}>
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
              {vi?'Xem kiểm định':t('Open inspection')}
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
              {vi?'Xem yêu cầu':t('Open service request')}
            </Button>
          )}
          {detail && (detail.refundedAmount ?? 0) > 0 ? (
            <ReceiptMenu key={detail.occurrenceId} occurrenceId={detail.occurrenceId}
              viewer={readOnly ? 'admin' : 'manager'} onPayment={onDownloadInvoicePdf} busy={downloadingPdf} />
          ) : onDownloadInvoicePdf && (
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
              {detail?.paymentStatus==='PAID' ? t('Download receipt (PDF)') : vi?'Tải thông báo thu':'Download payment notice'}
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
