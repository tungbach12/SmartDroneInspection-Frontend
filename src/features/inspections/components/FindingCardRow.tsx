import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CropFreeRounded from '@mui/icons-material/CropFreeRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { parseBoundingBox } from '../utils/boundingBox';
import type {
  DraftFindingNoteResult,
  EvidenceItem,
  Finding,
  FindingSeverity,
} from '../api/inspectionApi';

const SEVERITIES: FindingSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export interface FindingCardRowProps {
  finding: Finding;
  index: number;
  isImage: boolean;
  isInspector: boolean;
  isReportLocked: boolean;
  isEditing: boolean;
  isHovered: boolean;
  onHoverChange: (findingId: string | null) => void;
  severity: FindingSeverity;
  onSeverityChange: (findingId: string, severity: FindingSeverity) => void;
  onStartEdit: (finding: Finding) => void;
  onCancelEdit: () => void;
  onSaveCorrection: (finding: Finding) => void;
  activeEvidence: EvidenceItem[];
  revisedEvidenceId: string | null;
  onEvidenceChange: (finding: Finding, evidenceId: string) => void;
  revisedDefectLabel: string;
  onDefectLabelChange: (findingId: string, value: string) => void;
  revisedTechnicalNote: string;
  onTechnicalNotesChange: (findingId: string, value: string) => void;
  revisedBoundingBox: string | null | undefined;
  onEditBoundingBox?: ((finding: Finding) => void) | undefined;
  onClearBoundingBox?: ((findingId: string) => void) | undefined;
  onConfirmFinding: (finding: Finding) => void;
  onDeleteFinding: (findingId: string) => void;
  onRestoreFinding?: ((findingId: string) => void) | undefined;
  isRestorePending?: boolean | undefined;
  isConfirmPending: boolean;
  isDeletePending: boolean;
  isUpdatePending: boolean;
  updateError: unknown;
  isDrafting: boolean;
  draftedResult?: DraftFindingNoteResult | undefined;
  onDraftNote?: ((finding: Finding) => void) | undefined;
  isDownloadingStamped: boolean;
  onDownloadStamped: (finding: Finding) => void;
}

