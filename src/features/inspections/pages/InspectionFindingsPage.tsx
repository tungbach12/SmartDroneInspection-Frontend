import { ItemMediaQuotaWarning } from '../components/ItemMediaQuotaWarning';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  Paper,
  Stack,
  TablePagination,
  Typography,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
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
import { BoundingBoxEditorDialog } from '../components/BoundingBoxEditorDialog';
import { EvidenceCaptureGroup } from '../components/EvidenceCaptureGroup';
import {
  FindingsFilterBar,
  type FindingsStatusFilter,
} from '../components/FindingsFilterBar';
import { OrganizationFindingsOverview } from '../components/OrganizationFindingsOverview';
import { ReinspectionVerificationSection } from '../components/ReinspectionVerificationSection';
import { StepActionBar } from '../components/StepActionBar';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { EmptyState } from '@/shared/ui/EmptyState';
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
  const draftFindingNote = useDraftFindingNote(inspectionId);
  const batchDraftNotes = useDraftAllFindingNotes?.(inspectionId);
  const reportVersionsList = reportVersions.data ?? [];
  const latestReportVersion = reportVersionsList[0] ?? null;

  const activeEvidenceItems = useMemo(
    () => (evidence.data ?? []).filter((item) => !item.isDeleted),
    [evidence.data],
  );
  const hasPendingProcessing = activeEvidenceItems.some(
    (item) => item.processingStatus === 'PENDING' || item.processingStatus === 'PROCESSING',
  );
  useEffect(() => {
    if (!hasPendingProcessing) return;
    const timer = window.setInterval(() => {
      void evidence.refetch();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasPendingProcessing, evidence]);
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
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FindingsStatusFilter>('ACTIVE');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'AI' | 'MANUAL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [onlyWithDefects, setOnlyWithDefects] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Pagination states (capture-level)
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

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
  const removedFindingsCount = allFindingsRaw.filter(
    (finding) => finding.isDeleted && finding.evidenceId && activeEvidenceIds.has(finding.evidenceId),
  ).length;
  const noFindings = activeFindings.length === 0;
  const hasActiveEvidence = activeEvidenceItems.length > 0;
  const isReturnedRevision = latestReportVersion?.status === 'RETURNED';
  const analysisUnlocked =
    workflow.data?.status === 'FIELD_COMPLETED' && !isFindingsLocked;
  const canNavigateDirectlyToReport =
    isFindingsLocked || Boolean(workflow.data?.findingsConfirmedAt);
  const canConfirm =
    isInspector &&
    inspectionQuery?.data?.allRequirementsMet !== false &&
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

  // Filter captures & findings (compute pre-category groups so CategoryScopeBar always reflects true totals)
  const preCategoryCaptureGroups = useMemo(() => {
    const cleanSearch = searchQuery.trim().toLowerCase();

    const evidenceMatchingSearch = new Set<string>();
    for (const item of activeEvidenceItems) {
      if (!cleanSearch) continue;
      const matchesFile = item.fileName.toLowerCase().includes(cleanSearch);
      const matchesLocation =
        Boolean(item.locationDescription) &&
        item.locationDescription!.toLowerCase().includes(cleanSearch);
      if (matchesFile || matchesLocation) {
        evidenceMatchingSearch.add(item.id);
      }
    }

    const matchingFindingsByEvidence = new Map<string, Finding[]>();
    for (const item of activeEvidenceItems) {
      matchingFindingsByEvidence.set(item.id, []);
    }

    for (const f of allFindingsRaw) {
      if (!f.evidenceId || !activeEvidenceIds.has(f.evidenceId)) continue;

      if (statusFilter === 'ACTIVE' && f.isDeleted) continue;
      if (statusFilter === 'PENDING' && (f.isDeleted || f.status !== 'PENDING')) continue;
      if (statusFilter === 'CONFIRMED' && (f.isDeleted || f.status !== 'CONFIRMED')) continue;
      if (statusFilter === 'REMOVED' && !f.isDeleted) continue;

      if (severityFilter !== 'ALL' && f.severity !== severityFilter) continue;
      if (sourceFilter === 'AI' && f.modelName == null) continue;
      if (sourceFilter === 'MANUAL' && f.modelName != null) continue;

      if (cleanSearch && !evidenceMatchingSearch.has(f.evidenceId)) {
        const match =
          f.defectLabel.toLowerCase().includes(cleanSearch) ||
          f.findingCode.toLowerCase().includes(cleanSearch) ||
          (f.technicalNotes && f.technicalNotes.toLowerCase().includes(cleanSearch)) ||
          (f.modelName && f.modelName.toLowerCase().includes(cleanSearch));
        if (!match) continue;
      }

      const list = matchingFindingsByEvidence.get(f.evidenceId);
      if (list) list.push(f);
    }

    const result: Array<{ evidenceId: string; evidence: EvidenceItem; findings: Finding[] }> = [];

    for (const item of activeEvidenceItems) {
      const groupFindings = matchingFindingsByEvidence.get(item.id) ?? [];

      if (cleanSearch && !evidenceMatchingSearch.has(item.id) && groupFindings.length === 0) {
        continue;
      }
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
    searchQuery,
    statusFilter,
    severityFilter,
    sourceFilter,
    onlyWithDefects,
    inspectionQuery?.data?.inspectionItems,
    locale,
    t,
  ]);

  const categoryScopeOptions = useMemo(() => {
    if (categoryOptions.length === 0) return [];
    const uncategorizedCount = preCategoryCaptureGroups.filter(
      (g) =>
        resolveCategoryMatch(g.evidence.inspectionItem, categoryOptions).compareKey ===
        UNCATEGORIZED_CATEGORY,
    ).length;

    return [
      { key: 'ALL', label: t('All'), count: preCategoryCaptureGroups.length },
      ...categoryOptions.map((option) => {
        const targetKey = resolveCategoryMatch(option, categoryOptions).compareKey;
        const count = preCategoryCaptureGroups.filter(
          (g) =>
            resolveCategoryMatch(g.evidence.inspectionItem, categoryOptions).compareKey ===
            targetKey,
        ).length;
        return {
          key: option,
          label: formatEvidenceCategoryLabel(option, locale, t),
          count,
        };
      }),
      ...(uncategorizedCount > 0 || categoryFilter === UNCATEGORIZED_CATEGORY
        ? [
            {
              key: UNCATEGORIZED_CATEGORY,
              label: t('Others'),
              count: uncategorizedCount,
            },
          ]
        : []),
    ];
  }, [categoryOptions, preCategoryCaptureGroups, categoryFilter, locale, t]);

  const filteredCaptureGroups = useMemo(() => {
    if (categoryFilter === 'ALL') return preCategoryCaptureGroups;
    const expectedKey =
      categoryFilter === UNCATEGORIZED_CATEGORY
        ? UNCATEGORIZED_CATEGORY
        : resolveCategoryMatch(categoryFilter, categoryOptions).compareKey;
    return preCategoryCaptureGroups.filter(
      (g) =>
        resolveCategoryMatch(g.evidence.inspectionItem, categoryOptions).compareKey === expectedKey,
    );
  }, [preCategoryCaptureGroups, categoryFilter, categoryOptions]);

  const totalCountByCategoryKey = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of filteredCaptureGroups) {
      const key =
        resolveCategoryMatch(g.evidence.inspectionItem, categoryOptions).rawValue ??
        UNCATEGORIZED_CATEGORY;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [filteredCaptureGroups, categoryOptions]);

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
    Boolean(searchQuery) ||
    statusFilter !== 'ACTIVE' ||
    severityFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    onlyWithDefects;
  const advancedFilterCount =
    Number(severityFilter !== 'ALL') +
    Number(sourceFilter !== 'ALL') +
    Number(onlyWithDefects);

  const resetFilters = () => {
    setSearchQuery('');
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
    <Stack spacing={2}>
      {isInspector && isFindingsLocked && (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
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
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          {t('Returned for revision. Update findings and resubmit the report.')}
        </Alert>
      )}
      {isInspector &&
        workflow.data?.status === 'FIELD_COMPLETED' &&
        Boolean(workflow.data?.findingsConfirmedAt) &&
        latestReportVersion &&
        !isReturnedRevision && (
          <Alert severity="info" sx={{ borderRadius: '8px' }}>
            {t('Findings remain editable while authoring the report.')}
          </Alert>
        )}

      {isInspector && isAnalysisError && (
        <Alert severity="warning" sx={{ borderRadius: '8px' }}>
          {getErrorMessage(
            analysisError,
            'AI analysis is unavailable; existing evidence remains available.',
          )}
        </Alert>
      )}
      {isInspector && analysableImageIds.length === 0 && (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          {t('Upload current image captures before running advisory detection.')}
        </Alert>
      )}

      <FindingsFilterBar
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(0);
        }}
        categoryFilter={categoryFilter}
        onCategoryChange={(key) => {
          setCategoryFilter(key);
          setPage(0);
        }}
        categoryScopeOptions={categoryScopeOptions}
        statusFilter={statusFilter}
        onStatusChange={(next) => {
          setStatusFilter(next);
          setPage(0);
        }}
        activeCount={activeFindings.length}
        pendingCount={pendingFindings}
        confirmedCount={confirmedFindingsCount}
        removedCount={removedFindingsCount}
        totalMatchingCaptures={totalMatchingCaptures}
        totalMatchingFindings={totalMatchingFindings}
        filtersOpen={filtersOpen}
        onToggleFilters={() => setFiltersOpen((open) => !open)}
        advancedFilterCount={advancedFilterCount}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        severityFilter={severityFilter}
        onSeverityChange={(sev) => {
          setSeverityFilter(sev);
          setPage(0);
        }}
        sourceFilter={sourceFilter}
        onSourceChange={(src) => {
          setSourceFilter(src);
          setPage(0);
        }}
        onlyWithDefects={onlyWithDefects}
        onOnlyWithDefectsChange={(val) => {
          setOnlyWithDefects(val);
          setPage(0);
        }}
        isInspector={isInspector}
        analysisUnlocked={analysisUnlocked}
        isAnalysisPending={isAnalysisPending}
        isAnyDrafting={isAnyDrafting}
        isBatchDrafting={isBatchDrafting}
        draftDoneCount={draftDoneCount}
        draftCompleted={draftCompleted}
        draftTotal={draftTotal}
        draftButtonLabel={draftButtonLabel}
        onDraftAll={() => void draftAllNotes()}
        analyzeDoneCount={analyzeDoneCount}
        analyzingBatchCompleted={analyzingBatchCompleted}
        analyzingBatchTotal={analyzingBatchTotal}
        hasAnalyzeBatchIds={Boolean(analyzeBatchIds)}
        analysableCount={analysableImageIds.length}
        analyzeButtonLabel={analyzeButtonLabel}
        onAnalyzeAll={analyzeAllImages}
      />

      {/* Capture Ledger List */}
      {findings.isLoading ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: '10px', boxShadow: 'none' }}>
          <Typography color="text.secondary">{t('Loading findings…')}</Typography>
        </Paper>
      ) : findings.isError ? (
        <Alert
          severity="error"
          sx={{ borderRadius: '8px' }}
          action={
            <Button color="inherit" onClick={() => void findings.refetch()}>
              {t('Retry')}
            </Button>
          }
        >
          {t('Could not load findings.')}
        </Alert>
      ) : paginatedCaptureGroups.length === 0 ? (
        <EmptyState
          title={
            hasActiveFilters
              ? t('No captures match your filters.')
              : t('No captures to display.')
          }
          description=""
          action={
            hasActiveFilters ? (
              <Button
                variant="outlined"
                size="small"
                onClick={resetFilters}
                sx={{ borderRadius: '8px', textTransform: 'none' }}
              >
                {t('Clear all filters')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Stack spacing={2.5}>
          {paginatedCategorySections.map((section) => {
            const totalForCategory = totalCountByCategoryKey.get(section.key) ?? section.items.length;
            const showSectionHeading = totalCountByCategoryKey.size > 1;
            return (
              <Stack key={section.key} spacing={1.5}>
                {showSectionHeading && (
                  <Typography
                    component="h2"
                    variant="subtitle2"
                    sx={{ fontWeight: 700, color: 'text.primary', px: 0.25 }}
                  >
                    {`${section.label} (${totalForCategory})`}
                  </Typography>
                )}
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
                      titleComponent={showSectionHeading ? 'h3' : 'h2'}
                      isInspector={isInspector}
                      analysisUnlocked={analysisUnlocked}
                      isAnalysing={isAnalysing}
                      isAnalysed={isAnalysed}
                      isNoDetection={isNoDetection}
                      onAnalyze={(id, replace) => void analyzeMany([id], { replace })}
                      locationDraft={
                        locationDrafts[group.evidenceId] ??
                        group.evidence?.locationDescription ??
                        ''
                      }
                      onLocationChange={(val) =>
                        setLocationDrafts((prev) => ({ ...prev, [group.evidenceId]: val }))
                      }
                      onLocationBlur={() => {
                        if (group.evidence) {
                          const value =
                            locationDrafts[group.evidenceId] ??
                            group.evidence.locationDescription ??
                            '';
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
                          [finding.id]:
                            evidenceId === finding.evidenceId ? finding.boundingBox ?? null : null,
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
            );
          })}

          {confirmFinding.isError && (
            <Alert severity="error" sx={{ borderRadius: '8px' }}>
              {getErrorMessage(confirmFinding.error, 'The finding was not confirmed.')}
            </Alert>
          )}

          {totalMatchingCaptures > 0 && (
            <Paper
              variant="outlined"
              sx={{
                borderRadius: '10px',
                bgcolor: 'background.paper',
                borderColor: 'divider',
                boxShadow: 'none',
                overflow: 'hidden',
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
                rowsPerPageOptions={[10, 25, 50]}
                labelRowsPerPage={t('Photos per page:')}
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
            <Stack direction="row" useFlexGap spacing={1.5} sx={{ alignItems: 'center' }}>
              <FactCheckOutlined color="action" />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {t('Additional New Defect Scanning (Optional)')}
              </Typography>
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
          <ItemMediaQuotaWarning progress={inspectionQuery?.data?.itemEvidenceProgress} />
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
            leftSlot={
              pendingFindings > 0 && !isFindingsLocked ? (
                <Stack direction="row" useFlexGap spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="body2" color="warning.main" sx={{ fontWeight: 600 }}>
                    {`${pendingFindings} ${t('awaiting review')}`}
                  </Typography>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => {
                      setStatusFilter('PENDING');
                      setPage(0);
                    }}
                    sx={{ textTransform: 'none', fontWeight: 600, minHeight: 28, px: 0.75 }}
                  >
                    {t('Show unconfirmed')}
                  </Button>
                </Stack>
              ) : undefined
            }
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
