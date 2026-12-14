import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Typography,
} from '@mui/material';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { SepayQrDialog } from '@/features/reports/components/SepayQrDialog';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { SepayVietQrLogoMark, VnPayLogoMark } from '@/shared/ui/PaymentBrandLogos';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { isPaymentMockUiEnabled } from '@/shared/config/paymentMock';
import { contractApi, type ServiceRequest } from '../api/contractApi';
import {
  useCancelUnpaidDepositOrder,
  useCreateDepositSepayLink,
  useCreateDepositVnPayUrl,
  useDownloadDepositReceipt,
  useMockConfirmDepositSepay,
  useServiceRequest,
} from '../hooks/useContracts';
import { ReceiptPreviewDialog } from './ReceiptPreviewDialog';
import {
  type ContractRole,
  computeContractDepositPreview,
  extractContractErrorText,
} from './contractStage';

interface ContractDepositCardProps {
  request: ServiceRequest;
  role: ContractRole;
  onChanged?: (() => void) | undefined;
  onError: (message: string) => void;
  onOpenInbox?: ((requestId: string) => void) | undefined;
}

function formatDepositMethodLabel(
  method: string | null | undefined,
  t: (key: string) => string,
): string {
  const normalized = (method ?? '').trim().toUpperCase();
  if (normalized === 'SEPAY') return 'Sepay (VietQR)';
  if (normalized === 'VNPAY') return 'VNPay';
  if (normalized === 'NONE') return t('Waived (0%)');
  return method || '—';
}

