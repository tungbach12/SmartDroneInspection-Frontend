import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import FlightTakeoffRounded from '@mui/icons-material/FlightTakeoffRounded';
import { AuthenticatedImage } from '@/shared/ui/AuthenticatedImage';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getEffectiveNowMs, subscribeDemoClock } from '@/shared/utils/demoClock';
import type { PartnerCandidate } from '@/features/contracts/api/contractApi';
import { PartnerCandidateResults } from '@/features/contracts/components/PartnerCandidateResults';
import type {
  InspectionDetail,
  ScheduleBusySlot,
} from '../api/inspectionApi';
import {
  useReassignCandidates,
  useScheduleAvailability,
  useUpdateInspectionDispatch,
} from '../hooks/useInspections';
import {
  InspectionContextDialogs,
  type InspectionContextModalType,
} from './InspectionContextDialogs';

export interface RescheduleFlightWindowDialogProps {
  open: boolean;
  inspection: InspectionDetail | undefined | null;
  initialMode?: 'schedule' | 'crew';
  onClose: () => void;
}

const HOUR_BLOCKS = Array.from({ length: 16 }, (_, idx) => idx + 6); // 06:00 .. 21:00

const SOFT_ACCENT = {
  bg: 'rgba(55, 88, 249, 0.11)',
  bgHover: 'rgba(55, 88, 249, 0.17)',
  bgSubtle: 'rgba(55, 88, 249, 0.05)',
  border: 'rgba(55, 88, 249, 0.44)',
  borderSubtle: 'rgba(55, 88, 249, 0.25)',
} as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toLocalTimeValue(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function parseDateAndTime(dateKey: string, timeStr: string): Date | null {
  if (!dateKey || !timeStr) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;
  const parsed = new Date(y, m - 1, d, hh, mm, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatHm(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function formatDurationLabel(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

function formatSlotRange(slot: ScheduleBusySlot, dateKey: string): string {
  const start = new Date(slot.startAt);
  const end = new Date(slot.endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  if (toLocalDateKey(start) === dateKey && toLocalDateKey(end) === dateKey) {
    return `${formatHm(start)}–${formatHm(end)}`;
  }
  const startLabel = `${start.getMonth() + 1}/${start.getDate()} ${formatHm(start)}`;
  const endLabel = `${end.getMonth() + 1}/${end.getDate()} ${formatHm(end)}`;
  return `${startLabel} – ${endLabel}`;
}

function slotsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && endA > startB;
}

function dayBoundsMs(dateKey: string): [number, number] {
  const [y, m, d] = dateKey.split('-').map(Number);
  const start = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0).getTime();
  const end = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 23, 59, 59, 999).getTime();
  return [start, end];
}

function getSlotsOnDay(slots: ScheduleBusySlot[], dateKey: string): ScheduleBusySlot[] {
  const [dayStart, dayEnd] = dayBoundsMs(dateKey);
  return slots.filter((slot) => {
    const s = new Date(slot.startAt).getTime();
    const e = new Date(slot.endAt).getTime();
    return Number.isFinite(s) && Number.isFinite(e) && slotsOverlap(s, e, dayStart, dayEnd);
  });
}

function buildInitialWindow(
  inspection: InspectionDetail | undefined | null,
  nowMs: number,
): {
  startDateKey: string;
  startTime: string;
  endDateKey: string;
  endTime: string;
  monthStart: Date;
} {
  const existingStart = inspection?.plannedStartAt ? new Date(inspection.plannedStartAt) : null;
  const existingEnd = inspection?.plannedEndAt ? new Date(inspection.plannedEndAt) : null;
  const durationMs =
    existingStart &&
    existingEnd &&
    !Number.isNaN(existingStart.getTime()) &&
    !Number.isNaN(existingEnd.getTime()) &&
    existingEnd.getTime() > existingStart.getTime()
      ? Math.max(30 * 60_000, Math.min(12 * 3600_000, existingEnd.getTime() - existingStart.getTime()))
      : 120 * 60_000;

  if (
    existingStart &&
    existingEnd &&
    !Number.isNaN(existingStart.getTime()) &&
    !Number.isNaN(existingEnd.getTime()) &&
    existingEnd.getTime() > nowMs
  ) {
    return {
      startDateKey: toLocalDateKey(existingStart),
      startTime: toLocalTimeValue(existingStart),
      endDateKey: toLocalDateKey(existingEnd),
      endTime: toLocalTimeValue(existingEnd),
      monthStart: new Date(existingStart.getFullYear(), existingStart.getMonth(), 1),
    };
  }

  const now = new Date(nowMs);
  const tomorrowMorning = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    9,
    0,
    0,
    0,
  );
  const tomorrowEnd = new Date(tomorrowMorning.getTime() + durationMs);
  return {
    startDateKey: toLocalDateKey(tomorrowMorning),
    startTime: toLocalTimeValue(tomorrowMorning),
    endDateKey: toLocalDateKey(tomorrowEnd),
    endTime: toLocalTimeValue(tomorrowEnd),
    monthStart: new Date(tomorrowMorning.getFullYear(), tomorrowMorning.getMonth(), 1),
  };
}

function mergeDistinctSlots(
  inspectorSlots: ScheduleBusySlot[],
  droneSlots: ScheduleBusySlot[],
): ScheduleBusySlot[] {
  const seen = new Set<string>();
  const merged: ScheduleBusySlot[] = [];
  for (const slot of [...inspectorSlots, ...droneSlots]) {
    const key = `${slot.inspectionId ?? ''}:${slot.startAt}:${slot.endAt}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(slot);
    }
  }
  return merged.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

function buildCalendarDays(monthStart: Date): Date[] {
  const year = monthStart.getFullYear();
  const month = monthStart.getMonth();
  const firstDay = new Date(year, month, 1);
  const leading = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - leading);
  return Array.from({ length: 42 }, (_, idx) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + idx);
    return d;
  });
}

function RescheduleFlightWindowContent({
  inspection,
  initialMode = 'schedule',
  onClose,
}: {
  inspection: InspectionDetail | undefined | null;
  initialMode?: 'schedule' | 'crew';
  onClose: () => void;
}) {
  const { t, formatDate, formatDateTime } = useLocale();
  const [nowMs, setNowMs] = useState(() => getEffectiveNowMs());
  useEffect(() => {
    const unsubscribe = subscribeDemoClock(() => setNowMs(getEffectiveNowMs()));
    return unsubscribe;
  }, []);
  const initial = useMemo(() => buildInitialWindow(inspection, nowMs), [inspection, nowMs]);
  const existingWindowExpired = Boolean(
    inspection?.plannedEndAt && new Date(inspection.plannedEndAt).getTime() <= nowMs,
  );

  const [mode, setMode] = useState<'schedule' | 'crew'>(() =>
    initialMode === 'crew' && !existingWindowExpired ? 'crew' : 'schedule',
  );
  const [selectedPair, setSelectedPair] = useState<PartnerCandidate | null>(null);
  const [detailModal, setDetailModal] = useState<InspectionContextModalType>(null);
  const [startDateKey, setStartDateKey] = useState(initial.startDateKey);
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endDateKey, setEndDateKey] = useState(initial.endDateKey);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [datePickPhase, setDatePickPhase] = useState<'START' | 'END'>('START');
  const [hourPickPhase, setHourPickPhase] = useState<'START' | 'END'>('START');
  const [focusedDateKey, setFocusedDateKey] = useState(initial.startDateKey);
  const [visibleMonth, setVisibleMonth] = useState<Date>(initial.monthStart);

  const updateDispatchMutation = useUpdateInspectionDispatch(inspection?.id ?? null);

  const rangeParams = useMemo(() => {
    const from = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), -6, 0, 0, 0, 0);
    const to = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 14, 23, 59, 59, 999);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
    };
  }, [visibleMonth]);

  const availabilityQuery = useScheduleAvailability(
    inspection?.id,
    rangeParams,
    Boolean(inspection?.id),
  );

  const availability = availabilityQuery.data;
  const startDate = useMemo(() => parseDateAndTime(startDateKey, startTime), [startDateKey, startTime]);
  const endDate = useMemo(() => parseDateAndTime(endDateKey, endTime), [endDateKey, endTime]);
  const todayKey = useMemo(() => toLocalDateKey(new Date(nowMs)), [nowMs]);

  const isInvalidWindow = useMemo(() => {
    if (!startDate || !endDate) return true;
    if (endDate.getTime() <= startDate.getTime()) return true;
    if (endDate.getTime() <= nowMs) return true;
    return false;
  }, [startDate, endDate, nowMs]);

  const candidateWindow = useMemo(() => {
    if (isInvalidWindow || !startDate || !endDate) return undefined;
    return {
      plannedStartAt: startDate.toISOString(),
      plannedEndAt: endDate.toISOString(),
    };
  }, [isInvalidWindow, startDate, endDate]);

  const candidatesQuery = useReassignCandidates(
    inspection?.id ?? null,
    mode === 'crew' && Boolean(inspection?.id) && Boolean(candidateWindow),
    candidateWindow,
  );

  const activeDayKey = useMemo(() => {
    if (focusedDateKey === startDateKey || focusedDateKey === endDateKey) {
      return focusedDateKey;
    }
    return startDateKey;
  }, [focusedDateKey, startDateKey, endDateKey]);

  const durationMinutes = useMemo(() => {
    if (startDate && endDate && endDate.getTime() > startDate.getTime()) {
      return Math.max(30, Math.round((endDate.getTime() - startDate.getTime()) / 60_000));
    }
    return 120;
  }, [startDate, endDate]);

  const assignedInspector = useMemo(() => {
    const matched = availability?.inspectors?.find((item) => item.current);
    if (matched) return matched;
    if (inspection?.inspectorId) {
      return {
        inspectorId: inspection.inspectorId,
        fullName: inspection.inspectorName ?? null,
        avatarUrl: inspection.inspectorAvatarUrl ?? null,
        current: true,
        pilotLicenseExpiresAt: null,
        busySlots: [] as ScheduleBusySlot[],
      };
    }
    return null;
  }, [availability?.inspectors, inspection]);

  const assignedEffectiveSlots = useMemo(() => {
    if (!selectedPair) {
      return mergeDistinctSlots(
        assignedInspector?.busySlots ?? [],
        availability?.currentDroneBusySlots ?? [],
      );
    }
    const allSlots = availability?.inspectors.flatMap((item) => item.busySlots) ?? [];
    const inspSlots =
      availability?.inspectors.find((item) => item.inspectorId === selectedPair.inspectorId)
        ?.busySlots ?? [];
    const droneSlots = selectedPair.droneId
      ? allSlots.filter((slot) => slot.droneId === selectedPair.droneId)
      : [];
    return mergeDistinctSlots(inspSlots, droneSlots);
  }, [selectedPair, assignedInspector, availability]);

  const activeDaySlots = useMemo(
    () => getSlotsOnDay(assignedEffectiveSlots, activeDayKey),
    [assignedEffectiveSlots, activeDayKey],
  );

  const assignedConflicts = useMemo(() => {
    if (!startDate || !endDate || endDate.getTime() <= startDate.getTime()) return [];
    const sMs = startDate.getTime();
    const eMs = endDate.getTime();
    return assignedEffectiveSlots.filter((slot) =>
      slotsOverlap(sMs, eMs, new Date(slot.startAt).getTime(), new Date(slot.endAt).getTime()),
    );
  }, [assignedEffectiveSlots, startDate, endDate]);

  const hasWindowChanged = useMemo(() => {
    if (!inspection?.plannedStartAt || !inspection?.plannedEndAt || !startDate || !endDate) {
      return false;
    }
    return (
      startDate.getTime() !== new Date(inspection.plannedStartAt).getTime() ||
      endDate.getTime() !== new Date(inspection.plannedEndAt).getTime()
    );
  }, [inspection?.plannedStartAt, inspection?.plannedEndAt, startDate, endDate]);

  const canBypassConflict = Boolean(inspection?.reassignmentRequired) && !selectedPair;
  const saveBlockedByConflict = !canBypassConflict && assignedConflicts.length > 0;
  const saveBlockedForDecline =
    Boolean(inspection?.reassignmentRequired) &&
    !selectedPair &&
    (!hasWindowChanged || assignedConflicts.length > 0);
  const calendarDays = useMemo(() => buildCalendarDays(visibleMonth), [visibleMonth]);

  const isMultiDay = Boolean(startDateKey && endDateKey && endDateKey > startDateKey);

  // 1-click Start date, 1-click End date directly on the calendar
  const handleCalendarDayClick = (day: Date) => {
    const key = toLocalDateKey(day);

    if (datePickPhase === 'START' || key < startDateKey) {
      setStartDateKey(key);
      setEndDateKey(key);
      setFocusedDateKey(key);
      setHourPickPhase('START');
      if (endTime <= startTime) {
        const base = parseDateAndTime(key, startTime);
        if (base) {
          const shifted = new Date(base.getTime() + 120 * 60_000);
          setEndDateKey(toLocalDateKey(shifted));
          setEndTime(toLocalTimeValue(shifted));
        }
      }
      setDatePickPhase('END');
    } else {
      setEndDateKey(key);
      if (key === startDateKey && endTime <= startTime) {
        const base = parseDateAndTime(key, startTime);
        if (base) {
          const shifted = new Date(base.getTime() + 120 * 60_000);
          setEndDateKey(toLocalDateKey(shifted));
          setEndTime(toLocalTimeValue(shifted));
        }
      }
      // If Start hour was already picked on Day A, jump straight to End day for End hour;
      // otherwise focus Start day first so the next 2 hour clicks set Start -> End.
      if (key > startDateKey) {
        setFocusedDateKey(hourPickPhase === 'END' ? key : startDateKey);
      } else {
        setFocusedDateKey(key);
      }
      setDatePickPhase('START');
    }

    if (
      day.getMonth() !== visibleMonth.getMonth() ||
      day.getFullYear() !== visibleMonth.getFullYear()
    ) {
      setVisibleMonth(new Date(day.getFullYear(), day.getMonth(), 1));
    }
  };

  // 1-click exact hour selection (no intra-day range drag): sets Start time or End time directly
  const editingEndHour = isMultiDay ? activeDayKey === endDateKey : hourPickPhase === 'END';

  const handleHourBlockClick = (hour: number) => {
    const timeValue = `${pad2(hour)}:00`;

    if (isMultiDay) {
      if (activeDayKey === endDateKey) {
        setEndTime(timeValue);
        setFocusedDateKey(endDateKey);
        setHourPickPhase('END');
      } else {
        setStartTime(timeValue);
        setFocusedDateKey(endDateKey);
        setHourPickPhase('END');
      }
      return;
    }

    if (hourPickPhase === 'START') {
      setStartTime(timeValue);
      if (!endTime || timeValue >= endTime) {
        const base = parseDateAndTime(startDateKey, timeValue);
        if (base) {
          const shifted = new Date(base.getTime() + 120 * 60_000);
          setEndDateKey(toLocalDateKey(shifted));
          setEndTime(toLocalTimeValue(shifted));
        }
      }
      setHourPickPhase('END');
    } else {
      setEndTime(timeValue);
    }
  };

  const handleEndDateInput = (nextKey: string) => {
    setEndDateKey(nextKey);
    if (!nextKey) return;
    if (!startDateKey || nextKey >= startDateKey) {
      setFocusedDateKey(nextKey);
      setHourPickPhase('END');
    }
    const parsed = parseDateAndTime(nextKey, endTime);
    if (parsed) {
      setVisibleMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  };

  const handleStartDateInput = (nextKey: string) => {
    setStartDateKey(nextKey);
    setFocusedDateKey(nextKey);
    if (!nextKey) return;
    if (!endDateKey || endDateKey < nextKey) {
      setEndDateKey(nextKey);
    }
    const parsed = parseDateAndTime(nextKey, startTime);
    if (parsed) {
      setVisibleMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  };

  const handleStartTimeInput = (nextTime: string) => {
    setStartTime(nextTime);
    if (!startDateKey || !nextTime) return;
    const nextStart = parseDateAndTime(startDateKey, nextTime);
    if (!nextStart) return;
    if (startDateKey === endDateKey && (!endTime || nextTime >= endTime)) {
      const shifted = new Date(nextStart.getTime() + durationMinutes * 60_000);
      setEndDateKey(toLocalDateKey(shifted));
      setEndTime(toLocalTimeValue(shifted));
    }
  };

  const activeDayDate = useMemo(() => {
    const [y, m, d] = activeDayKey.split('-').map(Number);
    return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  }, [activeDayKey]);

  const conflictSummary = (slots: ScheduleBusySlot[]) =>
    slots
      .slice(0, 2)
      .map(
        (slot) =>
          `${formatSlotRange(slot, activeDayKey)}${slot.assetName ? ` · ${slot.assetName}` : ''}`,
      )
      .join(', ');

  const activeCrewName = selectedPair
    ? selectedPair.inspectorName
    : (assignedInspector?.fullName?.trim() || assignedInspector?.inspectorId.slice(0, 8) || '');
  const activeInspectorAvatarUrl = selectedPair
    ? selectedPair.inspectorAvatarUrl
    : (assignedInspector?.avatarUrl ?? inspection?.inspectorAvatarUrl ?? null);
  const activeDroneId = selectedPair
    ? selectedPair.droneId
    : (availability?.currentDroneId ?? inspection?.droneId ?? null);
  const activeDroneLabel = selectedPair
    ? [selectedPair.droneModel, selectedPair.droneSerialNumber].filter(Boolean).join(' · ')
    : (availability?.currentDroneLabel ??
      ([inspection?.droneModel, inspection?.droneSerialNumber].filter(Boolean).join(' · ') || ''));
  const windowSummary =
    startDate && endDate && endDate.getTime() > startDate.getTime()
      ? `${formatDateTime(startDate)} – ${formatDateTime(endDate)}`
      : undefined;
  const declinedNotice =
    !selectedPair && inspection?.reassignmentRequired ? (
      <Alert severity="warning" sx={{ py: 0.5, borderRadius: '8px' }}>
        {inspection.declineReason
          ? `${t('Assigned inspector declined')}: ${inspection.declineReason}`
          : t('Assigned inspector declined')}
      </Alert>
    ) : null;

  const previewInspection: InspectionDetail | null = useMemo(() => {
    if (!inspection) return null;
    if (selectedPair) {
      return {
        ...inspection,
        inspectorId: selectedPair.inspectorId,
        inspectorName: selectedPair.inspectorName,
        inspectorAvatarUrl: selectedPair.inspectorAvatarUrl,
        droneId: selectedPair.droneId,
        droneModel: selectedPair.droneModel,
        droneSerialNumber: selectedPair.droneSerialNumber,
      };
    }
    return {
      ...inspection,
      inspectorAvatarUrl: activeInspectorAvatarUrl,
      droneId: activeDroneId,
    };
  }, [inspection, selectedPair, activeInspectorAvatarUrl, activeDroneId]);

  const crewTriggerRow = (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
      {activeCrewName && (
        <ButtonBase
          type="button"
          onClick={() => setDetailModal('inspector')}
          title={t('View details')}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            borderRadius: '6px',
            px: 0.5,
            py: 0.25,
            ml: -0.5,
            '&:hover': { bgcolor: 'action.selected' },
            '&:hover .dispatch-crew-label': { color: 'primary.main', textDecoration: 'underline' },
          }}
        >
          <Avatar
            src={activeInspectorAvatarUrl ?? undefined}
            alt={activeCrewName}
            sx={{ width: 26, height: 26, fontSize: '0.72rem', fontWeight: 700, flexShrink: 0 }}
          >
            {activeCrewName.slice(0, 1).toUpperCase()}
          </Avatar>
          <Typography
            className="dispatch-crew-label"
            variant="body2"
            noWrap
            sx={{ fontWeight: 600, color: 'text.primary' }}
          >
            {activeCrewName}
          </Typography>
        </ButtonBase>
      )}
      {activeDroneLabel && (
        <ButtonBase
          type="button"
          onClick={() => setDetailModal('drone')}
          title={t('View details')}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            borderRadius: '6px',
            px: 0.5,
            py: 0.25,
            '&:hover': { bgcolor: 'action.selected' },
            '&:hover .dispatch-crew-label': { color: 'primary.main', textDecoration: 'underline' },
          }}
        >
          <Box
            sx={{
              width: 26,
              height: 26,
              borderRadius: '6px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {activeDroneId ? (
              <AuthenticatedImage
                src={`/drone-registration-applications/drones/${activeDroneId}/image?index=0`}
                alt={activeDroneLabel}
                maxHeight={26}
                sx={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                  borderRadius: 0,
                }}
                fallback={<FlightTakeoffRounded sx={{ fontSize: 14, color: 'text.secondary' }} />}
              />
            ) : (
              <FlightTakeoffRounded sx={{ fontSize: 14, color: 'text.secondary' }} />
            )}
          </Box>
          <Typography
            className="dispatch-crew-label"
            variant="body2"
            noWrap
            sx={{ fontWeight: 500, color: 'text.secondary' }}
          >
            {activeDroneLabel}
          </Typography>
        </ButtonBase>
      )}
    </Stack>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!startDate || !endDate || isInvalidWindow || saveBlockedByConflict || saveBlockedForDecline) {
          return;
        }
        updateDispatchMutation.mutate(
          {
            plannedStartAt: startDate.toISOString(),
            plannedEndAt: endDate.toISOString(),
            ...(selectedPair
              ? {
                  inspectorId: selectedPair.inspectorId,
                  droneId: selectedPair.droneId,
                }
              : {}),
          },
          { onSuccess: onClose },
        );
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 3,
          pt: 2,
          pb: 1.5,
        }}
      >
        <DialogTitle sx={{ p: 0, fontWeight: 700 }}>{t('Reschedule & Reassign')}</DialogTitle>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          {(availabilityQuery.isLoading || (mode === 'crew' && candidatesQuery.isLoading)) && (
            <CircularProgress size={16} />
          )}
          <IconButton
            size="small"
            aria-label={t('Close')}
            onClick={onClose}
            sx={{ color: 'text.secondary' }}
          >
            <CloseRounded fontSize="small" />
          </IconButton>
        </Stack>
      </Box>

      <DialogContent dividers sx={{ pt: 2, pb: 2 }}>
        <Stack spacing={2}>
          {mode === 'schedule' ? (
            <>
              {/* Assigned / selected crew & drone summary + Change trigger */}
              <Stack
                direction="row"
                sx={{
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1,
                  px: 1.5,
                  py: 0.9,
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'action.hover',
                }}
              >
                {crewTriggerRow}
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                  {selectedPair && (
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setSelectedPair(null)}
                      sx={{ textTransform: 'none', fontWeight: 600, minWidth: 0, px: 1 }}
                    >
                      {t('Reset')}
                    </Button>
                  )}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setMode('crew')}
                    sx={{
                      textTransform: 'none',
                      fontWeight: 600,
                      borderRadius: '6px',
                      borderColor: 'divider',
                      color: 'text.primary',
                    }}
                  >
                    {t('Change crew')}
                  </Button>
                </Stack>
              </Stack>

              {declinedNotice}

              {/* 2-column visual picker */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '298px 1fr' },
              gap: 2,
              alignItems: 'start',
            }}
          >
            {/* Left: 1-click Start / 1-click End Month Calendar */}
            <Box
              sx={{
                p: 1.5,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '10px',
                bgcolor: 'background.paper',
              }}
            >
              <Stack
                direction="row"
                sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}
              >
                <IconButton
                  size="small"
                  aria-label={t('Previous month')}
                  onClick={() =>
                    setVisibleMonth(
                      new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1),
                    )
                  }
                >
                  <ChevronLeftRounded fontSize="small" />
                </IconButton>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {formatDate(visibleMonth, { month: 'long', year: 'numeric' })}
                </Typography>
                <IconButton
                  size="small"
                  aria-label={t('Next month')}
                  onClick={() =>
                    setVisibleMonth(
                      new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1),
                    )
                  }
                >
                  <ChevronRightRounded fontSize="small" />
                </IconButton>
              </Stack>

              {/* Click phase segmented toggle (1-click Start -> 1-click End) */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 0.5,
                  p: 0.375,
                  mb: 1,
                  borderRadius: '8px',
                  bgcolor: 'action.hover',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <ButtonBase
                  type="button"
                  onClick={() => {
                    setDatePickPhase('START');
                    if (startDateKey) {
                      setFocusedDateKey(startDateKey);
                      setHourPickPhase('START');
                      const d = parseDateAndTime(startDateKey, '00:00');
                      if (d) setVisibleMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                    }
                  }}
                  sx={{
                    height: 26,
                    px: 1,
                    borderRadius: '6px',
                    fontSize: '0.73rem',
                    fontWeight: datePickPhase === 'START' ? 700 : 500,
                    bgcolor: datePickPhase === 'START' ? 'background.paper' : 'transparent',
                    color: datePickPhase === 'START' ? 'primary.main' : 'text.secondary',
                    boxShadow:
                      datePickPhase === 'START' ? '0 1px 2px rgba(16, 24, 40, 0.08)' : 'none',
                    transition: 'background-color 140ms ease, color 140ms ease',
                  }}
                >
                  {`${t('Start')}: ${startDateKey ? formatDate(parseDateAndTime(startDateKey, '00:00')!, { month: 'short', day: 'numeric' }) : '—'}`}
                </ButtonBase>
                <ButtonBase
                  type="button"
                  onClick={() => {
                    setDatePickPhase('END');
                    if (endDateKey) {
                      setFocusedDateKey(endDateKey);
                      setHourPickPhase('END');
                      const d = parseDateAndTime(endDateKey, '00:00');
                      if (d) setVisibleMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                    }
                  }}
                  sx={{
                    height: 26,
                    px: 1,
                    borderRadius: '6px',
                    fontSize: '0.73rem',
                    fontWeight: datePickPhase === 'END' ? 700 : 500,
                    bgcolor: datePickPhase === 'END' ? 'background.paper' : 'transparent',
                    color: datePickPhase === 'END' ? 'primary.main' : 'text.secondary',
                    boxShadow:
                      datePickPhase === 'END' ? '0 1px 2px rgba(16, 24, 40, 0.08)' : 'none',
                    transition: 'background-color 140ms ease, color 140ms ease',
                  }}
                >
                  {`${t('End')}: ${endDateKey ? formatDate(parseDateAndTime(endDateKey, '00:00')!, { month: 'short', day: 'numeric' }) : '—'}`}
                </ButtonBase>
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: 0.25,
                  mb: 0.5,
                  textAlign: 'center',
                }}
              >
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((wd, idx) => (
                  <Typography
                    key={idx}
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontWeight: 600, fontSize: '0.7rem' }}
                  >
                    {wd}
                  </Typography>
                ))}
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.35 }}>
                {calendarDays.map((day) => {
                  const key = toLocalDateKey(day);
                  const inMonth = day.getMonth() === visibleMonth.getMonth();
                  const isPast = key < todayKey;
                  const isRangeEndPoint = key === startDateKey || key === endDateKey;
                  const isInRange =
                    Boolean(startDateKey && endDateKey) &&
                    key > startDateKey &&
                    key < endDateKey;
                  const daySlots = getSlotsOnDay(assignedEffectiveSlots, key);
                  const overlapsSelected = Boolean(
                    startDate &&
                      endDate &&
                      endDate.getTime() > startDate.getTime() &&
                      daySlots.some((slot) =>
                        slotsOverlap(
                          startDate.getTime(),
                          endDate.getTime(),
                          new Date(slot.startAt).getTime(),
                          new Date(slot.endAt).getTime(),
                        ),
                      ),
                  );
                  const dotColor = isPast
                    ? 'transparent'
                    : overlapsSelected
                      ? '#EF4444'
                      : daySlots.length > 0
                        ? '#D97706'
                        : '#22C55E';
                  const tooltipTitle =
                    daySlots.length > 0
                      ? daySlots
                          .slice(0, 3)
                          .map(
                            (slot) =>
                              `${formatSlotRange(slot, key)}${slot.assetName ? ` · ${slot.assetName}` : ''}`,
                          )
                          .join('\n')
                      : '';

                  const dayBtn = (
                    <Button
                      key={key}
                      size="small"
                      disabled={isPast}
                      aria-label={key}
                      onClick={() => handleCalendarDayClick(day)}
                      sx={{
                        width: '100%',
                        minWidth: 0,
                        height: 36,
                        p: 0,
                        borderRadius: isInRange ? '5px' : '8px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.25,
                        fontSize: '0.8rem',
                        fontWeight: isRangeEndPoint ? 700 : 500,
                        fontVariantNumeric: 'tabular-nums',
                        opacity: inMonth ? 1 : 0.4,
                        bgcolor: isRangeEndPoint
                          ? overlapsSelected
                            ? 'rgba(239, 68, 68, 0.10)'
                            : SOFT_ACCENT.bg
                          : overlapsSelected
                            ? 'rgba(239, 68, 68, 0.10)'
                            : isInRange
                              ? SOFT_ACCENT.bgSubtle
                              : 'transparent',
                        color: isRangeEndPoint
                          ? overlapsSelected
                            ? 'error.main'
                            : 'primary.main'
                          : 'text.primary',
                        border: isRangeEndPoint
                          ? '1.5px solid'
                          : key === todayKey
                            ? '1px dashed'
                            : 'none',
                        borderColor: isRangeEndPoint
                          ? overlapsSelected
                            ? 'error.main'
                            : SOFT_ACCENT.border
                          : SOFT_ACCENT.borderSubtle,
                        '&:hover': {
                          bgcolor: isRangeEndPoint
                            ? overlapsSelected
                              ? 'rgba(239, 68, 68, 0.16)'
                              : SOFT_ACCENT.bgHover
                            : 'action.hover',
                        },
                      }}
                    >
                      <span>{day.getDate()}</span>
                      <Box
                        component="span"
                        sx={{
                          width: 5,
                          height: 5,
                          borderRadius: '50%',
                          bgcolor: dotColor,
                        }}
                      />
                    </Button>
                  );

                  return tooltipTitle ? (
                    <Tooltip key={key} title={<span style={{ whiteSpace: 'pre-line' }}>{tooltipTitle}</span>}>
                      <Box component="span" sx={{ display: 'block', width: '100%', minWidth: 0 }}>
                        {dayBtn}
                      </Box>
                    </Tooltip>
                  ) : (
                    dayBtn
                  );
                })}
              </Box>

              <Stack
                direction="row"
                spacing={1.5}
                sx={{ mt: 1.25, pt: 1, borderTop: '1px solid', borderColor: 'divider', justifyContent: 'center' }}
              >
                {[
                  { color: '#16A34A', label: t('Free') },
                  { color: '#D97706', label: t('Busy slots') },
                  { color: '#EF4444', label: t('Conflict') },
                ].map((item) => (
                  <Stack key={item.label} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: item.color }} />
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                      {item.label}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            </Box>

            {/* Right: Visual Hour Grid + Busy summary + Arbitrary Date & Time inputs */}
            <Stack spacing={1.5}>
              <Stack
                direction="row"
                sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {formatDate(activeDayDate, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </Typography>
                <Box
                  sx={{
                    display: 'inline-grid',
                    gridTemplateColumns: 'auto auto',
                    gap: 0.375,
                    p: 0.375,
                    borderRadius: '8px',
                    bgcolor: 'action.hover',
                    border: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <ButtonBase
                    type="button"
                    onClick={() => {
                      setFocusedDateKey(startDateKey);
                      setHourPickPhase('START');
                    }}
                    sx={{
                      height: 24,
                      px: 1.1,
                      borderRadius: '6px',
                      fontSize: '0.73rem',
                      fontWeight: !editingEndHour ? 700 : 500,
                      fontVariantNumeric: 'tabular-nums',
                      bgcolor: !editingEndHour ? 'background.paper' : 'transparent',
                      color: !editingEndHour ? 'primary.main' : 'text.secondary',
                      boxShadow: !editingEndHour ? '0 1px 2px rgba(16, 24, 40, 0.08)' : 'none',
                      transition: 'background-color 140ms ease, color 140ms ease',
                    }}
                  >
                    {`${t('Start')} · ${startTime || '—'}`}
                  </ButtonBase>
                  <ButtonBase
                    type="button"
                    onClick={() => {
                      setFocusedDateKey(endDateKey || startDateKey);
                      setHourPickPhase('END');
                    }}
                    sx={{
                      height: 24,
                      px: 1.1,
                      borderRadius: '6px',
                      fontSize: '0.73rem',
                      fontWeight: editingEndHour ? 700 : 500,
                      fontVariantNumeric: 'tabular-nums',
                      bgcolor: editingEndHour ? 'background.paper' : 'transparent',
                      color: editingEndHour ? 'primary.main' : 'text.secondary',
                      boxShadow: editingEndHour ? '0 1px 2px rgba(16, 24, 40, 0.08)' : 'none',
                      transition: 'background-color 140ms ease, color 140ms ease',
                    }}
                  >
                    {`${t('End')} · ${endTime || '—'}`}
                  </ButtonBase>
                </Box>
              </Stack>

              {/* Interactive 16-hour visual point selector (06:00 - 21:00): 1 click = exact Start or End hour */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  gap: 0.75,
                }}
              >
                {HOUR_BLOCKS.map((hour) => {
                  const [y, m, d] = activeDayKey.split('-').map(Number);
                  const blockStart = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, hour, 0, 0, 0).getTime();
                  const blockEnd = blockStart + 3600_000;
                  const isPastHour = blockEnd <= nowMs;
                  const blockBusySlots = activeDaySlots.filter((slot) =>
                    slotsOverlap(
                      blockStart,
                      blockEnd,
                      new Date(slot.startAt).getTime(),
                      new Date(slot.endAt).getTime(),
                    ),
                  );
                  const isBusy = blockBusySlots.length > 0;
                  const startHourNum = startTime ? Number(startTime.split(':')[0]) : -1;
                  const endHourNum = endTime ? Number(endTime.split(':')[0]) : -1;
                  const isStartPoint = activeDayKey === startDateKey && hour === startHourNum;
                  const isEndPoint = activeDayKey === endDateKey && hour === endHourNum;
                  const isSelected = editingEndHour ? isEndPoint : isStartPoint;
                  const isSecondaryPoint = !isMultiDay && !isSelected && (isStartPoint || isEndPoint);
                  const isConflict =
                    isBusy &&
                    Boolean(
                      startDate &&
                        endDate &&
                        endDate.getTime() > startDate.getTime() &&
                        slotsOverlap(startDate.getTime(), endDate.getTime(), blockStart, blockEnd),
                    );
                  const label = `${pad2(hour)}:00`;
                  const tooltip = isBusy
                    ? blockBusySlots
                        .map(
                          (slot) =>
                            `${formatSlotRange(slot, activeDayKey)}${slot.assetName ? ` · ${slot.assetName}` : ''}`,
                        )
                        .join('\n')
                    : '';

                  const btn = (
                    <Button
                      key={hour}
                      size="small"
                      disabled={isPastHour}
                      aria-label={label}
                      onClick={() => handleHourBlockClick(hour)}
                      sx={{
                        position: 'relative',
                        width: '100%',
                        minWidth: 0,
                        height: 34,
                        px: 0.75,
                        borderRadius: '7px',
                        fontSize: '0.78rem',
                        fontWeight: isSelected || isSecondaryPoint ? 700 : 500,
                        fontVariantNumeric: 'tabular-nums',
                        border: isSelected || isConflict ? '1.5px solid' : '1px solid',
                        borderColor: isConflict
                          ? 'error.main'
                          : isSelected
                            ? SOFT_ACCENT.border
                            : isSecondaryPoint
                              ? SOFT_ACCENT.borderSubtle
                              : isBusy
                                ? 'rgba(217, 119, 6, 0.34)'
                                : 'divider',
                        bgcolor: isConflict
                          ? 'rgba(239, 68, 68, 0.10)'
                          : isSelected
                            ? SOFT_ACCENT.bg
                            : isSecondaryPoint
                              ? SOFT_ACCENT.bgSubtle
                              : isBusy
                                ? 'rgba(217, 119, 6, 0.06)'
                                : 'background.paper',
                        color: isConflict
                          ? 'error.main'
                          : isSelected || isSecondaryPoint
                            ? 'primary.main'
                            : isBusy
                              ? '#92400E'
                              : 'text.primary',
                        '&:hover': {
                          bgcolor: isConflict
                            ? 'rgba(239, 68, 68, 0.15)'
                            : isSelected
                              ? SOFT_ACCENT.bgHover
                              : 'action.hover',
                        },
                      }}
                    >
                      {label}
                      {isBusy && (
                        <Box
                          component="span"
                          aria-hidden="true"
                          sx={{
                            position: 'absolute',
                            top: 5,
                            right: 5,
                            width: 5,
                            height: 5,
                            borderRadius: '50%',
                            bgcolor: isConflict ? '#EF4444' : '#D97706',
                          }}
                        />
                      )}
                    </Button>
                  );

                  return tooltip ? (
                    <Tooltip key={hour} title={<span style={{ whiteSpace: 'pre-line' }}>{tooltip}</span>}>
                      <Box component="span" sx={{ display: 'block', width: '100%', minWidth: 0 }}>
                        {btn}
                      </Box>
                    </Tooltip>
                  ) : (
                    btn
                  );
                })}
              </Box>

              {/* Busy slots on active day: compact 2-column summary list */}
              {activeDaySlots.length > 0 && (
                <Box
                  sx={{
                    px: 1.25,
                    py: 0.9,
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'action.hover',
                  }}
                >
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', fontWeight: 600, mb: 0.5 }}
                  >
                    {`${t('Busy slots')} (${activeDaySlots.length})`}
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns:
                        activeDaySlots.length > 1
                          ? { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }
                          : '1fr',
                      columnGap: 1.5,
                      rowGap: 0.4,
                      maxHeight: 82,
                      overflowY: 'auto',
                    }}
                  >
                    {activeDaySlots.map((slot, idx) => {
                      const slotConflicting = Boolean(
                        startDate &&
                          endDate &&
                          endDate.getTime() > startDate.getTime() &&
                          slotsOverlap(
                            startDate.getTime(),
                            endDate.getTime(),
                            new Date(slot.startAt).getTime(),
                            new Date(slot.endAt).getTime(),
                          ),
                      );
                      const text = `${formatSlotRange(slot, activeDayKey)}${slot.assetName ? ` · ${slot.assetName}` : ''}`;
                      return (
                        <Tooltip key={`${slot.startAt}-${idx}`} title={text}>
                          <Stack
                            direction="row"
                            spacing={0.65}
                            sx={{ alignItems: 'center', minWidth: 0 }}
                          >
                            <Box
                              component="span"
                              sx={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                flexShrink: 0,
                                bgcolor: slotConflicting ? '#EF4444' : '#D97706',
                              }}
                            />
                            <Typography
                              variant="caption"
                              noWrap
                              sx={{
                                fontSize: '0.73rem',
                                fontVariantNumeric: 'tabular-nums',
                                fontWeight: slotConflicting ? 600 : 500,
                                color: slotConflicting ? 'error.main' : 'text.primary',
                              }}
                            >
                              {text}
                            </Typography>
                          </Stack>
                        </Tooltip>
                      );
                    })}
                  </Box>
                </Box>
              )}

              {/* Free arbitrary date + exact time inputs (supports any hour/minute 00:00–23:59) */}
              <Stack spacing={1}>
                <Stack direction="row" spacing={1}>
                  <TextField
                    fullWidth
                    size="small"
                    label={t('Start date')}
                    type="date"
                    value={startDateKey}
                    onChange={(e) => handleStartDateInput(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ '& .MuiInputBase-input': { fontVariantNumeric: 'tabular-nums' } }}
                  />
                  <TextField
                    fullWidth
                    size="small"
                    label={t('Start time')}
                    type="time"
                    value={startTime}
                    onChange={(e) => handleStartTimeInput(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ '& .MuiInputBase-input': { fontVariantNumeric: 'tabular-nums' } }}
                  />
                </Stack>
                <Stack direction="row" spacing={1}>
                  <TextField
                    fullWidth
                    size="small"
                    label={t('End date')}
                    type="date"
                    value={endDateKey}
                    onChange={(e) => handleEndDateInput(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ '& .MuiInputBase-input': { fontVariantNumeric: 'tabular-nums' } }}
                  />
                  <TextField
                    fullWidth
                    size="small"
                    label={t('End time')}
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ '& .MuiInputBase-input': { fontVariantNumeric: 'tabular-nums' } }}
                  />
                </Stack>
              </Stack>

              <MutationProblemAlert
                error={updateDispatchMutation.error}
                isError={updateDispatchMutation.isError}
                fallbackMessage={t('Could not update schedule or assignment.')}
              />
            </Stack>
          </Box>
            </>
          ) : (
            <Stack spacing={1.5}>
              {/* Window summary bar + Back to schedule toggle */}
              <Stack
                direction="row"
                sx={{
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1,
                  px: 1.5,
                  py: 0.9,
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'action.hover',
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                  {windowSummary ?? t('Select a future schedule')}
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => setMode('schedule')}
                  sx={{
                    textTransform: 'none',
                    fontWeight: 600,
                    borderRadius: '6px',
                    borderColor: 'divider',
                    color: 'text.primary',
                  }}
                >
                  {t('Edit schedule')}
                </Button>
              </Stack>

              {selectedPair && (
                <Stack
                  direction="row"
                  sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 1,
                    px: 1.5,
                    py: 0.85,
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: SOFT_ACCENT.border,
                    bgcolor: SOFT_ACCENT.bg,
                  }}
                >
                  {crewTriggerRow}
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => setSelectedPair(null)}
                    sx={{ textTransform: 'none', fontWeight: 600, minWidth: 0, px: 1 }}
                  >
                    {t('Keep current')}
                  </Button>
                </Stack>
              )}

              {declinedNotice}

              {candidatesQuery.isError ? (
                <MutationProblemAlert
                  error={candidatesQuery.error}
                  isError={candidatesQuery.isError}
                  fallbackMessage={t('Could not evaluate partner candidates for reassignment.')}
                />
              ) : (
                <PartnerCandidateResults
                  embedded
                  candidates={candidatesQuery.data ?? null}
                  loading={candidatesQuery.isLoading}
                  selectedInspectorId={selectedPair?.inspectorId ?? ''}
                  selectedDroneId={selectedPair?.droneId ?? ''}
                  onSelectPair={(candidate) => setSelectedPair(candidate)}
                />
              )}

              <MutationProblemAlert
                error={updateDispatchMutation.error}
                isError={updateDispatchMutation.isError}
                fallbackMessage={t('Could not update schedule or assignment.')}
              />
            </Stack>
          )}
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          py: 1.5,
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.25,
        }}
      >
        <Box sx={{ minWidth: 0, flex: '1 1 240px' }}>
          {startDate && endDate && endDate.getTime() <= startDate.getTime() ? (
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
              <ErrorOutlineRounded sx={{ fontSize: 17, color: 'error.main', flexShrink: 0 }} />
              <Typography variant="body2" noWrap sx={{ color: 'error.main', fontWeight: 500 }}>
                {t('Planned end must be after planned start.')}
              </Typography>
            </Stack>
          ) : !isInvalidWindow && assignedConflicts.length > 0 ? (
            <Tooltip title={`${t('Schedule conflict')}: ${conflictSummary(assignedConflicts)}`}>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                <ErrorOutlineRounded
                  sx={{
                    fontSize: 17,
                    color: canBypassConflict ? 'warning.main' : 'error.main',
                    flexShrink: 0,
                  }}
                />
                <Typography
                  variant="body2"
                  noWrap
                  sx={{
                    color: canBypassConflict ? 'warning.main' : 'error.main',
                    fontWeight: 500,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {`${t('Schedule conflict')}: ${conflictSummary(assignedConflicts)}`}
                </Typography>
              </Stack>
            </Tooltip>
          ) : !isInvalidWindow ? (
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
              <CheckCircleOutlineRounded
                sx={{ fontSize: 17, color: 'success.main', flexShrink: 0 }}
              />
              <Typography
                variant="body2"
                noWrap
                sx={{ color: 'success.main', fontWeight: 600 }}
              >
                {t('Available')}
              </Typography>
              <Typography
                variant="body2"
                noWrap
                color="text.secondary"
                sx={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {`· ${formatDurationLabel(durationMinutes)}`}
              </Typography>
            </Stack>
          ) : null}
        </Box>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
          {mode === 'crew' ? (
            <Button type="button" onClick={() => setMode('schedule')}>
              {t('Back')}
            </Button>
          ) : (
            <Button type="button" onClick={onClose}>
              {t('Cancel')}
            </Button>
          )}
          <LoadingButton
            type="submit"
            variant="contained"
            loading={updateDispatchMutation.isPending}
            disabled={isInvalidWindow || saveBlockedByConflict || saveBlockedForDecline}
          >
            {selectedPair ? t('Save changes') : t('Save schedule')}
          </LoadingButton>
        </Stack>
      </DialogActions>

      {previewInspection && detailModal && (
        <InspectionContextDialogs
          inspection={previewInspection}
          openModal={detailModal}
          onClose={() => setDetailModal(null)}
          isCustomer={false}
          isReviewerAdmin
          portal="manager"
          droneShortName={activeDroneLabel || previewInspection.droneModel || ''}
          inspectorAvatarUrl={activeInspectorAvatarUrl}
        />
      )}
    </form>
  );
}

export function RescheduleFlightWindowDialog({
  open,
  inspection,
  initialMode = 'schedule',
  onClose,
}: RescheduleFlightWindowDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <RescheduleFlightWindowContent
        inspection={inspection}
        initialMode={initialMode}
        onClose={onClose}
      />
    </Dialog>
  );
}
