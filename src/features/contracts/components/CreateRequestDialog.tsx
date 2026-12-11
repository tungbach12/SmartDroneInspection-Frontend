import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Pagination,
  Popover,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import {
  formatUnitBasisShortLabel,
  resolveCatalogLineSizing,
} from '@/features/assets/api/catalogApi';
import { useCategories, useChecklistTemplates } from '@/features/assets/hooks/useCatalog';
import { localizeChecklistTemplateLabel } from '@/shared/i18n/inspectionItemsI18n';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { paginateItems } from '@/shared/ui/pagination';
import { formatLocationLabel } from '@/shared/ui/formatLocation';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { NoFlyFootprintAlert } from '@/shared/airspace/RestrictedAirspaceNotice';
import { type CreateServiceRequestInput, type ServiceRequest } from '../api/contractApi';
import {
  addAnchoredMonths,
  addCalendarDays,
  enumerateMonthlySchedule,
  MINIMUM_INSPECTION_LEAD_DAYS,
} from '../api/recurrenceSchedule';
import {
  useCreateServiceRequest,
  useServiceRequestSchedulingPolicy,
} from '../hooks/useContracts';
import { AssetPhotoThumbnail } from '../shared/AssetPhotoThumbnail';

interface CreateRequestDialogAsset {
  id: string;
  name: string;
  code: string;
  status?: string;
  categoryId?: string | null;
  locationText?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  structureHeightMeters?: number | null;
  footprintAreaSquareMeters?: number | null;
  inspectionItems?: string[] | null;
}

interface CreateRequestDialogProps {
  open: boolean;
  onClose: () => void;
  assets: CreateRequestDialogAsset[];
  existingRequests?: ServiceRequest[];
  onCreated: (requestId: string) => void;
  onError: (message: string) => void;
  initialAssetId?: string | undefined;
  sourceInspectionId?: string | undefined;
  sourceInspectionLabel?: string | undefined;
}

