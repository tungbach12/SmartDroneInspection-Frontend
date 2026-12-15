import { useMemo, useState } from 'react';
import { isPaymentMockUiEnabled } from '@/shared/config/paymentMock';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded';
import QrCode2Rounded from '@mui/icons-material/QrCode2Rounded';
import type { SepayCheckoutDetails } from '@/features/inspections/api/inspectionApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';

interface SepayQrDialogProps {
  details: SepayCheckoutDetails | undefined;
  amountVnd?: string | undefined;
  checking?: boolean;
  onCheckNow?: () => void;
  onMockPay?: (() => Promise<void>) | undefined;
  onClose: () => void;
}

interface ParsedBankInfo {
  bank: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
}

function parseBankInfoFromQrUrl(url: string | null | undefined): ParsedBankInfo {
  if (!url) {
    return { bank: null, accountNumber: null, accountHolder: null };
  }
  try {
    const parsed = new URL(url);
    return {
      bank: parsed.searchParams.get('bank')?.trim() || null,
      accountNumber: parsed.searchParams.get('acc')?.trim() || null,
      accountHolder: parsed.searchParams.get('holder')?.trim() || null,
    };
  } catch {
    return { bank: null, accountNumber: null, accountHolder: null };
  }
}

/**
 * Shows the Sepay VietQR image and manual bank-transfer summary for a due occurrence.
 *
 * <p>Sepay notifies the server when the bank transfer arrives; keeping the transfer content
 * (`SDI<orderCode>`) unchanged allows automatic settlement.
 */
