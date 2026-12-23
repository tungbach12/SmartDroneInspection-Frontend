import {
  extractContractErrorText,
  localizeAutoRequestDescription,
  localizeCadenceLabel,
} from '../../shared/contractStage';

export function money(
  value: number | null | undefined,
  locale: string,
  currency = 'VND',
): string {
  if (value == null) return '—';
  if (currency === 'VND') {
    const amount = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      maximumFractionDigits: 0,
    }).format(value);
    return `${amount}\u00A0₫`;
  }
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export function summaryMoney(value: number, locale: string, currency: string): string {
  if (currency !== 'VND') return money(value, locale, currency);

  const amount = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(value);
  return `${amount}\u00A0₫`;
}

export function formatConciseSubtitle(
  assetName: string | null,
  description: string | null,
  locale: string,
): string | null {
  if (!description) return null;
  const trimmed = description.trim();
  if (!trimmed) return null;
  if (assetName) {
    const assetLower = assetName.trim().toLowerCase();
    const descLower = trimmed.toLowerCase();
    if (
      descLower === assetLower ||
      descLower === `${assetLower} · inspection` ||
      descLower.startsWith(`${assetLower} ·`)
    ) {
      const remainder = trimmed.slice(assetName.trim().length).replace(/^\s*·\s*/, '').trim();
      if (!remainder || remainder.toLowerCase() === 'inspection') return null;
      return localizeCadenceLabel(remainder, locale);
    }
  }
  return localizeAutoRequestDescription(trimmed, locale);
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return '?';
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export function formatPaymentMethodLabel(
  method: string | null | undefined,
  t: (key: string) => string,
): string {
  if (!method) return '—';
  switch (method.toUpperCase()) {
    case 'SEPAY':
      return 'Sepay (VietQR)';
    case 'VNPAY':
      return 'VNPay';
    case 'MANUAL_WIRE':
      return t('Bank transfer');
    default:
      return method;
  }
}

export function resolvePayoutChipMeta(status: string | null | undefined) {
  if (status === 'NO_PAYOUT') {
    return { status: 'no_payout', label: 'No payout due', tone: 'default' as const };
  }
  const normalized = (status ?? 'PENDING').toUpperCase();
  if (normalized === 'PAID' || normalized === 'SETTLED') {
    return { status: 'settled', label: 'Payout settled', tone: 'success' as const };
  }
  if (normalized === 'ELIGIBLE') {
    return { status: 'payout_pending', label: 'Payout eligible', tone: 'warning' as const };
  }
  return { status: 'payout_locked', label: 'Payout pending', tone: 'default' as const };
}

export function buildDepositReceiptFileName(
  requestId: string,
  existing?: string | null,
): string {
  return existing ?? `contract-deposit-receipt-${requestId.slice(0, 8)}.pdf`;
}

export function buildPaymentDocumentFileName(
  inspectionId: string,
  paid: boolean,
): string {
  return `SDI-PAY-${inspectionId.slice(0, 8).toUpperCase()}-${paid ? 'receipt' : 'notice'}.pdf`;
}

export function buildContractStatementFileName(requestId: string): string {
  return `contract-statement-${requestId.slice(0, 8)}.pdf`;
}

export async function triggerBlobDownload(
  fetchBlob: () => Promise<Blob>,
  fileName: string,
  onError: (message: string) => void,
  fallbackError: string,
): Promise<void> {
  try {
    const blob = await fetchBlob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    onError(extractContractErrorText(err, fallbackError));
  }
}

export const refundLabels: Record<string, string> = {
  FULL: 'Đã hoàn tiền',
  PARTIAL: 'Đã hoàn tiền một phần',
  INITIATED: 'Đang xử lý hoàn tiền',
  COMPLETED: 'Đã hoàn tiền',
  CANCELLED: 'Đã hủy hoàn tiền',
};

export const paymentLabels: Record<string, string> = {
  PAID: 'Đã thanh toán',
  PAYMENT_DUE: 'Chờ thanh toán',
  OVERDUE: 'Quá hạn',
  PENDING: 'Chưa cần thanh toán',
  NOT_APPLICABLE: 'Không cần thanh toán',
};
