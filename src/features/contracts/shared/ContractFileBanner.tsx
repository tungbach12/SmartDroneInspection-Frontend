import { useState, type ReactNode } from 'react';
import { Box, Button, Divider, Stack, Typography } from '@mui/material';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ServiceRequest } from '../api/contractApi';
import { useDownloadSignedContract } from '../hooks/useContracts';
import { extractContractErrorText } from './contractStage';
import { LegalBasisDialog } from './LegalBasisDialog';
import { ReceiptPreviewDialog } from './ReceiptPreviewDialog';

interface ContractFileBannerProps {
  request: ServiceRequest;
  onError: (message: string) => void;
  embedded?: boolean;
  actions?: ReactNode;
}

export function ContractFileBanner({
  request,
  onError,
  embedded = false,
  actions,
}: ContractFileBannerProps) {
  const { t } = useLocale();
  const download = useDownloadSignedContract();
  const [downloading, setDownloading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);

  const fileName = request.contractFileName;
  if (!fileName) return null;

  const downloadContract = async () => {
    setDownloading(true);
    try {
      const blob = await download.mutateAsync(request.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to download contract.'));
    } finally {
      setDownloading(false);
    }
  };

  const scanRow = (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.5}
      sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
    >
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', minWidth: 0, flex: '1 1 240px' }}>
        <CheckCircleOutlineRoundedIcon fontSize="small" color="success" sx={{ mt: 0.2, flexShrink: 0 }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.dark' }}>
            {t('Signed scan recorded')}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.25, overflowWrap: 'anywhere' }}
          >
            {fileName}
          </Typography>
        </Box>
      </Stack>

      <Stack
        direction="row"
        useFlexGap
        spacing={1}
        sx={{ flexWrap: 'wrap', flexShrink: 0, alignItems: 'center' }}
      >
        <Button
          variant="outlined"
          color="primary"
          size="small"
          startIcon={<VisibilityOutlinedIcon fontSize="small" />}
          onClick={() => setPreviewOpen(true)}
          sx={{ borderRadius: '8px', fontWeight: 600, textTransform: 'none' }}
        >
          {t('View')}
        </Button>
        <LoadingButton
          variant="outlined"
          color="inherit"
          size="small"
          aria-label={t('Download signed contract')}
          startIcon={<FileDownloadOutlinedIcon fontSize="small" />}
          loading={downloading}
          onClick={() => void downloadContract()}
          sx={{
            borderRadius: '8px',
            fontWeight: 600,
            textTransform: 'none',
            borderColor: 'divider',
            color: 'text.secondary',
          }}
        >
          {t('Download')}
        </LoadingButton>
        {actions}
      </Stack>
    </Stack>
  );

  const previewDialog = (
    <ReceiptPreviewDialog
      open={previewOpen}
      title={t('Signed contract scan')}
      fileName={fileName}
      fetchBlob={() => download.mutateAsync(request.id)}
      loadingText={t('Loading preview…')}
      errorText="Unable to load signed contract preview."
      onClose={() => setPreviewOpen(false)}
    />
  );

  if (embedded) {
    return (
      <>
        {scanRow}
        {previewDialog}
      </>
    );
  }

  return (
    <Box
      sx={{
        borderRadius: '10px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        overflow: 'hidden',
      }}
    >
      <Stack
        direction="row"
        sx={{
          px: { xs: 2, sm: 2.5 },
          py: 1.75,
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          {t('Paper contract')}
        </Typography>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          startIcon={<InfoOutlinedIcon fontSize="small" />}
          onClick={() => setLegalOpen(true)}
          sx={{
            textTransform: 'none',
            fontSize: '0.75rem',
            fontWeight: 600,
            borderRadius: '8px',
            borderColor: 'divider',
            color: 'text.secondary',
          }}
        >
          {t('Legal basis & terms')}
        </Button>
      </Stack>

      <Divider />

      <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2 }}>{scanRow}</Box>

      <LegalBasisDialog open={legalOpen} onClose={() => setLegalOpen(false)} />
      {previewDialog}
    </Box>
  );
}
