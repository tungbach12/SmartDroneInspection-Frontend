import { useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import CropFreeRounded from '@mui/icons-material/CropFreeRounded';
import DriveFileMoveOutlined from '@mui/icons-material/DriveFileMoveOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useToastStore } from '@/shared/ui/Toast';
import { AuthenticatedMedia } from '@/shared/ui/AuthenticatedMedia';
import { AiMotionFigure } from './AiMotionFigure';
import { CategorySelectField } from './CategorySelectField';
import { EvidenceGpsMapDialog } from './EvidenceGpsMapDialog';
import { FindingCardRow } from './FindingCardRow';
import { inspectionApi } from '../api/inspectionApi';
import type {
  DraftFindingNoteResult,
  EvidenceItem,
  Finding,
  FindingSeverity,
} from '../api/inspectionApi';
import { parseBoundingBox } from '../utils/boundingBox';
import { formatEvidenceCategoryLabel } from '../utils/evidenceCategory';

const SEVERITIES: FindingSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function formatEvidenceTimestamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export interface EvidenceCaptureGroupProps {
  inspectionId: string;
  evidenceId: string;
  evidence?: EvidenceItem | undefined;
  findings: Finding[];
  isInspector: boolean;
  analysisUnlocked: boolean;
  isAnalysing: boolean;
  isAnalysed: boolean;
  isNoDetection: boolean;
  onAnalyze: (evidenceId: string, replace: boolean) => void;
  locationDraft: string;
  onLocationChange: (val: string) => void;
  onLocationBlur: () => void;
  locationError?: string | undefined;
  severityFor: (finding: Finding) => FindingSeverity;
  onSeverityChange: (findingId: string, severity: FindingSeverity) => void;
  editingCandidateId: string | null;
  onStartEdit: (finding: Finding) => void;
  onCancelEdit: () => void;
  onSaveCorrection: (finding: Finding) => void;
  activeEvidence: EvidenceItem[];
  revisedEvidenceId: string | null;
  onEvidenceChange: (finding: Finding, evidenceId: string) => void;
  revisedDefectLabels: Record<string, string>;
  onDefectLabelChange: (findingId: string, val: string) => void;
  revisedTechnicalNotes: Record<string, string>;
  onTechnicalNotesChange: (findingId: string, val: string) => void;
  revisedBoundingBoxes?: Record<string, string | null> | undefined;
  onEditBoundingBox?: ((finding: Finding) => void) | undefined;
  onClearBoundingBox?: ((findingId: string) => void) | undefined;
  onConfirmFinding: (finding: Finding) => void;
  onDeleteFinding: (findingId: string) => void;
  draftingNoteId?: string | null | undefined;
  draftingNoteIds?: ReadonlySet<string> | undefined;
  draftedNotes?: Record<string, DraftFindingNoteResult> | undefined;
  onDraftNote?: ((finding: Finding) => void) | undefined;
  onRestoreFinding?: (findingId: string) => void;
  isRestorePending?: boolean;
  isConfirmPending: boolean;
  isDeletePending: boolean;
  isUpdatePending: boolean;
  updateError: unknown;
  isReportLocked: boolean;
  manualFindingOpen: boolean;
  onOpenManualFinding: () => void;
  onCloseManualFinding: () => void;
  onSubmitManualFinding: (event: FormEvent<HTMLFormElement>) => void;
  manualBoundingBox?: string | null | undefined;
  onEditManualBoundingBox?: ((evidenceId: string) => void) | undefined;
  onClearManualBoundingBox?: (() => void) | undefined;
  isCreateManualPending: boolean;
  createManualError: unknown;
  categoryOptions?: string[] | undefined;
  onCategoryChange?: ((inspectionItem: string | null) => void) | undefined;
  isUpdatingCategory?: boolean | undefined;
  titleComponent?: 'h2' | 'h3' | undefined;
}

export function EvidenceCaptureGroup(props: EvidenceCaptureGroupProps) {
  const { t, locale } = useLocale();
  const showToast = useToastStore((state) => state.showToast);
  const [showBoundingBoxes, setShowBoundingBoxes] = useState(true);
  const [hoveredCandidateId, setHoveredCandidateId] = useState<string | null>(null);
  const [mapDialogOpen, setMapDialogOpen] = useState(false);
  const [downloadingFindingId, setDownloadingFindingId] = useState<string | null>(null);
  const [locationEditorOpen, setLocationEditorOpen] = useState(false);

  const handleDownloadStamped = async (finding: Finding) => {
    setDownloadingFindingId(finding.id);
    try {
      const blob = await inspectionApi.downloadStampedFindingImage(props.inspectionId, finding.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${finding.findingCode || 'finding'}-stamped.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getErrorMessage(err, t('Could not download stamped image.')), 'error');
    } finally {
      setDownloadingFindingId(null);
    }
  };

  const hasFindings = props.findings.length > 0;
  const isImage = Boolean(props.evidence?.contentType.startsWith('image/'));
  const lat = props.evidence?.latitude;
  const lon = props.evidence?.longitude;
  const hasGps =
    lat != null && lon != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lon));
  const captureTs = formatEvidenceTimestamp(
    props.evidence?.captureTime ?? props.evidence?.createdAt,
  );
  const hasLocationText = Boolean(props.locationDraft.trim());
  const showEditableLocationField =
    Boolean(props.evidence) &&
    props.isInspector &&
    !props.isReportLocked &&
    (hasLocationText || locationEditorOpen || Boolean(props.locationError));

  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: '10px',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: 'none',
        overflow: 'hidden',
      }}
    >
      {/* Slim Capture Header */}
      <Box
        sx={{
          px: { xs: 1.5, sm: 2 },
          py: 1.25,
          bgcolor: 'background.default',
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'stretch', md: 'center' },
          justifyContent: 'space-between',
          gap: 1.25,
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <Typography
              component={props.titleComponent ?? 'h3'}
              variant="subtitle2"
              sx={{
                fontWeight: 700,
                fontSize: '0.9375rem',
                color: 'text.primary',
                wordBreak: 'break-word',
              }}
            >
              {props.evidence?.fileName ?? `Evidence ${props.evidenceId.slice(0, 8)}…`}
            </Typography>
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                whiteSpace: 'nowrap',
              }}
            >
              <Typography component="span" variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                ·
              </Typography>
              <Typography component="span" variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {hasFindings
                  ? `${props.findings.length} ${props.findings.length === 1 ? 'finding' : 'findings'}`
                  : t('No findings')}
              </Typography>
            </Box>
          </Stack>

          {(captureTs || hasGps || (hasLocationText && (!props.isInspector || props.isReportLocked)) || (props.isInspector && !props.isReportLocked && !showEditableLocationField)) && (
            <Stack
              direction="row"
              useFlexGap
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.25 }}
            >
              {captureTs && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {captureTs}
                </Typography>
              )}
              {hasGps && (
                <Button
                  size="small"
                  variant="text"
                  color="primary"
                  startIcon={<PlaceOutlined sx={{ fontSize: 14 }} />}
                  onClick={() => setMapDialogOpen(true)}
                  sx={{
                    minHeight: 24,
                    px: 0.5,
                    py: 0,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textTransform: 'none',
                    borderRadius: '6px',
                  }}
                >
                  {t('View on map')}
                </Button>
              )}
              {hasLocationText && (!props.isInspector || props.isReportLocked) && (
                <Typography variant="caption" color="text.secondary">
                  · {props.locationDraft}
                </Typography>
              )}
              {props.evidence &&
                props.isInspector &&
                !props.isReportLocked &&
                !showEditableLocationField && (
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => setLocationEditorOpen(true)}
                    sx={{
                      minHeight: 24,
                      px: 0.5,
                      py: 0,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      textTransform: 'none',
                      color: 'text.secondary',
                      borderRadius: '6px',
                    }}
                  >
                    + {t('Location')}
                  </Button>
                )}
            </Stack>
          )}
        </Box>

        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}
        >
          {props.onCategoryChange && props.isInspector && !props.isReportLocked ? (
            <CategorySelectField
              label={t('Move to category')}
              ariaLabel={`${t('Move to category')} ${props.evidence?.fileName ?? props.evidenceId}`}
              startIcon={<DriveFileMoveOutlined sx={{ fontSize: 17 }} />}
              disabled={props.isUpdatingCategory}
              value={props.evidence?.inspectionItem}
              categoryOptions={props.categoryOptions ?? []}
              sx={{
                minWidth: { xs: '100%', sm: 220 },
                bgcolor: 'background.paper',
                borderRadius: '8px',
                '& .MuiInputBase-input': { fontSize: '0.8125rem' },
              }}
              onChange={(nextCategory) => props.onCategoryChange?.(nextCategory)}
            />
          ) : props.evidence?.inspectionItem ? (
            <Chip
              size="small"
              variant="outlined"
              label={formatEvidenceCategoryLabel(props.evidence.inspectionItem, locale, t)}
              sx={{ fontWeight: 600, fontSize: '0.75rem', borderRadius: '6px', bgcolor: 'background.paper' }}
            />
          ) : null}

          {props.isAnalysing && (
            <AiMotionFigure
              name="advisoryLens"
              size={22}
              alt={`Analysing ${props.evidence?.fileName}`}
            />
          )}
          {props.isAnalysed && props.isNoDetection && !props.isAnalysing && (
            <Chip
              size="small"
              variant="outlined"
              color="success"
              label={t('No defects detected')}
              sx={{ fontWeight: 600, fontSize: '0.75rem', borderRadius: '6px' }}
            />
          )}
          {isImage && props.isInspector && props.analysisUnlocked && (
            <Button
              size="small"
              variant="outlined"
              disabled={props.isAnalysing}
              onClick={() => props.onAnalyze(props.evidenceId, props.isAnalysed)}
              sx={{
                textTransform: 'none',
                borderRadius: '8px',
                fontWeight: 600,
                bgcolor: 'background.paper',
                minHeight: 34,
              }}
            >
              {props.isAnalysing
                ? t('Analyzing…')
                : props.isAnalysed
                  ? t('Analyze again')
                  : t('Analyze image')}
            </Button>
          )}
        </Stack>
      </Box>

      {/* Progressive Inline Location Input (disclosed when populated or toggled) */}
      {showEditableLocationField && (
        <Box
          sx={{
            px: { xs: 1.5, sm: 2 },
            py: 1.25,
            borderBottom: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <TextField
            size="small"
            fullWidth
            autoFocus={locationEditorOpen && !hasLocationText}
            label={t('Location')}
            placeholder={t('e.g., Main span Pier T1, 12m')}
            value={props.locationDraft}
            onChange={(e) => props.onLocationChange(e.target.value)}
            onBlur={() => {
              props.onLocationBlur();
              if (!props.locationDraft.trim() && !props.locationError) {
                setLocationEditorOpen(false);
              }
            }}
            helperText={props.locationError}
            error={Boolean(props.locationError)}
            slotProps={{
              htmlInput: { maxLength: 1000 },
              input: { sx: { borderRadius: '8px' } },
            }}
          />
        </Box>
      )}

      {/* Split Workspace Body */}
      <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: 'minmax(280px, 380px) minmax(0, 1fr)' },
            gap: 2.5,
            alignItems: 'start',
          }}
        >
          {/* Left Column: Media & Detected Overlay Switch */}
          <Box sx={{ position: { lg: 'sticky' }, top: 16, minWidth: 0 }}>
            {props.evidence && isImage && (
              <Box
                sx={{
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor: 'divider',
                  overflow: 'hidden',
                  bgcolor: 'background.default',
                }}
              >
                <Box sx={{ position: 'relative', width: '100%', lineHeight: 0 }}>
                  <AuthenticatedMedia
                    src={inspectionApi.evidenceContentUrl(props.inspectionId, props.evidence.id)}
                    alt={`Inspection evidence ${props.evidence.fileName}`}
                    contentType={props.evidence.contentType}
                    maxHeight={420}
                    sx={{ width: '100%', display: 'block' }}
                  />
                  {showBoundingBoxes &&
                    props.findings.map((finding, index) => {
                      const rawBox =
                        props.editingCandidateId === finding.id &&
                        props.revisedBoundingBoxes &&
                        finding.id in props.revisedBoundingBoxes
                          ? props.revisedBoundingBoxes[finding.id]
                          : finding.boundingBox;
                      const box = parseBoundingBox(rawBox ?? undefined);
                      if (!box) return null;
                      const active =
                        hoveredCandidateId === finding.id || props.editingCandidateId === finding.id;
                      const boxPaletteKeys = ['error', 'primary', 'success', 'warning'] as const;
                      const paletteKey = boxPaletteKeys[index % boxPaletteKeys.length]!;
                      const hasConfidence =
                        finding.confidence !== null && finding.confidence !== undefined;
                      const shortTag = finding.findingCode
                        ? `${finding.findingCode} · ${finding.defectLabel}`
                        : finding.defectLabel;
                      const boxTag = hasConfidence
                        ? `${shortTag} · ${Math.round(finding.confidence! * 100)}%`
                        : shortTag;
                      const boxAria = hasConfidence
                        ? `${finding.defectLabel}, ${Math.round(finding.confidence! * 100)} percent confidence`
                        : finding.defectLabel;
                      return (
                        <Box
                          key={finding.id}
                          role="img"
                          aria-label={boxAria}
                          sx={(theme) => {
                            const boxColor = theme.palette[paletteKey].main;
                            return {
                              position: 'absolute',
                              left: `${box.xMin * 100}%`,
                              top: `${box.yMin * 100}%`,
                              width: `${(box.xMax - box.xMin) * 100}%`,
                              height: `${(box.yMax - box.yMin) * 100}%`,
                              border: `2px solid ${boxColor}`,
                              boxShadow: active ? `0 0 0 3px ${boxColor}55` : 'none',
                              pointerEvents: 'none',
                              zIndex: 2,
                              overflow: 'hidden',
                            };
                          }}
                        >
                          <Box
                            component="span"
                            aria-hidden="true"
                            sx={(theme) => ({
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              maxWidth: '100%',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              px: 0.625,
                              py: 0.25,
                              color: theme.palette.common.white,
                              bgcolor: theme.palette[paletteKey].main,
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              lineHeight: 1.2,
                            })}
                          >
                            {boxTag}
                          </Box>
                        </Box>
                      );
                    })}
                </Box>

                <Box
                  sx={{
                    px: 1.25,
                    py: 0.5,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <FormControlLabel
                    sx={{ m: 0 }}
                    control={
                      <Switch
                        size="small"
                        checked={showBoundingBoxes}
                        onChange={(_e, checked) => setShowBoundingBoxes(checked)}
                      />
                    }
                    label={
                      <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                        {t('Show detected regions')}
                      </Typography>
                    }
                  />
                </Box>
              </Box>
            )}

            {props.evidence && !isImage && props.evidence.contentType.startsWith('video/') && (
              <Box
                sx={{
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor: 'divider',
                  overflow: 'hidden',
                  bgcolor: 'background.default',
                }}
              >
                <AuthenticatedMedia
                  src={inspectionApi.evidenceContentUrl(props.inspectionId, props.evidence.id)}
                  posterSrc={
                    props.evidence.hasThumbnail
                      ? inspectionApi.evidenceContentUrl(
                          props.inspectionId,
                          props.evidence.id,
                          'thumb',
                        )
                      : undefined
                  }
                  alt={`Inspection evidence ${props.evidence.fileName}`}
                  contentType={props.evidence.contentType}
                  maxHeight={420}
                  sx={{ width: '100%', display: 'block' }}
                />
              </Box>
            )}
          </Box>

          {/* Right Column: Flat Findings List + Manual Entry */}
          <Box sx={{ minWidth: 0 }}>
            <Stack spacing={2}>
              {!hasFindings ? (
                <Box
                  sx={{
                    py: 3,
                    px: 2,
                    textAlign: 'center',
                    borderRadius: '8px',
                    border: '1px dashed',
                    borderColor: 'divider',
                    bgcolor: 'background.default',
                  }}
                >
                  <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                    {t('No findings recorded for this capture.')}
                  </Typography>
                </Box>
              ) : (
                props.findings.map((finding, fIdx) => (
                  <FindingCardRow
                    key={finding.id}
                    finding={finding}
                    index={fIdx}
                    isImage={isImage}
                    isInspector={props.isInspector}
                    isReportLocked={props.isReportLocked}
                    isEditing={props.editingCandidateId === finding.id}
                    isHovered={hoveredCandidateId === finding.id}
                    onHoverChange={setHoveredCandidateId}
                    severity={props.severityFor(finding)}
                    onSeverityChange={props.onSeverityChange}
                    onStartEdit={props.onStartEdit}
                    onCancelEdit={props.onCancelEdit}
                    onSaveCorrection={props.onSaveCorrection}
                    activeEvidence={props.activeEvidence}
                    revisedEvidenceId={props.revisedEvidenceId}
                    onEvidenceChange={props.onEvidenceChange}
                    revisedDefectLabel={props.revisedDefectLabels[finding.id] ?? finding.defectLabel}
                    onDefectLabelChange={props.onDefectLabelChange}
                    revisedTechnicalNote={
                      props.revisedTechnicalNotes[finding.id] ?? finding.technicalNotes ?? ''
                    }
                    onTechnicalNotesChange={props.onTechnicalNotesChange}
                    revisedBoundingBox={
                      props.revisedBoundingBoxes && finding.id in props.revisedBoundingBoxes
                        ? props.revisedBoundingBoxes[finding.id]
                        : finding.boundingBox
                    }
                    onEditBoundingBox={props.onEditBoundingBox}
                    onClearBoundingBox={props.onClearBoundingBox}
                    onConfirmFinding={props.onConfirmFinding}
                    onDeleteFinding={props.onDeleteFinding}
                    onRestoreFinding={props.onRestoreFinding}
                    isRestorePending={props.isRestorePending}
                    isConfirmPending={props.isConfirmPending}
                    isDeletePending={props.isDeletePending}
                    isUpdatePending={props.isUpdatePending}
                    updateError={props.updateError}
                    isDrafting={
                      Boolean(props.draftingNoteIds?.has(finding.id)) ||
                      props.draftingNoteId === finding.id
                    }
                    draftedResult={props.draftedNotes?.[finding.id]}
                    onDraftNote={props.onDraftNote}
                    isDownloadingStamped={downloadingFindingId === finding.id}
                    onDownloadStamped={(targetFinding) => void handleDownloadStamped(targetFinding)}
                  />
                ))
              )}
            </Stack>

            {/* Manual Finding Action co-located cleanly in Findings column */}
            {props.isInspector && !props.isReportLocked && props.evidence ? (
              <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                {props.manualFindingOpen ? (
                  <Box
                    component="form"
                    onSubmit={props.onSubmitManualFinding}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                      gap: 1.5,
                      p: 1.75,
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: '8px',
                      bgcolor: 'background.default',
                    }}
                  >
                    <Stack
                      direction="row"
                      useFlexGap
                      sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gridColumn: '1 / -1',
                      }}
                    >
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {t('Add manual finding')}
                      </Typography>
                      <Button size="small" onClick={props.onCloseManualFinding}>
                        {t('Cancel')}
                      </Button>
                    </Stack>
                    <input type="hidden" name="evidenceId" value={props.evidenceId} />
                    <TextField
                      name="defectLabel"
                      label={t('Defect label')}
                      required
                      size="small"
                      slotProps={{
                        htmlInput: { maxLength: 160 },
                        input: { sx: { bgcolor: 'background.paper', borderRadius: '8px' } },
                      }}
                    />
                    <TextField
                      select
                      name="severity"
                      label={t('Severity')}
                      defaultValue="MEDIUM"
                      size="small"
                      slotProps={{
                        input: { sx: { bgcolor: 'background.paper', borderRadius: '8px' } },
                      }}
                    >
                      {SEVERITIES.map((level) => (
                        <MenuItem key={level} value={level}>
                          {level}
                        </MenuItem>
                      ))}
                    </TextField>

                    <TextField
                      name="technicalNotes"
                      label={t('Note')}
                      required
                      multiline
                      minRows={2}
                      size="small"
                      sx={{ gridColumn: '1 / -1' }}
                      slotProps={{
                        htmlInput: { maxLength: 4000 },
                        input: { sx: { bgcolor: 'background.paper', borderRadius: '8px' } },
                      }}
                    />
                    <input type="hidden" name="boundingBox" value={props.manualBoundingBox ?? ''} />
                    {isImage && props.onEditManualBoundingBox && (
                      <Stack
                        direction="row"
                        useFlexGap
                        spacing={1}
                        sx={{ gridColumn: '1 / -1', alignItems: 'center', flexWrap: 'wrap' }}
                      >
                        {(() => {
                          const manualBox = parseBoundingBox(props.manualBoundingBox);
                          return manualBox ? (
                            <>
                              <Chip
                                size="small"
                                color="primary"
                                variant="outlined"
                                label={`${t('Region:')} ${Math.round((manualBox.xMax - manualBox.xMin) * 100)}% × ${Math.round((manualBox.yMax - manualBox.yMin) * 100)}%`}
                                sx={{ borderRadius: '6px' }}
                              />
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<CropFreeRounded fontSize="small" />}
                                onClick={() => props.onEditManualBoundingBox?.(props.evidenceId)}
                                sx={{ borderRadius: '8px', textTransform: 'none' }}
                              >
                                {t('Adjust box on photo')}
                              </Button>
                              {props.onClearManualBoundingBox && (
                                <Button
                                  size="small"
                                  color="error"
                                  variant="text"
                                  onClick={() => props.onClearManualBoundingBox?.()}
                                  sx={{ borderRadius: '8px', textTransform: 'none' }}
                                >
                                  {t('Clear region')}
                                </Button>
                              )}
                            </>
                          ) : (
                            <>
                              <Chip
                                size="small"
                                variant="outlined"
                                label={t('No region box')}
                                sx={{ borderRadius: '6px' }}
                              />
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<CropFreeRounded fontSize="small" />}
                                onClick={() => props.onEditManualBoundingBox?.(props.evidenceId)}
                                sx={{ borderRadius: '8px', textTransform: 'none' }}
                              >
                                {t('Mark region on photo')}
                              </Button>
                            </>
                          );
                        })()}
                      </Stack>
                    )}
                    <Button
                      type="submit"
                      variant="contained"
                      size="small"
                      disabled={props.isCreateManualPending}
                      sx={{ justifySelf: 'start', borderRadius: '8px', textTransform: 'none' }}
                    >
                      {props.isCreateManualPending ? t('Saving finding…') : t('Save finding')}
                    </Button>
                    {Boolean(props.createManualError) && (
                      <Alert severity="error" sx={{ mt: 1, gridColumn: '1 / -1', borderRadius: '8px' }}>
                        {getErrorMessage(props.createManualError, 'Manual finding was not saved.')}
                      </Alert>
                    )}
                  </Box>
                ) : (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={props.onOpenManualFinding}
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      fontWeight: 600,
                      borderColor: 'divider',
                      color: 'text.secondary',
                    }}
                  >
                    + {t('Add manual finding')}
                  </Button>
                )}
              </Box>
            ) : null}
          </Box>
        </Box>
      </Box>

      {hasGps && props.evidence && (
        <EvidenceGpsMapDialog
          open={mapDialogOpen}
          onClose={() => setMapDialogOpen(false)}
          fileName={props.evidence.fileName}
          latitude={Number(lat)}
          longitude={Number(lon)}
          captureTime={props.evidence.captureTime}
          locationDescription={props.evidence.locationDescription}
        />
      )}
    </Paper>
  );
}
