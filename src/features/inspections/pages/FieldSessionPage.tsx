import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  IconButton,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import AirRounded from '@mui/icons-material/AirRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import BatteryAlertRounded from '@mui/icons-material/BatteryAlertRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import GpsOffRounded from '@mui/icons-material/GpsOffRounded';
import ReportProblemOutlined from '@mui/icons-material/ReportProblemOutlined';
import UploadFileRounded from '@mui/icons-material/UploadFileRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { QueryState } from '@/shared/ui/QueryState';
import { getSectionPath } from '@/app/permissions/accessPolicy';
import { useAuthStore } from '@/features/auth/store/authStore';
import { getProblemCode } from '@/shared/api/problem';
import { getEffectiveNowMs, subscribeDemoClock } from '@/shared/utils/demoClock';
import {
  useFieldSessionOutcome,
  useFieldSessions,
  useInspection,
  useInspectionEvidence,
  useInspectionFlights,
  useReinspectionVerifications,
  useReportVersions,
  useStartFieldSession,
  useStartPermitNow,
  useUpdatePostFlightChecklist,
  useUploadFlightPermit,
  type UploadFlightPermitInput,
} from '../hooks/useInspections';
import { TargetFlightShotList } from '../components/TargetFlightShotList';
import { SmartDroneHubTelemetryPanel } from '../components/SmartDroneHubTelemetryPanel';
import { FlightPermitPreviewDialog } from '../components/FlightPermitPreviewDialog';
import { FlightPermitVerificationPanel } from '../components/FlightPermitVerificationPanel';
import { StepActionBar } from '../components/StepActionBar';
import {
  isFlightPermitVerified,
  isPermitFromDifferentInspector,
  resolveFlightPermitVerificationStatus,
} from '../utils/workflowStepResolver';
import { FlightOperationsReportView } from '@/features/reports/components/FlightOperationsReportView';
import { hasFlightTelemetry, resolveDisplayFlightNumbers } from '@/features/reports/utils/flightSessionSelection';
import { useChecklistTemplates } from '@/features/assets/hooks/useCatalog';
import {
  fieldSessionApi,
  fieldSessionKeys,
  type ChecklistItemSnapshot,
  type FieldSession,
  type FieldSessionFlight,
} from '../api/fieldSessionApi';
import {
  WeatherSuitabilityCard,
  weatherToPreFlightConditions,
} from '../components/WeatherSuitabilityCard';
import { useInspectionWeatherCheck } from '../hooks/useInspections';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  smartDroneHubApi,
  type SmartDroneHubTelemetry,
} from '../api/smartDroneHubApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  useBlockEarlyInspectionStart,
  usePreFlightValidityHours,
} from '@/features/admin/api/operationsSettingsApi';
import {
  localizeChecklistText,
  localizeInspectionItemLabel,
} from '@/shared/i18n/inspectionItemsI18n';
import { inspectionApi, type ItemEvidenceProgress } from '../api/inspectionApi';
import { resolveCategoryMatch } from '../utils/evidenceCategory';
import {
  downscalePermitImageForUpload,
  extractPdfPermitText,
  extractPermitImageText,
  isFlightPermitParsedComplete,
  parseFlightPermitText,
  type ParsedFlightPermitFields,
} from '../utils/flightPermitOcr';

const NeedHelpManagerDialog = lazy(() =>
  import('../components/NeedHelpManagerDialog').then((m) => ({
    default: m.NeedHelpManagerDialog,
  })),
);

interface ChecklistSpecItem {
  code: string;
  category: string;
  label: string;
  details: string | null;
  referenceThreshold: string | null;
  safetyCritical: boolean;
  required: boolean;
}

const PRE_FLIGHT_CHECKLIST_ITEMS: readonly {
  category: string;
  label: string;
  details: string | null;
  referenceThreshold: string | null;
  safetyCritical: boolean;
  required: boolean;
}[] = [
  {
    category: 'AIRFRAME_POWER',
    label: 'Airframe, propellers & gimbal mounting lock verified',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: true,
  },
  {
    category: 'AIRFRAME_POWER',
    label: 'Flight & controller batteries healthy, balanced & sufficient for mission',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: true,
  },
  {
    category: 'WEATHER_AIRSPACE',
    label: 'Surface wind, gusts & visibility within assigned drone operating limits',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: true,
  },
  {
    category: 'SITE_EMERGENCY',
    label: 'Takeoff/landing pad & safety perimeter clear of obstacles and bystanders',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: true,
  },
  {
    category: 'WEATHER_AIRSPACE',
    label: 'Flight permit ceiling & surrounding obstacle/EMF clearance checked',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: true,
  },
  {
    category: 'NAVIGATION_FAILSAFE',
    label: 'GNSS lock, compass/IMU status & RTH failsafe set above obstacles',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: true,
  },
  {
    category: 'PAYLOAD_COMMS',
    label: 'Payload optics clean, storage sufficient & C2 telemetry link verified',
    details: null,
    referenceThreshold: null,
    safetyCritical: false,
    required: false,
  },
  {
    category: 'SITE_EMERGENCY',
    label: 'Backup emergency landing zone & fire/first-aid kit ready on site',
    details: null,
    referenceThreshold: null,
    safetyCritical: false,
    required: false,
  },
];

const POST_FLIGHT_CHECKLIST_ITEMS: readonly {
  category: string;
  label: string;
  details: string | null;
  referenceThreshold: string | null;
  safetyCritical: boolean;
  required: boolean;
}[] = [
  {
    category: 'POST_FLIGHT_HARDWARE',
    label: 'Aircraft landed cleanly & propulsion/power completely disarmed',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: false,
  },
  {
    category: 'POST_FLIGHT_HARDWARE',
    label: 'Motors, ESCs & batteries checked for abnormal heat or swelling',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: false,
  },
  {
    category: 'POST_FLIGHT_MEDIA',
    label: 'All sortie photos, videos & flight logs verified & backed up',
    details: null,
    referenceThreshold: null,
    safetyCritical: true,
    required: false,
  },
  {
    category: 'POST_FLIGHT_MEDIA',
    label: 'Safety cones removed, equipment packed & site restored',
    details: null,
    referenceThreshold: null,
    safetyCritical: false,
    required: false,
  },
];

const TURNAROUND_CHECKLIST_ITEMS: readonly {
  id: string;
  labelVi: string;
  labelEn: string;
}[] = [
  {
    id: 'battery',
    labelVi: 'Pin mới đã lắp chắc chắn, điện áp và dung lượng sẵn sàng bay',
    labelEn: 'Fresh battery seated, latched, and verified at healthy charge',
  },
  {
    id: 'airframe',
    labelVi: 'Cánh quạt, khung thân và camera/gimbal không nứt gãy hay hư hại',
    labelEn: 'Propellers, airframe, and camera/gimbal free of stress or damage',
  },
  {
    id: 'perimeter',
    labelVi: 'Khu vực cất/hạ cánh và thời tiết hiện tại vẫn thông thoáng, an toàn',
    labelEn: 'Takeoff/landing zone and current weather remain clear of hazards',
  },
];

function parseTimestampMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function requiresTurnaroundForAdditionalFlight(
  session: FieldSession,
  flights: readonly FieldSessionFlight[],
  preFlightValidityHours: number,
  lastTurnaroundAtMs: number | null,
  referenceNowMs: number,
): boolean {
  if (flights.length === 0) return false;
  if (preFlightValidityHours <= 0) return true;
  const candidates = [
    lastTurnaroundAtMs,
    parseTimestampMs(session.startedAt),
    ...flights.map(
      (flight) => parseTimestampMs(flight.startedAt) ?? parseTimestampMs(flight.createdAt),
    ),
  ].filter((value): value is number => value !== null);
  if (candidates.length === 0) return true;
  const lastCheckMs = Math.max(...candidates);
  return referenceNowMs - lastCheckMs >= preFlightValidityHours * 3_600_000;
}

const ABORT_REASON_PRESETS = [
  { label: 'Weather / high wind', icon: AirRounded },
  { label: 'GPS / signal loss', icon: GpsOffRounded },
  { label: 'UAV / battery issue', icon: BatteryAlertRounded },
  { label: 'Site / airspace hazard', icon: WarningAmberRounded },
] as const;

function parseChecklistNote(raw: string | null | undefined): {
  checkedItems: string[];
  skippedItems: string[];
  remark: string | null;
} {
  if (!raw || !raw.trim()) {
    return { checkedItems: [], skippedItems: [], remark: null };
  }
  const trimmed = raw.trim();
  if (!trimmed.includes('[✓]') && !trimmed.includes('[!]')) {
    return { checkedItems: [], skippedItems: [], remark: trimmed };
  }
  let checklistPart = trimmed;
  let remark: string | null = null;
  const separatorIdx = trimmed.lastIndexOf(' — ');
  if (separatorIdx !== -1) {
    checklistPart = trimmed.slice(0, separatorIdx).trim();
    remark = trimmed.slice(separatorIdx + 3).trim() || null;
  }
  const checkedItems: string[] = [];
  const skippedItems: string[] = [];
  for (const part of checklistPart.split(' · ')) {
    const clean = part.trim();
    if (clean.startsWith('[!]')) {
      skippedItems.push(clean.replace(/^\[!\]\s*/, '').trim());
    } else if (clean.startsWith('[✓]')) {
      checkedItems.push(clean.replace(/^\[✓\]\s*/, '').trim());
    }
  }
  return { checkedItems, skippedItems, remark };
}

const OUTCOME_BUILDING_ITEM_PREFIX = /^(?:Inspected|Đã kiểm tra|Skipped|Bỏ qua)\s*:\s*/i;

function buildPostFlightOnlyNote(
  rawOutcomeNotes: string | null | undefined,
  snapshot?: readonly ChecklistItemSnapshot[] | null,
): string {
  const parsed = parseChecklistNote(rawOutcomeNotes);
  if (snapshot && snapshot.length > 0) {
    const items = snapshot.map((entry) => {
      const mark = entry.checked ? '[✓]' : '[!]';
      const label = entry.referenceThreshold
        ? `${entry.label} (${entry.referenceThreshold})`
        : entry.label;
      return `${mark} ${label}`;
    });
    const joined = items.join(' · ');
    return parsed.remark ? `${joined} — ${parsed.remark}` : joined;
  }
  const postChecked = parsed.checkedItems.filter((item) => !OUTCOME_BUILDING_ITEM_PREFIX.test(item));
  const postSkipped = parsed.skippedItems.filter((item) => !OUTCOME_BUILDING_ITEM_PREFIX.test(item));
  const parts = [
    ...postChecked.map((item) => `[✓] ${item}`),
    ...postSkipped.map((item) => `[!] ${item}`),
  ];
  if (parts.length > 0) {
    const joined = parts.join(' · ');
    return parsed.remark ? `${joined} — ${parsed.remark}` : joined;
  }
  return parsed.remark ?? '';
}

function buildBuildingItemsOnlyNote(rawOutcomeNotes: string | null | undefined): string {
  const parsed = parseChecklistNote(rawOutcomeNotes);
  const inspChecked = parsed.checkedItems
    .filter((item) => OUTCOME_BUILDING_ITEM_PREFIX.test(item))
    .map((item) => item.replace(OUTCOME_BUILDING_ITEM_PREFIX, '').trim());
  const inspSkipped = parsed.skippedItems
    .filter((item) => OUTCOME_BUILDING_ITEM_PREFIX.test(item))
    .map((item) => item.replace(OUTCOME_BUILDING_ITEM_PREFIX, '').trim());
  return [
    ...inspChecked.map((item) => `[✓] ${item}`),
    ...inspSkipped.map((item) => `[!] ${item}`),
  ].join(' · ');
}

function CircleSign({ state }: { state: 'checked' | 'unchecked' | 'skipped' }) {
  const isChecked = state === 'checked';
  const isSkipped = state === 'skipped';
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: 20,
        height: 20,
        borderRadius: '50%',
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        border: '1.5px solid',
        borderColor: isChecked ? '#176B52' : isSkipped ? 'warning.main' : 'divider',
        bgcolor: isChecked ? '#176B52' : 'transparent',
        color: isChecked ? '#ffffff' : isSkipped ? 'warning.main' : 'transparent',
        fontSize: '0.75rem',
        fontWeight: 700,
        lineHeight: 1,
        transition: 'all 140ms ease',
      }}
    >
      {isChecked ? '✓' : isSkipped ? '!' : ''}
    </Box>
  );
}

function formatRequiredMediaLabel(
  progress: ItemEvidenceProgress | undefined,
  locale: string,
): string | null {
  if (!progress) return null;
  const minPhotos = Math.max(0, progress.minPhotos ?? 0);
  const minVideos = Math.max(0, progress.minVideos ?? 0);
  if (minPhotos === 0 && minVideos === 0) return null;
  const isVi = locale === 'vi';
  const parts: string[] = [];
  if (minPhotos > 0) {
    parts.push(
      isVi
        ? `${minPhotos} ảnh`
        : `${minPhotos} ${minPhotos === 1 ? 'photo' : 'photos'}`,
    );
  }
  if (minVideos > 0) {
    parts.push(
      isVi
        ? `${minVideos} video`
        : `${minVideos} ${minVideos === 1 ? 'video' : 'videos'}`,
    );
  }
  return `${isVi ? 'Yêu cầu' : 'Required'}: ${parts.join(' · ')}`;
}

function findItemMediaProgress(
  itemLabel: string,
  progressList: ReadonlyArray<ItemEvidenceProgress> | null | undefined,
  inspectionItems: ReadonlyArray<string> | null | undefined,
): ItemEvidenceProgress | undefined {
  if (!progressList || progressList.length === 0) return undefined;
  const targetKey = resolveCategoryMatch(itemLabel, inspectionItems).compareKey;
  return progressList.find(
    (entry) => resolveCategoryMatch(entry.itemLabel, inspectionItems).compareKey === targetKey,
  );
}

function RequiredMediaCaption({ label }: { label: string | null }) {
  if (!label) return null;
  return (
    <Typography
      variant="caption"
      sx={{
        display: 'block',
        mt: 0.25,
        fontSize: '0.75rem',
        fontWeight: 500,
        color: 'text.secondary',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {label}
    </Typography>
  );
}

function ChecklistNoteDisplay({
  title,
  rawNote,
  fallbackItems,
  itemCodePrefix,
  pendingUnchecked,
  getItemSubtitle,
}: {
  title: string;
  rawNote: string;
  fallbackItems?: readonly string[];
  itemCodePrefix?: string;
  pendingUnchecked?: boolean;
  getItemSubtitle?: (itemLabel: string) => string | null;
}) {
  const { locale } = useLocale();
  const parsed = parseChecklistNote(rawNote);
  const hasRecorded = parsed.checkedItems.length > 0 || parsed.skippedItems.length > 0;
  const fallbackList = fallbackItems
    ? fallbackItems.map((item) => localizeChecklistText(item, locale))
    : [];
  const checkedItems = hasRecorded
    ? parsed.checkedItems.map((item) => localizeChecklistText(item, locale))
    : pendingUnchecked
      ? []
      : fallbackList;
  const uncheckedItems = !hasRecorded && pendingUnchecked ? fallbackList : [];
  const skippedItems = parsed.skippedItems.map((item) => localizeChecklistText(item, locale));
  const remark = parsed.remark;
  const totalCount = checkedItems.length + uncheckedItems.length + skippedItems.length;

  if (totalCount === 0) {
    return (
      <Box sx={{ pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {rawNote}
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: '12px',
        bgcolor: 'background.default',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.75 }}
      >
        <Typography variant="subtitle2" sx={{ fontSize: '0.9375rem', fontWeight: 600, color: 'text.primary' }}>
          {title}
        </Typography>
        <Chip
          size="small"
          label={`${checkedItems.length}/${totalCount}`}
          color={checkedItems.length === totalCount ? 'success' : 'default'}
          variant="outlined"
        />
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
          gap: 1.5,
        }}
      >
        {[
          ...checkedItems.map((label, idx) => ({
            key: `ok-${idx}`,
            label,
            state: 'checked' as const,
            borderColor: 'rgba(22, 163, 74, 0.35)',
            codeColor: '#16A34A',
            codeNumber: idx + 1,
          })),
          ...uncheckedItems.map((label, idx) => ({
            key: `pending-${idx}`,
            label,
            state: 'unchecked' as const,
            borderColor: 'divider',
            codeColor: 'text.secondary',
            codeNumber: idx + 1,
          })),
          ...skippedItems.map((label, idx) => ({
            key: `skip-${idx}`,
            label,
            state: 'skipped' as const,
            borderColor: 'warning.main',
            codeColor: 'warning.main',
            codeNumber: checkedItems.length + idx + 1,
          })),
        ].map((entry) => {
          const subtitle = getItemSubtitle?.(entry.label) ?? null;
          return (
            <Box
              key={entry.key}
              sx={{
                minHeight: 68,
                px: 2,
                py: 1.5,
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                border: '1px solid',
                borderColor: entry.borderColor,
                bgcolor: 'background.paper',
              }}
            >
              <CircleSign state={entry.state} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                {itemCodePrefix && (
                  <Typography
                    variant="caption"
                    sx={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: entry.codeColor,
                      mb: 0.25,
                    }}
                  >
                    {`${itemCodePrefix}-${String(entry.codeNumber).padStart(2, '0')}`}
                  </Typography>
                )}
                <Typography variant="body2" sx={{ fontSize: '0.9375rem', fontWeight: 500, lineHeight: 1.4, color: 'text.primary' }}>
                  {entry.label}
                </Typography>
                <RequiredMediaCaption label={subtitle} />
              </Box>
            </Box>
          );
        })}
      </Box>

      {remark && (
        <Box
          sx={{
            mt: 2,
            pt: 1.5,
            borderTop: '1px dashed',
            borderColor: 'divider',
          }}
        >
          <Typography variant="body2" color="text.secondary">
            {remark}
          </Typography>
        </Box>
      )}
    </Box>
  );
}

const MAX_PERMIT_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_PERMIT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const ALLOWED_PERMIT_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'] as const;

