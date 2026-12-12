import { useMemo, useState } from 'react';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import {
  Box,
  Button,
  Collapse,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Typography,
} from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { AssetQuoteBreakdown, QuoteLineItem, ServiceRequest } from '../api/contractApi';
import { enumerateMonthlySchedule } from '../api/recurrenceSchedule';
import { instantToLocalDate } from '../api/scheduleTime';
import {
  allocatePerAssetQuoteTotals,
  formatVndPerOccurrence,
  resolveQuoteCycleTotalVnd,
} from './contractStage';

interface QuoteTermsSummaryProps {
  request: ServiceRequest;
  quote: NonNullable<ServiceRequest['currentQuote']>;
  partnerSummary?: string | null;
}

function QuoteItemMediaQuota({ item }: { item: QuoteLineItem }) {
  const { locale } = useLocale();
  if (item.minPhotos === undefined && item.minVideos === undefined) return null;
  const photoLabel = locale === 'vi' ? 'Ảnh tối thiểu' : 'Minimum photos';
  const videoLabel = locale === 'vi' ? 'Video tối thiểu' : 'Minimum videos';
  return (
    <Typography component="span" variant="caption" sx={{ display: 'block' }}>
      {photoLabel} {item.minPhotos ?? 0} · {videoLabel} {item.minVideos ?? 0}
    </Typography>
  );
}

function formatLineQuantity(quantity: number, unitLabel?: string | null): string {
  const num = Number.isInteger(quantity) ? String(quantity) : String(Number(quantity.toFixed(2)));
  if (unitLabel?.trim()) {
    return `${num} ${unitLabel.trim()}`;
  }
  return quantity > 1 ? `×${num}` : '';
}

