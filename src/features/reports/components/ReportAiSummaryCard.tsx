import { useEffect, useId, useMemo, useState } from 'react';
import type { Theme } from '@mui/material/styles';
import {
  Alert,
  Box,
  Button,
  Card,
  CircularProgress,
  Collapse,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import {
  inspectionApi,
  type EvidenceItem,
  type Finding,
  type ReportAiSummary,
} from '@/features/inspections/api/inspectionApi';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale, type Locale } from '@/shared/i18n/LocaleProvider';

export interface ReportAiSummaryCardProps {
  inspectionId: string;
  versionId: string;
  versionStatus?: string | undefined;
  summary?: string | null | undefined;
  findings?: Finding[] | undefined;
  evidenceList?: EvidenceItem[] | undefined;
  assetName?: string | null | undefined;
  evidenceCount?: number | undefined;
  defaultExpanded?: boolean | undefined;
  canRegenerate?: boolean | undefined;
}

export interface PersistedAiSummaryOptions {
  inspectionId: string;
  assetName?: string | null | undefined;
  findings?: Finding[] | undefined;
  evidenceList?: EvidenceItem[] | undefined;
  evidenceCount?: number | undefined;
  persistedSummary?: string | null | undefined;
  locale?: Locale | string | undefined;
  persist?: boolean | undefined;
}

export interface PersistedAiSummaryResult {
  summaryData: ReportAiSummary;
  wasCached: boolean;
}

interface StoredAiSummaryRecord {
  signature: string;
  source?: 'local' | 'remote';
  summaryData: ReportAiSummary;
  generatedAt: string;
}

interface DefectDescriptor {
  key: string;
  enCategory: string;
  viCategory: string;
  enObservation: string;
  viObservation: string;
  enAction: string;
  viAction: string;
}

const DEFECT_DESCRIPTORS: DefectDescriptor[] = [
  {
    key: 'abscission',
    enCategory: 'surface spalling / delamination',
    viCategory: 'bong tróc / vỡ bề mặt bê tông',
    enObservation: 'Localized surface cover delamination or spalling confirmed on inspected surfaces',
    viObservation: 'Ghi nhận tình trạng bong tróc lớp phủ / sứt vỡ bề mặt bê tông cục bộ',
    enAction:
      'Remove loose deteriorated concrete, treat exposed substrate, and patch with structural repair mortar',
    viAction:
      'Đục bỏ phần bê tông bong rộp, xử lý bề mặt nền và trám vá lại bằng vữa sửa chữa chuyên dụng',
  },
  {
    key: 'spalling',
    enCategory: 'surface spalling / delamination',
    viCategory: 'bong tróc / vỡ bề mặt bê tông',
    enObservation: 'Concrete spalling and protective cover loss confirmed',
    viObservation: 'Phát hiện sứt vỡ và mất lớp bảo vệ bề mặt',
    enAction:
      'Chip back unstable concrete, clean exposed areas, and restore protective cover with non-shrink repair mortar',
    viAction:
      'Làm sạch vùng bê tông yếu, xử lý cốt thép lộ thiên (nếu có) và phục hồi bằng vữa không co ngót',
  },
  {
    key: 'leakage',
    enCategory: 'moisture seepage / leakage',
    viCategory: 'thấm dột / rò rỉ nước',
    enObservation: 'Active moisture seepage or water staining confirmed along structural joints',
    viObservation: 'Ghi nhận dấu hiệu thấm ẩm / rò rỉ nước dọc bề mặt hoặc khe nối kết cấu',
    enAction:
      'Trace upstream moisture ingress, clear drainage paths, and reseal joints with waterproof membrane',
    viAction:
      'Truy nguồn thấm nước, khơi thông rãnh thoát và xử lý chống thấm / bơm keo khe co giãn',
  },
  {
    key: 'crack',
    enCategory: 'surface cracking',
    viCategory: 'nứt bề mặt kết cấu',
    enObservation: 'Linear surface cracking confirmed requiring on-site width and progression check',
    viObservation: 'Phát hiện vết nứt bề mặt cần kiểm tra bề rộng và mức độ lan rộng ngoài hiện trường',
    enAction:
      'Measure crack width/length on-site and seal via low-pressure epoxy or polyurethane injection',
    viAction:
      'Đo bề rộng/chiều dài vết nứt ngoài hiện trường và bơm keo epoxy hoặc polyurethane xử lý kín vết nứt',
  },
  {
    key: 'corrosion',
    enCategory: 'corrosion / oxidation',
    viCategory: 'ăn mòn / gỉ sét',
    enObservation: 'Surface oxidation or metallic corrosion observed on structural components',
    viObservation: 'Ghi nhận dấu hiệu oxy hóa hoặc ăn mòn kim loại trên cấu kiện',
    enAction:
      'Clean oxidized scale, apply rust inhibitor primer, and recoat with anti-corrosion protective system',
    viAction:
      'Làm sạch lớp gỉ sét, sơn lót ức chế ăn mòn và phủ lớp bảo vệ chống oxy hóa',
  },
];

