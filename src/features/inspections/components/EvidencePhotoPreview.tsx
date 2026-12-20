import { useState, type ComponentProps } from 'react';
import { ButtonBase, Dialog, DialogTitle, IconButton, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { AuthenticatedImage } from '@/shared/ui/AuthenticatedImage';
import { inspectionApi } from '../api/inspectionApi';

type EvidencePhotoPreviewProps = Pick<ComponentProps<typeof AuthenticatedImage>, 'alt' | 'maxHeight' | 'sx'> & {
  inspectionId: string;
  evidenceId: string;
};

export function EvidencePhotoPreview({
  inspectionId,
  evidenceId,
  alt,
  maxHeight = 420,
  sx = {},
}: EvidencePhotoPreviewProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <>
      <ButtonBase
        aria-label={`${t('Zoom in')} ${alt}`}
        onClick={() => setOpen(true)}
        sx={{ maxWidth: '100%', width: sx.width === '100%' ? '100%' : 'auto', height: sx.height === '100%' ? '100%' : 'auto', cursor: 'zoom-in' }}
      >
        <AuthenticatedImage
          key={evidenceId}
          src={inspectionApi.evidenceContentUrl(inspectionId, evidenceId, 'thumb')}
          alt={alt}
          maxHeight={maxHeight}
          sx={sx}
        />
      </ButtonBase>
      {open && (
        <Dialog open onClose={() => setOpen(false)} maxWidth="xl" aria-label={alt}>
          <DialogTitle
            component="div"
            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
          >
            <Typography noWrap>{alt}</Typography>
            <IconButton aria-label={t('Close')} onClick={() => setOpen(false)}>
              <CloseRounded />
            </IconButton>
          </DialogTitle>
          <AuthenticatedImage
            key={evidenceId}
            src={inspectionApi.evidenceContentUrl(inspectionId, evidenceId)}
            alt={alt}
            maxHeight="78dvh"
            sx={{ borderRadius: 0, maxWidth: '100%', mx: 'auto' }}
          />
        </Dialog>
      )}
    </>
  );
}
