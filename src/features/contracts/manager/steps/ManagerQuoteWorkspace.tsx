import { type KeyboardEvent, useState } from 'react';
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
  LinearProgress,
  List,
  ListItem,
  ListItemButton,
  Stack,
  TextField,
  type Theme,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import { useAsset } from '@/features/assets/hooks/useAssets';
import { useChecklistTemplates } from '@/features/assets/hooks/useCatalog';
import { NoFlyFootprintAlert } from '@/shared/airspace/RestrictedAirspaceNotice';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { IssueServiceQuoteInput, ServiceRequest } from '../../api/contractApi';
import { enumerateMonthlySchedule } from '../../api/recurrenceSchedule';
import { dateTimeInputToInstant, instantToDateTimeInput } from '../../api/scheduleTime';
import {
  useCancelServiceRequest,
  useContractDepositPolicy,
  useIssueServiceQuote,
} from '../../hooks/useContracts';
import {
  extractContractErrorText,
  normalizeCheckpointLabels,
  resolveCurrentQuote,
  resolveRequestAssets,
  resolveRequestDisplayTitle,
} from '../../shared/contractStage';
import { QuoteTermsSummary } from '../../shared/QuoteTermsSummary';
import { RequestCheckpointsEditor } from '../components/RequestCheckpointsEditor';

interface ManagerQuoteWorkspaceProps {
  request: ServiceRequest;
  onChanged: () => void;
  onError: (message: string) => void;
  onOpenInbox: (requestId: string) => void;
}

interface QuoteLineDraft {
  itemLabel: string;
  quantity: string;
  unitPriceVnd: string;
}

const BREAKDOWN_COLORS = [
  'var(--mui-palette-primary-main, #3758F9)',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
] as const;

const bentoTileSx = (muiTheme: Theme) => ({
  border: 'none',
  borderRadius: '12px',
  bgcolor: 'background.paper',
  p: { xs: 1.75, sm: 2.25 },
  boxShadow:
    muiTheme.palette.mode === 'dark'
      ? '0 0 0 1px rgba(255, 255, 255, 0.08)'
      : '0 2px 10px rgba(15, 23, 42, 0.05)',
});

