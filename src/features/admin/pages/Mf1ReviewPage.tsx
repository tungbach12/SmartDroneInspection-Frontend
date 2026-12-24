import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Pagination,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import HighlightOffRounded from '@mui/icons-material/HighlightOffRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import UploadFileRounded from '@mui/icons-material/UploadFileRounded';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import AssignmentIndOutlined from '@mui/icons-material/AssignmentIndOutlined';
import FlightTakeoffRounded from '@mui/icons-material/FlightTakeoffRounded';
import { AdminTableToolbar } from '../components/AdminTableToolbar';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToastStore } from '@/shared/ui/Toast';
import { InlinePdfModal, InlinePdfViewer } from '@/shared/ui/InlinePdfViewer';
import { buildPartnerHubItems, PortalHubNav } from '@/shared/ui/PortalHubNav';
import {
  mf1ReviewApi,
  type DroneRegistrationApplication,
} from '../api/mf1ReviewApi';
import {
  inspectorApplicationApi,
  type InspectorApplication,
} from '@/features/auth/api/inspectorApplicationApi';
import { inspectorProfileApi } from '../api/inspectorProfileApi';
import { droneFeatureConfigApi } from '@/features/assets/api/droneFeatureConfigApi';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusChip } from '@/shared/ui/StatusChip';
import { QueryState } from '@/shared/ui/QueryState';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale } from '@/shared/i18n/LocaleProvider';

type QueueId = 'inspectors' | 'drones';
type SortOption = 'NEWEST' | 'OLDEST' | 'NAME_ASC';
type LicenseClassFilter = 'ALL' | 'CLASS_A' | 'CLASS_B';
type ScanFilter = 'ALL' | 'HAS_SCAN' | 'MISSING_SCAN';
type DroneTierFilter = 'ALL' | 'CLASS_A' | 'CLASS_B_REQUIRED' | 'LICENSE_MISMATCH';

function matchesLicenseClass(rawClass: string | null | undefined, expected: 'CLASS_A' | 'CLASS_B'): boolean {
  const normalized = (rawClass ?? '').trim().toUpperCase();
  if (expected === 'CLASS_B') {
    return normalized.includes('B') || normalized === 'CLASS_B';
  }
  return (normalized.includes('A') || normalized === 'CLASS_A') && !normalized.includes('B');
}

interface EvidenceDoc {
  label: string;
  type: string;
  url: string;
  isPdf: boolean;
  isDocx?: boolean;
  failed?: boolean;
}

const DOCX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DRONE_DOC_ORDER = ['REGISTRATION', 'OWNERSHIP', 'TECH_SPECS', 'INSPECTION'];

function sortDroneDocEntries(entries: Array<[string, string]>): Array<[string, string]> {
  return [...entries].sort(([codeA], [codeB]) => {
    const idxA = DRONE_DOC_ORDER.indexOf(codeA.trim().toUpperCase());
    const idxB = DRONE_DOC_ORDER.indexOf(codeB.trim().toUpperCase());
    const rankA = idxA === -1 ? DRONE_DOC_ORDER.length : idxA;
    const rankB = idxB === -1 ? DRONE_DOC_ORDER.length : idxB;
    return rankA !== rankB ? rankA - rankB : codeA.localeCompare(codeB);
  });
}

function stripLegacySpecsFromModel(rawModel?: string | null): string {
  if (!rawModel) return '';
  return rawModel
    .replace(/\s*\[[^\]]*(?:MTOW:|Thời gian bay:|Flight time:|Camera(?:\s*\/\s*Sensor)?:)[^\]]*\]\s*$/i, '')
    .trim();
}

function formatDroneDocLabel(code: string, tr: (vi: string, en: string) => string): string {
  switch (code.trim().toUpperCase()) {
    case 'REGISTRATION':
      return tr('Đăng ký drone', 'Drone registration');
    case 'OWNERSHIP':
      return tr('Chứng từ sở hữu', 'Proof of ownership');
    case 'TECH_SPECS':
      return tr('Thông số kỹ thuật', 'Technical specs');
    case 'INSPECTION':
      return tr('Kiểm định an toàn', 'Safety inspection');
    case 'INSURANCE':
      return tr('Bảo hiểm trách nhiệm', 'Liability insurance');
    default:
      return code
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
}

function resolveMtowCategoryInfo(
  mtow: number,
  tr: (vi: string, en: string) => string,
): {
  categoryLabel: string;
  requiredPilotLicenseLabel: string;
  requiresClassB: boolean;
} {
  if (mtow < 0.25) {
    return {
      categoryLabel: tr('Loại 1 (< 0.25 kg)', 'Category 1 (< 0.25 kg)'),
      requiredPilotLicenseLabel: tr('Bằng Hạng A', 'Class A license'),
      requiresClassB: false,
    };
  }
  if (mtow < 2) {
    return {
      categoryLabel: tr('Loại 2 (0.25 – < 2 kg)', 'Category 2 (0.25 – < 2 kg)'),
      requiredPilotLicenseLabel: tr('Bằng Hạng A / B', 'Class A / B license'),
      requiresClassB: false,
    };
  }
  if (mtow < 25) {
    return {
      categoryLabel: tr('Loại 3 (2 – < 25 kg)', 'Category 3 (2 – < 25 kg)'),
      requiredPilotLicenseLabel: tr('Bằng Hạng B (≥ 2 kg)', 'Class B license (≥ 2 kg)'),
      requiresClassB: true,
    };
  }
  if (mtow < 150) {
    return {
      categoryLabel: tr('Loại 4 (25 – < 150 kg)', 'Category 4 (25 – < 150 kg)'),
      requiredPilotLicenseLabel: tr('Bằng Hạng B (≥ 2 kg)', 'Class B license (≥ 2 kg)'),
      requiresClassB: true,
    };
  }
  return {
    categoryLabel: tr('Loại 5 (≥ 150 kg)', 'Category 5 (≥ 150 kg)'),
    requiredPilotLicenseLabel: tr('Bằng Hạng B (≥ 2 kg)', 'Class B license (≥ 2 kg)'),
    requiresClassB: true,
  };
}

function extractLegacyDroneSpecs(rawModel?: string | null): {
  mtowKg: number | null;
  maxFlightTimeMinutes: number | null;
  cameraSensor: string | null;
} {
  if (!rawModel) return { mtowKg: null, maxFlightTimeMinutes: null, cameraSensor: null };
  const mtowMatch = rawModel.match(/MTOW:\s*(\d+(?:[.,]\d+)?)/i);
  const timeMatch = rawModel.match(/(?:Thời gian bay|Flight time):\s*(\d+)/i);
  const camMatch = rawModel.match(/Camera(?:\s*\/\s*Sensor)?:\s*([^|\]]+)/i);
  const parsedMtow = mtowMatch?.[1] ? Number(mtowMatch[1].replace(',', '.')) : NaN;
  const parsedTime = timeMatch?.[1] ? Number(timeMatch[1]) : NaN;
  return {
    mtowKg: Number.isFinite(parsedMtow) && parsedMtow > 0 ? parsedMtow : null,
    maxFlightTimeMinutes: Number.isFinite(parsedTime) && parsedTime > 0 ? parsedTime : null,
    cameraSensor: camMatch?.[1]?.trim() || null,
  };
}

function classifyDroneLegalTier(
  applicationOrRaw: DroneRegistrationApplication | string | null | undefined,
  tr: (vi: string, en: string) => string,
): {
  categoryLabel: string;
  requiredPilotLicenseLabel: string;
  requiresClassB: boolean;
} {
  const application =
    typeof applicationOrRaw === 'object' && applicationOrRaw !== null ? applicationOrRaw : null;
  const rawText = typeof applicationOrRaw === 'string' ? applicationOrRaw : application?.model;

  if (application?.mtowKg != null && application.mtowKg > 0) {
    return resolveMtowCategoryInfo(application.mtowKg, tr);
  }
  if (application?.legalCategory) {
    const categoryRepresentativeMtow: Record<string, number> = {
      CATEGORY_1: 0.2,
      CATEGORY_2: 1.0,
      CATEGORY_3: 5.0,
      CATEGORY_4: 50.0,
      CATEGORY_5: 160.0,
    };
    const mappedMtow = categoryRepresentativeMtow[application.legalCategory];
    if (mappedMtow != null) {
      return resolveMtowCategoryInfo(mappedMtow, tr);
    }
  }

  const legacySpecs = extractLegacyDroneSpecs(rawText);
  if (legacySpecs.mtowKg != null) {
    return resolveMtowCategoryInfo(legacySpecs.mtowKg, tr);
  }

  const text = (rawText ?? '').toLowerCase();
  const fallbackMtow =
    text.includes('matrice') ||
    text.includes('m300') ||
    text.includes('m350') ||
    text.includes('m30') ||
    text.includes('inspire') ||
    text.includes('agras')
      ? 9.2
      : text.includes('mini')
        ? 0.249
        : 0.92;
  return resolveMtowCategoryInfo(fallbackMtow, tr);
}

function getInitials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return '?';
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function formatLicenseClassLabel(rawClass: string | null | undefined, tr: (vi: string, en: string) => string): string | null {
  if (!rawClass) return null;
  if (matchesLicenseClass(rawClass, 'CLASS_B')) return tr('Hạng B', 'Class B');
  if (matchesLicenseClass(rawClass, 'CLASS_A')) return tr('Hạng A', 'Class A');
  return rawClass;
}

