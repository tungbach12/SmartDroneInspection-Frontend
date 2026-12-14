import { useState, type FormEvent, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { StatusChip } from '@/shared/ui/StatusChip';
import {
  useInspectionFinanceSettings,
  useUpdateInspectionFinanceSettings,
} from '../hooks/useInspectionFinance';
import { useLocale } from '@/shared/i18n/LocaleProvider';

interface PlatformFinanceSettingsPageProps {
  /** Rendered inside the Platform settings hub, which owns the page header. */
  embedded?: boolean;
}

function SettingsRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(280px, 380px)' },
        gap: { xs: 1.5, md: 4 },
        alignItems: { xs: 'stretch', md: 'start' },
        px: { xs: 2, sm: 3 },
        py: { xs: 2, sm: 2.5 },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', color: 'text.primary' }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 520 }}>
          {description}
        </Typography>
      </Box>
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Box>
  );
}

export default function PlatformFinanceSettingsPage({
  embedded = false,
}: PlatformFinanceSettingsPageProps) {
  const { formatNumber, t } = useLocale();
  const settingsQuery = useInspectionFinanceSettings();
  const updateSettings = useUpdateInspectionFinanceSettings();

  const [formValues, setFormValues] = useState<{
    commissionRate: string;
    depositRate: string;
    paymentDueDays: string;
  } | null>(null);

  const [saveSuccess, setSaveSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingSubmit, setPendingSubmit] = useState<{
    commissionRate: number;
    depositRate: number;
    paymentDueDays?: number;
  } | null>(null);

  const savedCommission =
    settingsQuery.data?.commissionRate != null ? String(settingsQuery.data.commissionRate) : '';
  const savedDepositRate =
    settingsQuery.data?.depositRate != null ? String(settingsQuery.data.depositRate) : '30';

  const savedPaymentDueDays = String(settingsQuery.data?.paymentDueDays ?? 7);
  const paymentDueDays = formValues?.paymentDueDays ?? savedPaymentDueDays;
  const dueDays = Number(paymentDueDays);
  const paymentTermInvalid = !Number.isInteger(dueDays) || dueDays < 1 || dueDays > 365;

  const commissionRate = formValues !== null ? formValues.commissionRate : savedCommission;
  const depositRate = formValues !== null ? formValues.depositRate : savedDepositRate;

  const isDirty = Boolean(
    formValues !== null &&
      (commissionRate !== savedCommission ||
        depositRate !== savedDepositRate ||
        paymentDueDays !== savedPaymentDueDays),
  );

  const isRateOutOfRange = (value: string) => {
    if (value.trim() === '') return false;
    const parsed = Number(value);
    return Number.isNaN(parsed) || parsed < 0 || parsed > 100;
  };
  const commInvalid = isRateOutOfRange(commissionRate);
  const depositInvalid = isRateOutOfRange(depositRate);

  const commNum = Number(commissionRate) || 0;
  const depositNum = Number(depositRate) || 0;

  // Real calculation preview on a standard 10,000,000 VND contract total (commission-only)
  const sampleContractTotal = 10_000_000;
  const sampleDeposit = Math.round((sampleContractTotal * depositNum) / 100);
  const samplePlatformFee = Math.round((sampleContractTotal * commNum) / 100);
  const sampleInspectorNet = Math.max(0, sampleContractTotal - samplePlatformFee);

  const updateField = (field: keyof NonNullable<typeof formValues>, value: string) => {
    setValidationError(null);
    setSaveSuccess(false);
    setFormValues({
      commissionRate,
      depositRate,
      paymentDueDays,
      [field]: value,
    });
  };

  const handleSaveRequest = (event: FormEvent) => {
    event.preventDefault();
    setSaveSuccess(false);
    setValidationError(null);
    const comm = Number(commissionRate);
    const deposit = depositRate.trim() === '' ? 30 : Number(depositRate);
    if (
      commissionRate.trim() === '' ||
      depositRate.trim() === '' ||
      Number.isNaN(comm) ||
      comm < 0 ||
      comm > 100 ||
      Number.isNaN(deposit) ||
      deposit < 0 ||
      deposit > 100
    ) {
      setValidationError(t('Rates must be valid numbers between 0% and 100%.'));
      return;
    }

    if (paymentTermInvalid) {
      setValidationError(t('Enter a whole number from 1 to 365 days.'));
      return;
    }

    setPendingSubmit({
      commissionRate: comm,
      depositRate: deposit,
      ...(dueDays !== Number(savedPaymentDueDays) ? { paymentDueDays: dueDays } : {}),
    });
  };

  const handleConfirmSave = async () => {
    if (!pendingSubmit) return;
    try {
      await updateSettings.mutateAsync(pendingSubmit);
      setFormValues(null);
      setSaveSuccess(true);
    } catch {
      // The mutation error is shown on the form, preserving the user's inputs.
    } finally {
      setPendingSubmit(null);
    }
  };

  return (
    <Box sx={embedded ? undefined : { width: '100%', maxWidth: 1200, mx: 'auto' }}>
      {!embedded && (
        <PageHeader
          title={t('Inspection Finance Settings')}
          subtitle={t('Configure commission, contract deposit, and payment terms.')}
          breadcrumbs={[{ label: t('Governance'), to: '/admin/dashboard' }, { label: t('Finance settings') }]}
        />
      )}

      <QueryState
        isLoading={settingsQuery.isLoading}
        error={settingsQuery.error}
        onRetry={() => void settingsQuery.refetch()}
      >
        <Stack spacing={2}>
          <Alert severity="info">
            {t('Updated rates apply prospectively to newly issued quotations and settlements. Previously accepted contracts keep their locked terms.')}
          </Alert>

          {saveSuccess && (
            <Alert severity="success" onClose={() => setSaveSuccess(false)}>
              {t('Finance settings updated successfully.')}
            </Alert>
          )}

          {validationError && (
            <Alert severity="error" onClose={() => setValidationError(null)}>
              {validationError}
            </Alert>
          )}

          {updateSettings.isError && (
            <Alert severity="error">
              {updateSettings.error instanceof Error
                ? updateSettings.error.message
                : t('Failed to update finance settings.')}
            </Alert>
          )}

          <Box
            component="form"
            noValidate
            onSubmit={handleSaveRequest}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '10px',
              bgcolor: 'background.paper',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                px: { xs: 2, sm: 3 },
                py: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default',
              }}
            >
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem' }}>
                  {t('Finance Configuration')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('Rates apply to newly issued quotations.')}
                </Typography>
              </Box>
              {isDirty && <StatusChip status="pending" label={t('Unsaved changes')} />}
            </Box>

            <SettingsRow
              title={t('Contract deposit rate')}
              description={t('Upfront non-refundable deposit required after contract signing before crew dispatch (default 30%).')}
            >
              <TextField
                label={t('Contract Deposit Rate (%)')}
                value={depositRate}
                error={depositInvalid}
                helperText={depositInvalid ? t('Must be between 0% and 100%.') : t('Collected after contract signing; set 0% to waive')}
                onChange={(event) => updateField('depositRate', event.target.value)}
                fullWidth
                required
                size="small"
                type="number"
                slotProps={{ htmlInput: { min: 0, max: 100, step: '0.01' } }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={t('Platform commission')}
              description={t('Deducted from the customer order total before the partner inspector payout.')}
            >
              <TextField
                label={t('Commission Rate (%)')}
                value={commissionRate}
                error={commInvalid}
                helperText={commInvalid ? t('Must be between 0% and 100%.') : t('Applied on customer order total')}
                onChange={(event) => updateField('commissionRate', event.target.value)}
                fullWidth
                required
                size="small"
                type="number"
                slotProps={{ htmlInput: { min: 0, max: 100, step: '0.01' } }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={t('Settlement deadline')}
              description={t('Applies to reports accepted after the setting is saved. Existing deadlines stay unchanged.')}
            >
              <TextField
                label={t('Payment Term (days)')}
                value={paymentDueDays}
                error={paymentTermInvalid}
                helperText={
                  paymentTermInvalid
                    ? t('Enter a whole number from 1 to 365 days.')
                    : t('Calendar days after report acceptance.')
                }
                onChange={(event) => updateField('paymentDueDays', event.target.value)}
                fullWidth
                required
                size="small"
                type="number"
                slotProps={{ htmlInput: { min: 1, max: 365, step: 1 } }}
              />
            </SettingsRow>

            <Divider />

            <SettingsRow
              title={t('Sample Settlement Breakdown (10,000,000 ₫ Order)')}
              description={t('Live settlement simulation using configured rates')}
            >
              <Box
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: '8px',
                  bgcolor: 'background.default',
                  p: 1.75,
                }}
              >
                <Stack spacing={1}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {t('Customer total')}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 800, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>
                      {formatNumber(sampleContractTotal)} ₫
                    </Typography>
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">
                      {t('Upfront contract deposit')} ({depositNum}%)
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: 'info.main', fontVariantNumeric: 'tabular-nums' }}>
                      {formatNumber(sampleDeposit)} ₫
                    </Typography>
                  </Stack>
                  <Divider />
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">
                      {t('Platform commission fee')} ({commNum}%)
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: 'warning.main', fontVariantNumeric: 'tabular-nums' }}>
                      - {formatNumber(samplePlatformFee)} ₫
                    </Typography>
                  </Stack>
                  <Divider />
                  <Stack direction="row" sx={{ justifyContent: 'space-between', pt: 0.25 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {t('Partner inspector net payout')}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 800, color: 'success.main', fontVariantNumeric: 'tabular-nums' }}>
                      {formatNumber(sampleInspectorNet)} ₫
                    </Typography>
                  </Stack>
                </Stack>
              </Box>
            </SettingsRow>

            <Divider />

            <Stack
              direction="row"
              spacing={1.25}
              sx={{
                px: { xs: 2, sm: 3 },
                py: 2,
                justifyContent: 'flex-end',
                bgcolor: 'background.default',
              }}
            >
              {isDirty && (
                <Button
                  type="button"
                  variant="outlined"
                  color="inherit"
                  disabled={updateSettings.isPending}
                  onClick={() => {
                    setFormValues(null);
                    setValidationError(null);
                  }}
                >
                  {t('Reset')}
                </Button>
              )}
              <Button
                type="submit"
                variant="contained"
                disabled={updateSettings.isPending}
                sx={{ px: 3 }}
              >
                {updateSettings.isPending ? t('Saving…') : t('Save changes')}
              </Button>
            </Stack>
          </Box>
        </Stack>
      </QueryState>

      <ConfirmDialog
        open={Boolean(pendingSubmit)}
        title={t('Update platform finance settings?')}
        message={
          pendingSubmit
            ? `${t('New rates')}: ${t('Deposit')} ${pendingSubmit.depositRate}%, ${t('Commission')} ${pendingSubmit.commissionRate}%. ${t('Payment Term (days)')}: ${pendingSubmit.paymentDueDays ?? savedPaymentDueDays}. ${t('Existing deadlines stay unchanged.')}`
            : ''
        }
        confirmLabel={t('Confirm save')}
        cancelLabel={t('Cancel')}
        loading={updateSettings.isPending}
        onCancel={() => setPendingSubmit(null)}
        onConfirm={() => void handleConfirmSave()}
      />
    </Box>
  );
}
