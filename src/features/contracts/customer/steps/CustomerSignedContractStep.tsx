import { Alert, Box, Divider, Stack, Typography } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ServiceRequest } from '../../api/contractApi';
import { ContractDepositCard } from '../../shared/ContractDepositCard';
import { ContractFileBanner } from '../../shared/ContractFileBanner';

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
    </Box>
  );
}
