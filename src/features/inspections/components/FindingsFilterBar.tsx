import {
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Chip,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { FindingSeverity } from '../api/inspectionApi';
import { BatchProgressButton } from './BatchProgressButton';
import { CategoryScopeBar, type CategoryScopeOption } from './CategoryScopeBar';

const SEVERITIES: FindingSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export type FindingsStatusFilter = 'ACTIVE' | 'PENDING' | 'CONFIRMED' | 'REMOVED' | 'ALL';

export interface FindingsFilterBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  categoryFilter: string;
  onCategoryChange: (key: string) => void;
  categoryScopeOptions: CategoryScopeOption[];
  statusFilter: FindingsStatusFilter;
  onStatusChange: (status: FindingsStatusFilter) => void;
  activeCount: number;
  pendingCount: number;
  confirmedCount: number;
  removedCount: number;
  totalMatchingCaptures: number;
  totalMatchingFindings: number;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  advancedFilterCount: number;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  severityFilter: string;
  onSeverityChange: (sev: string) => void;
  sourceFilter: 'ALL' | 'AI' | 'MANUAL';
  onSourceChange: (src: 'ALL' | 'AI' | 'MANUAL') => void;
  onlyWithDefects: boolean;
  onOnlyWithDefectsChange: (val: boolean) => void;
  isInspector: boolean;
  analysisUnlocked: boolean;
  isAnalysisPending: boolean;
  isAnyDrafting: boolean;
  isBatchDrafting: boolean;
  draftDoneCount: number | null;
  draftCompleted: number;
  draftTotal: number;
  draftButtonLabel: string;
  onDraftAll: () => void;
  analyzeDoneCount: number | null;
  analyzingBatchCompleted: number;
  analyzingBatchTotal: number;
  hasAnalyzeBatchIds: boolean;
  analysableCount: number;
  analyzeButtonLabel: string;
  onAnalyzeAll: () => void;
}

