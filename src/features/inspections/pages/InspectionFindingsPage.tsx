import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TablePagination,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import ImageOutlined from '@mui/icons-material/ImageOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/store/authStore';
import { getErrorMessage } from '@/shared/api/errorMessage';
import {
  inspectionApi,
  type DraftFindingNoteResult,
  type EvidenceItem,
  type Finding,
  type FindingSeverity,
} from '../api/inspectionApi';
import { BatchProgressButton } from '../components/BatchProgressButton';
import { BoundingBoxEditorDialog } from '../components/BoundingBoxEditorDialog';
import { EvidenceCaptureGroup } from '../components/EvidenceCaptureGroup';
import { EvidenceGpsMapDialog } from '../components/EvidenceGpsMapDialog';
import { ReinspectionVerificationSection } from '../components/ReinspectionVerificationSection';
import { StepActionBar } from '../components/StepActionBar';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { parseBoundingBox, type BoundingBoxCoords } from '../utils/boundingBox';
import {
  useAnalyzeEvidence,
  useCreateManualFinding,
  useDraftAllFindingNotes,
  useDraftFindingNote,
  useUpdateFinding,
  useDeleteFinding,
  useConfirmFindings,
  useFieldSessions,
  useInspectionEvidence,
  useInspectionFindings,
  useInspectionWorkflowState,
  useUpdateEvidenceCategory,
  useUpdateEvidenceLocation,
  useReportVersions,
  useConfirmFinding,
  useInspection,
  useReinspectionVerifications,
  useRemovedFindings,
  useRestoreFinding,
  useUpdateReinspectionVerification,
} from '../hooks/useInspections';
import {
  UNCATEGORIZED_CATEGORY,
  formatEvidenceCategoryLabel,
  getCategoryOptionsForInspection,
  groupAndSortByCategory,
  resolveCategoryMatch,
} from '../utils/evidenceCategory';

