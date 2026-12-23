import { Box, Button, Divider, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useAssetDocuments } from '@/features/assets/hooks/useAssetDocuments';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { AuthenticatedImage } from '@/shared/ui/AuthenticatedImage';

export interface CustomerPaymentDueItem {
  id: string;
  target: string;
  deposit?: boolean;
  detailsOnly?: boolean;
  assetId: string;
  assetName: string;
  assetCode: string | null;
  objective: string;
  payableAmount: number | null;
  hasDepositPaid: boolean;
  overdue: boolean;
}

export interface CustomerActionNeededPanelProps {
  paymentDueItems: CustomerPaymentDueItem[];
  totalDue: number;
  quotedRequestsCount: number;
  pendingAcceptInspectionId: string | null;
}

function buildAssetMonogram(assetName: string): string {
  const words = assetName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
  }
  const single = words[0] ?? 'AS';
  return single.slice(0, 2).toUpperCase();
}

function formatConciseObjective(assetName: string, objective: string): string | null {
  let text = objective.trim();
  if (!text) return null;

  const trimmedAsset = assetName.trim();
  if (trimmedAsset) {
    const assetLower = trimmedAsset.toLowerCase();
    const textLower = text.toLowerCase();
    if (textLower === assetLower) {
      return null;
    }
    if (textLower.startsWith(assetLower)) {
      const after = text.slice(trimmedAsset.length).trim();
      if (!after || /^[·\-–|:]/u.test(after)) {
        text = after.replace(/^[·\-–|:]+\s*/, '').trim();
      }
    }
  }

  text = text.replace(/\s*[·\-–|:]\s*inspection$/i, '').trim();
  if (!text || /^inspection(?:\s+#[a-f0-9-]+)?$/i.test(text)) {
    return null;
  }
  return text;
}

function AssetPhotoThumbnail({
  assetId,
  assetName,
}: {
  assetId: string;
  assetName: string;
}) {
  const documentsQuery = useAssetDocuments(assetId);
  const imageDocs = (documentsQuery.data ?? []).filter((doc) =>
    doc.contentType?.toLowerCase().startsWith('image/'),
  );
  const primaryImageDoc =
    imageDocs.find((doc) => doc.documentType === 'ASSET_PHOTO') ?? imageDocs[0] ?? null;

  const monogramTile = (
    <Box
      aria-hidden="true"
      sx={{
        width: '100%',
        height: '100%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: (theme) =>
          theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : '#F4F4F5',
        color: 'text.secondary',
        fontSize: '0.75rem',
        fontWeight: 600,
        letterSpacing: '0.06em',
        userSelect: 'none',
      }}
    >
      {buildAssetMonogram(assetName)}
    </Box>
  );

  return (
    <Box
      sx={{
        width: { xs: 68, sm: 80 },
        height: { xs: 48, sm: 54 },
        flexShrink: 0,
        borderRadius: '8px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'action.hover',
        overflow: 'hidden',
      }}
    >
      {documentsQuery.isLoading ? (
        <Skeleton variant="rectangular" width="100%" height="100%" />
      ) : primaryImageDoc ? (
        <AuthenticatedImage
          src={`/assets/${assetId}/documents/${primaryImageDoc.id}/content`}
          alt={assetName}
          maxHeight={54}
          fallback={monogramTile}
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            borderRadius: 0,
          }}
        />
      ) : (
        monogramTile
      )}
    </Box>
  );
}

/**
 * Minimal, icon-free action banner on the Customer Dashboard.
 * Payment-due items display the asset photo, exact payable balance, and link straight to
 * `/client/inspections/:id/settlement` so one click opens Sepay / VNPay checkout.
 */
