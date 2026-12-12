import { useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ServiceRequest } from '../../api/contractApi';
import { useUploadSignedContract } from '../../hooks/useContracts';
import { extractContractErrorText, resolveCurrentQuote } from '../../shared/contractStage';
import { ContractDepositCard } from '../../shared/ContractDepositCard';
import { ContractFileBanner } from '../../shared/ContractFileBanner';
import { LegalBasisDialog } from '../../shared/LegalBasisDialog';
import { QuoteTermsSummary } from '../../shared/QuoteTermsSummary';

import { ManagerContractDraft } from './ManagerContractDraft';

interface ManagerContractUploadStepProps {
  request: ServiceRequest;
  onChanged: () => void;
  onError: (message: string) => void;
}

export function ManagerContractUploadStep({
  request,
  onChanged,
  onError,
}: ManagerContractUploadStepProps) {
  const { t } = useLocale();
  const upload = useUploadSignedContract(request.id);
  const [file, setFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const currentQuote = resolveCurrentQuote(request);
  const hasDispatchedOccurrence = (request.occurrences ?? []).some(
    (occ) => Boolean(occ.inspectionId) || occ.status === 'ASSIGNED',
  );
  const canReplaceContract = request.status === 'CONTRACT_SIGNED' && !hasDispatchedOccurrence;

  const submit = async () => {
    if (!file) {
      onError(t('Choose the signed contract scan (PDF, JPEG, or PNG).'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onError(t('The signed contract scan must be 10 MB or smaller.'));
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      onError(t('Choose a PDF, JPEG, or PNG signed contract scan.'));
      return;
    }
    try {
      await upload.mutateAsync(file);
      setFile(null);
      setReplacing(false);
      onChanged();
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to upload contract.'));
    }
  };

  if (request.contractFileName) {
    return (
      <Stack spacing={2}>
        <ManagerContractDraft key={request.id} requestId={request.id} locked={!canReplaceContract} />
        <ContractFileBanner request={request} onError={onError} />
        {canReplaceContract && (
          <Box
            sx={{
              p: 2,
              borderRadius: '10px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Stack spacing={1.5}>
              <Stack
                direction="row"
                sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
              >
                <Typography variant="body2" color="text.secondary">
                  {t('Replace the signed contract scan before any occurrence is dispatched.')}
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<CloudUploadOutlinedIcon fontSize="small" />}
                  onClick={() => {
                    setReplacing((prev) => !prev);
                    setFile(null);
                  }}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                >
                  {replacing ? t('Cancel replace') : t('Replace signed scan')}
                </Button>
              </Stack>

              {replacing && (
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  sx={{ alignItems: { sm: 'center' } }}
                >
                  <Button
                    component="label"
                    variant="outlined"
                    startIcon={<CloudUploadOutlinedIcon />}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {file?.name ?? t('Choose replacement scan')}
                    <input
                      hidden
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                  </Button>
                  <LoadingButton
                    variant="contained"
                    color="primary"
                    loading={upload.isPending}
                    disabled={!file}
                    onClick={() => void submit()}
                    sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none', boxShadow: 'none' }}
                  >
                    {t('Upload replacement scan')}
                  </LoadingButton>
                </Stack>
              )}
            </Stack>
          </Box>
        )}
        <ContractDepositCard
          request={request}
          role="MANAGER"
          onChanged={onChanged}
          onError={onError}
        />
      </Stack>
    );
  }

  return (
    <Box
      sx={{
        p: 2.5,
        borderRadius: '10px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Stack spacing={2}>
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
              {t('Paper contract')}
            </Typography>
          </Stack>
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
              borderRadius: '6px',
              borderColor: 'divider',
              color: 'text.secondary',
            }}
          >
            {t('Legal basis & terms')}
          </Button>
        </Stack>

        {currentQuote && <QuoteTermsSummary request={request} quote={currentQuote} />}
        <ManagerContractDraft key={request.id} requestId={request.id} locked={hasDispatchedOccurrence} />

        <Box
          sx={{
            p: 2,
            borderRadius: '8px',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.default',
          }}
        >
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              {t('Upload the scan after both parties sign offline.')} ({t('PDF, JPEG, or PNG · max 10 MB')})
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
              <Button
                component="label"
                variant="outlined"
                startIcon={<CloudUploadOutlinedIcon />}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
              >
                {file?.name ?? t('Choose signed contract scan')}
                <input
                  hidden
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </Button>
              <LoadingButton
                variant="contained"
                color="primary"
                loading={upload.isPending}
                disabled={!file}
                onClick={() => void submit()}
                sx={{ borderRadius: '8px', fontWeight: 700, textTransform: 'none', boxShadow: 'none' }}
              >
                {t('Upload signed scan')}
              </LoadingButton>
            </Stack>
          </Stack>
        </Box>
      </Stack>

      <LegalBasisDialog open={legalOpen} onClose={() => setLegalOpen(false)} />
    </Box>
  );
}