function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function validatePermitFileSelection(file: File, t: (text: string) => string): string | null {
  if (file.size <= 0) {
    return t('Selected flight permit file is empty.');
  }
  if (file.size > MAX_PERMIT_FILE_BYTES) {
    return t('Flight permit file exceeds the 25 MB limit.');
  }
  const lower = file.name.toLowerCase();
  const extOk = ALLOWED_PERMIT_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const mimeOk = !file.type || ALLOWED_PERMIT_MIME_TYPES.has(file.type.toLowerCase());
  if (!extOk || !mimeOk) {
    return t('Unsupported permit format. Upload a PDF, PNG, JPG, or WEBP file.');
  }
  return null;
}

export interface FieldSessionPageProps {
  stage?: 'permit' | 'pre-flight' | 'flight' | 'post-flight';
}

/** Record a mission permit file and the Inspector's on-site session. */
export default function FieldSessionPage({ stage }: FieldSessionPageProps = {}) {
  const { locale, formatDate, formatDateTime, t } = useLocale();
  const tr = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const { inspectionId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const roles = useAuthStore((state) => state.roles);
  const isManagerOrAdmin = roles.includes('MANAGER') || roles.includes('ADMIN');
  const inspectionQuery = useInspection(inspectionId);
  const inspection = inspectionQuery.data;
  const sessions = useFieldSessions(inspectionId);
  const showPermitSection = !stage || stage === 'permit';
  const isInspector = roles.includes('INSPECTOR');
  const isReviewerRoute =
    location.pathname.startsWith('/manager/') || location.pathname.startsWith('/admin/');
  const canOperateSession = !isReviewerRoute && (!isManagerOrAdmin || isInspector);
  const flightsQuery = useInspectionFlights(inspectionId);
  const weatherCheckQuery = useInspectionWeatherCheck(
    inspectionId,
    canOperateSession && Boolean(inspectionId),
  );
  const preFlightWeatherConditions = weatherToPreFlightConditions(weatherCheckQuery.data);
  const startSession = useStartFieldSession(inspectionId);
  const startPermitNow = useStartPermitNow(inspectionId);
  const outcome = useFieldSessionOutcome(inspectionId);
  const updatePostFlight = useUpdatePostFlightChecklist(inspectionId);
  const uploadPermit = useUploadFlightPermit(inspectionId);
  const versionsQuery = useReportVersions(
    stage === 'post-flight' || stage === 'flight' ? inspectionId : null,
  );
  const isReinspection = inspection?.inspectionType === 'RE_INSPECTION';
  const verifications = useReinspectionVerifications?.(isReinspection ? inspectionId : '');
  const evidenceQuery = useInspectionEvidence?.(inspectionId);

  const [permitFile, setPermitFile] = useState<File | null>(null);
  const [permitNumberDraft, setPermitNumber] = useState<string | null>(null);
  const [issuingAuthorityDraft, setIssuingAuthority] = useState<string | null>(null);
  const [permitValidFromDraft, setPermitValidFrom] = useState<string | null>(null);
  const [permitValidToDraft, setPermitValidTo] = useState<string | null>(null);
  const [permitFormError, setPermitFormError] = useState<string | null>(null);
  const [permitScanning, setPermitScanning] = useState(false);
  const [permitScanNotice, setPermitScanNotice] = useState<{
    severity: 'success' | 'info';
    message: string;
  } | null>(null);
  const permitScanSeqRef = useRef(0);
  const permitEditedDuringScanRef = useRef(false);
  const [permitPreviewOpen, setPermitPreviewOpen] = useState(false);
  const [replacePermitOpen, setReplacePermitOpen] = useState(false);
  const [pendingPermitPayload, setPendingPermitPayload] = useState<UploadFlightPermitInput | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => getEffectiveNowMs());
  useEffect(() => {
    const syncNow = () => setNowMs(getEffectiveNowMs());
    const timerId = window.setInterval(syncNow, 60_000);
    const unsubscribe = subscribeDemoClock(syncNow);
    return () => {
      window.clearInterval(timerId);
      unsubscribe();
    };
  }, []);
  const preFlightValidityHours = usePreFlightValidityHours();
  const blockEarlyInspectionStart = useBlockEarlyInspectionStart();
  const [preFlightChecked, setPreFlightChecked] = useState<string[]>([]);
  const [turnaroundOpen, setTurnaroundOpen] = useState(false);
  const [turnaroundChecked, setTurnaroundChecked] = useState<string[]>([]);
  const [lastTurnaroundAtMsBySession, setLastTurnaroundAtMsBySession] = useState<
    Record<string, number>
  >({});
  const [unsafeWeatherConfirmed, setUnsafeWeatherConfirmed] = useState(false);
  const [unsafeWeatherReason, setUnsafeWeatherReason] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [additionalSessionMode, setAdditionalSessionMode] = useState(
    () => searchParams.get('newSession') === '1',
  );
  const [selectedFlightId, setSelectedFlightId] = useState<string | null>(null);
  const [historyFlightId, setHistoryFlightId] = useState<string | null>(null);
  const [flightToDelete, setFlightToDelete] = useState<FieldSessionFlight | null>(null);
  const [outcomeTarget, setOutcomeTarget] = useState<{
    session: FieldSession;
    kind: 'abort' | 'complete';
  } | null>(null);
  const [postFlightCheckedState, setPostFlightCheckedState] = useState<{
    key: string | null;
    items: string[];
  }>({ key: null, items: [] });
  const [inspectedAssetItemsCache, setInspectedAssetItemsCache] = useState<string[]>(() => {
    if (!inspectionId) return [];
    try {
      const raw = sessionStorage.getItem(`sdi_inspected_items_${inspectionId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [inspectedAssetItemsDraft, setInspectedAssetItemsDraft] = useState<{
    key: string | null;
    items: string[];
  } | null>(null);
  const [liveTelemetry, setLiveTelemetry] = useState<SmartDroneHubTelemetry | null>(null);
  const [completedFlight, setCompletedFlight] = useState<{ sessionId: string; flightId: string | null } | null>(null);
  const [abortCategory, setAbortCategory] = useState<string | null>(null);
  const [outcomeReasonState, setOutcomeReasonState] = useState<{
    key: string | null;
    value: string;
  }>({ key: null, value: '' });
  const abortReasonInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const assetInspectionItems = isReinspection ? [] : (inspection?.inspectionItems ?? []);
  const getItemMediaRequirementLabel = (itemLabel: string) =>
    formatRequiredMediaLabel(
      findItemMediaProgress(itemLabel, inspection?.itemEvidenceProgress, assetInspectionItems),
      locale,
    );

  const preFlightTemplatesQuery = useChecklistTemplates(
    { type: 'PRE_FLIGHT' },
    startOpen || stage === 'pre-flight',
  );
  const postFlightTemplatesQuery = useChecklistTemplates(
    { type: 'POST_FLIGHT' },
    outcomeTarget?.kind === 'complete' || stage === 'post-flight',
  );

  const rawPreFlightTemplates: readonly {
    category: string;
    label: string;
    details: string | null;
    referenceThreshold: string | null;
    safetyCritical: boolean;
    required: boolean;
  }[] =
    preFlightTemplatesQuery.data && preFlightTemplatesQuery.data.length > 0
      ? preFlightTemplatesQuery.data
          .filter((item) => item.active)
          .map((item) => ({
            category: item.category || 'GENERAL',
            label: locale === 'vi' && item.labelVi ? item.labelVi : item.label,
            details:
              locale === 'vi' && item.detailsVi
                ? item.detailsVi
                : item.details ?? null,
            referenceThreshold: item.referenceThreshold ?? null,
            safetyCritical: Boolean(item.safetyCritical),
            required: item.required ?? true,
          }))
      : PRE_FLIGHT_CHECKLIST_ITEMS;

  const preFlightSpecItems: readonly ChecklistSpecItem[] = rawPreFlightTemplates.map(
    (item, idx) => ({
      code: `PF-${String(idx + 1).padStart(2, '0')}`,
      category: item.category,
      label: item.label,
      details: item.details,
      referenceThreshold: item.referenceThreshold,
      safetyCritical: item.safetyCritical,
      required: item.required,
    }),
  );
  const preFlightItems: readonly string[] = preFlightSpecItems.map((item) => item.label);
  const requiredPreFlightItems = preFlightSpecItems.filter((item) => item.required);
  const optionalPreFlightItems = preFlightSpecItems.filter((item) => !item.required);

  const rawPostFlightTemplates: readonly {
    category: string;
    label: string;
    details: string | null;
    referenceThreshold: string | null;
    safetyCritical: boolean;
    required: boolean;
  }[] =
    postFlightTemplatesQuery.data && postFlightTemplatesQuery.data.length > 0
      ? postFlightTemplatesQuery.data
          .filter((item) => item.active)
          .map((item) => ({
            category: item.category || 'GENERAL',
            label: locale === 'vi' && item.labelVi ? item.labelVi : item.label,
            details:
              locale === 'vi' && item.detailsVi
                ? item.detailsVi
                : item.details ?? null,
            referenceThreshold: item.referenceThreshold ?? null,
            safetyCritical: Boolean(item.safetyCritical),
            required: false,
          }))
      : POST_FLIGHT_CHECKLIST_ITEMS;

  const postFlightSpecItems: readonly ChecklistSpecItem[] = rawPostFlightTemplates.map(
    (item, idx) => ({
      code: `PO-${String(idx + 1).padStart(2, '0')}`,
      category: item.category,
      label: item.label,
      details: item.details,
      referenceThreshold: item.referenceThreshold,
      safetyCritical: item.safetyCritical,
      required: item.required,
    }),
  );
  const postFlightItems: readonly string[] = postFlightSpecItems.map((item) => item.label);
  const requiredPostFlightItems = postFlightSpecItems.filter((item) => item.required);

  const items = sessions.data ?? [];
  const allInspectionFlights =
    flightsQuery.data !== undefined
      ? flightsQuery.data
      : items.flatMap((s) => s.flights ?? []);
  const openSession = items.find(
    (session) => session.status === 'IN_PROGRESS' || session.status === 'PLANNED',
  );
  const openSessionFlights: FieldSessionFlight[] =
    openSession?.flights && openSession.flights.length > 0
      ? openSession.flights
      : openSession
        ? allInspectionFlights.filter((f) => f.fieldSessionId === openSession.id)
        : [];
  const activeSessionFlight =
    openSessionFlights.find((f) => f.id === selectedFlightId) ??
    openSessionFlights.at(-1) ??
    null;
  const pastFlights = items
    .filter((session) => session.status === 'ABORTED' || session.status === 'FIELD_COMPLETED')
    .flatMap((session) => {
      const flights = session.flights?.length
        ? session.flights
        : allInspectionFlights.filter((flight) => flight.fieldSessionId === session.id);
      return [...flights]
        .sort((a, b) => a.flightNumber - b.flightNumber)
        .filter(hasFlightTelemetry)
        .map((flight) => ({ flight, session }));
    });
  const displayNumberByFlightId = resolveDisplayFlightNumbers([
    ...pastFlights.map(({ flight }) => flight),
    ...openSessionFlights,
  ]);
  const recordedFlightCount =
    pastFlights.length + openSessionFlights.filter(hasFlightTelemetry).length;
  const history = pastFlights.find(({ flight }) => flight.id === historyFlightId);

  const refreshFlights = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: fieldSessionKeys.forInspection(inspectionId) }),
    queryClient.invalidateQueries({ queryKey: fieldSessionKeys.flightsForInspection(inspectionId) }),
  ]);
  const createFlight = useMutation({
    mutationFn: (sessionId: string) =>
      fieldSessionApi.createFlight(inspectionId, sessionId, {
        flightDate: toDateTimeLocalValue(new Date(getEffectiveNowMs()).toISOString()).slice(0, 10),
      }),
    onSuccess: (created) => {
      setSelectedFlightId(created.id);
      return refreshFlights();
    },
  });
  const deleteFlight = useMutation({
    mutationFn: (flight: FieldSessionFlight) =>
      fieldSessionApi.deleteFlight(inspectionId, flight.fieldSessionId, flight.id),
    onSuccess: async (_, flight) => {
      const remainingHasReport = openSessionFlights
        .filter((item) => item.fieldSessionId === flight.fieldSessionId && item.id !== flight.id)
        .some((item) => item.hasFlightReport);
      queryClient.setQueryData<FieldSession[]>(fieldSessionKeys.forInspection(inspectionId), (sessions) =>
        sessions?.map((session) =>
          session.id === flight.fieldSessionId
            ? {
                ...session,
                ...(session.flights
                  ? { flights: session.flights.filter((item) => item.id !== flight.id) }
                  : {}),
                ...(!remainingHasReport
                  ? { hasFlightReport: false, telemetrySource: null, flightVideoEvidenceId: null }
                  : {}),
              }
            : session),
      );
      queryClient.setQueryData<FieldSessionFlight[]>(fieldSessionKeys.flightsForInspection(inspectionId), (flights) =>
        flights?.filter((item) => item.id !== flight.id),
      );
      setSelectedFlightId((id) => id === flight.id ? null : id);
      setCompletedFlight((completed) => completed?.flightId === flight.id ? null : completed);
      queryClient.removeQueries({
        queryKey: ['smartdronehub', 'telemetry', inspectionId, flight.fieldSessionId],
      });
      if (!remainingHasReport) {
        setLiveTelemetry(null);
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem(`sdi_has_flown_${flight.fieldSessionId}`);
          }
        } catch {
          // ignore
        }
        window.dispatchEvent(new Event('sdi-flight-session-updated'));
      }
      await refreshFlights();
      setFlightToDelete(null);
    },
  });
  const flightTitle = (flight: FieldSessionFlight) => {
    const label = flight.flightLabel?.trim();
    const number = displayNumberByFlightId.get(flight.id) ?? flight.flightNumber;
    const title = `${tr('Chuyến bay', 'Flight')} ${number}`;
    return label && !/^Flight\s+#?\d+$/i.test(label) ? `${title} · ${label}` : title;
  };
  const flightDateTime = (flight: FieldSessionFlight) => {
    if (flight.startedAt) return formatDateTime(flight.startedAt);
    if (flight.createdAt && toDateTimeLocalValue(flight.createdAt).slice(0, 10) === flight.flightDate) {
      return formatDateTime(flight.createdAt);
    }
    return formatDate(`${flight.flightDate}T00:00:00`, { dateStyle: 'medium' });
  };
  const latestSession = items.at(-1);
  const latestCompletedSession =
    [...items].reverse().find((session) => session.status === 'FIELD_COMPLETED') ?? null;
  const displayCompletedSession = latestCompletedSession ?? latestSession;
  const hasPermit = Boolean(inspection?.flightPermitFileName);
  const permitVerificationStatus = resolveFlightPermitVerificationStatus(inspection);
  const isPermitApproved = isFlightPermitVerified(inspection);
  const isForeignReassignedPermit =
    !isManagerOrAdmin &&
    permitVerificationStatus === 'PENDING_REVIEW' &&
    isPermitFromDifferentInspector(inspection);
  const hasOwnOrCurrentPermit = hasPermit && !isForeignReassignedPermit;
  const reportSharedProps = {
    evidenceList: evidenceQuery?.data ?? [],
    assetName: inspection?.assetName,
    droneSummary:
      [inspection?.droneModel, inspection?.droneSerialNumber].filter(Boolean).join(' · ') || null,
    flightPermitFileName: inspection?.flightPermitFileName,
  };
  const showPermitForm =
    inspection?.status === 'SCHEDULED' &&
    !isManagerOrAdmin &&
    (!hasOwnOrCurrentPermit ||
      permitVerificationStatus === 'REJECTED' ||
      permitVerificationStatus === 'PENDING_REVIEW' ||
      replacePermitOpen);
  const windowEndMs = inspection?.plannedEndAt ? new Date(inspection.plannedEndAt).getTime() : Number.NaN;
  const isWindowExpired = Number.isFinite(windowEndMs) && windowEndMs < nowMs;
  const canStart =
    !openSession &&
    isPermitApproved &&
    (inspection?.status === 'SCHEDULED' || inspection?.status === 'FIELD_COMPLETED') &&
    !inspection?.reassignmentRequired &&
    !isWindowExpired &&
    !inspection?.findingsConfirmedAt;

  const permitNumber =
    permitNumberDraft ?? (isForeignReassignedPermit ? '' : inspection?.flightPermitNumber ?? '');
  const issuingAuthority =
    issuingAuthorityDraft ??
    (isForeignReassignedPermit ? '' : inspection?.flightPermitAuthority ?? '');
  const plannedStartMs = inspection?.plannedStartAt
    ? new Date(inspection.plannedStartAt).getTime()
    : Number.NaN;
  const isBeforeScheduledStart =
    blockEarlyInspectionStart && Number.isFinite(plannedStartMs) && nowMs < plannedStartMs;
  const defaultPermitValidFromIso = new Date(
    Number.isFinite(plannedStartMs) ? Math.min(nowMs, plannedStartMs) : nowMs,
  ).toISOString();
  const thirtyDaysFromNowMs = nowMs + 30 * 86_400_000;
  const defaultPermitValidToIso = new Date(
    Number.isFinite(windowEndMs)
      ? Math.max(thirtyDaysFromNowMs, windowEndMs)
      : thirtyDaysFromNowMs,
  ).toISOString();
  const permitValidFrom =
    permitValidFromDraft ??
    toDateTimeLocalValue(
      (isForeignReassignedPermit ? null : inspection?.flightPermitValidFrom) ??
        defaultPermitValidFromIso,
    );
  const permitValidTo =
    permitValidToDraft ??
    toDateTimeLocalValue(
      (isForeignReassignedPermit ? null : inspection?.flightPermitValidTo) ??
        defaultPermitValidToIso,
    );
  const applyExtractedPermitFields = (fields: ParsedFlightPermitFields): number => {
    let fieldsFilled = 0;
    if (fields.permitNumber) {
      setPermitNumber(fields.permitNumber);
      fieldsFilled += 1;
    }
    if (fields.issuingAuthority) {
      setIssuingAuthority(fields.issuingAuthority);
      fieldsFilled += 1;
    }
    if (fields.validFrom) {
      setPermitValidFrom(fields.validFrom);
      fieldsFilled += 1;
    }
    if (fields.validTo) {
      setPermitValidTo(fields.validTo);
      fieldsFilled += 1;
    }
    return fieldsFilled;
  };

  const handlePermitFileSelected = async (selected: File | null) => {
    const seq = ++permitScanSeqRef.current;
    permitEditedDuringScanRef.current = false;
    setPermitScanNotice(null);

    if (!selected) {
      setPermitFile(null);
      setPermitScanning(false);
      return;
    }

    const err = validatePermitFileSelection(selected, t);
    setPermitFormError(err);
    if (err) {
      setPermitFile(null);
      setPermitScanning(false);
      return;
    }

    setPermitFile(selected);
    setPermitScanning(true);
    const lowerName = selected.name.toLowerCase();
    const isPdf = selected.type === 'application/pdf' || lowerName.endsWith('.pdf');

    try {
      let merged: ParsedFlightPermitFields = {
        permitNumber: null,
        issuingAuthority: null,
        validFrom: null,
        validTo: null,
      };
      let sourceKind: 'pdf' | 'vision' | 'ocr' = isPdf ? 'pdf' : 'ocr';

      if (isPdf) {
        const pdfText = await extractPdfPermitText(selected);
        if (seq !== permitScanSeqRef.current || permitEditedDuringScanRef.current) return;
        merged = parseFlightPermitText(pdfText);

        if (!isFlightPermitParsedComplete(merged) && inspectionId) {
          const remote = await inspectionApi
            .extractFlightPermit(inspectionId, selected, pdfText)
            .catch(() => null);
          if (seq !== permitScanSeqRef.current || permitEditedDuringScanRef.current) return;
          if (remote) {
            merged = {
              permitNumber: merged.permitNumber ?? remote.permitNumber,
              issuingAuthority: merged.issuingAuthority ?? remote.issuingAuthority,
              validFrom: merged.validFrom ?? remote.validFrom,
              validTo: merged.validTo ?? remote.validTo,
            };
            if (remote.source === 'VISION_AI') sourceKind = 'vision';
          }
        }
      } else {
        const preparedFile = await downscalePermitImageForUpload(selected);
        if (seq !== permitScanSeqRef.current || permitEditedDuringScanRef.current) return;

        const ocrAbort = new AbortController();
        const ocrPromise = extractPermitImageText(preparedFile, ocrAbort.signal);
        const remote = inspectionId
          ? await inspectionApi.extractFlightPermit(inspectionId, preparedFile).catch(() => null)
          : null;
        if (seq !== permitScanSeqRef.current || permitEditedDuringScanRef.current) {
          ocrAbort.abort();
          return;
        }

        if (remote) {
          merged = {
            permitNumber: remote.permitNumber,
            issuingAuthority: remote.issuingAuthority,
            validFrom: remote.validFrom,
            validTo: remote.validTo,
          };
          if (remote.source === 'VISION_AI') sourceKind = 'vision';
        }

        if (isFlightPermitParsedComplete(merged)) {
          ocrAbort.abort();
        } else {
          const ocrText = await ocrPromise;
          if (seq !== permitScanSeqRef.current || permitEditedDuringScanRef.current) return;
          const ocrParsed = parseFlightPermitText(ocrText);
          merged = {
            permitNumber: merged.permitNumber ?? ocrParsed.permitNumber,
            issuingAuthority: merged.issuingAuthority ?? ocrParsed.issuingAuthority,
            validFrom: merged.validFrom ?? ocrParsed.validFrom,
            validTo: merged.validTo ?? ocrParsed.validTo,
          };
        }
      }

      if (seq !== permitScanSeqRef.current || permitEditedDuringScanRef.current) return;
      const filledFields = applyExtractedPermitFields(merged);

      if (filledFields > 0) {
        const sourceLabel =
          sourceKind === 'pdf' ? 'PDF' : sourceKind === 'vision' ? 'Vision AI' : 'OCR';
        setPermitScanNotice({
          severity: 'success',
          message: tr(
            `Đã tự điền ${filledFields}/4 trường từ ${sourceLabel}. Vui lòng kiểm tra trước khi lưu.`,
            `Auto-filled ${filledFields}/4 fields from ${sourceLabel}. Please verify before saving.`,
          ),
        });
      }
    } finally {
      if (seq === permitScanSeqRef.current) {
        setPermitScanning(false);
      }
    }
  };

  const canContinueToEvidence =
    !openSession &&
    (inspection?.status === 'FIELD_COMPLETED' || Boolean(latestCompletedSession));
  const latestReportVersion = versionsQuery.data?.[0] ?? null;
  const isPostFlightLocked =
    Boolean(
      latestReportVersion &&
        ['SUBMITTED', 'APPROVED', 'PUBLISHED', 'SUPERSEDED'].includes(
          latestReportVersion.status,
        ),
    ) ||
    ['UNDER_REVIEW', 'COMPLETED', 'CANCELLED'].includes(inspection?.status ?? '');
  const canEditCompletedPostFlight =
    !openSession &&
    canContinueToEvidence &&
    displayCompletedSession?.status === 'FIELD_COMPLETED' &&
    canOperateSession &&
    !isPostFlightLocked;
  const completedPostFlightKey =
    stage === 'post-flight' && canEditCompletedPostFlight && displayCompletedSession
      ? [
          displayCompletedSession.id,
          displayCompletedSession.endedAt ?? '',
          displayCompletedSession.outcomeNotes ?? '',
          (displayCompletedSession.postFlightChecklistSnapshot ?? [])
            .map((entry) => `${entry.code}:${entry.checked ? '1' : '0'}`)
            .join(','),
        ].join('::')
      : null;
  const completedPostFlightDefaults = (() => {
    if (!completedPostFlightKey || !displayCompletedSession) {
      return null;
    }
    const parsed = parseChecklistNote(displayCompletedSession.outcomeNotes);
    const snapshot = displayCompletedSession.postFlightChecklistSnapshot ?? [];
    const postChecked =
      snapshot.length > 0
        ? postFlightSpecItems
            .filter((spec) =>
              snapshot.some(
                (entry) =>
                  entry.checked &&
                  (entry.code === spec.code ||
                    entry.label === spec.label ||
                    entry.label === t(spec.label)),
              ),
            )
            .map((spec) => spec.label)
        : (() => {
            const postCheckedNotes = parsed.checkedItems
              .filter((item) => !OUTCOME_BUILDING_ITEM_PREFIX.test(item))
              .map((item) => localizeChecklistText(item, locale));
            return postFlightSpecItems
              .filter((spec) => {
                const localizedSpec = localizeChecklistText(spec.label, locale);
                const translatedSpec = t(spec.label);
                return (
                  postCheckedNotes.includes(spec.label) ||
                  postCheckedNotes.includes(translatedSpec) ||
                  postCheckedNotes.includes(localizedSpec)
                );
              })
              .map((spec) => spec.label);
          })();
    const hasStructuredItems =
      Boolean(displayCompletedSession.outcomeNotes?.includes('[✓]')) ||
      Boolean(displayCompletedSession.outcomeNotes?.includes('[!]'));
    const checkedBuildingNotes = parsed.checkedItems
      .filter((item) => OUTCOME_BUILDING_ITEM_PREFIX.test(item))
      .map((item) => item.replace(OUTCOME_BUILDING_ITEM_PREFIX, '').trim());
    const assetChecked = hasStructuredItems
      ? assetInspectionItems.filter(
          (item) =>
            checkedBuildingNotes.includes(item) ||
            checkedBuildingNotes.includes(localizeInspectionItemLabel(item, locale)),
        )
      : inspectedAssetItemsCache;
    return {
      postChecked,
      assetChecked,
      remark: parsed.remark ?? '',
    };
  })();
  const postFlightChecked =
    completedPostFlightKey !== null
      ? postFlightCheckedState.key === completedPostFlightKey
        ? postFlightCheckedState.items
        : (completedPostFlightDefaults?.postChecked ?? [])
      : postFlightCheckedState.key === null
        ? postFlightCheckedState.items
        : [];
  const inspectedAssetItems =
    completedPostFlightKey !== null
      ? inspectedAssetItemsDraft && inspectedAssetItemsDraft.key === completedPostFlightKey
        ? inspectedAssetItemsDraft.items
        : (completedPostFlightDefaults?.assetChecked ?? [])
      : inspectedAssetItemsCache;
  const outcomeReason =
    completedPostFlightKey !== null
      ? outcomeReasonState.key === completedPostFlightKey
        ? outcomeReasonState.value
        : (completedPostFlightDefaults?.remark ?? '')
      : outcomeReasonState.key === null
        ? outcomeReasonState.value
        : '';

  const setPostFlightChecked = (next: string[] | ((prev: string[]) => string[])) => {
    const resolved = typeof next === 'function' ? next(postFlightChecked) : next;
    setPostFlightCheckedState({ key: completedPostFlightKey, items: resolved });
  };

  const setOutcomeReason = (next: string) => {
    setOutcomeReasonState({ key: completedPostFlightKey, value: next });
  };

  const handleOpenStart = () => {
    setPreFlightChecked([]);
    setStartOpen(true);
  };

  const openOutcomeDialog = (
    session: FieldSession,
    kind: 'abort' | 'complete',
  ) => {
    setPostFlightCheckedState({ key: null, items: [] });
    setAbortCategory(null);
    setOutcomeReasonState({ key: null, value: '' });
    setOutcomeTarget({ session, kind });
  };

  const togglePreFlightItem = (item: string) => {
    setPreFlightChecked((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const togglePostFlightItem = (item: string) => {
    setPostFlightChecked((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const updateInspectedAssetItems = (next: string[]) => {
    if (completedPostFlightKey !== null) {
      setInspectedAssetItemsDraft({ key: completedPostFlightKey, items: next });
    } else {
      setInspectedAssetItemsCache(next);
    }
    try {
      if (inspectionId) {
        sessionStorage.setItem(`sdi_inspected_items_${inspectionId}`, JSON.stringify(next));
      }
    } catch {
      // ignore
    }
  };

  const toggleInspectedAssetItem = (item: string) => {
    const next = inspectedAssetItems.includes(item)
      ? inspectedAssetItems.filter((x) => x !== item)
      : [...inspectedAssetItems, item];
    updateInspectedAssetItems(next);
  };

  const sessionHasFlightReport = Boolean(
    openSessionFlights.length > 0
      ? openSessionFlights.some((f) => f.hasFlightReport)
      : openSession?.hasFlightReport,
  );
  const completedInSession = completedFlight !== null && completedFlight.sessionId === openSession?.id;
  const activeFlightId = activeSessionFlight?.id ?? null;
  const selectedFlightHasReport = Boolean(
    (activeSessionFlight ? activeSessionFlight.hasFlightReport : openSession?.hasFlightReport) ||
    (completedInSession && completedFlight.flightId === activeFlightId),
  );
  const hasStoredFlown = Boolean(
    openSession?.id &&
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(`sdi_has_flown_${openSession.id}`) === 'true',
  );
  const shouldProbePostFlightTelemetry = Boolean(
    inspectionId &&
      openSession?.id &&
      stage === 'post-flight' &&
      isInspector &&
      !sessionHasFlightReport &&
      !completedInSession &&
      !hasStoredFlown &&
      !liveTelemetry,
  );

  const sessionTelemetryQuery = useQuery({
    queryKey: ['smartdronehub', 'telemetry', inspectionId, openSession?.id, activeFlightId ?? 'session'],
    queryFn: () => smartDroneHubApi.telemetry(inspectionId, openSession!.id, activeFlightId ?? undefined),
    enabled: shouldProbePostFlightTelemetry,
    retry: false,
  });

  const resolvedTelemetry = liveTelemetry ?? sessionTelemetryQuery.data ?? null;

  const liveHasFlown = Boolean(
    resolvedTelemetry &&
      resolvedTelemetry.connected &&
      ((resolvedTelemetry.distanceFlownMeters ?? 0) > 0 ||
        (resolvedTelemetry.altitudeMeters ?? 0) > 0.5 ||
        resolvedTelemetry.missionState === 'IN_FLIGHT' ||
        resolvedTelemetry.missionState === 'RETURNING' ||
        resolvedTelemetry.missionState === 'LANDED'),
  );
  if (liveHasFlown && openSession?.id && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(`sdi_has_flown_${openSession.id}`, 'true');
    } catch {
      // ignore
    }
  }
  useEffect(() => {
    if (liveHasFlown && openSession?.id) {
      window.dispatchEvent(new Event('sdi-flight-session-updated'));
    }
  }, [liveHasFlown, openSession?.id]);
  const hasFlightRecord =
    sessionHasFlightReport || completedInSession || pastFlights.length > 0;
  const canProceedToPostFlight = hasFlightRecord;

  const buildChecklistSnapshot = (
    specs: readonly ChecklistSpecItem[],
    checkedLabels: readonly string[],
  ): ChecklistItemSnapshot[] =>
    specs.map((spec) => ({
      code: spec.code,
      category: spec.category,
      label: t(spec.label),
      details: spec.details,
      referenceThreshold: spec.referenceThreshold,
      safetyCritical: spec.safetyCritical,
      required: spec.required,
      checked: checkedLabels.includes(spec.label),
    }));

  const allPreFlightChecked =
    preFlightItems.length > 0 && preFlightChecked.length === preFlightItems.length;
  const allRequiredPreFlightChecked =
    requiredPreFlightItems.length > 0
      ? requiredPreFlightItems.every((item) => preFlightChecked.includes(item.label))
      : allPreFlightChecked;
  const canSubmitPreFlight = allRequiredPreFlightChecked;
  const requiresUnsafeWeatherOverride = weatherCheckQuery.data?.verdict === 'UNSAFE';
  const isUnsafeWeatherOverrideReady =
    !requiresUnsafeWeatherOverride ||
    (unsafeWeatherConfirmed && Boolean(unsafeWeatherReason.trim()));
  const canStartWithWeatherGate = canSubmitPreFlight && isUnsafeWeatherOverrideReady;
  const canOpenWeatherHelp = Boolean(
    requiresUnsafeWeatherOverride && inspection?.serviceRequestId && inspection?.inspectorId,
  );
  const allTurnaroundChecked = turnaroundChecked.length === TURNAROUND_CHECKLIST_ITEMS.length;
  const handleAddFlightClick = (
    session: FieldSession,
    flights: readonly FieldSessionFlight[],
    referenceNowMs: number,
  ) => {
    if (
      requiresTurnaroundForAdditionalFlight(
        session,
        flights,
        preFlightValidityHours,
        lastTurnaroundAtMsBySession[session.id] ?? null,
        referenceNowMs,
      )
    ) {
      setTurnaroundChecked([]);
      setTurnaroundOpen(true);
      return;
    }
    createFlight.mutate(session.id);
  };

  const allPostFlightChecked =
    postFlightItems.length > 0 && postFlightChecked.length === postFlightItems.length;
  const allRequiredPostFlightChecked =
    requiredPostFlightItems.every((item) => postFlightChecked.includes(item.label));
  const allAssetItemsChecked =
    assetInspectionItems.length === 0 ||
    inspectedAssetItems.length === assetInspectionItems.length;
  const uninspectedAssetItems = assetInspectionItems.filter(
    (item) => !inspectedAssetItems.includes(item),
  );
  const hasIncompleteRequiredChecks = !allRequiredPostFlightChecked || !allAssetItemsChecked;
  const requiresCompletionExplanation =
    outcomeTarget?.kind === 'complete' && hasIncompleteRequiredChecks;
  const canSubmitOutcome =
    outcomeTarget?.kind === 'complete'
      ? !hasIncompleteRequiredChecks
      : Boolean(outcomeReason.trim());

  const buildPreFlightPayload = () => {
    const checkedSummary = preFlightChecked.map((item) => `[✓] ${t(item)}`).join(' · ');
    if (requiresUnsafeWeatherOverride && unsafeWeatherReason.trim()) {
      const overrideTag = `[PIC Weather Override: ${unsafeWeatherReason.trim()}]`;
      return checkedSummary ? `${checkedSummary} · ${overrideTag}` : overrideTag;
    }
    return checkedSummary;
  };

  const renderUnsafeWeatherOverrideGate = () => {
    if (!requiresUnsafeWeatherOverride) return null;
    return (
      <Stack
        spacing={1}
        data-testid="unsafe-weather-override-gate"
        sx={{
          pt: 1.25,
          borderTop: '1px dashed',
          borderColor: 'divider',
        }}
      >
        <FormControlLabel
          sx={{ m: 0, alignItems: 'center' }}
          control={
            <Checkbox
              size="small"
              color="warning"
              checked={unsafeWeatherConfirmed}
              onChange={(event) => setUnsafeWeatherConfirmed(event.target.checked)}
              slotProps={{
                input: {
                  'data-testid': 'unsafe-weather-override-checkbox',
                } as React.InputHTMLAttributes<HTMLInputElement>,
              }}
              sx={{ py: 0.25, pl: 0 }}
            />
          }
          label={
            <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
              {tr(
                'Tôi (PIC) xác nhận điều kiện tại hiện trường an toàn để bay dù thời tiết cảnh báo.',
                'I (PIC) confirm on-site conditions are safe to fly despite weather alert.',
              )}
            </Typography>
          }
        />
        {unsafeWeatherConfirmed && (
          <TextField
            size="small"
            required
            fullWidth
            placeholder={tr(
              'Nhập lý do / số đo thực tế tại chỗ (vd: đo gió cầm tay 5.4 m/s, trời tạnh)...',
              'Enter on-site verification / reason (e.g. handheld wind 5.4 m/s, rain cleared)...',
            )}
            value={unsafeWeatherReason}
            onChange={(event) => setUnsafeWeatherReason(event.target.value)}
            sx={{
              '& .MuiOutlinedInput-root': {
                bgcolor: 'background.paper',
              },
            }}
            slotProps={{
              htmlInput: {
                'data-testid': 'unsafe-weather-override-reason',
                'aria-label': tr(
                  'Lý do / số đo thực tế tại chỗ',
                  'On-site verification / override reason',
                ),
              },
            }}
          />
        )}
      </Stack>
    );
  };

  const handleStartNow = (mode: 'inline' | 'modal') => {
    const payload =
      buildPreFlightPayload() ||
      preFlightSpecItems
        .filter((item) => item.required)
        .map((item) => `[✓] ${t(item.label)}`)
        .join(' · ') ||
      'Immediate start verified';
    const checkedForStartNow =
      preFlightChecked.length > 0
        ? preFlightChecked
        : preFlightSpecItems.filter((item) => item.required).map((item) => item.label);
    const snapshot = buildChecklistSnapshot(preFlightSpecItems, checkedForStartNow);
    startSession.mutate(
      {
        preFlightChecklistNote: payload,
        startNow: true,
        preFlightChecklistSnapshot: snapshot,
        ...(preFlightWeatherConditions ? { preFlightConditions: preFlightWeatherConditions } : {}),
      },
      {
        onSuccess: () => {
          setAdditionalSessionMode(false);
          if (searchParams.get('newSession') === '1') {
            const next = new URLSearchParams(searchParams);
            next.delete('newSession');
            setSearchParams(next, { replace: true });
          }
          if (mode === 'modal') {
            setStartOpen(false);
          } else {
            navigate('../field-session');
          }
          setPreFlightChecked([]);
          setUnsafeWeatherConfirmed(false);
          setUnsafeWeatherReason('');
        },
      },
    );
  };

  const renderHiddenStartNowTrigger = (
    mode: 'inline' | 'modal',
    testId: string,
  ) => (
    <Tooltip title={t('Start now')} enterDelay={300}>
      <span>
        <IconButton
          size="small"
          aria-label={t('Start now')}
          data-testid={testId}
          tabIndex={-1}
          disabled={!canStart || startSession.isPending}
          onClick={() => handleStartNow(mode)}
          sx={{
            width: 22,
            height: 22,
            p: 0,
            opacity: 0.14,
            transition: 'opacity 160ms ease, transform 160ms ease',
            '&:hover, &:focus-visible': {
              opacity: 0.95,
              transform: 'scale(1.15)',
              bgcolor: 'rgba(16, 185, 129, 0.14)',
            },
          }}
        >
          <Box
            sx={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              bgcolor: '#10B981',
            }}
          />
        </IconButton>
      </span>
    </Tooltip>
  );

  const buildCompleteOutcomePayload = () => {
    const postChecks = postFlightChecked.map((item) => `[✓] ${t(item)}`);
    const assetChecks = inspectedAssetItems.map(
      (item) => `[✓] ${t('Inspected')}: ${item}`,
    );
    const assetSkipped =
      postFlightChecked.length > 0 || inspectedAssetItems.length > 0
        ? uninspectedAssetItems.map((item) => `[!] ${t('Skipped')}: ${item}`)
        : [];
    const checkedSummary = [...postChecks, ...assetChecks, ...assetSkipped].join(' · ');
    return checkedSummary || t('Field session completed');
  };

  const buildOutcomePayload = () => {
    if (outcomeTarget?.kind !== 'complete') {
      return outcomeReason.trim();
    }
    return buildCompleteOutcomePayload();
  };

  const submitPostFlightStage = () => {
    const payload = buildCompleteOutcomePayload();
    if (!payload) return;
    const snapshot = buildChecklistSnapshot(postFlightSpecItems, postFlightChecked);
    const nextRoute = isReinspection ? '../findings' : '../evidence';
    if (openSession && hasFlightRecord) {
      outcome.mutate(
        {
          sessionId: openSession.id,
          outcome: 'complete',
          reason: payload,
          postFlightChecklistSnapshot: snapshot,
        },
        {
          onSuccess: () => {
            navigate(nextRoute);
          },
        },
      );
      return;
    }
    if (canEditCompletedPostFlight && displayCompletedSession) {
      updatePostFlight.mutate(
        {
          sessionId: displayCompletedSession.id,
          outcomeNotes: payload,
          postFlightChecklistSnapshot: snapshot,
        },
        {
          onSuccess: () => {
            navigate(nextRoute);
          },
        },
      );
    }
  };

  const showPreFlightStage = stage === 'pre-flight';
  const showFlightStage = !stage || stage === 'flight';
  const showPostFlightStage = stage === 'post-flight';

  return (
    <Box className="workspace-page workspace-page--inspections trace-ledger-workspace">
      <Stack spacing={2}>
        {isReinspection && showFlightStage && (
          <TargetFlightShotList
            mode="flight-guidance"
            inspectionId={inspectionId}
            sourceInspectionId={inspection?.sourceInspectionId}
            items={verifications?.data ?? []}
          />
        )}

        {showPermitSection && (
        <QueryState
          isLoading={inspectionQuery.isLoading}
          error={inspectionQuery.error}
          onRetry={() => void inspectionQuery.refetch()}
          loadingLabel={t('Loading inspection…')}
        >
          {inspection && (hasPermit || inspection.status === 'SCHEDULED' || stage === 'permit') ? (
            <Paper
              className="trace-stage-panel"
              variant="outlined"
              sx={{
                p: stage === 'permit' ? { xs: 2.5, sm: 3.5 } : { xs: 2, sm: 2.5 },
                borderRadius: '12px',
                bgcolor: 'background.paper',
              }}
            >
              <Stack spacing={stage === 'permit' ? 2.5 : 2}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
                >
                  <Box>
                    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <Typography variant="subtitle1" sx={{ fontSize: '1.0625rem', fontWeight: 600, color: 'text.primary' }}>
                        {t('Flight permit')}
                      </Typography>
                    </Stack>
                    {!stage && inspection.assetName && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        {inspection.assetName}
                      </Typography>
                    )}
                  </Box>

                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                    {hasOwnOrCurrentPermit && (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<VisibilityOutlined fontSize="small" />}
                        onClick={() => setPermitPreviewOpen(true)}
                        sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
                      >
                        {t('View permit document')}
                      </Button>
                    )}

                    {inspection.status === 'SCHEDULED' &&
                      !isManagerOrAdmin &&
                      hasOwnOrCurrentPermit &&
                      permitVerificationStatus !== 'REJECTED' &&
                      permitVerificationStatus !== 'PENDING_REVIEW' && (
                        <Button
                          size="small"
                          variant={replacePermitOpen ? 'text' : 'outlined'}
                          color={replacePermitOpen ? 'inherit' : isPermitApproved ? 'warning' : 'primary'}
                          onClick={() => {
                            setReplacePermitOpen((prev) => !prev);
                            setPermitFile(null);
                            setPermitFormError(null);
                            setPendingPermitPayload(null);
                          }}
                          sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
                        >
                          {replacePermitOpen ? t('Cancel replace') : t('Replace permit')}
                        </Button>
                      )}
                  </Stack>
                </Stack>

                <FlightPermitVerificationPanel
                  inspection={inspection}
                  audience={isManagerOrAdmin ? 'reviewer' : 'inspector'}
                  onPreviewPermit={() => setPermitPreviewOpen(true)}
                  compact
                  showAirspace={false}
                  hideHeader
                  hideEmptyNotice
                />

                {inspection.status !== 'SCHEDULED' && stage === 'permit' && (
                  <Alert severity="info" sx={{ borderRadius: '10px' }}>
                    {t('Permit uploads are locked because this inspection is no longer SCHEDULED.')}
                  </Alert>
                )}

                {showPermitForm ? (
                  <Stack spacing={2}>
                    {replacePermitOpen && isPermitApproved && (
                      <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                        {t(
                          'The current permit stays on file until you save its replacement.',
                        )}
                      </Alert>
                    )}
                    <Grid container spacing={1.5}>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          required
                          fullWidth
                          size="small"
                          label={t('Permit number')}
                          placeholder="e.g. 184/GP-TC"
                          value={permitNumber}
                          onChange={(e) => {
                            permitEditedDuringScanRef.current = true;
                            setPermitNumber(e.target.value);
                            setPermitFormError(null);
                          }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          required
                          fullWidth
                          size="small"
                          label={t('Issuing authority')}
                          placeholder="e.g. Cục Tác chiến - Bộ Tổng Tham mưu"
                          value={issuingAuthority}
                          onChange={(e) => {
                            permitEditedDuringScanRef.current = true;
                            setIssuingAuthority(e.target.value);
                            setPermitFormError(null);
                          }}
                          slotProps={{
                            input: {
                              endAdornment: (
                                <IconButton
                                  size="small"
                                  aria-label="Fill sample permit details"
                                  data-testid="permit-hidden-autofill-trigger"
                                  tabIndex={-1}
                                  onClick={() => {
                                    permitEditedDuringScanRef.current = true;
                                    setPermitNumber('245/GP-TC-2026');
                                    setIssuingAuthority('Cục Tác chiến - Bộ Tổng Tham mưu');
                                    setPermitFormError(null);
                                  }}
                                  sx={{
                                    width: 20,
                                    height: 20,
                                    p: 0,
                                    opacity: 0.08,
                                    transition: 'opacity 160ms ease, transform 160ms ease',
                                    '&:hover, &:focus-visible': {
                                      opacity: 0.85,
                                      transform: 'scale(1.15)',
                                      bgcolor: 'action.hover',
                                    },
                                  }}
                                >
                                  <Box
                                    sx={{
                                      width: 6,
                                      height: 6,
                                      borderRadius: '50%',
                                      bgcolor: 'text.disabled',
                                    }}
                                  />
                                </IconButton>
                              ),
                            },
                          }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          required
                          fullWidth
                          size="small"
                          type="datetime-local"
                          label={t('Valid from')}
                          slotProps={{ inputLabel: { shrink: true } }}
                          value={permitValidFrom}
                          onChange={(e) => {
                            permitEditedDuringScanRef.current = true;
                            setPermitValidFrom(e.target.value);
                            setPermitFormError(null);
                          }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          required
                          fullWidth
                          size="small"
                          type="datetime-local"
                          label={t('Valid to')}
                          slotProps={{ inputLabel: { shrink: true } }}
                          value={permitValidTo}
                          onChange={(e) => {
                            permitEditedDuringScanRef.current = true;
                            setPermitValidTo(e.target.value);
                            setPermitFormError(null);
                          }}
                        />
                      </Grid>
                    </Grid>

                    <Box
                      onDragOver={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        const droppedFile = event.dataTransfer.files?.[0] ?? null;
                        if (droppedFile) {
                          void handlePermitFileSelected(droppedFile);
                        }
                      }}
                      sx={{
                        minHeight: stage === 'permit' ? 190 : 150,
                        p: { xs: 2.5, sm: 3.5 },
                        borderRadius: '12px',
                        border: '2px dashed',
                        borderColor: permitFile ? 'primary.main' : 'divider',
                        bgcolor: permitFile ? 'rgba(43, 132, 235, 0.04)' : 'background.default',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        gap: 1.5,
                        transition: 'border-color 160ms ease, background-color 160ms ease',
                        '&:hover': {
                          borderColor: 'primary.main',
                          bgcolor: 'rgba(43, 132, 235, 0.025)',
                        },
                      }}
                    >
                      <Box
                        sx={{
                          width: 50,
                          height: 50,
                          borderRadius: '12px',
                          bgcolor: '#EFF3FF',
                          color: '#2B84EB',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        <UploadFileRounded sx={{ fontSize: 26 }} />
                      </Box>

                      <Box sx={{ maxWidth: 520 }}>
                        <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600, color: 'text.primary' }}>
                          {permitFile
                            ? permitFile.name
                            : hasOwnOrCurrentPermit
                              ? t('Replace flight permit document')
                              : t('Drag and drop flight permit file here, or click to browse')}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                          {t('PDF, PNG, JPG, WEBP · Max 25 MB')}
                        </Typography>
                      </Box>

                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1.25}
                        sx={{ alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Button
                          component="label"
                          variant="outlined"
                          size="medium"
                          startIcon={<UploadFileRounded />}
                          sx={{
                            borderRadius: '8px',
                            px: 2.5,
                            py: 1,
                            fontWeight: 600,
                            bgcolor: 'background.paper',
                            maxWidth: '100%',
                          }}
                        >
                          <Box
                            component="span"
                            sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {permitFile
                              ? t('Choose another file')
                              : hasOwnOrCurrentPermit
                                ? t('Choose replacement permit file')
                                : t('Choose permit file')}
                          </Box>
                          <input
                            aria-label={t('Choose permit file')}
                            type="file"
                            hidden
                            accept=".pdf,image/png,image/jpeg,image/webp"
                            onChange={(event) => {
                              const selected = event.target.files?.[0] ?? null;
                              void handlePermitFileSelected(selected);
                            }}
                          />
                        </Button>

                        {permitFile && (
                          <Button
                            variant="outlined"
                            size="medium"
                            startIcon={<VisibilityOutlined />}
                            onClick={() => setPermitPreviewOpen(true)}
                            sx={{
                              borderRadius: '8px',
                              px: 2,
                              py: 1,
                              textTransform: 'none',
                              fontWeight: 600,
                              bgcolor: 'background.paper',
                            }}
                          >
                            {t('Preview file')}
                          </Button>
                        )}
                      </Stack>
                      {permitScanning && (
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'text.secondary' }}>
                          <CircularProgress size={14} />
                          <Typography variant="caption">
                            {tr('Đang quét nhanh thông tin giấy phép bay…', 'Scanning flight permit details…')}
                          </Typography>
                        </Stack>
                      )}
                    </Box>

                    {permitScanNotice && (
                      <Alert severity={permitScanNotice.severity} sx={{ borderRadius: '10px' }}>
                        {permitScanNotice.message}
                      </Alert>
                    )}

                    {permitFormError && (
                      <Alert severity="error" sx={{ borderRadius: '10px' }}>
                        {permitFormError}
                      </Alert>
                    )}

                    <MutationProblemAlert
                      error={uploadPermit.error}
                      isError={uploadPermit.isError}
                      fallbackMessage={t('Could not upload flight permit.')}
                    />

                    <Stack
                      direction={{ xs: 'column', sm: 'row-reverse' }}
                      spacing={1.5}
                      useFlexGap
                    >
                      <LoadingButton
                        variant="contained"
                        size="medium"
                        disabled={!permitFile}
                        loading={uploadPermit.isPending}
                        onClick={() => {
                          if (!permitFile) return;
                          const fileError = validatePermitFileSelection(permitFile, t);
                          if (fileError) {
                            setPermitFormError(fileError);
                            return;
                          }
                          const trimmedNum = permitNumber.trim();
                          const trimmedAuth = issuingAuthority.trim();
                          if (!trimmedNum || !trimmedAuth || !permitValidFrom || !permitValidTo) {
                            setPermitFormError(
                              t('Fill in permit number, issuing authority, valid from, and valid to before submitting.'),
                            );
                            return;
                          }
                          const fromDate = new Date(permitValidFrom);
                          const toDate = new Date(permitValidTo);
                          if (
                            Number.isNaN(fromDate.getTime()) ||
                            Number.isNaN(toDate.getTime()) ||
                            toDate.getTime() <= fromDate.getTime()
                          ) {
                            setPermitFormError(t('Permit valid-to timestamp must be after valid-from.'));
                            return;
                          }
                          if (toDate.getTime() <= getEffectiveNowMs()) {
                            setPermitFormError(t('Permit valid-to timestamp has already expired.'));
                            return;
                          }
                          if (inspection.plannedStartAt) {
                            const plannedStart = new Date(inspection.plannedStartAt).getTime();
                            if (fromDate.getTime() > plannedStart) {
                              setPermitFormError(
                                t('Permit valid-from must start on or before the planned inspection start time.'),
                              );
                              return;
                            }
                          }
                          if (inspection.plannedEndAt) {
                            const plannedEnd = new Date(inspection.plannedEndAt).getTime();
                            if (toDate.getTime() < plannedEnd) {
                              setPermitFormError(
                                t('Permit valid-to must cover the entire planned inspection end time.'),
                              );
                              return;
                            }
                          }
                          setPermitFormError(null);
                          setPendingPermitPayload({
                            file: permitFile,
                            permitNumber: trimmedNum,
                            issuingAuthority: trimmedAuth,
                            validFrom: fromDate.toISOString(),
                            validTo: toDate.toISOString(),
                          });
                        }}
                        sx={{
                          borderRadius: '8px',
                          px: 2.75,
                          py: 1,
                          fontWeight: 600,
                        }}
                      >
                        {t('Save flight permit')}
                      </LoadingButton>
                    </Stack>
                  </Stack>
                ) : null}
              </Stack>
            </Paper>
          ) : inspection && inspection.status !== 'SCHEDULED' && !hasPermit ? (
            <Alert severity="warning" sx={{ borderRadius: '10px' }}>
              {t('No flight document is recorded. Contact the inspection manager before starting field work.')}
            </Alert>
          ) : null}
          {inspection && stage === 'permit' && isPermitApproved && (
            <Box sx={{ mt: 2 }}>
              <StepActionBar
                primaryAction={
                  <Button
                    component={RouterLink}
                    to="../pre-flight"
                    variant="contained"
                    size="medium"
                    endIcon={<ArrowForwardRounded fontSize="small" />}
                    sx={{
                      textTransform: 'none',
                      fontWeight: 600,
                      borderRadius: '8px',
                      px: 2.5,
                      py: 1,
                    }}
                  >
                    {t('Continue to Pre-flight Check')}
                  </Button>
                }
              />
            </Box>
          )}
          {inspection && (hasOwnOrCurrentPermit || permitFile) && (
            <FlightPermitPreviewDialog
              open={permitPreviewOpen}
              onClose={() => setPermitPreviewOpen(false)}
              inspectionId={inspectionId}
              fileName={permitFile?.name ?? inspection.flightPermitFileName}
              uploadedAt={inspection.flightPermitUploadedAt}
              assetName={inspection.assetName}
              droneSummary={
                [inspection.droneModel, inspection.droneSerialNumber].filter(Boolean).join(' · ') ||
                null
              }
              localFile={permitFile}
              permitNumber={hasOwnOrCurrentPermit ? inspection.flightPermitNumber : permitNumber}
              issuingAuthority={
                hasOwnOrCurrentPermit ? inspection.flightPermitAuthority : issuingAuthority
              }
              validFrom={hasOwnOrCurrentPermit ? inspection.flightPermitValidFrom : permitValidFrom}
              validTo={hasOwnOrCurrentPermit ? inspection.flightPermitValidTo : permitValidTo}
              verificationStatus={
                hasOwnOrCurrentPermit ? permitVerificationStatus : undefined
              }
              fileSha256={hasOwnOrCurrentPermit ? inspection.flightPermitFileSha256 : undefined}
            />
          )}
          <ConfirmDialog
            open={Boolean(pendingPermitPayload)}
            title={
              hasOwnOrCurrentPermit
                ? t('Confirm flight permit replacement')
                : t('Confirm flight permit')
            }
            message={t(
              'I confirm this permit is valid for the assigned drone, site, and scheduled flight window. I take responsibility for the document and the details provided.',
            )}
            confirmLabel={hasOwnOrCurrentPermit ? t('Confirm & replace') : t('Confirm & save')}
            cancelLabel={t('Cancel')}
            loading={uploadPermit.isPending}
            onCancel={() => setPendingPermitPayload(null)}
            onConfirm={() => {
              if (!pendingPermitPayload) return;
              uploadPermit.mutate(pendingPermitPayload, {
                onSuccess: () => {
                  setPermitFile(null);
                  setReplacePermitOpen(false);
                  setPendingPermitPayload(null);
                },
                onError: () => setPendingPermitPayload(null),
              });
            }}
          />
        </QueryState>
        )}

        {showPreFlightStage && (
          <QueryState
            isLoading={inspectionQuery.isLoading || sessions.isLoading}
            error={inspectionQuery.error ?? sessions.error}
            onRetry={() => {
              void inspectionQuery.refetch();
              void sessions.refetch();
            }}
            loadingLabel={t('Loading pre-flight checklist…')}
          >
            {inspection && (() => {
              const recordedNote = (openSession ?? displayCompletedSession)?.preFlightChecklistNote ?? '';
              const parsedPreFlight = parseChecklistNote(recordedNote);
              const isCompletedPreFlight =
                !additionalSessionMode && Boolean(openSession || canContinueToEvidence);
              const checkedCount = isCompletedPreFlight
                ? preFlightSpecItems.length
                : preFlightSpecItems.filter((item) => preFlightChecked.includes(item.label)).length;

              return (
                <>
                <Paper
                  className="trace-stage-panel"
                  variant="outlined"
                  sx={{
                    p: { xs: 2.5, sm: 3.5 },
                    borderRadius: '12px',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Stack spacing={3}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={2}
                      sx={{
                        alignItems: { sm: 'center' },
                        justifyContent: 'space-between',
                        pb: 2,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Stack direction="row" spacing={1.75} sx={{ alignItems: 'center' }}>
                        <Box
                          sx={{
                            width: 44,
                            height: 44,
                            borderRadius: '10px',
                            bgcolor: isCompletedPreFlight ? 'rgba(22, 163, 74, 0.12)' : '#EFF3FF',
                            color: isCompletedPreFlight ? '#16A34A' : '#2B84EB',
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <CheckCircleRounded sx={{ fontSize: 22 }} />
                        </Box>
                        <Box>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography variant="subtitle1" sx={{ fontSize: '1.0625rem', fontWeight: 600, lineHeight: 1.25 }}>
                              {isCompletedPreFlight
                                ? t('Pre-flight checklist completed')
                                : t('Pre-flight safety checklist')}
                            </Typography>
                            <Chip
                              size="small"
                              label={`${checkedCount}/${preFlightSpecItems.length} ${t('verified')}`}
                              color={isCompletedPreFlight ? 'success' : 'default'}
                              variant="outlined"
                            />
                          </Stack>
                          {(openSession ?? displayCompletedSession)?.startedAt && (
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                              {formatDateTime(new Date((openSession ?? displayCompletedSession)!.startedAt!))}
                            </Typography>
                          )}
                        </Box>
                      </Stack>

                      {!isCompletedPreFlight && (
                        <Button
                          size="medium"
                          variant="outlined"
                          onClick={() =>
                            setPreFlightChecked(
                              allPreFlightChecked ? [] : [...preFlightItems],
                            )
                          }
                          sx={{
                            textTransform: 'none',
                            fontWeight: 600,
                            borderRadius: '8px',
                            px: 2,
                            py: 0.875,
                            flexShrink: 0,
                          }}
                        >
                          {allPreFlightChecked ? t('Clear all') : t('Check all')}
                        </Button>
                      )}
                      {isCompletedPreFlight && canContinueToEvidence && canStart && (
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<AddRounded />}
                          onClick={() => {
                            setPreFlightChecked([]);
                            setAdditionalSessionMode(true);
                          }}
                          sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', flexShrink: 0 }}
                        >
                          {tr('Mở phiên bay bổ sung', 'Start follow-up session')}
                        </Button>
                      )}
                    </Stack>

                    {!isCompletedPreFlight && inspection.reassignmentRequired && (
                      <Alert severity="error">
                        {t('This inspection was declined and requires Manager reassignment before starting a field session.')}
                        {inspection.declineReason ? ` (${t('Reason')}: ${inspection.declineReason})` : ''}
                      </Alert>
                    )}

                    {!isCompletedPreFlight && !hasPermit && (
                      <Alert
                        severity="warning"
                        action={
                          <Button
                            component={RouterLink}
                            to="../permit"
                            color="inherit"
                            size="small"
                          >
                            {t('Upload permit')}
                          </Button>
                        }
                      >
                        {t('Record the mission flight document in Step 1 before starting the session.')}
                      </Alert>
                    )}

                    {!isCompletedPreFlight && hasPermit && !isPermitApproved && (
                      <Alert
                        severity={permitVerificationStatus === 'REJECTED' ? 'error' : 'warning'}
                        action={
                          <Button
                            component={RouterLink}
                            to="../permit"
                            color="inherit"
                            size="small"
                            sx={{ whiteSpace: 'nowrap' }}
                          >
                            {t('Upload replacement permit')}
                          </Button>
                        }
                      >
                        {permitVerificationStatus === 'REJECTED'
                          ? t('Upload a replacement flight permit before starting the pre-flight checklist.')
                          : t('Upload an updated flight permit in Step 1 before starting the session.')}
                      </Alert>
                    )}

                    {!isCompletedPreFlight && canOperateSession && inspection && (
                      <WeatherSuitabilityCard
                        inspectionId={inspectionId}
                        enabled={canOperateSession && Boolean(inspectionId)}
                      />
                    )}

                    {(() => {
                      const renderSpecGrid = (items: readonly ChecklistSpecItem[]) => (
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                            gap: 1.5,
                          }}
                        >
                          {items.map((spec) => {
                            const checked = isCompletedPreFlight || preFlightChecked.includes(spec.label);
                            return (
                              <Box
                                key={spec.code}
                                role={isCompletedPreFlight ? undefined : 'checkbox'}
                                aria-checked={isCompletedPreFlight ? undefined : checked}
                                tabIndex={isCompletedPreFlight ? undefined : 0}
                                onClick={
                                  isCompletedPreFlight
                                    ? undefined
                                    : () => togglePreFlightItem(spec.label)
                                }
                                onKeyDown={
                                  isCompletedPreFlight
                                    ? undefined
                                    : (e) => {
                                        if (e.key === ' ' || e.key === 'Enter') {
                                          e.preventDefault();
                                          togglePreFlightItem(spec.label);
                                        }
                                      }
                                }
                                sx={{
                                  minHeight: 68,
                                  px: 2,
                                  py: 1.5,
                                  borderRadius: '10px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 1.5,
                                  border: '1px solid',
                                  borderColor: checked ? 'rgba(22, 163, 74, 0.35)' : 'divider',
                                  bgcolor: 'background.paper',
                                  cursor: isCompletedPreFlight ? 'default' : 'pointer',
                                  transition: 'all 140ms ease',
                                  '&:hover': isCompletedPreFlight
                                    ? undefined
                                    : { borderColor: '#16A34A', bgcolor: 'action.hover' },
                                  '&:focus-visible': {
                                    outline: '2px solid',
                                    outlineColor: 'primary.main',
                                    outlineOffset: 2,
                                  },
                                }}
                              >
                                <CircleSign state={checked ? 'checked' : 'unchecked'} />
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.25 }}>
                                    <Typography
                                      variant="caption"
                                      sx={{
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        color: checked ? '#16A34A' : 'text.secondary',
                                      }}
                                    >
                                      {spec.code}
                                    </Typography>
                                    {spec.referenceThreshold && (
                                      <Typography
                                        variant="caption"
                                        sx={{
                                          fontSize: '0.75rem',
                                          fontWeight: 500,
                                          color: 'text.secondary',
                                        }}
                                      >
                                        · {spec.referenceThreshold}
                                      </Typography>
                                    )}
                                    {!spec.required && (
                                      <Typography
                                        variant="caption"
                                        sx={{
                                          fontSize: '0.75rem',
                                          fontWeight: 500,
                                          color: 'text.secondary',
                                        }}
                                      >
                                        • {t('Optional')}
                                      </Typography>
                                    )}
                                  </Stack>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontSize: '0.9375rem', fontWeight: 500, lineHeight: 1.4, color: 'text.primary' }}
                                  >
                                    {t(spec.label)}
                                  </Typography>
                                </Box>
                              </Box>
                            );
                          })}
                        </Box>
                      );

                      if (requiredPreFlightItems.length > 0 && optionalPreFlightItems.length > 0) {
                        const checkedRequiredCount = isCompletedPreFlight
                          ? requiredPreFlightItems.length
                          : requiredPreFlightItems.filter((item) =>
                              preFlightChecked.includes(item.label),
                            ).length;
                        const checkedOptionalCount = isCompletedPreFlight
                          ? optionalPreFlightItems.length
                          : optionalPreFlightItems.filter((item) =>
                              preFlightChecked.includes(item.label),
                            ).length;

                        return (
                          <Stack spacing={2.5}>
                            <Box>
                              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.25 }}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                                  {t('Required checks')}
                                </Typography>
                                <Chip
                                  size="small"
                                  label={`${checkedRequiredCount}/${requiredPreFlightItems.length}`}
                                  color={checkedRequiredCount === requiredPreFlightItems.length ? 'success' : 'default'}
                                  variant="outlined"
                                />
                              </Stack>
                              {renderSpecGrid(requiredPreFlightItems)}
                            </Box>
                            <Box>
                              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.25 }}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                                  {t('Optional checks')}
                                </Typography>
                                <Chip
                                  size="small"
                                  label={`${checkedOptionalCount}/${optionalPreFlightItems.length}`}
                                  variant="outlined"
                                />
                              </Stack>
                              {renderSpecGrid(optionalPreFlightItems)}
                            </Box>
                          </Stack>
                        );
                      }

                      return renderSpecGrid(preFlightSpecItems);
                    })()}

                    {isCompletedPreFlight ? (
                      parsedPreFlight.remark && (
                        <Box
                          sx={{
                            pt: 1.5,
                            borderTop: '1px dashed',
                            borderColor: 'divider',
                          }}
                        >
                          <Typography variant="body2" color="text.secondary">
                            {parsedPreFlight.remark}
                          </Typography>
                        </Box>
                      )
                    ) : (
                      <form
                        id="pre-flight-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const payload = buildPreFlightPayload();
                          if (!payload) return;
                          startSession.mutate(
                            {
                              preFlightChecklistNote: payload,
                              preFlightChecklistSnapshot: buildChecklistSnapshot(
                                preFlightSpecItems,
                                preFlightChecked,
                              ),
                              ...(preFlightWeatherConditions
                                ? { preFlightConditions: preFlightWeatherConditions }
                                : {}),
                            },
                            {
                              onSuccess: () => {
                                setAdditionalSessionMode(false);
                                if (searchParams.get('newSession') === '1') {
                                  const next = new URLSearchParams(searchParams);
                                  next.delete('newSession');
                                  setSearchParams(next, { replace: true });
                                }
                                setPreFlightChecked([]);
                                setUnsafeWeatherConfirmed(false);
                                setUnsafeWeatherReason('');
                                navigate('../field-session');
                              },
                            },
                          );
                        }}
                      >
                        <Stack spacing={1.5}>
                          {renderUnsafeWeatherOverrideGate()}

                          {!openSession && inspection.status === 'SCHEDULED' && isWindowExpired && (
                            <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                              {t('The scheduled flight window has elapsed. Contact the Manager to reschedule before starting a new session.')}
                            </Alert>
                          )}

                          {!openSession &&
                            inspection.status === 'SCHEDULED' &&
                            !isWindowExpired &&
                            isBeforeScheduledStart && (
                              <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                                {tr(
                                  'Chưa tới giờ hẹn bay. Chính sách hệ thống đang chặn bắt đầu phiên bay sớm.',
                                  'The scheduled start time has not arrived yet. Early field session start is currently blocked by platform policy.',
                                )}
                              </Alert>
                            )}

                          <MutationProblemAlert
                            error={startSession.error}
                            isError={startSession.isError}
                            fallbackMessage={t('Could not start the field session.')}
                          />
                        </Stack>
                      </form>
                    )}
                  </Stack>
                </Paper>
                <Box sx={{ mt: 2 }}>
                  <StepActionBar
                    backTo="../permit"
                    backLabel={t('Flight Permit')}
                    secondaryActions={
                      !isCompletedPreFlight ? (
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          {renderHiddenStartNowTrigger(
                            'inline',
                            'preflight-hidden-start-now-trigger',
                          )}
                          {canOpenWeatherHelp && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="warning"
                              data-testid="unsafe-weather-help-button"
                              onClick={() => setHelpOpen(true)}
                              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
                            >
                              {tr('Báo Manager dời lịch', 'Request reschedule')}
                            </Button>
                          )}
                        </Stack>
                      ) : undefined
                    }
                    primaryAction={
                      isCompletedPreFlight ? (
                        <Button
                          component={RouterLink}
                          to="../field-session"
                          variant="contained"
                          size="medium"
                          endIcon={<ArrowForwardRounded fontSize="small" />}
                          sx={{
                            textTransform: 'none',
                            fontWeight: 600,
                            borderRadius: '8px',
                            px: 2.5,
                            py: 1,
                          }}
                        >
                          {t('Continue to Flight Operation')}
                        </Button>
                      ) : (
                        <LoadingButton
                          type="button"
                          variant="contained"
                          color={requiresUnsafeWeatherOverride ? 'warning' : 'primary'}
                          loading={startSession.isPending}
                          disabled={!canStart || !canStartWithWeatherGate || isBeforeScheduledStart}
                          onClick={() => {
                            const payload = buildPreFlightPayload();
                            if (!payload) return;
                            startSession.mutate(
                              {
                                preFlightChecklistNote: payload,
                                preFlightChecklistSnapshot: buildChecklistSnapshot(
                                  preFlightSpecItems,
                                  preFlightChecked,
                                ),
                                ...(preFlightWeatherConditions
                                  ? { preFlightConditions: preFlightWeatherConditions }
                                  : {}),
                              },
                              {
                                onSuccess: () => {
                                  setAdditionalSessionMode(false);
                                  if (searchParams.get('newSession') === '1') {
                                    const next = new URLSearchParams(searchParams);
                                    next.delete('newSession');
                                    setSearchParams(next, { replace: true });
                                  }
                                  setPreFlightChecked([]);
                                  setUnsafeWeatherConfirmed(false);
                                  setUnsafeWeatherReason('');
                                  navigate('../field-session');
                                },
                              },
                            );
                          }}
                          endIcon={<ArrowForwardRounded fontSize="small" />}
                          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                        >
                          {requiresUnsafeWeatherOverride
                            ? tr('Xác nhận & Bắt đầu', 'Override & Start session')
                            : t('Start session & Continue to Flight')}
                        </LoadingButton>
                      )
                    }
                  />
                </Box>
                </>
              );
            })()}
          </QueryState>
        )}

        {showPostFlightStage && (
          <QueryState
            isLoading={inspectionQuery.isLoading || sessions.isLoading}
            error={inspectionQuery.error ?? sessions.error}
            onRetry={() => {
              void inspectionQuery.refetch();
              void sessions.refetch();
            }}
            loadingLabel={t('Loading post-flight & inspection items…')}
          >
            {inspection && (
              <>
              <Paper
                className="trace-stage-panel"
                variant="outlined"
                sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '10px', bgcolor: 'background.paper' }}
              >
                {(openSession && hasFlightRecord) || canEditCompletedPostFlight ? (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      submitPostFlightStage();
                    }}
                  >
                    <Stack spacing={2.5}>
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1.5}
                        sx={{
                          alignItems: { sm: 'center' },
                          justifyContent: 'space-between',
                          pb: 1.75,
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Box>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                            {isReinspection
                              ? t('Post-flight Completion Checklist')
                              : t('Post-flight & Inspection Items')}
                          </Typography>
                          {canEditCompletedPostFlight && displayCompletedSession?.endedAt && (
                            <Typography variant="caption" color="text.secondary">
                              {formatDateTime(new Date(displayCompletedSession.endedAt))}
                            </Typography>
                          )}
                        </Box>
                      </Stack>

                      {assetInspectionItems.length > 0 && (
                      <Box
                        sx={{
                          p: { xs: 2, sm: 2.5 },
                          borderRadius: '12px',
                          bgcolor: 'background.default',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Stack
                          direction="row"
                          sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.75 }}
                        >
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Typography variant="subtitle2" sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                              {t('Target Building Inspection Items')}
                            </Typography>
                            <Chip
                              size="small"
                              label={`${inspectedAssetItems.length}/${assetInspectionItems.length}`}
                              color={inspectedAssetItems.length === assetInspectionItems.length ? 'success' : 'default'}
                              variant="outlined"
                            />
                          </Stack>
                          <Button
                            size="small"
                            variant="text"
                            onClick={() =>
                              updateInspectedAssetItems(
                                inspectedAssetItems.length === assetInspectionItems.length
                                  ? []
                                  : [...assetInspectionItems],
                              )
                            }
                            sx={{ textTransform: 'none', fontWeight: 600, py: 0.25, minWidth: 0, fontSize: '0.8125rem' }}
                          >
                            {inspectedAssetItems.length === assetInspectionItems.length
                              ? t('Clear all')
                              : t('Check all')}
                          </Button>
                        </Stack>
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                            gap: 1.5,
                          }}
                        >
                          {assetInspectionItems.map((item, idx) => {
                            const checked = inspectedAssetItems.includes(item);
                            const requirementLabel = getItemMediaRequirementLabel(item);
                            return (
                              <Box
                                key={idx}
                                role="checkbox"
                                aria-checked={checked}
                                tabIndex={0}
                                onClick={() => toggleInspectedAssetItem(item)}
                                onKeyDown={(e) => {
                                  if (e.key === ' ' || e.key === 'Enter') {
                                    e.preventDefault();
                                    toggleInspectedAssetItem(item);
                                  }
                                }}
                                sx={{
                                  minHeight: 68,
                                  px: 2,
                                  py: 1.5,
                                  borderRadius: '10px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 1.5,
                                  cursor: 'pointer',
                                  border: '1px solid',
                                  borderColor: checked ? 'rgba(22, 163, 74, 0.35)' : 'divider',
                                  bgcolor: 'background.paper',
                                  transition: 'all 140ms ease',
                                  '&:hover': { borderColor: '#16A34A', bgcolor: 'action.hover' },
                                  '&:focus-visible': {
                                    outline: '2px solid',
                                    outlineColor: 'primary.main',
                                    outlineOffset: 2,
                                  },
                                }}
                              >
                                <CircleSign state={checked ? 'checked' : 'unchecked'} />
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                  <Typography
                                    variant="caption"
                                    sx={{
                                      display: 'block',
                                      fontSize: '0.75rem',
                                      fontWeight: 600,
                                      color: checked ? '#16A34A' : 'text.secondary',
                                      mb: 0.25,
                                    }}
                                  >
                                    {`ITEM-${String(idx + 1).padStart(2, '0')}`}
                                  </Typography>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontSize: '0.9375rem', fontWeight: 500, lineHeight: 1.4, color: 'text.primary' }}
                                  >
                                    {localizeInspectionItemLabel(item, locale)}
                                  </Typography>
                                  <RequiredMediaCaption label={requirementLabel} />
                                </Box>
                              </Box>
                            );
                          })}
                        </Box>
                      </Box>
                      )}

                      <Box
                        sx={{
                          p: { xs: 2, sm: 2.5 },
                          borderRadius: '12px',
                          bgcolor: 'background.default',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Stack
                          direction="row"
                          sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.75 }}
                        >
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography variant="subtitle2" sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                              {t('Post-flight completion checklist')}
                            </Typography>
                            <Chip
                              size="small"
                              label={`${postFlightChecked.length}/${postFlightSpecItems.length}`}
                              color={postFlightChecked.length === postFlightSpecItems.length ? 'success' : 'default'}
                              variant="outlined"
                            />
                            {requiredPostFlightItems.length === 0 && (
                              <Chip size="small" label={t('Optional')} variant="outlined" />
                            )}
                          </Stack>
                          <Button
                            size="small"
                            variant="text"
                            onClick={() =>
                              setPostFlightChecked(
                                allPostFlightChecked ? [] : [...postFlightItems],
                              )
                            }
                            sx={{ textTransform: 'none', fontWeight: 600, py: 0.25, minWidth: 0, fontSize: '0.8125rem' }}
                          >
                            {allPostFlightChecked ? t('Clear all') : t('Check all')}
                          </Button>
                        </Stack>
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                            gap: 1.5,
                          }}
                        >
                          {postFlightSpecItems.map((spec) => {
                            const checked = postFlightChecked.includes(spec.label);
                            return (
                              <Box
                                key={spec.code}
                                role="checkbox"
                                aria-checked={checked}
                                tabIndex={0}
                                onClick={() => togglePostFlightItem(spec.label)}
                                onKeyDown={(e) => {
                                  if (e.key === ' ' || e.key === 'Enter') {
                                    e.preventDefault();
                                    togglePostFlightItem(spec.label);
                                  }
                                }}
                                sx={{
                                  minHeight: 68,
                                  px: 2,
                                  py: 1.5,
                                  borderRadius: '10px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 1.5,
                                  cursor: 'pointer',
                                  border: '1px solid',
                                  borderColor: checked ? 'rgba(22, 163, 74, 0.35)' : 'divider',
                                  bgcolor: 'background.paper',
                                  transition: 'all 140ms ease',
                                  '&:hover': { borderColor: '#16A34A', bgcolor: 'action.hover' },
                                  '&:focus-visible': {
                                    outline: '2px solid',
                                    outlineColor: 'primary.main',
                                    outlineOffset: 2,
                                  },
                                }}
                              >
                                <CircleSign state={checked ? 'checked' : 'unchecked'} />
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.25 }}>
                                    <Typography
                                      variant="caption"
                                      sx={{
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        color: checked ? '#16A34A' : 'text.secondary',
                                      }}
                                    >
                                      {spec.code}
                                    </Typography>
                                    {spec.referenceThreshold && (
                                      <Typography
                                        variant="caption"
                                        sx={{
                                          fontSize: '0.75rem',
                                          fontWeight: 500,
                                          color: 'text.secondary',
                                        }}
                                      >
                                        · {spec.referenceThreshold}
                                      </Typography>
                                    )}
                                    {requiredPostFlightItems.length > 0 && !spec.required && (
                                      <Typography
                                        variant="caption"
                                        sx={{
                                          fontSize: '0.75rem',
                                          fontWeight: 500,
                                          color: 'text.secondary',
                                        }}
                                      >
                                        • {t('Optional')}
                                      </Typography>
                                    )}
                                  </Stack>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontSize: '0.9375rem', fontWeight: 500, lineHeight: 1.4, color: 'text.primary' }}
                                  >
                                    {t(spec.label)}
                                  </Typography>
                                </Box>
                              </Box>
                            );
                          })}
                        </Box>
                      </Box>

                      <MutationProblemAlert
                        error={canEditCompletedPostFlight ? updatePostFlight.error : outcome.error}
                        isError={canEditCompletedPostFlight ? updatePostFlight.isError : outcome.isError}
                        fallbackMessage={
                          canEditCompletedPostFlight
                            ? t('Could not update the post-flight checklist.')
                            : t('Could not record the session outcome.')
                        }
                      />
                    </Stack>
                  </form>
                ) : canContinueToEvidence ? (
                  <Stack spacing={2.5}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.5}
                      sx={{
                        alignItems: { sm: 'center' },
                        justifyContent: 'space-between',
                        pb: 1.75,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                          {t('Post-flight & Inspection Items verified')}
                        </Typography>
                        {displayCompletedSession?.endedAt && (
                          <Typography variant="caption" color="text.secondary">
                            {formatDateTime(new Date(displayCompletedSession.endedAt))}
                          </Typography>
                        )}
                      </Box>
                    </Stack>

                    {isInspector && !isReviewerRoute && isPostFlightLocked && (
                      <Alert severity="info" sx={{ borderRadius: '10px' }}>
                        {t(
                          'Post-flight checklist is locked because the report is submitted for review or completed.',
                        )}
                      </Alert>
                    )}

                    {assetInspectionItems.length > 0 && (
                      <ChecklistNoteDisplay
                        title={t('Target Building Inspection Items')}
                        rawNote={buildBuildingItemsOnlyNote(displayCompletedSession?.outcomeNotes)}
                        fallbackItems={assetInspectionItems}
                        itemCodePrefix="ITEM"
                        getItemSubtitle={getItemMediaRequirementLabel}
                      />
                    )}

                    <ChecklistNoteDisplay
                      title={t('Post-flight completion checklist')}
                      rawNote={buildPostFlightOnlyNote(
                        displayCompletedSession?.outcomeNotes,
                        displayCompletedSession?.postFlightChecklistSnapshot,
                      )}
                      fallbackItems={postFlightItems}
                      itemCodePrefix="PO"
                    />
                  </Stack>
                ) : openSession && !hasFlightRecord ? (
                  <Stack spacing={2}>
                    <Alert
                      severity="info"
                      action={
                        <Button
                          component={RouterLink}
                          to="../field-session"
                          color="inherit"
                          size="small"
                        >
                          {t('Go to Flight Operation')}
                        </Button>
                      }
                    >
                      {t(
                        'Record the flight using live telemetry, an imported flight log, or a manual declaration before completing the post-flight checklist.',
                      )}
                    </Alert>
                    {assetInspectionItems.length > 0 && (
                      <ChecklistNoteDisplay
                        title={t('Target Building Inspection Items')}
                        rawNote=""
                        fallbackItems={assetInspectionItems}
                        itemCodePrefix="ITEM"
                        pendingUnchecked
                        getItemSubtitle={getItemMediaRequirementLabel}
                      />
                    )}
                    <ChecklistNoteDisplay
                      title={t('Post-flight completion checklist')}
                      rawNote=""
                      fallbackItems={postFlightItems}
                      itemCodePrefix="PO"
                      pendingUnchecked
                    />
                  </Stack>
                ) : (
                  <Stack spacing={2}>
                    <Alert
                      severity="info"
                      action={
                        <Button
                          component={RouterLink}
                          to="../pre-flight"
                          color="inherit"
                          size="small"
                        >
                          {t('Go to Pre-flight')}
                        </Button>
                      }
                    >
                      {t('Start the field session in Step 2 & Step 3 before completing the post-flight checklist.')}
                    </Alert>
                    {assetInspectionItems.length > 0 && (
                      <ChecklistNoteDisplay
                        title={t('Target Building Inspection Items')}
                        rawNote=""
                        fallbackItems={assetInspectionItems}
                        itemCodePrefix="ITEM"
                        pendingUnchecked
                        getItemSubtitle={getItemMediaRequirementLabel}
                      />
                    )}
                    <ChecklistNoteDisplay
                      title={t('Post-flight completion checklist')}
                      rawNote=""
                      fallbackItems={postFlightItems}
                      itemCodePrefix="PO"
                      pendingUnchecked
                    />
                  </Stack>
                )}
              </Paper>
              <Box sx={{ mt: 2 }}>
                <StepActionBar
                  backTo="../field-session"
                  backLabel={t('Flight Operation')}
                  primaryAction={
                    (openSession && hasFlightRecord) || canEditCompletedPostFlight ? (
                      <LoadingButton
                        type="button"
                        variant="contained"
                        color="success"
                        loading={canEditCompletedPostFlight ? updatePostFlight.isPending : outcome.isPending}
                        disabled={hasIncompleteRequiredChecks}
                        onClick={submitPostFlightStage}
                        endIcon={<ArrowForwardRounded fontSize="small" />}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                      >
                        {canEditCompletedPostFlight
                          ? isReinspection
                            ? t('Save changes & Continue to Defect Verification')
                            : t('Save changes & Continue to Evidence')
                          : isReinspection
                            ? t('Complete session & Continue to Defect Verification')
                            : t('Complete session & Continue to Evidence')}
                      </LoadingButton>
                    ) : canContinueToEvidence ? (
                      <Button
                        component={RouterLink}
                        to={isReinspection ? '../findings' : '../evidence'}
                        variant="contained"
                        endIcon={<ArrowForwardRounded fontSize="small" />}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 650 }}
                      >
                        {isReinspection ? t('Continue to Defect Verification') : t('Continue to evidence')}
                      </Button>
                    ) : undefined
                  }
                />
              </Box>
              </>
            )}
          </QueryState>
        )}

        {showFlightStage && (
        <QueryState
          isLoading={sessions.isLoading}
          error={sessions.error}
          onRetry={() => void sessions.refetch()}
          loadingLabel={t('Loading field sessions…')}
        >
          {inspection && (
            <>
            <Paper
              className="trace-stage-panel"
              variant="outlined"
              sx={{
                p: { xs: 2.5, sm: 3.5 },
                borderRadius: '12px',
                bgcolor: 'background.paper',
              }}
            >
              <Stack spacing={3}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={2}
                  sx={{
                    alignItems: { sm: 'center' },
                    justifyContent: 'space-between',
                    pb: 2,
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontSize: '1.0625rem', fontWeight: 600, color: 'text.primary' }}>
                      {openSession
                        ? t('Flight operations in progress')
                        : canContinueToEvidence
                          ? t('Flight operations complete')
                          : t('No active flight')}
                    </Typography>
                    {(openSession?.startedAt ||
                      (canContinueToEvidence &&
                        Boolean(displayCompletedSession?.outcomeNotes) &&
                        !displayCompletedSession?.outcomeNotes?.includes('[✓]')) ||
                      (!openSession && !canContinueToEvidence)) && (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                        {openSession?.startedAt
                          ? pastFlights.length > 0
                            ? `${recordedFlightCount} ${recordedFlightCount === 1 ? tr('chuyến bay đã ghi nhận', 'recorded flight') : tr('chuyến bay đã ghi nhận', 'recorded flights')}`
                            : `${t('Started')} ${formatDateTime(new Date(openSession.startedAt))}`
                          : canContinueToEvidence
                            ? displayCompletedSession?.outcomeNotes
                            : !hasPermit
                              ? t('Upload the flight permit first.')
                              : t('Complete the pre-flight check first.')}
                      </Typography>
                    )}
                  </Box>

                  {openSession && canOperateSession && (
                    <Button
                      variant="outlined"
                      size="medium"
                      color="error"
                      onClick={() => openOutcomeDialog(openSession, 'abort')}
                      sx={{
                        borderRadius: '8px',
                        px: 2,
                        py: 1,
                        fontWeight: 600,
                        textTransform: 'none',
                        flexShrink: 0,
                      }}
                    >
                      {t('Abort session')}
                    </Button>
                  )}
                </Stack>

                {!openSession && !canContinueToEvidence && inspection.reassignmentRequired && (
                  <Alert severity="error">
                    {t('This inspection was declined and requires Manager reassignment before starting a field session.')}
                    {inspection.declineReason ? ` (${t('Reason')}: ${inspection.declineReason})` : ''}
                  </Alert>
                )}

                {!openSession &&
                  !canContinueToEvidence &&
                  inspection.status === 'SCHEDULED' &&
                  !inspection.reassignmentRequired &&
                  isWindowExpired && (
                    <Alert severity="warning">
                      {t('The scheduled flight window has elapsed. Contact the Manager to reschedule before starting a new session.')}
                    </Alert>
                  )}

                {openSession?.status === 'IN_PROGRESS' && (() => {
                  const hasFlightTarget = !(
                    Array.isArray(openSession.flights) && openSessionFlights.length === 0
                  );
                  const createFlightErrorCode = getProblemCode(createFlight.error);
                  const isPermitNotYetValid = Boolean(
                    inspection.flightPermitValidFrom &&
                      new Date(inspection.flightPermitValidFrom).getTime() > nowMs,
                  );
                  const showHiddenFlightStartNow =
                    canOperateSession &&
                    inspection.flightPermitVerificationStatus === 'APPROVED' &&
                    (isPermitNotYetValid ||
                      createFlightErrorCode === 'FLIGHT_PERMIT_NOT_YET_VALID');
                  return (
                  <>
                    <Paper
                      variant="outlined"
                      sx={{ borderRadius: '10px', overflow: 'hidden' }}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.25 }}
                      >
                        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                          {tr('Chuyến bay', 'Flights')}
                        </Typography>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
                          {showHiddenFlightStartNow && (
                            <Tooltip title={t('Start now')} enterDelay={300}>
                              <span>
                                <IconButton
                                  size="small"
                                  aria-label={t('Start now')}
                                  data-testid="flights-hidden-start-now-trigger"
                                  tabIndex={-1}
                                  disabled={startPermitNow.isPending}
                                  onClick={() =>
                                    startPermitNow.mutate(openSession.id, {
                                      onSuccess: () => {
                                        createFlight.reset();
                                      },
                                    })
                                  }
                                  sx={{
                                    width: 22,
                                    height: 22,
                                    p: 0,
                                    opacity: 0.14,
                                    transition: 'opacity 160ms ease, transform 160ms ease',
                                    '&:hover, &:focus-visible': {
                                      opacity: 0.95,
                                      transform: 'scale(1.15)',
                                      bgcolor: 'rgba(16, 185, 129, 0.14)',
                                    },
                                  }}
                                >
                                  <Box
                                    sx={{
                                      width: 7,
                                      height: 7,
                                      borderRadius: '50%',
                                      bgcolor: '#10B981',
                                    }}
                                  />
                                </IconButton>
                              </span>
                            </Tooltip>
                          )}
                          {canOperateSession && (openSessionFlights.length > 0 || pastFlights.length > 0) && (
                            <LoadingButton
                              size="small"
                              variant="outlined"
                              color="inherit"
                              loading={createFlight.isPending}
                              disabled={deleteFlight.isPending}
                              onClick={() =>
                                handleAddFlightClick(
                                  openSession,
                                  openSessionFlights,
                                  getEffectiveNowMs(),
                                )
                              }
                              sx={{
                                textTransform: 'none',
                                borderRadius: '8px',
                                borderColor: 'divider',
                                flexShrink: 0,
                              }}
                            >
                              {tr('Thêm chuyến bay', 'Add flight')}
                            </LoadingButton>
                          )}
                        </Stack>
                      </Stack>

                      {createFlight.isError && (
                        <Box sx={{ px: 2, pb: 1.25 }}>
                          <MutationProblemAlert
                            error={createFlight.error}
                            isError
                            fallbackMessage={tr('Không thể tạo chuyến bay.', 'Could not add the flight.')}
                          />
                        </Box>
                      )}
                      {startPermitNow.isError && (
                        <Box sx={{ px: 2, pb: 1.25 }}>
                          <MutationProblemAlert
                            error={startPermitNow.error}
                            isError
                            fallbackMessage={t('Could not start the field session.')}
                          />
                        </Box>
                      )}

                      {!hasFlightTarget && pastFlights.length === 0 && (
                        <Stack
                          spacing={1.5}
                          sx={{
                            alignItems: 'center',
                            textAlign: 'center',
                            px: 2,
                            py: 4,
                            borderTop: '1px solid',
                            borderColor: 'divider',
                          }}
                        >
                          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                            {tr('Chưa có chuyến bay nào', 'No flights yet')}
                          </Typography>
                          {canOperateSession && (
                            <LoadingButton
                              size="small"
                              variant="outlined"
                              color="inherit"
                              loading={createFlight.isPending}
                              disabled={deleteFlight.isPending}
                              onClick={() => createFlight.mutate(openSession.id)}
                              sx={{
                                textTransform: 'none',
                                borderRadius: '8px',
                                borderColor: 'divider',
                                fontWeight: 600,
                              }}
                            >
                              {tr('Thêm chuyến bay', 'Add flight')}
                            </LoadingButton>
                          )}
                        </Stack>
                      )}

                      {(openSessionFlights.length > 0 || pastFlights.length > 0) && (
                        <Box
                          component="ul"
                          sx={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 1,
                            m: 0,
                            px: 2,
                            pb: 1.5,
                            listStyle: 'none',
                          }}
                        >
                          {[
                            ...pastFlights,
                            ...openSessionFlights.map((flight) => ({ flight, session: openSession })),
                          ].map(({ flight, session }) => {
                            const current = session.id === openSession.id;
                            const selected = current && flight.id === activeSessionFlight?.id;
                            const noReport = !current && !hasFlightTelemetry(flight);
                            const isAbortedFlight = flight.flightFinalState === 'ABORTED';
                            return (
                              <Box
                                component="li"
                                key={flight.id}
                                sx={{
                                  maxWidth: '100%',
                                  display: 'flex',
                                  alignItems: 'center',
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  borderRadius: '8px',
                                  bgcolor: selected ? 'action.selected' : 'background.paper',
                                }}
                              >
                                <ButtonBase
                                  aria-pressed={current ? selected : undefined}
                                  aria-haspopup={current ? undefined : 'dialog'}
                                  disabled={noReport}
                                  onClick={() => current ? setSelectedFlightId(flight.id) : setHistoryFlightId(flight.id)}
                                  sx={{
                                    minWidth: 0,
                                    minHeight: 48,
                                    px: 1.5,
                                    py: 0.75,
                                    borderRadius: '7px',
                                    justifyContent: 'flex-start',
                                    textAlign: 'left',
                                    '&:hover': { bgcolor: 'action.hover' },
                                    '&.Mui-focusVisible': {
                                      outline: '2px solid',
                                      outlineColor: 'text.secondary',
                                      outlineOffset: -2,
                                    },
                                  }}
                                >
                                  <Stack
                                    component="span"
                                    spacing={0.25}
                                  >
                                    <Typography
                                      component="span"
                                      variant="body2"
                                      sx={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 0.75,
                                        fontWeight: 600,
                                        overflowWrap: 'anywhere',
                                      }}
                                    >
                                      {flightTitle(flight)}
                                      {isAbortedFlight && (
                                        <Typography component="span" variant="caption" sx={{ color: 'error.main', fontWeight: 600 }}>
                                          {tr('Đã hủy', 'Aborted')}
                                        </Typography>
                                      )}
                                      {!current && hasFlightTelemetry(flight) && (
                                        <Typography component="span" variant="caption" color="text.secondary">
                                          {tr('Xem báo cáo', 'View report')}
                                        </Typography>
                                      )}
                                      {flight.hasFlightReport && !isAbortedFlight && (
                                        <CheckCircleRounded
                                          titleAccess={tr('Đã ghi nhận báo cáo chuyến bay', 'Flight report recorded')}
                                          sx={{ fontSize: '1rem', color: 'text.secondary', flexShrink: 0 }}
                                        />
                                      )}
                                    </Typography>
                                    <Typography
                                      component="span"
                                      variant="caption"
                                      color="text.secondary"
                                      sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
                                    >
                                      {flightDateTime(flight)}
                                    </Typography>
                                  </Stack>
                                </ButtonBase>
                                {current && isInspector && (
                                  <Tooltip title={tr('Xóa chuyến bay', 'Delete flight')}>
                                    <Box component="span" sx={{ display: 'inline-flex', mr: 0.5 }}>
                                      <IconButton
                                        size="small"
                                        aria-label={`${tr('Xóa', 'Delete')} ${flightTitle(flight)}`}
                                        disabled={createFlight.isPending || deleteFlight.isPending}
                                        onClick={() => {
                                          deleteFlight.reset();
                                          setFlightToDelete(flight);
                                        }}
                                        sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                                      >
                                        <DeleteOutlineRounded fontSize="small" />
                                      </IconButton>
                                    </Box>
                                  </Tooltip>
                                )}
                              </Box>
                            );
                          })}
                        </Box>
                      )}
                    </Paper>

                    {history && (
                      <Dialog open fullWidth maxWidth="lg" onClose={() => setHistoryFlightId(null)}>
                        <DialogTitle>
                          {flightTitle(history.flight)} · {flightDateTime(history.flight)}
                          <Typography component="div" variant="body2" color="text.secondary">
                            {history.flight.flightFinalState === 'ABORTED'
                              ? tr('Trạng thái: Đã hủy', 'Status: Aborted')
                              : tr('Trạng thái: Hoàn tất', 'Status: Completed')}
                          </Typography>
                        </DialogTitle>
                        <DialogContent dividers>
                          <FlightOperationsReportView
                            inspectionId={inspectionId}
                            fieldSessionId={history.session.id}
                            flightId={history.flight.id}
                            flights={[history.flight]}
                            sessions={[history.session]}
                            {...reportSharedProps}
                          />
                        </DialogContent>
                        <DialogActions>
                          <Button onClick={() => setHistoryFlightId(null)}>{tr('Đóng', 'Close')}</Button>
                        </DialogActions>
                      </Dialog>
                    )}

                    {assetInspectionItems.length > 0 && (
                      <Box
                        sx={{
                          p: { xs: 2, sm: 2.5 },
                          borderRadius: '12px',
                          bgcolor: 'background.default',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Stack
                          direction="row"
                          spacing={1.5}
                          sx={{
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            mb: 2,
                            flexWrap: 'wrap',
                          }}
                        >
                          <Typography variant="subtitle2" sx={{ fontSize: '0.9375rem', fontWeight: 600, color: 'text.primary' }}>
                            {t('Target Building Inspection Items')}
                          </Typography>
                          <Chip
                            size="small"
                            variant="outlined"
                            label={`${assetInspectionItems.length} ${t('items')}`}
                            sx={{ fontWeight: 600 }}
                          />
                        </Stack>
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                            gap: 1.5,
                          }}
                        >
                          {assetInspectionItems.map((item, idx) => {
                            const requirementLabel = getItemMediaRequirementLabel(item);
                            return (
                              <Box
                                key={idx}
                                sx={{
                                  minHeight: 68,
                                  px: 2,
                                  py: 1.5,
                                  borderRadius: '10px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 1.5,
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  bgcolor: 'background.paper',
                                }}
                              >
                                <Box
                                  component="span"
                                  sx={(theme) => ({
                                    width: 28,
                                    height: 28,
                                    borderRadius: '8px',
                                    bgcolor: alpha(theme.palette.primary.main, 0.12),
                                    color: theme.palette.primary.main,
                                    display: 'grid',
                                    placeItems: 'center',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    fontFamily: 'monospace',
                                    flexShrink: 0,
                                  })}
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </Box>
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      fontSize: '0.9375rem',
                                      fontWeight: 500,
                                      lineHeight: 1.4,
                                      color: 'text.primary',
                                    }}
                                  >
                                    {localizeInspectionItemLabel(item, locale)}
                                  </Typography>
                                  <RequiredMediaCaption label={requirementLabel} />
                                </Box>
                              </Box>
                            );
                          })}
                        </Box>
                      </Box>
                    )}

                    {hasFlightTarget && (
                      <SmartDroneHubTelemetryPanel
                        key={`telemetry:${activeFlightId ?? openSession.id}`}
                        inspectionId={inspectionId}
                        fieldSessionId={openSession.id}
                        flightId={activeFlightId}
                        flightMeta={activeSessionFlight}
                        hasFlightTarget
                        sessionActive
                        hasFlightReport={selectedFlightHasReport}
                        telemetrySource={openSession.telemetrySource}
                        assetName={inspection.assetName}
                        assetLatitude={inspection.assetLatitude}
                        assetLongitude={inspection.assetLongitude}
                        assetBoundaryPolygon={inspection.assetBoundaryPolygon}
                        onTelemetryChange={setLiveTelemetry}
                        onFlightCompleted={() => setCompletedFlight({ sessionId: openSession.id, flightId: activeFlightId })}
                      />
                    )}
                    {selectedFlightHasReport && (
                      <FlightOperationsReportView
                        key={`report:${activeFlightId ?? openSession.id}`}
                        inspectionId={inspectionId}
                        fieldSessionId={openSession.id}
                        flightId={activeFlightId}
                        flights={openSessionFlights}
                        sessions={items}
                        {...reportSharedProps}
                        collapsible
                      />
                    )}
                  </>
                  );
                })()}
                {!openSession &&
                  inspection.status === 'FIELD_COMPLETED' &&
                  latestCompletedSession && (
                    <SmartDroneHubTelemetryPanel
                      inspectionId={inspectionId}
                      fieldSessionId={latestCompletedSession.id}
                      sessionActive={false}
                      allowFlightLogImport
                      hasFlightReport={Boolean(
                        latestCompletedSession.hasFlightReport || latestCompletedSession.telemetrySource,
                      )}
                      telemetrySource={latestCompletedSession.telemetrySource}
                    />
                  )}
                {!openSession && !canContinueToEvidence && stage === 'flight' && assetInspectionItems.length > 0 && (
                  <ChecklistNoteDisplay
                    title={t('Target Building Inspection Items')}
                    rawNote=""
                    fallbackItems={assetInspectionItems}
                    itemCodePrefix="ITEM"
                    pendingUnchecked={!canContinueToEvidence}
                    getItemSubtitle={getItemMediaRequirementLabel}
                  />
                )}
                {!openSession &&
                  latestSession?.startedAt &&
                  (latestSession.status === 'FIELD_COMPLETED' ||
                    latestSession.status === 'ABORTED') && (
                    <FlightOperationsReportView
                      inspectionId={inspectionId}
                      fieldSessionId={latestSession.id}
                      flights={allInspectionFlights}
                      sessions={items}
                      {...reportSharedProps}
                      collapsible
                    />
                  )}

                {!stage && (openSession ?? latestSession)?.preFlightChecklistNote && (
                  <ChecklistNoteDisplay
                    title={t('Pre-flight safety checklist')}
                    rawNote={(openSession ?? latestSession)?.preFlightChecklistNote ?? ''}
                  />
                )}

                {!stage &&
                  !openSession &&
                  latestSession?.outcomeNotes &&
                  (latestSession.outcomeNotes.includes('[✓]') ||
                    latestSession.outcomeNotes.includes('[!]')) && (
                    <ChecklistNoteDisplay
                      title={t('Post-flight completion checklist')}
                      rawNote={buildPostFlightOnlyNote(
                        latestSession.outcomeNotes,
                        latestSession.postFlightChecklistSnapshot,
                      )}
                      itemCodePrefix="PO"
                    />
                  )}

                <MutationProblemAlert
                  error={startSession.error}
                  isError={startSession.isError}
                  fallbackMessage={t('Could not start the field session.')}
                />
                <MutationProblemAlert
                  error={outcome.error}
                  isError={outcome.isError}
                  fallbackMessage={t('Could not record the session outcome.')}
                />
              </Stack>
            </Paper>
            <Box sx={{ mt: 2 }}>
              <StepActionBar
                backTo={
                  stage === 'flight'
                    ? openSession || canContinueToEvidence || hasPermit
                      ? '../pre-flight'
                      : '../permit'
                    : undefined
                }
                backLabel={
                  stage === 'flight'
                    ? openSession || canContinueToEvidence || hasPermit
                      ? t('Pre-flight Check')
                      : t('Upload Flight Permit')
                    : undefined
                }
                secondaryActions={
                  !openSession && canContinueToEvidence && stage === 'flight' ? (
                    <Button
                      component={RouterLink}
                      to="../post-flight"
                      variant="outlined"
                      size="medium"
                      sx={{ borderRadius: '8px', px: 2, py: 1, fontWeight: 600, textTransform: 'none' }}
                    >
                      {!isPostFlightLocked && canOperateSession
                        ? t('Edit Post-flight & Items')
                        : t('View Post-flight & Items')}
                    </Button>
                  ) : undefined
                }
                primaryAction={
                  openSession ? (
                    stage === 'flight' ? (
                      <Button
                        variant="contained"
                        size="medium"
                        color="primary"
                        disabled={!canProceedToPostFlight}
                        onClick={() => navigate('../post-flight')}
                        endIcon={<ArrowForwardRounded fontSize="small" />}
                        sx={{
                          borderRadius: '8px',
                          px: 2.5,
                          py: 1,
                          fontWeight: 600,
                          textTransform: 'none',
                        }}
                      >
                        {isReinspection
                          ? t('Continue to Post-flight Check')
                          : t('Continue to Post-flight & Items')}
                      </Button>
                    ) : (
                      <Button
                        variant="contained"
                        size="medium"
                        color="success"
                        onClick={() => openOutcomeDialog(openSession, 'complete')}
                        sx={{
                          borderRadius: '8px',
                          px: 2.5,
                          py: 1,
                          fontWeight: 600,
                          textTransform: 'none',
                        }}
                      >
                        {t('Complete session')}
                      </Button>
                    )
                  ) : canContinueToEvidence ? (
                    <Button
                      component={RouterLink}
                      to={isReinspection ? '../findings' : '../evidence'}
                      variant="contained"
                      size="medium"
                      endIcon={<ArrowForwardRounded fontSize="small" />}
                      sx={{ borderRadius: '8px', px: 2.5, py: 1, fontWeight: 600, textTransform: 'none' }}
                    >
                      {isReinspection ? t('Continue to Defect Verification') : t('Continue to evidence')}
                    </Button>
                  ) : stage === 'flight' ? (
                    canOperateSession ? (
                      isWindowExpired ? (
                        <Button
                          component={RouterLink}
                          to={getSectionPath('operations', 'inspections')}
                          variant="outlined"
                          size="medium"
                          sx={{ borderRadius: '8px', px: 2.5, py: 1, fontWeight: 600, textTransform: 'none' }}
                        >
                          {t('Back to Inspections')}
                        </Button>
                      ) : (
                        <Button
                          component={RouterLink}
                          to={hasPermit ? '../pre-flight' : '../permit'}
                          variant="contained"
                          size="medium"
                          endIcon={<ArrowForwardRounded fontSize="small" />}
                          sx={{ borderRadius: '8px', px: 2.5, py: 1, fontWeight: 600, textTransform: 'none' }}
                        >
                          {hasPermit ? t('Go to Pre-flight Check') : t('Upload Flight Permit')}
                        </Button>
                      )
                    ) : undefined
                  ) : (
                    <LoadingButton
                      variant="contained"
                      size="medium"
                      loading={startSession.isPending}
                      disabled={!canStart}
                      onClick={handleOpenStart}
                      sx={{ borderRadius: '8px', px: 2.5, py: 1, fontWeight: 600, textTransform: 'none' }}
                    >
                      {t('Start session')}
                    </LoadingButton>
                  )
                }
              />
            </Box>
            </>
          )}
        </QueryState>
        )}
      </Stack>

      {flightToDelete && (
        <ConfirmDialog
          open
          title={tr('Xóa chuyến bay?', 'Delete flight?')}
          message={tr(
            'Bạn sẽ xóa {flight} và dữ liệu bay đã lưu của chuyến này.',
            'This will delete {flight} and its saved flight data.',
          ).replace('{flight}', flightTitle(flightToDelete))}
          confirmLabel={tr('Xóa chuyến bay', 'Delete flight')}
          cancelLabel={t('Cancel')}
          severity="danger"
          loading={deleteFlight.isPending}
          onCancel={() => setFlightToDelete(null)}
          onConfirm={() => deleteFlight.mutate(flightToDelete)}
        >
          {deleteFlight.isError && (
            <Box sx={{ mt: 1.5 }}>
              <MutationProblemAlert
                error={deleteFlight.error}
                isError
                fallbackMessage={tr('Không thể xóa chuyến bay.', 'Could not delete the flight.')}
              />
            </Box>
          )}
        </ConfirmDialog>
      )}

      <Dialog open={startOpen} onClose={() => setStartOpen(false)} fullWidth maxWidth="sm">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const payload = buildPreFlightPayload();
            if (!payload) return;
            startSession.mutate(
              preFlightWeatherConditions
                ? { preFlightChecklistNote: payload, preFlightConditions: preFlightWeatherConditions }
                : payload,
              {
                onSuccess: () => {
                  setStartOpen(false);
                  setPreFlightChecked([]);
                  setUnsafeWeatherConfirmed(false);
                  setUnsafeWeatherReason('');
                },
              },
            );
          }}
        >
          <DialogTitle sx={{ fontWeight: 700 }}>{t('Start a field session')}</DialogTitle>
          <DialogContent>
            <Stack spacing={1.75} sx={{ mt: 0.5 }}>
              {canOperateSession && (
                <WeatherSuitabilityCard
                  inspectionId={inspectionId}
                  enabled={canOperateSession && startOpen}
                />
              )}
              <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.75 }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {t('Pre-flight safety checklist')} (
                    {requiredPreFlightItems.length > 0
                      ? `${requiredPreFlightItems.filter((item) => preFlightChecked.includes(item.label)).length}/${requiredPreFlightItems.length} ${t('required')}`
                      : `${preFlightChecked.length}/${preFlightItems.length}`}
                    )
                  </Typography>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() =>
                      setPreFlightChecked(
                        allPreFlightChecked ? [] : [...preFlightItems],
                      )
                    }
                    sx={{ textTransform: 'none', fontWeight: 600, py: 0 }}
                  >
                    {allPreFlightChecked ? t('Clear all') : t('Check all')}
                  </Button>
                </Stack>
                <Stack spacing={0.25}>
                  {preFlightSpecItems.map((spec) => {
                    const checked = preFlightChecked.includes(spec.label);
                    return (
                      <FormControlLabel
                        key={spec.code}
                        sx={{ m: 0, alignItems: 'center' }}
                        control={
                          <Checkbox
                            size="small"
                            checked={checked}
                            onChange={() => togglePreFlightItem(spec.label)}
                          />
                        }
                        label={
                          <Typography variant="body2">
                            {t(spec.label)}
                            {!spec.required ? ` (${t('Optional')})` : ''}
                          </Typography>
                        }
                      />
                    );
                  })}
                </Stack>
              </Paper>

              {renderUnsafeWeatherOverrideGate()}
              {isBeforeScheduledStart && (
                <Alert severity="warning">
                  {tr(
                    'Chưa tới giờ hẹn bay. Chính sách hệ thống đang chặn bắt đầu phiên bay sớm.',
                    'The scheduled start time has not arrived yet. Early field session start is currently blocked by platform policy.',
                  )}
                </Alert>
              )}
              <Alert severity="info">
                {t('Starting records the Inspector’s session in software. It does not arm the aircraft or grant flight authorization.')}
              </Alert>
              <MutationProblemAlert
                error={startSession.error}
                isError={startSession.isError}
                fallbackMessage={t('Could not start the field session.')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
            <Button onClick={() => setStartOpen(false)}>{t('Cancel')}</Button>
            {renderHiddenStartNowTrigger('modal', 'modal-hidden-start-now-trigger')}
            {canOpenWeatherHelp && (
              <Button
                size="small"
                variant="outlined"
                color="warning"
                onClick={() => {
                  setStartOpen(false);
                  setHelpOpen(true);
                }}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                {tr('Báo Manager dời lịch', 'Request reschedule')}
              </Button>
            )}
            <LoadingButton
              type="submit"
              variant="contained"
              color={requiresUnsafeWeatherOverride ? 'warning' : 'primary'}
              loading={startSession.isPending}
              disabled={!canStartWithWeatherGate || isBeforeScheduledStart}
            >
              {requiresUnsafeWeatherOverride
                ? tr('Xác nhận & Bắt đầu', 'Override & Start')
                : t('Start session')}
            </LoadingButton>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(outcomeTarget)}
        onClose={() => setOutcomeTarget(null)}
        fullWidth
        maxWidth="sm"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!outcomeTarget) return;
            const payload = buildOutcomePayload();
            if (!payload) return;
            const wasAbort = outcomeTarget.kind === 'abort';
            const abortedSessionId = outcomeTarget.session.id;
            const hadOtherCompletedSession = items.some(
              (s) => s.id !== abortedSessionId && s.status === 'FIELD_COMPLETED',
            );
            outcome.mutate(
              {
                sessionId: abortedSessionId,
                outcome: outcomeTarget.kind,
                reason: payload,
              },
              {
                onSuccess: () => {
                  setOutcomeTarget(null);
                  if (wasAbort && stage === 'flight' && !hadOtherCompletedSession) {
                    const expiredAtAbort = Boolean(
                      inspection?.plannedEndAt &&
                        new Date(inspection.plannedEndAt).getTime() < getEffectiveNowMs(),
                    );
                    if (expiredAtAbort) {
                      navigate(getSectionPath('operations', 'inspections'));
                    } else {
                      navigate('../pre-flight');
                    }
                  }
                },
              },
            );
          }}
        >
          <DialogTitle sx={{ px: 3, pt: 2.5, pb: 1.75 }}>
            {outcomeTarget?.kind === 'abort' ? (
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 38,
                    height: 38,
                    borderRadius: '10px',
                    bgcolor: 'rgba(220, 38, 38, 0.1)',
                    color: 'error.main',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ReportProblemOutlined fontSize="small" />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                    {t('Abort flight session')}
                  </Typography>
                </Box>
              </Stack>
            ) : (
              <Typography component="span" variant="subtitle1" sx={{ fontWeight: 700 }}>
                {t('Complete the session')}
              </Typography>
            )}
          </DialogTitle>
          <DialogContent dividers sx={{ px: 3, py: 2.5 }}>
            <Stack spacing={2}>
              {outcomeTarget?.kind === 'complete' ? (
                <Stack spacing={1.5}>
                  {assetInspectionItems.length > 0 && (
                    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
                      <Stack
                        direction="row"
                        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.75 }}
                      >
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          {t('Inspected Building Items')} ({inspectedAssetItems.length}/{assetInspectionItems.length})
                        </Typography>
                        <Button
                          size="small"
                          variant="text"
                          onClick={() =>
                            updateInspectedAssetItems(
                              inspectedAssetItems.length === assetInspectionItems.length
                                ? []
                                : [...assetInspectionItems],
                            )
                          }
                          sx={{ textTransform: 'none', fontWeight: 600, py: 0 }}
                        >
                          {inspectedAssetItems.length === assetInspectionItems.length
                            ? t('Clear all')
                            : t('Check all')}
                        </Button>
                      </Stack>
                      <Stack spacing={0.25}>
                        {assetInspectionItems.map((item) => {
                          const checked = inspectedAssetItems.includes(item);
                          const requirementLabel = getItemMediaRequirementLabel(item);
                          return (
                            <FormControlLabel
                              key={item}
                              sx={{ m: 0, alignItems: 'center' }}
                              control={
                                <Checkbox
                                  size="small"
                                  color="primary"
                                  checked={checked}
                                  onChange={() => toggleInspectedAssetItem(item)}
                                />
                              }
                              label={
                                <Box>
                                  <Typography variant="body2">
                                    {localizeInspectionItemLabel(item, locale)}
                                  </Typography>
                                  <RequiredMediaCaption label={requirementLabel} />
                                </Box>
                              }
                            />
                          );
                        })}
                      </Stack>
                    </Paper>
                  )}

                  <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
                    <Stack
                      direction="row"
                      sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.75 }}
                    >
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          {t('Post-flight completion checklist')} ({postFlightChecked.length}/{postFlightItems.length})
                        </Typography>
                        {requiredPostFlightItems.length === 0 && (
                          <Chip size="small" label={t('Optional')} variant="outlined" />
                        )}
                      </Stack>
                      <Button
                        size="small"
                        variant="text"
                        onClick={() =>
                          setPostFlightChecked(
                            allPostFlightChecked ? [] : [...postFlightItems],
                          )
                        }
                        sx={{ textTransform: 'none', fontWeight: 600, py: 0 }}
                      >
                        {allPostFlightChecked ? t('Clear all') : t('Check all')}
                      </Button>
                    </Stack>
                    <Stack spacing={0.25}>
                      {postFlightItems.map((item) => {
                        const checked = postFlightChecked.includes(item);
                        return (
                          <FormControlLabel
                            key={item}
                            sx={{ m: 0, alignItems: 'center' }}
                            control={
                              <Checkbox
                                size="small"
                                color="success"
                                checked={checked}
                                onChange={() => togglePostFlightItem(item)}
                              />
                            }
                            label={
                              <Typography variant="body2">
                                {t(item)}
                              </Typography>
                            }
                          />
                        );
                      })}
                    </Stack>
                  </Paper>

                  {requiresCompletionExplanation && (
                    <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {t('Check all target building items to complete')}
                      </Typography>
                      <Typography variant="caption" sx={{ display: 'block', mt: 0.25 }}>
                        {uninspectedAssetItems.length > 0
                          ? `${uninspectedAssetItems.length} ${t('building item(s) not checked')}: ${uninspectedAssetItems.join(', ')}. ${t('Tick all building items above to complete, or abort the session if unable to finish.')}`
                          : t('Verify all required checks above before completing.')}
                      </Typography>
                    </Alert>
                  )}
                </Stack>
              ) : (
                <Stack spacing={2}>
                  {hasFlightRecord && (
                    <Alert
                      severity="warning"
                      variant="outlined"
                      sx={{
                        borderRadius: '10px',
                        alignItems: 'center',
                        py: 0.75,
                        bgcolor: 'rgba(202, 138, 4, 0.06)',
                      }}
                      action={
                        stage === 'flight' ? (
                          <Button
                            size="small"
                            color="warning"
                            variant="text"
                            onClick={() => {
                              setOutcomeTarget(null);
                              navigate('../post-flight');
                            }}
                            sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}
                          >
                            {t('Post-flight')}
                          </Button>
                        ) : undefined
                      }
                    >
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {t('Flight data recorded. Complete in Post-flight instead?')}
                      </Typography>
                    </Alert>
                  )}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                      gap: 1.25,
                    }}
                  >
                    {ABORT_REASON_PRESETS.map((preset) => {
                      const label = t(preset.label);
                      const Icon = preset.icon;
                      const active = abortCategory === preset.label || outcomeReason === label;
                      return (
                        <ButtonBase
                          key={preset.label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            if (active) {
                              setAbortCategory(null);
                              setOutcomeReason('');
                            } else {
                              setAbortCategory(preset.label);
                              setOutcomeReason(label);
                            }
                          }}
                          sx={{
                            minHeight: 46,
                            px: 1.5,
                            py: 1,
                            borderRadius: '10px',
                            border: '1px solid',
                            borderColor: active ? 'error.main' : 'divider',
                            bgcolor: active ? 'rgba(220, 38, 38, 0.06)' : 'background.paper',
                            color: active ? 'error.main' : 'text.primary',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-start',
                            gap: 1.25,
                            textAlign: 'left',
                            transition: 'border-color 150ms ease, background-color 150ms ease',
                            '&:hover': {
                              borderColor: active ? 'error.main' : 'text.secondary',
                              bgcolor: active ? 'rgba(220, 38, 38, 0.08)' : 'action.hover',
                            },
                            '&:focus-visible': {
                              outline: '2px solid',
                              outlineColor: 'primary.main',
                              outlineOffset: 2,
                            },
                          }}
                        >
                          <Icon
                            fontSize="small"
                            sx={{ color: active ? 'error.main' : 'text.secondary', flexShrink: 0 }}
                          />
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: active ? 600 : 500, lineHeight: 1.3 }}
                          >
                            {label}
                          </Typography>
                        </ButtonBase>
                      );
                    })}
                    <ButtonBase
                      type="button"
                      aria-pressed={abortCategory === 'other'}
                      onClick={() => {
                        const presetLabels = ABORT_REASON_PRESETS.map((p) => t(p.label));
                        setAbortCategory('other');
                        if (presetLabels.includes(outcomeReason)) {
                          setOutcomeReason('');
                        }
                        setTimeout(() => abortReasonInputRef.current?.focus(), 0);
                      }}
                      sx={{
                        gridColumn: { xs: 'auto', sm: '1 / -1' },
                        minHeight: 44,
                        px: 1.5,
                        py: 1,
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: abortCategory === 'other' ? 'error.main' : 'divider',
                        bgcolor:
                          abortCategory === 'other'
                            ? 'rgba(220, 38, 38, 0.06)'
                            : 'background.paper',
                        color: abortCategory === 'other' ? 'error.main' : 'text.primary',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        gap: 1.25,
                        textAlign: 'left',
                        transition: 'border-color 150ms ease, background-color 150ms ease',
                        '&:hover': {
                          borderColor:
                            abortCategory === 'other' ? 'error.main' : 'text.secondary',
                          bgcolor:
                            abortCategory === 'other'
                              ? 'rgba(220, 38, 38, 0.08)'
                              : 'action.hover',
                        },
                        '&:focus-visible': {
                          outline: '2px solid',
                          outlineColor: 'primary.main',
                          outlineOffset: 2,
                        },
                      }}
                    >
                      <EditNoteRounded
                        fontSize="small"
                        sx={{
                          color: abortCategory === 'other' ? 'error.main' : 'text.secondary',
                          flexShrink: 0,
                        }}
                      />
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: abortCategory === 'other' ? 600 : 500, lineHeight: 1.3 }}
                      >
                        {t('Other')}
                      </Typography>
                    </ButtonBase>
                  </Box>
                </Stack>
              )}

              {outcomeTarget?.kind === 'abort' && (
                <Alert severity="warning">
                  {tr(
                    'Thao tác này kết thúc toàn bộ phiên, không chỉ chuyến bay đang chọn. Các báo cáo đã ghi nhận vẫn được lưu.',
                    'This ends the entire session, not just the selected flight. Recorded reports are kept.',
                  )}
                </Alert>
              )}
              {outcomeTarget?.kind === 'abort' && (
                <TextField
                  inputRef={abortReasonInputRef}
                  size="small"
                  label={t('Abort reason')}
                  placeholder={t('Add details or another reason…')}
                  required
                  multiline
                  minRows={2}
                  value={outcomeReason}
                  onChange={(event) => {
                    const val = event.target.value;
                    setOutcomeReason(val);
                    const matched = ABORT_REASON_PRESETS.find((p) => t(p.label) === val);
                    setAbortCategory(matched?.label ?? (val.trim() ? 'other' : null));
                  }}
                />
              )}
              <MutationProblemAlert
                error={outcome.error}
                isError={outcome.isError}
                fallbackMessage={t('Could not record the session outcome.')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
            <Button
              color="inherit"
              onClick={() => setOutcomeTarget(null)}
              sx={{ textTransform: 'none', borderRadius: '8px', px: 2 }}
            >
              {t('Cancel')}
            </Button>
            <LoadingButton
              type="submit"
              variant="contained"
              color={outcomeTarget?.kind === 'abort' ? 'error' : 'success'}
              loading={outcome.isPending}
              disabled={!canSubmitOutcome}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                borderRadius: '8px',
                px: 2.25,
                boxShadow: 'none',
              }}
            >
              {outcomeTarget?.kind === 'abort'
                ? t('Abort session')
                : t('Complete session')}
            </LoadingButton>
          </DialogActions>
        </form>
      </Dialog>

      {helpOpen && inspection?.serviceRequestId && inspection?.inspectorId && (
        <Suspense fallback={null}>
          <NeedHelpManagerDialog
            open={helpOpen}
            onClose={() => setHelpOpen(false)}
            inspection={inspection}
            serviceRequestId={inspection.serviceRequestId}
            inspectorId={inspection.inspectorId}
            initialReason="WEATHER_SITE"
          />
        </Suspense>
      )}

      <Dialog
        open={turnaroundOpen}
        onClose={() => setTurnaroundOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!openSession || !allTurnaroundChecked || !isUnsafeWeatherOverrideReady) return;
            const targetSessionId = openSession.id;
            createFlight.mutate(targetSessionId, {
              onSuccess: () => {
                setLastTurnaroundAtMsBySession((prev) => ({
                  ...prev,
                  [targetSessionId]: getEffectiveNowMs(),
                }));
                setTurnaroundOpen(false);
                setTurnaroundChecked([]);
                setUnsafeWeatherConfirmed(false);
                setUnsafeWeatherReason('');
              },
            });
          }}
        >
          <DialogTitle sx={{ fontWeight: 700 }}>
            {tr('Kiểm tra nhanh trước chuyến bay mới', 'Quick turnaround check')}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={1.5} sx={{ mt: 0.5 }}>
              <Typography variant="body2" color="text.secondary">
                {preFlightValidityHours <= 0
                  ? tr(
                      'Vui lòng xác nhận nhanh 3 mục an toàn trước mỗi chuyến bay bổ sung.',
                      'Confirm these 3 quick safety checks before adding another sortie.',
                    )
                  : tr(
                      `Đã quá ${preFlightValidityHours} giờ kể từ lần kiểm tra gần nhất. Vui lòng xác nhận nhanh 3 mục an toàn trước khi thêm chuyến bay.`,
                      `More than ${preFlightValidityHours}h has passed since the last safety check. Confirm these 3 quick checks before adding a flight.`,
                    )}
              </Typography>
              {canOperateSession && (
                <WeatherSuitabilityCard
                  inspectionId={inspectionId}
                  enabled={canOperateSession && turnaroundOpen}
                  compact
                />
              )}
              <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.75 }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {tr('Kiểm tra nhanh', 'Quick check')} ({turnaroundChecked.length}/
                    {TURNAROUND_CHECKLIST_ITEMS.length})
                  </Typography>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() =>
                      setTurnaroundChecked(
                        allTurnaroundChecked
                          ? []
                          : TURNAROUND_CHECKLIST_ITEMS.map((item) => item.id),
                      )
                    }
                    sx={{ textTransform: 'none', fontWeight: 600, py: 0 }}
                  >
                    {allTurnaroundChecked ? t('Clear all') : t('Check all')}
                  </Button>
                </Stack>
                <Stack spacing={0.25}>
                  {TURNAROUND_CHECKLIST_ITEMS.map((item) => {
                    const checked = turnaroundChecked.includes(item.id);
                    return (
                      <FormControlLabel
                        key={item.id}
                        control={
                          <Checkbox
                            size="small"
                            checked={checked}
                            onChange={() =>
                              setTurnaroundChecked((prev) =>
                                checked
                                  ? prev.filter((id) => id !== item.id)
                                  : [...prev, item.id],
                              )
                            }
                          />
                        }
                        label={tr(item.labelVi, item.labelEn)}
                        sx={{
                          alignItems: 'center',
                          m: 0,
                          '& .MuiFormControlLabel-label': { fontSize: '0.85rem' },
                        }}
                      />
                    );
                  })}
                </Stack>
                {renderUnsafeWeatherOverrideGate()}
              </Paper>
              <MutationProblemAlert
                error={createFlight.error}
                isError={createFlight.isError}
                fallbackMessage={tr('Không thể tạo chuyến bay.', 'Could not add the flight.')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
            <Button
              color="inherit"
              onClick={() => setTurnaroundOpen(false)}
              sx={{ textTransform: 'none', borderRadius: '8px', px: 2 }}
            >
              {t('Cancel')}
            </Button>
            <LoadingButton
              type="submit"
              variant="contained"
              loading={createFlight.isPending}
              disabled={!allTurnaroundChecked || !isUnsafeWeatherOverrideReady}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                borderRadius: '8px',
                px: 2.25,
                boxShadow: 'none',
              }}
            >
              {tr('Xác nhận & thêm chuyến bay', 'Confirm & add flight')}
            </LoadingButton>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