export function QuoteTermsSummary({ request, quote, partnerSummary }: QuoteTermsSummaryProps) {
  const { locale, t } = useLocale();
  const unitPrice = Number(quote.pricePerOccurrenceVnd ?? quote.pricePerOccurrenceUsd ?? 0);
  // The recurring term follows the quoted first date; an end-date term keeps the customer end date.
  const quotedFirstDate = instantToLocalDate(quote.firstOccurrenceStartAt, request.timezone);
  const recurringDates =
    request.requestType === 'RECURRING'
      ? enumerateMonthlySchedule(quotedFirstDate, request.recurrenceInterval ?? 1, {
          ...(request.occurrenceCount != null
            ? { count: request.occurrenceCount }
            : { endDate: request.recurrenceEndDate ?? request.requestedUntil }),
          maxOccurrences: 100,
        })
      : [];
  const buildingCount = Math.max(
    1,
    request.requestAssets?.length ?? request.assetIds?.length ?? 1,
  );
  const cycleCount = request.requestType === 'RECURRING' ? recurringDates.length : 1;
  const occurrenceTotal = cycleCount * buildingCount;
  const lineItems = useMemo(() => quote.lineItems ?? [], [quote.lineItems]);

  const assetBreakdowns: AssetQuoteBreakdown[] = useMemo(() => {
    if (quote.assetBreakdowns && quote.assetBreakdowns.length > 0) {
      return quote.assetBreakdowns;
    }
    const assets = request.requestAssets ?? [];
    const hasAssignedAssetItems = lineItems.some((item) => Boolean(item.assetId));
    if (assets.length > 1 && hasAssignedAssetItems) {
      const grouped = assets.map((asset) => {
        const owned = lineItems.filter((item) => item.assetId === asset.assetId);
        const directSubtotal = owned.reduce(
          (sum, item) => sum + Number(item.lineTotalVnd ?? item.unitPriceVnd * item.quantity),
          0,
        );
        return {
          assetId: asset.assetId,
          assetName: asset.assetName ?? null,
          assetCode: asset.assetCode ?? null,
          directSubtotal,
          itemCount: owned.length,
        };
      });
      const sharedTotal = lineItems
        .filter((item) => !item.assetId)
        .reduce(
          (sum, item) => sum + Number(item.lineTotalVnd ?? item.unitPriceVnd * item.quantity),
          0,
        );
      return allocatePerAssetQuoteTotals(grouped, sharedTotal).breakdowns;
    }
    return [];
  }, [lineItems, quote.assetBreakdowns, request.requestAssets]);

  const isPerAssetMultiBuilding = Boolean(
    buildingCount > 1 && (quote.perAssetPricing || assetBreakdowns.length > 1),
  );
  const cycleTotalVnd = resolveQuoteCycleTotalVnd(request, quote, buildingCount);
  const contractTotalVnd = isPerAssetMultiBuilding
    ? cycleTotalVnd * Math.max(1, cycleCount)
    : unitPrice * occurrenceTotal;
  const sharedItems = useMemo(
    () => lineItems.filter((item) => !item.assetId),
    [lineItems],
  );
  const [expandedAssets, setExpandedAssets] = useState<Record<string, boolean>>({});
  const numberLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  const allExpanded =
    assetBreakdowns.length > 0 &&
    assetBreakdowns.every((b) => Boolean(expandedAssets[b.assetId]));

  const toggleAsset = (assetId: string) => {
    setExpandedAssets((prev) => ({ ...prev, [assetId]: !prev[assetId] }));
  };
  const toggleAllAssets = () => {
    const nextValue = !allExpanded;
    const next: Record<string, boolean> = {};
    for (const breakdown of assetBreakdowns) {
      next[breakdown.assetId] = nextValue;
    }
    setExpandedAssets(next);
  };
  const dateFormatter = new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    timeZone: request.timezone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const timeFormatter = new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    timeZone: request.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const firstStart = new Date(quote.firstOccurrenceStartAt);
  const firstEnd = new Date(quote.firstOccurrenceEndAt);
  const sameDay = dateFormatter.format(firstStart) === dateFormatter.format(firstEnd);
  const firstOccurrenceLabel = sameDay
    ? `${dateFormatter.format(firstStart)} · ${timeFormatter.format(firstStart)} – ${timeFormatter.format(firstEnd)}`
    : `${dateFormatter.format(firstStart)} ${timeFormatter.format(firstStart)} – ${dateFormatter.format(firstEnd)} ${timeFormatter.format(firstEnd)}`;

  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '8px',
        bgcolor: 'background.default',
        overflow: 'hidden',
      }}
    >
      <Table size="small" sx={{ tableLayout: { xs: 'fixed', sm: 'auto' } }}>
        <TableBody>
          <TableRow>
            <TableCell
              sx={{
                width: { xs: '38%', sm: 200 },
                fontWeight: 600,
                color: 'text.secondary',
                verticalAlign: 'top',
                pr: 1,
              }}
            >
              {isPerAssetMultiBuilding
                ? t('Cycle total (VND)')
                : t('Price per occurrence (VND)')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {isPerAssetMultiBuilding ? (
                <>
                  {cycleTotalVnd.toLocaleString(numberLocale)} VND
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    ({buildingCount} {locale === 'vi' ? 'công trình' : 'buildings'}
                    {cycleCount > 1
                      ? ` × ${cycleCount} ${locale === 'vi' ? 'chu kỳ' : 'cycles'} · ${contractTotalVnd.toLocaleString(numberLocale)} VND`
                      : ''}
                    )
                  </Typography>
                </>
              ) : (
                <>
                  {formatVndPerOccurrence(unitPrice, locale)}
                  {occurrenceTotal > 1 && (
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      (
                      {buildingCount > 1
                        ? `${buildingCount} bldg × ${cycleCount}`
                        : `${occurrenceTotal} ${locale === 'vi' ? 'đợt' : 'occurrences'}`}{' '}
                      · {contractTotalVnd.toLocaleString(numberLocale)} VND)
                    </Typography>
                  )}
                </>
              )}
            </TableCell>
          </TableRow>
          {isPerAssetMultiBuilding ? (
            <TableRow>
              <TableCell sx={{ fontWeight: 600, color: 'text.secondary', verticalAlign: 'top', pr: 1 }}>
                <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                  <span>
                    {t('Breakdown by building')} ({assetBreakdowns.length})
                  </span>
                  <Button
                    size="small"
                    variant="text"
                    onClick={toggleAllAssets}
                    sx={{ p: 0, minWidth: 0, textTransform: 'none', fontSize: '0.75rem', fontWeight: 600 }}
                  >
                    {allExpanded ? t('Collapse all') : t('Expand all')}
                  </Button>
                </Stack>
              </TableCell>
              <TableCell sx={{ py: 1 }}>
                <Box
                  sx={{
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '6px',
                    bgcolor: 'background.paper',
                    overflow: 'hidden',
                  }}
                >
                  {assetBreakdowns.map((breakdown, bIdx) => {
                    const isExpanded = Boolean(expandedAssets[breakdown.assetId]);
                    const ownedItems = lineItems.filter((item) => item.assetId === breakdown.assetId);
                    const assetMeta = request.requestAssets?.find((a) => a.assetId === breakdown.assetId);
                    const assetLabel = breakdown.assetCode
                      ? `${breakdown.assetCode} · ${breakdown.assetName ?? ''}`.trim()
                      : (breakdown.assetName ?? breakdown.assetId);
                    const dimParts: string[] = [];
                    if (assetMeta?.footprintAreaSquareMeters != null) {
                      dimParts.push(`${Number(assetMeta.footprintAreaSquareMeters).toLocaleString(numberLocale)} m²`);
                    }
                    if (assetMeta?.structureHeightMeters != null) {
                      dimParts.push(`H ${Number(assetMeta.structureHeightMeters).toLocaleString(numberLocale)} m`);
                    }
                    return (
                      <Box
                        key={breakdown.assetId}
                        sx={{
                          borderTop: bIdx === 0 ? 'none' : '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Box
                          component="button"
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleAsset(breakdown.assetId)}
                          sx={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1.5,
                            px: 1.25,
                            py: 0.9,
                            border: 0,
                            bgcolor: isExpanded ? 'action.hover' : 'transparent',
                            textAlign: 'left',
                            cursor: 'pointer',
                            color: 'text.primary',
                            '&:hover': { bgcolor: 'action.hover' },
                          }}
                        >
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                            {isExpanded ? (
                              <KeyboardArrowDownIcon fontSize="small" color="action" />
                            ) : (
                              <KeyboardArrowRightIcon fontSize="small" color="action" />
                            )}
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                                {assetLabel}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {ownedItems.length > 0 ? ownedItems.length : breakdown.itemCount}{' '}
                                {locale === 'vi' ? 'hạng mục' : 'items'}
                                {dimParts.length > 0 ? ` · ${dimParts.join(' · ')}` : ''}
                                {breakdown.sharedAllocatedVnd > 0
                                  ? ` · +${Number(breakdown.sharedAllocatedVnd).toLocaleString(numberLocale)} VND ${t('allocated shared fee')}`
                                  : ''}
                              </Typography>
                            </Box>
                          </Stack>
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                          >
                            {Number(breakdown.totalVnd).toLocaleString(numberLocale)} VND
                          </Typography>
                        </Box>

                        <Collapse in={isExpanded} unmountOnExit>
                          <Box
                            sx={{
                              px: 1.5,
                              py: 0.75,
                              borderTop: '1px solid',
                              borderColor: 'divider',
                              bgcolor: 'background.default',
                            }}
                          >
                            {ownedItems.map((item, idx) => {
                              const qtySuffix = formatLineQuantity(item.quantity, item.unitLabel);
                              return (
                                <Box
                                  key={item.id ?? `${item.itemLabel}-${idx}`}
                                  sx={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    gap: 1.5,
                                    fontSize: '0.8125rem',
                                    fontVariantNumeric: 'tabular-nums',
                                    py: 0.3,
                                  }}
                                >
                                  <span>
                                    {item.itemLabel}
                                    {qtySuffix ? ` (${qtySuffix})` : ''}
                              <QuoteItemMediaQuota item={item} />
                                  </span>
                                  <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                                    {Number(item.lineTotalVnd ?? item.unitPriceVnd * item.quantity).toLocaleString(
                                      numberLocale,
                                    )}{' '}
                                    VND
                                  </span>
                                </Box>
                              );
                            })}
                            {breakdown.sharedAllocatedVnd > 0 && (
                              <Box
                                sx={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  gap: 1.5,
                                  fontSize: '0.75rem',
                                  color: 'text.secondary',
                                  fontVariantNumeric: 'tabular-nums',
                                  pt: 0.4,
                                  mt: 0.4,
                                  borderTop: '1px dashed',
                                  borderColor: 'divider',
                                }}
                              >
                                <span>{t('Allocated shared contract fee')}</span>
                                <span>+{Number(breakdown.sharedAllocatedVnd).toLocaleString(numberLocale)} VND</span>
                              </Box>
                            )}
                          </Box>
                        </Collapse>
                      </Box>
                    );
                  })}
                  {sharedItems.length > 0 && (
                    <Box
                      sx={{
                        borderTop: '1px solid',
                        borderColor: 'divider',
                        px: 1.5,
                        py: 0.75,
                        bgcolor: 'background.default',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.25 }}>
                        {t('Shared contract fees (pro-rata across buildings)')}
                      </Typography>
                      {sharedItems.map((item, idx) => {
                        const qtySuffix = formatLineQuantity(item.quantity, item.unitLabel);
                        return (
                          <Box
                            key={item.id ?? `shared-${item.itemLabel}-${idx}`}
                            sx={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 1.5,
                              fontSize: '0.75rem',
                              color: 'text.secondary',
                              fontVariantNumeric: 'tabular-nums',
                              py: 0.2,
                            }}
                          >
                            <span>
                              {item.itemLabel}
                              {qtySuffix ? ` (${qtySuffix})` : ''}
                              <QuoteItemMediaQuota item={item} />
                            </span>
                            <span>
                              {Number(item.lineTotalVnd ?? item.unitPriceVnd * item.quantity).toLocaleString(
                                numberLocale,
                              )}{' '}
                              VND
                            </span>
                          </Box>
                        );
                      })}
                    </Box>
                  )}
                </Box>
              </TableCell>
            </TableRow>
          ) : (
            <>
              {request.requestAssets && request.requestAssets.length > 1 && (
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary', verticalAlign: 'top', pr: 1 }}>
                    {locale === 'vi' ? 'Công trình' : 'Buildings'} ({request.requestAssets.length})
                  </TableCell>
                  <TableCell>
                    {request.requestAssets
                      .map((b) => (b.assetCode ? `${b.assetCode} ${b.assetName ?? ''}`.trim() : b.assetName ?? b.assetId))
                      .join(' · ')}
                  </TableCell>
                </TableRow>
              )}
              {lineItems.length > 0 && (
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary', verticalAlign: 'top', pr: 1 }}>
                    {locale === 'vi' ? 'Chi tiết hạng mục' : 'Itemized checkpoints'}
                  </TableCell>
                  <TableCell sx={{ py: 0.75 }}>
                    {lineItems.map((item, idx) => {
                      const qtySuffix = formatLineQuantity(item.quantity, item.unitLabel);
                      return (
                        <Box
                          key={item.id ?? `${item.itemLabel}-${idx}`}
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 1.5,
                            fontSize: '0.8125rem',
                            fontVariantNumeric: 'tabular-nums',
                            py: 0.25,
                          }}
                        >
                          <span>
                            {item.itemLabel} {qtySuffix}
                              <QuoteItemMediaQuota item={item} />
                          </span>
                          <span style={{ fontWeight: 600 }}>
                            {Number(item.lineTotalVnd ?? item.unitPriceVnd * item.quantity).toLocaleString(
                              numberLocale,
                            )}{' '}
                            VND
                          </span>
                        </Box>
                      );
                    })}
                  </TableCell>
                </TableRow>
              )}
            </>
          )}
          <TableRow>
            <TableCell
              sx={{ fontWeight: 600, color: 'text.secondary', verticalAlign: 'top', pr: 1 }}
            >
              {t('Quoted scope')}
            </TableCell>
            <TableCell sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {quote.scopeSnapshot}
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell sx={{ fontWeight: 600, color: 'text.secondary', verticalAlign: 'top', pr: 1 }}>
              {t('First occurrence')}
            </TableCell>
            <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {firstOccurrenceLabel}
            </TableCell>
          </TableRow>
          {partnerSummary && (
            <TableRow>
              <TableCell sx={{ fontWeight: 600, color: 'text.secondary', borderBottom: 0 }}>
                {t('Partner Inspector')} & {t('Drone')}
              </TableCell>
              <TableCell sx={{ borderBottom: 0 }}>{partnerSummary}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </Box>
  );
}