export function FindingCardRow({
  finding,
  index,
  isImage,
  isInspector,
  isReportLocked,
  isEditing,
  isHovered,
  onHoverChange,
  severity,
  onSeverityChange,
  onStartEdit,
  onCancelEdit,
  onSaveCorrection,
  activeEvidence,
  revisedEvidenceId,
  onEvidenceChange,
  revisedDefectLabel,
  onDefectLabelChange,
  revisedTechnicalNote,
  onTechnicalNotesChange,
  revisedBoundingBox,
  onEditBoundingBox,
  onClearBoundingBox,
  onConfirmFinding,
  onDeleteFinding,
  onRestoreFinding,
  isRestorePending,
  isConfirmPending,
  isDeletePending,
  isUpdatePending,
  updateError,
  isDrafting,
  draftedResult,
  onDraftNote,
  isDownloadingStamped,
  onDownloadStamped,
}: FindingCardRowProps) {
  const { t } = useLocale();
  const confirmed = finding.status === 'CONFIRMED';
  const trimmedNote = revisedTechnicalNote.trim();
  const editedEvidenceIsImage =
    isEditing &&
    activeEvidence.find((item) => item.id === revisedEvidenceId)?.contentType.startsWith('image/');
  const showActions = !finding.isDeleted && isInspector && !isReportLocked;

  return (
    <Box
      onMouseEnter={() => onHoverChange(finding.id)}
      onMouseLeave={() => onHoverChange(null)}
      onFocus={() => onHoverChange(null)}
      onBlur={() => onHoverChange(null)}
      sx={(theme) => ({
        pt: index > 0 ? 2 : 0,
        borderTop: index > 0 ? `1px solid ${theme.palette.divider}` : 'none',
        ...(isEditing
          ? {
              p: 1.75,
              border: '1px solid',
              borderColor: theme.palette.primary.main,
              borderRadius: '8px',
              bgcolor: theme.palette.background.default,
            }
          : isHovered
            ? {
                bgcolor: alpha(theme.palette.primary.main, 0.03),
                borderRadius: '6px',
              }
            : {}),
        transition: 'background-color 140ms ease',
      })}
    >
      {isEditing && showActions ? (
        <Stack spacing={1.5}>
          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'primary.main' }}>
              {t('Edit defect')} ({finding.findingCode})
            </Typography>
            <Button
              size="small"
              onClick={onCancelEdit}
              sx={{ textTransform: 'none', color: 'text.secondary' }}
            >
              {t('Cancel')}
            </Button>
          </Stack>

          {finding.modelName == null && (
            <TextField
              select
              size="small"
              label={t('Evidence')}
              value={revisedEvidenceId ?? ''}
              onChange={(event) => onEvidenceChange(finding, event.target.value)}
              helperText={
                finding.boundingBox && revisedEvidenceId !== finding.evidenceId
                  ? t('Changing evidence clears the marked region.')
                  : undefined
              }
              slotProps={{
                input: { sx: { borderRadius: '8px', bgcolor: 'background.paper' } },
              }}
            >
              {activeEvidence
                .filter((item) => !item.contentType.startsWith('video/'))
                .map((item) => (
                  <MenuItem key={item.id} value={item.id}>
                    {item.fileName}
                  </MenuItem>
                ))}
            </TextField>
          )}

          <Stack direction={{ xs: 'column', sm: 'row' }} useFlexGap spacing={1.25}>
            <TextField
              size="small"
              label={t('Defect label')}
              value={revisedDefectLabel}
              onChange={(e) => onDefectLabelChange(finding.id, e.target.value)}
              slotProps={{
                htmlInput: { maxLength: 160 },
                input: { sx: { borderRadius: '8px', bgcolor: 'background.paper' } },
              }}
              sx={{ flexGrow: 1 }}
            />
            <TextField
              select
              size="small"
              label={t('Severity')}
              value={severity}
              onChange={(e) => onSeverityChange(finding.id, e.target.value as FindingSeverity)}
              slotProps={{
                input: { sx: { borderRadius: '8px', bgcolor: 'background.paper' } },
              }}
              sx={{ minWidth: 140 }}
            >
              {SEVERITIES.map((level) => (
                <MenuItem key={level} value={level}>
                  {level}
                </MenuItem>
              ))}
            </TextField>
          </Stack>

          <TextField
            size="small"
            label={t('Note')}
            multiline
            minRows={2}
            value={revisedTechnicalNote}
            onChange={(e) => onTechnicalNotesChange(finding.id, e.target.value)}
            slotProps={{
              htmlInput: { maxLength: 4000 },
              input: { sx: { borderRadius: '8px', bgcolor: 'background.paper' } },
            }}
            required
          />

          <DraftNoteAction
            finding={finding}
            canDraft={!finding.isDeleted && isInspector && !isReportLocked}
            isDrafting={isDrafting}
            result={draftedResult}
            onDraft={onDraftNote}
          />

          {editedEvidenceIsImage && onEditBoundingBox && (
            <Stack
              direction="row"
              useFlexGap
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            >
              {(() => {
                const parsed = parseBoundingBox(revisedBoundingBox);
                return parsed ? (
                  <>
                    <Chip
                      size="small"
                      color="primary"
                      variant="outlined"
                      label={`${t('Region:')} ${Math.round((parsed.xMax - parsed.xMin) * 100)}% × ${Math.round((parsed.yMax - parsed.yMin) * 100)}%`}
                      sx={{ borderRadius: '6px' }}
                    />
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<CropFreeRounded fontSize="small" />}
                      onClick={() => onEditBoundingBox(finding)}
                      sx={{ borderRadius: '8px', textTransform: 'none' }}
                    >
                      {t('Adjust box on photo')}
                    </Button>
                    {onClearBoundingBox && (
                      <Button
                        size="small"
                        color="error"
                        variant="text"
                        onClick={() => onClearBoundingBox(finding.id)}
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
                      onClick={() => onEditBoundingBox(finding)}
                      sx={{ borderRadius: '8px', textTransform: 'none' }}
                    >
                      {t('Mark region on photo')}
                    </Button>
                  </>
                );
              })()}
            </Stack>
          )}

          <Stack direction="row" useFlexGap spacing={1} sx={{ pt: 0.5 }}>
            <Button
              size="small"
              variant="contained"
              disabled={isUpdatePending}
              onClick={() => onSaveCorrection(finding)}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
            >
              {t('Save correction')}
            </Button>
            <Button
              size="small"
              variant="outlined"
              onClick={onCancelEdit}
              sx={{ borderRadius: '8px', textTransform: 'none' }}
            >
              {t('Cancel')}
            </Button>
          </Stack>

          {Boolean(updateError) && (
            <Alert severity="error" sx={{ borderRadius: '8px' }}>
              {getErrorMessage(updateError, 'The correction was not saved.')}
            </Alert>
          )}
        </Stack>
      ) : (
        <Stack spacing={1}>
          {/* Finding Primary Row */}
          <Stack
            direction="row"
            useFlexGap
            spacing={0.75}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <Chip
              size="small"
              label={finding.findingCode}
              sx={{
                height: 24,
                borderRadius: '6px',
                fontFamily: 'monospace',
                fontWeight: 700,
                bgcolor: 'action.hover',
                color: 'text.primary',
              }}
            />
            <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', color: 'text.primary' }}>
              {finding.defectLabel}
            </Typography>
            <Chip
              size="small"
              label={finding.severity}
              sx={(theme) => {
                const isHigh = finding.severity === 'CRITICAL' || finding.severity === 'HIGH';
                const isMedium = finding.severity === 'MEDIUM';
                const accent = isHigh
                  ? theme.palette.error.main
                  : isMedium
                    ? theme.palette.warning.main
                    : theme.palette.text.secondary;
                return {
                  height: 24,
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  bgcolor: isHigh || isMedium ? alpha(accent, 0.1) : theme.palette.action.hover,
                  color: accent,
                };
              }}
            />
            {!finding.isDeleted && (
              <Chip
                size="small"
                variant="outlined"
                label={confirmed ? t('Confirmed') : t('Awaiting review')}
                sx={(theme) => {
                  const tone = confirmed ? theme.palette.success.main : theme.palette.warning.main;
                  return {
                    height: 24,
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '0.75rem',
                    bgcolor: alpha(tone, 0.1),
                    color: tone,
                    borderColor: alpha(tone, 0.35),
                  };
                }}
              />
            )}
            {finding.confidence !== null && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
              >
                {`${Math.round(finding.confidence * 100)}% confidence`}
              </Typography>
            )}
            {isImage && finding.evidenceId && (
              <Tooltip title={t('Download PNG with defect box, GPS, and timestamp')}>
                <Box component="span" sx={{ ml: { sm: 'auto' }, display: 'inline-flex' }}>
                  <Button
                    size="small"
                    variant="text"
                    disabled={isDownloadingStamped}
                    startIcon={
                      isDownloadingStamped ? (
                        <CircularProgress size={12} />
                      ) : (
                        <DownloadRounded sx={{ fontSize: 15 }} />
                      )
                    }
                    onClick={() => onDownloadStamped(finding)}
                    sx={{
                      textTransform: 'none',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      minHeight: 26,
                      px: 0.75,
                      borderRadius: '6px',
                    }}
                  >
                    {t('Download image')}
                  </Button>
                </Box>
              </Tooltip>
            )}
          </Stack>

          {/* Finding Note */}
          <Typography
            variant="body2"
            sx={{
              color: trimmedNote ? 'text.primary' : 'text.secondary',
              fontStyle: trimmedNote ? 'normal' : 'italic',
              lineHeight: 1.5,
            }}
          >
            <strong>{t('Note')}:</strong> {trimmedNote || t('None')}
          </Typography>

          <DraftNoteAction
            finding={finding}
            canDraft={showActions}
            isDrafting={isDrafting}
            result={draftedResult}
            onDraft={onDraftNote}
          />

          {/* Card Footer Actions */}
          {finding.isDeleted ? (
            <Stack
              direction="row"
              useFlexGap
              spacing={1}
              sx={{
                pt: 0.75,
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
              }}
            >
              <Chip
                size="small"
                color="error"
                variant="outlined"
                label={t('Removed')}
                sx={{ borderRadius: '6px', fontWeight: 700 }}
              />
              {isInspector && !isReportLocked && onRestoreFinding && (
                <Button
                  size="small"
                  variant="outlined"
                  color="primary"
                  disabled={isRestorePending}
                  onClick={() => onRestoreFinding(finding.id)}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                >
                  {t('Restore Finding')}
                </Button>
              )}
            </Stack>
          ) : !confirmed && showActions ? (
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              useFlexGap
              spacing={1}
              sx={{
                pt: 1,
                borderTop: '1px solid',
                borderColor: 'divider',
                alignItems: { sm: 'center' },
                justifyContent: 'space-between',
              }}
            >
              <TextField
                select
                size="small"
                label={t('Severity')}
                value={severity}
                onChange={(e) => onSeverityChange(finding.id, e.target.value as FindingSeverity)}
                slotProps={{
                  input: { sx: { borderRadius: '8px', fontSize: '0.875rem' } },
                }}
                sx={{ width: { xs: '100%', sm: 130 } }}
              >
                {SEVERITIES.map((level) => (
                  <MenuItem key={level} value={level}>
                    {level}
                  </MenuItem>
                ))}
              </TextField>

              <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Button
                  size="small"
                  variant="contained"
                  disabled={isConfirmPending}
                  onClick={() => onConfirmFinding(finding)}
                  sx={{
                    borderRadius: '8px',
                    textTransform: 'none',
                    fontWeight: 600,
                    px: 2,
                  }}
                >
                  {t('Confirm')}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => onStartEdit(finding)}
                  sx={{
                    borderRadius: '8px',
                    textTransform: 'none',
                    color: 'text.secondary',
                    borderColor: 'divider',
                  }}
                >
                  {t('Edit')}
                </Button>
                <Button
                  size="small"
                  color="error"
                  disabled={isDeletePending}
                  onClick={() => onDeleteFinding(finding.id)}
                  sx={{ borderRadius: '8px', textTransform: 'none' }}
                >
                  {t('Remove')}
                </Button>
              </Stack>
            </Stack>
          ) : confirmed && showActions ? (
            <Stack direction="row" useFlexGap spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
              <Button
                size="small"
                variant="text"
                onClick={() => onStartEdit(finding)}
                sx={{ textTransform: 'none', borderRadius: '8px' }}
              >
                {t('Edit')}
              </Button>
              <Button
                size="small"
                color="error"
                disabled={isDeletePending}
                onClick={() => onDeleteFinding(finding.id)}
                sx={{ textTransform: 'none', borderRadius: '8px' }}
              >
                {t('Remove')}
              </Button>
            </Stack>
          ) : null}
        </Stack>
      )}
    </Box>
  );
}