const SEVERITIES: FindingSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export default function InspectionFindingsPage() {
  const { t, locale } = useLocale();
  const { inspectionId = '' } = useParams();
  const navigate = useNavigate();
  const roles = useAuthStore((state) => state.roles);
  const isInspector = roles.includes('INSPECTOR');
  const isReviewer =
    roles.includes('CUSTOMER') || roles.includes('MANAGER') || roles.includes('ADMIN');

  const inspectionQuery = useInspection?.(inspectionId);
  const isReinspection = inspectionQuery?.data?.inspectionType === 'RE_INSPECTION';
  const fieldSessions = useFieldSessions(inspectionId, isReinspection && isInspector);
  const reinspectionVerifications = useReinspectionVerifications?.(
    isReinspection ? inspectionId : null,
  );
  const updateVerificationMutation = useUpdateReinspectionVerification?.(inspectionId);

  const evidence = useInspectionEvidence(inspectionId);
  const findings = useInspectionFindings(inspectionId);
  const removedFindings = useRemovedFindings(inspectionId);
  const {
    analyzeMany,
    analysingIds,
    completedIds,
    noDetectionIds,
    isPending: isAnalysisPending,
    isError: isAnalysisError,
    error: analysisError,
  } = useAnalyzeEvidence(inspectionId);
  const confirmFinding = useConfirmFinding(inspectionId);
  const restoreFinding = useRestoreFinding(inspectionId);
  const createManualFinding = useCreateManualFinding(inspectionId);
  const updateFinding = useUpdateFinding(inspectionId);
  const deleteFinding = useDeleteFinding(inspectionId);
  const workflow = useInspectionWorkflowState(inspectionId);
  const confirmFindings = useConfirmFindings(inspectionId);
  const reportVersions = useReportVersions(inspectionId);
  const updateEvidenceLocation = useUpdateEvidenceLocation(inspectionId);
  const updateEvidenceCategory = useUpdateEvidenceCategory?.(inspectionId);
  const draftFindingNote = useDraftFindingNote(inspectionId);
  const batchDraftNotes = useDraftAllFindingNotes?.(inspectionId);
  const reportVersionsList = reportVersions.data ?? [];
  const latestReportVersion = reportVersionsList[0] ?? null;

  const activeEvidenceItems = useMemo(
    () => (evidence.data ?? []).filter((item) => !item.isDeleted),
    [evidence.data],
  );
  const activeEvidenceIds = useMemo(
    () => new Set(activeEvidenceItems.map((item) => item.id)),
    [activeEvidenceItems],
  );
  const isReportLocked = Boolean(
    latestReportVersion &&
      ['SUBMITTED', 'APPROVED', 'PUBLISHED', 'SUPERSEDED'].includes(latestReportVersion.status),
  );
  const isFindingsLocked =
    isReportLocked ||
    ['UNDER_REVIEW', 'COMPLETED'].includes(workflow.data?.status ?? '');

  // Filter & Search states
  const [evidenceQuery, setEvidenceQuery] = useState('');
  const [defectQuery, setDefectQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'PENDING' | 'CONFIRMED' | 'REMOVED' | 'ALL'>('ACTIVE');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'AI' | 'MANUAL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [onlyWithDefects, setOnlyWithDefects] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Pagination states (capture-level)
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(5);

  const [severities, setSeverities] = useState<Record<string, FindingSeverity>>({});
  const [locationDrafts, setLocationDrafts] = useState<Record<string, string>>({});
  const [locationErrors, setLocationErrors] = useState<Record<string, string>>({});
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);
  const [revisedEvidenceId, setRevisedEvidenceId] = useState<string | null>(null);
  const [revisedDefectLabels, setRevisedDefectLabels] = useState<Record<string, string>>({});
  const [revisedTechnicalNotes, setRevisedTechnicalNotes] = useState<Record<string, string>>({});
  const [revisedBoundingBoxes, setRevisedBoundingBoxes] = useState<Record<string, string | null>>({});
  const [manualBoundingBoxes, setManualBoundingBoxes] = useState<Record<string, string | null>>({});
  const [manualFindingEvidenceId, setManualFindingEvidenceId] = useState<string | null>(null);
  const [boxEditorState, setBoxEditorState] = useState<{
    open: boolean;
    evidenceId: string;
    initialBox: BoundingBoxCoords | null;
    defectLabel?: string | undefined;
    target:
      | { kind: 'candidate'; findingId: string }
      | { kind: 'manual-group'; evidenceId: string };
  } | null>(null);
  const [findingToDeleteId, setFindingToDeleteId] = useState<string | null>(null);
  const [noFindingsConfirmOpen, setNoFindingsConfirmOpen] = useState(false);
  const [draftingNoteId, setDraftingNoteId] = useState<string | null>(null);
  const [noteDraftResults, setNoteDraftResults] = useState<Record<string, DraftFindingNoteResult>>({});
  const draftingNoteIds = useMemo(() => {
    const ids = new Set(batchDraftNotes?.draftingIds ?? []);
    if (draftingNoteId) ids.add(draftingNoteId);
    return ids;
  }, [batchDraftNotes?.draftingIds, draftingNoteId]);
  const isBatchDrafting = Boolean(batchDraftNotes?.isPending);
  const isAnyDrafting = draftingNoteIds.size > 0;
  const [analyzeBatchIds, setAnalyzeBatchIds] = useState<string[] | null>(null);
  const [draftBatchTotal, setDraftBatchTotal] = useState(0);
  const [analyzeDoneCount, setAnalyzeDoneCount] = useState<number | null>(null);
  const [draftDoneCount, setDraftDoneCount] = useState<number | null>(null);
  const wasAnalyzingRef = useRef(false);
  const wasDraftingRef = useRef(false);

  // Combine active findings + soft-deleted findings when filter warrants it
  const allFindingsRaw = useMemo(() => {
    const active = findings.data ?? [];
    const removed = (removedFindings.data ?? []).filter((f) => f.isDeleted);
    const set = new Map<string, Finding>();
    for (const f of active) set.set(f.id, f);
    for (const f of removed) set.set(f.id, f);
    return Array.from(set.values());
  }, [findings.data, removedFindings.data]);

  const activeFindings = useMemo(
    () =>
      allFindingsRaw.filter(
        (finding) =>
          !finding.isDeleted && finding.evidenceId && activeEvidenceIds.has(finding.evidenceId),
      ),
    [activeEvidenceIds, allFindingsRaw],
  );

  const pendingFindings = activeFindings.filter((finding) => finding.status === 'PENDING').length;
  const confirmedFindingsCount = activeFindings.filter((finding) => finding.status === 'CONFIRMED').length;
  const noFindings = activeFindings.length === 0;
  const hasActiveEvidence = activeEvidenceItems.length > 0;
  const isReturnedRevision = latestReportVersion?.status === 'RETURNED';
  const analysisUnlocked =
    workflow.data?.status === 'FIELD_COMPLETED' && !isFindingsLocked;
  const canNavigateDirectlyToReport =
    isFindingsLocked || Boolean(workflow.data?.findingsConfirmedAt);
  const canConfirm =
    isInspector &&
    hasActiveEvidence &&
    workflow.data?.status === 'FIELD_COMPLETED' &&
    !findings.isLoading &&
    !workflow.isLoading &&
    !findings.isError &&
    pendingFindings === 0 &&
    !isAnalysisPending &&
    !confirmFinding.isPending &&
    !createManualFinding.isPending &&
    !confirmFindings.isPending &&
    !isFindingsLocked;
  const canContinueToReport = canNavigateDirectlyToReport || canConfirm;

  const handleContinueToReport = () => {
    if (canNavigateDirectlyToReport) {
      navigate('../report');
      return;
    }
    if (noFindings) {
      setNoFindingsConfirmOpen(true);
      return;
    }
    confirmFindings.mutate(false, {
      onSuccess: () => navigate('../report'),
    });
  };

  const analysedEvidenceIds = useMemo(
    () => new Set([...activeFindings.map((finding) => finding.evidenceId), ...completedIds]),
    [activeFindings, completedIds],
  );
  const noDetectionEvidenceIds = useMemo(() => new Set(noDetectionIds), [noDetectionIds]);
  const analysableImageIds = useMemo(
    () =>
      activeEvidenceItems
        .filter((item) => item.contentType.startsWith('image/'))
        .map((item) => item.id),
    [activeEvidenceItems],
  );
  const analysingEvidenceIds = useMemo(() => new Set(analysingIds), [analysingIds]);
  const analyzingBatchTotal = analyzeBatchIds ? analyzeBatchIds.length : analysableImageIds.length;
  const analyzingBatchRemaining = analyzeBatchIds
    ? analyzeBatchIds.filter((id) => analysingEvidenceIds.has(id)).length
    : analysingIds.length;
  const analyzingBatchCompleted =
    isAnalysisPending && analyzeBatchIds
      ? Math.max(0, analyzingBatchTotal - analyzingBatchRemaining)
      : 0;
  const draftTotal =
    draftBatchTotal > 0 ? draftBatchTotal : (batchDraftNotes?.draftingIds.length ?? 0);
  const draftRemaining = batchDraftNotes?.draftingIds.length ?? 0;
  const draftCompleted = isBatchDrafting ? Math.max(0, draftTotal - draftRemaining) : 0;

  useEffect(() => {
    if (isAnalysisPending) {
      wasAnalyzingRef.current = true;
      return undefined;
    }
    if (wasAnalyzingRef.current) {
      wasAnalyzingRef.current = false;
      const finishedTotal = !isAnalysisError && analyzeBatchIds ? analyzeBatchIds.length : 0;
      const timer = window.setTimeout(() => {
        if (finishedTotal > 0) setAnalyzeDoneCount(finishedTotal);
        setAnalyzeBatchIds(null);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [analyzeBatchIds, isAnalysisError, isAnalysisPending]);

  useEffect(() => {
    if (analyzeDoneCount === null) return undefined;
    const timer = window.setTimeout(() => setAnalyzeDoneCount(null), 1500);
    return () => window.clearTimeout(timer);
  }, [analyzeDoneCount]);

  useEffect(() => {
    if (isBatchDrafting) {
      wasDraftingRef.current = true;
      return undefined;
    }
    if (wasDraftingRef.current) {
      wasDraftingRef.current = false;
      const finishedTotal = !batchDraftNotes?.isError ? draftBatchTotal : 0;
      const timer = window.setTimeout(() => {
        if (finishedTotal > 0) setDraftDoneCount(finishedTotal);
        setDraftBatchTotal(0);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [batchDraftNotes?.isError, draftBatchTotal, isBatchDrafting]);

  useEffect(() => {
    if (draftDoneCount === null) return undefined;
    const timer = window.setTimeout(() => setDraftDoneCount(null), 1500);
    return () => window.clearTimeout(timer);
  }, [draftDoneCount]);

  const severityFor = (finding: Finding): FindingSeverity =>
    severities[finding.id] ?? finding.severity;

  const categoryOptions = useMemo(
    () =>
      getCategoryOptionsForInspection(
        inspectionQuery?.data,
        activeEvidenceItems.map((item) => item.inspectionItem),
      ),
    [inspectionQuery?.data, activeEvidenceItems],
  );

  // Multi-tier Hierarchical Filter
  const filteredCaptureGroups = useMemo(() => {
    const cleanDefect = defectQuery.trim().toLowerCase();
    const cleanEvidence = evidenceQuery.trim().toLowerCase();

    // 1. Filter findings according to finding-level criteria
    const matchingFindingsByEvidence = new Map<string, Finding[]>();
    for (const item of activeEvidenceItems) {
      matchingFindingsByEvidence.set(item.id, []);
    }

    for (const f of allFindingsRaw) {
      if (!f.evidenceId || !activeEvidenceIds.has(f.evidenceId)) continue;

      // Status Filter
      if (statusFilter === 'ACTIVE' && f.isDeleted) continue;
      if (statusFilter === 'PENDING' && (f.isDeleted || f.status !== 'PENDING')) continue;
      if (statusFilter === 'CONFIRMED' && (f.isDeleted || f.status !== 'CONFIRMED')) continue;
      if (statusFilter === 'REMOVED' && !f.isDeleted) continue;

      // Severity Filter
      if (severityFilter !== 'ALL' && f.severity !== severityFilter) continue;

      // Source Filter
      if (sourceFilter === 'AI' && f.modelName == null) continue;
      if (sourceFilter === 'MANUAL' && f.modelName != null) continue;

      // Defect Text Search
      if (cleanDefect) {
        const match =
          f.defectLabel.toLowerCase().includes(cleanDefect) ||
          f.findingCode.toLowerCase().includes(cleanDefect) ||
          (f.technicalNotes && f.technicalNotes.toLowerCase().includes(cleanDefect)) ||
          (f.modelName && f.modelName.toLowerCase().includes(cleanDefect));
        if (!match) continue;
      }

      const list = matchingFindingsByEvidence.get(f.evidenceId);
      if (list) list.push(f);
    }

    // 2. Filter evidence items according to evidence criteria and defect existence
    const result: Array<{ evidenceId: string; evidence: EvidenceItem; findings: Finding[] }> = [];

    for (const item of activeEvidenceItems) {
      const groupFindings = matchingFindingsByEvidence.get(item.id) ?? [];

      // Evidence Query match
      if (cleanEvidence) {
        const matchesFile = item.fileName.toLowerCase().includes(cleanEvidence);
        const matchesLocation =
          item.locationDescription && item.locationDescription.toLowerCase().includes(cleanEvidence);
        if (!matchesFile && !matchesLocation) continue;
      }

      // If user typed defect query or filtered strictly for defects, only show captures containing matching defects
      if (cleanDefect && groupFindings.length === 0) continue;
      if (
        (statusFilter === 'PENDING' ||
          statusFilter === 'CONFIRMED' ||
          statusFilter === 'REMOVED' ||
          severityFilter !== 'ALL' ||
          sourceFilter !== 'ALL') &&
        groupFindings.length === 0
      ) {
        continue;
      }
      if (onlyWithDefects && groupFindings.length === 0) continue;
      if (categoryFilter !== 'ALL') {
        const expectedKey =
          categoryFilter === UNCATEGORIZED_CATEGORY
            ? UNCATEGORIZED_CATEGORY
            : resolveCategoryMatch(categoryFilter, categoryOptions).compareKey;
        const actualKey = resolveCategoryMatch(item.inspectionItem, categoryOptions).compareKey;
        if (actualKey !== expectedKey) continue;
      }

      result.push({
        evidenceId: item.id,
        evidence: item,
        findings: groupFindings,
      });
    }

    const sortedGroups = groupAndSortByCategory(
      result,
      inspectionQuery?.data?.inspectionItems,
      (g) => g.evidence.inspectionItem,
      locale,
      t,
    );
    return sortedGroups.flatMap((g) => g.items);
  }, [
    activeEvidenceItems,
    allFindingsRaw,
    activeEvidenceIds,
    defectQuery,
    evidenceQuery,
    statusFilter,
    severityFilter,
    sourceFilter,
    onlyWithDefects,
    categoryFilter,
    categoryOptions,
    inspectionQuery?.data?.inspectionItems,
    locale,
    t,
  ]);

  const totalMatchingCaptures = filteredCaptureGroups.length;
  const totalMatchingFindings = useMemo(
    () => filteredCaptureGroups.reduce((acc, g) => acc + g.findings.length, 0),
    [filteredCaptureGroups],
  );

  const paginatedCaptureGroups = useMemo(() => {
    const from = page * pageSize;
    return filteredCaptureGroups.slice(from, from + pageSize);
  }, [filteredCaptureGroups, page, pageSize]);

  const paginatedCategorySections = useMemo(
    () =>
      groupAndSortByCategory(
        paginatedCaptureGroups,
        inspectionQuery?.data?.inspectionItems,
        (g) => g.evidence.inspectionItem,
        locale,
        t,
      ),
    [paginatedCaptureGroups, inspectionQuery?.data?.inspectionItems, locale, t],
  );

  const hasActiveFilters =
    Boolean(evidenceQuery) ||
    Boolean(defectQuery) ||
    statusFilter !== 'ACTIVE' ||
    severityFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    onlyWithDefects;
  const advancedFilterCount =
    Number(statusFilter !== 'ACTIVE') +
    Number(severityFilter !== 'ALL') +
    Number(sourceFilter !== 'ALL') +
    Number(categoryFilter !== 'ALL') +
    Number(onlyWithDefects);

  const resetFilters = () => {
    setEvidenceQuery('');
    setDefectQuery('');
    setStatusFilter('ACTIVE');
    setSeverityFilter('ALL');
    setSourceFilter('ALL');
    setCategoryFilter('ALL');
    setOnlyWithDefects(false);
    setPage(0);
  };

  const startEditingCandidate = (finding: Finding) => {
    setEditingCandidateId(finding.id);
    setRevisedEvidenceId(finding.evidenceId ?? null);
    setRevisedDefectLabels((prev) => ({ ...prev, [finding.id]: finding.defectLabel }));
    setSeverities((prev) => ({ ...prev, [finding.id]: finding.severity }));
    setRevisedTechnicalNotes((prev) => ({
      ...prev,
      [finding.id]: finding.technicalNotes ?? '',
    }));
    setRevisedBoundingBoxes((prev) => ({
      ...prev,
      [finding.id]: finding.boundingBox ?? null,
    }));
  };

  /**
   * One-click AI drafting: Backend AI writes the note from the finding's photo + knowledge base,
   * and the result lands straight into the Note edit box with the finding switched into edit mode.
   */
  const draftNote = (finding: Finding) => {
    if (!isInspector || isFindingsLocked || finding.isDeleted || isAnyDrafting) return;
    setDraftingNoteId(finding.id);
    draftFindingNote.mutate(
      {
        findingId: finding.id,
        locale,
        existingNote: revisedTechnicalNotes[finding.id] ?? finding.technicalNotes ?? '',
      },
      {
        onSuccess: (result) => {
          // Enter edit mode first (it seeds the drafts from the finding), then let the AI note win.
          startEditingCandidate(finding);
          setRevisedTechnicalNotes((prev) => ({ ...prev, [finding.id]: result.note }));
          setNoteDraftResults((prev) => ({ ...prev, [finding.id]: result }));
        },
        onSettled: () => setDraftingNoteId(null),
      },
    );
  };

  /**
   * Batch AI drafting triggered next to "Analyze all images": generates notes for all active
   * findings, saves each one onto its finding record, and surfaces the citations on every card.
   */
  const draftAllNotes = async () => {
    if (
      !isInspector ||
      isFindingsLocked ||
      isAnyDrafting ||
      activeFindings.length === 0 ||
      !batchDraftNotes
    ) {
      return;
    }
    setDraftDoneCount(null);
    setDraftBatchTotal(activeFindings.length);
    const outcome = await batchDraftNotes.draftMany(
      activeFindings.map((finding) => ({
        finding,
        defectLabel: revisedDefectLabels[finding.id] ?? finding.defectLabel,
        severity: severityFor(finding),
        existingNote: revisedTechnicalNotes[finding.id] ?? finding.technicalNotes ?? '',
      })),
      { locale },
    );
    if (outcome?.draftedNotes) {
      setNoteDraftResults((prev) => ({ ...prev, ...outcome.draftedNotes }));
      setRevisedTechnicalNotes((prev) => {
        const next = { ...prev };
        for (const [id, result] of Object.entries(outcome.draftedNotes)) {
          next[id] = result.note;
        }
        return next;
      });
    }
  };

  const cancelCandidateEdit = (findingId?: string | null) => {
    setEditingCandidateId(null);
    setRevisedEvidenceId(null);
    if (!findingId) return;
    setRevisedTechnicalNotes((prev) => {
      const next = { ...prev };
      delete next[findingId];
      return next;
    });
    setRevisedDefectLabels((prev) => {
      const next = { ...prev };
      delete next[findingId];
      return next;
    });
    setRevisedBoundingBoxes((prev) => {
      const next = { ...prev };
      delete next[findingId];
      return next;
    });
  };

  const saveCandidateCorrection = (finding: Finding) => {
    const evidenceId = revisedEvidenceId ?? finding.evidenceId ?? '';
    const defectLabel = (revisedDefectLabels[finding.id] ?? finding.defectLabel).trim();
    const technicalNotes = (revisedTechnicalNotes[finding.id] ?? finding.technicalNotes ?? '').trim();
    const hasEditedBox =
      evidenceId !== finding.evidenceId ||
      (finding.id in revisedBoundingBoxes &&
        revisedBoundingBoxes[finding.id] !== (finding.boundingBox ?? null));
    const boundingBoxPatch = hasEditedBox
      ? { boundingBox: revisedBoundingBoxes[finding.id] ?? '' }
      : {};

    updateFinding.mutate(
      {
        findingId: finding.id,
        input: {
          evidenceId,
          defectLabel,
          severity: severityFor(finding),
          technicalNotes: technicalNotes || 'Corrected by assigned Inspector',
          ...boundingBoxPatch,
        },
      },
      { onSuccess: () => cancelCandidateEdit(finding.id) },
    );
  };

  const submitManualFinding = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const evidenceId = String(formData.get('evidenceId') ?? '');
    if (!evidenceId) return;
    const rawBox = String(formData.get('boundingBox') ?? '').trim();
    createManualFinding.mutate({
      evidenceId,
      defectLabel: String(formData.get('defectLabel') ?? '').trim(),
      severity: String(formData.get('severity') ?? 'MEDIUM') as FindingSeverity,
      technicalNotes: String(formData.get('technicalNotes') ?? '').trim(),
      ...(rawBox ? { boundingBox: rawBox } : {}),
    });
    setManualBoundingBoxes((prev) => {
      const next = { ...prev };
      delete next[evidenceId];
      return next;
    });
    event.currentTarget.reset();
  };

  const analyzeAllImages = () => {
    setAnalyzeDoneCount(null);
    setAnalyzeBatchIds(analysableImageIds);
    void analyzeMany(analysableImageIds);
  };

  const draftButtonLabel =
    draftDoneCount !== null
      ? `${t('Drafted')} ${draftDoneCount}/${draftDoneCount}`
      : isBatchDrafting
        ? draftTotal > 1
          ? `${t('Drafting notes')} (${draftCompleted}/${draftTotal})…`
          : t('Drafting notes…')
        : `${t('Draft all notes')} (${activeFindings.length})`;

  const analyzeButtonLabel =
    analyzeDoneCount !== null
      ? `${t('Analyzed')} ${analyzeDoneCount}/${analyzeDoneCount}`
      : isAnalysisPending
        ? analyzeBatchIds && analyzingBatchTotal > 1
          ? `${t('Analyzing')} (${analyzingBatchCompleted}/${analyzingBatchTotal})…`
          : t('Analyzing…')
        : `${t('Analyze all images')} (${analysableImageIds.length})`;

  if (!isInspector && !isReviewer) {
    return (
      <Alert severity="info" sx={{ borderRadius: '10px' }}>
        You are viewing this inspection as a reader. Detection review and finding decisions belong
        to the assigned Inspector and a qualified reviewer.
      </Alert>
    );
  }

  if (isReviewer && !isInspector) {
    return (
      <OrganizationFindingsOverview
        findings={(findings.data ?? []).filter((finding) => !finding.isDeleted)}
        inspectionId={inspectionId}
      />
    );
  }

  const defectDiscoveryWorkspace = (
    <Stack spacing={2.5}>
      {isInspector && isFindingsLocked && (
        <Alert severity="info" sx={{ borderRadius: '10px' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {latestReportVersion?.status === 'SUBMITTED'
              ? t(
                  'Findings are locked while the report is submitted for review. Withdraw the submission on the Report tab if you need to make changes.',
                )
              : t(
                  'This inspection report has been approved or published. Findings are read-only.',
                )}
          </Typography>
        </Alert>
      )}

      {isInspector && isReturnedRevision && (
        <Alert severity="info" sx={{ borderRadius: '10px' }}>
          {t('Returned for revision. Update findings and resubmit the report.')}
        </Alert>
      )}
      {isInspector && workflow.data?.status === 'FIELD_COMPLETED' && Boolean(workflow.data?.findingsConfirmedAt) && latestReportVersion && !isReturnedRevision && (
        <Alert severity="info" sx={{ borderRadius: '10px' }}>
          {t('Findings remain editable while authoring the report.')}
        </Alert>
      )}

      {isInspector && isAnalysisError && (
        <Alert severity="warning" sx={{ borderRadius: '10px' }}>
          {getErrorMessage(
            analysisError,
            'AI analysis is unavailable; existing evidence remains available.',
          )}
        </Alert>
      )}
      {isInspector && analysableImageIds.length === 0 && (
        <Alert severity="info" sx={{ borderRadius: '10px' }}>
          {t('Upload current image captures before running advisory detection.')}
        </Alert>
      )}

      <Paper
        variant="outlined"
        className="trace-filter-panel"
        sx={{
          p: { xs: 1.5, sm: 2 },
          borderRadius: '8px',
          bgcolor: 'background.paper',
          borderColor: 'divider',
        }}
      >
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.25}>
            <TextField
              size="small"
              fullWidth
              label={t('Evidence search')}
              placeholder={t('File name or capture location')}
              value={evidenceQuery}
              onChange={(e) => {
                setEvidenceQuery(e.target.value);
                setPage(0);
              }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <ImageOutlined sx={{ fontSize: 20, color: 'text.secondary' }} />
                    </InputAdornment>
                  ),
                  sx: { borderRadius: '8px' },
                },
              }}
            />
            <TextField
              size="small"
              fullWidth
              label={t('Finding search')}
              placeholder={t('Defect, code, or technical note')}
              value={defectQuery}
              onChange={(e) => {
                setDefectQuery(e.target.value);
                setPage(0);
              }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRounded sx={{ fontSize: 20, color: 'text.secondary' }} />
                    </InputAdornment>
                  ),
                  sx: { borderRadius: '8px' },
                },
              }}
            />
          </Stack>
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
          >
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}
            >
              <Chip
                clickable
                size="small"
                color={statusFilter === 'ACTIVE' ? 'primary' : 'default'}
                variant={statusFilter === 'ACTIVE' ? 'filled' : 'outlined'}
                label={`${t('All active')} (${activeFindings.length})`}
                onClick={() => {
                  setStatusFilter('ACTIVE');
                  setPage(0);
                }}
                sx={{ fontWeight: 600 }}
              />
              <Chip
                clickable
                size="small"
                color={statusFilter === 'PENDING' ? 'warning' : 'default'}
                variant={statusFilter === 'PENDING' ? 'filled' : 'outlined'}
                label={`${t('Unconfirmed')} (${pendingFindings})`}
                onClick={() => {
                  setStatusFilter('PENDING');
                  setPage(0);
                }}
                sx={{ fontWeight: 600 }}
              />
              <Chip
                clickable
                size="small"
                color={statusFilter === 'CONFIRMED' ? 'success' : 'default'}
                variant={statusFilter === 'CONFIRMED' ? 'filled' : 'outlined'}
                label={`${t('Confirmed')} (${confirmedFindingsCount})`}
                onClick={() => {
                  setStatusFilter('CONFIRMED');
                  setPage(0);
                }}
                sx={{ fontWeight: 600 }}
              />
              <Button
                size="small"
                variant="outlined"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((open) => !open)}
                sx={{ borderRadius: '5px', textTransform: 'none' }}
              >
                {filtersOpen ? t('Hide filters') : t('More filters')}
                {advancedFilterCount > 0 ? ` · ${advancedFilterCount}` : ''}
              </Button>
              {hasActiveFilters && (
                <Button
                  size="small"
                  startIcon={<RestartAltRounded />}
                  onClick={resetFilters}
                  sx={{ textTransform: 'none', color: 'text.secondary' }}
                >
                  {t('Clear filters')}
                </Button>
              )}
            </Stack>
            {isInspector && analysisUnlocked && (
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
              >
                <BatchProgressButton
                  kind="draft"
                  variant="outlined"
                  busy={isBatchDrafting}
                  done={draftDoneCount !== null}
                  completed={draftCompleted}
                  total={draftTotal}
                  disabled={
                    isAnalysisPending ||
                    isAnyDrafting ||
                    draftDoneCount !== null ||
                    activeFindings.length === 0
                  }
                  label={draftButtonLabel}
                  onClick={() => void draftAllNotes()}
                />
                <BatchProgressButton
                  kind="analyze"
                  variant="contained"
                  busy={isAnalysisPending}
                  done={analyzeDoneCount !== null}
                  completed={analyzeBatchIds ? analyzingBatchCompleted : 0}
                  total={analyzeBatchIds ? analyzingBatchTotal : 1}
                  disabled={
                    isAnalysisPending ||
                    isAnyDrafting ||
                    analyzeDoneCount !== null ||
                    analysableImageIds.length === 0
                  }
                  label={analyzeButtonLabel}
                  onClick={analyzeAllImages}
                />
              </Stack>
            )}
          </Stack>
          {filtersOpen && (
            <Box
              className="trace-advanced-filters"
              sx={{
                pt: 1.5,
                borderTop: '1px solid',
                borderColor: 'divider',
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                gap: 1.25,
                alignItems: 'center',
              }}
            >
              <TextField
                select
                size="small"
                label={t('Finding status')}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as typeof statusFilter);
                  setPage(0);
                }}
              >
                <MenuItem value="ACTIVE">{`${t('Active only (default)')} (${activeFindings.length})`}</MenuItem>
                <MenuItem value="PENDING">{`${t('Unconfirmed')} (${pendingFindings})`}</MenuItem>
                <MenuItem value="CONFIRMED">{`${t('Confirmed only')} (${confirmedFindingsCount})`}</MenuItem>
                <MenuItem value="REMOVED">{t('Removed')}</MenuItem>
                <MenuItem value="ALL">{t('All findings')}</MenuItem>
              </TextField>
              <TextField
                select
                size="small"
                label={t('Severity')}
                value={severityFilter}
                onChange={(e) => {
                  setSeverityFilter(e.target.value);
                  setPage(0);
                }}
              >
                <MenuItem value="ALL">{t('All Severities')}</MenuItem>
                {SEVERITIES.map((sev) => (
                  <MenuItem key={sev} value={sev}>{sev}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label={t('Detection source')}
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value as typeof sourceFilter);
                  setPage(0);
                }}
              >
                <MenuItem value="ALL">{t('All Sources')}</MenuItem>
                <MenuItem value="AI">{t('AI Detection')}</MenuItem>
                <MenuItem value="MANUAL">{t('Manual Entry')}</MenuItem>
              </TextField>
              <TextField
                select
                size="small"
                label={t('Category')}
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(0);
                }}
              >
                <MenuItem value="ALL">{t('All categories')}</MenuItem>
                {categoryOptions.map((option) => (
                  <MenuItem key={option} value={option}>
                    {formatEvidenceCategoryLabel(option, locale, t)}
                  </MenuItem>
                ))}
                <MenuItem value={UNCATEGORIZED_CATEGORY}>
                  {t('Uncategorized / General')}
                </MenuItem>
              </TextField>
              <FormControlLabel
                sx={{ ml: 0, minHeight: 42 }}
                control={
                  <Checkbox
                    size="small"
                    checked={onlyWithDefects}
                    onChange={(e) => {
                      setOnlyWithDefects(e.target.checked);
                      setPage(0);
                    }}
                  />
                }
                label={t('Only photos with defects')}
              />
            </Box>
          )}
        </Stack>
      </Paper>

      {/* 3. Result Metric Bar */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', gap: 1, px: 0.25 }}
      >
        <Typography variant="body2" sx={{ fontWeight: 650, color: 'text.primary' }}>
          {totalMatchingCaptures} {t('captures in view')} · {totalMatchingFindings} {t('findings')}
        </Typography>
        {statusFilter === 'REMOVED' && (
          <Chip
            size="small"
            color="error"
            variant="outlined"
            label={t('Viewing Removed Findings')}
            sx={{ fontWeight: 600 }}
          />
        )}
      </Stack>

      {/* 4. Hierarchical Capture List */}
      {findings.isLoading ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: '10px' }}>
          <Typography color="text.secondary">{t('Loading findings…')}</Typography>
        </Paper>
      ) : findings.isError ? (
        <Alert
          severity="error"
          sx={{ borderRadius: '10px' }}
          action={
            <Button color="inherit" onClick={() => void findings.refetch()}>
              {t('Retry')}
            </Button>
          }
        >
          {t('Could not load findings.')}
        </Alert>
      ) : paginatedCaptureGroups.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{
            p: 5,
            textAlign: 'center',
            borderRadius: '10px',
            bgcolor: 'background.paper',
            borderColor: 'divider',
          }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
            {hasActiveFilters
              ? t('No captures match your filters.')
              : t('No captures to display.')}
          </Typography>
          {hasActiveFilters && (
            <Button
              variant="outlined"
              size="small"
              onClick={resetFilters}
              sx={{ mt: 1.5, borderRadius: '8px', textTransform: 'none' }}
            >
              {t('Clear all filters')}
            </Button>
          )}
        </Paper>
      ) : (
        <Stack spacing={3}>
          {paginatedCategorySections.map((section) => (
            <Stack key={section.key} spacing={2}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 0.5 }}>
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: 'text.secondary', letterSpacing: 0.6 }}
                >
                  {section.label}
                </Typography>
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${section.items.length}`}
                  sx={{ height: 20, fontSize: '0.72rem', fontWeight: 700 }}
                />
              </Stack>
              {section.items.map((group) => {
                const isAnalysing = analysingEvidenceIds.has(group.evidenceId);
                const isAnalysed = analysedEvidenceIds.has(group.evidenceId);
                const isNoDetection = noDetectionEvidenceIds.has(group.evidenceId);

                return (
                  <EvidenceCaptureGroup
                    key={group.evidenceId}
                    inspectionId={inspectionId}
                    evidenceId={group.evidenceId}
                    evidence={group.evidence}
                    findings={group.findings}
                    isInspector={isInspector}
                    analysisUnlocked={analysisUnlocked}
                    isAnalysing={isAnalysing}
                    isAnalysed={isAnalysed}
                    isNoDetection={isNoDetection}
                    onAnalyze={(id, replace) => void analyzeMany([id], { replace })}
                    categoryOptions={categoryOptions}
                    isUpdatingCategory={updateEvidenceCategory?.isPending}
                    onCategoryChange={(nextCategory) =>
                      updateEvidenceCategory?.mutate({
                        evidenceId: group.evidenceId,
                        inspectionItem: nextCategory,
                      })
                    }
                    locationDraft={locationDrafts[group.evidenceId] ?? group.evidence?.locationDescription ?? ''}
                onLocationChange={(val) =>
                  setLocationDrafts((prev) => ({ ...prev, [group.evidenceId]: val }))
                }
                onLocationBlur={() => {
                  if (group.evidence) {
                    const value =
                      locationDrafts[group.evidenceId] ?? group.evidence.locationDescription ?? '';
                    if (value !== (group.evidence.locationDescription ?? '')) {
                      updateEvidenceLocation.mutate(
                        { evidenceId: group.evidenceId, locationDescription: value },
                        {
                          onError: (err) =>
                            setLocationErrors((prev) => ({
                              ...prev,
                              [group.evidenceId]: getErrorMessage(
                                err,
                                'Evidence location was not saved.',
                              ),
                            })),
                        },
                      );
                    }
                  }
                }}
                locationError={locationErrors[group.evidenceId]}
                severityFor={severityFor}
                onSeverityChange={(fid, sev) =>
                  setSeverities((prev) => ({ ...prev, [fid]: sev }))
                }
                editingCandidateId={editingCandidateId}
                onStartEdit={startEditingCandidate}
                onCancelEdit={() => cancelCandidateEdit(editingCandidateId)}
                onSaveCorrection={saveCandidateCorrection}
                activeEvidence={activeEvidenceItems}
                revisedEvidenceId={revisedEvidenceId}
                onEvidenceChange={(finding, evidenceId) => {
                  setRevisedEvidenceId(evidenceId);
                  setRevisedBoundingBoxes((prev) => ({
                    ...prev,
                    [finding.id]: evidenceId === finding.evidenceId ? finding.boundingBox ?? null : null,
                  }));
                }}
                draftingNoteId={draftingNoteId}
                draftingNoteIds={draftingNoteIds}
                draftedNotes={noteDraftResults}
                onDraftNote={draftNote}
                revisedDefectLabels={revisedDefectLabels}
                onDefectLabelChange={(fid, val) =>
                  setRevisedDefectLabels((prev) => ({ ...prev, [fid]: val }))
                }
                revisedTechnicalNotes={revisedTechnicalNotes}
                onTechnicalNotesChange={(fid, val) =>
                  setRevisedTechnicalNotes((prev) => ({ ...prev, [fid]: val }))
                }
                revisedBoundingBoxes={revisedBoundingBoxes}
                onEditBoundingBox={(finding) => {
                  const evidenceId = revisedEvidenceId ?? finding.evidenceId;
                  if (!evidenceId) return;
                  const currentRaw =
                    finding.id in revisedBoundingBoxes
                      ? revisedBoundingBoxes[finding.id]
                      : finding.boundingBox;
                  setBoxEditorState({
                    open: true,
                    evidenceId,
                    initialBox: parseBoundingBox(currentRaw),
                    defectLabel: revisedDefectLabels[finding.id] ?? finding.defectLabel,
                    target: { kind: 'candidate', findingId: finding.id },
                  });
                }}
                onClearBoundingBox={(fid) =>
                  setRevisedBoundingBoxes((prev) => ({ ...prev, [fid]: null }))
                }
                onConfirmFinding={(finding) =>
                  confirmFinding.mutate({
                    findingId: finding.id,
                    input: {
                      severity: severityFor(finding),
                      technicalNotes:
                        revisedTechnicalNotes[finding.id] ??
                        finding.technicalNotes ??
                        'Confirmed by assigned Inspector',
                    },
                  })
                }
                onDeleteFinding={(fid) => setFindingToDeleteId(fid)}
                onRestoreFinding={(fid) => restoreFinding.mutate(fid)}
                isRestorePending={restoreFinding.isPending}
                isConfirmPending={confirmFinding.isPending}
                isDeletePending={deleteFinding.isPending}
                isUpdatePending={updateFinding.isPending}
                updateError={updateFinding.error}
                isReportLocked={isFindingsLocked}
                manualFindingOpen={manualFindingEvidenceId === group.evidenceId}
                onOpenManualFinding={() => setManualFindingEvidenceId(group.evidenceId)}
                onCloseManualFinding={() => setManualFindingEvidenceId(null)}
                onSubmitManualFinding={(e) => {
                  submitManualFinding(e);
                  setManualFindingEvidenceId(null);
                }}
                manualBoundingBox={manualBoundingBoxes[group.evidenceId] ?? null}
                onEditManualBoundingBox={(evId) =>
                  setBoxEditorState({
                    open: true,
                    evidenceId: evId,
                    initialBox: parseBoundingBox(manualBoundingBoxes[evId]),
                    target: { kind: 'manual-group', evidenceId: evId },
                  })
                }
                onClearManualBoundingBox={() =>
                  setManualBoundingBoxes((prev) => ({ ...prev, [group.evidenceId]: null }))
                }
                isCreateManualPending={createManualFinding.isPending}
                createManualError={createManualFinding.error}
              />
                );
              })}
            </Stack>
          ))}

          {confirmFinding.isError && (
            <Alert severity="error" sx={{ borderRadius: '10px' }}>
              {getErrorMessage(confirmFinding.error, 'The finding was not confirmed.')}
            </Alert>
          )}

          {/* 5. Capture-Level Pagination Controls */}
          {totalMatchingCaptures > 0 && (
            <Paper
              variant="outlined"
              sx={{
                p: 0.5,
                borderRadius: '10px',
                bgcolor: 'background.paper',
                borderColor: 'divider',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <TablePagination
                component="div"
                count={totalMatchingCaptures}
                page={page}
                onPageChange={(_e, newPage) => setPage(newPage)}
                rowsPerPage={pageSize}
                onRowsPerPageChange={(e) => {
                  setPageSize(parseInt(e.target.value, 10));
                  setPage(0);
                }}
                rowsPerPageOptions={[5, 10, 25]}
                labelRowsPerPage={t('Photos per page:')}
              />
            </Paper>
          )}
        </Stack>
      )}
    </Stack>
  );

  const editorEvidence = boxEditorState
    ? (evidence.data ?? []).find((item) => item.id === boxEditorState.evidenceId)
    : undefined;

  return (
    <Stack spacing={2.5}>
      {isReinspection && updateVerificationMutation && (
        <ReinspectionVerificationSection
          inspectionId={inspectionId}
          sourceInspectionId={inspectionQuery?.data?.sourceInspectionId}
          items={reinspectionVerifications?.data ?? []}
          evidenceList={activeEvidenceItems}
          completedSessions={fieldSessions.data?.filter((session) => session.status === 'FIELD_COMPLETED')}
          onUpdate={(verificationId, payload) =>
            updateVerificationMutation.mutateAsync({ verificationId, payload })
          }
          readOnly={!isInspector || !analysisUnlocked}
        />
      )}

      {isReinspection ? (
        <Accordion
          variant="outlined"
          sx={{
            borderRadius: '10px !important',
            borderColor: 'divider',
            '&:before': { display: 'none' },
            boxShadow: 'none',
            overflow: 'hidden',
          }}
        >
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <FactCheckOutlined color="action" />
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 750 }}>
                  {t('Additional New Defect Scanning (Optional)')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('Only needed if fresh captures revealed unexpected defects outside the target re-inspection scope')}
                </Typography>
              </Box>
            </Stack>
          </AccordionSummary>
          <AccordionDetails sx={{ p: { xs: 1.5, sm: 2 }, pt: 0 }}>
            {defectDiscoveryWorkspace}
          </AccordionDetails>
        </Accordion>
      ) : (
        defectDiscoveryWorkspace
      )}

      {isInspector && (
        <>
          {confirmFindings.isError && !noFindingsConfirmOpen && (
            <Alert severity="error" sx={{ borderRadius: '10px' }}>
              {getErrorMessage(
                confirmFindings.error,
                'Findings were not confirmed. Resolve any pending candidates and try again.',
              )}
            </Alert>
          )}
          <StepActionBar
            backTo={isReinspection ? '../post-flight' : '../evidence'}
            backLabel={isReinspection ? t('Post-flight & Items') : t('Field Evidence')}
            primaryAction={
              <Button
                variant="contained"
                disabled={!canContinueToReport}
                onClick={handleContinueToReport}
                endIcon={<ArrowForwardRounded fontSize="small" />}
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 600,
                  px: 2.5,
                  boxShadow: 'none',
                }}
              >
                {confirmFindings.isPending ? t('Confirming findings…') : t('Continue to Report')}
              </Button>
            }
          />
        </>
      )}

      {boxEditorState && (
        <BoundingBoxEditorDialog
          key={`${boxEditorState.evidenceId}-${boxEditorState.target.kind}-${boxEditorState.open}`}
          open={boxEditorState.open}
          imageSrc={inspectionApi.evidenceContentUrl(inspectionId, boxEditorState.evidenceId)}
          imageAlt={editorEvidence?.fileName ?? t('Inspection evidence photo')}
          initialBox={boxEditorState.initialBox}
          defectLabel={boxEditorState.defectLabel}
          onClose={() => setBoxEditorState(null)}
          onApply={(boxJson) => {
            if (boxEditorState.target.kind === 'candidate') {
              const targetId = boxEditorState.target.findingId;
              setRevisedBoundingBoxes((prev) => ({ ...prev, [targetId]: boxJson }));
            } else {
              const evId = boxEditorState.target.evidenceId;
              setManualBoundingBoxes((prev) => ({ ...prev, [evId]: boxJson }));
            }
            setBoxEditorState(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(findingToDeleteId)}
        title={t('Confirm Remove Finding')}
        message={t(
          'Are you sure you want to remove this defect finding? It will be excluded from the report set, but an audit record will be preserved.',
        )}
        severity="danger"
        confirmLabel={t('Remove finding')}
        cancelLabel={t('Cancel')}
        loading={deleteFinding.isPending}
        onCancel={() => setFindingToDeleteId(null)}
        onConfirm={() => {
          if (findingToDeleteId) {
            deleteFinding.mutate(findingToDeleteId, {
              onSettled: () => setFindingToDeleteId(null),
            });
          }
        }}
      />

      <ConfirmDialog
        open={noFindingsConfirmOpen}
        title={t('Confirm no findings')}
        message={t(
          'No findings were recorded for these captures. Confirm that you checked the captures within scope and want to continue to the report.',
        )}
        confirmLabel={t('Confirm and continue')}
        cancelLabel={t('Cancel')}
        loading={confirmFindings.isPending}
        onCancel={() => setNoFindingsConfirmOpen(false)}
        onConfirm={() =>
          confirmFindings.mutate(true, {
            onSuccess: () => {
              setNoFindingsConfirmOpen(false);
              navigate('../report');
            },
          })
        }
      >
        {confirmFindings.isError && (
          <Alert severity="error" sx={{ mt: 1.5, borderRadius: '8px' }}>
            {getErrorMessage(
              confirmFindings.error,
              'Findings were not confirmed. Please try again.',
            )}
          </Alert>
        )}
      </ConfirmDialog>
    </Stack>
  );
}

function OrganizationFindingsOverview({
  findings,
  inspectionId,
}: {
  findings: Finding[];
  inspectionId: string;
}) {
  const { t } = useLocale();

  const evidence = useInspectionEvidence(inspectionId);
  const [mapEvidence, setMapEvidence] = useState<EvidenceItem | null>(null);
  const officialFindings = findings.filter((finding) => finding.status === 'CONFIRMED');
  const pendingFindings = findings.filter((finding) => finding.status === 'PENDING');
  const severityOrder: FindingSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
  const severitySummary = severityOrder
    .map((severity) => ({ severity, count: officialFindings.filter((finding) => finding.severity === severity).length }))
    .filter((item) => item.count > 0);

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        This is the Inspector’s findings overview, not a reviewer decision screen. A finding the
        Inspector has not confirmed is not official; the submitted report is reviewed as a whole on
        the Review report tab.
      </Alert>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <Chip label={`${officialFindings.length} Inspector-confirmed finding(s)`} color="primary" variant="outlined" />
        <Chip label={`${pendingFindings.length} awaiting Inspector review`} color={pendingFindings.length ? 'warning' : 'default'} variant="outlined" />
        {severitySummary.map(({ severity, count }) => <Chip key={severity} label={`${severity}: ${count}`} size="small" />)}
      </Stack>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '10px' }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 800, mb: 0.5 }}>{t('Inspector findings')}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Only findings the Inspector confirmed are presented as official report findings. The rest
          are shown separately and cannot be accepted or edited here.
        </Typography>
        {officialFindings.length === 0 ? (
          <Alert severity="info">{t('The Inspector has not confirmed any report findings for this inspection.')}</Alert>
        ) : (
          <Stack spacing={1.5}>
            {officialFindings.map((finding) => {
              const linkedEvidence = (evidence.data ?? []).find((item) => item.id === finding.evidenceId);
              const hasGps =
                linkedEvidence?.latitude != null &&
                linkedEvidence?.longitude != null &&
                Number.isFinite(Number(linkedEvidence.latitude)) &&
                Number.isFinite(Number(linkedEvidence.longitude));
              return (
              <Box key={finding.id} sx={{ pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Stack spacing={1}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 700 }}>{finding.defectLabel}</Typography>
                    <Chip size="small" label={finding.severity} />
                    <Chip size="small" color="success" label={t('Inspector-confirmed')} />
                    {hasGps && linkedEvidence && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color="primary"
                        icon={<PlaceOutlined sx={{ fontSize: 14 }} />}
                        label={t('View on map')}
                        onClick={() => setMapEvidence(linkedEvidence)}
                        sx={{ fontWeight: 600, fontSize: '0.72rem', cursor: 'pointer' }}
                      />
                    )}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {linkedEvidence?.locationDescription ?? 'Location not recorded'}
                  </Typography>
                  {finding.technicalNotes?.trim() && (
                    <Typography variant="body2" color="text.secondary">
                      <strong>{t('Note')}:</strong> {finding.technicalNotes.trim()}
                    </Typography>
                  )}
                  {finding.evidenceId && <Typography variant="caption" color="text.secondary">{t('Linked evidence ·')} {finding.evidenceId.slice(0, 8)}…</Typography>}
                </Stack>
              </Box>
              );
            })}
          </Stack>
        )}
      </Paper>
      {pendingFindings.length > 0 && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '10px' }}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 800, mb: 0.5 }}>{t('Awaiting Inspector review')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {t('These are not official findings. The assigned Inspector confirms or removes them.')}
          </Typography>
          <Stack spacing={1}>
            {pendingFindings.map((finding) => {
              const linkedEvidence = (evidence.data ?? []).find((item) => item.id === finding.evidenceId);
              const hasGps =
                linkedEvidence?.latitude != null &&
                linkedEvidence?.longitude != null &&
                Number.isFinite(Number(linkedEvidence.latitude)) &&
                Number.isFinite(Number(linkedEvidence.longitude));
              return (
              <Box key={finding.id} sx={{ pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography sx={{ fontWeight: 600 }}>{finding.defectLabel}</Typography>
                  {finding.confidence !== null && (
                    <Chip
                      size="small"
                      label={`${Math.round(finding.confidence * 100)}% confidence`}
                      sx={{ fontSize: '0.75rem', color: 'text.primary', fontWeight: 600 }}
                    />
                  )}
                  <Chip size="small" color="warning" label={t('Pending Inspector review')} />
                  {hasGps && linkedEvidence && (
                    <Chip
                      size="small"
                      variant="outlined"
                      color="primary"
                      icon={<PlaceOutlined sx={{ fontSize: 14 }} />}
                      label={t('View on map')}
                      onClick={() => setMapEvidence(linkedEvidence)}
                      sx={{ fontWeight: 600, fontSize: '0.72rem', cursor: 'pointer' }}
                    />
                  )}
                  {finding.modelName && (
                    <Typography variant="caption" color="text.secondary">
                      {finding.modelName}
                    </Typography>
                  )}
                </Stack>
              </Box>
              );
            })}
          </Stack>
        </Paper>
      )}
      {mapEvidence && mapEvidence.latitude != null && mapEvidence.longitude != null && (
        <EvidenceGpsMapDialog
          open
          onClose={() => setMapEvidence(null)}
          fileName={mapEvidence.fileName}
          latitude={Number(mapEvidence.latitude)}
          longitude={Number(mapEvidence.longitude)}
          captureTime={mapEvidence.captureTime}
          locationDescription={mapEvidence.locationDescription}
        />
      )}
    </Stack>
  );
}