const MEMORY_CACHE = new Map<string, StoredAiSummaryRecord>();

const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function storageKey(inspectionId: string, locale: string): string {
  return `sdi:ai-summary:v4:${inspectionId}:${locale}`;
}

function readStoredSummary(key: string): StoredAiSummaryRecord | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAiSummaryRecord;
      if (parsed && typeof parsed.signature === 'string' && parsed.summaryData?.summary) {
        MEMORY_CACHE.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // Ignore storage access errors and fall back to memory cache.
  }
  return MEMORY_CACHE.get(key) ?? null;
}

function writeStoredSummary(key: string, record: StoredAiSummaryRecord): void {
  MEMORY_CACHE.set(key, record);
  try {
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Ignore quota or storage unavailability errors.
  }
}

function computeConfirmedSignature(confirmed: Finding[]): string {
  return confirmed
    .map(
      (f) =>
        `${f.id}:${f.findingCode ?? ''}:${f.defectLabel}:${f.severity}:${f.confidence ?? ''}:${f.technicalNotes ?? ''}:${f.evidenceInspectionItem ?? ''}`,
    )
    .join('|');
}

function computeOverallRisk(confirmed: Finding[]): ReportAiSummary['overallRisk'] {
  if (confirmed.some((f) => f.severity === 'CRITICAL')) return 'CRITICAL';
  if (confirmed.some((f) => f.severity === 'HIGH')) return 'HIGH';
  if (confirmed.some((f) => f.severity === 'MEDIUM')) return 'MEDIUM';
  return 'LOW';
}

function normalizeConfidencePercent(raw: number | null | undefined): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return null;
  return raw > 1 ? Math.round(raw) : Math.round(raw * 100);
}

function matchDescriptor(label: string): DefectDescriptor | undefined {
  const lower = label.trim().toLowerCase();
  return DEFECT_DESCRIPTORS.find((d) => lower.includes(d.key));
}

function displayDefectLabel(label: string | null | undefined, isVi: boolean): string {
  return label?.trim() || (isVi ? 'Khiếm khuyết chưa phân loại' : 'Unspecified defect');
}

