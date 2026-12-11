import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { MultiAssetCheckpointGroup } from './contractStage';

interface CheckpointsOverviewDialogProps {
  open: boolean;
  onClose: () => void;
  items: string[];
  source: 'REQUEST' | 'ASSET_SUGGESTED';
  assetGroups?: MultiAssetCheckpointGroup[] | undefined;
  groupSource?: 'QUOTED_PER_ASSET' | 'ASSET_PROFILES' | 'REQUEST' | undefined;
}

/**
 * Clean numbered checklist modal so long structural checkpoint descriptions remain readable without
 * bloating the compact 4-column request Overview card. Groups checkpoints by building on
 * multi-asset requests so Managers and Customers can see which items belong to each asset.
 */
export function CheckpointsOverviewDialog({
  open,
  onClose,
  items,
  source,
  assetGroups,
  groupSource,
}: CheckpointsOverviewDialogProps) {
  const { locale, t } = useLocale();
  const hasAssetGroups = Boolean(assetGroups && assetGroups.length > 1);
  const groupedTotal = hasAssetGroups
    ? (assetGroups ?? []).reduce((sum, group) => sum + group.items.length, 0)
    : items.length;
  const sourceChipLabel = hasAssetGroups
    ? groupSource === 'QUOTED_PER_ASSET'
      ? t('Quoted per building')
      : t('By building')
    : source === 'REQUEST'
      ? t('Configured for this request')
      : t('Asset suggested');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="checkpoints-overview-dialog-title"
      slotProps={{
        paper: {
          sx: {
            borderRadius: '10px',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
          },
        },
      }}
    >
      <DialogTitle
        id="checkpoints-overview-dialog-title"
        sx={{
          px: { xs: 2, sm: 3 },
          py: 1.75,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {t('Inspection Checkpoints')}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={groupedTotal}
                sx={{ borderRadius: '6px', fontWeight: 700 }}
              />
              <Chip
                size="small"
                color={hasAssetGroups || source === 'REQUEST' ? 'primary' : 'default'}
                variant="outlined"
                label={sourceChipLabel}
                sx={{ borderRadius: '6px', fontWeight: 600 }}
              />
            </Stack>
          </Box>
          <IconButton aria-label={t('Close')} onClick={onClose} size="small">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: 2, bgcolor: 'background.paper' }}>
        {hasAssetGroups ? (
          <Stack spacing={1.5}>
            {(assetGroups ?? []).map((group) => {
              const title = group.assetCode
                ? `${group.assetCode} · ${group.assetName ?? ''}`.trim().replace(/·\s*$/, '')
                : (group.assetName ?? group.assetId);
              const countText =
                group.items.length === 1
                  ? `1 ${t('checkpoint')}`
                  : `${group.items.length} ${t('checkpoints')}`;
              return (
                <Box
                  key={group.assetId}
                  component="section"
                  aria-label={title}
                  sx={{
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '8px',
                    overflow: 'hidden',
                  }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{
                      px: 1.75,
                      py: 1,
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      bgcolor: 'action.hover',
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 0 }}>
                      {title}
                    </Typography>
                    <Chip
                      size="small"
                      variant="outlined"
                      label={countText}
                      sx={{
                        borderRadius: '6px',
                        fontWeight: 650,
                        fontVariantNumeric: 'tabular-nums',
                        flexShrink: 0,
                        bgcolor: 'background.paper',
                      }}
                    />
                  </Stack>
                  {group.items.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ px: 1.75, py: 1.25 }}>
                      {locale === 'vi'
                        ? 'Chưa cấu hình hạng mục cho công trình này.'
                        : 'No checkpoints configured for this building yet.'}
                    </Typography>
                  ) : (
                    group.items.map((item, index) => (
                      <Stack
                        key={`${group.assetId}-${item.label}-${index}`}
                        direction="row"
                        spacing={1.25}
                        sx={{
                          px: 1.75,
                          py: 1.15,
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderBottom: index === group.items.length - 1 ? 0 : '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', minWidth: 0, flex: 1 }}>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', minWidth: 22 }}
                          >
                            {index + 1}.
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                            {item.label}
                          </Typography>
                        </Stack>
                        {item.unitDetail && (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={item.unitDetail}
                            sx={{
                              borderRadius: '6px',
                              fontWeight: 600,
                              fontVariantNumeric: 'tabular-nums',
                              flexShrink: 0,
                              color: 'text.secondary',
                              borderColor: 'divider',
                            }}
                          />
                        )}
                      </Stack>
                    ))
                  )}
                </Box>
              );
            })}
          </Stack>
        ) : items.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t('No checkpoints configured for this request.')}
          </Typography>
        ) : (
          <Box
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '8px',
              overflow: 'hidden',
            }}
          >
            {items.map((item, index) => (
              <Stack
                key={`${item}-${index}`}
                direction="row"
                spacing={1.5}
                sx={{
                  px: 1.75,
                  py: 1.25,
                  alignItems: 'flex-start',
                  borderBottom: index === items.length - 1 ? 0 : '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', minWidth: 22 }}
                >
                  {index + 1}.
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                  {item}
                </Typography>
              </Stack>
            ))}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: { xs: 2, sm: 3 }, py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button onClick={onClose} sx={{ textTransform: 'none', fontWeight: 600 }}>
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