function parseTimeToMinutes(value?: string | null): number | null {
  if (!value) return null;
  const match = /^(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

function formatMinutesAsTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function buildQuickFlightSlots(
  windowStart?: string | null,
  windowEnd?: string | null,
): Array<{ start: string; end: string }> {
  const winStart = parseTimeToMinutes(windowStart) ?? 8 * 60;
  const winEnd = parseTimeToMinutes(windowEnd) ?? 17 * 60;
  const defaults = [
    { start: '07:00', end: '09:00', startMin: 7 * 60, endMin: 9 * 60 },
    { start: '08:00', end: '10:00', startMin: 8 * 60, endMin: 10 * 60 },
    { start: '14:00', end: '16:00', startMin: 14 * 60, endMin: 16 * 60 },
  ].filter((slot) => slot.startMin >= winStart && slot.endMin <= winEnd);

  if (defaults.length >= 2) {
    return defaults.map(({ start, end }) => ({ start, end }));
  }

  const generated: Array<{ start: string; end: string }> = [];
  for (let offset = 0; offset < 3; offset += 1) {
    const startMin = winStart + offset * 60;
    const endMin = Math.min(winEnd, startMin + 120);
    if (endMin > startMin && endMin - startMin >= 60) {
      generated.push({
        start: formatMinutesAsTime(startMin),
        end: formatMinutesAsTime(endMin),
      });
    }
  }
  return generated.length > 0
    ? generated
    : [{ start: formatMinutesAsTime(winStart), end: formatMinutesAsTime(Math.min(winEnd, winStart + 120)) }];
}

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

  const currentQuote = resolveCurrentQuote(request);
  const save = useIssueServiceQuote(request.id);
  const cancelRequest = useCancelServiceRequest(request.id);
  const depositPolicy = useContractDepositPolicy?.();
  const assetQuery = useAsset(request.assetId);
  const categoryId = assetQuery?.data?.categoryId ?? null;
  const categoryTemplatesQuery = useChecklistTemplates?.(
    { type: 'CATEGORY_INSPECTION_ITEM', categoryId },
    Boolean(categoryId),
  );
  const categoryTemplates = categoryTemplatesQuery?.data ?? [];

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false);
  const [customCheckpointInput, setCustomCheckpointInput] = useState('');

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
      itemLabel: item.itemLabel,
      quantity: String(item.quantity ?? 1),
      unitPriceVnd: String(item.unitPriceVnd ?? ''),
    })),
  );
  // A saved quote waits for the customer. The editable form only opens when the Manager
  // explicitly starts a revision, so the default view answers "what happens next?".
  const [quoteEditing, setQuoteEditing] = useState(false);

  const requestAssets = resolveRequestAssets(request);
  const buildingCount = Math.max(1, requestAssets.length);
  const hasLineItems = lineItems.length > 0;
  const computedLineItemsTotal = lineItems.reduce((sum, row) => {
    const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
    const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
    return sum + unit * qty;
  }, 0);
  const effectivePriceValue = hasLineItems
    ? computedLineItemsTotal
    : (parsePriceInput(price) ?? 0);

  const lineBreakdown = lineItems.map((row, index) => {
    const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
    const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
    const subtotal = unit * qty;
    return {
      index,
      label: row.itemLabel.trim() || `${locale === 'vi' ? 'Hạng mục' : 'Item'} #${index + 1}`,
      qty,
      subtotal,
      color: BREAKDOWN_COLORS[index % BREAKDOWN_COLORS.length],
    };
  });
  const maxBreakdownValue = Math.max(1, ...lineBreakdown.map((item) => item.subtotal));

  const requestSuggestions = normalizeCheckpointLabels(request.inspectionItems);
  const requestSuggestionKeys = new Set(requestSuggestions.map((label) => label.toLowerCase()));
  const assetSuggestions = normalizeCheckpointLabels(assetQuery?.data?.inspectionItems).filter(
    (label) => !requestSuggestionKeys.has(label.toLowerCase()),
  );
  const assetSuggestionKeys = new Set([
    ...requestSuggestionKeys,
    ...assetSuggestions.map((label) => label.toLowerCase()),
  ]);
  const activeTemplates = categoryTemplates
    .filter((item) => item.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeTemplateLabels = normalizeCheckpointLabels(activeTemplates.map((item) => item.label));
  const categorySuggestionLabels = activeTemplateLabels.filter(
    (label) => !assetSuggestionKeys.has(label.toLowerCase()),
  );

  const defaultPriceByLabel = new Map(
    activeTemplates.map((item) => [
      item.label.trim().toLowerCase(),
      item.defaultUnitPriceVnd ?? null,
    ]),
  );

  const resolveDefaultUnitPriceInput = (label: string): string => {
    const configuredPrice = defaultPriceByLabel.get(label.trim().toLowerCase());
    return configuredPrice != null && configuredPrice > 0
      ? String(Math.round(configuredPrice))
      : '';
  };

  const allCatalogSuggestions = normalizeCheckpointLabels([
    ...requestSuggestions,
    ...assetSuggestions,
    ...categorySuggestionLabels,
  ]);

  const selectedItemKeys = new Set(
    lineItems.map((row) => row.itemLabel.trim().toLowerCase()).filter(Boolean),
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
      loading: Boolean(categoryId && categoryTemplatesQuery?.isPending),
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
      setPrice(nextSum > 0 ? String(nextSum) : '');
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

  const quickSlots = buildQuickFlightSlots(request.windowStart, request.windowEnd);
  const currentTimeRange = `${start.slice(11, 16)}-${end.slice(11, 16)}`;

  const handleStartChange = (value: string) => {
    const previousDate = start.slice(0, 10);
    setStart(value);
    if (value && end.slice(0, 10) === previousDate) {
      setEnd(`${value.slice(0, 10)}T${end.slice(11)}`);
    }
  };

  const applyQuickSlot = (slotStart: string, slotEnd: string) => {
    const activeDate = start.slice(0, 10) || request.requestedFrom;
    setStart(`${activeDate}T${slotStart}`);
    setEnd(`${activeDate}T${slotEnd}`);
  };

  const addCheckpointsToQuote = (candidates: string[]) => {
    const additions = normalizeCheckpointLabels(candidates).filter(
      (label) => !selectedItemKeys.has(label.toLowerCase()),
    );
    if (additions.length === 0) return;
    syncLineItems([
      ...lineItems,
      ...additions.map((label) => ({
        itemLabel: label,
        quantity: '1',
        unitPriceVnd: resolveDefaultUnitPriceInput(label),
      })),
    ]);
  };

  const handleAddCustomCheckpoint = () => {
    const trimmed = customCheckpointInput.trim();
    if (!trimmed) {
      syncLineItems([
        ...lineItems,
        { itemLabel: '', quantity: '1', unitPriceVnd: '' },
      ]);
      return;
    }
    addCheckpointsToQuote([trimmed]);
    setCustomCheckpointInput('');
  };

  const handleCustomCheckpointKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (customCheckpointInput.trim()) {
        handleAddCustomCheckpoint();
      }
    }
  };

  const cycles =
    request.requestType === 'RECURRING' && recurringDates.length > 0
      ? recurringDates.length
      : 1;
  const totalVisits = cycles * buildingCount;
  const contractTotalVnd = effectivePriceValue * totalVisits;
  const configuredDepositRate =
    depositPolicy?.data?.depositRate != null && Number.isFinite(depositPolicy.data.depositRate)
      ? depositPolicy.data.depositRate
      : null;

  const saveQuote = async () => {
    if (!scope.trim()) {
      onError(t('Enter the quoted inspection scope.'));
      return;
    }
    let parsedLineItems:
      | Array<{ itemLabel: string; quantity: number; unitPriceVnd: number }>
      | undefined;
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
        parsedLineItems.push({ itemLabel: label, quantity: qty, unitPriceVnd: unit });
      }
      amount = parsedLineItems.reduce((sum, item) => sum + item.unitPriceVnd * item.quantity, 0);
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
      await save.mutateAsync({
        scopeSnapshot: scope.trim(),
        firstOccurrenceStartAt: startAt,
        firstOccurrenceEndAt: endAt,
        pricePerOccurrenceVnd: amount,
        requiredDroneFeatureCodes: [],
        ...(parsedLineItems && parsedLineItems.length > 0
          ? {
              inspectionItems: parsedLineItems.map((item) => item.itemLabel),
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

  // A saved quote is locked: the Manager must click "Edit quote" to unlock the form again.
  const showQuoteForm = currentQuote === null || quoteEditing;

  return (
    <Box
      sx={(muiTheme) => ({
        borderRadius: '14px',
        bgcolor:
          muiTheme.palette.mode === 'dark'
            ? 'rgba(255, 255, 255, 0.03)'
            : '#EDF2F7',
        p: { xs: 1.5, sm: 2.25 },
      })}
    >
      <Stack spacing={1.75}>
        <NoFlyFootprintAlert
          latitude={assetQuery.data?.latitude}
          longitude={assetQuery.data?.longitude}
          footprintAreaSquareMeters={assetQuery.data?.footprintAreaSquareMeters}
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

                  <Stack
                    direction="row"
                    spacing={0.75}
                    sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75, mt: 1 }}
                  >
                    {quickSlots.map((slot) => {
                      const slotRange = `${slot.start}-${slot.end}`;
                      const isActive = currentTimeRange === slotRange;
                      return (
                        <Chip
                          key={slotRange}
                          size="small"
                          clickable
                          color={isActive ? 'primary' : 'default'}
                          variant={isActive ? 'filled' : 'outlined'}
                          label={`${slot.start} – ${slot.end}`}
                          onClick={() => applyQuickSlot(slot.start, slot.end)}
                          sx={{
                            borderRadius: '999px',
                            fontWeight: 600,
                            fontSize: '0.75rem',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        />
                      );
                    })}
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
              sx={(muiTheme) => ({
                ...bentoTileSx(muiTheme),
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 1.5,
              })}
            >
              <Box>
                <Box
                  sx={{
                    background:
                      'linear-gradient(135deg, #0F172A 0%, #1E293B 58%, #1E3A8A 100%)',
                    color: '#FFFFFF',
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
                        color: '#7DD3FC',
                        fontSize: '0.6875rem',
                      }}
                    >
                      {buildingCount > 1
                        ? locale === 'vi'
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
                          bgcolor: 'rgba(125, 211, 252, 0.16)',
                          color: '#BAE6FD',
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
                      fontSize: { xs: '1.65rem', sm: '1.9rem' },
                      letterSpacing: '-0.02em',
                      lineHeight: 1.15,
                      mt: 0.25,
                      color: '#FFFFFF',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {effectivePriceValue.toLocaleString(localeTag)} ₫
                  </Typography>
                </Box>

                {hasLineItems ? (
                  <Stack
                    spacing={1.1}
                    sx={{
                      mt: 1.75,
                      maxHeight: 205,
                      overflowY: 'auto',
                      pr: lineBreakdown.length > 5 ? 0.5 : 0,
                    }}
                  >
                    {lineBreakdown.map((item) => (
                      <Box key={item.index}>
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{
                            justifyContent: 'space-between',
                            alignItems: 'baseline',
                            mb: 0.4,
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={0.75}
                            sx={{ alignItems: 'center', minWidth: 0 }}
                          >
                            <Box
                              sx={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                bgcolor: item.color,
                                flexShrink: 0,
                              }}
                            />
                            <Typography
                              variant="caption"
                              noWrap
                              title={item.label}
                              sx={{ color: 'text.primary', fontWeight: 500, minWidth: 0 }}
                            >
                              {item.label}
                            </Typography>
                          </Stack>
                          <Typography
                            variant="caption"
                            sx={{
                              fontWeight: 700,
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            {item.subtotal.toLocaleString(localeTag)} ₫
                          </Typography>
                        </Stack>
                        <LinearProgress
                          variant="determinate"
                          value={Math.min(100, Math.round((item.subtotal / maxBreakdownValue) * 100))}
                          sx={{
                            height: 6,
                            borderRadius: 99,
                            bgcolor: `color-mix(in srgb, ${item.color} 15%, transparent)`,
                            '& .MuiLinearProgress-bar': {
                              borderRadius: 99,
                              bgcolor: item.color,
                            },
                          }}
                        />
                      </Box>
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
                buildingCount > 1 ||
                (configuredDepositRate !== null &&
                  configuredDepositRate > 0 &&
                  effectivePriceValue > 0)) && (
                <Box
                  sx={{
                    pt: 1.25,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Stack spacing={0.5}>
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
                    {(request.requestType === 'RECURRING' || buildingCount > 1) && (
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {effectivePriceValue.toLocaleString(localeTag)} ₫ × {totalVisits}
                        {buildingCount > 1 ? ` (${buildingCount} bldg × ${cycles})` : ''} ={' '}
                        {contractTotalVnd.toLocaleString(localeTag)} ₫
                      </Typography>
                    )}
                    {configuredDepositRate !== null &&
                      configuredDepositRate > 0 &&
                      effectivePriceValue > 0 && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {locale === 'vi'
                            ? `Tạm ứng theo chính sách (${configuredDepositRate}%): `
                            : `Deposit at current policy (${configuredDepositRate}%): `}
                          <Box component="span" sx={{ fontWeight: 700, color: 'success.main' }}>
                            {Math.round(
                              (contractTotalVnd * configuredDepositRate) / 100,
                            ).toLocaleString(localeTag)}{' '}
                            ₫
                          </Box>
                        </Typography>
                      )}
                  </Stack>
                </Box>
              )}
            </Box>

            {/* Bottom Full-Width Tile: Itemized Checkpoints & Breakdown Table */}
            <Box sx={(muiTheme) => ({ ...bentoTileSx(muiTheme), gridColumn: '1 / -1' })}>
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
                </Stack>

                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<TuneOutlinedIcon fontSize="small" />}
                  onClick={() => setCatalogPickerOpen(true)}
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

              {hasLineItems && (
                <Stack spacing={1}>
                  <Box
                    sx={(muiTheme) => ({
                      display: { xs: 'none', sm: 'grid' },
                      gridTemplateColumns: 'minmax(0, 1fr) 76px 168px 132px 36px',
                      gap: 1,
                      px: 1,
                      py: 0.9,
                      borderRadius: '8px',
                      bgcolor:
                        muiTheme.palette.mode === 'dark'
                          ? 'rgba(255, 255, 255, 0.04)'
                          : '#F1F5F9',
                    })}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 700, fontSize: '0.6875rem', letterSpacing: '0.05em' }}
                    >
                      {locale === 'vi' ? 'HẠNG MỤC KIỂM TRA' : 'CHECKPOINT ITEM'}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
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

                  {lineItems.map((row, idx) => {
                    const unit = parsePriceInput(row.unitPriceVnd) ?? 0;
                    const qty = Math.max(1, Number.parseInt(row.quantity, 10) || 1);
                    const rowSubtotal = unit * qty;
                    const swatchColor = BREAKDOWN_COLORS[idx % BREAKDOWN_COLORS.length];

                    return (
                      <Box
                        key={idx}
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: {
                            xs: '1fr',
                            sm: 'minmax(0, 1fr) 76px 168px 132px 36px',
                          },
                          gap: 1,
                          alignItems: 'center',
                          py: 0.75,
                          px: 0.75,
                          borderRadius: '8px',
                          borderBottom: idx < lineItems.length - 1 ? '1px solid' : 'none',
                          borderColor: 'divider',
                          '&:hover': { bgcolor: 'action.hover' },
                        }}
                      >
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                          <Box
                            sx={{
                              width: 9,
                              height: 9,
                              borderRadius: '3px',
                              bgcolor: swatchColor,
                              flexShrink: 0,
                            }}
                          />
                          <TextField
                            size="small"
                            fullWidth
                            placeholder={
                              locale === 'vi' ? 'Hạng mục kiểm tra' : 'Checkpoint item'
                            }
                            value={row.itemLabel}
                            onChange={(e) => {
                              const next = [...lineItems];
                              next[idx] = { ...row, itemLabel: e.target.value };
                              syncLineItems(next);
                            }}
                          />
                        </Stack>

                        <TextField
                          size="small"
                          type="number"
                          value={row.quantity}
                          onChange={(e) => {
                            const next = [...lineItems];
                            next[idx] = { ...row, quantity: e.target.value };
                            syncLineItems(next);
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
                            next[idx] = { ...row, unitPriceVnd: e.target.value };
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
                          onClick={() => syncLineItems(lineItems.filter((_, i) => i !== idx))}
                          sx={{ justifySelf: { xs: 'start', sm: 'center' } }}
                        >
                          <CloseRoundedIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    );
                  })}
                </Stack>
              )}

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={(muiTheme) => ({
                  mt: hasLineItems ? 1.25 : 0,
                  p: 1,
                  borderRadius: '10px',
                  bgcolor:
                    muiTheme.palette.mode === 'dark'
                      ? 'rgba(255, 255, 255, 0.03)'
                      : '#F8FAFC',
                })}
              >
                <TextField
                  fullWidth
                  size="small"
                  label={t('Add custom checkpoint')}
                  placeholder={t('Add custom checkpoint...')}
                  value={customCheckpointInput}
                  onChange={(event) => setCustomCheckpointInput(event.target.value)}
                  onKeyDown={handleCustomCheckpointKeyDown}
                  slotProps={{ htmlInput: { maxLength: 160 } }}
                />
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AddRoundedIcon fontSize="small" />}
                  onClick={handleAddCustomCheckpoint}
                  sx={{
                    borderRadius: '8px',
                    textTransform: 'none',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    bgcolor:
                      'color-mix(in srgb, var(--mui-palette-primary-main) 10%, transparent)',
                    borderColor:
                      'color-mix(in srgb, var(--mui-palette-primary-main) 30%, transparent)',
                    '&:hover': {
                      bgcolor:
                        'color-mix(in srgb, var(--mui-palette-primary-main) 16%, transparent)',
                    },
                  }}
                >
                  {locale === 'vi' ? 'Thêm hạng mục' : 'Add item'}
                </Button>
              </Stack>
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
                <Chip
                  size="small"
                  variant="outlined"
                  label={lineItems.length}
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
                        const defaultPrice = defaultPriceByLabel.get(item.toLowerCase());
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
                              {defaultPrice != null && defaultPrice > 0 && (
                                <Chip
                                  size="small"
                                  variant="outlined"
                                  label={`${Math.round(defaultPrice).toLocaleString(localeTag)} ₫`}
                                  sx={{
                                    borderRadius: '6px',
                                    fontWeight: 600,
                                    fontVariantNumeric: 'tabular-nums',
                                    flexShrink: 0,
                                  }}
                                />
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