/** Strips noisy legacy fallback strings stored in older finding technicalNotes records. */
function sanitizeTechnicalNote(rawNote: string | null | undefined): string {
  if (!rawNote) return '';
  let cleaned = rawNote.trim();
  cleaned = cleaned.replace(/Inspector's current note:\s*[^.]*\.?/gi, '');
  cleaned = cleaned.replace(/;?\s*a comparable case recorded published\.?/gi, '');
  cleaned = cleaned.replace(/Reference\s+[^.;]+?\s+advises[^.;]*[.;]?/gi, '');
  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
  return cleaned;
}

function isRedundantNote(note: string | null | undefined, defectLabel: string): boolean {
  const cleanNote = sanitizeTechnicalNote(note).toLowerCase();
  if (!cleanNote || cleanNote === 'none' || cleanNote === 'không có') return true;
  const cleanLabel = defectLabel.trim().toLowerCase();
  return (
    cleanNote === cleanLabel ||
    /^the (low|medium|high|critical)-severity .+ is observed within the marked region\.?$/i.test(
      cleanNote,
    )
  );
}

function isLegacyTemplateSummary(text: string): boolean {
  const trimmed = text.trim();
  return (
    trimmed.startsWith('AI synthesis across ') ||
    trimmed.startsWith('Inspection report for ') ||
    trimmed.startsWith('Phân tích AI tổng hợp từ ') ||
    trimmed.startsWith('Báo cáo kiểm định cho ') ||
    trimmed.includes('Severity breakdown:') ||
    trimmed.includes('Phân bố mức độ:')
  );
}

function highestSeverity(list: Finding[]): string {
  let best = 'LOW';
  let bestRank = 0;
  for (const f of list) {
    const sev = (f.severity ?? 'LOW').toUpperCase();
    const rank = SEVERITY_RANK[sev] ?? 1;
    if (rank > bestRank) {
      bestRank = rank;
      best = sev;
    }
  }
  return best;
}

function groupDefectTypes(confirmed: Finding[], isVi: boolean) {
  const groups = new Map<
    string,
    {
      label: string;
      categoryText: string;
      count: number;
      codes: string[];
      findings: Finding[];
      topSeverity: string;
      confidences: number[];
    }
  >();

  for (const f of confirmed) {
    const label = displayDefectLabel(f.defectLabel, isVi);
    const rawKey = label.toLowerCase();
    const descriptor = matchDescriptor(label);
    const existing = groups.get(rawKey);
    const code = f.findingCode?.trim() || '';
    const conf = normalizeConfidencePercent(f.confidence);

    if (existing) {
      existing.count += 1;
      existing.findings.push(f);
      existing.topSeverity = highestSeverity(existing.findings);
      if (code) existing.codes.push(code);
      if (conf != null) existing.confidences.push(conf);
    } else {
      groups.set(rawKey, {
        label,
        categoryText: descriptor
          ? isVi
            ? descriptor.viCategory
            : descriptor.enCategory
          : label,
        count: 1,
        codes: code ? [code] : [],
        findings: [f],
        topSeverity: (f.severity ?? 'LOW').toUpperCase(),
        confidences: conf != null ? [conf] : [],
      });
    }
  }

  return Array.from(groups.values()).sort(
    (a, b) => (SEVERITY_RANK[b.topSeverity] ?? 0) - (SEVERITY_RANK[a.topSeverity] ?? 0),
  );
}

function buildSynthesizedAiSummary({
  assetName,
  confirmed,
  evidenceList = [],
  evidenceCount,
  locale,
}: {
  assetName?: string | null | undefined;
  confirmed: Finding[];
  evidenceList?: EvidenceItem[] | undefined;
  evidenceCount?: number | undefined;
  locale: string;
}): ReportAiSummary {
  const isVi = locale.toLowerCase().startsWith('vi');
  const overallRisk = computeOverallRisk(confirmed);
  const resolvedAsset =
    assetName?.trim() || (isVi ? 'công trình được kiểm định' : 'the inspected structure');
  const totalEvidence =
    typeof evidenceCount === 'number'
      ? evidenceCount
      : evidenceList.length > 0
        ? evidenceList.length
        : undefined;

  if (confirmed.length === 0) {
    return {
      summary: isVi
        ? `Khảo sát kiểm định trực quan bằng drone tại ${resolvedAsset}${totalEvidence != null ? ` (${totalEvidence} bằng chứng hiện trường)` : ''} đã hoàn tất. Không ghi nhận khiếm khuyết kết cấu cần xử lý trong phạm vi khảo sát.`
        : `Visual drone inspection of ${resolvedAsset}${totalEvidence != null ? ` across ${totalEvidence} captured evidence item(s)` : ''} is complete. No confirmed structural defects were identified within the surveyed scope.`,
      keyHighlights: [
        isVi
          ? 'Không ghi nhận khiếm khuyết kết cấu bất thường trong phạm vi khảo sát.'
          : 'No structural anomalies confirmed across inspected surfaces.',
      ],
      recommendedActions: isVi
        ? 'Bảo trì định kỳ: Tiếp tục duy trì chu kỳ kiểm định bằng drone theo kế hoạch vận hành.'
        : 'Routine monitoring: Maintain the scheduled periodic visual inspection cycle.',
      overallRisk: 'LOW',
    };
  }

  const groups = groupDefectTypes(confirmed, isVi);
  const categoryList = groups.map((g) => g.categoryText).join(', ');
  const riskImplication =
    overallRisk === 'CRITICAL'
      ? isVi
        ? 'Cần phong tỏa khu vực ảnh hưởng và can thiệp kỹ thuật khẩn cấp.'
        : 'Immediate structural engineering intervention and safety isolation are advised.'
      : overallRisk === 'HIGH'
        ? isVi
          ? 'Cần lập phương án sửa chữa ưu tiên cao để ngăn hư hỏng lan rộng.'
          : 'Priority corrective remediation is advised to arrest progressive deterioration.'
        : overallRisk === 'MEDIUM'
          ? isVi
            ? 'Tình trạng xuống cấp bề mặt ở mức trung bình; cần đưa vào kế hoạch bảo trì khắc phục.'
            : 'Moderate surface deterioration is indicated; scheduled corrective maintenance is recommended.'
          : isVi
            ? 'Khiếm khuyết cục bộ mức nhẹ; tiếp tục theo dõi theo chu kỳ bảo trì định kỳ.'
            : 'Minor localized conditions observed; monitor under routine maintenance cycles.';

  const countWordEn =
    confirmed.length === 1 ? '1 confirmed defect' : `${confirmed.length} confirmed defects`;
  const captureClauseEn =
    totalEvidence != null
      ? totalEvidence === 1
        ? ' across 1 captured evidence item'
        : ` across ${totalEvidence} captured evidence items`
      : '';

  const summary = isVi
    ? `Kiểm định trực quan tại ${resolvedAsset} ghi nhận ${confirmed.length} khiếm khuyết đã xác nhận${totalEvidence != null ? ` trên ${totalEvidence} bằng chứng hiện trường` : ''}, tập trung ở ${categoryList}. ${riskImplication}`
    : `Visual inspection of ${resolvedAsset} identified ${countWordEn}${captureClauseEn}, primarily involving ${categoryList}. ${riskImplication}`;

  const keyHighlights = groups.slice(0, 5).map((group) => {
    const countTag = `x${group.count}`;
    const codeTag = group.codes.length > 0 ? `${countTag} · ${group.codes.join(', ')}` : countTag;
    const descriptor = matchDescriptor(group.label);
    const cleanedUniqueNotes = Array.from(
      new Set(
        group.findings
          .map((f) => sanitizeTechnicalNote(f.technicalNotes))
          .filter((n) => n && !isRedundantNote(n, group.label)),
      ),
    );
    const singleNote = cleanedUniqueNotes.length === 1 ? cleanedUniqueNotes[0] : undefined;
    const observation =
      singleNote && singleNote.length <= 150
        ? singleNote
        : descriptor
          ? isVi
            ? descriptor.viObservation
            : descriptor.enObservation
          : isVi
            ? `Ghi nhận tại ${group.count} vị trí xác nhận trên hiện trường`
            : `Confirmed across ${group.count} field capture location(s)`;

    return `${group.label} (${codeTag}) [${group.topSeverity}]: ${observation}`;
  });

  const actionLines: string[] = [];
  for (const group of groups) {
    const codeTag = group.codes.length > 0 ? ` (${group.codes.join(', ')})` : '';
    const descriptor = matchDescriptor(group.label);
    if (descriptor) {
      actionLines.push(
        `${group.label}${codeTag}: ${isVi ? descriptor.viAction : descriptor.enAction}.`,
      );
    } else {
      actionLines.push(
        isVi
          ? `${group.label}${codeTag}: Kiểm tra chi tiết ngoài hiện trường và lập phương án khắc phục phù hợp.`
          : `${group.label}${codeTag}: Inspect defect extent on-site and execute targeted remediation.`,
      );
    }
  }

  return {
    summary,
    keyHighlights,
    recommendedActions: actionLines.join('\n'),
    overallRisk,
  };
}

/**
 * Generates an AI Executive Summary once per inspection/findings state and persists it locally
 * so revisiting Step 7 reuses the stored digest instead of regenerating on every render.
 */
export function getOrGeneratePersistedAiSummary({
  inspectionId,
  assetName,
  findings = [],
  evidenceList = [],
  evidenceCount,
  persistedSummary,
  locale = 'en',
  persist = true,
}: PersistedAiSummaryOptions): PersistedAiSummaryResult {
  const confirmed = findings.filter((f) => f.status === 'CONFIRMED' && !f.isDeleted);
  const signature = computeConfirmedSignature(confirmed);
  const key = storageKey(inspectionId || 'default', locale);
  const cleanPersisted = persistedSummary?.trim() || '';
  const effectivePersisted =
    cleanPersisted && !isLegacyTemplateSummary(cleanPersisted) ? cleanPersisted : '';

  const stored = inspectionId ? readStoredSummary(key) : null;
  if (stored && stored.signature === signature) {
    return {
      summaryData: effectivePersisted
        ? { ...stored.summaryData, summary: effectivePersisted }
        : stored.summaryData,
      wasCached: true,
    };
  }

  const synthesized = buildSynthesizedAiSummary({
    assetName,
    confirmed,
    evidenceList,
    evidenceCount,
    locale,
  });

  const summaryData: ReportAiSummary = effectivePersisted
    ? { ...synthesized, summary: effectivePersisted }
    : synthesized;

  if (persist && inspectionId) {
    writeStoredSummary(key, {
      signature,
      source: 'local',
      summaryData,
      generatedAt: new Date().toISOString(),
    });
  }

  return {
    summaryData,
    wasCached: false,
  };
}

function getRiskTextSx(risk: ReportAiSummary['overallRisk']) {
  const key =
    risk === 'CRITICAL' || risk === 'HIGH'
      ? 'error'
      : risk === 'MEDIUM'
        ? 'warning'
        : 'success';
  return (theme: Theme) => ({
    fontWeight: 700,
    color: `${key}.dark`,
    ...theme.applyStyles('dark', { color: `${key}.light` }),
  });
}

const PLAIN_DEFECT_LABELS = new Map([
  ['abscission', 'Concrete spalling'],
  ['spalling', 'Concrete spalling'],
  ['leakage', 'Water seepage'],
  ['crack', 'Cracking'],
  ['corrosion', 'Corrosion'],
]);

interface SummaryLine {
  title: string;
  body: string;
  codes: string[];
  count: number | null;
  status: string | null;
}

function parseSummaryLine(line: string): SummaryLine {
  const clean = line.trim().replace(/^(?:[-*•]+|\d+[.)])\s+/, '');
  const match = clean.match(
    /^(.+?)(?:\s+\(([^()]*)\))?(?:\s*\[(CRITICAL|HIGH|MEDIUM|LOW|RESOLVED|UNRESOLVED|INCONCLUSIVE)\])?(?:\s*(?::|\s+[—–-]\s+)\s*(.+))?$/i,
  );
  const meta = match?.[2] ?? '';
  const status = match?.[3]?.toUpperCase() ?? null;
  const body = match?.[4]?.trim();
  const codes = meta.toUpperCase().match(/\bF-\d+\b/g) ?? [];
  const count = meta.match(/\bx\s*(\d+)\b/i)?.[1];
  const hasTitle = Boolean(body || status || count || codes.length);
  return {
    title: hasTitle ? match?.[1]?.trim() ?? '' : '',
    body: hasTitle ? body ?? '' : clean,
    codes,
    count: count ? Number(count) : null,
    status,
  };
}