export function SepayQrDialog({
  details,
  amountVnd,
  checking = false,
  onCheckNow,
  onMockPay,
  onClose,
}: SepayQrDialogProps) {
  const { formatNumber, t } = useLocale();
  const [copiedKey, setCopiedKey] = useState<'account' | 'content' | null>(null);
  const [qrLoadError, setQrLoadError] = useState(false);
  const [mockBusy, setMockBusy] = useState(false);
  const [mockFailed, setMockFailed] = useState(false);
  const testPayment = isPaymentMockUiEnabled() ? onMockPay : undefined;

  const effectiveAmountVnd =
    amountVnd ??
    (details?.amount != null && Number.isFinite(details.amount) && details.amount > 0
      ? `${formatNumber(Math.round(details.amount))} ₫`
      : undefined);

  const bankInfo = useMemo(
    () => parseBankInfoFromQrUrl(details?.checkoutUrl),
    [details?.checkoutUrl],
  );

  const copyText = async (key: 'account' | 'content', value: string | null | undefined) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleClose = () => {
    if (mockBusy) return;
    setMockFailed(false);
    onClose();
  };

  const handleTestPayment = async () => {
    if (!testPayment || mockBusy) return;
    setMockBusy(true);
    setMockFailed(false);
    try {
      await testPayment();
    } catch {
      setMockFailed(true);
    } finally {
      setMockBusy(false);
    }
  };

  return (
    <Dialog
      open={Boolean(details)}
      onClose={handleClose}
      maxWidth="xs"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '16px', maxWidth: 460 } } }}
    >
      <DialogTitle sx={{ px: 2.5, py: 1.5 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <QrCode2Rounded color="primary" fontSize="small" />
            <Typography variant="subtitle1" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
              {t('Sepay VietQR payment')}
            </Typography>
          </Stack>
          <Chip
            size="small"
            role="status"
            aria-live="polite"
            icon={
              copiedKey === 'content' ? (
                <CheckRounded sx={{ fontSize: 13 }} />
              ) : (
                <HourglassTopRounded sx={{ fontSize: 13 }} />
              )
            }
            label={
              copiedKey === 'content'
                ? t('Transfer content copied.')
                : t('Awaiting SePay confirmation')
            }
            color={copiedKey === 'content' ? 'success' : 'primary'}
            variant="outlined"
            sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600, flexShrink: 0 }}
          />
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ px: 2.5, py: 1.75 }}>
        <Stack spacing={1.25} sx={{ alignItems: 'center' }}>
          {details?.checkoutUrl && !qrLoadError ? (
            <Box
              sx={{
                p: 1,
                borderRadius: '12px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: '#ffffff',
                display: 'inline-flex',
                justifyContent: 'center',
              }}
            >
              <Box
                component="img"
                src={details.checkoutUrl}
                alt={t('VietQR code for this service fee payment')}
                onError={() => setQrLoadError(true)}
                sx={{
                  width: 168,
                  height: 'auto',
                  display: 'block',
                  borderRadius: '6px',
                }}
              />
            </Box>
          ) : (
            <Box
              sx={{
                width: '100%',
                p: 1.5,
                borderRadius: '8px',
                bgcolor: 'action.hover',
                textAlign: 'center',
              }}
            >
              <Typography variant="caption" color="text.secondary">
                {t('QR image unavailable. Use the bank details below to transfer manually.')}
              </Typography>
            </Box>
          )}

          <Box
            sx={{
              width: '100%',
              p: 1.35,
              borderRadius: '10px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.default',
            }}
          >
            <Stack spacing={0.75} sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {effectiveAmountVnd && (
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Typography variant="caption" color="text.secondary">
                    {t('Amount to pay')}
                  </Typography>
                  <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'primary.main' }}>
                    {effectiveAmountVnd}
                  </Typography>
                </Stack>
              )}

              {(bankInfo.bank || bankInfo.accountNumber || bankInfo.accountHolder) && (
                <Divider sx={{ borderStyle: 'dashed' }} />
              )}

              {bankInfo.bank && (
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary">
                    {t('Bank')}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {bankInfo.bank}
                  </Typography>
                </Stack>
              )}

              {bankInfo.accountNumber && (
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary">
                    {t('Account number')}
                  </Typography>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 650 }}>
                      {bankInfo.accountNumber}
                    </Typography>
                    <Tooltip title={copiedKey === 'account' ? t('Copied') : t('Copy')}>
                      <IconButton
                        size="small"
                        aria-label={t('Account number')}
                        onClick={() => void copyText('account', bankInfo.accountNumber)}
                        sx={{ p: 0.35 }}
                      >
                        {copiedKey === 'account' ? (
                          <CheckRounded sx={{ fontSize: 15, color: 'success.main' }} />
                        ) : (
                          <ContentCopyRounded sx={{ fontSize: 14 }} />
                        )}
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>
              )}

              {bankInfo.accountHolder && (
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary">
                    {t('Account holder')}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {bankInfo.accountHolder}
                  </Typography>
                </Stack>
              )}

              {details?.qrCode && (
                <>
                  <Divider sx={{ borderStyle: 'dashed' }} />
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      {t('Transfer content')}
                    </Typography>
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                      <Typography
                        variant="body2"
                        sx={{ fontFamily: 'monospace', fontWeight: 700, color: 'primary.main' }}
                      >
                        {details.qrCode}
                      </Typography>
                      <Tooltip title={copiedKey === 'content' ? t('Copied') : t('Copy')}>
                        <IconButton
                          size="small"
                          aria-label={t('Transfer content')}
                          onClick={() => void copyText('content', details.qrCode)}
                          sx={{ p: 0.35 }}
                        >
                          {copiedKey === 'content' ? (
                            <CheckRounded sx={{ fontSize: 15, color: 'success.main' }} />
                          ) : (
                            <ContentCopyRounded sx={{ fontSize: 14 }} />
                          )}
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>
                </>
              )}
            </Stack>
          </Box>
          {testPayment && mockFailed && (
            <Alert severity="error" sx={{ width: '100%' }}>
              {t('Test payment could not be confirmed.')}
            </Alert>
          )}
        </Stack>
      </DialogContent>

      <DialogActions disableSpacing sx={{ px: 2.5, py: 1.25, flexWrap: 'wrap', justifyContent: 'flex-start', gap: 0.75 }}>
        {onCheckNow && (
          <Button
            onClick={onCheckNow}
            disabled={checking || mockBusy}
            size="small"
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', minWidth: 165 }}
          >
            {checking ? t('Checking…') : t('Check payment status')}
          </Button>
        )}
        {testPayment && (
          <Tooltip title={t('Test payment')}>
            <span>
              <IconButton
                size="small"
                aria-label={t('Test payment')}
                aria-busy={mockBusy}
                disabled={mockBusy}
                onClick={() => void handleTestPayment()}
                sx={{
                  width: 32,
                  height: 32,
                  '&:is(:hover, .Mui-focusVisible) .test-payment-dot': { bgcolor: '#60A5FA' },
                }}
              >
                {mockBusy ? (
                  <CircularProgress size={12} thickness={5} />
                ) : (
                  <Box
                    component="span"
                    aria-hidden="true"
                    className="test-payment-dot"
                    sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#BAE6FD' }}
                  />
                )}
              </IconButton>
            </span>
          </Tooltip>
        )}
        <Button onClick={handleClose} disabled={mockBusy} variant="outlined" size="small" sx={{ ml: 'auto', textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}>
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
