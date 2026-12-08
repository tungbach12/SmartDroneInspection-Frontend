import { Box, ButtonBase, Checkbox, Chip, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import MovieOutlined from '@mui/icons-material/MovieOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { EvidenceItem } from '../api/inspectionApi';
import type { EvidenceCategoryGroup } from '../utils/evidenceCategory';
import { formatBytes, formatCompactMediaType, formatMmSs } from '../utils/evidenceFormatting';

interface EvidenceCaptureListProps {
  groupedItems: EvidenceCategoryGroup<EvidenceItem>[];
  selectedEvidenceId: string | null;
  selectedBatchIds: string[];
  canEditEvidence: boolean;
  onSelectEvidence: (item: EvidenceItem) => void;
  onToggleBatchItem: (itemId: string, checked: boolean) => void;
}

/** Left-column category-grouped capture selector for the Step 5 Evidence ledger. */
export function EvidenceCaptureList({
  groupedItems,
  selectedEvidenceId,
  selectedBatchIds,
  canEditEvidence,
  onSelectEvidence,
  onToggleBatchItem,
}: EvidenceCaptureListProps) {
  const { t } = useLocale();

  return (
    <Box
      sx={(theme) => ({
        minWidth: 0,
        borderRight: { md: `1px solid ${theme.palette.divider}` },
        borderBottom: { xs: `1px solid ${theme.palette.divider}`, md: 'none' },
        maxHeight: { md: 640 },
        overflowY: { md: 'auto' },
      })}
    >
      {groupedItems.map((catGroup) => (
        <Box key={catGroup.key}>
          <Box
            sx={{
              px: 1.75,
              py: 0.75,
              bgcolor: 'background.default',
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                color: 'text.secondary',
                letterSpacing: 0.2,
              }}
            >
              {`${catGroup.label} (${catGroup.items.length})`}
            </Typography>
          </Box>
          {catGroup.items.map((item) => {
            const isSelected = item.id === selectedEvidenceId;
            const isChecked = selectedBatchIds.includes(item.id);
            return (
              <Box
                key={item.id}
                sx={(theme) => ({
                  display: 'flex',
                  alignItems: 'center',
                  minWidth: 0,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  bgcolor: isSelected
                    ? alpha(theme.palette.primary.main, 0.08)
                    : 'background.paper',
                  transition: 'background-color 140ms ease',
                  '&:hover': {
                    bgcolor: isSelected
                      ? alpha(theme.palette.primary.main, 0.12)
                      : theme.palette.action.hover,
                  },
                })}
              >
                {canEditEvidence && !item.isDeleted && (
                  <Box sx={{ pl: 1, display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                    <Checkbox
                      size="small"
                      checked={isChecked}
                      slotProps={{
                        input: { 'aria-label': `${t('Select')} ${item.fileName}` },
                      }}
                      onChange={(e) => onToggleBatchItem(item.id, e.target.checked)}
                    />
                  </Box>
                )}
                <ButtonBase
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectEvidence(item)}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    justifyContent: 'flex-start',
                    textAlign: 'left',
                    px: canEditEvidence && !item.isDeleted ? 1 : 1.75,
                    pr: 1.5,
                    py: 1.125,
                    minHeight: 48,
                  }}
                >
                  <Box sx={{ minWidth: 0, width: '100%' }}>
                    <Stack
                      direction="row"
                      useFlexGap
                      spacing={0.75}
                      sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}
                    >
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: isSelected ? 700 : 600,
                          color: isSelected ? 'primary.main' : 'text.primary',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          wordBreak: 'break-word',
                          lineHeight: 1.35,
                        }}
                        title={item.fileName}
                      >
                        {item.fileName}
                      </Typography>
                      {item.isDeleted && (
                        <Chip
                          size="small"
                          color="error"
                          variant="outlined"
                          label={t('Deleted')}
                          sx={{ height: 22, borderRadius: '6px', fontSize: '0.75rem', flexShrink: 0 }}
                        />
                      )}
                      {!item.isDeleted &&
                        (item.processingStatus === 'PENDING' ||
                          item.processingStatus === 'PROCESSING') && (
                          <Chip
                            size="small"
                            color="info"
                            variant="outlined"
                            label={t('Processing')}
                            sx={{ height: 22, borderRadius: '6px', fontSize: '0.75rem', flexShrink: 0 }}
                          />
                        )}
                      {!item.isDeleted && item.processingStatus === 'FAILED' && (
                        <Chip
                          size="small"
                          color="error"
                          variant="outlined"
                          label={t('Failed')}
                          sx={{ height: 22, borderRadius: '6px', fontSize: '0.75rem', flexShrink: 0 }}
                        />
                      )}
                      {item.sourceVideoEvidenceId && (
                        <Chip
                          size="small"
                          icon={<MovieOutlined sx={{ fontSize: 13 }} />}
                          label={formatMmSs(item.sourceTimestampSeconds)}
                          color="secondary"
                          variant="outlined"
                          sx={{ height: 22, borderRadius: '6px', fontSize: '0.75rem', flexShrink: 0 }}
                        />
                      )}
                    </Stack>
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}
                    >
                      {formatCompactMediaType(item.contentType)} · {formatBytes(item.sizeBytes)}
                    </Typography>
                  </Box>
                </ButtonBase>
              </Box>
            );
          })}
        </Box>
      ))}
    </Box>
  );
}