export default function Mf1ReviewPage({
  fixedQueue,
}: {
  fixedQueue?: QueueId;
} = {}) {
  const { locale, t } = useLocale();
  const tr = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const dateLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  const submissionLabel = (app: DroneRegistrationApplication) => {
    const time = new Date(app.submittedAt ?? app.createdAt).toLocaleString(dateLocale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    return `${tr('Nộp:', 'Submitted:')} ${time}`;
  };

  const roles = useAuthStore((state) => state.roles);
  const isAdmin = roles.includes('ADMIN');
  const canReview = roles.includes('MANAGER');
  const queryClient = useQueryClient();

  const queues = [
    { id: 'inspectors' as const, label: tr('Đơn Inspector', 'Inspector Applications'), icon: <AssignmentIndOutlined fontSize="small" /> },
    { id: 'drones' as const, label: tr('Duyệt Drone', 'Drone Registrations'), icon: <FlightTakeoffRounded fontSize="small" /> },
  ];

  const [selectedQueue, setSelectedQueue] = useState<QueueId>('drones');
  const queue = fixedQueue ?? selectedQueue;
  const showToast = useToastStore((state) => state.showToast);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [licenseClassFilter, setLicenseClassFilter] = useState<LicenseClassFilter>('ALL');
  const [scanFilter, setScanFilter] = useState<ScanFilter>('ALL');
  const [droneTierFilter, setDroneTierFilter] = useState<DroneTierFilter>('ALL');
  const [sort, setSort] = useState<SortOption>('NEWEST');
  const [page, setPage] = useState(0);
  const rowsPerPage = 10;

  // Review dialog state for drone registrations
  const [selected, setSelected] = useState<DroneRegistrationApplication | null>(null);
  const [pendingDecision, setPendingDecision] = useState<'approve' | 'reject' | null>(null);
  const [droneRejectionOpen, setDroneRejectionOpen] = useState(false);
  const [droneRejectionReason, setDroneRejectionReason] = useState('');
  const [droneRejectionError, setDroneRejectionError] = useState<string | null>(null);
  const [evidenceDocs, setEvidenceDocs] = useState<EvidenceDoc[]>([]);
  const [droneImages, setDroneImages] = useState<Array<{ label: string; url: string; failed?: boolean }>>([]);
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfModalDoc, setPdfModalDoc] = useState<{ label: string; url: string; isImage?: boolean } | null>(null);

  // Inspector application review dialog state
  const [selectedApplication, setSelectedApplication] = useState<InspectorApplication | null>(null);
  const [appPendingDecision, setAppPendingDecision] = useState<'approve' | 'reject' | null>(null);
  const [showAppRejectionForm, setShowAppRejectionForm] = useState(false);
  const [appRejectReason, setAppRejectReason] = useState('');
  const [appScanUrl, setAppScanUrl] = useState<string | null>(null);
  const [appScanIsPdf, setAppScanIsPdf] = useState(false);
  const [appCccdFrontUrl, setAppCccdFrontUrl] = useState<string | null>(null);
  const [appCccdBackUrl, setAppCccdBackUrl] = useState<string | null>(null);
  const [appScanLoading, setAppScanLoading] = useState(false);
  const [appPending, setAppPending] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const [uploadingContractId, setUploadingContractId] = useState<string | null>(null);

  const usesServerDroneQueue = typeof mf1ReviewApi.droneQueue === 'function';

  const droneQueueQuery = useQuery({
    queryKey: [
      'mf1-reviews',
      'drones-queue',
      page + 1,
      rowsPerPage,
      statusFilter,
      droneTierFilter,
      search.trim(),
      sort,
    ],
    queryFn: () =>
      mf1ReviewApi.droneQueue({
        page: page + 1,
        pageSize: rowsPerPage,
        status: statusFilter,
        tier: droneTierFilter,
        ...(search.trim() ? { search: search.trim() } : {}),
        sort,
      }),
    enabled: queue === 'drones' && usesServerDroneQueue,
    retry: false,
    refetchInterval: 5000,
  });

  const drones = useQuery({
    queryKey: ['mf1-reviews', 'drones'],
    queryFn: mf1ReviewApi.pendingDrones,
    enabled: !usesServerDroneQueue && (!fixedQueue || fixedQueue === 'drones'),
    retry: false,
    refetchInterval: 5000,
  });

  const droneHistory = useQuery({
    queryKey: ['mf1-reviews', 'drones-history'],
    queryFn: mf1ReviewApi.droneHistory,
    enabled: !usesServerDroneQueue && (!fixedQueue || fixedQueue === 'drones'),
    retry: false,
    refetchInterval: 8000,
  });

  const pendingInspectorApps = useQuery({
    queryKey: ['mf1-reviews', 'inspector-applications', 'pending'],
    queryFn: inspectorApplicationApi.listPending,
    enabled: !fixedQueue || fixedQueue === 'inspectors',
    retry: false,
    refetchInterval: 8000,
  });

  const awaitingContractApps = useQuery({
    queryKey: ['mf1-reviews', 'inspector-applications', 'awaiting-contract'],
    queryFn: inspectorApplicationApi.listApprovedAwaitingContract,
    enabled: !fixedQueue || fixedQueue === 'inspectors',
    retry: false,
    refetchInterval: 8000,
  });

  const appStillPending = selectedApplication?.status === 'PENDING_REVIEW'
    && pendingInspectorApps.data?.some((application) => application.id === selectedApplication.id);
  const canDecideApplication = canReview && appStillPending;

  const featureConfigsQuery = useQuery({
    queryKey: ['drone-feature-configs-active'],
    queryFn: () => droneFeatureConfigApi.list(false),
    retry: false,
  });
  const droneFeatureConfigs = featureConfigsQuery.data ?? [];

  const inspectorProfilesQuery = useQuery({
    queryKey: ['platform-inspectors'],
    queryFn: inspectorProfileApi.list,
    enabled: queue === 'drones',
    staleTime: 60_000,
    retry: false,
  });

  const inspectorAvatarByUserId = useMemo(() => {
    const map = new Map<string, string>();
    for (const profile of inspectorProfilesQuery.data ?? []) {
      if (profile.avatarUrl) {
        map.set(profile.id, profile.avatarUrl);
      }
    }
    return map;
  }, [inspectorProfilesQuery.data]);

  const changeQueue = (next: QueueId) => {
    setSelectedQueue(next);
    setSearch('');
    setStatusFilter('ALL');
    setLicenseClassFilter('ALL');
    setScanFilter('ALL');
    setDroneTierFilter('ALL');
    setSort('NEWEST');
    setPage(0);
  };

  const clearAllFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setLicenseClassFilter('ALL');
    setScanFilter('ALL');
    setDroneTierFilter('ALL');
    setSort('NEWEST');
    setPage(0);
  };

  const inspectorCounts = useMemo(
    () => ({
      all: (pendingInspectorApps.data?.length ?? 0) + (awaitingContractApps.data?.length ?? 0),
      pending: pendingInspectorApps.data?.length ?? 0,
      awaiting: awaitingContractApps.data?.length ?? 0,
    }),
    [awaitingContractApps.data?.length, pendingInspectorApps.data?.length],
  );

  const inspectorRows = useMemo(() => {
    const pending = (pendingInspectorApps.data ?? []).map((application) => ({
      kind: 'PENDING' as const,
      application,
    }));
    const awaiting = (awaitingContractApps.data ?? []).map((application) => ({
      kind: 'AWAITING_CONTRACT' as const,
      application,
    }));
    const query = search.trim().toLowerCase();
    const rows = [...pending, ...awaiting].filter(({ kind, application }) => {
      if (statusFilter === 'PENDING' && kind !== 'PENDING') return false;
      if (statusFilter === 'APPROVED' && kind !== 'AWAITING_CONTRACT') return false;
      if (licenseClassFilter !== 'ALL' && !matchesLicenseClass(application.pilotLicenseClass, licenseClassFilter)) {
        return false;
      }
      if (scanFilter === 'HAS_SCAN' && !application.hasLicenseScan) return false;
      if (scanFilter === 'MISSING_SCAN' && application.hasLicenseScan) return false;
      if (!query) return true;
      return (
        application.fullName.toLowerCase().includes(query) ||
        application.email.toLowerCase().includes(query) ||
        (application.phoneNumber ?? '').toLowerCase().includes(query) ||
        application.pilotLicenseNumber.toLowerCase().includes(query) ||
        application.citizenId.toLowerCase().includes(query)
      );
    });
    return rows.sort((left, right) => {
      if (sort === 'NAME_ASC') {
        return left.application.fullName.localeCompare(right.application.fullName, dateLocale, {
          sensitivity: 'base',
        });
      }
      const leftDate = new Date(left.application.createdAt).getTime();
      const rightDate = new Date(right.application.createdAt).getTime();
      return sort === 'NEWEST' ? rightDate - leftDate : leftDate - rightDate;
    });
  }, [
    awaitingContractApps.data,
    dateLocale,
    licenseClassFilter,
    pendingInspectorApps.data,
    scanFilter,
    search,
    sort,
    statusFilter,
  ]);

  const droneCounts = useMemo(() => {
    if (usesServerDroneQueue && droneQueueQuery.data) {
      return {
        all: droneQueueQuery.data.totalAllCount,
        pending: droneQueueQuery.data.pendingCount,
        approved: droneQueueQuery.data.approvedCount,
        rejected: droneQueueQuery.data.rejectedCount,
      };
    }
    const pending = drones.data?.length ?? 0;
    let approved = 0;
    let rejected = 0;
    for (const app of droneHistory.data ?? []) {
      if (app.status === 'APPROVED') approved += 1;
      else rejected += 1;
    }
    return {
      all: pending + approved + rejected,
      pending,
      approved,
      rejected,
    };
  }, [droneHistory.data, droneQueueQuery.data, drones.data?.length, usesServerDroneQueue]);

  const droneRows = useMemo(() => {
    if (usesServerDroneQueue) {
      return (droneQueueQuery.data?.items ?? []).map((application) => ({
        status:
          application.status === 'PENDING'
            ? ('PENDING' as const)
            : application.status === 'APPROVED'
              ? ('APPROVED' as const)
              : ('REJECTED' as const),
        application,
      }));
    }
    const pending = (drones.data ?? []).map((application) => ({
      status: 'PENDING' as const,
      application,
    }));
    const history = (droneHistory.data ?? []).map((application) => ({
      status: application.status === 'APPROVED' ? ('APPROVED' as const) : ('REJECTED' as const),
      application,
    }));
    const query = search.trim().toLowerCase();
    return [...pending, ...history]
      .filter(({ status, application }) => {
        if (statusFilter !== 'ALL' && status !== statusFilter) return false;
        if (droneTierFilter !== 'ALL') {
          const tier = classifyDroneLegalTier(application, (_vi, en) => en);
          const mismatch = tier.requiresClassB && application.inspectorPilotLicenseClass === 'CLASS_A';
          if (droneTierFilter === 'CLASS_A' && tier.requiresClassB) return false;
          if (droneTierFilter === 'CLASS_B_REQUIRED' && !tier.requiresClassB) return false;
          if (droneTierFilter === 'LICENSE_MISMATCH' && !mismatch) return false;
        }
        if (!query) return true;
        return (
          (application.model ?? '').toLowerCase().includes(query) ||
          (application.manufacturer ?? '').toLowerCase().includes(query) ||
          application.serialNumber.toLowerCase().includes(query) ||
          application.registrationNumber.toLowerCase().includes(query) ||
          (application.inspectorFullName ?? '').toLowerCase().includes(query) ||
          (application.inspectorEmail ?? '').toLowerCase().includes(query)
        );
      })
      .sort((left, right) => {
        if (sort === 'NAME_ASC') {
          const leftName = stripLegacySpecsFromModel(left.application.model) || left.application.model || '';
          const rightName = stripLegacySpecsFromModel(right.application.model) || right.application.model || '';
          return leftName.localeCompare(rightName, dateLocale, { sensitivity: 'base' });
        }
        const leftDate = Date.parse(left.application.submittedAt ?? left.application.createdAt);
        const rightDate = Date.parse(right.application.submittedAt ?? right.application.createdAt);
        return sort === 'NEWEST' ? rightDate - leftDate : leftDate - rightDate;
      });
  }, [
    dateLocale,
    droneHistory.data,
    droneQueueQuery.data?.items,
    droneTierFilter,
    drones.data,
    search,
    sort,
    statusFilter,
    usesServerDroneQueue,
  ]);

  const statusOptions =
    queue === 'inspectors'
      ? [
          { value: 'ALL', label: `${tr('Tất cả', 'All')} (${inspectorCounts.all})` },
          { value: 'PENDING', label: `${tr('Chờ duyệt', 'Pending')} (${inspectorCounts.pending})` },
          { value: 'APPROVED', label: `${tr('Chờ hợp đồng', 'Awaiting contract')} (${inspectorCounts.awaiting})` },
        ]
      : [
          { value: 'ALL', label: `${tr('Tất cả', 'All')} (${droneCounts.all})` },
          { value: 'PENDING', label: `${tr('Chờ duyệt', 'Pending')} (${droneCounts.pending})` },
          { value: 'APPROVED', label: `${tr('Đã duyệt', 'Approved')} (${droneCounts.approved})` },
          { value: 'REJECTED', label: `${tr('Từ chối', 'Rejected')} (${droneCounts.rejected})` },
        ];

  const closeDroneRejection = () => {
    setDroneRejectionOpen(false);
    setDroneRejectionReason('');
    setDroneRejectionError(null);
  };

  const clearReview = () => {
    setSelected(null);
    setPendingDecision(null);
    closeDroneRejection();
    evidenceDocs.forEach((doc) => {
      if (doc.url) URL.revokeObjectURL(doc.url);
    });
    droneImages.forEach((img) => {
      if (img.url) URL.revokeObjectURL(img.url);
    });
    setEvidenceDocs([]);
    setDroneImages([]);
    setTelemetryLoading(false);
    setError(null);
  };

  const openDroneReview = async (application: DroneRegistrationApplication) => {
    clearReview();
    setSelected(application);
    setTelemetryLoading(true);
    try {
      const docEntries = sortDroneDocEntries(
        Object.entries(application.documentFiles ?? {}).filter(
          ([, key]) => typeof key === 'string' && key.trim().length > 0,
        ),
      );
      const documents = docEntries.length
        ? docEntries.map(([code, key]) => ({
            label: formatDroneDocLabel(code, tr),
            type: code,
            isDocxKey: key.trim().toLowerCase().endsWith('.docx'),
            load: () => mf1ReviewApi.droneEvidence(application.id, code),
          }))
        : [
            {
              label: tr('Đăng ký drone', 'Drone registration'),
              type: 'REGISTRATION',
              isDocxKey: false,
              load: () => mf1ReviewApi.droneEvidence(application.id, 'REGISTRATION'),
            },
            {
              label: tr('Chứng từ sở hữu', 'Proof of ownership'),
              type: 'OWNERSHIP',
              isDocxKey: false,
              load: () => mf1ReviewApi.droneEvidence(application.id, 'OWNERSHIP'),
            },
            ...(application.inspectionFileKey
              ? [
                  {
                    label: tr('Kiểm định an toàn', 'Safety inspection'),
                    type: 'INSPECTION',
                    isDocxKey: false,
                    load: () => mf1ReviewApi.droneEvidence(application.id, 'INSPECTION'),
                  },
                ]
              : []),
          ];
      const imageEntries = (application.imageFileKeys ?? []).map((_, index) => ({
        label: tr(`Ảnh drone #${index + 1}`, `Drone photo #${index + 1}`),
        type: `DRONE_IMAGE_${index}`,
        load: () => mf1ReviewApi.droneEvidence(application.id, `DRONE_IMAGE_${index}`),
      }));
      const [docResults, imageResults] = await Promise.all([
        Promise.allSettled(
          documents.map(async (doc) => {
            const blob = await doc.load();
            const isDocx = blob.type === DOCX_CONTENT_TYPE || doc.isDocxKey;
            return {
              label: doc.label,
              type: doc.type,
              url: URL.createObjectURL(blob),
              isPdf: !isDocx && (blob.type === 'application/pdf' || blob.type.endsWith('/pdf')),
              isDocx,
            };
          }),
        ),
        Promise.allSettled(
          imageEntries.map(async (entry) => {
            const blob = await entry.load();
            return {
              label: entry.label,
              url: URL.createObjectURL(blob),
            };
          }),
        ),
      ]);
      setEvidenceDocs(
        docResults.map((result, index) =>
          result.status === 'fulfilled'
            ? result.value
            : {
                label: documents[index]?.label ?? tr('Tài liệu', 'Document'),
                type: documents[index]?.type ?? 'UNKNOWN',
                url: '',
                isPdf: false,
                failed: true,
              },
        ),
      );
      setDroneImages(
        imageResults.map((result, index) =>
          result.status === 'fulfilled'
            ? result.value
            : {
                label: imageEntries[index]?.label ?? tr('Ảnh drone', 'Drone photo'),
                url: '',
                failed: true,
              },
        ),
      );
    } catch {
      setError(tr('Không thể tải tài liệu hình ảnh. Vui lòng thử lại sau.', 'Could not load document evidence. Please try again later.'));
    } finally {
      setTelemetryLoading(false);
    }
  };

  const submitReview = async (decision: 'approve' | 'reject') => {
    if (selected?.status !== 'PENDING' || !canReview || pending) return;
    const reason = droneRejectionReason.trim();
    if (decision === 'reject' && (!droneRejectionOpen || !reason)) return;
    setPending(true);
    setPendingDecision(decision);
    setError(null);
    setDroneRejectionError(null);
    try {
      if (decision === 'approve') {
        await mf1ReviewApi.approveDrone(selected.id);
      } else {
        await mf1ReviewApi.rejectDrone(selected.id, reason);
      }
      await queryClient.invalidateQueries({ queryKey: ['mf1-reviews'] });
      showToast(
        decision === 'approve'
          ? tr('Đã phê duyệt hồ sơ Drone.', 'Drone registration approved.')
          : tr('Đã từ chối hồ sơ Drone.', 'Drone registration rejected.'),
        'success',
      );
      clearReview();
    } catch {
      if (decision === 'reject') {
        setDroneRejectionError(tr('Không thể từ chối hồ sơ Drone. Vui lòng thử lại.', 'Could not reject the drone registration. Please try again.'));
      } else {
        setError(tr('Không thể lưu quyết định duyệt. Vui lòng tải lại trang và thử lại.', 'Could not save review decision. Please reload and try again.'));
      }
    } finally {
      setPending(false);
      setPendingDecision(null);
    }
  };

  const closeInspectorAppDialog = () => {
    if (appPending) return;
    setSelectedApplication(null);
    setAppPendingDecision(null);
    setShowAppRejectionForm(false);
    setAppRejectReason('');
    if (appScanUrl) URL.revokeObjectURL(appScanUrl);
    if (appCccdFrontUrl) URL.revokeObjectURL(appCccdFrontUrl);
    if (appCccdBackUrl) URL.revokeObjectURL(appCccdBackUrl);
    setAppScanUrl(null);
    setAppCccdFrontUrl(null);
    setAppCccdBackUrl(null);
    setAppScanIsPdf(false);
    setAppScanLoading(false);
    setAppError(null);
  };

  const openInspectorAppReview = async (application: InspectorApplication) => {
    if (appScanUrl) URL.revokeObjectURL(appScanUrl);
    if (appCccdFrontUrl) URL.revokeObjectURL(appCccdFrontUrl);
    if (appCccdBackUrl) URL.revokeObjectURL(appCccdBackUrl);
    setAppScanUrl(null);
    setAppCccdFrontUrl(null);
    setAppCccdBackUrl(null);
    setAppScanIsPdf(false);
    setSelectedApplication(application);
    setAppPendingDecision(null);
    setShowAppRejectionForm(false);
    setAppRejectReason('');
    setAppError(null);
    const shouldFetchAny =
      application.hasLicenseScan ||
      application.hasCitizenIdFrontScan ||
      application.hasCitizenIdBackScan;
    if (!shouldFetchAny) return;
    setAppScanLoading(true);
    try {
      const [licenseResult, frontResult, backResult] = await Promise.allSettled([
        application.hasLicenseScan
          ? inspectorApplicationApi.getLicenseScanBlob(application.id)
          : Promise.resolve(null),
        application.hasCitizenIdFrontScan
          ? inspectorApplicationApi.getCitizenIdScanBlob(application.id, 'front')
          : Promise.resolve(null),
        application.hasCitizenIdBackScan
          ? inspectorApplicationApi.getCitizenIdScanBlob(application.id, 'back')
          : Promise.resolve(null),
      ]);
      if (licenseResult.status === 'fulfilled' && licenseResult.value) {
        setAppScanUrl(URL.createObjectURL(licenseResult.value));
        setAppScanIsPdf(licenseResult.value.type.toLowerCase().includes('pdf'));
      } else if (licenseResult.status === 'rejected') {
        setAppError(tr('Không thể tải bản scan bằng lái.', 'Could not load the license scan.'));
      }
      if (frontResult.status === 'fulfilled' && frontResult.value) {
        setAppCccdFrontUrl(URL.createObjectURL(frontResult.value));
      }
      if (backResult.status === 'fulfilled' && backResult.value) {
        setAppCccdBackUrl(URL.createObjectURL(backResult.value));
      }
    } finally {
      setAppScanLoading(false);
    }
  };

  const submitInspectorAppReview = async (decision: 'approve' | 'reject') => {
    if (!selectedApplication || !canDecideApplication || appPending) return;
    const reason = appRejectReason.trim();
    if (decision === 'reject' && (!showAppRejectionForm || !reason)) return;
    setAppError(null);
    setAppPending(true);
    setAppPendingDecision(decision);
    try {
      if (decision === 'approve') await inspectorApplicationApi.approve(selectedApplication.id);
      else await inspectorApplicationApi.reject(selectedApplication.id, reason);
      await queryClient.invalidateQueries({ queryKey: ['mf1-reviews', 'inspector-applications'] });
      await queryClient.invalidateQueries({ queryKey: ['platform-users'] });
      showToast(
        decision === 'approve'
          ? tr('Đã phê duyệt hồ sơ Inspector và kích hoạt tài khoản.', 'Inspector application approved.')
          : tr('Đã từ chối đơn đăng ký Inspector và gửi email thông báo.', 'Inspector application rejected.'),
        'success',
      );
      closeInspectorAppDialog();
    } catch (err: unknown) {
      setAppError(err instanceof Error ? err.message : tr('Không thể xử lý đơn đăng ký Inspector. Vui lòng thử lại.', 'Could not process this inspector application. Please try again.'));
    } finally {
      setAppPending(false);
      setAppPendingDecision(null);
    }
  };

  const uploadSignedContract = async (application: InspectorApplication, file: File) => {
    setUploadingContractId(application.id);
    setAppError(null);
    try {
      await inspectorApplicationApi.uploadSignedContract(application.id, file);
      await queryClient.invalidateQueries({ queryKey: ['mf1-reviews', 'inspector-applications'] });
      showToast(tr('Đã tải lên bản scan hợp đồng đối tác.', 'Signed partner contract uploaded.'), 'success');
    } catch (err: unknown) {
      setAppError(err instanceof Error ? err.message : tr('Không thể tải lên bản scan hợp đồng. Vui lòng thử lại.', 'Could not upload signed contract scan. Please try again.'));
    } finally {
      setUploadingContractId(null);
    }
  };

  const queueCounts = {
    inspectors: (pendingInspectorApps.data?.length ?? 0) + (awaitingContractApps.data?.length ?? 0),
    drones: usesServerDroneQueue
      ? (droneQueueQuery.data?.totalAllCount ?? 0)
      : (drones.data?.length ?? 0) + (droneHistory.data?.length ?? 0),
  };

  const droneVisibleCount = usesServerDroneQueue
    ? (droneQueueQuery.data?.totalCount ?? droneRows.length)
    : droneRows.length;
  const visibleCount =
    queue === 'inspectors' ? inspectorRows.length : droneVisibleCount;
  const totalCount = queueCounts[queue];
  const maxPage = Math.max(0, Math.ceil(visibleCount / rowsPerPage) - 1);
  const safePage = Math.min(page, maxPage);
  const pagedInspectorRows = inspectorRows.slice(safePage * rowsPerPage, (safePage + 1) * rowsPerPage);
  const pagedDroneRows = usesServerDroneQueue
    ? droneRows
    : droneRows.slice(safePage * rowsPerPage, (safePage + 1) * rowsPerPage);

  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== 'ALL' ||
    licenseClassFilter !== 'ALL' ||
    scanFilter !== 'ALL' ||
    droneTierFilter !== 'ALL' ||
    sort !== 'NEWEST';

  const pageTitle = fixedQueue
    ? fixedQueue === 'inspectors'
      ? t('Inspector applications')
      : t('Drone registrations')
    : tr('Xét duyệt hồ sơ (MF1)', 'Compliance reviews');

  return (
    <Box className="workspace-page" sx={{ maxWidth: 1200, mx: 'auto', pb: 6 }}>
      <PageHeader
        title={pageTitle}
        {...(fixedQueue && !canReview
          ? {
              subtitle: tr(
                'Chế độ xem chỉ đọc của Admin — Manager thực hiện phê duyệt.',
                'Read-only Admin compliance view — Manager performs approvals.',
              ),
            }
          : {})}
        breadcrumbs={[
          { label: t('Dashboard'), to: isAdmin ? '/admin/dashboard' : '/manager/dashboard' },
          { label: pageTitle },
        ]}
      />

      {fixedQueue && (
        <PortalHubNav
          ariaLabel={isAdmin ? t('Accounts & partners') : t('Partner network')}
          items={buildPartnerHubItems(isAdmin ? 'admin' : 'manager', fixedQueue, t)}
        />
      )}

      {!fixedQueue && (
        <Tabs
          value={queue}
          onChange={(_, value: QueueId) => changeQueue(value)}
          aria-label="MF1 review queues"
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            borderBottom: 1,
            borderColor: 'divider',
            mb: 2,
            '& .MuiTab-root': {
              minHeight: 44,
              fontWeight: 600,
              textTransform: 'none',
              fontSize: '0.875rem',
              px: 1.75,
              gap: 0.75,
            },
          }}
        >
          {queues.map((entry) => (
            <Tab
              key={entry.id}
              value={entry.id}
              icon={entry.icon}
              iconPosition="start"
              label={`${entry.label} (${queueCounts[entry.id]})`}
            />
          ))}
        </Tabs>
      )}

      <AdminTableToolbar
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(0);
        }}
        searchPlaceholder={
          queue === 'inspectors'
            ? tr('Tìm tên, email, SĐT, bằng lái…', 'Search name, email, phone, license…')
            : tr('Tìm model, serial, đăng ký, inspector…', 'Search drone, serial, reg, applicant…')
        }
        visibleCount={visibleCount}
        totalCount={totalCount}
        onClearAll={clearAllFilters}
        filters={
          queue === 'inspectors'
            ? [
                {
                  key: 'status',
                  label: tr('Trạng thái', 'Status'),
                  value: statusFilter,
                  options: statusOptions,
                  onChange: (value) => {
                    setStatusFilter(value);
                    setPage(0);
                  },
                  width: 155,
                },
                {
                  key: 'licenseClass',
                  label: tr('Hạng bằng lái', 'License class'),
                  value: licenseClassFilter,
                  options: [
                    { value: 'ALL', label: tr('Tất cả hạng', 'All classes') },
                    { value: 'CLASS_A', label: tr('Hạng A', 'Class A') },
                    { value: 'CLASS_B', label: tr('Hạng B', 'Class B') },
                  ],
                  onChange: (value) => {
                    setLicenseClassFilter(value as LicenseClassFilter);
                    setPage(0);
                  },
                  width: 125,
                },
                {
                  key: 'scan',
                  label: tr('Bản scan', 'License scan'),
                  value: scanFilter,
                  options: [
                    { value: 'ALL', label: tr('Tất cả tài liệu', 'All documents') },
                    { value: 'HAS_SCAN', label: tr('Đã có scan', 'Scan uploaded') },
                    { value: 'MISSING_SCAN', label: tr('Thiếu scan', 'Missing scan') },
                  ],
                  onChange: (value) => {
                    setScanFilter(value as ScanFilter);
                    setPage(0);
                  },
                  width: 135,
                },
                {
                  key: 'sort',
                  label: tr('Sắp xếp', 'Sort'),
                  value: sort,
                  allValue: 'NEWEST',
                  options: [
                    { value: 'NEWEST', label: tr('Mới nhất', 'Newest first') },
                    { value: 'OLDEST', label: tr('Cũ nhất', 'Oldest first') },
                    { value: 'NAME_ASC', label: tr('Tên A–Z', 'Name A–Z') },
                  ],
                  onChange: (value) => {
                    setSort(value as SortOption);
                    setPage(0);
                  },
                  width: 125,
                },
              ]
            : queue === 'drones'
              ? [
                  {
                    key: 'status',
                    label: tr('Trạng thái', 'Status'),
                    value: statusFilter,
                    options: statusOptions,
                    onChange: (value) => {
                      setStatusFilter(value);
                      setPage(0);
                    },
                    width: 155,
                  },
                  {
                    key: 'tier',
                    label: tr('Phân hạng MTOW', 'Aircraft tier'),
                    value: droneTierFilter,
                    options: [
                      { value: 'ALL', label: tr('Tất cả hạng bay', 'All tiers') },
                      { value: 'CLASS_A', label: tr('Nhẹ (< 2 kg)', 'Light (< 2 kg)') },
                      { value: 'CLASS_B_REQUIRED', label: tr('Cần Hạng B (≥ 2 kg)', 'Class B req (≥ 2 kg)') },
                      { value: 'LICENSE_MISMATCH', label: tr('Cảnh báo thiếu Hạng B', 'License mismatch') },
                    ],
                    onChange: (value) => {
                      setDroneTierFilter(value as DroneTierFilter);
                      setPage(0);
                    },
                    width: 185,
                  },
                  {
                    key: 'sort',
                    label: tr('Sắp xếp', 'Sort'),
                    value: sort,
                    allValue: 'NEWEST',
                    options: [
                      { value: 'NEWEST', label: tr('Mới nhất', 'Newest first') },
                      { value: 'OLDEST', label: tr('Cũ nhất', 'Oldest first') },
                      { value: 'NAME_ASC', label: tr('Model A–Z', 'Model A–Z') },
                    ],
                    onChange: (value) => {
                      setSort(value as SortOption);
                      setPage(0);
                    },
                    width: 145,
                  },
                ]
              : [
                  {
                    key: 'status',
                    label: tr('Trạng thái', 'Status'),
                    value: statusFilter,
                    options: statusOptions,
                    onChange: (value) => {
                      setStatusFilter(value);
                      setPage(0);
                    },
                    width: 155,
                  },
                  {
                    key: 'sort',
                    label: tr('Sắp xếp', 'Sort'),
                    value: sort,
                    allValue: 'NEWEST',
                    options: [
                      { value: 'NEWEST', label: tr('Mới nhất', 'Newest first') },
                      { value: 'OLDEST', label: tr('Cũ nhất', 'Oldest first') },
                      { value: 'NAME_ASC', label: tr('Tên A–Z', 'Name A–Z') },
                    ],
                    onChange: (value) => {
                      setSort(value as SortOption);
                      setPage(0);
                    },
                    width: 150,
                  },
                ]
        }
      />

      {queue === 'inspectors' && (
        <QueryState
          isLoading={pendingInspectorApps.isLoading || awaitingContractApps.isLoading}
          error={pendingInspectorApps.error ?? awaitingContractApps.error}
          onRetry={() => {
            void pendingInspectorApps.refetch();
            void awaitingContractApps.refetch();
          }}
          isEmpty={inspectorRows.length === 0}
          empty={
            <EmptyState
              title={tr('Không có hồ sơ Inspector nào.', 'No inspector applications')}
              description={tr('Thử điều chỉnh từ khóa tìm kiếm hoặc xóa bộ lọc đang áp dụng.', 'Try adjusting your search or clearing the active filters.')}
              action={
                hasActiveFilters ? (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={clearAllFilters}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {tr('Xóa bộ lọc', 'Clear filters')}
                  </Button>
                ) : undefined
              }
            />
          }
        >
          <QueueTable
            headers={[
              tr('Ứng viên', 'Applicant'),
              tr('Bằng lái', 'License'),
              tr('Tài liệu', 'Documents'),
              tr('Ngày nộp', 'Submitted'),
              '',
            ]}
            ariaLabel={tr('Đơn đăng ký Inspector', 'Inspector applications')}
            totalCount={inspectorRows.length}
            page={safePage}
            rowsPerPage={rowsPerPage}
            onPageChange={setPage}
            summaryText={`${t('Showing')} ${safePage * rowsPerPage + 1}–${Math.min((safePage + 1) * rowsPerPage, inspectorRows.length)} ${t('of')} ${inspectorRows.length}`}
            mobileCards={
              <Stack divider={<Divider />}>
                {pagedInspectorRows.map(({ kind, application }) => (
                  <Box
                    key={application.id}
                    onClick={() => void openInspectorAppReview(application)}
                    sx={{ p: 2, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                  >
                    <Stack spacing={1}>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 650, fontSize: '0.875rem' }}>
                            {application.fullName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                            {application.email} · {application.pilotLicenseNumber}
                          </Typography>
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                          {new Date(application.createdAt).toLocaleDateString(dateLocale)}
                        </Typography>
                      </Stack>
                      <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                        <Chip
                          size="small"
                          label={application.hasLicenseScan ? tr('Bằng lái', 'License scan') : tr('Thiếu bằng lái', 'Missing license')}
                          color={application.hasLicenseScan ? 'success' : 'error'}
                          variant="outlined"
                          sx={{ fontWeight: 600 }}
                        />
                        <Chip
                          size="small"
                          label={kind === 'AWAITING_CONTRACT' ? tr('Chờ hợp đồng', 'Awaiting contract') : tr('Chờ duyệt', 'Pending')}
                          color={kind === 'AWAITING_CONTRACT' ? 'info' : 'warning'}
                          variant="outlined"
                          sx={{ fontWeight: 600 }}
                        />
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={canReview ? <FactCheckOutlined /> : <VisibilityOutlined />}
                          onClick={(event) => {
                            event.stopPropagation();
                            void openInspectorAppReview(application);
                          }}
                          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                        >
                          {canReview ? tr('Xem hồ sơ & Duyệt', 'Review application') : tr('Xem hồ sơ', 'View details')}
                        </Button>
                      </Stack>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            }
          >
            {pagedInspectorRows.map(({ kind, application }) => (
              <TableRow
                key={application.id}
                hover
                onClick={() => void openInspectorAppReview(application)}
                sx={{ cursor: 'pointer' }}
              >
                <TableCell>
                  <Typography sx={{ fontWeight: 650, fontSize: '0.875rem' }}>
                    {application.fullName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {application.email} · {tr('CCCD', 'Citizen ID')}: {application.citizenId}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{application.pilotLicenseNumber}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {application.pilotLicenseClass}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                    <Chip
                      size="small"
                      label={application.hasLicenseScan ? tr('Bằng lái', 'License scan') : tr('Thiếu bằng lái', 'Missing license')}
                      color={application.hasLicenseScan ? 'success' : 'error'}
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                    <Chip
                      size="small"
                      label={
                        application.hasCitizenIdFrontScan && application.hasCitizenIdBackScan
                          ? tr('CCCD 2 mặt', '2-sided ID')
                          : tr('Thiếu ảnh CCCD', 'Missing ID photos')
                      }
                      color={
                        application.hasCitizenIdFrontScan && application.hasCitizenIdBackScan
                          ? 'success'
                          : 'warning'
                      }
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                    <Chip
                      size="small"
                      label={kind === 'AWAITING_CONTRACT' ? tr('Chờ hợp đồng', 'Awaiting contract') : tr('Chờ duyệt', 'Pending')}
                      color={kind === 'AWAITING_CONTRACT' ? 'info' : 'warning'}
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                  </Stack>
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {new Date(application.createdAt).toLocaleDateString(dateLocale)}
                </TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={canReview ? <FactCheckOutlined /> : <VisibilityOutlined />}
                    onClick={(event) => {
                      event.stopPropagation();
                      void openInspectorAppReview(application);
                    }}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {canReview ? tr('Xem hồ sơ & Duyệt', 'Review application') : tr('Xem hồ sơ', 'View details')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </QueueTable>
        </QueryState>
      )}

      {queue === 'drones' && (
        <QueryState
          isLoading={usesServerDroneQueue ? droneQueueQuery.isLoading : drones.isLoading || droneHistory.isLoading}
          error={usesServerDroneQueue ? droneQueueQuery.error : drones.error ?? droneHistory.error}
          onRetry={() => {
            if (usesServerDroneQueue) {
              void droneQueueQuery.refetch();
            } else {
              void drones.refetch();
              void droneHistory.refetch();
            }
          }}
          isEmpty={droneRows.length === 0}
          empty={
            <EmptyState
              title={tr('Không có hồ sơ drone nào.', 'No drone registrations')}
              description={tr('Thử điều chỉnh từ khóa tìm kiếm hoặc xóa bộ lọc đang áp dụng.', 'Try adjusting your search or clearing the active filters.')}
              action={
                hasActiveFilters ? (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={clearAllFilters}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {tr('Xóa bộ lọc', 'Clear filters')}
                  </Button>
                ) : undefined
              }
            />
          }
        >
          <QueueTable
            headers={[
              tr('Drone', 'Drone'),
              tr('Người gửi', 'Applicant'),
              tr('Serial / Đăng ký', 'Serial / Registration'),
              tr('Trạng thái', 'Status'),
              '',
            ]}
            ariaLabel={tr('Đăng ký Drone', 'Drone registrations')}
            totalCount={droneVisibleCount}
            page={safePage}
            rowsPerPage={rowsPerPage}
            onPageChange={setPage}
            summaryText={`${t('Showing')} ${safePage * rowsPerPage + 1}–${Math.min((safePage + 1) * rowsPerPage, droneVisibleCount)} ${t('of')} ${droneVisibleCount}`}
            mobileCards={
              <Stack divider={<Divider />}>
                {pagedDroneRows.map(({ status, application }) => {
                  const cleanModel = stripLegacySpecsFromModel(application.model) || application.model;
                  const inspectorName = application.inspectorFullName || 'Inspector';
                  return (
                    <Box
                      key={application.id}
                      onClick={() => void openDroneReview(application)}
                      sx={{ p: 2, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                    >
                      <Stack spacing={1}>
                        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 650, fontSize: '0.875rem' }}>
                              {cleanModel || tr('Thiết bị Drone', 'Drone Aircraft')}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              {inspectorName} · {application.serialNumber}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {submissionLabel(application)}
                            </Typography>
                          </Box>
                          <StatusChip
                            status={
                              status === 'APPROVED' ? 'approved' : status === 'REJECTED' ? 'rejected' : 'pending'
                            }
                            label={
                              status === 'APPROVED'
                                ? tr('Đã duyệt', 'Approved')
                                : status === 'REJECTED'
                                  ? tr('Từ chối', 'Rejected')
                                  : tr('Chờ duyệt', 'Pending')
                            }
                          />
                        </Stack>
                        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                          <Button
                            size="small"
                            variant="outlined"
                            color={status === 'PENDING' && canReview ? 'primary' : 'inherit'}
                            startIcon={status === 'PENDING' && canReview ? <FactCheckOutlined /> : <VisibilityOutlined />}
                            onClick={(event) => {
                              event.stopPropagation();
                              void openDroneReview(application);
                            }}
                            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                          >
                            {status === 'PENDING' && canReview
                              ? tr('Thẩm định hồ sơ', 'Review application')
                              : tr('Xem chi tiết', 'View details')}
                          </Button>
                        </Stack>
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            }
          >
            {pagedDroneRows.map(({ status, application }) => {
              const cleanModel = stripLegacySpecsFromModel(application.model) || application.model;
              const inspectorName = application.inspectorFullName || 'Inspector';
              const inspectorAvatarUrl =
                application.inspectorAvatarUrl ??
                inspectorAvatarByUserId.get(application.inspectorUserId) ??
                null;
              return (
                <TableRow
                  key={application.id}
                  hover
                  onClick={() => void openDroneReview(application)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell>
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <DroneRowThumbnail
                        applicationId={application.id}
                        hasImage={(application.imageFileKeys?.length ?? 0) > 0}
                        alt={cleanModel || tr('Thiết bị Drone', 'Drone Aircraft')}
                      />
                      <Typography sx={{ fontWeight: 650, fontSize: '0.875rem' }}>
                        {cleanModel || tr('Thiết bị Drone', 'Drone Aircraft')}
                      </Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <Avatar
                        src={inspectorAvatarUrl ?? undefined}
                        alt={inspectorName}
                        sx={{
                          width: 34,
                          height: 34,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          bgcolor: 'primary.main',
                          color: 'primary.contrastText',
                        }}
                      >
                        {getInitials(inspectorName)}
                      </Avatar>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {inspectorName}
                      </Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                      {application.serialNumber}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {application.registrationNumber}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {submissionLabel(application)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <StatusChip
                      status={
                        status === 'APPROVED' ? 'approved' : status === 'REJECTED' ? 'rejected' : 'pending'
                      }
                      label={
                        status === 'APPROVED'
                          ? tr('Đã duyệt', 'Approved')
                          : status === 'REJECTED'
                            ? tr('Từ chối', 'Rejected')
                            : tr('Chờ duyệt', 'Pending')
                      }
                    />
                  </TableCell>
                  <TableCell align="right">
                    {status === 'PENDING' && canReview ? (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<FactCheckOutlined />}
                        onClick={(event) => {
                          event.stopPropagation();
                          void openDroneReview(application);
                        }}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                      >
                        {tr('Thẩm định hồ sơ', 'Review application')}
                      </Button>
                    ) : (
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        startIcon={<VisibilityOutlined />}
                        onClick={(event) => {
                          event.stopPropagation();
                          void openDroneReview(application);
                        }}
                        sx={{
                          borderRadius: '8px',
                          textTransform: 'none',
                          fontWeight: 600,
                          borderColor: 'divider',
                          color: 'text.secondary',
                        }}
                      >
                        {tr('Xem chi tiết', 'View details')}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </QueueTable>
        </QueryState>
      )}

      {/* Drone review dialog */}
      <Dialog open={Boolean(selected)} onClose={() => (pending ? undefined : clearReview())} fullWidth maxWidth="md">
        {selected && (
          <>
            <DialogTitle
              sx={{
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                pr: 1.5,
              }}
            >
              <span>
                {canReview
                  ? tr('Thẩm định hồ sơ Phương tiện Drone', 'Review Compliance Application')
                  : tr('Chi tiết hồ sơ Phương tiện Drone (Chỉ xem)', 'Drone registration details (Read-only)')}
              </span>
              <IconButton
                size="small"
                onClick={clearReview}
                disabled={pending}
                aria-label={tr('Đóng', 'Close')}
                sx={{ color: 'text.secondary' }}
              >
                <CloseRounded fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              <Stack spacing={2}>
                {error && <Alert severity="error">{error}</Alert>}

                <>
                    {(() => {
                      const droneApp = selected as DroneRegistrationApplication;
                      const tier = classifyDroneLegalTier(droneApp, tr);
                      const licenseMismatch =
                        tier.requiresClassB && droneApp.inspectorPilotLicenseClass === 'CLASS_A';
                      const inspectorName = droneApp.inspectorFullName || 'Inspector';
                      const inspectorAvatarUrl =
                        droneApp.inspectorAvatarUrl ??
                        inspectorAvatarByUserId.get(droneApp.inspectorUserId) ??
                        null;
                      const legacy = extractLegacyDroneSpecs(droneApp.model);
                      const mtowVal = droneApp.mtowKg ?? legacy.mtowKg;
                      const flightTimeVal =
                        droneApp.maxFlightTimeMinutes ?? legacy.maxFlightTimeMinutes;
                      const cameraVal = droneApp.cameraSensor ?? legacy.cameraSensor;
                      const licenseClassLabel = formatLicenseClassLabel(
                        droneApp.inspectorPilotLicenseClass,
                        tr,
                      );
                      const licenseDisplay = [droneApp.inspectorPilotLicenseNumber, licenseClassLabel]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <>
                          {licenseMismatch && (
                            <Alert severity="warning" variant="outlined">
                              {tr(
                                'Thiết bị ≥ 2 kg yêu cầu phi công có Bằng lái Hạng B (Nghị định 288/2025/NĐ-CP).',
                                'Aircraft ≥ 2 kg requires a Class B pilot license (Decree 288/2025/ND-CP).',
                              )}
                            </Alert>
                          )}
                          <Box
                            sx={{
                              display: 'grid',
                              gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                              gap: 1.5,
                            }}
                          >
                            <DetailField
                              label={tr('Drone', 'Drone')}
                              value={stripLegacySpecsFromModel(droneApp.model) || droneApp.model}
                            />
                            <DetailField
                              label={tr('Hãng sản xuất', 'Manufacturer')}
                              value={droneApp.manufacturer}
                            />
                            <DetailField
                              label={tr('Phân hạng MTOW', 'Aircraft tier')}
                              value={`${tier.categoryLabel} · ${tier.requiredPilotLicenseLabel}`}
                            />
                            <DetailField label={tr('Serial', 'Serial')} value={droneApp.serialNumber} />
                            <DetailField
                              label={tr('Số đăng ký', 'Registration')}
                              value={droneApp.registrationNumber}
                            />
                            <DetailField
                              label={tr('Hạn đăng ký', 'Registration expiry')}
                              value={
                                droneApp.registrationExpiresAt
                                  ? new Date(droneApp.registrationExpiresAt).toLocaleDateString(
                                      dateLocale,
                                    )
                                  : null
                              }
                            />
                            {mtowVal != null && <DetailField label="MTOW" value={`${mtowVal} kg`} />}
                            {flightTimeVal != null && (
                              <DetailField
                                label={tr('Thời gian bay tối đa', 'Max flight time')}
                                value={`${flightTimeVal} ${tr('phút', 'min')}`}
                              />
                            )}
                            {cameraVal && (
                              <DetailField
                                label={tr('Camera / Cảm biến', 'Camera / Sensor')}
                                value={cameraVal}
                              />
                            )}
                            {droneApp.maxWindResistanceMps != null && (
                              <DetailField
                                label={tr('Kháng gió tối đa', 'Max wind resistance')}
                                value={`${droneApp.maxWindResistanceMps} m/s`}
                              />
                            )}
                            {droneApp.maxAltitudeMeters != null && (
                              <DetailField
                                label={tr('Trần bay tối đa', 'Max altitude')}
                                value={`${droneApp.maxAltitudeMeters} m`}
                              />
                            )}
                            {droneApp.opticalZoomLevel && (
                              <DetailField
                                label={tr('Zoom quang học', 'Optical zoom')}
                                value={droneApp.opticalZoomLevel}
                              />
                            )}
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                                {tr('Người gửi', 'Applicant')}
                              </Typography>
                              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.25 }}>
                                <Avatar
                                  src={inspectorAvatarUrl ?? undefined}
                                  alt={inspectorName}
                                  sx={{
                                    width: 28,
                                    height: 28,
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    bgcolor: 'primary.main',
                                    color: 'primary.contrastText',
                                  }}
                                >
                                  {getInitials(inspectorName)}
                                </Avatar>
                                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                                  {droneApp.inspectorFullName || '—'}
                                </Typography>
                              </Stack>
                            </Box>
                            <DetailField
                              label={tr('Email', 'Email')}
                              value={droneApp.inspectorEmail}
                            />
                            <DetailField
                              label={tr('Bằng lái', 'Pilot license')}
                              value={licenseDisplay || null}
                            />
                          </Box>
                        </>
                      );
                    })()}
                    {(() => {
                      const droneApp = selected as DroneRegistrationApplication;
                      const featureCodes =
                        droneApp.features && droneApp.features.length > 0
                          ? droneApp.features
                          : [
                              ...(droneApp.hasRtk ? ['RTK_POSITIONING'] : []),
                              ...(droneApp.hasThermalCamera ? ['THERMAL_CAMERA'] : []),
                            ];
                      if (featureCodes.length === 0) return null;
                      return (
                        <Box>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                            {tr('Tính năng & An toàn khai báo', 'Declared Capabilities & Safety')}
                          </Typography>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                            {featureCodes.map((code) => {
                              const cfg = droneFeatureConfigs.find((item) => item.code === code);
                              const label = cfg ? (locale === 'vi' ? cfg.nameVi : cfg.nameEn) : code;
                              return <Chip key={code} size="small" label={label} variant="outlined" />;
                            })}
                          </Box>
                        </Box>
                      );
                    })()}
                    <Divider />
                    {((selected as DroneRegistrationApplication).imageFileKeys?.length ?? 0) > 0 && (
                      <Box>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', mb: 1 }}>
                          {tr('Hình ảnh thiết bị bay', 'Drone photos')}
                        </Typography>
                        {telemetryLoading ? (
                          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 2 }}>
                            <CircularProgress size={22} />
                            <Typography color="text.secondary">
                              {tr('Đang tải ảnh drone…', 'Loading drone photos…')}
                            </Typography>
                          </Stack>
                        ) : (
                          <Box
                            sx={{
                              display: 'grid',
                              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                              gap: 1.5,
                            }}
                          >
                            {droneImages.map((img) => (
                              <Box
                                key={img.label}
                                sx={{
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  borderRadius: '8px',
                                  p: 1.25,
                                }}
                              >
                                <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.75 }}>
                                  {img.label}
                                </Typography>
                                {img.failed || !img.url ? (
                                  <Typography variant="caption" color="error.main">
                                    {tr('Không tải được ảnh', 'Photo unavailable')}
                                  </Typography>
                                ) : (
                                  <Box
                                    component="img"
                                    src={img.url}
                                    alt={img.label}
                                    sx={{
                                      width: '100%',
                                      height: 180,
                                      objectFit: 'contain',
                                      borderRadius: '6px',
                                      bgcolor: 'background.default',
                                    }}
                                  />
                                )}
                                {img.url && (
                                  <Button
                                    size="small"
                                    startIcon={<OpenInNewRounded sx={{ fontSize: 14 }} />}
                                    onClick={() => setPdfModalDoc({ label: img.label, url: img.url, isImage: true })}
                                    sx={{ mt: 0.75, px: 0.5, fontSize: '0.75rem', textTransform: 'none' }}
                                  >
                                    {tr('Mở toàn màn hình', 'Open full size')}
                                  </Button>
                                )}
                              </Box>
                            ))}
                          </Box>
                        )}
                      </Box>
                    )}
                    <Box>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', mb: 1 }}>
                        {tr('Tài liệu đính kèm', 'Evidence documents')}
                      </Typography>
                      {telemetryLoading ? (
                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 2 }}>
                          <CircularProgress size={22} />
                          <Typography color="text.secondary">
                            {tr('Đang tải tài liệu…', 'Loading documents…')}
                          </Typography>
                        </Stack>
                      ) : evidenceDocs.length === 0 ? (
                        <Alert severity="info">{tr('Không có tài liệu đính kèm.', 'No evidence documents attached.')}</Alert>
                      ) : (
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                            gap: 1.5,
                          }}
                        >
                          {evidenceDocs.map((doc) => (
                            <Box
                              key={`${doc.type}-${doc.label}`}
                              sx={{
                                border: '1px solid',
                                borderColor: 'divider',
                                borderRadius: '8px',
                                p: 1.25,
                              }}
                            >
                              <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.75 }}>
                                {doc.label}
                              </Typography>
                              {doc.failed || !doc.url ? (
                                <Typography variant="caption" color="error.main">
                                  {tr('Không tải được tài liệu', 'Document unavailable')}
                                </Typography>
                              ) : doc.isPdf ? (
                                <InlinePdfViewer
                                  src={doc.url}
                                  title={doc.label}
                                  height={220}
                                  compact
                                />
                              ) : doc.isDocx ? (
                                <Stack
                                  spacing={1}
                                  sx={{
                                    height: 180,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: '6px',
                                    bgcolor: 'background.default',
                                    border: '1px dashed',
                                    borderColor: 'divider',
                                  }}
                                >
                                  <DescriptionOutlined sx={{ fontSize: 36, color: 'primary.main' }} />
                                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                                    {tr('Tài liệu Word (.docx)', 'Word document (.docx)')}
                                  </Typography>
                                </Stack>
                              ) : (
                                <Box
                                  component="img"
                                  src={doc.url}
                                  alt={doc.label}
                                  sx={{
                                    width: '100%',
                                    height: 180,
                                    objectFit: 'contain',
                                    borderRadius: '6px',
                                    bgcolor: 'background.default',
                                  }}
                                />
                              )}
                              {doc.url && doc.isDocx ? (
                                <Button
                                  size="small"
                                  component="a"
                                  href={doc.url}
                                  download={`${doc.type.toLowerCase()}.docx`}
                                  startIcon={<DownloadRounded sx={{ fontSize: 14 }} />}
                                  sx={{ mt: 0.75, px: 0.5, fontSize: '0.75rem', textTransform: 'none' }}
                                >
                                  {tr('Tải tài liệu (.docx)', 'Download (.docx)')}
                                </Button>
                              ) : doc.url ? (
                                <Button
                                  size="small"
                                  startIcon={<OpenInNewRounded sx={{ fontSize: 14 }} />}
                                  onClick={() =>
                                    setPdfModalDoc({ label: doc.label, url: doc.url, isImage: !doc.isPdf })
                                  }
                                  sx={{ mt: 0.75, px: 0.5, fontSize: '0.75rem', textTransform: 'none' }}
                                >
                                  {doc.isPdf
                                    ? tr('Xem toàn màn hình', 'Open full size')
                                    : tr('Mở toàn màn hình', 'Open full size')}
                                </Button>
                              ) : null}
                            </Box>
                          ))}
                        </Box>
                      )}
                    </Box>
                </>

                {selected.status !== 'PENDING' ? (
                  <Alert
                    severity={selected.status === 'APPROVED' ? 'success' : 'error'}
                    variant="outlined"
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {selected.status === 'APPROVED'
                        ? tr('Hồ sơ drone đã được phê duyệt', 'Drone registration approved')
                        : tr('Hồ sơ drone đã bị từ chối', 'Drone registration rejected')}
                    </Typography>
                    {selected.reviewNote && (
                      <Typography variant="body2" sx={{ mt: 0.5 }}>
                        {selected.reviewNote}
                      </Typography>
                    )}
                  </Alert>
                ) : !canReview ? (
                  <Alert severity="info" variant="outlined">
                    {tr(
                      'Admin chỉ có quyền xem hồ sơ. Chỉ Manager mới có thể phê duyệt hoặc từ chối đăng ký Drone.',
                      'Admin has read-only access. Only Manager can approve or reject Drone registrations.',
                    )}
                  </Alert>
                ) : null}
              </Stack>
            </DialogContent>
            {canReview && selected.status === 'PENDING' && (
              <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<HighlightOffRounded />}
                  onClick={() => setDroneRejectionOpen(true)}
                  disabled={pending}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, px: 2.5 }}
                >
                  {tr('Từ chối', 'Reject')}
                </Button>
                <Button
                  variant="contained"
                  color="success"
                  startIcon={<CheckCircleOutlineRounded />}
                  onClick={() => void submitReview('approve')}
                  disabled={pending}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, px: 2.5 }}
                >
                  {pending && pendingDecision === 'approve'
                    ? tr('Đang lưu…', 'Saving…')
                    : tr('Duyệt', 'Approve')}
                </Button>
              </DialogActions>
            )}
          </>
        )}
      </Dialog>

      <Dialog
        open={droneRejectionOpen && canReview && selected?.status === 'PENDING'}
        onClose={() => (pending ? undefined : closeDroneRejection())}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{tr('Từ chối hồ sơ Drone', 'Reject drone registration')}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {droneRejectionError && <Alert severity="error">{droneRejectionError}</Alert>}
            <TextField
              autoFocus
              required
              multiline
              minRows={3}
              label={tr('Lý do từ chối', 'Rejection reason')}
              value={droneRejectionReason}
              onChange={(event) => setDroneRejectionReason(event.target.value)}
              disabled={pending}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
          <Button onClick={closeDroneRejection} disabled={pending}>
            {tr('Hủy', 'Cancel')}
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => void submitReview('reject')}
            disabled={pending || !droneRejectionReason.trim()}
          >
            {pending && pendingDecision === 'reject'
              ? tr('Đang lưu…', 'Saving…')
              : tr('Xác nhận từ chối', 'Confirm rejection')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Inspector application review dialog */}
      <Dialog open={Boolean(selectedApplication)} onClose={closeInspectorAppDialog} fullWidth maxWidth="md">
        {selectedApplication && (
          <>
            <DialogTitle
              sx={{
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                pr: 1.5,
              }}
            >
              <span>
                {canReview
                  ? tr('Thẩm định Đơn đăng ký Inspector', 'Review Inspector Application')
                  : tr('Chi tiết hồ sơ Kiểm định viên (Chỉ xem)', 'Inspector application details (Read-only)')}
              </span>
              <IconButton
                size="small"
                onClick={closeInspectorAppDialog}
                disabled={appPending}
                aria-label={tr('Đóng', 'Close')}
                sx={{ color: 'text.secondary' }}
              >
                <CloseRounded fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              <Stack spacing={2}>
                {appError && <Alert severity="error">{appError}</Alert>}
                {selectedApplication.status === 'APPROVED' && (
                  <Alert severity="success" variant="outlined">
                    {tr('Hồ sơ Inspector đã được duyệt', 'Inspector application approved')}
                  </Alert>
                )}
                {selectedApplication.status === 'PENDING_REVIEW' && !appStillPending && (
                  <Alert severity="info" variant="outlined">
                    {tr('Hồ sơ đã rời danh sách chờ duyệt.', 'This application has left the review queue.')}
                  </Alert>
                )}
                <Box
                  sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}
                >
                  <DetailField label={tr('Họ tên', 'Full name')} value={selectedApplication.fullName} />
                  <DetailField label={tr('Email', 'Email')} value={selectedApplication.email} />
                  <DetailField label={tr('Điện thoại', 'Phone')} value={selectedApplication.phoneNumber} />
                  <DetailField label={tr('CCCD', 'Citizen ID')} value={selectedApplication.citizenId} />
                  <DetailField
                    label={tr('Số bằng lái', 'License number')}
                    value={selectedApplication.pilotLicenseNumber}
                  />
                  <DetailField
                    label={tr('Hạng bằng', 'License class')}
                    value={selectedApplication.pilotLicenseClass}
                  />
                  <DetailField
                    label={tr('Hết hạn bằng', 'License expiry')}
                    value={selectedApplication.pilotLicenseExpiresAt}
                  />
                  <DetailField label={tr('Địa chỉ', 'Address')} value={selectedApplication.address} />
                </Box>

                <Divider />

                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', mb: 1 }}>
                    {tr('Ảnh CCCD mặt trước & mặt sau', 'Citizen ID Front & Back Photos')}
                  </Typography>
                  {appScanLoading ? (
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 2 }}>
                      <CircularProgress size={22} />
                      <Typography color="text.secondary">{tr('Đang tải ảnh CCCD…', 'Loading ID photos…')}</Typography>
                    </Stack>
                  ) : (
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                      {[
                        { label: tr('CCCD mặt trước', 'Front photo'), url: appCccdFrontUrl },
                        { label: tr('CCCD mặt sau', 'Back photo'), url: appCccdBackUrl },
                      ].map((item) => (
                        <Box
                          key={item.label}
                          sx={{
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: '8px',
                            p: 1,
                          }}
                        >
                          <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                            {item.label}
                          </Typography>
                          {item.url ? (
                            <Box
                              component="img"
                              src={item.url}
                              alt={item.label}
                              sx={{
                                width: '100%',
                                maxHeight: 200,
                                objectFit: 'contain',
                                borderRadius: '6px',
                                bgcolor: 'action.hover',
                              }}
                            />
                          ) : (
                            <Alert severity="warning" sx={{ py: 0.25 }}>
                              {tr('Chưa có ảnh.', 'No photo.')}
                            </Alert>
                          )}
                        </Box>
                      ))}
                    </Box>
                  )}
                </Box>

                <Divider />

                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', mb: 1 }}>
                    {tr('Bản scan bằng lái', 'License scan')}
                  </Typography>
                  {appScanLoading ? (
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 2 }}>
                      <CircularProgress size={22} />
                      <Typography color="text.secondary">{tr('Đang tải bản scan…', 'Loading scan…')}</Typography>
                    </Stack>
                  ) : appScanUrl ? (
                    appScanIsPdf ? (
                      <InlinePdfViewer
                        src={appScanUrl}
                        title={tr('Bản scan bằng lái', 'License scan')}
                        height={320}
                      />
                    ) : (
                      <Box
                        component="img"
                        src={appScanUrl}
                        alt={tr('Bản scan bằng lái', 'License scan')}
                        sx={{
                          maxWidth: '100%',
                          maxHeight: 320,
                          objectFit: 'contain',
                          borderRadius: '8px',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      />
                    )
                  ) : (
                    <Alert severity="warning">
                      {tr('Chưa có bản scan bằng lái.', 'No license scan attached.')}
                    </Alert>
                  )}
                </Box>

                <Divider />

                {canReview && (appStillPending || selectedApplication.status === 'APPROVED') ? (
                  <>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                      <Button
                        variant="outlined"
                        component="label"
                        startIcon={<UploadFileRounded />}
                        disabled={uploadingContractId === selectedApplication.id}
                      >
                        {uploadingContractId === selectedApplication.id
                          ? tr('Đang tải lên…', 'Uploading…')
                          : tr('Tải lên hợp đồng đã ký', 'Upload signed contract')}
                        <input
                          type="file"
                          hidden
                          accept="application/pdf,image/png,image/jpeg,image/webp"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            if (file) void uploadSignedContract(selectedApplication, file);
                          }}
                        />
                      </Button>
                      {selectedApplication.hasSignedContract && (
                        <Chip
                          size="small"
                          color="success"
                          variant="outlined"
                          label={tr('Đã có hợp đồng đã ký', 'Signed contract uploaded')}
                          sx={{ alignSelf: 'center', fontWeight: 600 }}
                        />
                      )}
                    </Stack>

                    {canDecideApplication && showAppRejectionForm && (
                      <TextField
                        autoFocus
                        required
                        multiline
                        minRows={3}
                        label={tr('Lý do từ chối', 'Rejection reason')}
                        value={appRejectReason}
                        onChange={(event) => setAppRejectReason(event.target.value)}
                        disabled={appPending}
                        slotProps={{ htmlInput: { maxLength: 1000 } }}
                      />
                    )}
                  </>
                ) : !canReview && (
                  <Alert severity="info" variant="outlined">
                    {tr(
                      'Admin chỉ có quyền xem hồ sơ. Chỉ Manager mới có thể tải hợp đồng, phê duyệt hoặc từ chối đơn Inspector.',
                      'Admin has read-only access. Only Manager can upload contracts, approve, or reject Inspector applications.',
                    )}
                  </Alert>
                )}
              </Stack>
            </DialogContent>
            {canDecideApplication && (
              <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                {showAppRejectionForm ? (
                  <>
                    <Button
                      onClick={() => {
                        setShowAppRejectionForm(false);
                        setAppRejectReason('');
                        setAppError(null);
                      }}
                      disabled={appPending}
                    >
                      {tr('Hủy', 'Cancel')}
                    </Button>
                    <Button
                      variant="contained"
                      color="error"
                      onClick={() => void submitInspectorAppReview('reject')}
                      disabled={appPending || !appRejectReason.trim()}
                      sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, px: 2.5 }}
                    >
                      {appPending && appPendingDecision === 'reject'
                        ? tr('Đang lưu…', 'Saving…')
                        : tr('Xác nhận từ chối', 'Confirm rejection')}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outlined"
                      color="error"
                      startIcon={<HighlightOffRounded />}
                      onClick={() => setShowAppRejectionForm(true)}
                      disabled={appPending}
                      sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, px: 2.5 }}
                    >
                      {tr('Từ chối', 'Reject')}
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={<CheckCircleOutlineRounded />}
                      onClick={() => void submitInspectorAppReview('approve')}
                      disabled={appPending}
                      sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, px: 2.5 }}
                    >
                      {appPending && appPendingDecision === 'approve'
                        ? tr('Đang lưu…', 'Saving…')
                        : tr('Duyệt', 'Approve')}
                    </Button>
                  </>
                )}
              </DialogActions>
            )}
          </>
        )}
      </Dialog>

      <InlinePdfModal
        open={Boolean(pdfModalDoc)}
        onClose={() => setPdfModalDoc(null)}
        title={pdfModalDoc?.label ?? tr('Tài liệu PDF', 'PDF Document')}
        src={pdfModalDoc?.url ?? null}
        isImage={Boolean(pdfModalDoc?.isImage)}
      />
    </Box>
  );
}

