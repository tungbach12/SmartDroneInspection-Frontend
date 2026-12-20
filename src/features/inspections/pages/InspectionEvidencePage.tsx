import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  TablePagination,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { useAuthStore } from '@/features/auth/store/authStore';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { useToastStore } from '@/shared/ui/Toast';
import { inspectionApi, type EvidenceItem } from '../api/inspectionApi';
import {
  useInvalidateInspectionEvidence,
  useInspectionEvidence,
  useInspectionEvidenceQuery,
  useInspectionFindings,
  useInspectionWorkflowState,
  useFieldSessions,
  useReportVersions,
  useRetireEvidence,
  useRetryEvidenceProcessing,
  useBulkRetireEvidence,
  useUploadInspectionEvidence,
  useUpdateEvidenceCategory,
  useBulkUpdateEvidenceCategory,
  useInspection,
  useReinspectionVerifications,
  useUpdateReinspectionVerification,
} from '../hooks/useInspections';
import { EvidenceCaptureList } from '../components/EvidenceCaptureList';
import {
  ALL_BUCKETS_KEY,
  EvidenceBucketWorkspace,
  type EvidenceItemBucket,
} from '../components/EvidenceBucketWorkspace';
import { CategorySelectField } from '../components/CategorySelectField';
import { EvidenceGpsMapDialog } from '../components/EvidenceGpsMapDialog';
import { EvidencePreviewStage } from '../components/EvidencePreviewStage';
import {
  EvidenceUploadToolbar,
  type QueuedUploadFile,
  type SavedUploadRef,
} from '../components/EvidenceUploadToolbar';
import { TargetFlightShotList } from '../components/TargetFlightShotList';
import { formatItemMediaQuotaMessage } from '../components/itemMediaQuota';
import { VideoFrameCropDialog } from '../components/VideoFrameCropDialog';
import { StepActionBar } from '../components/StepActionBar';
import type { MediaSeekRequest } from '@/shared/ui/AuthenticatedMedia';
import { EmptyState } from '@/shared/ui/EmptyState';
import { QueryState } from '@/shared/ui/QueryState';
import type { EvidenceQueryFilters } from '../hooks/useInspections';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  resolveUniqueEvidenceFileName,
  type DuplicateFilenameResolution,
} from '../utils/evidenceFileName';
import {
  UNCATEGORIZED_CATEGORY,
  formatEvidenceCategoryLabel,
  getCategoryOptionsForInspection,
  groupAndSortByCategory,
  normalizeEvidenceCategory,
  resolveCategoryMatch,
} from '../utils/evidenceCategory';
import {
  formatMmSs,
  hasValidGps,
  savedUploadEntryKey,
} from '../utils/evidenceFormatting';

const MAX_IMAGE_OR_DOC_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
const DEFAULT_CHUNK_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_CHUNK_RETRIES = 3;

function savedUploadStorageKey(inspectionId: string): string {
  return `sdi-resumable-uploads:${inspectionId}`;
}

function readSavedUploads(inspectionId: string): Record<string, SavedUploadRef> {
  if (!inspectionId || typeof window === 'undefined' || !window.sessionStorage) return {};
  try {
    const raw = window.sessionStorage.getItem(savedUploadStorageKey(inspectionId));
    return raw ? (JSON.parse(raw) as Record<string, SavedUploadRef>) : {};
  } catch {
    return {};
  }
}