function getSummaryItems(summary: ReportAiSummary, confirmedFindings: Finding[], isVi: boolean) {
  const highlights = summary.keyHighlights
    .map(parseSummaryLine)
    .filter((line) => line.title || line.body);
  const actions = summary.recommendedActions
    .split(/\r?\n/)
    .map(parseSummaryLine)
    .filter((line) => line.title || line.body);
  const findingCounts = new Map<string, number>();
  for (const finding of confirmedFindings) {
    const label = displayDefectLabel(finding.defectLabel, isVi).toLowerCase();
    findingCounts.set(label, (findingCounts.get(label) ?? 0) + 1);
  }
  const matched = new Set<SummaryLine>();

  function toItem(highlight?: SummaryLine, action?: SummaryLine) {
    const title = highlight?.title || action?.title || '';
    const codes = highlight?.codes.length ? highlight.codes : action?.codes ?? [];
    return {
      title,
      count: highlight?.count ?? action?.count ?? (codes.length || findingCounts.get(title.toLowerCase())),
      status: highlight?.status,
      observation: highlight?.body,
      action: action?.body,
    };
  }

  const items = actions.map((action) => {
    const matches = highlights.filter((highlight) => {
      if (matched.has(highlight)) return false;
      if (action.codes.length && highlight.codes.length) {
        return action.codes.some((code) => highlight.codes.includes(code));
      }
      return action.title && action.title.toLowerCase() === highlight.title.toLowerCase();
    });
    const highlight = matches.length === 1 ? matches[0] : undefined;
    if (highlight) matched.add(highlight);
    return toItem(highlight, action);
  });
  return items.concat(
    highlights.filter((highlight) => !matched.has(highlight)).map((highlight) => toItem(highlight)),
  );
}

