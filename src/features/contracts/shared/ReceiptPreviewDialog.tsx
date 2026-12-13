import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { InlinePdfViewer } from '@/shared/ui/InlinePdfViewer';
import { extractContractErrorText } from './contractStage';

interface ReceiptPreviewDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly fileName: string;
  readonly fetchBlob: () => Promise<Blob>;
  readonly loadingText?: string;
  readonly errorText?: string;
  readonly onClose: () => void;
}

export function ReceiptPreviewDialog({
  open,
  title,
  fileName,
  fetchBlob,
  loadingText,
  errorText,
  onClose,
}: ReceiptPreviewDialogProps) {
  const { t } = useLocale();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setBlob(null);
      setError(null);
      setObjectUrl(null);
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);
    fetchBlob()
      .then((loaded) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(loaded);
        setBlob(loaded);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(extractContractErrorText(err, errorText ?? 'Unable to load receipt preview.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
    // fetchBlob identity can vary by parent callback; open/fileName define preview lifecycle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fileName]);

  const isPdf =
    blob?.type === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf');
  const isImage =
    blob?.type.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(fileName);

  const handleDownloadFromBlob = () => {
    if (!objectUrl) return;
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontFamily: 'monospace', display: 'block', overflowWrap: 'anywhere' }}
          >
            {fileName}
          </Typography>
        </Box>
        <IconButton size="small" aria-label={t('Close')} onClick={onClose}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 2, minHeight: 360, bgcolor: 'background.default' }}>
        {loading && (
          <Stack sx={{ py: 10, alignItems: 'center', justifyContent: 'center' }} spacing={1.5}>
            <CircularProgress size={28} />
            <Typography variant="body2" color="text.secondary">
              {loadingText ?? t('Loading receipt…')}
            </Typography>
          </Stack>
        )}
        {!loading && error && <Alert severity="error">{error}</Alert>}
        {!loading && !error && objectUrl && isPdf && (
          <InlinePdfViewer
            src={objectUrl}
            blob={blob}
            title={fileName}
            height={520}
          />
        )}
        {!loading && !error && objectUrl && !isPdf && isImage && (
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>
            <Box
              component="img"
              alt={fileName}
              src={objectUrl}
              sx={{
                maxWidth: '100%',
                maxHeight: 520,
                objectFit: 'contain',
                borderRadius: '8px',
                border: '1px solid',
                borderColor: 'divider',
              }}
            />
          </Box>
        )}
        {!loading && !error && objectUrl && !isPdf && !isImage && (
          <Alert severity="info">
            {t('Preview is unavailable for this file type. Use Download to open it locally.')}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        {objectUrl && (
          <Button
            variant="outlined"
            startIcon={<FileDownloadOutlinedIcon />}
            onClick={handleDownloadFromBlob}
            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
          >
            {t('Download')}
          </Button>
        )}
        <Button
          variant="contained"
          onClick={onClose}
          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, boxShadow: 'none' }}
        >
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
