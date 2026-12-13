import { useState } from 'react';
import { Alert, Box, Button, Divider, Stack, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ServiceRequest } from '../../api/contractApi';
import { ContractDepositCard } from '../../shared/ContractDepositCard';
import { ContractFileBanner } from '../../shared/ContractFileBanner';
import { LegalBasisDialog } from '../../shared/LegalBasisDialog';

interface CustomerSignedContractStepProps {
  request: ServiceRequest;
  onChanged?: (() => void) | undefined;
  onError: (message: string) => void;
  onOpenInbox?: ((requestId: string) => void) | undefined;
}

export function CustomerSignedContractStep({
  request,
  onChanged,
  onError,
  onOpenInbox,
}: CustomerSignedContractStepProps) {
  const { t } = useLocale();
  const [legalOpen, setLegalOpen] = useState(false);

  if (request.contractFileName) {
    return (
      <Stack spacing={2.5}>
        <ContractFileBanner request={request} onError={onError} />
        <ContractDepositCard
          request={request}
          role="CUSTOMER"
          onChanged={onChanged}
          onError={onError}
          onOpenInbox={onOpenInbox}
        />
      </Stack>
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

      <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2 }}>
        {request.depositStatus === 'PENDING' ? (
          <Alert severity="info" sx={{ borderRadius: '8px' }}>
            {t('Sign the paper contract with the Manager. You can pay the deposit here once the Manager uploads the signed scan.')}
          </Alert>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {t('Both parties sign the paper contract offline. The Manager uploads the signed scan to unlock scheduling.')}
          </Typography>
        )}
      </Box>

      <LegalBasisDialog open={legalOpen} onClose={() => setLegalOpen(false)} />
    </Box>
  );
}
