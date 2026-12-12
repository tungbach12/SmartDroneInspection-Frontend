import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import {
  formatUnitBasisShortLabel,
  normalizeDefaultUnitBasis,
  resolveCatalogLineSizing,
} from '@/features/assets/api/catalogApi';
import { useAsset } from '@/features/assets/hooks/useAssets';
import { useChecklistTemplates } from '@/features/assets/hooks/useCatalog';
import { NoFlyFootprintAlert } from '@/shared/airspace/RestrictedAirspaceNotice';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type {
  IssueServiceQuoteInput,
  QuoteLineItem,
  ServiceRequest,
  ServiceRequestAssetSummary,
} from '../../api/contractApi';
import { enumerateMonthlySchedule } from '../../api/recurrenceSchedule';
import { dateTimeInputToInstant, instantToDateTimeInput } from '../../api/scheduleTime';
import {
  useCancelServiceRequest,
  useContractDepositPolicy,
  useIssueServiceQuote,
} from '../../hooks/useContracts';
import {
  allocatePerAssetQuoteTotals,
  extractContractErrorText,
  normalizeCheckpointLabels,
  resolveCurrentQuote,
  resolveRequestAssets,
  resolveRequestDisplayTitle,
} from '../../shared/contractStage';
import { MediaQuotaFields } from '@/shared/ui/MediaQuotaFields';
import { isMediaQuotaValid } from '@/shared/ui/mediaQuotaValues';
import { QuoteTermsSummary } from '../../shared/QuoteTermsSummary';
import { RequestCheckpointsEditor } from '../components/RequestCheckpointsEditor';

interface ManagerQuoteWorkspaceProps {
  request: ServiceRequest;
  onChanged: () => void;
  onError: (message: string) => void;
  onOpenInbox: (requestId: string) => void;
}

interface QuoteLineDraft {
  assetId: string | null;
  itemLabel: string;
  quantity: string;
  unitLabel: string;
  unitPriceVnd: string;
  minPhotos?: string;
  minVideos?: string;
}

type DimensionBasis = 'fixed' | 'area_m2' | 'area_block_100' | 'height_m' | 'custom';

function resolveAssetDimensions(
  assetId: string | null,
  requestAssets: ServiceRequestAssetSummary[],
  primaryAssetDetail?: {
    id?: string;
    structureHeightMeters?: number | null;
    footprintAreaSquareMeters?: number | null;
  } | null,
): { areaM2: number | null; heightM: number | null } {
  const summary = assetId ? requestAssets.find((a) => a.assetId === assetId) : requestAssets[0];
  const matchesPrimary =
    !assetId ||
    (primaryAssetDetail?.id != null &&
      primaryAssetDetail.id === (summary?.assetId ?? assetId));
  const area =
    summary?.footprintAreaSquareMeters ??
    (matchesPrimary ? primaryAssetDetail?.footprintAreaSquareMeters : null) ??
    null;
  const height =
    summary?.structureHeightMeters ??
    (matchesPrimary ? primaryAssetDetail?.structureHeightMeters : null) ??
    null;
  return {
    areaM2: area != null && Number(area) > 0 ? Number(area) : null,
    heightM: height != null && Number(height) > 0 ? Number(height) : null,
  };
}

function inferDimensionBasis(unitLabel: string): DimensionBasis {
  const normalized = unitLabel.trim().toLowerCase();
  if (!normalized) return 'fixed';
  if (normalized === 'm²' || normalized === 'm2') return 'area_m2';
  if (normalized === 'block 100 m²' || normalized === '100 m²' || normalized === '100m2') {
    return 'area_block_100';
  }
  if (normalized === 'm' || normalized === 'm height' || normalized === 'm (chiều cao)') {
    return 'height_m';
  }
  return 'custom';
}

const bentoTileSx = {
  border: '1px solid',
  borderColor: 'divider',
  borderRadius: '10px',
  bgcolor: 'background.paper',
  p: { xs: 1.75, sm: 2.25 },
} as const;

/**
 * Accepts "11000000", "11,000,000" and the Vietnamese "11.000.000" grouping so a Manager typing
 * the local convention is not rejected. Returns null when the value is not a usable amount.
 */
function parsePriceInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s/g, '');
  if (!trimmed) return null;
  const dotGroups = /^\d{1,3}(\.\d{3})+$/.test(trimmed);
  const commaGroups = /^\d{1,3}(,\d{3})+$/.test(trimmed);
  const normalized = dotGroups
    ? trimmed.replaceAll('.', '')
    : commaGroups
      ? trimmed.replaceAll(',', '')
      : trimmed.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

/**
 * Step 2 of the Manager flow: prepare the commercial quote (scope, schedule, price).
 *
 * The Inspector and drone are deliberately not selected here. Dispatch assigns the partner pair in
 * step 4, and the Inspector confirms the schedule before the flight is locked in.
 */