/** Streamlined filter and batch-analysis bar for the Step 6 Findings workspace. */
export function FindingsFilterBar(props: FindingsFilterBarProps) {
  const { t } = useLocale();

  const statusTabs: Array<{ key: FindingsStatusFilter; label: string; count?: number }> = [
    { key: 'ACTIVE', label: t('All active'), count: props.activeCount },
    { key: 'PENDING', label: t('Unconfirmed'), count: props.pendingCount },
    { key: 'CONFIRMED', label: t('Confirmed'), count: props.confirmedCount },
    ...(props.removedCount > 0 || props.statusFilter === 'REMOVED'
      ? [{ key: 'REMOVED' as const, label: t('Removed'), count: props.removedCount }]
      : [{ key: 'REMOVED' as const, label: t('Removed') }]),
  ];

  return (
    <Paper
      variant="outlined"
      className="trace-filter-panel"
      sx={{
        borderRadius: '10px',
        bgcolor: 'background.paper',
        borderColor: 'divider',
        boxShadow: 'none',
        overflow: 'hidden',
      }}
    >
      {props.categoryScopeOptions.length > 0 && (
        <Box
          sx={{
            px: { xs: 1.5, sm: 2 },
            py: 1.25,
            borderBottom: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.default',
          }}
        >
          <CategoryScopeBar
            value={props.categoryFilter}
            onChange={props.onCategoryChange}
            options={props.categoryScopeOptions}
            ariaLabel={t('Inspection items')}
          />
        </Box>
      )}

      <Stack spacing={1.25} sx={{ p: { xs: 1.5, sm: 2 } }}>
        {/* Search + Batch AI Actions */}
        <Stack
          direction={{ xs: 'column', lg: 'row' }}
          useFlexGap
          spacing={1.25}
          sx={{ alignItems: { lg: 'center' }, justifyContent: 'space-between' }}
        >
          <TextField
            size="small"
            fullWidth
            placeholder={t('Search captures & findings')}
            value={props.searchQuery}
            onChange={(e) => props.onSearchChange(e.target.value)}
            slotProps={{
              htmlInput: { 'aria-label': t('Search captures & findings') },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded sx={{ fontSize: 19, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
                sx: { borderRadius: '8px' },
              },
            }}
            sx={{ flex: 1, minWidth: 0 }}
          />

          {props.isInspector && props.analysisUnlocked && (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'auto auto' },
                gap: 1,
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <BatchProgressButton
                kind="draft"
                variant="outlined"
                busy={props.isBatchDrafting}
                done={props.draftDoneCount !== null}
                completed={props.draftCompleted}
                total={props.draftTotal}
                disabled={
                  props.isAnalysisPending ||
                  props.isAnyDrafting ||
                  props.draftDoneCount !== null ||
                  props.activeCount === 0
                }
                label={props.draftButtonLabel}
                onClick={props.onDraftAll}
              />
              <BatchProgressButton
                kind="analyze"
                variant="contained"
                busy={props.isAnalysisPending}
                done={props.analyzeDoneCount !== null}
                completed={props.hasAnalyzeBatchIds ? props.analyzingBatchCompleted : 0}
                total={props.hasAnalyzeBatchIds ? props.analyzingBatchTotal : 1}
                disabled={
                  props.isAnalysisPending ||
                  props.isAnyDrafting ||
                  props.analyzeDoneCount !== null ||
                  props.analysableCount === 0
                }
                label={props.analyzeButtonLabel}
                onClick={props.onAnalyzeAll}
              />
            </Box>
          )}
        </Stack>

        {/* Joined Status Segmented Control + Secondary Filters + Inline Count */}
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          <Box
            role="group"
            aria-label={t('Finding status')}
            sx={{
              display: { xs: 'grid', sm: 'inline-flex' },
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              width: { xs: '100%', sm: 'auto' },
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '8px',
              overflow: 'hidden',
              bgcolor: 'background.paper',
            }}
          >
            {statusTabs.map((tab, idx) => {
              const selected = props.statusFilter === tab.key;
              const toneKey =
                tab.key === 'PENDING'
                  ? 'warning'
                  : tab.key === 'CONFIRMED'
                    ? 'success'
                    : tab.key === 'REMOVED'
                      ? 'error'
                      : 'primary';
              return (
                <ButtonBase
                  key={tab.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => props.onStatusChange(tab.key)}
                  sx={(theme) => {
                    const tone = theme.palette[toneKey].main;
                    return {
                      px: 1.25,
                      py: 0.625,
                      minHeight: 34,
                      justifyContent: 'center',
                      borderLeft: {
                        xs: idx % 2 === 1 ? `1px solid ${theme.palette.divider}` : 'none',
                        sm: idx > 0 ? `1px solid ${theme.palette.divider}` : 'none',
                      },
                      borderTop: {
                        xs: idx >= 2 ? `1px solid ${theme.palette.divider}` : 'none',
                        sm: 'none',
                      },
                      bgcolor: selected ? alpha(tone, 0.1) : 'transparent',
                      color: selected ? tone : theme.palette.text.secondary,
                      display: 'inline-flex',
                      alignItems: 'center',
                      transition: 'background-color 140ms ease, color 140ms ease',
                      '&:hover': {
                        bgcolor: selected ? alpha(tone, 0.14) : theme.palette.action.hover,
                        color: selected ? tone : theme.palette.text.primary,
                      },
                    };
                  }}
                >
                  <Typography
                    component="span"
                    variant="body2"
                    sx={{
                      fontSize: '0.8125rem',
                      fontWeight: selected ? 700 : 500,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'inherit',
                    }}
                  >
                    {tab.count !== undefined ? `${tab.label} (${tab.count})` : tab.label}
                  </Typography>
                </ButtonBase>
              );
            })}
          </Box>

          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <Button
              size="small"
              variant={props.filtersOpen || props.advancedFilterCount > 0 ? 'outlined' : 'text'}
              startIcon={<TuneRounded sx={{ fontSize: 16 }} />}
              aria-expanded={props.filtersOpen}
              onClick={props.onToggleFilters}
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                minHeight: 32,
                color: props.filtersOpen || props.advancedFilterCount > 0 ? 'primary.main' : 'text.secondary',
                fontWeight: 600,
              }}
            >
              {props.filtersOpen ? t('Hide filters') : t('More filters')}
              {props.advancedFilterCount > 0 ? ` · ${props.advancedFilterCount}` : ''}
            </Button>

            {props.hasActiveFilters && (
              <Button
                size="small"
                startIcon={<RestartAltRounded />}
                onClick={props.onResetFilters}
                sx={{ borderRadius: '8px', textTransform: 'none', color: 'text.secondary', minHeight: 32 }}
              >
                {t('Clear filters')}
              </Button>
            )}
          </Stack>

          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ alignItems: 'center', ml: 'auto', flexShrink: 0 }}
          >
            {props.statusFilter === 'REMOVED' && (
              <Chip
                size="small"
                color="error"
                variant="outlined"
                label={t('Viewing Removed Findings')}
                sx={{ fontWeight: 600, borderRadius: '6px' }}
              />
            )}
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
            >
              {props.totalMatchingCaptures} {t('captures')} · {props.totalMatchingFindings}{' '}
              {t('findings')}
            </Typography>
          </Stack>
        </Stack>

        {props.filtersOpen && (
          <Box
            className="trace-advanced-filters"
            sx={{
              pt: 1.25,
              borderTop: '1px solid',
              borderColor: 'divider',
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
              gap: 1.25,
              alignItems: 'center',
            }}
          >
            <TextField
              select
              size="small"
              label={t('Severity')}
              value={props.severityFilter}
              onChange={(e) => props.onSeverityChange(e.target.value)}
            >
              <MenuItem value="ALL">{t('All Severities')}</MenuItem>
              {SEVERITIES.map((sev) => (
                <MenuItem key={sev} value={sev}>
                  {sev}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label={t('Detection source')}
              value={props.sourceFilter}
              onChange={(e) => props.onSourceChange(e.target.value as 'ALL' | 'AI' | 'MANUAL')}
            >
              <MenuItem value="ALL">{t('All Sources')}</MenuItem>
              <MenuItem value="AI">{t('AI Detection')}</MenuItem>
              <MenuItem value="MANUAL">{t('Manual Entry')}</MenuItem>
            </TextField>
            <FormControlLabel
              sx={{ ml: 0, minHeight: 40 }}
              control={
                <Checkbox
                  size="small"
                  checked={props.onlyWithDefects}
                  onChange={(e) => props.onOnlyWithDefectsChange(e.target.checked)}
                />
              }
              label={t('Only photos with defects')}
            />
          </Box>
        )}
      </Stack>
    </Paper>
  );
}
