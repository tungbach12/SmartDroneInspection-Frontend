import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import { usePostPartnerMessage } from '@/features/contracts/hooks/useContracts';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { useToastStore } from '@/shared/ui/Toast';
import type { InspectionDetail } from '../api/inspectionApi';

export interface NeedHelpManagerDialogProps {
  open: boolean;
  onClose: () => void;
  inspection: Pick<
    InspectionDetail,
    'id' | 'assetName' | 'plannedStartAt' | 'plannedEndAt' | 'managerName'
  >;
  serviceRequestId: string;
  inspectorId: string;
}

/**
 * Lets the assigned Inspector send a free-form message to the Service Manager inside the
 * private Manager <-> Inspector coordination thread.
 */
export function NeedHelpManagerDialog({
  open,
  onClose,
  inspection,
  serviceRequestId,
  inspectorId,
}: NeedHelpManagerDialogProps) {
  const { t, locale, formatDateTime } = useLocale();
  const showToast = useToastStore((state) => state.showToast);
  const postMessage = usePostPartnerMessage(serviceRequestId, inspectorId);

  const [message, setMessage] = useState('');

  const managerChatPath = `/operations/messages?partnerRequestId=${serviceRequestId}&inspectorId=${inspectorId}`;

  const handleClose = () => {
    if (postMessage.isPending) return;
    onClose();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;

    const assetLabel = inspection.assetName || `#${inspection.id.slice(0, 8)}`;
    const schedulePart = inspection.plannedStartAt
      ? ` (${formatDateTime(new Date(inspection.plannedStartAt))})`
      : '';
    const prefix =
      locale === 'vi'
        ? `[Cần hỗ trợ] ${assetLabel}${schedulePart}`
        : `[Need help] ${assetLabel}${schedulePart}`;
    const body = `${prefix}\n${trimmed}`;

    postMessage.mutate(
      { body },
      {
        onSuccess: () => {
          showToast(t('Message sent to the Manager.'));
          setMessage('');
          onClose();
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="need-help-manager-title"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle id="need-help-manager-title" sx={{ px: 3, pt: 2.5, pb: 1.5 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 38,
                height: 38,
                borderRadius: '10px',
                bgcolor: 'rgba(43, 132, 235, 0.1)',
                color: 'primary.main',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <SupportAgentOutlined fontSize="small" />
            </Box>
            <Box component="span" sx={{ minWidth: 0, fontWeight: 700, lineHeight: 1.25 }}>
              {t('Need help from Manager?')}
            </Box>
          </Stack>
        </DialogTitle>

        <DialogContent dividers sx={{ px: 3, py: 2.5 }}>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              {inspection.managerName
                ? `${t('Send a direct message to')} ${inspection.managerName}`
                : t('Send a direct message to the Service Manager')}
            </Typography>

            <TextField
              label={t('Message to Manager')}
              placeholder={t('Write a message so the Manager can review and assist…')}
              multiline
              minRows={4}
              required
              disabled={postMessage.isPending}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />

            <MutationProblemAlert
              error={postMessage.error}
              isError={postMessage.isError}
              fallbackMessage={t('Could not send message to the Manager.')}
            />
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Button
            component={RouterLink}
            to={managerChatPath}
            onClick={onClose}
            size="small"
            color="inherit"
            startIcon={<ChatOutlined fontSize="small" />}
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
          >
            {t('Open Manager chat')}
          </Button>
          <Stack direction="row" spacing={1}>
            <Button
              type="button"
              color="inherit"
              disabled={postMessage.isPending}
              onClick={handleClose}
              sx={{ textTransform: 'none', borderRadius: '8px', px: 2 }}
            >
              {t('Cancel')}
            </Button>
            <LoadingButton
              type="submit"
              variant="contained"
              loading={postMessage.isPending}
              disabled={!message.trim()}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', px: 2.25 }}
            >
              {t('Send to Manager')}
            </LoadingButton>
          </Stack>
        </DialogActions>
      </form>
    </Dialog>
  );
}
