import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import { Link } from 'react-router-dom';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { contractApi, type ServiceRequest } from '../../api/contractApi';
import {
  isContractDepositSatisfied,
  resolveOccurrenceStatusChipProps,
} from '../../shared/contractStage';
import { ReceiptPreviewDialog } from '../../shared/ReceiptPreviewDialog';

interface CustomerOccurrencesStepProps {
  request: ServiceRequest;
  onError: (message: string) => void;
  onOpenInbox?: ((requestId: string) => void) | undefined;
}

export function CustomerOccurrencesStep({
  request,
  onOpenInbox,
}: CustomerOccurrencesStepProps) {
  const { formatNumber, locale, t } = useLocale();
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const depositSettled = isContractDepositSatisfied(request);
  const receiptFileName =
    request.depositReceiptFileName ?? `contract-deposit-receipt-${request.id.slice(0, 8)}.pdf`;
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });

  const formatOccurrenceWindow = (startIso: string, endIso: string) => {
    const localeTag = locale === 'vi' ? 'vi-VN' : 'en-US';
    const startDate = new Date(startIso);
    const endDate = new Date(endIso);
    const dateFormatter = new Intl.DateTimeFormat(localeTag, {
      timeZone: request.timezone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    const timeFormatter = new Intl.DateTimeFormat(localeTag, {
      timeZone: request.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const startDay = dateFormatter.format(startDate);
    const endDay = dateFormatter.format(endDate);
    const startTime = timeFormatter.format(startDate);
    const endTime = timeFormatter.format(endDate);
    if (startDay === endDay) {
      return {
        datePart: startDay,
        timePart: `${startTime} – ${endTime}`,
        inline: `${startDay} · ${startTime} – ${endTime}`,
      };
    }
    const inline = `${startDay} ${startTime} – ${endDay} ${endTime}`;
    return { datePart: `${startDay} – ${endDay}`, timePart: `${startTime} – ${endTime}`, inline };
  };
  const isOneTimeSchedule = request.requestType === 'ONE_TIME';
  const isOneTime = isOneTimeSchedule && request.occurrences.length <= 1;
  const isOneTimeMultiBuilding = isOneTimeSchedule && request.occurrences.length > 1;

  const activeOccurrences = request.occurrences.filter(
    (occurrence) => occurrence.status !== 'CANCELLED',
  );
  const unassignedCount = activeOccurrences.filter(
    (occurrence) => occurrence.status === 'PENDING_ASSIGNMENT',
  ).length;
  const paymentDueCount = activeOccurrences.filter(
    (occurrence) => occurrence.paymentStatus === 'PAYMENT_DUE',
  ).length;
  const assignedWithInspectionCount = activeOccurrences.filter((occurrence) =>
    Boolean(occurrence.inspectionId),
  ).length;

  const stageGuidance: { severity: 'info' | 'success' | 'warning'; message: string } = (() => {
    if (activeOccurrences.length === 0) {
      return {
        severity: 'warning',
        message:
          locale === 'vi'
            ? 'Tất cả đợt kiểm tra trong yêu cầu này đã bị hủy.'
            : 'All inspection flights in this request have been cancelled.',
      };
    }
    if (paymentDueCount > 0) {
      return {
        severity: 'warning',
        message:
          locale === 'vi'
            ? 'Đã có kết quả kiểm tra chờ quyết toán. Bấm Mở kiểm tra tại đợt tương ứng hoặc vào Lịch sử thanh toán để xem báo cáo và thanh toán phần còn lại.'
            : 'Inspection deliverable(s) are ready for settlement. Click Open inspection on the relevant row or go to Payment history to review and settle the balance.',
      };
    }
    if (unassignedCount > 0 && assignedWithInspectionCount === 0) {
      return {
        severity: 'info',
        message:
          locale === 'vi'
            ? 'Đã hoàn tất đặt cọc hợp đồng. Hiện bạn không cần thao tác thêm — Quản lý đang chọn Kỹ thuật viên & Drone đạt chuẩn để phân công lịch bay; hệ thống sẽ gửi thông báo ngay khi tổ bay được gán.'
            : 'Contract deposit verified. No action is required from you right now — the Manager is assigning a qualified Inspector and drone to your schedule, and you will be notified once dispatched.',
      };
    }
    if (unassignedCount > 0) {
      return {
        severity: 'info',
        message:
          locale === 'vi'
            ? 'Một số chuyến bay đã có tổ bay phụ trách, các chuyến còn lại đang được Quản lý tiếp tục phân công. Bấm Mở kiểm tra tại dòng đã gán để theo dõi tiến độ.'
            : isOneTimeSchedule
              ? 'Some flights have been dispatched while remaining flights are still being scheduled by the Manager. Click Open inspection on assigned rows to track progress.'
              : 'Some flights have been dispatched while remaining occurrences are still being scheduled by the Manager. Click Open inspection on assigned rows to track progress.',
      };
    }
    return {
      severity: 'success',
      message:
        locale === 'vi'
          ? 'Tổ bay đã được phân công cho lịch kiểm tra. Bấm Mở kiểm tra bên dưới để theo dõi tiến độ thực hiện và xem báo cáo khi hoàn tất.'
          : 'Crew assigned for your inspection schedule. Click Open inspection below to track execution progress and review reports once completed.',
    };
  })();

  return (
    <Stack spacing={2}>
      <Alert
        severity={stageGuidance.severity}
        sx={{ borderRadius: '8px', alignItems: 'center' }}
        action={
          onOpenInbox ? (
            <Button
              variant="outlined"
              size="small"
              startIcon={<ChatOutlinedIcon fontSize="small" />}
              onClick={() => onOpenInbox(request.id)}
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
        {stageGuidance.message}
      </Alert>
      <Paper
        variant="outlined"
        sx={{
          borderColor: 'divider',
          borderRadius: '12px',
          bgcolor: 'background.paper',
          boxShadow: 'none',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            px: 2.5,
            py: 1.75,
            borderBottom: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {isOneTime
              ? t('Scheduled inspection')
              : isOneTimeMultiBuilding
                ? `${t('Scheduled flights by building')} (${request.occurrences.length})`
                : `${t('Occurrences')} (${request.occurrences.length})`}
          </Typography>
          {depositSettled && (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusChip
                status="deposit_settled"
                label={t('Deposit 30% settled')}
                tone="success"
              />
              <Button
                size="small"
                variant="outlined"
                startIcon={<ReceiptLongOutlinedIcon fontSize="small" />}
                onClick={() => setReceiptPreviewOpen(true)}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
              >
                {t('Receipt PDF')}
              </Button>
            </Stack>
          )}
        </Box>

        {isMobile ? (
          <Box>
          {request.occurrences.map((occurrence, index) => {
            const isCancelled = occurrence.status === 'CANCELLED';
            const occurrenceChip = resolveOccurrenceStatusChipProps(occurrence.status);
            const isPaid = occurrence.paymentStatus === 'PAID';
            const isPaymentDue = occurrence.paymentStatus === 'PAYMENT_DUE';
            const feeVnd =
              occurrence.totalPrice != null && occurrence.totalPrice > 0
                ? `${formatNumber(occurrence.totalPrice)} ₫`
                : '—';
            const inspectionUrl =
              !isCancelled && occurrence.inspectionId
                ? `/client/inspections/${occurrence.inspectionId}/${
                    occurrence.reportAcceptedAt || isPaid ? 'report' : 'tracking'
                  }`
                : null;

            return (
              <Box
                key={occurrence.id}
                sx={{
                  p: 2,
                  borderTop: index > 0 ? '1px solid' : 'none',
                  borderColor: 'divider',
                }}
              >
                <Stack spacing={1}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {isOneTime
                          ? t('Inspection flight')
                          : isOneTimeMultiBuilding
                            ? `${t('Flight')} ${occurrence.occurrenceIndex}`
                            : `${t('Occurrence')} ${occurrence.occurrenceIndex}`}
                      </Typography>
                      {occurrence.assetName && (
                        <Chip
                          size="small"
                          variant="outlined"
                          label={
                            occurrence.assetCode
                              ? `${occurrence.assetCode} · ${occurrence.assetName}`
                              : occurrence.assetName
                          }
                          sx={{ height: 22, fontSize: '0.72rem', fontWeight: 600 }}
                        />
                      )}
                      <StatusChip
                        status={occurrenceChip.status}
                        label={occurrenceChip.label}
                        tone={occurrenceChip.tone}
                      />
                    </Stack>
                    <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      {feeVnd}
                    </Typography>
                  </Stack>

                  <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatOccurrenceWindow(occurrence.plannedStartAt, occurrence.plannedEndAt).inline}
                  </Typography>

                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                    <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                      {isPaid && <StatusChip status="paid" label="Paid" tone="success" />}
                      {isPaymentDue && <StatusChip status="payment_due" label="Payment Due" tone="warning" />}
                      {occurrence.reportAcceptedAt && (
                        <StatusChip status="accepted" label="Report accepted" tone="success" />
                      )}
                    </Stack>
                    {inspectionUrl && (
                      <Button
                        component={Link}
                        to={inspectionUrl}
                        size="small"
                        variant="outlined"
                        endIcon={<ArrowForwardRounded sx={{ fontSize: 14 }} />}
                        sx={{
                          borderRadius: '8px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          textTransform: 'none',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {t('Open inspection')}
                      </Button>
                    )}
                  </Stack>
                </Stack>
              </Box>
            );
          })}
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'background.default' }}>
                <TableCell sx={{ px: 1, fontWeight: 700, fontSize: '0.75rem', color: 'text.secondary' }}>
                  {isOneTime ? t('Inspection') : isOneTimeMultiBuilding ? t('Flight') : t('Occurrence')}
                </TableCell>
                <TableCell sx={{ px: 1, fontWeight: 700, fontSize: '0.75rem', color: 'text.secondary' }}>
                  {t('Requested window')}
                </TableCell>
                <TableCell sx={{ px: 1, fontWeight: 700, fontSize: '0.75rem', color: 'text.secondary' }}>{t('Status')}</TableCell>
                <TableCell sx={{ px: 1, fontWeight: 700, fontSize: '0.75rem', color: 'text.secondary' }}>
                  {t('Service invoice')}
                </TableCell>
                <TableCell align="right" sx={{ px: 1, fontWeight: 700, fontSize: '0.75rem', color: 'text.secondary' }}>
                  {t('Action')}
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {request.occurrences.map((occurrence) => {
                const isCancelled = occurrence.status === 'CANCELLED';
                const occurrenceChip = resolveOccurrenceStatusChipProps(occurrence.status);
                const isPaid = occurrence.paymentStatus === 'PAID';
                const isPaymentDue = occurrence.paymentStatus === 'PAYMENT_DUE';
                const feeVnd =
                  occurrence.totalPrice != null && occurrence.totalPrice > 0
                    ? `${formatNumber(occurrence.totalPrice)} ₫`
                    : '—';

                const windowParts = formatOccurrenceWindow(
                  occurrence.plannedStartAt,
                  occurrence.plannedEndAt,
                );
                return (
                  <TableRow key={occurrence.id} hover>
                    <TableCell sx={{ px: 1, fontWeight: 700, verticalAlign: 'top' }}>
                      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                        <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                          {isOneTime
                            ? t('Inspection flight')
                            : isOneTimeMultiBuilding
                              ? `${t('Flight')} ${occurrence.occurrenceIndex}`
                              : `${t('Occurrence')} ${occurrence.occurrenceIndex}`}
                        </Box>
                        {occurrence.assetName && (
                          <Chip
                            size="small"
                            variant="outlined"
                            title={
                              occurrence.assetCode
                                ? `${occurrence.assetCode} · ${occurrence.assetName}`
                                : occurrence.assetName
                            }
                            label={
                              occurrence.assetCode
                                ? `${occurrence.assetCode} · ${occurrence.assetName}`
                                : occurrence.assetName
                            }
                            sx={{
                              height: 22,
                              maxWidth: 155,
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              '& .MuiChip-label': {
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              },
                            }}
                          />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ px: 1, fontVariantNumeric: 'tabular-nums', color: 'text.secondary', verticalAlign: 'top' }}>
                      <Stack spacing={0.25}>
                        <Typography variant="body2" sx={{ fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
                          {windowParts.datePart}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                          {windowParts.timePart}
                        </Typography>
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ px: 1, verticalAlign: 'top' }}>
                      <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                        <StatusChip
                          status={occurrenceChip.status}
                          label={occurrenceChip.label}
                          tone={occurrenceChip.tone}
                        />
                        {occurrence.reportAcceptedAt && (
                          <StatusChip status="accepted" label="Report accepted" tone="success" />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ px: 1, fontVariantNumeric: 'tabular-nums', verticalAlign: 'top' }}>
                      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {feeVnd}
                        </Typography>
                        {occurrence.payment?.depositStatus === 'PAID' && !isPaid && (
                          <StatusChip status="deposit_paid" label={t('Deposit 30% paid')} tone="success" />
                        )}
                        {isPaid && <StatusChip status="paid" label="Paid" tone="success" />}
                        {isPaymentDue && (
                          <StatusChip status="payment_due" label="Payment Due" tone="warning" />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell align="right" sx={{ px: 1, verticalAlign: 'top' }}>
                      {!isCancelled && occurrence.inspectionId ? (
                        <Button
                          component={Link}
                          to={`/client/inspections/${occurrence.inspectionId}/${
                            occurrence.reportAcceptedAt || isPaid ? 'report' : 'tracking'
                          }`}
                          size="small"
                          variant="outlined"
                          endIcon={<ArrowForwardRounded sx={{ fontSize: 14 }} />}
                          sx={{
                            borderRadius: '8px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            textTransform: 'none',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t('Open inspection')}
                        </Button>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          —
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        )}
      </Paper>

      <ReceiptPreviewDialog
        open={receiptPreviewOpen}
        title={t('Contract deposit receipt')}
        fileName={receiptFileName}
        fetchBlob={() => contractApi.downloadDepositReceipt(request.id)}
        onClose={() => setReceiptPreviewOpen(false)}
      />
    </Stack>
  );
}