/** Clean selectable card for a single building inside CreateRequestDialog. */
function AssetOptionCard({
  asset,
  isSelected,
  activeRequest,
  onToggle,
}: {
  asset: CreateRequestDialogAsset;
  isSelected: boolean;
  activeRequest: ServiceRequest | undefined;
  onToggle: () => void;
}) {
  const { t } = useLocale();
  const hasActiveRequest = Boolean(activeRequest);
  const metaText = formatAssetMeta(asset);
  const subtitle = [asset.code, metaText].filter(Boolean).join(' · ');

  return (
    <ButtonBase
      role="radio"
      aria-checked={isSelected}
      disabled={hasActiveRequest}
      onClick={onToggle}
      sx={(theme) => ({
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        p: 1.125,
        textAlign: 'left',
        borderRadius: '10px',
        border: '1.5px solid',
        borderColor: isSelected
          ? 'primary.main'
          : theme.palette.mode === 'dark'
            ? 'rgba(255, 255, 255, 0.08)'
            : 'rgba(15, 23, 42, 0.08)',
        bgcolor: isSelected
          ? 'rgba(55, 88, 249, 0.06)'
          : hasActiveRequest
            ? theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.02)'
              : 'rgba(248, 250, 252, 0.85)'
            : 'background.paper',
        opacity: hasActiveRequest ? 0.64 : 1,
        transition: 'border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease',
        boxShadow: isSelected
          ? '0 2px 10px rgba(55, 88, 249, 0.10)'
          : '0 1px 3px rgba(15, 23, 42, 0.03)',
        '&:hover': hasActiveRequest
          ? undefined
          : {
              borderColor: isSelected ? 'primary.main' : 'rgba(55, 88, 249, 0.4)',
              bgcolor: isSelected ? 'rgba(55, 88, 249, 0.08)' : 'background.paper',
            },
      })}
    >
      <AssetPhotoThumbnail assetId={asset.id} alt={asset.name} size={56} />

      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 650,
            color: hasActiveRequest ? 'text.secondary' : 'text.primary',
            lineHeight: 1.35,
            display: '-webkit-box',
            WebkitLineClamp: 1,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {asset.name}
        </Typography>
        {subtitle && (
          <Typography
            variant="caption"
            title={subtitle}
            sx={{
              display: 'block',
              color: 'text.secondary',
              mt: 0.35,
              lineHeight: 1.35,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {subtitle}
          </Typography>
        )}
      </Box>

      {hasActiveRequest && activeRequest ? (
        <Box
          component="span"
          sx={{
            px: 1,
            py: 0.35,
            borderRadius: '6px',
            flexShrink: 0,
            fontSize: '0.72rem',
            fontWeight: 650,
            bgcolor: 'rgba(202, 138, 4, 0.14)',
            color: 'warning.dark',
            whiteSpace: 'nowrap',
          }}
        >
          {activeRequestBadgeLabel(activeRequest, t)}
        </Box>
      ) : (
        <Box
          aria-hidden
          sx={{
            width: 22,
            height: 22,
            borderRadius: '50%',
            flexShrink: 0,
            border: '1.5px solid',
            borderColor: isSelected ? 'primary.main' : 'divider',
            bgcolor: isSelected ? 'primary.main' : 'background.default',
            color: 'primary.contrastText',
            display: 'grid',
            placeItems: 'center',
            transition: 'all 140ms ease',
          }}
        >
          {isSelected && <CheckRoundedIcon sx={{ fontSize: 14 }} />}
        </Box>
      )}
    </ButtonBase>
  );
}

function formatAssetMeta(asset: CreateRequestDialogAsset): string {
  const parts: string[] = [];
  const location = formatLocationLabel(asset.locationText, '');
  if (location) {
    parts.push(location);
  } else if (
    asset.latitude != null &&
    asset.longitude != null &&
    Number.isFinite(asset.latitude) &&
    Number.isFinite(asset.longitude)
  ) {
    parts.push(`${asset.latitude.toFixed(4)}, ${asset.longitude.toFixed(4)}`);
  }
  if (asset.structureHeightMeters != null && asset.structureHeightMeters > 0) {
    parts.push(`${asset.structureHeightMeters} m`);
  }
  if (asset.footprintAreaSquareMeters != null && asset.footprintAreaSquareMeters > 0) {
    parts.push(`${Number(asset.footprintAreaSquareMeters).toLocaleString('en-US')} m²`);
  }
  return parts.join(' · ');
}

function activeRequestBadgeLabel(request: ServiceRequest, t: (key: string) => string): string {
  switch (request.status) {
    case 'OPEN':
      return t('Open');
    case 'QUOTED':
      return t('Quoted');
    case 'ACCEPTED':
      return t('Accepted');
    case 'CONTRACT_SIGNED':
      return t('Contract Signed');
    case 'ASSIGNED':
      return t('In Progress');
    default:
      return t('Active request');
  }
}

function isActiveServiceRequest(request: ServiceRequest): boolean {
  if (request.status === 'CANCELLED') {
    return false;
  }
  if (request.status !== 'ASSIGNED' && request.status !== 'CONTRACT_SIGNED') {
    return true;
  }
  if (!request.occurrences || request.occurrences.length === 0) {
    return true;
  }
  return request.occurrences.some(
    (occ) => occ.status !== 'CANCELLED' && !occ.reportAcceptedAt,
  );
}

const MINIMUM_LEAD_DAYS = MINIMUM_INSPECTION_LEAD_DAYS;
const MAX_RECURRENCE_MONTHS = 120;
const MAX_OCCURRENCES = 100;
const ASSETS_PER_PAGE = 5;
const RECURRENCE_PRESETS = ['1', '3', '6', '9', '12'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const date = new Date(Date.UTC(year, monthIndex, day));
  return date.toISOString().slice(0, 10);
}

function dateInZone(timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatDate(dateString: string, locale: string): string {
  const [yearValue, monthValue, dayValue] = dateString.split('-').map(Number);
  const year = yearValue ?? 2000;
  const month = monthValue ?? 1;
  const day = dayValue ?? 1;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

interface CalendarDateFieldProps {
  label: string;
  value: string;
  minDate: string;
  leadDays: number;
  locale: string;
  onChange: (value: string) => void;
}

function CalendarDateField({
  label,
  value,
  minDate,
  leadDays,
  locale,
  onChange,
}: CalendarDateFieldProps) {
  const { t } = useLocale();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [blockedMessage, setBlockedMessage] = useState('');
  const initial = value ? new Date(`${value}T12:00:00`) : new Date();
  const [visibleYear, setVisibleYear] = useState(initial.getFullYear());
  const [visibleMonth, setVisibleMonth] = useState(initial.getMonth());
  const open = Boolean(anchorEl);
  const minDay = Number(minDate.slice(8, 10));
  const minMonth = Number(minDate.slice(5, 7)) - 1;
  const minYear = Number(minDate.slice(0, 4));

  const monthLabel = new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(visibleYear, visibleMonth, 15)));
  const firstWeekday = (new Date(visibleYear, visibleMonth, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(visibleYear, visibleMonth + 1, 0).getDate();
  const weekDays =
    locale === 'vi'
      ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const moveMonth = (amount: number) => {
    const next = new Date(visibleYear, visibleMonth + amount, 1);
    setVisibleYear(next.getFullYear());
    setVisibleMonth(next.getMonth());
    setBlockedMessage('');
  };

  const selectDay = (day: number) => {
    const dateString = toIsoDate(visibleYear, visibleMonth, day);
    if (dateString < minDate) {
      setBlockedMessage(
        t('For scheduling and preparation, choose a date at least {days} days from today.').replace(
          '{days}',
          String(leadDays),
        ),
      );
      return;
    }
    onChange(dateString);
    setBlockedMessage('');
    setAnchorEl(null);
  };

  const openPicker = (target: HTMLElement) => {
    const current = value ? new Date(`${value}T12:00:00`) : new Date(`${minDate}T12:00:00`);
    setVisibleYear(current.getFullYear());
    setVisibleMonth(current.getMonth());
    setBlockedMessage('');
    setAnchorEl(target);
  };

  return (
    <>
      <TextField
        fullWidth
        size="small"
        label={label}
        value={value ? formatDate(value, locale) : ''}
        helperText={`${t('Select a date at least {days} days from today. Earliest date').replace(
          '{days}',
          String(leadDays),
        )}: ${formatDate(minDate, locale)}`}
        onClick={(event) => openPicker(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openPicker(event.currentTarget);
          }
        }}
        sx={{
          '& .MuiOutlinedInput-root': { borderRadius: '10px', bgcolor: 'background.paper' },
          '& .MuiFormHelperText-root': { mx: 0.25, mt: 0.75, fontSize: '0.75rem' },
        }}
        slotProps={{
          input: {
            readOnly: true,
            endAdornment: <CalendarMonthRoundedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />,
          },
          htmlInput: { 'aria-label': label, readOnly: true, role: 'button', 'aria-haspopup': 'dialog' },
        }}
      />
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { mt: 0.75, p: 1.5, width: 304, borderRadius: '8px' } } }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <IconButton size="small" aria-label={t('Previous month')} onClick={() => moveMonth(-1)}>
            <ChevronLeftRoundedIcon fontSize="small" />
          </IconButton>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, textTransform: 'capitalize' }}>
            {monthLabel}
          </Typography>
          <IconButton size="small" aria-label={t('Next month')} onClick={() => moveMonth(1)}>
            <ChevronRightRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.25, mb: 0.5 }}>
          {weekDays.map((day) => (
            <Typography key={day} variant="caption" color="text.secondary" sx={{ textAlign: 'center', py: 0.5 }}>
              {day}
            </Typography>
          ))}
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.25 }}>
          {Array.from({ length: firstWeekday }, (_, index) => (
            <Box key={`empty-${index}`} sx={{ height: 34 }} />
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const day = index + 1;
            const beforeMinimum =
              visibleYear < minYear ||
              (visibleYear === minYear && visibleMonth < minMonth) ||
              (visibleYear === minYear && visibleMonth === minMonth && day < minDay);
            const selected = value === toIsoDate(visibleYear, visibleMonth, day);
            return (
              <Button
                key={day}
                aria-disabled={beforeMinimum}
                aria-label={formatDate(toIsoDate(visibleYear, visibleMonth, day), locale)}
                onClick={() => selectDay(day)}
                sx={{
                  minWidth: 0,
                  height: 34,
                  p: 0,
                  borderRadius: '6px',
                  fontSize: '0.875rem',
                  color: beforeMinimum ? 'text.disabled' : selected ? 'primary.contrastText' : 'text.primary',
                  opacity: beforeMinimum ? 0.4 : 1,
                  bgcolor: selected ? 'primary.main' : 'transparent',
                  '&:hover': { bgcolor: selected ? 'primary.dark' : 'action.hover' },
                }}
              >
                {day}
              </Button>
            );
          })}
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          {t('Earliest available date')}: {formatDate(minDate, locale)}
        </Typography>
        {blockedMessage && (
          <Alert severity="info" sx={{ mt: 1, py: 0, '& .MuiAlert-message': { fontSize: '0.75rem' } }}>
            {blockedMessage}
          </Alert>
        )}
      </Popover>
    </>
  );
}

