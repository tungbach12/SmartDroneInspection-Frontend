import type { Asset } from '@/features/assets/api/assetApi';
import { formatLocationLabel } from '@/shared/ui/formatLocation';
import type {
  AssetQuoteBreakdown,
  ServiceRequest,
  ServiceRequestAssetSummary,
  ServiceRequestQuote,
} from '../api/contractApi';

export type ContractRole = 'CUSTOMER' | 'MANAGER';

export function extractContractErrorText(
  error: unknown,
  fallback = 'Unable to complete this action.',
): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { detail?: unknown; message?: unknown } } })
      .response;
    const detail = response?.data?.detail ?? response?.data?.message;
    if (typeof detail === 'string' && detail.trim()) return detail;
  }
  return error instanceof Error ? error.message : fallback;
}

export function getEffectiveRequestStatus(request: ServiceRequest): ServiceRequest['status'] {
  if (
    request.occurrences.length > 0 &&
    request.occurrences.every((occurrence) => occurrence.status === 'CANCELLED')
  ) {
    return 'CANCELLED';
  }
  const hasAssigned = request.occurrences.some(
    (occurrence) =>
      occurrence.status === 'ASSIGNED' || (occurrence.status as string) === 'COMPLETED',
  );
  const hasPending = request.occurrences.some(
    (occurrence) => occurrence.status === 'PENDING_ASSIGNMENT',
  );
  if (
    (request.status === 'OPEN' && hasAssigned) ||
    (request.status === 'CONTRACT_SIGNED' && hasAssigned && !hasPending)
  ) {
    return 'ASSIGNED';
  }
  return request.status;
}

export function statusTone(
  status: ServiceRequest['status'],
): 'success' | 'warning' | 'error' | 'info' | 'default' {
  switch (status) {
    case 'QUOTED':
      return 'warning';
    case 'ACCEPTED':
    case 'CONTRACT_SIGNED':
      return 'info';
    case 'ASSIGNED':
      return 'success';
    case 'CANCELLED':
      return 'error';
    default:
      return 'default';
  }
}

export function getStatusLabel(
  status: ServiceRequest['status'],
  t: (key: string) => string,
): string {
  switch (status) {
    case 'OPEN':
      return t('Open');
    case 'QUOTED':
      return t('Quoted');
    case 'ACCEPTED':
      return t('Accepted');
    case 'CONTRACT_SIGNED':
      return t('Contract Signed');
    case 'ASSIGNED':
      return t('Assigned');
    case 'CANCELLED':
      return t('Cancelled');
    default:
      return '';
  }
}

/** Maps a service-request occurrence status to uniform StatusChip props across portals. */
export function resolveOccurrenceStatusChipProps(status: string): {
  status: string;
  label: string;
  tone: 'success' | 'error' | 'default';
} {
  if (status === 'ASSIGNED') {
    return { status: 'assigned', label: 'Assigned', tone: 'success' };
  }
  if (status === 'CANCELLED') {
    return { status: 'cancelled', label: 'Cancelled', tone: 'error' };
  }
  return { status: 'pending', label: 'Unassigned', tone: 'default' };
}

const INSPECTION_STATUS_LABELS: Record<string, string> = {
  SCHEDULED: 'Scheduled',
  IN_PROGRESS: 'In Progress',
  FIELD_COMPLETED: 'Field Completed',
  UNDER_REVIEW: 'Under Review',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  ABORTED: 'Aborted',
};

export function getInspectionStatusLabel(
  status: string,
  t: (key: string) => string,
): string {
  const label = INSPECTION_STATUS_LABELS[status];
  if (label) return t(label);
  const formatted = status
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return t(formatted || status);
}

