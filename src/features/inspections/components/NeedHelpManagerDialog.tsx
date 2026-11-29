import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import PriorityHighRounded from '@mui/icons-material/PriorityHighRounded';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { usePostPartnerMessage } from '@/features/contracts/hooks/useContracts';
import {
  defaultHelpReasonForStatus,
  formatNeedHelpMessage,
  HELP_REASON_OPTIONS,
  HELP_URGENCY_OPTIONS,
  type HelpReasonId,
  type HelpUrgency,
} from '@/features/contracts/shared/needHelpMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { useToastStore } from '@/shared/ui/Toast';
import type { InspectionDetail } from '../api/inspectionApi';

export type { HelpReasonId, HelpUrgency };

export interface NeedHelpManagerDialogProps {
  open: boolean;
  onClose: () => void;
  inspection: Pick<
    InspectionDetail,
    'id' | 'status' | 'assetName' | 'plannedStartAt' | 'plannedEndAt' | 'managerName'
  >;
  serviceRequestId: string;
  inspectorId: string;
}

/**
 * Lets the assigned Inspector send a prioritized message to the Service Manager inside the
 * private Manager <-> Inspector coordination thread and jumps straight into the conversation.
 */
export function NeedHelpManagerDialog({
  open,
  onClose,
  inspection,
  serviceRequestId,
  inspectorId,
}: NeedHelpManagerDialogProps) {
  const { t, locale, formatDateTime } = useLocale();
  const navigate = useNavigate();
  const showToast = useToastStore((state) => state.showToast);
  const postMessage = usePostPartnerMessage(serviceRequestId, inspectorId);

  const [urgency, setUrgency] = useState<HelpUrgency>('NORMAL');
  const [reason, setReason] = useState<HelpReasonId>(() =>
    defaultHelpReasonForStatus(inspection.status),
  );
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (open) {
      setReason(defaultHelpReasonForStatus(inspection.status));
    }
  }, [open, inspection.status]);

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
    const body = formatNeedHelpMessage({
      urgency,
      reason,
      assetLabel,
      schedulePart,
      message: trimmed,
      locale,
    });

    postMessage.mutate(
      { body },
      {
        onSuccess: () => {
          showToast(t('Message sent to the Manager.'));
          setMessage('');
          onClose();
          navigate(managerChatPath);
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

            <Stack spacing={0.75}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('Urgency level')}
              </Typography>
              <Stack direction="row" spacing={1}>
                {HELP_URGENCY_OPTIONS.map((option) => {
                  const selected = urgency === option.id;
                  return (
                    <ButtonBase
                      key={option.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setUrgency(option.id)}
                      sx={{
                        flex: 1,
                        py: 0.85,
                        px: 1.25,
                        borderRadius: '8px',
                        border: '1.5px solid',
                        borderColor: selected ? option.accent : 'divider',
                        bgcolor: selected ? option.badgeBg : 'background.paper',
                        color: selected ? option.accent : 'text.secondary',
                        fontSize: '0.8125rem',
                        fontWeight: selected ? 700 : 500,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.6,
                        transition: 'all 140ms ease',
                      }}
                    >
                      {option.id === 'URGENT' && <PriorityHighRounded sx={{ fontSize: 15 }} />}
                      {option.id === 'HIGH' && <WarningAmberRounded sx={{ fontSize: 15 }} />}
                      <span>{t(option.label)}</span>
                    </ButtonBase>
                  );
                })}
              </Stack>
            </Stack>

            <TextField
              select
              label={t('Reason')}
              size="small"
              disabled={postMessage.isPending}
              value={reason}
              onChange={(event) => setReason(event.target.value as HelpReasonId)}
            >
              {HELP_REASON_OPTIONS.map((opt) => (
                <MenuItem key={opt.id} value={opt.id}>
                  {t(opt.labelEn)}
                </MenuItem>
              ))}
            </TextField>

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