export function readStoredRemoteAiSummary(
  inspectionId: string,
  findings: Finding[] = [],
  locale: Locale | string = 'en',
): ReportAiSummary | null {
  if (!inspectionId) return null;
  const confirmed = findings.filter((f) => f.status === 'CONFIRMED' && !f.isDeleted);
  const signature = computeConfirmedSignature(confirmed);
  const stored = readStoredSummary(storageKey(inspectionId, locale));
  if (stored && stored.source === 'remote' && stored.signature === signature) {
    return stored.summaryData;
  }
  return null;
}

export function ReportAiSummaryCard({
  inspectionId,
  versionId,
  versionStatus,
  summary: persistedSummary,
  findings = [],
  evidenceList = [],
  assetName,
  evidenceCount,
  defaultExpanded = false,
  canRegenerate,
}: ReportAiSummaryCardProps) {
  const { t, locale } = useLocale();
  const roles = useAuthStore((state) => state.roles);
  const isVi = locale.toLowerCase().startsWith('vi');
  const detailsId = useId();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [regenerateNonce, setRegenerateNonce] = useState(0);
  const [regenerateError, setRegenerateError] = useState(false);
  const [remoteState, setRemoteState] = useState<{
    targetKey: string;
    nonce: number;
    data: ReportAiSummary | null;
  } | null>(null);

  const isPreviewVersion = !versionId || versionId.startsWith('preview-');
  const normalizedStatus = (versionStatus ?? '').toUpperCase();
  const isPublished = normalizedStatus === 'PUBLISHED';
  const isInspectorRole = roles.includes('INSPECTOR');
  const effectiveCanRegenerate =
    (canRegenerate ?? isInspectorRole) &&
    !isPublished &&
    normalizedStatus !== 'SUBMITTED' &&
    normalizedStatus !== 'APPROVED';
  const canFetchRemoteAi =
    Boolean(inspectionId) && typeof inspectionApi?.getAiSummary === 'function';

  const confirmedFindings = useMemo(
    () => findings.filter((f) => f.status === 'CONFIRMED' && !f.isDeleted),
    [findings],
  );
  const findingsSignature = useMemo(
    () => computeConfirmedSignature(confirmedFindings),
    [confirmedFindings],
  );

  const cleanPersistedSummary = useMemo(() => {
    const trimmed = persistedSummary?.trim() || '';
    return trimmed && !isLegacyTemplateSummary(trimmed) ? trimmed : '';
  }, [persistedSummary]);

  const localResult = useMemo(() => {
    if (!cleanPersistedSummary) {
      return null;
    }
    return getOrGeneratePersistedAiSummary({
      inspectionId,
      assetName,
      findings,
      evidenceList,
      evidenceCount,
      persistedSummary: cleanPersistedSummary,
      locale,
      persist: false,
    });
  }, [
    cleanPersistedSummary,
    inspectionId,
    assetName,
    findings,
    evidenceList,
    evidenceCount,
    locale,
  ]);

  const remoteTargetKey = `${inspectionId}:${versionId}:${locale}:${findingsSignature}`;
  const storedRemote = useMemo(
    () => readStoredRemoteAiSummary(inspectionId, findings, locale),
    [inspectionId, findings, locale],
  );

  const shouldAutoGenerate = effectiveCanRegenerate;
  const shouldReadPersistedRemote = !isPreviewVersion && Boolean(cleanPersistedSummary);
  const shouldFetchRemote =
    canFetchRemoteAi &&
    ((regenerateNonce > 0 && effectiveCanRegenerate) ||
      (shouldAutoGenerate && !storedRemote && remoteState?.targetKey !== remoteTargetKey) ||
      (expanded && shouldReadPersistedRemote && !storedRemote && remoteState?.targetKey !== remoteTargetKey));

  useEffect(() => {
    if (!shouldFetchRemote || typeof inspectionApi?.getAiSummary !== 'function') {
      return;
    }
    let cancelled = false;
    const isRegen = regenerateNonce > 0;
    inspectionApi
      .getAiSummary(
        inspectionId,
        versionId,
        isRegen ? { regenerate: true } : undefined,
      )
      .then((res) => {
        if (cancelled) return;
        setRegenerateError(false);
        setRemoteState({
          targetKey: remoteTargetKey,
          nonce: regenerateNonce,
          data: res ?? null,
        });
        if (res && inspectionId) {
          writeStoredSummary(storageKey(inspectionId, locale), {
            signature: findingsSignature,
            source: 'remote',
            summaryData: res,
            generatedAt: new Date().toISOString(),
          });
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (isRegen) {
          setRegenerateError(true);
        }
        setRemoteState((prev) => ({
          targetKey: remoteTargetKey,
          nonce: regenerateNonce,
          data: prev?.targetKey === remoteTargetKey ? prev.data : null,
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [
    shouldFetchRemote,
    inspectionId,
    versionId,
    locale,
    findingsSignature,
    remoteTargetKey,
    regenerateNonce,
  ]);

  const isFetching =
    shouldFetchRemote &&
    (remoteState?.targetKey !== remoteTargetKey ||
      remoteState?.nonce !== regenerateNonce);
  const isRegenerating = isFetching && regenerateNonce > 0;

  const activeRemote =
    remoteState?.targetKey === remoteTargetKey && remoteState.data
      ? remoteState.data
      : storedRemote;

  const aiSummary: ReportAiSummary | null = useMemo(() => {
    if (activeRemote) {
      return {
        ...activeRemote,
        keyHighlights:
          activeRemote.keyHighlights && activeRemote.keyHighlights.length > 0
            ? activeRemote.keyHighlights
            : localResult?.summaryData.keyHighlights ?? [],
        recommendedActions:
          activeRemote.recommendedActions?.trim() ||
          localResult?.summaryData.recommendedActions ||
          '',
        overallRisk:
          activeRemote.overallRisk || localResult?.summaryData.overallRisk || 'LOW',
      };
    }
    return localResult?.summaryData ?? null;
  }, [activeRemote, localResult]);

  const summaryItems = useMemo(
    () => (aiSummary ? getSummaryItems(aiSummary, confirmedFindings, isVi) : []),
    [aiSummary, confirmedFindings, isVi],
  );

  const handleRegenerate = () => {
    if (!effectiveCanRegenerate) return;
    setRegenerateError(false);
    if (!expanded) {
      setExpanded(true);
    }
    setRegenerateNonce((prev) => prev + 1);
  };

  if (isFetching && !isRegenerating && !aiSummary?.summary) {
    return (
      <Card
        variant="outlined"
        sx={{
          borderRadius: '10px',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          boxShadow: 'none',
          p: 2,
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <CircularProgress size={18} color="primary" />
          <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
            {effectiveCanRegenerate
              ? t('Generating AI executive summary…')
              : t('Loading AI executive summary…')}
          </Typography>
        </Stack>
      </Card>
    );
  }

  if (!aiSummary || !aiSummary.summary?.trim()) {
    return (
      <Card
        variant="outlined"
        data-testid="ai-executive-summary-card"
        sx={{
          borderRadius: '10px',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          boxShadow: 'none',
          p: 2,
        }}
      >
        <Stack spacing={0.75}>
          <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
            {t('AI Executive Summary')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('No AI executive summary generated yet.')}
          </Typography>
        </Stack>
      </Card>
    );
  }

  const numberFormat = new Intl.NumberFormat(locale);
  const totalEvidence = evidenceCount ?? evidenceList.length;
  const counts = [
    {
      value: confirmedFindings.length,
      label: confirmedFindings.length === 1 ? 'confirmed finding' : 'confirmed findings',
    },
    {
      value: totalEvidence,
      label: totalEvidence === 1 ? 'captured evidence item' : 'captured evidence items',
    },
  ];
  const hasActions = summaryItems.some((item) => Boolean(item.action));
  const risk = aiSummary.overallRisk;
  const riskLabel = risk.charAt(0) + risk.slice(1).toLowerCase();
  const riskText = (
    <Typography component="span" variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
      {t('Overall Risk')}: <Box component="strong" sx={getRiskTextSx(risk)}>{t(riskLabel)}</Box>
    </Typography>
  );

  return (
    <Card
      variant="outlined"
      data-testid="ai-executive-summary-card"
      sx={(theme) => ({
        borderRadius: '12px',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: '0 4px 14px -6px rgba(15, 23, 42, 0.1), 0 1px 3px 0 rgba(15, 23, 42, 0.05)',
        overflow: 'hidden',
        ...theme.applyStyles('dark', {
          boxShadow: '0 8px 22px -10px rgba(0, 0, 0, 0.5)',
        }),
      })}
    >
      {isFetching && <LinearProgress sx={{ height: 2 }} />}

      <Stack
        direction="row"
        useFlexGap
        sx={{
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          px: { xs: 2, sm: 2.5, lg: 3 },
          py: 1.5,
          bgcolor: 'background.default',
        }}
      >
        <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.25 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
            {t('AI Executive Summary')}
          </Typography>
          {!expanded && riskText}
        </Stack>

        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
          {canFetchRemoteAi && effectiveCanRegenerate && (
            <Button
              size="small"
              variant="outlined"
              disabled={isFetching}
              onClick={handleRegenerate}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                color: 'text.primary',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                borderRadius: '8px',
                px: 1.5,
                minHeight: 34,
                '&:hover': { borderColor: 'text.secondary', bgcolor: 'background.paper' },
              }}
            >
              {isRegenerating ? t('Regenerating…') : t('Regenerate')}
            </Button>
          )}
          <Button
            size="small"
            variant="outlined"
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            onClick={() => setExpanded((prev) => !prev)}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: '8px',
              bgcolor: 'background.paper',
              px: 1.5,
              minHeight: 34,
            }}
          >
            {expanded ? t('Hide details') : t('Show details')}
          </Button>
        </Stack>
      </Stack>

      <Collapse id={detailsId} in={expanded} timeout="auto" unmountOnExit>
        {regenerateError && (
          <Alert severity="warning" sx={{ mx: { xs: 2, sm: 2.5 }, mt: 1.5 }}>
            {t('Could not refresh AI summary. Showing current version.')}
          </Alert>
        )}

        <Box
          aria-busy={isFetching}
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              md: summaryItems.length ? 'minmax(0, 1.05fr) minmax(0, 1.95fr)' : 'minmax(0, 1fr)',
            },
            alignItems: 'start',
            gap: { xs: 2.5, md: 3, lg: 3.5 },
            p: { xs: 2, sm: 2.5, lg: 3 },
            borderTop: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Stack
            component="section"
            spacing={1.5}
            sx={(theme) => ({
              minWidth: 0,
              p: { xs: 2, sm: 2.5 },
              bgcolor: 'background.default',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '10px',
              boxShadow: '0 2px 8px -4px rgba(15, 23, 42, 0.08)',
              ...theme.applyStyles('dark', {
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
              }),
            })}
          >
            <Stack spacing={0.5}>
              <Typography
                component="h3"
                variant="h6"
                sx={{ fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}
              >
                {assetName?.trim() || t('Inspection overview')}
              </Typography>
              {riskText}
            </Stack>

            <Box>
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  fontWeight: 700,
                  color: 'text.secondary',
                  mb: 0.4,
                }}
              >
                {t('Summary')}
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: 'text.primary', lineHeight: 1.65, maxWidth: '68ch', overflowWrap: 'anywhere' }}
              >
                {aiSummary.summary}
              </Typography>
            </Box>

            <Box
              component="dl"
              sx={{
                m: 0,
                pt: 0.25,
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 1.25,
              }}
            >
              {counts.map(({ value, label }) => (
                <Stack
                  key={label}
                  spacing={0.25}
                  sx={{
                    p: 1.35,
                    borderRadius: '8px',
                    bgcolor: 'background.paper',
                    border: '1px solid',
                    borderColor: 'divider',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <Typography
                    component="dt"
                    variant="caption"
                    sx={{ color: 'text.secondary', fontWeight: 500, overflowWrap: 'anywhere' }}
                  >
                    {t(label)}
                  </Typography>
                  <Typography
                    component="dd"
                    variant="h5"
                    sx={{
                      m: 0,
                      order: -1,
                      fontWeight: 700,
                      lineHeight: 1.1,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {numberFormat.format(value)}
                  </Typography>
                </Stack>
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary">
              {t('AI suggestions for review')}
            </Typography>
          </Stack>

          {summaryItems.length > 0 && (
            <Box component="section" sx={{ minWidth: 0 }}>
              <Typography component="h3" variant="subtitle1" sx={{ mb: 1.25, fontWeight: 700 }}>
                {hasActions ? t('Recommended Actions') : t('Key Highlights')}
              </Typography>
              <Stack component="ul" spacing={1.25} sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {summaryItems.map((item, index) => (
                  <Stack
                    component="li"
                    key={index}
                    spacing={1}
                    sx={(theme) => ({
                      p: { xs: 1.5, sm: 2 },
                      borderRadius: '10px',
                      bgcolor: 'background.paper',
                      border: '1px solid',
                      borderColor: 'divider',
                      boxShadow:
                        '0 2px 6px -2px rgba(15, 23, 42, 0.07), 0 1px 2px rgba(15, 23, 42, 0.04)',
                      transition: 'border-color 150ms ease',
                      '&:hover': {
                        borderColor:
                          'color-mix(in srgb, var(--mui-palette-primary-main) 34%, var(--mui-palette-divider))',
                      },
                      overflowWrap: 'anywhere',
                      ...theme.applyStyles('dark', {
                        bgcolor: 'background.default',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
                      }),
                    })}
                  >
                    {(item.title ||
                      item.count != null ||
                      (item.status && item.status !== aiSummary.overallRisk)) && (
                      <Stack
                        direction="row"
                        useFlexGap
                        sx={{
                          alignItems: 'baseline',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 1,
                        }}
                      >
                        {item.title && (
                          <Typography
                            component="h4"
                            variant="subtitle2"
                            sx={{ fontWeight: 700, fontSize: '0.96rem', lineHeight: 1.35 }}
                          >
                            {t(PLAIN_DEFECT_LABELS.get(item.title.toLowerCase()) ?? item.title)}
                          </Typography>
                        )}
                        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
                          {item.count != null && (
                            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                              {numberFormat.format(item.count)} {t(item.count === 1 ? 'finding' : 'findings')}
                            </Typography>
                          )}
                          {item.status && item.status !== aiSummary.overallRisk && (
                            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                              {t(item.status)}
                            </Typography>
                          )}
                        </Stack>
                      </Stack>
                    )}
                    {item.action && (
                      <Box
                        sx={{
                          px: 1.5,
                          py: 1.1,
                          borderRadius: '8px',
                          bgcolor:
                            'color-mix(in srgb, var(--mui-palette-primary-main) 5%, var(--mui-palette-background-default))',
                          border: '1px solid',
                          borderColor:
                            'color-mix(in srgb, var(--mui-palette-primary-main) 16%, var(--mui-palette-divider))',
                        }}
                      >
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'block',
                            fontWeight: 700,
                            color: 'primary.main',
                            mb: 0.35,
                          }}
                        >
                          {t('Recommended action')}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 600, color: 'text.primary', lineHeight: 1.55, maxWidth: '76ch' }}
                        >
                          {item.action}
                        </Typography>
                      </Box>
                    )}
                    {item.observation && item.observation !== item.action && (
                      <Box sx={{ px: 0.25 }}>
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'block',
                            fontWeight: 700,
                            color: 'text.secondary',
                            mb: 0.25,
                          }}
                        >
                          {t('Observed condition')}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: 'text.secondary', lineHeight: 1.6, maxWidth: '76ch' }}
                        >
                          {item.observation}
                        </Typography>
                      </Box>
                    )}
                  </Stack>
                ))}
              </Stack>
            </Box>
          )}
        </Box>
      </Collapse>
    </Card>
  );
}