export function CreateRequestDialog({
  open,
  onClose,
  assets,
  existingRequests = [],
  onCreated,
  onError: _onError,
  initialAssetId,
  sourceInspectionId,
  sourceInspectionLabel,
}: CreateRequestDialogProps) {
  const { locale, t } = useLocale();
  const create = useCreateServiceRequest();
  const schedulingPolicy = useServiceRequestSchedulingPolicy(open);
  const categoriesQuery = useCategories?.();
  const catalogTemplatesQuery = useChecklistTemplates?.(
    { type: 'CATEGORY_INSPECTION_ITEM' },
    open,
  );
  const minimumLeadDays = schedulingPolicy?.data?.minimumLeadDays ?? MINIMUM_LEAD_DAYS;
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>(() =>
    initialAssetId ? [initialAssetId] : [],
  );
  const [estimateExpanded, setEstimateExpanded] = useState(false);
  const [assetSearch, setAssetSearch] = useState('');
  const [readyOnly, setReadyOnly] = useState(false);
  const [assetPage, setAssetPage] = useState(1);
  const [from, setFrom] = useState('');
  const [requestType, setRequestType] = useState<'ONE_TIME' | 'RECURRING'>('ONE_TIME');
  const [intervalPreset, setIntervalPreset] = useState('1');
  const [customInterval, setCustomInterval] = useState('2');
  const [recurrenceLimit, setRecurrenceLimit] = useState<'COUNT' | 'END_DATE'>('COUNT');
  const [count, setCount] = useState('4');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const [validationError, setValidationError] = useState('');
  const timezone = 'Asia/Ho_Chi_Minh';
  const minStartDate = addCalendarDays(dateInZone(timezone), minimumLeadDays);

  const activeRequestByAssetId = useMemo(() => {
    const blocked = new Map<string, ServiceRequest>();
    if (sourceInspectionId) return blocked;
    for (const req of existingRequests) {
      if (!isActiveServiceRequest(req)) continue;
      const ids =
        req.assetIds && req.assetIds.length > 0
          ? req.assetIds
          : req.assetId
            ? [req.assetId]
            : [];
      for (const id of ids) {
        if (!blocked.has(id)) {
          blocked.set(id, req);
        }
      }
    }
    return blocked;
  }, [existingRequests, sourceInspectionId]);

  const activeAssetIds = useMemo(
    () => new Set(activeRequestByAssetId.keys()),
    [activeRequestByAssetId],
  );

  const inactiveCategoryIds = useMemo(
    () =>
      new Set(
        (categoriesQuery?.data ?? []).filter((cat) => !cat.active).map((cat) => cat.id),
      ),
    [categoriesQuery?.data],
  );

  const selectableAssets = useMemo(
    () =>
      assets.filter(
        (asset) =>
          asset.status !== 'RETIRED' &&
          !(asset.categoryId && inactiveCategoryIds.has(asset.categoryId)),
      ),
    [assets, inactiveCategoryIds],
  );
  const sortedAssets = useMemo(() => {
    const ready: CreateRequestDialogAsset[] = [];
    const busy: CreateRequestDialogAsset[] = [];
    for (const asset of selectableAssets) {
      if (activeAssetIds.has(asset.id)) {
        busy.push(asset);
      } else {
        ready.push(asset);
      }
    }
    return [...ready, ...busy];
  }, [activeAssetIds, selectableAssets]);
  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return sortedAssets.filter((asset) => {
      if (readyOnly && activeAssetIds.has(asset.id)) return false;
      if (!q) return true;
      const location = formatLocationLabel(asset.locationText, '').toLowerCase();
      return (
        asset.code.toLowerCase().includes(q) ||
        asset.name.toLowerCase().includes(q) ||
        location.includes(q)
      );
    });
  }, [activeAssetIds, assetSearch, readyOnly, sortedAssets]);
  const readyCount = sortedAssets.length - sortedAssets.filter((a) => activeAssetIds.has(a.id)).length;
  const busyCount = selectableAssets.length - readyCount;
  const assetPageSlice = paginateItems(filteredAssets, assetPage, ASSETS_PER_PAGE);
  const assetRangeStart =
    assetPageSlice.totalCount > 0 ? (assetPageSlice.page - 1) * ASSETS_PER_PAGE + 1 : 0;
  const assetRangeEnd = Math.min(assetPageSlice.page * ASSETS_PER_PAGE, assetPageSlice.totalCount);
  const allAssetsBusy =
    !sourceInspectionId &&
    selectableAssets.length > 0 &&
    readyCount === 0;
  const effectiveInterval = intervalPreset === 'CUSTOM' ? customInterval : intervalPreset;
  const intervalMonths = Number(effectiveInterval);
  const isValidInterval =
    Number.isInteger(intervalMonths) && intervalMonths >= 1 && intervalMonths <= MAX_RECURRENCE_MONTHS;
  const recurrenceDates = useMemo(() => {
    if (requestType !== 'RECURRING' || !from || !isValidInterval) return [] as string[];
    return enumerateMonthlySchedule(from, intervalMonths, {
      ...(recurrenceLimit === 'COUNT' ? { count: Number(count) } : { endDate: recurrenceEndDate }),
      maxOccurrences: MAX_OCCURRENCES,
    });
  }, [count, from, intervalMonths, isValidInterval, recurrenceEndDate, recurrenceLimit, requestType]);
  const previewDates =
    recurrenceDates.length <= 5
      ? recurrenceDates
      : [...recurrenceDates.slice(0, 3), '…', recurrenceDates[recurrenceDates.length - 1]];

  const resetForm = () => {
    setSelectedAssetIds(initialAssetId ? [initialAssetId] : []);
    setAssetSearch('');
    setReadyOnly(false);
    setAssetPage(1);
    setFrom('');
    setRequestType('ONE_TIME');
    setIntervalPreset('1');
    setCustomInterval('2');
    setRecurrenceLimit('COUNT');
    setCount('4');
    setRecurrenceEndDate('');
    setValidationError('');
  };

  const handleCancel = () => {
    if (create.isPending) return;
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    setValidationError('');
    const chosenAssetIds =
      selectedAssetIds.length > 0 ? selectedAssetIds : initialAssetId ? [initialAssetId] : [];
    const chosenAssetId = chosenAssetIds[0] ?? '';
    if (!chosenAssetId) {
      setValidationError(t('Please select the asset to inspect.'));
      return;
    }
    if (!sourceInspectionId && chosenAssetIds.some((id) => activeAssetIds.has(id))) {
      setValidationError(t('This asset already has an active service request in progress.'));
      return;
    }
    if (!from || from < minStartDate) {
      setValidationError(
        t('The first inspection date must be at least {days} days from today.').replace(
          '{days}',
          String(minimumLeadDays),
        ),
      );
      return;
    }
    if (requestType === 'RECURRING') {
      if (!isValidInterval) {
        setValidationError(t('Enter a monthly interval between 1 and 120 months.'));
        return;
      }
      if (recurrenceDates.length > MAX_OCCURRENCES) {
        setValidationError(t('A recurring request cannot contain more than 100 occurrences.'));
        return;
      }
      if (
        recurrenceLimit === 'COUNT' &&
        (!Number.isInteger(Number(count)) || Number(count) < 2 || Number(count) > MAX_OCCURRENCES)
      ) {
        setValidationError(t('A recurring request must contain between 2 and 100 occurrences.'));
        return;
      }
      if (recurrenceLimit === 'END_DATE' && recurrenceDates.length < 2) {
        setValidationError(t('Choose an end date that includes at least two occurrences.'));
        return;
      }
      if (recurrenceDates.length > MAX_OCCURRENCES) {
        setValidationError(t('A recurring request cannot contain more than 100 occurrences.'));
        return;
      }
    }

    const effectiveAssetIds =
      selectedAssetIds.length > 0 ? selectedAssetIds : initialAssetId ? [initialAssetId] : [];
    const effectiveAssetId = effectiveAssetIds[0] ?? '';
    const input: CreateServiceRequestInput = {
      assetId: effectiveAssetId,
      ...(effectiveAssetIds.length > 0 ? { assetIds: effectiveAssetIds } : {}),
      requestedFrom: from,
      timezone,
      requestType,
      ...(sourceInspectionId ? { sourceInspectionId } : {}),
      ...(requestType === 'RECURRING'
        ? {
            recurrenceUnit: 'MONTH',
            recurrenceInterval: intervalMonths,
            ...(recurrenceLimit === 'COUNT'
              ? { occurrenceCount: Number(count) }
              : { recurrenceEndDate }),
          }
        : {}),
    };

    try {
      const request = await create.mutateAsync(input);
      onCreated(request.id);
      resetForm();
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, t('Unable to create service request.'));
      setValidationError(message);
    }
  };

  const changeStartDate = (value: string) => {
    setValidationError('');
    setFrom(value);
    if (requestType === 'RECURRING' && recurrenceLimit === 'END_DATE' && isValidInterval) {
      setRecurrenceEndDate(addAnchoredMonths(value, intervalMonths));
    }
  };

  const changeIntervalPreset = (value: string) => {
    setValidationError('');
    setIntervalPreset(value);
    if (value !== 'CUSTOM' && recurrenceLimit === 'END_DATE' && from) {
      setRecurrenceEndDate(addAnchoredMonths(from, Number(value)));
    }
  };

  const earliestSecondOccurrence = from && isValidInterval ? addAnchoredMonths(from, intervalMonths) : '';
  const activeAssetIdsSelected =
    selectedAssetIds.length > 0 ? selectedAssetIds : initialAssetId ? [initialAssetId] : [];
  const lockedReinspectionAsset = Boolean(sourceInspectionId && initialAssetId);
  const selectedAssets = selectableAssets.filter((asset) =>
    activeAssetIdsSelected.includes(asset.id),
  );
  const selectedAsset = selectedAssets[0] ?? assets.find((asset) => asset.id === initialAssetId);
  const referenceEstimate = useMemo(() => {
    const allTemplates = catalogTemplatesQuery?.data ?? [];
    const pricedTemplates = allTemplates.filter(
      (item) =>
        item.templateType === 'CATEGORY_INSPECTION_ITEM' &&
        item.active &&
        item.defaultUnitPriceVnd != null &&
        item.defaultUnitPriceVnd > 0,
    );
    if (pricedTemplates.length === 0 || selectedAssets.length === 0) {
      return { totalVnd: 0, assets: [] as Array<{ asset: CreateRequestDialogAsset; subtotalVnd: number; items: Array<{ label: string; unitLabel: string; quantity: number; unitPriceVnd: number; subtotalVnd: number }> }> };
    }
    const perAsset = selectedAssets
      .map((asset) => {
        const categoryTemplates = pricedTemplates.filter(
          (item) => asset.categoryId && item.categoryId === asset.categoryId,
        );
        if (categoryTemplates.length === 0) return null;
        const assetItemKeys = new Set(
          (asset.inspectionItems ?? [])
            .map((label) => label.trim().toLowerCase())
            .filter(Boolean),
        );
        const matchedTemplates =
          assetItemKeys.size > 0
            ? categoryTemplates.filter((item) => assetItemKeys.has(item.label.trim().toLowerCase()))
            : categoryTemplates;
        const effectiveTemplates =
          matchedTemplates.length > 0 ? matchedTemplates : categoryTemplates;
        const items = effectiveTemplates.map((tpl) => {
          const sizing = resolveCatalogLineSizing(tpl.defaultUnitBasis, {
            areaM2: asset.footprintAreaSquareMeters,
            heightM: asset.structureHeightMeters,
          });
          const unitPriceVnd = Math.round(tpl.defaultUnitPriceVnd ?? 0);
          return {
            label: localizeChecklistTemplateLabel(tpl, locale),
            unitLabel: sizing.unitLabel || formatUnitBasisShortLabel('FIXED', locale),
            quantity: sizing.quantity,
            unitPriceVnd,
            subtotalVnd: unitPriceVnd * sizing.quantity,
          };
        });
        const subtotalVnd = items.reduce((sum, item) => sum + item.subtotalVnd, 0);
        return { asset, subtotalVnd, items };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    const totalVnd = perAsset.reduce((sum, entry) => sum + entry.subtotalVnd, 0);
    return { totalVnd, assets: perAsset };
  }, [catalogTemplatesQuery?.data, locale, selectedAssets]);
  const readyAssetIds = sortedAssets
    .filter((asset) => !activeAssetIds.has(asset.id))
    .map((asset) => asset.id);
  const toggleAssetSelection = (targetId: string) => {
    setValidationError('');
    if (sourceInspectionId) {
      setSelectedAssetIds([targetId]);
      return;
    }
    setSelectedAssetIds((prev) =>
      prev.includes(targetId) ? prev.filter((id) => id !== targetId) : [...prev, targetId],
    );
  };

  const scheduleControls = (
    <>
      {selectedAssets.map((assetItem) => (
        <NoFlyFootprintAlert
          key={assetItem.id}
          latitude={assetItem.latitude}
          longitude={assetItem.longitude}
          footprintAreaSquareMeters={assetItem.footprintAreaSquareMeters}
        />
      ))}

      <Stack spacing={0.75}>
        <Typography
          id="dialog-type-label"
          variant="body2"
          sx={{ fontWeight: 650, color: 'text.primary' }}
        >
          {t('Inspection frequency')}
        </Typography>
        <Box
          role="radiogroup"
          aria-labelledby="dialog-type-label"
          sx={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 0.75,
            p: 0.5,
            borderRadius: '10px',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          {(
            [
              { value: 'ONE_TIME', label: t('One-time inspection') },
              { value: 'RECURRING', label: t('Recurring inspection') },
            ] as const
          ).map((option) => {
            const selected = requestType === option.value;
            return (
              <ButtonBase
                key={option.value}
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setValidationError('');
                  setRequestType(option.value);
                  if (option.value === 'RECURRING' && from && isValidInterval) {
                    setRecurrenceEndDate(addAnchoredMonths(from, intervalMonths));
                  }
                }}
                sx={{
                  px: 1.25,
                  py: 0.875,
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  fontWeight: selected ? 650 : 500,
                  color: selected ? 'primary.main' : 'text.secondary',
                  bgcolor: selected ? 'rgba(55, 88, 249, 0.08)' : 'transparent',
                  border: '1px solid',
                  borderColor: selected ? 'primary.main' : 'transparent',
                  transition: 'all 150ms ease',
                }}
              >
                {option.label}
              </ButtonBase>
            );
          })}
        </Box>
      </Stack>

      <CalendarDateField
        label={requestType === 'ONE_TIME' ? t('Inspection date') : t('First expected inspection date')}
        value={from}
        minDate={minStartDate}
        leadDays={minimumLeadDays}
        locale={locale}
        onChange={changeStartDate}
      />

      {requestType === 'RECURRING' && (
        <Box
          sx={{
            p: 1.5,
            borderRadius: '10px',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Stack spacing={1.5}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'primary.main' }}>
              {t('Recurring schedule')}
            </Typography>

            <Stack spacing={1.25}>
              <FormControl fullWidth size="small">
                <InputLabel id="dialog-interval-label">{t('Repeat every')}</InputLabel>
                <Select
                  labelId="dialog-interval-label"
                  label={t('Repeat every')}
                  value={intervalPreset}
                  onChange={(event) => changeIntervalPreset(event.target.value)}
                >
                  {RECURRENCE_PRESETS.map((months) => (
                    <MenuItem key={months} value={months}>
                      {months === '1'
                        ? t('Every 1 month')
                        : t('Every N months').replace('N', months)}
                    </MenuItem>
                  ))}
                  <MenuItem value="CUSTOM">{t('Custom monthly interval')}</MenuItem>
                </Select>
              </FormControl>
              {intervalPreset === 'CUSTOM' && (
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label={t('Months between inspections')}
                  value={customInterval}
                  onChange={(event) => {
                    setValidationError('');
                    setCustomInterval(event.target.value);
                    if (recurrenceLimit === 'END_DATE' && from) {
                      const value = Number(event.target.value);
                      if (Number.isInteger(value) && value >= 1 && value <= MAX_RECURRENCE_MONTHS) {
                        setRecurrenceEndDate(addAnchoredMonths(from, value));
                      }
                    }
                  }}
                  slotProps={{ htmlInput: { min: 1, max: MAX_RECURRENCE_MONTHS, step: 1 } }}
                />
              )}
            </Stack>

            <FormControl fullWidth size="small">
              <InputLabel id="dialog-bound-label">{t('Schedule ends')}</InputLabel>
              <Select
                labelId="dialog-bound-label"
                label={t('Schedule ends')}
                value={recurrenceLimit}
                onChange={(event) => {
                  const next = event.target.value as 'COUNT' | 'END_DATE';
                  setValidationError('');
                  setRecurrenceLimit(next);
                  if (next === 'END_DATE' && from && isValidInterval) {
                    setRecurrenceEndDate(addAnchoredMonths(from, intervalMonths));
                  }
                }}
              >
                <MenuItem value="COUNT">{t('Fixed count')}</MenuItem>
                <MenuItem value="END_DATE">{t('On an end date')}</MenuItem>
              </Select>
            </FormControl>

            {recurrenceLimit === 'COUNT' ? (
              <TextField
                label={t('Total planned inspections')}
                type="number"
                size="small"
                fullWidth
                value={count}
                onChange={(event) => {
                  setValidationError('');
                  setCount(event.target.value);
                }}
                slotProps={{ htmlInput: { min: 2, max: MAX_OCCURRENCES, step: 1 } }}
              />
            ) : (
              <TextField
                label={t('Schedule end date')}
                type="date"
                size="small"
                fullWidth
                value={recurrenceEndDate}
                onChange={(event) => {
                  setValidationError('');
                  setRecurrenceEndDate(event.target.value);
                }}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: earliestSecondOccurrence } }}
                helperText={t('The schedule must include at least two inspection dates.')}
              />
            )}

            {requestType === 'RECURRING' &&
            intervalPreset === 'CUSTOM' &&
            customInterval.trim() !== '' &&
            !isValidInterval ? (
              <Alert severity="warning" sx={{ py: 0, '& .MuiAlert-message': { fontSize: '0.75rem' } }}>
                {t('Enter a monthly interval between 1 and 120 months.')}
              </Alert>
            ) : from &&
              isValidInterval &&
              recurrenceDates.length >= 2 &&
              recurrenceDates.length <= MAX_OCCURRENCES ? (
              <Box sx={{ p: 1.25, borderRadius: '8px', bgcolor: 'action.hover' }}>
                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                  {t('Estimated schedule')} · {recurrenceDates.length} {t('inspections')}
                </Typography>
                <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
                  {previewDates.map((date, index) => (
                    <Typography key={`${date}-${index}`} variant="caption" color="text.secondary">
                      {date === '…' ? '…' : formatDate(date ?? '', locale)}
                      {index < previewDates.length - 1 && date !== '…' ? ' ·' : ''}
                    </Typography>
                  ))}
                </Stack>
              </Box>
            ) : requestType === 'RECURRING' &&
              from &&
              isValidInterval &&
              recurrenceLimit === 'END_DATE' &&
              recurrenceEndDate ? (
              <Alert severity="warning" sx={{ py: 0, '& .MuiAlert-message': { fontSize: '0.75rem' } }}>
                {recurrenceDates.length > MAX_OCCURRENCES
                  ? t('A recurring request cannot contain more than 100 occurrences.')
                  : t('The selected date range must contain at least two inspection dates.')}
              </Alert>
            ) : requestType === 'RECURRING' &&
              from &&
              isValidInterval &&
              recurrenceLimit === 'COUNT' &&
              count.trim() !== '' &&
              (!Number.isInteger(Number(count)) ||
                Number(count) < 2 ||
                Number(count) > MAX_OCCURRENCES) ? (
              <Alert severity="warning" sx={{ py: 0, '& .MuiAlert-message': { fontSize: '0.75rem' } }}>
                {t('A recurring request must contain between 2 and 100 occurrences.')}
              </Alert>
            ) : null}

            <Typography variant="caption" color="text.secondary">
              {t('Each inspection is quoted per occurrence. The Manager will assign a pilot and drone after the agreement is signed.')}
            </Typography>
          </Stack>
        </Box>
      )}
    </>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth={lockedReinspectionAsset ? 'sm' : 'md'}
      fullWidth
      slotProps={{
        paper: {
          sx: {
            maxWidth: lockedReinspectionAsset ? 540 : 880,
            borderRadius: '14px',
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: '0 20px 44px rgba(15, 23, 42, 0.14)',
            bgcolor: 'background.paper',
          },
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 3,
          py: 2,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <DialogTitle
          sx={{
            p: 0,
            fontSize: '1.05rem',
            fontWeight: 700,
            letterSpacing: '-0.015em',
            color: 'text.primary',
          }}
        >
          {t('Create inspection request')}
        </DialogTitle>
        <IconButton
          size="small"
          aria-label={t('Close')}
          onClick={onClose}
          sx={{ color: 'text.secondary', mr: -0.5 }}
        >
          <CloseRounded fontSize="small" />
        </IconButton>
      </Box>

      <DialogContent sx={{ px: 3, py: 2.5 }}>
        <Stack spacing={2}>
          {validationError && (
            <Alert severity="error" onClose={() => setValidationError('')} sx={{ borderRadius: '10px' }}>
              {validationError}
            </Alert>
          )}

          {lockedReinspectionAsset ? (
            <Stack spacing={2}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  p: 1.5,
                  borderRadius: '12px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                {initialAssetId && (
                  <AssetPhotoThumbnail
                    assetId={initialAssetId}
                    alt={selectedAsset?.name ?? sourceInspectionLabel ?? 'Asset'}
                    size={52}
                  />
                )}
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                    {t('Re-inspection linked to source inspection')}
                    {sourceInspectionLabel
                      ? `: ${sourceInspectionLabel}`
                      : ` #${sourceInspectionId?.slice(0, 8)}`}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 650, color: 'text.primary', mt: 0.25 }}>
                    {selectedAsset
                      ? selectedAsset.code
                        ? `${selectedAsset.code} — ${selectedAsset.name}`
                        : selectedAsset.name
                      : (sourceInspectionLabel ?? t('Inspected structure'))}
                  </Typography>
                </Box>
              </Box>

              {scheduleControls}
            </Stack>
          ) : (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.35fr) minmax(0, 1fr)' },
                gap: 2.5,
                alignItems: 'start',
              }}
            >
              {/* Left Column: Visual Building Picker */}
              <Box sx={{ minWidth: 0 }}>
                {sourceInspectionId && (
                  <Box
                    sx={{
                      mb: 1.5,
                      px: 1.5,
                      py: 1,
                      borderRadius: '10px',
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {t('Re-inspection linked to source inspection')}
                      {sourceInspectionLabel
                        ? `: ${sourceInspectionLabel}`
                        : ` #${sourceInspectionId.slice(0, 8)}`}
                    </Typography>
                  </Box>
                )}

                {selectableAssets.length === 0 ? (
                  <Alert severity="info" sx={{ borderRadius: '10px' }}>
                    {t('No active assets found. Register an asset before submitting a service request.')}
                  </Alert>
                ) : (
                  <Stack spacing={1.25}>
                    <Stack
                      direction="row"
                      sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}
                    >
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography
                          id="dialog-asset-label"
                          variant="body2"
                          sx={{ fontWeight: 700, color: 'text.primary' }}
                        >
                          {t('Asset / structure')} *
                        </Typography>
                        {activeAssetIdsSelected.length > 0 && (
                          <Chip
                            size="small"
                            label={`${activeAssetIdsSelected.length} ${
                              locale === 'vi'
                                ? 'tòa nhà'
                                : activeAssetIdsSelected.length === 1
                                  ? 'building'
                                  : 'buildings'
                            }`}
                            sx={{
                              height: 22,
                              borderRadius: '6px',
                              bgcolor: 'rgba(55, 88, 249, 0.1)',
                              color: 'primary.main',
                              fontWeight: 700,
                              fontSize: '0.72rem',
                            }}
                          />
                        )}
                      </Stack>

                      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                        {busyCount > 0 && readyCount > 0 && (
                          <Chip
                            size="small"
                            clickable
                            variant={readyOnly ? 'filled' : 'outlined'}
                            color={readyOnly ? 'primary' : 'default'}
                            label={locale === 'vi' ? 'Chỉ tòa sẵn sàng' : 'Ready only'}
                            onClick={() => {
                              setReadyOnly((prev) => !prev);
                              setAssetPage(1);
                            }}
                            sx={{ height: 24, borderRadius: '999px', fontWeight: 600, fontSize: '0.72rem' }}
                          />
                        )}
                        {!sourceInspectionId && readyAssetIds.length > 1 && (
                          <Button
                            size="small"
                            onClick={() => {
                              setValidationError('');
                              setSelectedAssetIds(
                                activeAssetIdsSelected.length === readyAssetIds.length
                                  ? []
                                  : readyAssetIds,
                              );
                            }}
                            sx={{ textTransform: 'none', fontWeight: 600, minWidth: 0, px: 0.75, fontSize: '0.78rem' }}
                          >
                            {activeAssetIdsSelected.length === readyAssetIds.length
                              ? locale === 'vi'
                                ? 'Bỏ chọn'
                                : 'Clear all'
                              : locale === 'vi'
                                ? 'Chọn tất cả'
                                : 'Select all'}
                          </Button>
                        )}
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 600,
                            color: readyCount > 0 ? '#176B52' : 'text.secondary',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {Math.max(0, readyCount)}/{selectableAssets.length} {t('Ready')}
                        </Typography>
                      </Stack>
                    </Stack>

                    {selectableAssets.length > 4 && (
                      <TextField
                        size="small"
                        fullWidth
                        value={assetSearch}
                        onChange={(event) => {
                          setAssetSearch(event.target.value);
                          setAssetPage(1);
                        }}
                        placeholder={t('Search asset, code, or location…')}
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: '10px',
                            bgcolor: 'background.paper',
                          },
                        }}
                        slotProps={{
                          input: {
                            startAdornment: (
                              <InputAdornment position="start">
                                <SearchRoundedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                              </InputAdornment>
                            ),
                            endAdornment: assetSearch ? (
                              <InputAdornment position="end">
                                <IconButton
                                  size="small"
                                  aria-label={t('Clear search')}
                                  onClick={() => {
                                    setAssetSearch('');
                                    setAssetPage(1);
                                  }}
                                >
                                  <CloseRounded sx={{ fontSize: 16 }} />
                                </IconButton>
                              </InputAdornment>
                            ) : undefined,
                          },
                        }}
                      />
                    )}

                    <Box
                      role="radiogroup"
                      aria-label={t('Asset / structure')}
                      sx={(theme) => ({
                        borderRadius: '12px',
                        p: 1,
                        bgcolor:
                          theme.palette.mode === 'dark'
                            ? 'rgba(255, 255, 255, 0.025)'
                            : '#F4F7FA',
                      })}
                    >
                      {filteredAssets.length === 0 ? (
                        <Stack
                          direction="row"
                          sx={{
                            px: 1.5,
                            py: 2.5,
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                          }}
                        >
                          <Typography variant="body2" color="text.secondary">
                            {t('No matching assets found.')}
                          </Typography>
                          <Button
                            size="small"
                            onClick={() => {
                              setAssetSearch('');
                              setReadyOnly(false);
                              setAssetPage(1);
                            }}
                            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '6px' }}
                          >
                            {t('Clear search')}
                          </Button>
                        </Stack>
                      ) : (
                        <Stack spacing={0.875}>
                          {assetPageSlice.items.map((asset) => {
                            const activeReq = activeRequestByAssetId.get(asset.id);
                            const hasActiveRequest = Boolean(activeReq);
                            const isSelected =
                              !hasActiveRequest && activeAssetIdsSelected.includes(asset.id);

                            return (
                              <AssetOptionCard
                                key={asset.id}
                                asset={asset}
                                isSelected={isSelected}
                                activeRequest={activeReq}
                                onToggle={() => toggleAssetSelection(asset.id)}
                              />
                            );
                          })}
                        </Stack>
                      )}
                    </Box>

                    {assetPageSlice.totalPages > 1 && (
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                          flexWrap: 'wrap',
                          px: 0.25,
                        }}
                      >
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}
                        >
                          {`${t('Showing')} ${assetRangeStart}–${assetRangeEnd} ${t('of')} ${assetPageSlice.totalCount}`}
                        </Typography>
                        <Pagination
                          count={assetPageSlice.totalPages}
                          page={assetPageSlice.page}
                          onChange={(_, nextPage) => setAssetPage(nextPage)}
                          size="small"
                          shape="rounded"
                          siblingCount={0}
                          boundaryCount={1}
                          aria-label={locale === 'vi' ? 'Phân trang công trình' : 'Asset pagination'}
                          sx={{
                            '& .MuiPaginationItem-root': {
                              borderRadius: '8px',
                              fontWeight: 600,
                              fontSize: '0.78rem',
                            },
                            '& .MuiPaginationItem-page.Mui-selected': {
                              bgcolor: 'primary.main',
                              color: '#FFFFFF',
                              '&:hover': { bgcolor: 'primary.dark' },
                            },
                          }}
                        />
                      </Box>
                    )}
                  </Stack>
                )}

                {allAssetsBusy && (
                  <Alert severity="info" sx={{ mt: 1.5, borderRadius: '10px' }}>
                    {t('All available assets already have an active service request in progress.')}
                  </Alert>
                )}
              </Box>

              {/* Right Column: Selected Preview, Frequency & Date Schedule */}
              <Box
                sx={(theme) => ({
                  p: 2,
                  borderRadius: '12px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor:
                    theme.palette.mode === 'dark'
                      ? 'rgba(255, 255, 255, 0.03)'
                      : '#F8FAFC',
                })}
              >
                <Stack spacing={2}>
                  {selectedAssets.length > 0 && (
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.25,
                        p: 1.25,
                        borderRadius: '10px',
                        bgcolor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                          {selectedAssets.slice(0, 3).map((item, idx) => (
                            <Box
                              key={item.id}
                              sx={{
                                ml: idx === 0 ? 0 : -1.25,
                                zIndex: 3 - idx,
                                borderRadius: '8px',
                                bgcolor: 'background.paper',
                              }}
                            >
                              <AssetPhotoThumbnail assetId={item.id} alt={item.name} size={34} />
                            </Box>
                          ))}
                        </Box>
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography
                            variant="body2"
                            noWrap
                            sx={{ fontWeight: 650, color: 'text.primary' }}
                          >
                            {selectedAssets.length === 1
                              ? selectedAssets[0]!.name
                              : `${selectedAssets.length} ${locale === 'vi' ? 'tòa nhà đã chọn' : 'buildings selected'}`}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                            {selectedAssets.length === 1
                              ? selectedAssets[0]!.code
                              : selectedAssets.map((item) => item.code).slice(0, 2).join(', ') +
                                (selectedAssets.length > 2 ? ` +${selectedAssets.length - 2}` : '')}
                          </Typography>
                        </Box>
                      </Stack>
                      <IconButton
                        size="small"
                        aria-label={locale === 'vi' ? 'Bỏ chọn' : 'Clear selection'}
                        onClick={() => {
                          setValidationError('');
                          setSelectedAssetIds([]);
                        }}
                      >
                        <CloseRounded sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Box>
                  )}

                  {scheduleControls}

                  {referenceEstimate.totalVnd > 0 && (
                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'background.paper',
                      }}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontWeight: 700, display: 'block' }}
                          >
                            {t('Reference catalog estimate')}
                          </Typography>
                          <Typography
                            variant="subtitle1"
                            sx={{
                              fontWeight: 800,
                              color: 'primary.main',
                              fontVariantNumeric: 'tabular-nums',
                              lineHeight: 1.3,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            ~ {referenceEstimate.totalVnd.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} ₫
                          </Typography>
                        </Box>
                        <Button
                          size="small"
                          variant="text"
                          endIcon={
                            estimateExpanded ? (
                              <ExpandLessRoundedIcon fontSize="small" />
                            ) : (
                              <ExpandMoreRoundedIcon fontSize="small" />
                            )
                          }
                          onClick={() => setEstimateExpanded((prev) => !prev)}
                          sx={{ textTransform: 'none', fontWeight: 600, flexShrink: 0 }}
                        >
                          {estimateExpanded ? t('Hide rates') : t('View listed rates')}
                        </Button>
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        {t(
                          'Estimated from standard catalog rates and building dimensions. Final itemized quote is issued by the Manager.',
                        )}
                      </Typography>

                      {estimateExpanded && (
                        <Stack spacing={1} sx={{ mt: 1.25, pt: 1.25, borderTop: '1px solid', borderColor: 'divider' }}>
                          {referenceEstimate.assets.map((entry) => (
                            <Box key={entry.asset.id}>
                              <Stack
                                direction="row"
                                sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}
                              >
                                <Typography variant="caption" sx={{ fontWeight: 700 }}>
                                  {entry.asset.code} · {entry.asset.name}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                                >
                                  {entry.subtotalVnd.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} ₫
                                </Typography>
                              </Stack>
                              <Stack spacing={0.35}>
                                {entry.items.map((item) => (
                                  <Stack
                                    key={`${entry.asset.id}-${item.label}`}
                                    direction="row"
                                    spacing={1}
                                    sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
                                  >
                                    <Typography variant="caption" color="text.secondary" sx={{ minWidth: 0, flex: 1 }}>
                                      {item.label} ({item.quantity} × {item.unitLabel})
                                    </Typography>
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                      sx={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                                    >
                                      {item.subtotalVnd.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} ₫
                                    </Typography>
                                  </Stack>
                                ))}
                              </Stack>
                            </Box>
                          ))}
                        </Stack>
                      )}
                    </Box>
                  )}
                </Stack>
              </Box>
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions
        sx={{
          px: 3,
          py: 2,
          borderTop: '1px solid',
          borderColor: 'divider',
          gap: 1,
        }}
      >
        <Button
          variant="outlined"
          color="inherit"
          disabled={create.isPending}
          onClick={handleCancel}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            borderRadius: '8px',
            borderColor: 'divider',
            color: 'text.secondary',
          }}
        >
          {t('Cancel')}
        </Button>
        <LoadingButton
          variant="contained"
          disableElevation
          loading={create.isPending}
          onClick={() => void handleSubmit()}
          sx={{ textTransform: 'none', fontWeight: 650, borderRadius: '8px', px: 2.25 }}
          disabled={
            activeAssetIdsSelected.length === 0 ||
            (!sourceInspectionId && activeAssetIdsSelected.some((id) => activeAssetIds.has(id))) ||
            !from ||
            from < minStartDate
          }
        >
          {t('Submit service request')}
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}