export function ContractDepositCard({
  request,
  role,
  onChanged,
  onError,
  onOpenInbox,
}: ContractDepositCardProps) {
  const { formatDateTime, formatNumber, locale, t } = useLocale();
  const sepayLink = useCreateDepositSepayLink(request.id);
  const mockConfirmSepay = useMockConfirmDepositSepay(request.id);
  const vnpayLink = useCreateDepositVnPayUrl(request.id);
  const cancelOrder = useCancelUnpaidDepositOrder(request.id);
  const downloadReceipt = useDownloadDepositReceipt();

  const [sepayQrOpen, setSepayQrOpen] = useState(false);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);

  const pollRequestQuery = useServiceRequest(
    request.id,
    sepayQrOpen && request.depositStatus !== 'PAID',
  );
  const liveRequest = pollRequestQuery.data ?? request;

  if (!liveRequest.contractFileName || liveRequest.depositStatus == null) {
    return null;
  }

  const isPaid = liveRequest.depositStatus === 'PAID';
  const preview = computeContractDepositPreview(liveRequest);
  const depositVnd = `${formatNumber(Math.round(preview.depositAmount))} ₫`;
  const totalVnd = `${formatNumber(Math.round(preview.totalContractVnd))} ₫`;
  const hasPendingGatewayOrder = !isPaid && Boolean(liveRequest.depositOrderCode);
  const receiptFileName =
    liveRequest.depositReceiptFileName ?? `contract-deposit-receipt-${liveRequest.id.slice(0, 8)}.pdf`;

  const handleOpenSepay = async () => {
    try {
      await sepayLink.mutateAsync();
      setSepayQrOpen(true);
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to initialize Sepay deposit QR.'));
    }
  };

  const handleOpenVnPay = async () => {
    try {
      const result = await vnpayLink.mutateAsync();
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
      } else {
        onChanged?.();
      }
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to initialize VNPay deposit checkout.'));
    }
  };

  const handleCancelOrder = async () => {
    try {
      await cancelOrder.mutateAsync();
      setSepayQrOpen(false);
      onChanged?.();
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to clear pending deposit order.'));
    }
  };

  const handleDownloadReceipt = async () => {
    try {
      const blob = await downloadReceipt.mutateAsync(liveRequest.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = receiptFileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to download deposit receipt.'));
    }
  };

  return (
    <Box
      sx={{
        p: 2.5,
        borderRadius: '10px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Stack spacing={2}>
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <PaymentsOutlinedIcon fontSize="small" color="primary" />
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
              {t('Contract deposit')} ({preview.depositRate}%)
            </Typography>
            <Chip
              size="small"
              variant="outlined"
              label={t('Non-refundable')}
              sx={{ borderRadius: '6px', fontSize: '0.75rem', fontWeight: 600 }}
            />
          </Stack>
          <StatusChip
            status={isPaid ? 'paid' : 'pending'}
            label={isPaid ? 'Deposit paid' : 'Pending payment'}
            tone={isPaid ? 'success' : 'warning'}
          />
        </Stack>

        <Box
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '8px',
            bgcolor: 'background.default',
            overflow: 'hidden',
          }}
        >
          <Table size="small">
            <TableBody>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, color: 'text.secondary', width: { xs: '44%', sm: 220 } }}>
                  {t('Contract total (100%)')}
                </TableCell>
                <TableCell sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                  {totalVnd}
                  {preview.occurrenceCount > 1 && (
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      ({preview.occurrenceCount} {locale === 'vi' ? 'đợt' : t('occurrences')})
                    </Typography>
                  )}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell
                  sx={{
                    fontWeight: 600,
                    color: 'text.secondary',
                    borderBottom: !isPaid && role === 'CUSTOMER' ? 0 : undefined,
                  }}
                >
                  {t('Deposit amount')} ({preview.depositRate}%)
                </TableCell>
                <TableCell
                  sx={{
                    fontWeight: 800,
                    color: 'primary.main',
                    fontVariantNumeric: 'tabular-nums',
                    borderBottom: !isPaid && role === 'CUSTOMER' ? 0 : undefined,
                  }}
                >
                  {depositVnd}
                </TableCell>
              </TableRow>
              {!isPaid && role !== 'CUSTOMER' && (
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary', borderBottom: 0 }}>
                    {t('Status')}
                  </TableCell>
                  <TableCell sx={{ borderBottom: 0 }}>
                    <Typography component="span" variant="body2" sx={{ fontWeight: 600, color: 'warning.dark' }}>
                      {t('Pending customer payment')}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {isPaid && (
                <>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>
                      {t('Payment method')}
                    </TableCell>
                    <TableCell>{formatDepositMethodLabel(liveRequest.depositMethod, t)}</TableCell>
                  </TableRow>
                  {liveRequest.depositReference && (
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>
                        {t('Payment reference')}
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>
                        {liveRequest.depositReference}
                      </TableCell>
                    </TableRow>
                  )}
                  {liveRequest.depositOrderCode != null && (
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>
                        {t('Order code')}
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>
                        {liveRequest.depositOrderCode}
                      </TableCell>
                    </TableRow>
                  )}
                  {liveRequest.depositConfirmedAt && (
                    <TableRow>
                      <TableCell
                        sx={{
                          fontWeight: 600,
                          color: 'text.secondary',
                          borderBottom: liveRequest.depositNote ? undefined : 0,
                        }}
                      >
                        {t('Confirmed at')}
                      </TableCell>
                      <TableCell
                        sx={{
                          borderBottom: liveRequest.depositNote ? undefined : 0,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatDateTime(new Date(liveRequest.depositConfirmedAt))}
                      </TableCell>
                    </TableRow>
                  )}
                  {liveRequest.depositNote && (
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600, color: 'text.secondary', borderBottom: 0 }}>
                        {t('Handover note')}
                      </TableCell>
                      <TableCell sx={{ borderBottom: 0 }}>{liveRequest.depositNote}</TableCell>
                    </TableRow>
                  )}
                </>
              )}
            </TableBody>
          </Table>
        </Box>

        {isPaid ? (
          <Stack spacing={1.5}>
            <Alert severity="success" sx={{ borderRadius: '8px' }}>
              {locale === 'vi'
                ? `Khoản đặt cọc ${preview.depositRate}% (${depositVnd}) đã được thanh toán trực tuyến và xác nhận. Bước điều phối đội bay đã được mở khóa.`
                : `The ${preview.depositRate}% online contract deposit (${depositVnd}) is confirmed. Crew dispatch is unlocked.`}
            </Alert>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<VisibilityOutlinedIcon />}
                onClick={() => setReceiptPreviewOpen(true)}
                sx={{ borderRadius: '8px', fontWeight: 600, textTransform: 'none' }}
              >
                {t('View receipt')}
              </Button>
              <LoadingButton
                size="small"
                variant="outlined"
                startIcon={<FileDownloadOutlinedIcon />}
                loading={downloadReceipt.isPending}
                onClick={() => void handleDownloadReceipt()}
                sx={{ borderRadius: '8px', fontWeight: 600, textTransform: 'none' }}
              >
                {t('Download deposit receipt')} ({receiptFileName})
              </LoadingButton>
            </Stack>
          </Stack>
        ) : role === 'CUSTOMER' ? (
          <Stack spacing={1.5}>
            <Alert
              severity="info"
              sx={{ borderRadius: '8px', alignItems: 'center' }}
              action={
                onOpenInbox ? (
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<ChatOutlinedIcon fontSize="small" />}
                    onClick={() => onOpenInbox(liveRequest.id)}
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {t('Messages')}
                  </Button>
                ) : undefined
              }
            >
              {locale === 'vi'
                ? 'Thanh toán trực tuyến qua Sepay VietQR hoặc VNPay để mở khóa điều phối.'
                : 'Pay online via Sepay VietQR or VNPay to unlock crew dispatch.'}
            </Alert>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ flexWrap: 'wrap' }}>
              <LoadingButton
                variant="contained"
                color="primary"
                loading={sepayLink.isPending}
                onClick={() => void handleOpenSepay()}
                startIcon={<SepayVietQrLogoMark />}
                sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none', boxShadow: 'none' }}
              >
                {locale === 'vi'
                  ? `Thanh toán cọc ${preview.depositRate}% · Sepay VietQR`
                  : `Pay ${preview.depositRate}% deposit · Sepay VietQR`}
              </LoadingButton>
              <LoadingButton
                variant="outlined"
                color="primary"
                loading={vnpayLink.isPending}
                onClick={() => void handleOpenVnPay()}
                startIcon={<VnPayLogoMark />}
                sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none' }}
              >
                {locale === 'vi'
                  ? `Thanh toán cọc ${preview.depositRate}% · VNPay`
                  : `Pay ${preview.depositRate}% deposit · VNPay`}
              </LoadingButton>
              {hasPendingGatewayOrder && (
                <LoadingButton
                  variant="outlined"
                  color="warning"
                  loading={cancelOrder.isPending}
                  onClick={() => void handleCancelOrder()}
                  sx={{ borderRadius: '8px', fontWeight: 600, textTransform: 'none' }}
                >
                  {t('Cancel pending order')}
                </LoadingButton>
              )}
            </Stack>
          </Stack>
        ) : null}
      </Stack>

      <SepayQrDialog
        details={
          sepayQrOpen && sepayLink.data && !isPaid
            ? {
                orderCode: sepayLink.data.orderCode,
                amount: sepayLink.data.amount,
                paymentLinkId: sepayLink.data.paymentLinkId,
                checkoutUrl: sepayLink.data.checkoutUrl ?? '',
                qrCode: sepayLink.data.qrCode,
              }
            : undefined
        }
        amountVnd={depositVnd}
        checking={pollRequestQuery.isFetching}
        onCheckNow={() => void pollRequestQuery.refetch()}
        onMockPay={
          isPaymentMockUiEnabled() && sepayLink.data && !isPaid
            ? async () => {
                await mockConfirmSepay.mutateAsync();
                setSepayQrOpen(false);
                onChanged?.();
              }
            : undefined
        }
        onClose={() => setSepayQrOpen(false)}
      />

      <ReceiptPreviewDialog
        open={receiptPreviewOpen}
        title={t('Contract deposit receipt')}
        fileName={receiptFileName}
        fetchBlob={() => contractApi.downloadDepositReceipt(liveRequest.id)}
        onClose={() => setReceiptPreviewOpen(false)}
      />
    </Box>
  );
}