export function CustomerActionNeededPanel({
  paymentDueItems,
  totalDue,
  quotedRequestsCount,
  pendingAcceptInspectionId,
}: CustomerActionNeededPanelProps) {
  const { formatNumber, locale } = useLocale();
  const tr = (vi: string, en: string) => (locale === 'vi' ? vi : en);

  const hasSecondaryActions =
    quotedRequestsCount > 0 || Boolean(pendingAcceptInspectionId);

  if (paymentDueItems.length === 0 && !hasSecondaryActions) {
    return null;
  }

  const secondaryActionButtons = (
    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
      {quotedRequestsCount > 0 && (
        <Button
          component={RouterLink}
          to="/client/contracts"
          size="small"
          variant="outlined"
          sx={{
            height: 32,
            px: 1.5,
            borderRadius: '8px',
            textTransform: 'none',
            fontWeight: 600,
            fontSize: '0.8125rem',
            whiteSpace: 'nowrap',
          }}
        >
          {tr(`Duyệt báo giá (${quotedRequestsCount})`, `Review quotes (${quotedRequestsCount})`)}
        </Button>
      )}
      {pendingAcceptInspectionId && (
        <Button
          component={RouterLink}
          to={`/client/inspections/${pendingAcceptInspectionId}/report`}
          size="small"
          variant="outlined"
          sx={{
            height: 32,
            px: 1.5,
            borderRadius: '8px',
            textTransform: 'none',
            fontWeight: 600,
            fontSize: '0.8125rem',
            whiteSpace: 'nowrap',
          }}
        >
          {tr('Nghiệm thu báo cáo', 'Accept report')}
        </Button>
      )}
    </Stack>
  );

  if (paymentDueItems.length === 0) {
    return (
      <Paper
        variant="outlined"
        sx={{
          mb: 3,
          px: { xs: 2, sm: 2.5 },
          py: 1.5,
          borderRadius: '12px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          boxShadow: 'none',
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Typography
          component="h2"
          sx={{ fontSize: '0.875rem', fontWeight: 600, color: 'text.primary' }}
        >
          {tr('Cần xác nhận', 'Action needed')}
        </Typography>
        {secondaryActionButtons}
      </Paper>
    );
  }

  const showHeaderBar = paymentDueItems.length > 1 || hasSecondaryActions;

  return (
    <Paper
      variant="outlined"
      role="region"
      aria-label={tr('Các khoản chờ thanh toán', 'Pending service payments')}
      sx={{
        mb: 3,
        borderRadius: '12px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: 'none',
        overflow: 'hidden',
      }}
    >
      {showHeaderBar && (
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            py: 1.25,
            borderBottom: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.25,
          }}
        >
          <Typography
            component="h2"
            sx={{ fontSize: '0.875rem', fontWeight: 600, color: 'text.primary' }}
          >
            {tr(
              `Các khoản chờ thanh toán (${paymentDueItems.length})`,
              `Payments due (${paymentDueItems.length})`,
            )}
          </Typography>
          <Typography sx={{ fontWeight: 700 }}>{formatNumber(totalDue)} ₫</Typography>
          {hasSecondaryActions && secondaryActionButtons}
        </Box>
      )}

      <Stack divider={<Divider />}>
        {paymentDueItems.map((item) => {
          const hasPayableAmount =
            item.payableAmount != null && item.payableAmount > 0;
          const formattedPayable = hasPayableAmount
            ? `${formatNumber(item.payableAmount!)} ₫`
            : null;
          const conciseObjective = formatConciseObjective(item.assetName, item.objective);
          const subtitleText = [item.assetCode?.trim(), conciseObjective]
            .filter((part): part is string => Boolean(part))
            .join(' · ');
          const accessibleLabel = [
            item.detailsOnly ? tr('Xem chi tiết', 'View details') : tr('Thanh toán phí dịch vụ', 'Pay service fee'),
            item.assetName,
            formattedPayable ?? tr('Xem hóa đơn', 'View invoice'),
          ].join(' · ');

          return (
            <Box
              key={item.id}
              component={RouterLink}
              to={item.target}
              aria-label={accessibleLabel}
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { xs: 'stretch', sm: 'center' },
                justifyContent: 'space-between',
                gap: { xs: 1.5, sm: 2.5 },
                px: { xs: 2, sm: 2.5 },
                py: 1.75,
                textDecoration: 'none',
                color: 'inherit',
                transition: 'background-color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
                '&:hover': {
                  bgcolor: (theme) =>
                    theme.palette.mode === 'dark'
                      ? 'rgba(255, 255, 255, 0.03)'
                      : '#FAFAFA',
                },
                '&:hover .sdi-pay-cta': {
                  bgcolor: '#2237EE',
                },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: '-2px',
                },
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: { xs: 1.5, sm: 1.75 },
                  minWidth: 0,
                  flex: 1,
                }}
              >
                <AssetPhotoThumbnail assetId={item.assetId} assetName={item.assetName} />

                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: '0.9375rem',
                        fontWeight: 600,
                        color: 'text.primary',
                        lineHeight: 1.35,
                        minWidth: 0,
                      }}
                      noWrap
                    >
                      {item.assetName}
                    </Typography>
                    <Box
                      component="span"
                      sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        px: 0.875,
                        py: 0.15,
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        lineHeight: 1.4,
                        whiteSpace: 'nowrap',
                        bgcolor: (theme) =>
                          item.overdue
                            ? theme.palette.mode === 'dark'
                              ? 'rgba(239, 68, 68, 0.16)'
                              : 'rgba(220, 38, 38, 0.08)'
                            : theme.palette.mode === 'dark'
                              ? 'rgba(234, 179, 8, 0.16)'
                              : 'rgba(202, 138, 4, 0.10)',
                        color: (theme) =>
                          item.overdue
                            ? theme.palette.mode === 'dark'
                              ? '#FCA5A5'
                              : '#B91C1C'
                            : theme.palette.mode === 'dark'
                              ? '#FDE047'
                              : '#92400E',
                      }}
                    >
                      {item.deposit
                        ? tr('Chờ đặt cọc', 'Deposit required')
                        : item.overdue
                        ? tr('Quá hạn', 'Overdue')
                        : tr('Chờ thanh toán', 'Payment due')}
                    </Box>
                  </Box>

                  {subtitleText && (
                    <Typography
                      sx={{
                        mt: 0.25,
                        fontSize: '0.8125rem',
                        color: 'text.secondary',
                        lineHeight: 1.4,
                      }}
                      noWrap
                    >
                      {subtitleText}
                    </Typography>
                  )}
                </Box>
              </Box>

              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: { xs: 'space-between', sm: 'flex-end' },
                  gap: { xs: 1.5, sm: 2.25 },
                  flexShrink: 0,
                }}
              >
                <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
                  <Typography
                    sx={{
                      fontSize: '1rem',
                      fontWeight: 700,
                      color: 'text.primary',
                      fontVariantNumeric: 'tabular-nums',
                      lineHeight: 1.25,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formattedPayable ?? tr('Xem hóa đơn', 'View invoice')}
                  </Typography>
                  {formattedPayable && (
                    <Typography
                      sx={{
                        mt: 0.15,
                        fontSize: '0.75rem',
                        color: 'text.secondary',
                        lineHeight: 1.3,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.deposit ? tr('Đặt cọc hợp đồng', 'Contract deposit') : item.hasDepositPaid
                        ? tr('Số tiền còn lại sau đặt cọc', 'Remaining balance')
                        : tr('Cần thanh toán', 'Amount due')}
                    </Typography>
                  )}
                </Box>

                <Box
                  component="span"
                  className="sdi-pay-cta"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: 38,
                    px: 2.25,
                    borderRadius: '8px',
                    bgcolor: '#2B84EB',
                    color: '#FFFFFF',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    transition: 'background-color 150ms ease',
                  }}
                >
                  {item.detailsOnly ? tr('Xem chi tiết', 'View details') : tr('Thanh toán', 'Pay now')}
                </Box>
              </Box>
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
}