/**
 * The single knowledge affordance left on a finding row: one outlined button that asks the
 * Backend AI to write the technical note. Citations stay collapsed until clicked.
 */
function DraftNoteAction({
  finding,
  canDraft,
  isDrafting,
  result,
  onDraft,
}: {
  finding: Finding;
  canDraft: boolean;
  isDrafting: boolean;
  result: DraftFindingNoteResult | undefined;
  onDraft: ((finding: Finding) => void) | undefined;
}) {
  const { t } = useLocale();
  const [referencesOpen, setReferencesOpen] = useState(false);
  const citationCount =
    (result?.citedCases?.length ?? 0) + (result?.citedGuidelines?.length ?? 0);

  if (finding.status === 'CONFIRMED' || (!canDraft && citationCount === 0)) return null;

  return (
    <Box>
      <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {canDraft && onDraft && (
          <Button
            size="small"
            variant="outlined"
            disabled={isDrafting}
            onClick={() => onDraft(finding)}
            sx={{
              minHeight: 28,
              borderRadius: '8px',
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.8125rem',
            }}
          >
            {isDrafting ? (
              <Stack direction="row" useFlexGap spacing={0.75} sx={{ alignItems: 'center' }}>
                <CircularProgress size={14} />
                <span>{t('Drafting note…')}</span>
              </Stack>
            ) : (
              t('Draft note with AI')
            )}
          </Button>
        )}
        {citationCount > 0 && (
          <Button
            size="small"
            variant="text"
            aria-expanded={referencesOpen}
            onClick={() => setReferencesOpen((value) => !value)}
            sx={{
              minHeight: 28,
              textTransform: 'none',
              fontSize: '0.75rem',
              color: 'text.secondary',
            }}
          >
            {t('References')} ({citationCount})
          </Button>
        )}
      </Stack>
      {citationCount > 0 && referencesOpen && (
        <Stack
          direction="row"
          useFlexGap
          spacing={0.5}
          sx={{ mt: 0.75, alignItems: 'center', flexWrap: 'wrap' }}
        >
          {result?.citedCases?.map((item) => (
            <Chip
              key={`case-${item.id}`}
              size="small"
              variant="outlined"
              label={`${item.defectLabel} · ${Math.round(item.similarity * 100)}% match`}
              sx={{
                height: 24,
                borderRadius: '6px',
                fontSize: '0.75rem',
                '& .MuiChip-label': { px: 0.75 },
              }}
            />
          ))}
          {result?.citedGuidelines?.map((item) => (
            <Chip
              key={`guideline-${item.id}`}
              size="small"
              variant="outlined"
              label={`${item.standardCode} · ${Math.round(item.similarity * 100)}% match`}
              sx={{
                height: 24,
                borderRadius: '6px',
                fontSize: '0.75rem',
                '& .MuiChip-label': { px: 0.75 },
              }}
            />
          ))}
        </Stack>
      )}
    </Box>
  );
}