function writeSavedUploads(inspectionId: string, entries: Record<string, SavedUploadRef>) {
  if (!inspectionId || typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (Object.keys(entries).length === 0) {
      window.sessionStorage.removeItem(savedUploadStorageKey(inspectionId));
    } else {
      window.sessionStorage.setItem(savedUploadStorageKey(inspectionId), JSON.stringify(entries));
    }
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

export default function InspectionEvidencePage() {
  const { t, locale } = useLocale();
  const showToast = useToastStore((state) => state.showToast);
  const { inspectionId = '' } = useParams();
  const isInspector = useAuthStore((state) => state.roles.includes('INSPECTOR'));

  const [filterMode, setFilterMode] =
    useState<NonNullable<EvidenceQueryFilters['status']>>('ACTIVE');
  const [fileTypeFilter, setFileTypeFilter] =
    useState<NonNullable<EvidenceQueryFilters['mediaType']>>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const allEvidence = useInspectionEvidence(inspectionId);
  const inspectionQuery = useInspection?.(inspectionId);
  const inspection = inspectionQuery?.data;
  const rawKnownItems = Array.isArray(allEvidence.data)
    ? allEvidence.data
    : ((allEvidence.data as { items?: EvidenceItem[] } | undefined)?.items ?? []);
  const hasCategoryWorkspace =
    (inspection?.inspectionItems?.length ?? 0) > 0 ||
    rawKnownItems.some((item) => Boolean(normalizeEvidenceCategory(item.inspectionItem)));

  const evidence = useInspectionEvidenceQuery(inspectionId, {
    status: filterMode,
    mediaType: fileTypeFilter,
    search: searchQuery,
    page: hasCategoryWorkspace ? 1 : page,
    pageSize: hasCategoryWorkspace ? 200 : pageSize,
  });
  const workflow = useInspectionWorkflowState(inspectionId);
  const findingsQuery = useInspectionFindings(inspectionId);
  const sessionHistory = useFieldSessions(inspectionId, isInspector);
  const versions = useReportVersions(inspectionId);
  const invalidateEvidence = useInvalidateInspectionEvidence(inspectionId);
  const upload = useUploadInspectionEvidence(inspectionId);
  const retire = useRetireEvidence(inspectionId);
  const retryProcessing = useRetryEvidenceProcessing(inspectionId);
  const bulkRetire = useBulkRetireEvidence(inspectionId);
  const updateEvidenceCategory = useUpdateEvidenceCategory?.(inspectionId);
  const bulkUpdateEvidenceCategory = useBulkUpdateEvidenceCategory?.(inspectionId);

  const isReinspection = inspection?.inspectionType === 'RE_INSPECTION';
  const reinspectionVerifications = useReinspectionVerifications?.(
    isReinspection ? inspectionId : '',
  );
  const updateVerificationMutation = useUpdateReinspectionVerification?.(inspectionId);

  const handleLinkEvidence = async (verificationId: string, evidenceId: string) => {
    const item = reinspectionVerifications?.data?.find((v) => v.id === verificationId);
    if (!item || !updateVerificationMutation) return;
    await updateVerificationMutation.mutateAsync({
      verificationId,
      payload: {
        resolutionStatus: item.resolutionStatus,
        newEvidenceId: evidenceId ? evidenceId : null,
        inspectorNotes: item.inspectorNotes ?? null,
      },
    });
  };

  const [queue, setQueue] = useState<QueuedUploadFile[]>([]);
  const [activeBucketKey, setActiveBucketKey] = useState<string | null>(null);
  const [showBulkCategoryDialog, setShowBulkCategoryDialog] = useState(false);
  const [bulkCategoryDraft, setBulkCategoryDraft] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [fileErrors, setFileErrors] = useState<Record<string, { label: string; message: string }>>({});
  const [fileProgress, setFileProgress] = useState<Record<string, number>>({});
  const [activeUploadSession, setActiveUploadSession] = useState<{
    queueId: string;
    fileName: string;
    sessionId: string;
  } | null>(null);
  const [savedUploads, setSavedUploads] = useState<Record<string, SavedUploadRef>>(() =>
    readSavedUploads(inspectionId),
  );
  const queueCounterRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const cancelledFilesRef = useRef<Set<string>>(new Set());
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null);
  const [mapDialogEvidence, setMapDialogEvidence] = useState<EvidenceItem | null>(null);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingLinkedFindings, setDeletingLinkedFindings] = useState(false);
  const [deleteLinkedError, setDeleteLinkedError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const seekNonceRef = useRef(0);
  const [seekRequest, setSeekRequest] = useState<MediaSeekRequest | null>(null);
  const [videoPlayback, setVideoPlayback] = useState<{
    evidenceId: string | null;
    currentTime: number;
    duration: number;
    paused: boolean;
  }>({ evidenceId: null, currentTime: 0, duration: 0, paused: true });
  const [cropDialogState, setCropDialogState] = useState<{
    open: boolean;
    frameDataUrl: string | null;
    naturalWidth: number;
    naturalHeight: number;
    timestampSeconds: number;
  }>({
    open: false,
    frameDataUrl: null,
    naturalWidth: 960,
    naturalHeight: 720,
    timestampSeconds: 0,
  });
  const [savingCropped, setSavingCropped] = useState(false);
  const [videoActionError, setVideoActionError] = useState<string | null>(null);
  const [videoCaptureNotice, setVideoCaptureNotice] = useState<string | null>(null);

  const displayedEvidenceItems = evidence.data?.items ?? [];
  const totalEvidenceCount = evidence.data?.totalCount ?? 0;
  const activeCount = evidence.data?.activeCount ?? 0;
  const retiredCount = evidence.data?.retiredCount ?? 0;
  const currentEvidenceItems = displayedEvidenceItems.filter((item) => !item.isDeleted);
  const currentVersion = versions.data?.[0] ?? null;
  const evidenceLocked =
    Boolean(
      currentVersion && ['SUBMITTED', 'APPROVED', 'PUBLISHED', 'SUPERSEDED'].includes(currentVersion.status),
    ) || workflow.data?.status === 'COMPLETED';
  const isReturnedRevision = currentVersion?.status === 'RETURNED';
  const completedFieldSessionId = sessionHistory.data
    ?.filter((session) => session.status === 'FIELD_COMPLETED')
    .at(-1)?.id;
  const hasCompletedFieldSession = Boolean(completedFieldSessionId);
  const canEditEvidence =
    isInspector &&
    (workflow.data?.status === 'FIELD_COMPLETED' ||
      hasCompletedFieldSession) &&
    !evidenceLocked;
  const canUploadEvidence =
    isInspector &&
    (workflow.data?.status === 'FIELD_COMPLETED' ||
      hasCompletedFieldSession) &&
    !evidenceLocked;
  const hasPendingProcessing = displayedEvidenceItems.some(
    (item) => item.processingStatus === 'PENDING' || item.processingStatus === 'PROCESSING',
  );

  useEffect(() => {
    setSavedUploads(readSavedUploads(inspectionId));
    setActiveBucketKey(null);
  }, [inspectionId]);

  useEffect(() => {
    if (!hasPendingProcessing) return;
    const timer = window.setInterval(() => {
      void evidence.refetch();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasPendingProcessing, evidence]);

  const updateStatus = (value: NonNullable<EvidenceQueryFilters['status']>) => {
    setFilterMode(value);
    setPage(1);
    setActiveBucketKey(null);
    setSelectedBatchIds([]);
    setShowDeleteConfirm(false);
  };
  const updateMediaType = (value: NonNullable<EvidenceQueryFilters['mediaType']>) => {
    setFileTypeFilter(value);
    setPage(1);
    setActiveBucketKey(null);
    setSelectedBatchIds([]);
    setShowDeleteConfirm(false);
  };
  const updateSearch = (value: string) => {
    setSearchQuery(value);
    setPage(1);
    setActiveBucketKey(null);
    setSelectedBatchIds([]);
    setShowDeleteConfirm(false);
  };

  const handleSelectBucket = (nextBucketKey: string) => {
    setActiveBucketKey(nextBucketKey);
    setSelectedBatchIds([]);
    setShowDeleteConfirm(false);
    setVideoActionError(null);
    setVideoCaptureNotice(null);
  };

  const updateSavedUploadMap = (
    updater: (prev: Record<string, SavedUploadRef>) => Record<string, SavedUploadRef>,
  ) => {
    setSavedUploads((prev) => {
      const next = updater(prev);
      writeSavedUploads(inspectionId, next);
      return next;
    });
  };

  const handleStageFiles = (chosen: File[], targetCategory: string | null = null) => {
    if (chosen.length === 0) return;
    const existingVideoBytes = queue
      .filter((item) => item.file.type === 'video/mp4')
      .reduce((sum, item) => sum + item.file.size, 0);
    let runningVideoBytes = existingVideoBytes;
    const accepted: QueuedUploadFile[] = [];
    const errors: Record<string, { label: string; message: string }> = {};

    for (const file of chosen) {
      if (file.size <= 0) {
        errors[`stage:${file.name}:${queueCounterRef.current++}`] = {
          label: file.name,
          message: t('File is empty and cannot be uploaded.'),
        };
        continue;
      }
      const isMp4 = file.type === 'video/mp4';
      if (isMp4) {
        if (file.size > MAX_VIDEO_BYTES || runningVideoBytes + file.size > MAX_VIDEO_BYTES) {
          errors[`stage:${file.name}:${queueCounterRef.current++}`] = {
            label: file.name,
            message: t('Video uploads cannot exceed 2 GB in total.'),
          };
          continue;
        }
        runningVideoBytes += file.size;
      } else if (file.size > MAX_IMAGE_OR_DOC_BYTES) {
        errors[`stage:${file.name}:${queueCounterRef.current++}`] = {
          label: file.name,
          message: t('Images and PDFs cannot exceed 10 MB.'),
        };
        continue;
      }
      accepted.push({
        id: `${file.name}::${file.size}::${queueCounterRef.current++}`,
        file,
        inspectionItem: targetCategory,
      });
    }

    if (accepted.length > 0) {
      setQueue((prev) => [...prev, ...accepted]);
    }
    if (Object.keys(errors).length > 0) {
      setFileErrors((prev) => ({ ...prev, ...errors }));
    }
  };

  const removeFromQueue = (queueId: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== queueId));
    setFileErrors((prev) => {
      if (!(queueId in prev)) return prev;
      const next = { ...prev };
      delete next[queueId];
      return next;
    });
    setFileProgress((prev) => {
      if (!(queueId in prev)) return prev;
      const next = { ...prev };
      delete next[queueId];
      return next;
    });
  };

  const uploadResumableVideo = async (item: QueuedUploadFile): Promise<string | null> => {
    const { file } = item;
    const entryKey = savedUploadEntryKey(file.name, file.size);
    let session = null as Awaited<ReturnType<typeof inspectionApi.beginEvidenceUpload>> | null;
    const existingRef = readSavedUploads(inspectionId)[entryKey];

    if (existingRef) {
      try {
        const remoteStatus = await inspectionApi.getEvidenceUploadStatus(
          inspectionId,
          existingRef.sessionId,
        );
        if (remoteStatus.status === 'OPEN') {
          session = remoteStatus;
        } else if (remoteStatus.status === 'PROCESSING' || remoteStatus.status === 'READY') {
          updateSavedUploadMap((prev) => {
            const next = { ...prev };
            delete next[entryKey];
            return next;
          });
          setFileProgress((prev) => ({ ...prev, [item.id]: 100 }));
          return remoteStatus.fileName;
        }
      } catch {
        // Session expired/not found; clear stale reference and create a fresh session below.
      }
    }

    if (!session) {
      session = await inspectionApi.beginEvidenceUpload(inspectionId, {
        fileName: file.name,
        contentType: file.type || 'video/mp4',
        totalSizeBytes: file.size,
        ...(completedFieldSessionId ? { fieldSessionId: completedFieldSessionId } : {}),
        ...(item.inspectionItem ? { inspectionItem: item.inspectionItem } : {}),
      });
      updateSavedUploadMap((prev) => ({
        ...prev,
        [entryKey]: {
          sessionId: session!.sessionId,
          fileName: file.name,
          sizeBytes: file.size,
        },
      }));
    }

    setActiveUploadSession({
      queueId: item.id,
      fileName: session.fileName || file.name,
      sessionId: session.sessionId,
    });
    const chunkSize = session.chunkSizeBytes || DEFAULT_CHUNK_SIZE_BYTES;
    const completedSet = new Set(session.uploadedPartNumbers ?? []);
    const initialCompletedBytes = Array.from(completedSet).reduce((sum, partNo) => {
      const start = (partNo - 1) * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      return sum + Math.max(0, end - start);
    }, 0);
    setFileProgress((prev) => ({
      ...prev,
      [item.id]: Math.min(99, Math.round((initialCompletedBytes / file.size) * 100)),
    }));

    for (let partNo = 1; partNo <= session.totalParts; partNo++) {
      if (cancelledFilesRef.current.has(item.id)) {
        return null;
      }
      if (completedSet.has(partNo)) continue;
      const start = (partNo - 1) * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const chunk = file.slice(start, end, file.type || 'video/mp4');

      let attempt = 0;
      let uploaded = false;
      while (!uploaded) {
        if (cancelledFilesRef.current.has(item.id)) {
          return null;
        }
        attempt += 1;
        const controller = new AbortController();
        activeAbortRef.current = controller;
        try {
          const updatedSession = await inspectionApi.uploadEvidencePart(
            inspectionId,
            session.sessionId,
            partNo,
            chunk,
            {
              signal: controller.signal,
              onProgress: (loaded) => {
                const confirmedBytes = (partNo - 1) * chunkSize;
                const pct = Math.min(99, Math.round(((confirmedBytes + loaded) / file.size) * 100));
                setFileProgress((prev) => ({ ...prev, [item.id]: pct }));
              },
            },
          );
          for (const donePart of updatedSession.uploadedPartNumbers ?? [partNo]) {
            completedSet.add(donePart);
          }
          uploaded = true;
        } catch (chunkErr) {
          if (cancelledFilesRef.current.has(item.id) || attempt >= MAX_CHUNK_RETRIES) {
            throw chunkErr;
          }
          await new Promise((resolve) => window.setTimeout(resolve, attempt * 400));
        } finally {
          if (activeAbortRef.current === controller) {
            activeAbortRef.current = null;
          }
        }
      }
    }

    const completedSession = await inspectionApi.completeEvidenceUpload(
      inspectionId,
      session.sessionId,
    );
    updateSavedUploadMap((prev) => {
      const next = { ...prev };
      delete next[entryKey];
      return next;
    });
    setFileProgress((prev) => ({ ...prev, [item.id]: 100 }));
    await invalidateEvidence();
    const resolvedFileName = completedSession.fileName || session.fileName || file.name;
    if (resolvedFileName !== file.name) {
      showToast(
        `${t('Duplicate filename')} "${file.name}" → ${t('saved as')} "${resolvedFileName}"`,
        'info',
      );
    } else {
      showToast(`Uploaded ${resolvedFileName}`, 'success');
    }
    return resolvedFileName;
  };

  const handleCancelResumableUpload = async (item: QueuedUploadFile) => {
    const { file } = item;
    cancelledFilesRef.current.add(item.id);
    activeAbortRef.current?.abort();
    const saved = savedUploads[savedUploadEntryKey(file.name, file.size)];
    if (saved) {
      try {
        await inspectionApi.cancelEvidenceUpload(inspectionId, saved.sessionId);
      } catch {
        // Ignore cancellation errors if session already expired/completed.
      }
      updateSavedUploadMap((prev) => {
        const next = { ...prev };
        delete next[savedUploadEntryKey(file.name, file.size)];
        return next;
      });
    }
    setActiveUploadSession((curr) => (curr?.queueId === item.id ? null : curr));
    removeFromQueue(item.id);
  };

  const uploadQueue = async () => {
    if (uploading || queue.length === 0) return;
    setUploading(true);
    cancelledFilesRef.current.clear();
    for (const item of [...queue]) {
      const { file } = item;
      if (cancelledFilesRef.current.has(item.id)) continue;
      try {
        if (file.type === 'video/mp4') {
          await uploadResumableVideo(item);
        } else {
          await upload.mutateAsync({
            file,
            ...(completedFieldSessionId ? { fieldSessionId: completedFieldSessionId } : {}),
            ...(item.inspectionItem ? { inspectionItem: item.inspectionItem } : {}),
          });
        }
        if (!cancelledFilesRef.current.has(item.id)) {
          setQueue((prev) => prev.filter((queued) => queued.id !== item.id));
          setFileErrors((prev) => {
            if (!(item.id in prev)) return prev;
            const next = { ...prev };
            delete next[item.id];
            return next;
          });
          setFileProgress((prev) => {
            if (!(item.id in prev)) return prev;
            const next = { ...prev };
            delete next[item.id];
            return next;
          });
        }
      } catch (error) {
        if (cancelledFilesRef.current.has(item.id)) continue;
        setFileErrors((prev) => ({
          ...prev,
          [item.id]: {
            label: file.name,
            message: getErrorMessage(error, 'Upload failed. Retry to safely try again.'),
          },
        }));
      } finally {
        setActiveUploadSession((curr) => (curr?.queueId === item.id ? null : curr));
      }
    }
    setUploading(false);
  };

  const knownEvidenceItems = Array.isArray(allEvidence.data)
    ? allEvidence.data
    : ((allEvidence.data as { items?: typeof displayedEvidenceItems } | undefined)?.items ??
      displayedEvidenceItems);
  const categoryOptions = getCategoryOptionsForInspection(
    inspection,
    knownEvidenceItems.map((item) => item.inspectionItem),
  );
  const bucketMode = categoryOptions.length > 0;
  const statusScopedKnownItems = knownEvidenceItems.filter((item) => {
    if (filterMode === 'ACTIVE') return !item.isDeleted;
    if (filterMode === 'RETIRED') return item.isDeleted;
    return true;
  });

  const buckets: EvidenceItemBucket[] = bucketMode
    ? [
        ...categoryOptions.map((option, index) => {
          const targetKey = resolveCategoryMatch(option, categoryOptions).compareKey;
          return {
            key: targetKey,
            code: String(index + 1).padStart(2, '0'),
            label: formatEvidenceCategoryLabel(option, locale, t),
            inspectionItemValue: option,
            progress: inspection?.itemEvidenceProgress?.find((item) =>
              resolveCategoryMatch(item.itemLabel, categoryOptions).compareKey === targetKey),
            items: displayedEvidenceItems.filter(
              (item) =>
                resolveCategoryMatch(item.inspectionItem, categoryOptions).compareKey === targetKey,
            ),
            stagedItems: queue.filter(
              (q) =>
                resolveCategoryMatch(q.inspectionItem, categoryOptions).compareKey === targetKey,
            ),
          };
        }),
        {
          key: UNCATEGORIZED_CATEGORY,
          code: '••',
          label:
            locale === 'vi'
              ? 'Khác / Tổng quan hiện trường'
              : t('Others / General Site Context'),
          inspectionItemValue: null,
          isUncategorized: true,
          items: displayedEvidenceItems.filter(
            (item) =>
              resolveCategoryMatch(item.inspectionItem, categoryOptions).compareKey ===
              UNCATEGORIZED_CATEGORY,
          ),
          stagedItems: queue.filter(
            (q) =>
              resolveCategoryMatch(q.inspectionItem, categoryOptions).compareKey ===
              UNCATEGORIZED_CATEGORY,
          ),
        },
      ]
    : [];

  const coveredTargetCount = bucketMode
    ? buckets
        .filter((bucket) => !bucket.isUncategorized)
        .filter((bucket) =>
          statusScopedKnownItems.some(
            (item) =>
              resolveCategoryMatch(item.inspectionItem, categoryOptions).compareKey === bucket.key,
          ),
        ).length
    : 0;

  const resolvedActiveBucketKey =
    activeBucketKey === ALL_BUCKETS_KEY
      ? ALL_BUCKETS_KEY
      : activeBucketKey && buckets.some((bucket) => bucket.key === activeBucketKey)
        ? activeBucketKey
        : (buckets.find((bucket) => bucket.items.length > 0 || bucket.stagedItems.length > 0)?.key ??
          buckets[0]?.key ??
          UNCATEGORIZED_CATEGORY);
  const allBucketSortedItems = bucketMode ? buckets.flatMap((bucket) => bucket.items) : [];
  const activeBucket =
    bucketMode && resolvedActiveBucketKey !== ALL_BUCKETS_KEY
      ? (buckets.find((bucket) => bucket.key === resolvedActiveBucketKey) ?? buckets[0] ?? null)
      : null;

  const scopedEvidencePool = bucketMode
    ? resolvedActiveBucketKey === ALL_BUCKETS_KEY
      ? allBucketSortedItems
      : (activeBucket?.items ?? [])
    : displayedEvidenceItems;
  const scopedActiveItems = bucketMode
    ? scopedEvidencePool.filter((item) => !item.isDeleted)
    : currentEvidenceItems;
  const selectedEvidence =
    scopedEvidencePool.find((item) => item.id === selectedEvidenceId) ??
    scopedEvidencePool[0] ??
    null;
  const isPlaybackForSelected = Boolean(
    selectedEvidence && videoPlayback.evidenceId === selectedEvidence.id,
  );
  const activeVideoTime = isPlaybackForSelected ? videoPlayback.currentTime : 0;
  const activeVideoDuration = isPlaybackForSelected ? videoPlayback.duration : 0;

  const groupedDisplayedEvidence = groupAndSortByCategory(
    displayedEvidenceItems,
    inspection?.inspectionItems,
    (item) => item.inspectionItem,
    locale,
    t,
  );
  const stagedResolutionById = new Map<string, DuplicateFilenameResolution>();
  const takenLowerNames = new Set(
    knownEvidenceItems
      .map((item) => item.fileName?.toLowerCase())
      .filter((name): name is string => Boolean(name)),
  );
  for (const item of queue) {
    stagedResolutionById.set(item.id, resolveUniqueEvidenceFileName(item.file.name, takenLowerNames));
  }

  const allScopedActiveSelected =
    scopedActiveItems.length > 0 &&
    scopedActiveItems.every((item) => selectedBatchIds.includes(item.id));

  const hasBatchSelection = selectedBatchIds.length > 0;
  const deleteButtonLabel = allScopedActiveSelected
    ? `${t('Delete all')} (${scopedActiveItems.length})`
    : hasBatchSelection
      ? `${t('Delete selected')} (${selectedBatchIds.length})`
      : t('Delete evidence');

  const deleteTargetIds = hasBatchSelection
    ? selectedBatchIds.length > 0
      ? selectedBatchIds
      : scopedActiveItems.map((e) => e.id)
    : selectedEvidence && !selectedEvidence.isDeleted
      ? [selectedEvidence.id]
      : [];
  const linkedFindingsForTargets = (findingsQuery.data ?? []).filter(
    (finding) => !finding.isDeleted && Boolean(finding.evidenceId) && deleteTargetIds.includes(finding.evidenceId!),
  );

  const handleOpenDeleteConfirm = () => {
    setDeleteLinkedError(null);
    setShowDeleteConfirm(true);
    void findingsQuery.refetch?.();
  };

  const handleDeleteAction = async () => {
    if (deleteTargetIds.length === 0) return;
    setDeleteLinkedError(null);

    if (linkedFindingsForTargets.length > 0) {
      setDeletingLinkedFindings(true);
      try {
        // Delete sequentially to avoid concurrent confirmation-reopen lock contention on the inspection row.
        for (const finding of linkedFindingsForTargets) {
          await inspectionApi.deleteFinding(inspectionId, finding.id);
        }
        await invalidateEvidence();
        void findingsQuery.refetch?.();
      } catch (error) {
        setDeleteLinkedError(
          getErrorMessage(error, 'Could not remove linked findings before deleting captures.'),
        );
        return;
      } finally {
        setDeletingLinkedFindings(false);
      }
    }

    if (hasBatchSelection) {
      try {
        await bulkRetire.mutateAsync(deleteTargetIds);
        setSelectedBatchIds([]);
        setShowDeleteConfirm(false);
      } catch (error) {
        void findingsQuery.refetch?.();
        setDeleteLinkedError(getErrorMessage(error, 'Bulk delete was not completed.'));
      }
    } else if (selectedEvidence && !selectedEvidence.isDeleted) {
      retire.mutate(selectedEvidence.id);
      setShowDeleteConfirm(false);
    }
  };

  const handleOpenCropFromVideo = () => {
    setVideoActionError(null);
    setVideoCaptureNotice(null);
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.readyState < 2) {
      setVideoActionError(t('Wait for the video to load before capturing a frame.'));
      return;
    }
    videoEl.pause();
    const w = videoEl.videoWidth || 960;
    const h = videoEl.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/png');
    setCropDialogState({
      open: true,
      frameDataUrl: dataUrl,
      naturalWidth: w,
      naturalHeight: h,
      timestampSeconds: videoEl.currentTime || 0,
    });
  };

  const handleSaveCroppedFrame = async (
    file: File,
    locationDescription: string,
    croppedInspectionItem?: string | null,
  ) => {
    if (!selectedEvidence) return;
    const sourceVideoId = selectedEvidence.id;
    const capturedTimestamp = Math.round(cropDialogState.timestampSeconds * 10) / 10;
    const targetCategory = normalizeEvidenceCategory(
      croppedInspectionItem !== undefined
        ? croppedInspectionItem
        : selectedEvidence.inspectionItem,
    );
    setSavingCropped(true);
    try {
      // Pin selection to the source video so refetching keeps the video and timeline intact.
      setSelectedEvidenceId(sourceVideoId);
      const sessionTarget = selectedEvidence.fieldSessionId ?? completedFieldSessionId;
      const saved = await upload.mutateAsync({
        file,
        ...(sessionTarget ? { fieldSessionId: sessionTarget } : {}),
        sourceVideoEvidenceId: sourceVideoId,
        sourceTimestampSeconds: capturedTimestamp,
        ...(targetCategory ? { inspectionItem: targetCategory } : {}),
      });
      if (locationDescription) {
        await inspectionApi.updateEvidenceLocation(inspectionId, saved.id, locationDescription);
      }
      await evidence.refetch();
      setCropDialogState((prev) => ({ ...prev, open: false }));
      setVideoCaptureNotice(
        `${t('Saved captured frame')} ${saved.fileName} (${formatMmSs(capturedTimestamp)}).`,
      );
    } finally {
      setSavingCropped(false);
    }
  };

  const nextSeekNonce = () => {
    seekNonceRef.current += 1;
    return seekNonceRef.current;
  };

  const openVideoAtTimestamp = (videoEvidenceId: string, timestampSeconds: number) => {
    setVideoActionError(null);
    setVideoCaptureNotice(null);
    if (fileTypeFilter === 'IMAGE') {
      setFileTypeFilter('ALL');
    }
    const sourceVideo = displayedEvidenceItems.find((item) => item.id === videoEvidenceId);
    if (sourceVideo && bucketMode) {
      setActiveBucketKey(
        resolveCategoryMatch(sourceVideo.inspectionItem, categoryOptions).compareKey,
      );
    }
    setSelectedEvidenceId(videoEvidenceId);
    setSeekRequest({ timestampSeconds, nonce: nextSeekNonce() });
    setVideoPlayback((prev) => ({
      evidenceId: videoEvidenceId,
      currentTime: Math.max(0, timestampSeconds),
      duration: prev.evidenceId === videoEvidenceId ? prev.duration : 0,
      paused: true,
    }));
  };

  const seekCurrentVideo = (timestampSeconds: number) => {
    const target = Math.max(0, timestampSeconds);
    setSeekRequest({ timestampSeconds: target, nonce: nextSeekNonce() });
    if (videoRef.current && videoRef.current.readyState >= 1) {
      videoRef.current.currentTime = target;
      videoRef.current.pause();
    }
    if (selectedEvidence) {
      setVideoPlayback((prev) => ({
        evidenceId: selectedEvidence.id,
        currentTime: target,
        duration: prev.evidenceId === selectedEvidence.id ? prev.duration : 0,
        paused: true,
      }));
    }
  };

  const stepVideoTime = (deltaSeconds: number) => {
    const videoEl = videoRef.current;
    const activeDuration =
      videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0
        ? videoEl.duration
        : activeVideoDuration;
    const baseTime =
      videoEl && videoEl.readyState >= 1 ? videoEl.currentTime : activeVideoTime;
    const clamped = Math.max(
      0,
      activeDuration > 0 ? Math.min(activeDuration, baseTime + deltaSeconds) : baseTime + deltaSeconds,
    );
    seekCurrentVideo(Math.round(clamped * 10) / 10);
  };

  const handleToggleVideoPlayPause = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      void videoEl.play?.();
    } else {
      videoEl.pause?.();
    }
  };

  const renderPreviewStage = (
    targetEvidence: EvidenceItem,
    toolbarAction?: ReactNode,
    showCategoryBadge = false,
    captureNav?: {
      currentIndex: number;
      totalCount: number;
      onPrevious: () => void;
      onNext: () => void;
    },
  ) => {
    const isTargetPlaying = videoPlayback.evidenceId === targetEvidence.id;
    return (
      <EvidencePreviewStage
        previewStageRef={previewStageRef}
        inspectionId={inspectionId}
        selectedEvidence={targetEvidence}
        displayedEvidenceItems={displayedEvidenceItems}
        categoryOptions={categoryOptions}
        canUploadEvidence={canUploadEvidence}
        canEditEvidence={canEditEvidence}
        hasBatchSelection={hasBatchSelection}
        selectedHasGps={hasValidGps(targetEvidence.latitude, targetEvidence.longitude)}
        videoRef={videoRef}
        seekRequest={seekRequest}
        activeVideoTime={isTargetPlaying ? videoPlayback.currentTime : 0}
        activeVideoDuration={isTargetPlaying ? videoPlayback.duration : 0}
        activeVideoPaused={isTargetPlaying ? videoPlayback.paused : true}
        videoCaptureNotice={videoCaptureNotice}
        videoActionError={videoActionError}
        retryingProcessing={retryProcessing.isPending}
        updatingCategory={Boolean(updateEvidenceCategory?.isPending)}
        deleting={deletingLinkedFindings || retire.isPending || bulkRetire.isPending}
        deleteButtonLabel={deleteButtonLabel}
        retireErrorMessage={
          retire.isError ? getErrorMessage(retire.error, 'The capture was not deleted.') : null
        }
        bulkRetireErrorMessage={
          bulkRetire.isError
            ? getErrorMessage(bulkRetire.error, 'Bulk delete was not completed.')
            : null
        }
        compact={bucketMode}
        hideCategoryChip={bucketMode && !showCategoryBadge}
        toolbarAction={toolbarAction}
        captureNav={captureNav}
        onVideoStateChange={setVideoPlayback}
        onOpenVideoAtTimestamp={openVideoAtTimestamp}
        onSeekCurrentVideo={seekCurrentVideo}
        onStepVideoTime={stepVideoTime}
        onToggleVideoPlayPause={handleToggleVideoPlayPause}
        onOpenCropFromVideo={handleOpenCropFromVideo}
        onDismissVideoCaptureNotice={() => setVideoCaptureNotice(null)}
        onDismissVideoActionError={() => setVideoActionError(null)}
        onRetryProcessing={(id) => retryProcessing.mutate(id)}
        onOpenMapDialog={setMapDialogEvidence}
        onUpdateCategory={(evidenceId, inspectionItem) =>
          updateEvidenceCategory?.mutate({ evidenceId, inspectionItem })
        }
        onOpenDeleteConfirm={handleOpenDeleteConfirm}
      />
    );
  };

  return (
    <Stack className="trace-ledger-workspace" spacing={2} sx={{ width: '100%' }}>
      {isReinspection && (
        <TargetFlightShotList
          mode="evidence-assignment"
          inspectionId={inspectionId}
          sourceInspectionId={inspection?.sourceInspectionId}
          items={reinspectionVerifications?.data ?? []}
          evidenceList={currentEvidenceItems}
          onLinkEvidence={handleLinkEvidence}
          readOnly={!canEditEvidence}
        />
      )}
      {!isInspector && (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          {t('Review captures below. Editing belongs to the assigned Inspector.')}
        </Alert>
      )}

      {isInspector && evidenceLocked && (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          {currentVersion?.status === 'SUBMITTED'
            ? t(
                'Evidence is locked while the report is submitted for review. Withdraw the unreviewed submission or ask the reviewer to return it before making changes.',
              )
            : t('Evidence is locked because the report is approved or published.')}
        </Alert>
      )}

      {isInspector && isReturnedRevision && (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          {t('Returned for revision. Update evidence, then reconfirm findings and resubmit the report.')}
        </Alert>
      )}

      <Paper
        variant="outlined"
        className="trace-stage-panel trace-evidence-register"
        sx={(theme) => ({
          width: '100%',
          borderRadius: '12px',
          border: `1px solid ${alpha(theme.palette.text.primary, 0.09)}`,
          bgcolor: 'background.paper',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
          overflow: 'hidden',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: `${alpha(theme.palette.text.primary, 0.12)} !important`,
          },
          '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: `${alpha(theme.palette.text.primary, 0.24)} !important`,
          },
          '& .MuiButton-outlined:not(.MuiButton-colorError):not(.MuiButton-colorWarning)': {
            borderColor: alpha(theme.palette.text.primary, 0.14),
            color: theme.palette.text.primary,
          },
          '& .MuiButton-outlined:not(.MuiButton-colorError):not(.MuiButton-colorWarning):hover': {
            borderColor: alpha(theme.palette.text.primary, 0.28),
            backgroundColor: theme.palette.action.hover,
          },
        })}
      >
        {/* Unified Top Header Bar */}
        <EvidenceUploadToolbar
          canUploadEvidence={canUploadEvidence}
          bucketMode={bucketMode}
          showInlineUploadInToolbar={
            !bucketMode ||
            (queue.length > 0 &&
              resolvedActiveBucketKey !== ALL_BUCKETS_KEY &&
              (activeBucket?.stagedItems.length ?? 0) === 0)
          }
          coveredTargetCount={coveredTargetCount}
          totalTargetCount={categoryOptions.length}
          categoryOptions={categoryOptions}
          queue={queue}
          uploading={uploading}
          savedUploads={savedUploads}
          stagedResolutionById={stagedResolutionById}
          fileErrors={fileErrors}
          onDismissFileError={(key) =>
            setFileErrors((prev) => {
              const next = { ...prev };
              delete next[key];
              return next;
            })
          }
          fileProgress={fileProgress}
          activeUploadSession={activeUploadSession}
          searchQuery={searchQuery}
          onSearchChange={updateSearch}
          fileTypeFilter={fileTypeFilter}
          onFileTypeChange={updateMediaType}
          filterMode={filterMode}
          onFilterModeChange={updateStatus}
          activeCount={activeCount}
          retiredCount={retiredCount}
          onStageFiles={(chosen) => handleStageFiles(chosen, null)}
          onUploadQueue={() => void uploadQueue()}
          onUpdateQueueItemCategory={(itemId, nextCategory) =>
            setQueue((prev) =>
              prev.map((q) => (q.id === itemId ? { ...q, inspectionItem: nextCategory } : q)),
            )
          }
          onCancelResumableUpload={(item) => void handleCancelResumableUpload(item)}
          onRemoveFromQueue={removeFromQueue}
        />

        {!bucketMode && canEditEvidence && currentEvidenceItems.length > 0 && (
          <Box
            sx={{
              px: { xs: 1.5, sm: 2.25 },
              py: 1,
              borderBottom: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Stack
              direction="row"
              useFlexGap
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}
            >
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  if (allScopedActiveSelected) {
                    setSelectedBatchIds([]);
                  } else {
                    setSelectedBatchIds(currentEvidenceItems.map((e) => e.id));
                  }
                }}
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 600,
                  minHeight: 34,
                }}
              >
                {allScopedActiveSelected
                  ? t('Deselect all')
                  : `${t('Select all')} (${currentEvidenceItems.length})`}
              </Button>
              {hasBatchSelection && (
                <>
                  <Chip
                    size="small"
                    label={`${selectedBatchIds.length} ${t('selected')}`}
                    sx={{ height: 26, borderRadius: '6px', fontSize: '0.75rem', fontWeight: 600 }}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={bulkUpdateEvidenceCategory?.isPending}
                    onClick={() => {
                      setBulkCategoryDraft('');
                      setShowBulkCategoryDialog(true);
                    }}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
                  >
                    {t('Assign category')}
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    variant="outlined"
                    startIcon={<DeleteOutlineRounded fontSize="small" />}
                    disabled={deletingLinkedFindings || retire.isPending || bulkRetire.isPending}
                    onClick={handleOpenDeleteConfirm}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, minHeight: 34 }}
                  >
                    {deletingLinkedFindings || retire.isPending || bulkRetire.isPending
                      ? t('Deleting…')
                      : deleteButtonLabel}
                  </Button>
                </>
              )}
            </Stack>
          </Box>
        )}

        <QueryState
          isLoading={evidence.isLoading}
          error={evidence.error}
          onRetry={() => void evidence.refetch()}
          isEmpty={!bucketMode && totalEvidenceCount === 0 && !evidence.isLoading}
          empty={<EmptyState title={t('No evidence recorded')} description="" />}
        >
          {bucketMode ? (
            <EvidenceBucketWorkspace
              inspectionId={inspectionId}
              buckets={buckets}
              allItems={allBucketSortedItems}
              allStagedItems={queue}
              activeBucketKey={resolvedActiveBucketKey}
              onSelectBucket={handleSelectBucket}
              selectedEvidence={selectedEvidence}
              onSelectEvidence={(item) => {
                setVideoActionError(null);
                setVideoCaptureNotice(null);
                setSelectedEvidenceId(item.id);
                if (
                  typeof window !== 'undefined' &&
                  window.matchMedia?.('(max-width: 899px)').matches
                ) {
                  previewStageRef.current?.scrollIntoView?.({
                    behavior: 'smooth',
                    block: 'nearest',
                  });
                }
              }}
              selectedBatchIds={selectedBatchIds}
              onToggleBatchItem={(itemId, checked) =>
                setSelectedBatchIds((prev) =>
                  checked ? [...prev, itemId] : prev.filter((id) => id !== itemId),
                )
              }
              onToggleSelectAllInScope={(scopeActiveItems) => {
                const allSelected =
                  scopeActiveItems.length > 0 &&
                  scopeActiveItems.every((item) => selectedBatchIds.includes(item.id));
                setSelectedBatchIds(allSelected ? [] : scopeActiveItems.map((e) => e.id));
              }}
              allScopeActiveSelected={allScopedActiveSelected}
              hasBatchSelection={hasBatchSelection}
              onOpenAssignCategory={() => {
                setBulkCategoryDraft('');
                setShowBulkCategoryDialog(true);
              }}
              onOpenDeleteConfirm={handleOpenDeleteConfirm}
              deleteButtonLabel={deleteButtonLabel}
              deleting={deletingLinkedFindings || retire.isPending || bulkRetire.isPending}
              canUploadEvidence={canUploadEvidence}
              canEditEvidence={canEditEvidence}
              totalEvidenceCount={totalEvidenceCount}
              displayedEvidenceCount={displayedEvidenceItems.length}
              categoryOptions={categoryOptions}
              uploading={uploading}
              savedUploads={savedUploads}
              stagedResolutionById={stagedResolutionById}
              fileErrors={fileErrors}
              fileProgress={fileProgress}
              activeUploadSession={activeUploadSession}
              onStageFilesForBucket={handleStageFiles}
              onUploadQueue={() => void uploadQueue()}
              onUpdateQueueItemCategory={(itemId, nextCategory) =>
                setQueue((prev) =>
                  prev.map((q) => (q.id === itemId ? { ...q, inspectionItem: nextCategory } : q)),
                )
              }
              onCancelResumableUpload={(item) => void handleCancelResumableUpload(item)}
              onRemoveFromQueue={removeFromQueue}
              renderPreviewStage={renderPreviewStage}
            />
          ) : displayedEvidenceItems.length === 0 && totalEvidenceCount > 0 ? (
            <EmptyState title={t('No evidence matches these filters')} description="" />
          ) : (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'minmax(260px, 320px) minmax(0, 1fr)' },
                alignItems: 'stretch',
              }}
            >
              <EvidenceCaptureList
                groupedItems={groupedDisplayedEvidence}
                selectedEvidenceId={selectedEvidence?.id ?? null}
                selectedBatchIds={selectedBatchIds}
                canEditEvidence={canEditEvidence}
                onSelectEvidence={(item) => {
                  setVideoActionError(null);
                  setVideoCaptureNotice(null);
                  setSelectedEvidenceId(item.id);
                  if (
                    typeof window !== 'undefined' &&
                    window.matchMedia?.('(max-width: 899px)').matches
                  ) {
                    previewStageRef.current?.scrollIntoView?.({
                      behavior: 'smooth',
                      block: 'nearest',
                    });
                  }
                }}
                onToggleBatchItem={(itemId, checked) =>
                  setSelectedBatchIds((prev) =>
                    checked ? [...prev, itemId] : prev.filter((id) => id !== itemId),
                  )
                }
              />

              {selectedEvidence && renderPreviewStage(selectedEvidence)}
            </Box>
          )}
          {!bucketMode && (
            <Box sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
              <TablePagination
                component="div"
                count={totalEvidenceCount}
                page={page - 1}
                onPageChange={(_event, nextPage) => {
                  setSelectedBatchIds([]);
                  setPage(nextPage + 1);
                }}
                rowsPerPage={pageSize}
                onRowsPerPageChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
                rowsPerPageOptions={[25, 50, 100]}
                sx={{
                  '& .MuiTablePagination-toolbar': {
                    flexWrap: 'wrap',
                    justifyContent: { xs: 'space-between', sm: 'flex-end' },
                    gap: 0.5,
                    px: { xs: 1.5, sm: 2 },
                    minHeight: 48,
                  },
                  '& .MuiTablePagination-spacer': {
                    display: { xs: 'none', sm: 'block' },
                  },
                }}
              />
            </Box>
          )}
        </QueryState>
      </Paper>

      {isInspector && (() => {
        const isEvidenceQuotaBlocked =
          !isReinspection && inspection?.allRequirementsMet === false;
        const quotaBlockerMessage =
          formatItemMediaQuotaMessage(inspection?.itemEvidenceProgress, locale) ??
          t('Upload the required photos and videos for all inspection items to continue.');

        return (
          <StepActionBar
            backTo="../post-flight"
            backLabel={t('Post-flight & Items')}
            leftSlot={
              activeCount > 0 && !uploading && isEvidenceQuotaBlocked ? (
                <Typography variant="body2" color="warning.main" sx={{ fontWeight: 600 }}>
                  {quotaBlockerMessage}
                </Typography>
              ) : undefined
            }
            primaryAction={
              activeCount > 0 && !uploading ? (
                !isEvidenceQuotaBlocked ? (
                  <Button
                    component={RouterLink}
                    to="../findings"
                    variant="contained"
                    size="medium"
                    endIcon={<ArrowForwardRounded fontSize="small" />}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, px: 2.5 }}
                  >
                    {t('Continue to Defect Findings')}
                  </Button>
                ) : (
                  <Tooltip title={quotaBlockerMessage}>
                    <span>
                      <Button
                        type="button"
                        variant="contained"
                        size="medium"
                        disabled
                        endIcon={<ArrowForwardRounded fontSize="small" />}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, px: 2.5 }}
                      >
                        {t('Continue to Defect Findings')}
                      </Button>
                    </span>
                  </Tooltip>
                )
              ) : undefined
            }
          />
        );
      })()}

      <ConfirmDialog
        open={showDeleteConfirm}
        maxWidth={linkedFindingsForTargets.length > 0 ? 'sm' : 'xs'}
        title={
          linkedFindingsForTargets.length > 0
            ? t('Confirm Deletion with Linked Findings')
            : hasBatchSelection
              ? t('Confirm Batch Deletion')
              : t('Confirm Evidence Deletion')
        }
        message={
          hasBatchSelection
            ? t(
                `Are you sure you want to delete ${selectedBatchIds.length} selected evidence capture(s)? Deleted captures will be excluded from the report set, but preserved for audit.`,
              )
            : t(
                `Are you sure you want to delete evidence "${selectedEvidence?.fileName ?? ''}"? It will be marked as deleted and excluded from report generation while preserving historical audit records.`,
              )
        }
        severity="danger"
        confirmLabel={
          linkedFindingsForTargets.length > 0
            ? t('Delete findings & captures')
            : t('Confirm delete')
        }
        cancelLabel={t('Cancel')}
        loading={deletingLinkedFindings || retire.isPending || bulkRetire.isPending}
        onCancel={() => {
          setDeleteLinkedError(null);
          setShowDeleteConfirm(false);
        }}
        onConfirm={handleDeleteAction}
      >
        {linkedFindingsForTargets.length > 0 && (
          <Alert severity="warning" sx={{ mt: 1.5, borderRadius: '8px' }}>
            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
              {linkedFindingsForTargets.length}{' '}
              {t('active finding(s) cite the selected capture(s).')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t(
                'If you accept, these linked findings will be removed before deleting the selected capture(s). Historical audit records remain preserved.',
              )}
            </Typography>
            <Stack component="ul" spacing={0.25} sx={{ mt: 0.75, mb: 0, pl: 2.25 }}>
              {linkedFindingsForTargets.slice(0, 5).map((finding) => {
                const citedCapture = displayedEvidenceItems.find(
                  (ev) => ev.id === finding.evidenceId,
                );
                return (
                  <Typography component="li" variant="caption" key={finding.id}>
                    <strong>{finding.findingCode || finding.defectLabel}</strong>
                    {finding.defectLabel && finding.findingCode ? ` · ${finding.defectLabel}` : ''}
                    {` (${finding.severity})`}
                    {citedCapture ? ` — ${citedCapture.fileName}` : ''}
                  </Typography>
                );
              })}
              {linkedFindingsForTargets.length > 5 && (
                <Typography component="li" variant="caption" color="text.secondary">
                  +{linkedFindingsForTargets.length - 5} {t('more linked finding(s)')}
                </Typography>
              )}
            </Stack>
          </Alert>
        )}
        {deleteLinkedError && (
          <Alert severity="error" sx={{ mt: 1.5, borderRadius: '8px' }}>
            {deleteLinkedError}
          </Alert>
        )}
      </ConfirmDialog>

      <Dialog
        open={showBulkCategoryDialog}
        onClose={() => setShowBulkCategoryDialog(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>{t('Assign inspection category')}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5} sx={{ pt: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              {`${t('Selected captures')}: ${selectedBatchIds.length}`}
            </Typography>
            <CategorySelectField
              fullWidth
              label={t('Inspection category')}
              value={bulkCategoryDraft}
              categoryOptions={categoryOptions}
              onChange={(nextCategory) => setBulkCategoryDraft(nextCategory ?? '')}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowBulkCategoryDialog(false)}>{t('Cancel')}</Button>
          <Button
            variant="contained"
            disabled={bulkUpdateEvidenceCategory?.isPending}
            onClick={async () => {
              if (!bulkUpdateEvidenceCategory) return;
              await bulkUpdateEvidenceCategory.mutateAsync({
                evidenceIds: selectedBatchIds,
                inspectionItem: normalizeEvidenceCategory(bulkCategoryDraft),
              });
              setShowBulkCategoryDialog(false);
              setSelectedBatchIds([]);
            }}
          >
            {t('Apply')}
          </Button>
        </DialogActions>
      </Dialog>

      <VideoFrameCropDialog
        key={
          cropDialogState.open
            ? `${selectedEvidence?.id ?? 'video'}-${cropDialogState.timestampSeconds}`
            : 'closed'
        }
        open={cropDialogState.open}
        frameDataUrl={cropDialogState.frameDataUrl}
        naturalWidth={cropDialogState.naturalWidth}
        naturalHeight={cropDialogState.naturalHeight}
        timestampSeconds={cropDialogState.timestampSeconds}
        sourceVideoName={selectedEvidence?.fileName ?? 'mission.mp4'}
        existingFileNames={displayedEvidenceItems.map((item) => item.fileName)}
        categoryOptions={categoryOptions}
        defaultCategory={selectedEvidence?.inspectionItem ?? null}
        saving={savingCropped}
        onClose={() => setCropDialogState((prev) => ({ ...prev, open: false }))}
        onSaveCroppedFile={handleSaveCroppedFrame}
      />

      {mapDialogEvidence && hasValidGps(mapDialogEvidence.latitude, mapDialogEvidence.longitude) && (
        <EvidenceGpsMapDialog
          open
          onClose={() => setMapDialogEvidence(null)}
          fileName={mapDialogEvidence.fileName}
          latitude={Number(mapDialogEvidence.latitude)}
          longitude={Number(mapDialogEvidence.longitude)}
          captureTime={mapDialogEvidence.captureTime}
          locationDescription={mapDialogEvidence.locationDescription}
          assetBoundaryPolygon={inspection?.assetBoundaryPolygon}
        />
      )}
    </Stack>
  );
}