export function ManagerQuoteWorkspace({
  request,
  onChanged,
  onError,
  onOpenInbox,
}: ManagerQuoteWorkspaceProps) {
  const { locale, t } = useLocale();
  const localeTag = locale === 'vi' ? 'vi-VN' : 'en-US';

  const requestAssets = resolveRequestAssets(request);
  const buildingCount = Math.max(1, requestAssets.length);
  const currentQuote = resolveCurrentQuote(request);
  const save = useIssueServiceQuote(request.id);
  const cancelRequest = useCancelServiceRequest(request.id);
  const depositPolicy = useContractDepositPolicy?.();
  const assetQuery = useAsset(request.assetId);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false);
  const [catalogPickerAssetId, setCatalogPickerAssetId] = useState<string | null>(
    () => requestAssets[0]?.assetId ?? request.assetId ?? null,
  );
  const [customCheckpointInput, setCustomCheckpointInput] = useState('');
  const [customCheckpointByAsset, setCustomCheckpointByAsset] = useState<Record<string, string>>({});
  const [sharedFeeInput, setSharedFeeInput] = useState('');
  const [sharedFeeExpanded, setSharedFeeExpanded] = useState(false);

  const catalogTargetAsset =
    requestAssets.find((asset) => asset.assetId === catalogPickerAssetId) ?? requestAssets[0] ?? null;
  const activeCategoryId =
    catalogTargetAsset?.categoryId ??
    (catalogTargetAsset?.assetId === request.assetId || !catalogTargetAsset
      ? assetQuery?.data?.categoryId
      : null) ??
    assetQuery?.data?.categoryId ??
    null;
  const categoryTemplatesQuery = useChecklistTemplates?.(
    { type: 'CATEGORY_INSPECTION_ITEM', categoryId: activeCategoryId },
    Boolean(activeCategoryId),
  );
  const categoryTemplates = categoryTemplatesQuery?.data ?? [];

  const [scope, setScope] = useState(
    currentQuote?.scopeSnapshot ?? resolveRequestDisplayTitle(request, locale),
  );
  const [start, setStart] = useState(() =>
    currentQuote
      ? instantToDateTimeInput(currentQuote.firstOccurrenceStartAt, request.timezone)
      : `${request.requestedFrom}T08:00`,
  );
  const [end, setEnd] = useState(() =>
    currentQuote
      ? instantToDateTimeInput(currentQuote.firstOccurrenceEndAt, request.timezone)
      : `${request.requestedFrom}T10:00`,
  );
  const [price, setPrice] = useState(() =>
    currentQuote
      ? String(currentQuote.pricePerOccurrenceVnd ?? currentQuote.pricePerOccurrenceUsd ?? '')
      : '',
  );
  const [lineItems, setLineItems] = useState<QuoteLineDraft[]>(() =>
    (currentQuote?.lineItems ?? []).map((item) => ({
      assetId: buildingCount > 1 ? (item.assetId ?? null) : null,
      itemLabel: item.itemLabel,
      quantity: String(item.quantity ?? 1),
      unitLabel: item.unitLabel ?? '',
      unitPriceVnd: String(item.unitPriceVnd ?? ''),
      minPhotos: String(item.minPhotos ?? 0),
      minVideos: String(item.minVideos ?? 0),
    })),
  );
  // A saved quote waits for the customer. The editable form only opens when the Manager
  // explicitly starts a revision, so the default view answers "what happens next?".
  const [quoteEditing, setQuoteEditing] = useState(false);

  const hasLineItems = lineItems.length > 0;
  const hasPerAssetItems =
    buildingCount > 1 && lineItems.some((row) => Boolean(row.assetId));

  const perAssetAllocation =
    buildingCount > 1
      ? allocatePerAssetQuoteTotals(
          requestAssets.map((asset) => {
            const owned = lineItems.filter((row) => row.assetId === asset.assetId);
            const directSubtotal = owned.reduce((sum, row) => {
              const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
              const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
              return sum + unit * qty;
            }, 0);
            return {
              assetId: asset.assetId,
              assetName: asset.assetName ?? null,
              assetCode: asset.assetCode ?? null,
              directSubtotal,
              itemCount: owned.length,
            };
          }),
          lineItems
            .filter((row) => !row.assetId)
            .reduce((sum, row) => {
              const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
              const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
              return sum + unit * qty;
            }, 0),
        )
      : null;

  const computedLineItemsTotal = lineItems.reduce((sum, row) => {
    const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
    const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
    return sum + unit * qty;
  }, 0);
  const fallbackUnitPriceValue = parsePriceInput(price) ?? 0;
  const effectivePriceValue = hasLineItems
    ? computedLineItemsTotal
    : fallbackUnitPriceValue;
  const cycleTotalVnd =
    buildingCount > 1
      ? hasPerAssetItems
        ? (perAssetAllocation?.cycleTotalVnd ?? computedLineItemsTotal)
        : effectivePriceValue * buildingCount
      : effectivePriceValue;

  const lineBreakdown = lineItems.map((row, index) => {
    const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
    const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
    const subtotal = unit * qty;
    return {
      index,
      label: row.itemLabel.trim() || `${locale === 'vi' ? 'Hạng mục' : 'Item'} #${index + 1}`,
      qty,
      subtotal,
    };
  });

  const activeCatalogTargetId = buildingCount > 1 ? catalogTargetAsset?.assetId ?? null : null;

  const sharedFeeKeys =
    buildingCount > 1
      ? new Set(
          lineItems
            .filter((row) => row.assetId === null)
            .map((row) => row.itemLabel.trim().toLowerCase())
            .filter(Boolean),
        )
      : new Set<string>();
  const otherAssetKeys =
    buildingCount > 1
      ? new Set(
          lineItems
            .filter((row) => row.assetId != null && row.assetId !== activeCatalogTargetId)
            .map((row) => row.itemLabel.trim().toLowerCase())
            .filter(Boolean),
        )
      : new Set<string>();

  const rawRequestSuggestions = normalizeCheckpointLabels(request.inspectionItems);
  const rawAssetSuggestedItems =
    buildingCount > 1 && catalogTargetAsset
      ? catalogTargetAsset.inspectionItems?.length
        ? catalogTargetAsset.inspectionItems
        : catalogTargetAsset.assetId === request.assetId
          ? assetQuery?.data?.inspectionItems
          : []
      : assetQuery?.data?.inspectionItems;
  const activeTemplates = categoryTemplates
    .filter((item) => item.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeTemplateLabels = normalizeCheckpointLabels(activeTemplates.map((item) => item.label));

  const activeBuildingAllowedKeys = new Set([
    ...normalizeCheckpointLabels(rawAssetSuggestedItems).map((label) => label.toLowerCase()),
    ...activeTemplateLabels.map((label) => label.toLowerCase()),
  ]);
  const requestSuggestions =
    buildingCount > 1
      ? rawRequestSuggestions.filter((label) => {
          const key = label.toLowerCase();
          if (sharedFeeKeys.has(key)) return false;
          if (otherAssetKeys.has(key) && !activeBuildingAllowedKeys.has(key)) return false;
          return true;
        })
      : rawRequestSuggestions;
  const requestSuggestionKeys = new Set(requestSuggestions.map((label) => label.toLowerCase()));
  const assetSuggestions = normalizeCheckpointLabels(rawAssetSuggestedItems).filter(
    (label) => !requestSuggestionKeys.has(label.toLowerCase()) && !sharedFeeKeys.has(label.toLowerCase()),
  );
  const assetSuggestionKeys = new Set([
    ...requestSuggestionKeys,
    ...assetSuggestions.map((label) => label.toLowerCase()),
  ]);
  const categorySuggestionLabels = activeTemplateLabels.filter(
    (label) =>
      !assetSuggestionKeys.has(label.toLowerCase()) &&
      !sharedFeeKeys.has(label.toLowerCase()),
  );

  const defaultTemplateByLabel = new Map(
    activeTemplates.map((item) => [item.label.trim().toLowerCase(), item]),
  );

  const resolveDefaultUnitPriceInput = (label: string): string => {
    const configuredPrice = defaultTemplateByLabel.get(label.trim().toLowerCase())?.defaultUnitPriceVnd;
    return configuredPrice != null && configuredPrice > 0
      ? String(Math.round(configuredPrice))
      : '';
  };

  const allCatalogSuggestions = normalizeCheckpointLabels([
    ...requestSuggestions,
    ...assetSuggestions,
    ...categorySuggestionLabels,
  ]);

  const activeCatalogItemCount =
    buildingCount > 1
      ? lineItems.filter((row) => row.assetId === activeCatalogTargetId).length
      : lineItems.length;
  const selectedItemKeys = new Set(
    lineItems
      .filter((row) => (buildingCount > 1 ? row.assetId === activeCatalogTargetId : true))
      .map((row) => row.itemLabel.trim().toLowerCase())
      .filter(Boolean),
  );

  const catalogSuggestionGroups = [
    {
      title: locale === 'vi' ? 'Hạng mục từ yêu cầu' : 'Requested checklist',
      items: requestSuggestions.filter((item) => !selectedItemKeys.has(item.toLowerCase())),
      loading: false,
    },
    {
      title: t('Suggested from asset'),
      items: assetSuggestions.filter((item) => !selectedItemKeys.has(item.toLowerCase())),
      loading: false,
    },
    {
      title: t('Category templates'),
      items: categorySuggestionLabels.filter((item) => !selectedItemKeys.has(item.toLowerCase())),
      loading: Boolean(activeCategoryId && categoryTemplatesQuery?.isPending),
    },
  ].filter((group) => group.items.length > 0 || group.loading);

  const syncLineItems = (next: QuoteLineDraft[]) => {
    setLineItems(next);
    if (next.length > 0) {
      const nextSum = next.reduce((sum, row) => {
        const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
        const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
        return sum + unit * qty;
      }, 0);
      const meanPrice = buildingCount > 1 && next.some((row) => Boolean(row.assetId))
        ? Math.round(nextSum / buildingCount)
        : nextSum;
      setPrice(meanPrice > 0 ? String(meanPrice) : '');
    }
  };

  // The Manager may move the first visit later; recurring previews follow the proposed date.
  const proposedStartDate = start.slice(0, 10) || request.requestedFrom;
  const recurringDates =
    request.requestType === 'RECURRING'
      ? enumerateMonthlySchedule(proposedStartDate, request.recurrenceInterval ?? 1, {
          ...(request.occurrenceCount != null
            ? { count: request.occurrenceCount }
            : { endDate: request.recurrenceEndDate ?? request.requestedUntil }),
          maxOccurrences: 100,
        })
      : [];
  const customerEndDate = request.recurrenceEndDate ?? request.requestedUntil;
  const proposedDateChanged =
    Boolean(proposedStartDate) && proposedStartDate !== request.requestedFrom;
  const dateLabelOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  };
  const proposedDateLabel = new Date(`${proposedStartDate}T12:00:00`).toLocaleDateString(
    localeTag,
    dateLabelOptions,
  );
  const requestedDateLabel = new Date(`${request.requestedFrom}T12:00:00`).toLocaleDateString(
    localeTag,
    dateLabelOptions,
  );

  const handleStartChange = (value: string) => {
    const previousDate = start.slice(0, 10);
    setStart(value);
    if (value && end.slice(0, 10) === previousDate) {
      setEnd(`${value.slice(0, 10)}T${end.slice(11)}`);
    }
  };

  const openCatalogForAsset = (targetAssetId: string | null) => {
    if (targetAssetId) {
      setCatalogPickerAssetId(targetAssetId);
    }
    setCatalogPickerOpen(true);
  };

  const addCheckpointsToQuote = (
    candidates: string[],
    targetAssetId: string | null = buildingCount > 1 ? activeCatalogTargetId : null,
  ) => {
    const targetKeys = new Set(
      lineItems
        .filter((row) => (buildingCount > 1 ? row.assetId === targetAssetId : true))
        .map((row) => row.itemLabel.trim().toLowerCase())
        .filter(Boolean),
    );
    const additions = normalizeCheckpointLabels(candidates).filter(
      (label) => !targetKeys.has(label.toLowerCase()),
    );
    if (additions.length === 0) return;
    const dims = resolveAssetDimensions(
      targetAssetId ?? request.assetId ?? null,
      requestAssets,
      assetQuery?.data,
    );
    syncLineItems([
      ...lineItems,
      ...additions.map((label) => {
        const tpl = defaultTemplateByLabel.get(label.trim().toLowerCase());
        const sizing = resolveCatalogLineSizing(tpl?.defaultUnitBasis, dims);
        return {
          assetId: buildingCount > 1 ? targetAssetId : null,
          itemLabel: label,
          quantity: String(sizing.quantity),
          unitLabel: sizing.unitLabel,
          unitPriceVnd: resolveDefaultUnitPriceInput(label),
          minPhotos: String(tpl?.defaultMinPhotos ?? 0),
          minVideos: String(tpl?.defaultMinVideos ?? 0),
        };
      }),
    ]);
  };

  const handleAddCustomCheckpointForAsset = (targetAssetId: string | null, rawInput?: string) => {
    const sourceText =
      rawInput !== undefined
        ? rawInput
        : targetAssetId
          ? (customCheckpointByAsset[targetAssetId] ?? '')
          : customCheckpointInput;
    const trimmed = sourceText.trim();
    if (!trimmed) {
      syncLineItems([
        ...lineItems,
        {
          assetId: buildingCount > 1 ? targetAssetId : null,
          itemLabel: '',
          quantity: '1',
          unitLabel: '',
          unitPriceVnd: '',
        },
      ]);
      return;
    }
    addCheckpointsToQuote([trimmed], buildingCount > 1 ? targetAssetId : null);
    if (targetAssetId && buildingCount > 1) {
      setCustomCheckpointByAsset((prev) => ({ ...prev, [targetAssetId]: '' }));
    } else if (rawInput !== undefined && targetAssetId === null && buildingCount > 1) {
      setSharedFeeInput('');
    } else {
      setCustomCheckpointInput('');
    }
  };

  const handleAddCustomCheckpoint = () => {
    handleAddCustomCheckpointForAsset(null, customCheckpointInput);
  };

  const handleDimensionBasisChange = (rowIdx: number, basis: DimensionBasis) => {
    const row = lineItems[rowIdx];
    if (!row) return;
    const dims = resolveAssetDimensions(row.assetId, requestAssets, assetQuery?.data);
    let nextQty = row.quantity || '1';
    let nextUnitLabel = '';
    if (basis === 'area_m2') {
      if (dims.areaM2 != null) {
        nextQty = String(Math.max(1, Math.round(dims.areaM2)));
      }
      nextUnitLabel = 'm²';
    } else if (basis === 'area_block_100') {
      if (dims.areaM2 != null) {
        nextQty = String(Math.max(1, Math.ceil(dims.areaM2 / 100)));
      }
      nextUnitLabel = 'block 100 m²';
    } else if (basis === 'height_m') {
      if (dims.heightM != null) {
        nextQty = String(Math.max(1, Math.round(dims.heightM)));
      }
      nextUnitLabel = 'm';
    } else if (basis === 'fixed') {
      nextQty = '1';
      nextUnitLabel = '';
    } else {
      nextUnitLabel = row.unitLabel;
    }
    const next = [...lineItems];
    next[rowIdx] = { ...row, quantity: nextQty, unitLabel: nextUnitLabel };
    syncLineItems(next);
  };

  const cycles =
    request.requestType === 'RECURRING' && recurringDates.length > 0
      ? recurringDates.length
      : 1;
  const totalVisits = cycles * buildingCount;
  const contractTotalVnd =
    buildingCount > 1
      ? hasPerAssetItems
        ? cycleTotalVnd * cycles
        : effectivePriceValue * totalVisits
      : effectivePriceValue * totalVisits;
  const configuredDepositRate =
    depositPolicy?.data?.depositRate != null && Number.isFinite(depositPolicy.data.depositRate)
      ? depositPolicy.data.depositRate
      : null;

  const saveQuote = async () => {
    if (!scope.trim()) {
      onError(t('Enter the quoted inspection scope.'));
      return;
    }
    let parsedLineItems: QuoteLineItem[] | undefined;
    let amount: number | null;
    if (lineItems.length > 0) {
      parsedLineItems = [];
      for (const row of lineItems) {
        const label = row.itemLabel.trim();
        const unit = parsePriceInput(row.unitPriceVnd);
        const qty = Number.parseInt(row.quantity, 10);
        if (!label || unit === null || unit <= 0 || !Number.isInteger(qty) || qty < 1) {
          onError(
            locale === 'vi'
              ? 'Nhập tên, số lượng và đơn giá dương cho từng hạng mục.'
              : 'Enter label, positive quantity, and positive unit price for each item.',
          );
          return;
        }
        if (!isMediaQuotaValid(row.minPhotos) || !isMediaQuotaValid(row.minVideos)) {
          onError(locale === 'vi' ? 'Định mức ảnh và video phải là số nguyên không âm.' : 'Photo and video minimums must be non-negative integers.');
          return;
        }
        const minPhotos = Number(row.minPhotos ?? 0);
        const minVideos = Number(row.minVideos ?? 0);
        const trimmedUnit = row.unitLabel.trim();
        parsedLineItems.push({
          ...(buildingCount > 1 && row.assetId ? { assetId: row.assetId } : {}),
          itemLabel: label,
          ...(trimmedUnit ? { unitLabel: trimmedUnit } : {}),
          quantity: qty,
          unitPriceVnd: unit,
          ...(minPhotos > 0 ? { minPhotos } : {}),
          ...(minVideos > 0 ? { minVideos } : {}),
        });
      }
      const containsPerAssetItems =
        buildingCount > 1 && parsedLineItems.some((item) => Boolean(item.assetId));
      if (containsPerAssetItems && perAssetAllocation) {
        const missingAssets = perAssetAllocation.breakdowns
          .filter((b) => b.itemsSubtotalVnd <= 0)
          .map((b) => (b.assetCode ? `${b.assetCode} ${b.assetName ?? ''}`.trim() : b.assetName ?? b.assetId));
        if (missingAssets.length > 0) {
          onError(
            locale === 'vi'
              ? `Mỗi công trình cần có ít nhất 1 hạng mục với thành tiền dương: ${missingAssets.join(', ')}.`
              : `Each building needs at least one priced item (> 0 VND): ${missingAssets.join(', ')}.`,
          );
          return;
        }
        amount = Math.round((perAssetAllocation.cycleTotalVnd / buildingCount) * 100) / 100;
      } else {
        amount = parsedLineItems.reduce((sum, item) => sum + item.unitPriceVnd * item.quantity, 0);
      }
    } else {
      amount = parsePriceInput(price);
    }
    if (amount === null || amount <= 0) {
      onError(t('Enter a positive price with no more than two decimal places.'));
      return;
    }
    try {
      const startAt = dateTimeInputToInstant(start, request.timezone);
      const endAt = dateTimeInputToInstant(end, request.timezone);
      if (Date.parse(endAt) <= Date.parse(startAt)) {
        onError(t('The proposed occurrence end must be after its start.'));
        return;
      }
      const firstDate = start.slice(0, 10);
      const lastDate = end.slice(0, 10);
      if (firstDate < request.requestedFrom) {
        onError(t('The first inspection cannot be earlier than the customer-requested date.'));
        return;
      }
      if (lastDate !== firstDate) {
        onError(t('The first occurrence must start and end on the same day.'));
        return;
      }
      if (request.requestType === 'RECURRING' && request.occurrenceCount == null) {
        if (
          firstDate > customerEndDate ||
          recurringDates.length < 2 ||
          (recurringDates.at(-1) ?? firstDate) > customerEndDate
        ) {
          onError(
            t(
              'The revised schedule must keep at least two occurrences on or before the customer-selected end date.',
            ),
          );
          return;
        }
      }
      onError('');
      const hasPerAssetSave =
        buildingCount > 1 && Boolean(parsedLineItems?.some((item) => Boolean(item.assetId)));
      await save.mutateAsync({
        scopeSnapshot: scope.trim(),
        firstOccurrenceStartAt: startAt,
        firstOccurrenceEndAt: endAt,
        pricePerOccurrenceVnd: amount,
        requiredDroneFeatureCodes: [],
        ...(parsedLineItems && parsedLineItems.length > 0
          ? {
              ...(!hasPerAssetSave
                ? {
                    inspectionItems: normalizeCheckpointLabels(
                      parsedLineItems.map((item) => item.itemLabel),
                    ),
                  }
                : {}),
              lineItems: parsedLineItems,
            }
          : {}),
      } satisfies IssueServiceQuoteInput);
      setQuoteEditing(false);
      onChanged();
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to save quote.'));
    }
  };

  const renderLineItemRows = (
    entries: Array<{ row: QuoteLineDraft; index: number }>,
    dims: { areaM2: number | null; heightM: number | null },
    itemColumnLabel?: string,
  ) => {
    const showBasisColumn = Boolean(
      dims.areaM2 != null ||
        dims.heightM != null ||
        entries.some(({ row }) => Boolean(row.unitLabel.trim())),
    );
    const gridTemplate = showBasisColumn
      ? 'minmax(160px, 1.5fr) 118px 80px 118px 108px 28px'
      : 'minmax(160px, 1.5fr) 80px 140px 116px 28px';

    return (
      <Box sx={{ overflowX: 'auto' }}>
        <Stack spacing={1} sx={{ minWidth: { sm: showBasisColumn ? 640 : 540 } }}>
          <Box
            sx={{
              display: { xs: 'none', sm: 'grid' },
              gridTemplateColumns: gridTemplate,
              gap: 1,
              px: 1,
              py: 0.9,
              borderRadius: '8px',
              bgcolor: 'action.hover',
            }}
          >
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{ fontWeight: 700, fontSize: '0.6875rem', letterSpacing: '0.05em' }}
            >
              {itemColumnLabel ?? (locale === 'vi' ? 'HẠNG MỤC KIỂM TRA' : 'CHECKPOINT ITEM')}
            </Typography>
            {showBasisColumn && (
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{ fontWeight: 700, fontSize: '0.6875rem', letterSpacing: '0.05em' }}
              >
                {locale === 'vi' ? 'ĐVT / KÍCH THƯỚC' : 'UNIT / SIZE'}
              </Typography>
            )}
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{
                fontWeight: 700,
                fontSize: '0.6875rem',
                letterSpacing: '0.05em',
                textAlign: 'center',
              }}
            >
              {locale === 'vi' ? 'SL' : 'QTY'}
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{
                fontWeight: 700,
                fontSize: '0.6875rem',
                letterSpacing: '0.05em',
                textAlign: 'right',
              }}
            >
              {locale === 'vi' ? 'ĐƠN GIÁ (VND)' : 'UNIT PRICE (VND)'}
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{
                fontWeight: 700,
                fontSize: '0.6875rem',
                letterSpacing: '0.05em',
                textAlign: 'right',
              }}
            >
              {locale === 'vi' ? 'THÀNH TIỀN' : 'SUBTOTAL'}
            </Typography>
            <Box />
          </Box>

        {entries.map(({ row, index }, localIdx) => {
          const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
          const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
          const rowSubtotal = unit * qty;
          const basis = inferDimensionBasis(row.unitLabel);

          return (
            <Box
              key={index}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: gridTemplate },
                gap: 1,
                alignItems: 'center',
                py: 0.75,
                px: 0.75,
                borderRadius: '8px',
                borderBottom: localIdx < entries.length - 1 ? '1px solid' : 'none',
                borderColor: 'divider',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <TextField
                size="small"
                fullWidth
                placeholder={locale === 'vi' ? 'Hạng mục kiểm tra' : 'Checkpoint item'}
                value={row.itemLabel}
                onChange={(e) => {
                  const next = [...lineItems];
                  next[index] = { ...row, itemLabel: e.target.value };
                  syncLineItems(next);
                }}
              />

              {showBasisColumn && (
                <Select
                  size="small"
                  value={basis}
                  onChange={(e) =>
                    handleDimensionBasisChange(index, e.target.value as DimensionBasis)
                  }
                  inputProps={{
                    'aria-label': locale === 'vi' ? 'Đơn vị tính' : 'Unit basis',
                  }}
                  sx={{ fontSize: '0.8125rem' }}
                >
                  <MenuItem value="fixed">{locale === 'vi' ? 'Cố định' : 'Fixed'}</MenuItem>
                  {(dims.areaM2 != null || basis === 'area_m2') && (
                    <MenuItem value="area_m2">
                      {dims.areaM2 != null ? `m² (${Math.round(dims.areaM2)})` : 'm²'}
                    </MenuItem>
                  )}
                  {(dims.areaM2 != null || basis === 'area_block_100') && (
                    <MenuItem value="area_block_100">
                      {dims.areaM2 != null
                        ? `100m² (${Math.max(1, Math.ceil(dims.areaM2 / 100))})`
                        : 'block 100 m²'}
                    </MenuItem>
                  )}
                  {(dims.heightM != null || basis === 'height_m') && (
                    <MenuItem value="height_m">
                      {dims.heightM != null ? `H (${Math.round(dims.heightM)} m)` : 'm'}
                    </MenuItem>
                  )}
                  {basis === 'custom' && <MenuItem value="custom">{row.unitLabel}</MenuItem>}
                </Select>
              )}

              <TextField
                size="small"
                type="number"
                value={row.quantity}
                onChange={(e) => {
                  const next = [...lineItems];
                  next[index] = { ...row, quantity: e.target.value };
                  syncLineItems(next);
                }}
                sx={{
                  '& .MuiOutlinedInput-input': {
                    px: 1,
                    MozAppearance: 'textfield',
                  },
                  '& input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button': {
                    WebkitAppearance: 'none',
                    margin: 0,
                  },
                }}
                slotProps={{
                  htmlInput: {
                    min: 1,
                    'aria-label': locale === 'vi' ? 'Số lượng' : 'Quantity',
                    style: { textAlign: 'center', fontVariantNumeric: 'tabular-nums' },
                  },
                }}
              />

              <TextField
                size="small"
                placeholder="500000"
                value={row.unitPriceVnd}
                onChange={(e) => {
                  const next = [...lineItems];
                  next[index] = { ...row, unitPriceVnd: e.target.value };
                  syncLineItems(next);
                }}
                slotProps={{
                  htmlInput: {
                    inputMode: 'decimal',
                    spellCheck: false,
                    'aria-label': locale === 'vi' ? 'Đơn giá (VND)' : 'Unit price (VND)',
                    style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
                  },
                }}
              />

              <Typography
                variant="body2"
                sx={{
                  fontWeight: 700,
                  textAlign: { xs: 'left', sm: 'right' },
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                {rowSubtotal.toLocaleString(localeTag)} ₫
              </Typography>

              <IconButton
                size="small"
                aria-label={locale === 'vi' ? 'Xóa dòng' : 'Remove item'}
                onClick={() => syncLineItems(lineItems.filter((_, i) => i !== index))}
                sx={{ justifySelf: { xs: 'start', sm: 'center' } }}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
              {(buildingCount === 1 || row.assetId) && (
                <Box sx={{ gridColumn: '1 / -1', maxWidth: 420 }}>
                  <MediaQuotaFields value={row} onChange={(quotas) => {
                    const next = [...lineItems];
                    next[index] = { ...row, ...quotas };
                    syncLineItems(next);
                  }} />
                </Box>
              )}
            </Box>
          );
        })}
        </Stack>
      </Box>
    );
  };

  // A saved quote is locked: the Manager must click "Edit quote" to unlock the form again.
  const showQuoteForm = currentQuote === null || quoteEditing;
  const sharedEntries = lineItems
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !row.assetId);
  const sharedSubtotal = sharedEntries.reduce((sum, { row }) => {
    const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
    const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
    return sum + unit * qty;
  }, 0);
  const sharedTitle =
    locale === 'vi'
      ? 'Phí chung hợp đồng (tùy chọn · phân bổ tỷ lệ)'
      : 'Shared contract fees (optional · allocated pro-rata)';
  const primaryDims = resolveAssetDimensions(
    requestAssets[0]?.assetId ?? request.assetId ?? null,
    requestAssets,
    assetQuery?.data,
  );

  const renderAddItemBar = (opts: {
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
    onAdd: () => void;
    buttonLabel: string;
    hasRowsAbove: boolean;
  }) => (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1}
      sx={{
        mt: opts.hasRowsAbove ? 1 : 0,
        p: 1,
        borderRadius: '8px',
        bgcolor: 'background.default',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <TextField
        fullWidth
        size="small"
        label={opts.label}
        placeholder={opts.placeholder}
        value={opts.value}
        onChange={(event) => opts.onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (opts.value.trim()) {
              opts.onAdd();
            }
          }
        }}
        slotProps={{ htmlInput: { maxLength: 160 } }}
      />
      <Button
        size="small"
        variant="outlined"
        startIcon={<AddRoundedIcon fontSize="small" />}
        onClick={opts.onAdd}
        sx={{
          borderRadius: '8px',
          textTransform: 'none',
          fontWeight: 600,
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        {opts.buttonLabel}
      </Button>
    </Stack>
  );

  return (
    <Box
      sx={{
        borderRadius: '12px',
        bgcolor: 'background.default',
        border: '1px solid',
        borderColor: 'divider',
        p: { xs: 1.5, sm: 2.25 },
      }}
    >
      <Stack spacing={1.75}>
        <NoFlyFootprintAlert
          latitude={assetQuery?.data?.latitude}
          longitude={assetQuery?.data?.longitude}
          footprintAreaSquareMeters={assetQuery?.data?.footprintAreaSquareMeters}
        />

        {/* Top Header Bento Tile */}
        <Box sx={bentoTileSx}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
              <Typography
                variant="subtitle1"
                component="h2"
                sx={{ fontWeight: 700, fontSize: '1.125rem', lineHeight: 1.3 }}
              >
                {currentQuote ? t('Current quote') : t('Request review')}
              </Typography>
              {buildingCount > 1 && (
                <Chip
                  size="small"
                  label={`${buildingCount} ${locale === 'vi' ? 'công trình' : 'buildings'}`}
                  sx={{
                    borderRadius: '6px',
                    fontWeight: 700,
                    bgcolor: 'rgba(55, 88, 249, 0.1)',
                    color: 'primary.main',
                  }}
                />
              )}
              {currentQuote && (
                <Chip size="small" label={t('Current terms')} sx={{ borderRadius: '6px' }} />
              )}
            </Stack>

            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}
            >
              <Button
                size="small"
                variant="outlined"
                startIcon={<ChatOutlinedIcon fontSize="small" />}
                onClick={() => onOpenInbox(request.id)}
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  borderColor: 'divider',
                  color: 'text.primary',
                  bgcolor: 'background.default',
                  '&:hover': { bgcolor: 'action.hover', borderColor: 'text.secondary' },
                }}
              >
                {t('Messages')}
              </Button>
              <Button
                size="small"
                variant="text"
                color="error"
                onClick={() => {
                  setCancelReason('');
                  setCancelOpen(true);
                }}
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  bgcolor: 'rgba(220, 38, 38, 0.06)',
                  '&:hover': { bgcolor: 'rgba(220, 38, 38, 0.13)' },
                }}
              >
                {t('Cancel request')}
              </Button>
              {showQuoteForm ? (
                <>
                  {currentQuote && (
                    <Button
                      size="small"
                      variant="text"
                      disabled={save.isPending}
                      onClick={() => setQuoteEditing(false)}
                      sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t('Cancel editing')}
                    </Button>
                  )}
                  <LoadingButton
                    loading={save.isPending}
                    size="small"
                    variant="contained"
                    onClick={() => void saveQuote()}
                    sx={{
                      borderRadius: '8px',
                      fontWeight: 700,
                      px: 2.25,
                      textTransform: 'none',
                      boxShadow:
                        '0 4px 12px color-mix(in srgb, var(--mui-palette-primary-main) 28%, transparent)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {currentQuote ? t('Save quote changes') : t('Save quote')}
                  </LoadingButton>
                </>
              ) : (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<EditOutlinedIcon fontSize="small" />}
                  onClick={() => setQuoteEditing(true)}
                  sx={{
                    borderRadius: '8px',
                    textTransform: 'none',
                    fontWeight: 700,
                    px: 2.25,
                    boxShadow:
                      '0 4px 12px color-mix(in srgb, var(--mui-palette-primary-main) 28%, transparent)',
                  }}
                >
                  {t('Edit quote')}
                </Button>
              )}
            </Stack>
          </Stack>
        </Box>

        {!showQuoteForm && currentQuote && (
          <>
            <Box sx={bentoTileSx}>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                  <TaskAltOutlinedIcon fontSize="small" sx={{ color: 'success.main' }} />
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                    {t('Quote saved · waiting for customer review')}
                  </Typography>
                </Stack>
                <QuoteTermsSummary request={request} quote={currentQuote} />
              </Stack>
            </Box>
            {(currentQuote.lineItems?.length ?? 0) === 0 && (
              <Box sx={bentoTileSx}>
                <RequestCheckpointsEditor
                  request={request}
                  onChanged={onChanged}
                  onError={onError}
                />
              </Box>
            )}
          </>
        )}

        {showQuoteForm && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 7fr) minmax(0, 5fr)' },
              gap: 1.75,
              alignItems: 'stretch',
            }}
          >
            {/* Middle-Left Tile: Scope & Occurrence Schedule */}
            <Box sx={bentoTileSx}>
              <Stack spacing={1.75}>
                {currentQuote && (
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {t('Edit current quote')}
                  </Typography>
                )}

                <TextField
                  fullWidth
                  label={t('Quoted scope')}
                  multiline
                  minRows={2}
                  size="small"
                  value={scope}
                  onChange={(event) => setScope(event.target.value)}
                />

                <Box>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                    <TextField
                      fullWidth
                      label={t('First occurrence start')}
                      type="datetime-local"
                      size="small"
                      value={start}
                      onChange={(event) => handleStartChange(event.target.value)}
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: {
                          min: `${request.requestedFrom}T${request.windowStart}`,
                          max:
                            request.requestType === 'RECURRING' && request.occurrenceCount == null
                              ? `${customerEndDate}T${request.windowEnd}`
                              : undefined,
                        },
                      }}
                    />
                    <TextField
                      fullWidth
                      label={t('First occurrence end')}
                      type="datetime-local"
                      size="small"
                      value={end}
                      onChange={(event) => setEnd(event.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Stack>
                </Box>

                {proposedDateChanged && (
                  <Alert severity="info" sx={{ borderRadius: '8px' }}>
                    {locale === 'vi'
                      ? `Bạn đang dời ngày kiểm tra đầu tiên từ ${requestedDateLabel} sang ${proposedDateLabel}. Khách hàng phải chấp nhận báo giá cập nhật.`
                      : `Moving the first inspection from ${requestedDateLabel} to ${proposedDateLabel}. The Customer must accept the updated quote.`}
                  </Alert>
                )}
              </Stack>
            </Box>

            {/* Middle-Right Tile: Live Per-Occurrence Summary & Cost Allocation Bars */}
            <Box
              sx={{
                ...bentoTileSx,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Box>
                <Box
                  sx={{
                    bgcolor: 'background.default',
                    color: 'text.primary',
                    border: '1px solid',
                    borderColor: 'divider',
                    borderLeft: '4px solid',
                    borderLeftColor: 'primary.main',
                    borderRadius: '10px',
                    px: 2,
                    py: 1.5,
                  }}
                >
                  <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        color: 'primary.main',
                        fontSize: '0.6875rem',
                      }}
                    >
                      {buildingCount > 1
                        ? hasPerAssetItems
                          ? locale === 'vi'
                            ? 'Tổng giá mỗi chu kỳ'
                            : 'Cycle total'
                          : locale === 'vi'
                            ? 'Đơn giá mỗi công trình / đợt'
                            : 'Per building / occurrence'
                        : locale === 'vi'
                          ? 'Đơn giá mỗi đợt bay'
                          : 'Per occurrence'}
                    </Typography>
                    {buildingCount > 1 && (
                      <Chip
                        size="small"
                        label={`× ${buildingCount} ${locale === 'vi' ? 'công trình' : 'buildings'}`}
                        sx={{
                          height: 20,
                          borderRadius: '6px',
                          bgcolor:
                            'color-mix(in srgb, var(--mui-palette-primary-main) 12%, transparent)',
                          color: 'primary.main',
                          fontWeight: 700,
                          fontSize: '0.6875rem',
                        }}
                      />
                    )}
                  </Stack>
                  <Typography
                    variant="h4"
                    sx={{
                      fontWeight: 800,
                      fontSize: { xs: '1.35rem', sm: '1.45rem', lg: '1.6rem' },
                      letterSpacing: '-0.02em',
                      lineHeight: 1.15,
                      mt: 0.25,
                      color: 'text.primary',
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {(buildingCount > 1 && hasPerAssetItems
                      ? cycleTotalVnd
                      : effectivePriceValue
                    ).toLocaleString(localeTag)}{' '}
                    ₫
                  </Typography>
                </Box>

                {buildingCount > 1 && hasPerAssetItems && perAssetAllocation ? (
                  <Stack spacing={0} sx={{ mt: 1.5 }}>
                    {perAssetAllocation.breakdowns.map((assetB, bIdx) => {
                      const assetLabel = assetB.assetCode
                        ? `${assetB.assetCode} · ${assetB.assetName ?? ''}`.trim()
                        : (assetB.assetName ?? assetB.assetId);
                      return (
                        <Stack
                          key={assetB.assetId}
                          direction="row"
                          spacing={1.5}
                          sx={{
                            justifyContent: 'space-between',
                            alignItems: 'baseline',
                            py: 0.75,
                            borderBottom:
                              bIdx < perAssetAllocation.breakdowns.length - 1 ||
                              sharedSubtotal > 0
                                ? '1px solid'
                                : 'none',
                            borderColor: 'divider',
                          }}
                        >
                          <Typography
                            variant="caption"
                            noWrap
                            title={assetLabel}
                            sx={{ color: 'text.secondary', fontWeight: 500, minWidth: 0 }}
                          >
                            {assetLabel}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              color: 'text.primary',
                              fontWeight: 600,
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            {assetB.totalVnd.toLocaleString(localeTag)} ₫
                          </Typography>
                        </Stack>
                      );
                    })}
                    {sharedSubtotal > 0 && (
                      <Stack
                        direction="row"
                        spacing={1.5}
                        sx={{
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          pt: 0.75,
                        }}
                      >
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {locale === 'vi'
                            ? 'Gồm phí chung đã phân bổ'
                            : 'Incl. allocated shared fees'}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', flexShrink: 0 }}
                        >
                          {sharedSubtotal.toLocaleString(localeTag)} ₫
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                ) : hasLineItems ? (
                  <Stack
                    spacing={0}
                    sx={{
                      mt: 1.5,
                      maxHeight: 205,
                      overflowY: 'auto',
                      pr: lineBreakdown.length > 5 ? 0.5 : 0,
                    }}
                  >
                    {lineBreakdown.map((item, idx) => (
                      <Stack
                        key={item.index}
                        direction="row"
                        spacing={1.5}
                        sx={{
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          py: 0.7,
                          borderBottom: idx < lineBreakdown.length - 1 ? '1px solid' : 'none',
                          borderColor: 'divider',
                        }}
                      >
                        <Typography
                          variant="caption"
                          noWrap
                          title={item.label}
                          sx={{ color: 'text.secondary', fontWeight: 500, minWidth: 0 }}
                        >
                          {item.label}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'text.primary',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                        >
                          {item.subtotal.toLocaleString(localeTag)} ₫
                        </Typography>
                      </Stack>
                    ))}
                  </Stack>
                ) : (
                  <Box sx={{ mt: 1.5 }}>
                    <TextField
                      fullWidth
                      label={
                        locale === 'vi'
                          ? 'Đơn giá mỗi đợt bay (VND)'
                          : 'Price per occurrence (VND)'
                      }
                      placeholder={locale === 'vi' ? 'Ví dụ: 11000000' : 'e.g. 11000000'}
                      size="small"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                      slotProps={{
                        htmlInput: {
                          inputMode: 'decimal',
                          spellCheck: false,
                          'data-lpignore': 'true',
                        },
                      }}
                    />
                  </Box>
                )}
              </Box>

              {(request.requestType === 'RECURRING' ||
                (buildingCount > 1 && !hasPerAssetItems) ||
                (configuredDepositRate !== null &&
                  configuredDepositRate > 0 &&
                  (hasPerAssetItems ? cycleTotalVnd > 0 : effectivePriceValue > 0))) && (
                <Box
                  sx={{
                    pt: 1.25,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Stack spacing={0.6}>
                    {request.requestType === 'RECURRING' && recurringDates.length > 0 && (
                      <>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          {t('Planned occurrence dates')} · {recurringDates.length}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {recurringDates
                            .slice(0, 4)
                            .map((date) =>
                              new Date(`${date}T12:00:00`).toLocaleDateString(localeTag, {
                                timeZone: 'UTC',
                              }),
                            )
                            .join(' · ')}
                          {recurringDates.length > 4 ? ' … ' : ''}
                          {recurringDates.length > 4 &&
                            new Date(`${recurringDates.at(-1)}T12:00:00`).toLocaleDateString(
                              localeTag,
                              { timeZone: 'UTC' },
                            )}
                        </Typography>
                      </>
                    )}
                    {(cycles > 1 || (buildingCount > 1 && !hasPerAssetItems)) && (
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
                      >
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                          {buildingCount > 1 && hasPerAssetItems
                            ? locale === 'vi'
                              ? `Tổng hợp đồng (${cycles} chu kỳ)`
                              : `Contract total (${cycles} cycles)`
                            : locale === 'vi'
                              ? `Tổng (${totalVisits} đợt)`
                              : `Total (${totalVisits} visits)`}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                        >
                          {contractTotalVnd.toLocaleString(localeTag)} ₫
                        </Typography>
                      </Stack>
                    )}
                    {configuredDepositRate !== null &&
                      configuredDepositRate > 0 &&
                      (hasPerAssetItems ? cycleTotalVnd > 0 : effectivePriceValue > 0) && (
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
                        >
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                            {locale === 'vi'
                              ? `Tạm ứng (${configuredDepositRate}%)`
                              : `Deposit (${configuredDepositRate}%)`}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              fontWeight: 700,
                              color: 'success.main',
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {Math.round(
                              (contractTotalVnd * configuredDepositRate) / 100,
                            ).toLocaleString(localeTag)}{' '}
                            ₫
                          </Typography>
                        </Stack>
                      )}
                  </Stack>
                </Box>
              )}
            </Box>

            {/* Bottom Full-Width Tile: Itemized Checkpoints & Per-Asset Quotation */}
            <Box sx={{ ...bentoTileSx, gridColumn: '1 / -1' }}>
              {buildingCount > 1 ? (
                <Stack spacing={1.5}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1.25}
                    sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {locale === 'vi'
                          ? 'Bảng giá theo từng công trình (VND)'
                          : 'Per-asset quotation (VND)'}
                      </Typography>
                      <Chip
                        size="small"
                        color="primary"
                        label={`${buildingCount} ${locale === 'vi' ? 'công trình' : 'buildings'}`}
                        sx={{ borderRadius: '6px', fontWeight: 700 }}
                      />
                    </Stack>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {locale === 'vi'
                        ? 'Báo giá riêng từng công trình và phí chung toàn đơn'
                        : 'Price each building individually plus optional shared fees'}
                    </Typography>
                  </Stack>

                  {requestAssets.map((asset) => {
                    const assetLabel = asset.assetCode
                      ? `${asset.assetCode} · ${asset.assetName ?? ''}`.trim()
                      : (asset.assetName ?? asset.assetId);
                    const assetDims = resolveAssetDimensions(
                      asset.assetId,
                      requestAssets,
                      assetQuery?.data,
                    );
                    const assetEntries = lineItems
                      .map((row, index) => ({ row, index }))
                      .filter(({ row }) => row.assetId === asset.assetId);
                    const breakdown = perAssetAllocation?.breakdowns.find(
                      (b) => b.assetId === asset.assetId,
                    );
                    const directSubtotal = breakdown?.itemsSubtotalVnd ?? 0;
                    const draftInput = customCheckpointByAsset[asset.assetId] ?? '';
                    const dimSummary = [
                      assetDims.areaM2 != null
                        ? `${assetDims.areaM2.toLocaleString(localeTag)} m²`
                        : null,
                      assetDims.heightM != null
                        ? `H ${assetDims.heightM.toLocaleString(localeTag)} m`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <Box
                        key={asset.assetId}
                        component="section"
                        aria-label={assetLabel}
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: '8px',
                          overflow: 'hidden',
                        }}
                      >
                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          spacing={1}
                          sx={{
                            px: 1.5,
                            py: 1,
                            alignItems: { sm: 'center' },
                            justifyContent: 'space-between',
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                            bgcolor: 'action.hover',
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75, minWidth: 0 }}
                          >
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                                {assetLabel}
                              </Typography>
                              {dimSummary && (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                                >
                                  {dimSummary}
                                </Typography>
                              )}
                            </Box>
                            {hasPerAssetItems && directSubtotal <= 0 && (
                              <Chip
                                size="small"
                                color="warning"
                                variant="outlined"
                                label={locale === 'vi' ? 'Chưa có hạng mục' : 'Needs items'}
                                sx={{ height: 22, borderRadius: '6px', fontWeight: 600 }}
                              />
                            )}
                          </Stack>

                          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
                            <Box sx={{ textAlign: 'right' }}>
                              <Typography
                                variant="body2"
                                sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                              >
                                {directSubtotal.toLocaleString(localeTag)} ₫
                              </Typography>
                            </Box>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<TuneOutlinedIcon fontSize="small" />}
                              onClick={() => openCatalogForAsset(asset.assetId)}
                              sx={{
                                borderRadius: '8px',
                                textTransform: 'none',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {locale === 'vi' ? 'Chọn từ danh mục' : 'Pick from catalog'}
                            </Button>
                          </Stack>
                        </Stack>

                        <Box sx={{ p: 1.25 }}>
                          {assetEntries.length > 0 ? (
                            renderLineItemRows(assetEntries, assetDims)
                          ) : (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                              {locale === 'vi'
                                ? 'Chưa có hạng mục cho công trình này — chọn từ danh mục hoặc thêm dòng bên dưới.'
                                : 'No checkpoints for this building yet — pick from catalog or add a line item below.'}
                            </Typography>
                          )}

                          {renderAddItemBar({
                            label: t('Add custom checkpoint'),
                            placeholder: t('Add custom checkpoint...'),
                            value: draftInput,
                            onChange: (value) =>
                              setCustomCheckpointByAsset((prev) => ({
                                ...prev,
                                [asset.assetId]: value,
                              })),
                            onAdd: () =>
                              handleAddCustomCheckpointForAsset(asset.assetId, draftInput),
                            buttonLabel: locale === 'vi' ? 'Thêm hạng mục' : 'Add item',
                            hasRowsAbove: assetEntries.length > 0,
                          })}
                        </Box>
                      </Box>
                    );
                  })}

                  {/* Shared Contract Fees / Adjustments (assetId = null) */}
                  <Box
                    component="section"
                    aria-label={sharedTitle}
                    sx={{
                      border: '1px dashed',
                      borderColor: 'divider',
                      borderRadius: '8px',
                      overflow: 'hidden',
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1}
                      sx={{
                        px: 1.5,
                        py: 1,
                        alignItems: { sm: 'center' },
                        justifyContent: 'space-between',
                        borderBottom:
                          sharedEntries.length > 0 || sharedFeeExpanded ? '1px solid' : 0,
                        borderColor: 'divider',
                      }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                        {sharedTitle}
                      </Typography>
                      {sharedEntries.length > 0 ? (
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                        >
                          {sharedSubtotal.toLocaleString(localeTag)} ₫
                        </Typography>
                      ) : !sharedFeeExpanded ? (
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<AddRoundedIcon fontSize="small" />}
                          onClick={() => setSharedFeeExpanded(true)}
                          sx={{
                            borderRadius: '8px',
                            textTransform: 'none',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            alignSelf: { xs: 'flex-start', sm: 'center' },
                          }}
                        >
                          {locale === 'vi' ? 'Thêm phụ phí chung' : 'Add optional shared fee'}
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          color="inherit"
                          onClick={() => {
                            setSharedFeeExpanded(false);
                            setSharedFeeInput('');
                          }}
                          sx={{ textTransform: 'none', fontWeight: 600 }}
                        >
                          {t('Cancel')}
                        </Button>
                      )}
                    </Stack>
                    {(sharedEntries.length > 0 || sharedFeeExpanded) && (
                      <Box sx={{ p: 1.25 }}>
                        {sharedEntries.length > 0 &&
                          renderLineItemRows(
                            sharedEntries,
                            { areaM2: null, heightM: null },
                            locale === 'vi' ? 'KHOẢN PHỤ PHÍ CHUNG' : 'FEE ITEM',
                          )}
                        {renderAddItemBar({
                          label: locale === 'vi' ? 'Thêm phí chung' : 'Add shared fee',
                          placeholder:
                            locale === 'vi'
                              ? 'Ví dụ: Phí huy động thiết bị / Xin phép bay'
                              : 'e.g. Mobilization / Flight permit coordination',
                          value: sharedFeeInput,
                          onChange: setSharedFeeInput,
                          onAdd: () => handleAddCustomCheckpointForAsset(null, sharedFeeInput),
                          buttonLabel: locale === 'vi' ? 'Thêm phí chung' : 'Add shared fee',
                          hasRowsAbove: sharedEntries.length > 0,
                        })}
                      </Box>
                    )}
                  </Box>
                </Stack>
              ) : (
                <>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1.25}
                    sx={{
                      alignItems: { sm: 'center' },
                      justifyContent: 'space-between',
                      mb: hasLineItems ? 1.5 : 1.25,
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}
                    >
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {locale === 'vi'
                          ? 'Bảng giá theo hạng mục (VND)'
                          : 'Itemized checkpoints (VND)'}
                      </Typography>
                      {lineItems.length > 0 ? (
                        <Chip
                          size="small"
                          color="primary"
                          label={lineItems.length}
                          sx={{ borderRadius: '6px', fontWeight: 700, minWidth: 28 }}
                        />
                      ) : (
                        allCatalogSuggestions.length > 0 && (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={`${allCatalogSuggestions.length} · ${t('Asset suggested')}`}
                            sx={{ borderRadius: '6px', fontWeight: 600 }}
                          />
                        )
                      )}
                      {primaryDims.areaM2 != null && (
                        <Chip
                          size="small"
                          variant="outlined"
                          label={`${primaryDims.areaM2.toLocaleString(localeTag)} m²`}
                          sx={{ borderRadius: '6px', fontVariantNumeric: 'tabular-nums' }}
                        />
                      )}
                      {primaryDims.heightM != null && (
                        <Chip
                          size="small"
                          variant="outlined"
                          label={`H ${primaryDims.heightM.toLocaleString(localeTag)} m`}
                          sx={{ borderRadius: '6px', fontVariantNumeric: 'tabular-nums' }}
                        />
                      )}
                    </Stack>

                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<TuneOutlinedIcon fontSize="small" />}
                      onClick={() => openCatalogForAsset(requestAssets[0]?.assetId ?? request.assetId ?? null)}
                      sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {locale === 'vi' ? 'Chọn từ danh mục' : 'Pick from catalog'}
                    </Button>
                  </Stack>

                  {hasLineItems &&
                    renderLineItemRows(
                      lineItems.map((row, index) => ({ row, index })),
                      primaryDims,
                    )}

                  {renderAddItemBar({
                    label: t('Add custom checkpoint'),
                    placeholder: t('Add custom checkpoint...'),
                    value: customCheckpointInput,
                    onChange: setCustomCheckpointInput,
                    onAdd: handleAddCustomCheckpoint,
                    buttonLabel: locale === 'vi' ? 'Thêm hạng mục' : 'Add item',
                    hasRowsAbove: hasLineItems,
                  })}
                </>
              )}
            </Box>
          </Box>
        )}
      </Stack>

      <Dialog
        open={catalogPickerOpen}
        onClose={() => setCatalogPickerOpen(false)}
        fullWidth
        maxWidth="md"
        aria-labelledby="quote-catalog-checkpoints-dialog-title"
        slotProps={{
          paper: {
            sx: {
              borderRadius: '12px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
            },
          },
        }}
      >
        <DialogTitle
          id="quote-catalog-checkpoints-dialog-title"
          sx={{
            px: { xs: 2, sm: 3 },
            py: 1.75,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {t('Inspection Checkpoints')}
                </Typography>
                {buildingCount > 1 && catalogTargetAsset && (
                  <Chip
                    size="small"
                    color="primary"
                    label={
                      catalogTargetAsset.assetCode
                        ? `${catalogTargetAsset.assetCode} · ${catalogTargetAsset.assetName ?? ''}`.trim()
                        : (catalogTargetAsset.assetName ?? catalogTargetAsset.assetId)
                    }
                    sx={{ borderRadius: '6px', fontWeight: 600 }}
                  />
                )}
                <Chip
                  size="small"
                  variant="outlined"
                  label={activeCatalogItemCount}
                  sx={{ borderRadius: '6px', fontWeight: 700 }}
                />
              </Stack>
            </Box>
            <IconButton
              aria-label={t('Close')}
              onClick={() => setCatalogPickerOpen(false)}
              size="small"
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>

        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: 2, bgcolor: 'background.paper' }}>
          <Stack spacing={2}>
            {catalogSuggestionGroups.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                {locale === 'vi'
                  ? 'Tất cả hạng mục từ tài sản và mẫu công trình đã có trong bảng báo giá.'
                  : 'All asset and category template checkpoints are already in the quote table.'}
              </Typography>
            ) : (
              catalogSuggestionGroups.map((group) => (
                <Box key={group.title}>
                  <Stack
                    direction="row"
                    sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                      {group.title}
                    </Typography>
                    {group.items.length > 0 && (
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => addCheckpointsToQuote(group.items)}
                        sx={{ textTransform: 'none', fontWeight: 600, py: 0 }}
                      >
                        {t('Add all')}
                      </Button>
                    )}
                  </Stack>

                  {group.loading && group.items.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      {t('Loading templates…')}
                    </Typography>
                  ) : (
                    <List
                      disablePadding
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: '8px',
                        overflow: 'hidden',
                      }}
                    >
                      {group.items.map((item, idx) => {
                        const tpl = defaultTemplateByLabel.get(item.toLowerCase());
                        const defaultPrice = tpl?.defaultUnitPriceVnd;
                        const defaultBasis = normalizeDefaultUnitBasis(tpl?.defaultUnitBasis);
                        return (
                          <ListItem
                            key={item}
                            disablePadding
                            divider={idx < group.items.length - 1}
                          >
                            <ListItemButton
                              aria-label={item}
                              onClick={() => addCheckpointsToQuote([item])}
                              sx={{ py: 0.9, px: 1.5, gap: 1.25 }}
                            >
                              <AddRoundedIcon
                                fontSize="small"
                                color="primary"
                                sx={{ flexShrink: 0 }}
                              />
                              <Typography
                                variant="body2"
                                sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
                              >
                                {item}
                              </Typography>
                              {defaultPrice != null && defaultPrice > 0 ? (
                                <Chip
                                  size="small"
                                  variant="outlined"
                                  label={
                                    defaultBasis !== 'FIXED'
                                      ? `${Math.round(defaultPrice).toLocaleString(localeTag)} ₫ / ${formatUnitBasisShortLabel(defaultBasis, locale)}`
                                      : `${Math.round(defaultPrice).toLocaleString(localeTag)} ₫`
                                  }
                                  sx={{
                                    borderRadius: '6px',
                                    fontWeight: 600,
                                    fontVariantNumeric: 'tabular-nums',
                                    flexShrink: 0,
                                  }}
                                />
                              ) : (
                                tpl?.defaultUnitBasis &&
                                defaultBasis !== 'FIXED' && (
                                  <Chip
                                    size="small"
                                    variant="outlined"
                                    label={formatUnitBasisShortLabel(defaultBasis, locale)}
                                    sx={{
                                      borderRadius: '6px',
                                      fontWeight: 600,
                                      flexShrink: 0,
                                    }}
                                  />
                                )
                              )}
                            </ListItemButton>
                          </ListItem>
                        );
                      })}
                    </List>
                  )}
                </Box>
              ))
            )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: { xs: 2, sm: 3 }, py: 1.5 }}>
          <Button
            variant="contained"
            onClick={() => setCatalogPickerOpen(false)}
            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
          >
            {t('Done')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} maxWidth="xs" fullWidth>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (!cancelReason.trim()) return;
            try {
              onError('');
              await cancelRequest.mutateAsync({ reason: cancelReason.trim() });
              setCancelOpen(false);
              onChanged();
            } catch (error) {
              onError(extractContractErrorText(error, 'Could not cancel service request.'));
            }
          }}
        >
          <DialogTitle sx={{ fontWeight: 700 }}>{t('Cancel service request?')}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                label={t('Cancellation reason')}
                multiline
                minRows={3}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                helperText={t(
                  'Explain why this request cannot proceed (for example, restricted-airspace permit unavailable).',
                )}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setCancelOpen(false)}>{t('Back')}</Button>
            <LoadingButton
              type="submit"
              color="error"
              variant="contained"
              loading={Boolean(cancelRequest?.isPending)}
              disabled={!cancelReason.trim()}
            >
              {t('Confirm cancellation')}
            </LoadingButton>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