function QueueTable({
  headers,
  ariaLabel,
  children,
  mobileCards,
  totalCount,
  page,
  rowsPerPage,
  onPageChange,
  summaryText,
}: {
  headers: string[];
  ariaLabel: string;
  children: ReactNode;
  mobileCards?: ReactNode;
  totalCount: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (nextPage: number) => void;
  summaryText: string;
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden', borderColor: 'divider' }}>
      {isMobile && mobileCards ? (
        mobileCards
      ) : (
        <TableContainer>
          <Table aria-label={ariaLabel}>
            <TableHead>
              <TableRow>
                {headers.map((header, index) => (
                  <TableCell
                    key={header || `actions-${index}`}
                    align={index === headers.length - 1 ? 'right' : 'left'}
                    sx={{
                      bgcolor: (muiTheme) =>
                        muiTheme.palette.mode === 'dark'
                          ? 'rgba(255, 255, 255, 0.03)'
                          : '#F9FAFB',
                      color: 'text.secondary',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                      py: 1.25,
                      px: 2,
                    }}
                  >
                    {header}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>{children}</TableBody>
          </Table>
        </TableContainer>
      )}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: { xs: 2, sm: 2.5 },
          py: 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
          flexWrap: 'wrap',
          gap: 1.5,
        }}
      >
        <Typography
          variant="body2"
          sx={{ color: 'text.secondary', fontSize: '0.875rem', fontVariantNumeric: 'tabular-nums' }}
        >
          {summaryText}
        </Typography>
        <Pagination
          count={Math.max(1, Math.ceil(totalCount / rowsPerPage))}
          page={page + 1}
          onChange={(_, nextPage) => onPageChange(nextPage - 1)}
          shape="rounded"
          size="small"
          sx={{
            '& .MuiPaginationItem-root': {
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '0.8125rem',
              color: 'text.primary',
            },
            '& .MuiPaginationItem-page.Mui-selected': {
              bgcolor: 'primary.main',
              color: '#FFFFFF',
              '&:hover': { bgcolor: 'primary.dark' },
            },
            '& .MuiPaginationItem-previousNext': {
              border: '1px solid',
              borderColor: 'divider',
            },
          }}
        />
      </Box>
    </Paper>
  );
}

function DroneRowThumbnail({
  applicationId,
  hasImage,
  alt,
}: {
  applicationId: string;
  hasImage: boolean;
  alt: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!hasImage) return;
    let active = true;
    let objectUrl: string | null = null;

    mf1ReviewApi
      .droneEvidence(applicationId, 'DRONE_IMAGE_0')
      .then((blob) => {
        if (!active || !blob.type.startsWith('image/')) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        // Keep the fallback drone icon tile when the thumbnail cannot be fetched.
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [applicationId, hasImage]);

  if (url) {
    return (
      <Box
        component="img"
        src={url}
        alt={alt}
        sx={{
          width: 44,
          height: 44,
          borderRadius: '8px',
          objectFit: 'cover',
          flexShrink: 0,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.default',
        }}
      />
    );
  }

  return (
    <Box
      aria-label={alt}
      sx={{
        width: 44,
        height: 44,
        borderRadius: '8px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'action.hover',
        color: 'text.secondary',
      }}
    >
      <FlightTakeoffRounded sx={{ fontSize: 20 }} />
    </Box>
  );
}

function DetailField({ label, value }: { label: string; value?: string | null | undefined }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography variant="body2" color={value ? 'text.primary' : 'text.secondary'} sx={{ overflowWrap: 'anywhere' }}>
        {value || '—'}
      </Typography>
    </Box>
  );
}
