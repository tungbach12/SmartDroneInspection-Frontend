import { Button, FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { inspectionApi } from '../api/inspectionApi';

export function AssignmentAvailabilitySwitch({ inspectorId }: { inspectorId: string }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const queryKey = ['assignment-availability', inspectorId];
  const availability = useQuery({ queryKey, queryFn: inspectionApi.getAssignmentAvailability });
  const update = useMutation({
    mutationFn: inspectionApi.updateAssignmentAvailability,
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
  });

  return (
    <Stack>
      <FormControlLabel
        label={t('Accept new assignments')}
        sx={{ m: 0, pl: 0.5 }}
        control={
          <Switch
            checked={availability.data?.acceptingNewAssignments ?? false}
            disabled={!availability.isSuccess || update.isPending}
            onChange={(_, checked) => update.mutate(checked)}
            slotProps={{ input: { role: 'switch' } }}
          />
        }
      />
      {availability.isError && (
        <Button size="small" onClick={() => void availability.refetch()}>{t('Retry')}</Button>
      )}
      {update.isError && (
        <Typography role="alert" variant="caption" color="error">
          {t('Could not update assignment availability.')}
        </Typography>
      )}
    </Stack>
  );
}