/** SRS §3.5.1 four-step lifecycle progress subtitle. */
export function getRequestStageSubtitle(
  status: ServiceRequest['status'],
  role: ContractRole,
  t: (key: string) => string,
  hasOccurrences = false,
  depositSatisfied = true,
): string {
  switch (status) {
    case 'OPEN':
      return `${t('Step')} 1/4 · ${t(role === 'MANAGER' ? 'Request review' : 'Request submitted')}`;
    case 'QUOTED':
      return `${t('Step')} 2/4 · ${t('Quote review')}`;
    case 'ACCEPTED':
      return `${t('Step')} 3/4 · ${t('Acceptance recorded')}`;
    case 'CONTRACT_SIGNED':
      return hasOccurrences && depositSatisfied
        ? `${t('Step')} 4/4 · ${t(role === 'MANAGER' ? 'Assign inspector' : 'Preparing schedule')}`
        : `${t('Step')} 3/4 · ${t('Signed contract')}`;
    case 'ASSIGNED':
      return `${t('Step')} 4/4 · ${t('Scheduled')}`;
    case 'CANCELLED':
      return '';
    default:
      return '';
  }
}

export function formatFlightTime(timeStr?: string | null): string {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

export function formatFlightWindow(
  start?: string | null,
  end?: string | null,
  t?: (key: string) => string,
): string {
  const s = formatFlightTime(start) || '08:00';
  const e = formatFlightTime(end) || '17:00';
  const prefix = t ? t('Flight window') : 'Flight window';
  return `${prefix}: ${s} – ${e}`;
}

/** Compact time range for dense cards and tables that already have a Schedule label. */
export function formatFlightTimeRange(
  start?: string | null,
  end?: string | null,
): string {
  const s = formatFlightTime(start) || '08:00';
  const e = formatFlightTime(end) || '17:00';
  return `${s} – ${e}`;
}

export function formatRecurrenceUnit(
  unit: string | null | undefined,
  locale: string,
): string {
  if (!unit) return '';
  const lower = unit.toLowerCase();
  if (locale === 'vi') {
    if (lower === 'month') return 'tháng';
    if (lower === 'week') return 'tuần';
    if (lower === 'day') return 'ngày';
    if (lower === 'year') return 'năm';
  }
  return lower;
}

export function formatVndPerOccurrence(
  amount: number | string | null | undefined,
  locale: string,
): string {
  const numeric = Number(amount ?? 0);
  return `${numeric.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} VND / ${locale === 'vi' ? 'đợt' : 'occurrence'}`;
}

export function resolveCurrentQuote(request: ServiceRequest): ServiceRequest['currentQuote'] {
  const legacyQuotes = (request as { quotes?: ServiceRequest['currentQuote'][] }).quotes;
  return request.currentQuote ?? legacyQuotes?.[0] ?? null;
}

export function isQuoteAccepted(request: ServiceRequest): boolean {
  const currentQuote = resolveCurrentQuote(request);
  const legacyAcceptedVersion = (request as { acceptedQuoteVersion?: number | null })
    .acceptedQuoteVersion;
  return (
    (currentQuote?.id != null && request.acceptedQuoteId === currentQuote.id) ||
    request.acceptedQuoteId != null ||
    legacyAcceptedVersion != null
  );
}

export function isContractDepositSatisfied(request: ServiceRequest): boolean {
  return (
    request.depositStatus === undefined ||
    request.depositStatus === null ||
    request.depositStatus === 'PAID'
  );
}

export function allocatePerAssetQuoteTotals(
  assets: Array<{ assetId: string; directSubtotal: number; itemCount: number; assetName?: string | null; assetCode?: string | null }>,
  sharedTotal: number,
): { cycleTotalVnd: number; breakdowns: AssetQuoteBreakdown[] } {
  const directSum = assets.reduce((sum, item) => sum + item.directSubtotal, 0);
  const safeShared = Math.max(0, sharedTotal);
  let allocatedSoFar = 0;
  const breakdowns: AssetQuoteBreakdown[] = assets.map((asset, idx) => {
    let sharedShare = 0;
    if (safeShared > 0 && assets.length > 0) {
      if (idx === assets.length - 1) {
        sharedShare = Math.max(0, Math.round(safeShared - allocatedSoFar));
      } else if (directSum > 0) {
        sharedShare = Math.round((safeShared * asset.directSubtotal) / directSum);
        if (allocatedSoFar + sharedShare > safeShared) {
          sharedShare = Math.max(0, Math.round(safeShared - allocatedSoFar));
        }
      } else {
        sharedShare = Math.round(safeShared / assets.length);
      }
      allocatedSoFar += sharedShare;
    }
    return {
      assetId: asset.assetId,
      assetName: asset.assetName ?? null,
      assetCode: asset.assetCode ?? null,
      itemsSubtotalVnd: asset.directSubtotal,
      sharedAllocatedVnd: sharedShare,
      totalVnd: asset.directSubtotal + sharedShare,
      itemCount: asset.itemCount,
    };
  });
  return {
    cycleTotalVnd: directSum + safeShared,
    breakdowns,
  };
}

export function resolveQuoteCycleTotalVnd(
  request: ServiceRequest,
  quote: ServiceRequestQuote | null | undefined,
  explicitBuildingCount?: number,
): number {
  if (!quote) return 0;
  if (quote.cycleTotalVnd != null && Number(quote.cycleTotalVnd) > 0) {
    return Number(quote.cycleTotalVnd);
  }
  if (quote.assetBreakdowns && quote.assetBreakdowns.length > 0) {
    const sum = quote.assetBreakdowns.reduce((acc, item) => acc + Number(item.totalVnd ?? 0), 0);
    if (sum > 0) return sum;
  }
  if (quote.perAssetPricing && quote.lineItems && quote.lineItems.length > 0) {
    return quote.lineItems.reduce(
      (sum, item) => sum + Number(item.lineTotalVnd ?? item.unitPriceVnd * item.quantity),
      0,
    );
  }
  const unitPrice = Number(quote.pricePerOccurrenceVnd ?? quote.pricePerOccurrenceUsd ?? 0);
  const buildingCount = Math.max(
    1,
    explicitBuildingCount ?? request.requestAssets?.length ?? request.assetIds?.length ?? 1,
  );
  return unitPrice * buildingCount;
}

export function computeContractDepositPreview(
  request: ServiceRequest,
  fallbackDepositRate = 30,
): {
  depositRate: number;
  totalContractVnd: number;
  depositAmount: number;
  occurrenceCount: number;
} {
  const rate =
    request.depositRate != null && !Number.isNaN(Number(request.depositRate))
      ? Number(request.depositRate)
      : fallbackDepositRate;
  const allOccurrences = request.occurrences ?? [];
  const occurrenceTotal = allOccurrences.reduce(
    (sum, occ) => sum + Number(occ.totalPrice ?? 0),
    0,
  );
  const quote = resolveCurrentQuote(request);
  const buildingCount = Math.max(
    1,
    request.requestAssets?.length ?? request.assetIds?.length ?? 1,
  );
  const cycleCount =
    request.requestType === 'RECURRING' ? Math.max(1, request.occurrenceCount ?? 1) : 1;
  const count = allOccurrences.length > 0 ? allOccurrences.length : cycleCount * buildingCount;
  const cycleTotalVnd = resolveQuoteCycleTotalVnd(request, quote, buildingCount);
  const totalContractVnd =
    occurrenceTotal > 0 ? occurrenceTotal : cycleTotalVnd * cycleCount;
  const depositAmount =
    request.depositAmount != null
      ? Number(request.depositAmount)
      : Math.round((totalContractVnd * rate) / 100);
  return {
    depositRate: rate,
    totalContractVnd,
    depositAmount,
    occurrenceCount: count,
  };
}

export function resolveActiveStepIndex(
  status: string,
  hasOccurrences = false,
  depositPaid = true,
): number {
  switch (status) {
    case 'OPEN':
      return 0;
    case 'QUOTED':
      return 1;
    case 'ACCEPTED':
      return 2;
    case 'CONTRACT_SIGNED':
      return hasOccurrences && depositPaid ? 3 : 2;
    case 'ASSIGNED':
      return 3;
    case 'CANCELLED':
      return hasOccurrences ? (depositPaid ? 3 : 2) : 0;
    default:
      return 0;
  }
}

export interface MultiAssetCheckpointItem {
  label: string;
  unitDetail?: string | null;
}

export interface MultiAssetCheckpointGroup {
  assetId: string;
  assetCode?: string | null;
  assetName?: string | null;
  items: MultiAssetCheckpointItem[];
}

export function resolveMultiAssetCheckpoints(
  request: ServiceRequest,
  primaryAsset?: Asset | null,
): {
  groups: MultiAssetCheckpointGroup[];
  totalCount: number;
  source: 'QUOTED_PER_ASSET' | 'ASSET_PROFILES' | 'REQUEST';
} {
  const assets = resolveRequestAssets(request);
  const lineItems = request.currentQuote?.lineItems ?? [];
  const perAssetQuoteItems = lineItems.filter(
    (item) => Boolean(item.assetId) && Boolean(item.itemLabel?.trim()),
  );
  if (perAssetQuoteItems.length > 0 && assets.length > 1) {
    const groups: MultiAssetCheckpointGroup[] = assets.map((asset) => {
      const items = perAssetQuoteItems
        .filter((item) => item.assetId === asset.assetId)
        .map((item) => ({
          label: item.itemLabel.trim(),
          unitDetail: item.quantity > 1 ? `× ${item.quantity}` : null,
        }));
      return {
        assetId: asset.assetId,
        assetCode: asset.assetCode ?? null,
        assetName: asset.assetName ?? null,
        items,
      };
    });
    const totalCount = groups.reduce((sum, group) => sum + group.items.length, 0);
    return { groups, totalCount, source: 'QUOTED_PER_ASSET' };
  }

  if (assets.length > 1) {
    const profileGroups: MultiAssetCheckpointGroup[] = assets.map((asset) => {
      const rawItems =
        asset.inspectionItems && asset.inspectionItems.length > 0
          ? asset.inspectionItems
          : asset.assetId === request.assetId && primaryAsset?.inspectionItems?.length
            ? primaryAsset.inspectionItems
            : [];
      const items = normalizeCheckpointLabels(rawItems).map((label) => ({ label }));
      return {
        assetId: asset.assetId,
        assetCode: asset.assetCode ?? null,
        assetName: asset.assetName ?? null,
        items,
      };
    });
    const profileTotal = profileGroups.reduce((sum, group) => sum + group.items.length, 0);
    if (profileTotal > 0) {
      return { groups: profileGroups, totalCount: profileTotal, source: 'ASSET_PROFILES' };
    }
  }

  const requestCheckpoints = normalizeCheckpointLabels(request.inspectionItems);
  return {
    groups: [],
    totalCount: requestCheckpoints.length,
    source: 'REQUEST',
  };
}

export function resolveAssetDisplay(request: ServiceRequest, asset?: Asset | null) {
  const rawLocation = asset?.locationText || request.assetLocationText || null;
  const requestCheckpoints = (request.inspectionItems ?? [])
    .map((item) => item.trim())
    .filter(Boolean);
  const assetSuggestedCheckpoints = (asset?.inspectionItems ?? [])
    .map((item) => item.trim())
    .filter(Boolean);
  const hasRequestCheckpoints = requestCheckpoints.length > 0;
  const checkpointLabels = hasRequestCheckpoints ? requestCheckpoints : assetSuggestedCheckpoints;
  const checkpointsSource: 'REQUEST' | 'ASSET_SUGGESTED' = hasRequestCheckpoints
    ? 'REQUEST'
    : 'ASSET_SUGGESTED';
  return {
    name: asset?.name || request.assetName || '—',
    code: asset?.code || request.assetCode || null,
    location: rawLocation ? formatLocationLabel(rawLocation) : null,
    status: asset?.status || null,
    checkpointCount:
      hasRequestCheckpoints || asset?.inspectionItems ? checkpointLabels.length : null,
    checkpointLabels,
    checkpointsSource,
    heightMeters: asset?.structureHeightMeters ?? null,
    footprintAreaSquareMeters: asset?.footprintAreaSquareMeters ?? null,
  };
}

export function hasAcceptedScheduleWindow(request: ServiceRequest): boolean {
  const activeOccurrences = (request.occurrences ?? []).filter(
    (occ) => occ.status !== 'CANCELLED' && Boolean(occ.plannedStartAt) && Boolean(occ.plannedEndAt),
  );
  if (activeOccurrences.length > 0) {
    return true;
  }
  const quote = resolveCurrentQuote(request);
  return Boolean(
    request.acceptedQuoteId && quote?.firstOccurrenceStartAt && quote?.firstOccurrenceEndAt,
  );
}

export function formatRequestScheduleSummary(
  request: ServiceRequest,
  formatDate: (date: Date) => string,
  locale: string,
  t: (key: string) => string,
): string {
  const activeOccurrences = (request.occurrences ?? [])
    .filter((occ) => occ.status !== 'CANCELLED' && Boolean(occ.plannedStartAt) && Boolean(occ.plannedEndAt))
    .sort((left, right) => Date.parse(left.plannedStartAt) - Date.parse(right.plannedStartAt));
  const acceptedQuote = request.acceptedQuoteId ? resolveCurrentQuote(request) : null;

  if (activeOccurrences.length > 0 || (acceptedQuote?.firstOccurrenceStartAt && acceptedQuote?.firstOccurrenceEndAt)) {
    const localeTag = locale === 'vi' ? 'vi-VN' : 'en-US';
    const timeZone = request.timezone || undefined;
    const formatDay = (iso: string) => {
      try {
        return new Intl.DateTimeFormat(localeTag, {
          timeZone,
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
        }).format(new Date(iso));
      } catch {
        return formatDate(new Date(iso));
      }
    };
    const formatTime = (iso: string) => {
      try {
        return new Intl.DateTimeFormat(localeTag, {
          timeZone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(iso));
      } catch {
        return '';
      }
    };

    if (request.requestType !== 'RECURRING') {
      const startIso = activeOccurrences[0]?.plannedStartAt ?? acceptedQuote!.firstOccurrenceStartAt;
      const endIso =
        activeOccurrences.reduce(
          (latest, occ) =>
            Date.parse(occ.plannedEndAt) > Date.parse(latest) ? occ.plannedEndAt : latest,
          activeOccurrences[0]?.plannedEndAt ?? acceptedQuote!.firstOccurrenceEndAt,
        ) ?? acceptedQuote!.firstOccurrenceEndAt;
      const startDay = formatDay(startIso);
      const endDay = formatDay(endIso);
      const startTime = formatTime(startIso);
      const endTime = formatTime(endIso);
      const datePart = startDay === endDay ? startDay : `${startDay} – ${endDay}`;
      const timePart =
        startTime && endTime
          ? `${startTime} – ${endTime}`
          : formatFlightTimeRange(request.windowStart, request.windowEnd);
      return `${datePart} · ${timePart}`;
    }

    if (activeOccurrences.length > 0) {
      const firstOcc = activeOccurrences[0]!;
      const lastEndIso = activeOccurrences.reduce(
        (latest, occ) =>
          Date.parse(occ.plannedEndAt) > Date.parse(latest) ? occ.plannedEndAt : latest,
        firstOcc.plannedEndAt,
      );
      const startDay = formatDay(firstOcc.plannedStartAt);
      const endDay = formatDay(lastEndIso);
      const startTime = formatTime(firstOcc.plannedStartAt);
      const endTime = formatTime(firstOcc.plannedEndAt);
      const datePart = startDay === endDay ? startDay : `${startDay} – ${endDay}`;
      const timePart =
        startTime && endTime
          ? `${startTime} – ${endTime}`
          : formatFlightTimeRange(request.windowStart, request.windowEnd);
      const countPart = ` · ${activeOccurrences.length} ${locale === 'vi' ? 'đợt' : t('occurrences')}`;
      return `${datePart} · ${timePart}${countPart}`;
    }
  }

  const startLabel = formatDate(new Date(`${request.requestedFrom}T00:00:00`));
  const endLabel = request.requestedUntil
    ? formatDate(new Date(`${request.requestedUntil}T00:00:00`))
    : startLabel;
  const datePart =
    request.requestType === 'ONE_TIME' || !request.requestedUntil || request.requestedUntil === request.requestedFrom
      ? startLabel
      : `${startLabel} – ${endLabel}`;
  const timePart = formatFlightTimeRange(request.windowStart, request.windowEnd);
  if (request.requestType !== 'RECURRING') {
    return `${datePart} · ${timePart}`;
  }
  const count = request.occurrenceCount ?? request.occurrences.length;
  const countPart = count > 0 ? ` · ${count} ${locale === 'vi' ? 'đợt' : t('occurrences')}` : '';
  return `${datePart} · ${timePart}${countPart}`;
}

export function formatQuotedPriceSummary(
  request: ServiceRequest,
  locale: string,
): string | null {
  const quote = resolveCurrentQuote(request);
  if (!quote) return null;
  const buildingCount = Math.max(
    1,
    request.requestAssets?.length ?? request.assetIds?.length ?? 1,
  );
  const cycles =
    request.requestType === 'RECURRING'
      ? (request.occurrenceCount ??
        (request.occurrences.length > 0
          ? Math.max(1, Math.round(request.occurrences.length / buildingCount))
          : 0))
      : 1;
  const localeTag = locale === 'vi' ? 'vi-VN' : 'en-US';
  if (quote.perAssetPricing) {
    const cycleTotal = resolveQuoteCycleTotalVnd(request, quote, buildingCount);
    const effectiveCycles = cycles > 0 ? cycles : 1;
    const contractTotal = cycleTotal * effectiveCycles;
    const cycleText = `${cycleTotal.toLocaleString(localeTag)} VND / ${
      locale === 'vi' ? `đợt (${buildingCount} công trình)` : `cycle (${buildingCount} bldg)`
    }`;
    if (effectiveCycles <= 1) return cycleText;
    return `${cycleText} · ${effectiveCycles} ${
      locale === 'vi' ? 'chu kỳ' : 'cycles'
    } = ${contractTotal.toLocaleString(localeTag)} VND`;
  }
  const unitPrice = Number(quote.pricePerOccurrenceVnd ?? quote.pricePerOccurrenceUsd ?? 0);
  const base = formatVndPerOccurrence(unitPrice, locale);
  const count = cycles > 0 ? cycles * buildingCount : buildingCount;
  if (count <= 1) return base;
  const total = (unitPrice * count).toLocaleString(localeTag);
  return `${base} (${count} ${locale === 'vi' ? 'đợt' : 'occurrences'} · ${total} VND)`;
}

export function summarizeDispatchProgress(
  request: ServiceRequest,
  locale: string,
  t: (key: string) => string,
  fallbackDrones?: Array<{ id: string; model?: string | null; serialNumber?: string | null }>,
): string {
  const occurrences = request.occurrences ?? [];
  const activeOccurrences = occurrences.filter((occ) => occ.status !== 'CANCELLED');
  const assignedOccurrences = activeOccurrences.filter(
    (occ) => occ.status === 'ASSIGNED' || Boolean(occ.inspectorId) || Boolean(occ.droneId),
  );
  if (assignedOccurrences.length === 0) {
    return t('Not dispatched yet');
  }
  const primary = assignedOccurrences[0];
  if (!primary) {
    return t('Not dispatched yet');
  }
  let droneLabel = primary.droneLabel?.trim() || '';
  if (!droneLabel && primary.droneId && fallbackDrones?.length) {
    const matched = fallbackDrones.find((d) => d.id === primary.droneId);
    if (matched) {
      droneLabel = [matched.model, matched.serialNumber].filter(Boolean).join(' · ');
    }
  }
  const partnerLabel = [primary.inspectorName?.trim(), droneLabel].filter(Boolean).join(' · ');

  if (request.requestType === 'RECURRING' && activeOccurrences.length > 1) {
    const progress =
      locale === 'vi'
        ? `${assignedOccurrences.length}/${activeOccurrences.length} đợt đã gán`
        : `${assignedOccurrences.length}/${activeOccurrences.length} ${t('occurrences assigned')}`;
    return partnerLabel ? `${progress} · ${partnerLabel}` : progress;
  }

  return partnerLabel || t('Assigned');
}

/**
 * Deduplicates inspection checkpoint labels case-insensitively while preserving order.
 */
export function normalizeCheckpointLabels(items: string[] | undefined): string[] {
  if (!items || items.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

/**
 * Resolves all buildings/assets linked to a service request, falling back to the primary asset
 * fields when `requestAssets` is absent.
 */
export function resolveRequestAssets(request: ServiceRequest): ServiceRequestAssetSummary[] {
  if (request.requestAssets && request.requestAssets.length > 0) {
    return request.requestAssets;
  }
  if (request.assetIds && request.assetIds.length > 0) {
    return request.assetIds.map((id) =>
      id === request.assetId
        ? {
            assetId: id,
            assetName: request.assetName ?? null,
            assetCode: request.assetCode ?? null,
            assetLocationText: request.assetLocationText ?? null,
          }
        : { assetId: id },
    );
  }
  if (request.assetId) {
    return [
      {
        assetId: request.assetId,
        assetName: request.assetName ?? null,
        assetCode: request.assetCode ?? null,
        assetLocationText: request.assetLocationText ?? null,
      },
    ];
  }
  return [];
}

const AUTO_CADENCE_PATTERN = /^(Monthly inspection|Every \d+-month inspection|Inspection)$/i;

/**
 * Localizes backend auto-generated schedule cadence suffixes (`Inspection`,
 * `Monthly inspection`, `Every N-month inspection`) for display in Vietnamese.
 */
export function localizeCadenceLabel(cadenceRaw: string | undefined, locale: string): string {
  const cadence = (cadenceRaw ?? '').trim() || 'Inspection';
  if (locale !== 'vi') return cadence;
  if (/^Monthly inspection$/i.test(cadence)) {
    return 'Kiểm tra hàng tháng';
  }
  const intervalMatch = cadence.match(/^Every (\d+)-month inspection$/i);
  if (intervalMatch) {
    return `Kiểm tra mỗi ${intervalMatch[1]} tháng`;
  }
  if (/^Inspection$/i.test(cadence)) {
    return 'Kiểm tra';
  }
  return cadence;
}

/**
 * Translates backend auto-generated service request descriptions such as
 * `"MALL-B · Monthly inspection"` or `"2 buildings · Monthly inspection"` into the
 * active locale while leaving custom customer-authored descriptions intact.
 */
export function localizeAutoRequestDescription(
  rawDescription: string | null | undefined,
  locale: string,
): string {
  const raw = (rawDescription ?? '').trim();
  if (!raw || locale !== 'vi') return raw;
  const separatorIdx = raw.lastIndexOf(' · ');
  if (separatorIdx <= 0) return raw;
  const prefix = raw.slice(0, separatorIdx).trim();
  const suffix = raw.slice(separatorIdx + 3).trim();
  if (!AUTO_CADENCE_PATTERN.test(suffix)) return raw;
  const localizedCadence = localizeCadenceLabel(suffix, 'vi');
  const multiPrefixMatch = prefix.match(/^(\d+)\s+buildings?$/i);
  if (multiPrefixMatch) {
    return `${localizedCadence} · ${multiPrefixMatch[1]} công trình`;
  }
  return `${prefix} · ${localizedCadence}`;
}

/**
 * Normalizes multi-building request titles so system-generated descriptions treat all included
 * buildings equally instead of showcasing only the first building with `(+N)`, and localizes
 * backend auto-generated cadence suffixes for single- and multi-building requests.
 */
export function resolveRequestDisplayTitle(request: ServiceRequest, locale: string): string {
  const raw = (request.description ?? '').trim();
  const assets = resolveRequestAssets(request);
  if (assets.length <= 1) {
    return localizeAutoRequestDescription(raw, locale) || request.assetName || '—';
  }
  const autoMatch =
    raw.match(/^.+ \(\+\d+\) · (.+)$/) ?? raw.match(/^\d+ buildings? · (.+)$/i);
  if (raw && !autoMatch) {
    return raw;
  }
  const cadenceLabel = localizeCadenceLabel(autoMatch?.[1], locale);
  if (locale === 'vi') {
    return `${cadenceLabel} · ${assets.length} công trình`;
  }
  return `${assets.length} buildings · ${cadenceLabel}`;
}
