import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import EditCalendarRounded from '@mui/icons-material/EditCalendarRounded';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import { usePostPartnerMessage } from '@/features/contracts/hooks/useContracts';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { useToastStore } from '@/shared/ui/Toast';
import type { InspectionDetail } from '../api/inspectionApi';

export type HelpTopicId = 'reschedule' | 'reassign' | 'permit' | 'other';

const HELP_TOPICS: ReadonlyArray<{
  id: HelpTopicId;
  label: string;
  icon: typeof EditCalendarRounded;
}> = [
  { id: 'reschedule', label: 'Request schedule adjustment', icon: EditCalendarRounded },
  { id: 'reassign', label: 'Request reassignment / drone swap', icon: SwapHorizRounded },
  { id: 'permit', label: 'Flight permit assistance', icon: DescriptionOutlined },
  { id: 'other', label: 'Other', icon: EditNoteRounded },
];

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
 * Allows the assigned Inspector to send a structured help request (reschedule, reassignment,
 * permit support, or general inquiry) directly into the private Manager <-> Inspector thread.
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

  const [selectedTopic, setSelectedTopic] = useState<HelpTopicId>('reschedule');
  const [message, setMessage] = useState('');

  const managerChatPath = `/operations/messages?partnerRequestId=${serviceRequestId}&inspectorId=${inspectorId}`;
  const selectedTopicLabel =
    HELP_TOPICS.find((item) => item.id === selectedTopic)?.label ?? 'Request schedule adjustment';

  const handleClose = () => {
    if (postMessage.isPending) return;
    onClose();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;

    const topicLabel = t(selectedTopicLabel);
    const assetLabel = inspection.assetName || `#${inspection.id.slice(0, 8)}`;
    const schedulePart = inspection.plannedStartAt
      ? ` (${formatDateTime(new Date(inspection.plannedStartAt))})`
      : '';
    const prefix =
      locale === 'vi'
        ? `[Cần hỗ trợ · ${topicLabel}] ${assetLabel}${schedulePart}`
        : `[Need help · ${topicLabel}] ${assetLabel}${schedulePart}`;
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
            <Stack spacing={1}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('How can the Manager help?')}
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 1,
                }}
              >
                {HELP_TOPICS.map((topic) => {
                  const selected = selectedTopic === topic.id;
                  const TopicIcon = topic.icon;
                  return (
                    <ButtonBase
                      key={topic.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedTopic(topic.id)}
                      sx={{
                        px: 1.5,
                        py: 1.15,
                        borderRadius: '10px',
                        border: '1.5px solid',
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected ? 'rgba(43, 132, 235, 0.06)' : 'background.paper',
                        color: selected ? 'primary.main' : 'text.primary',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        gap: 1.25,
                        textAlign: 'left',
                        transition: 'border-color 150ms ease, background-color 150ms ease',
                        '&:hover': {
                          borderColor: selected ? 'primary.main' : 'text.secondary',
                          bgcolor: selected ? 'rgba(43, 132, 235, 0.08)' : 'action.hover',
                        },
                      }}
                    >
                      <TopicIcon
                        fontSize="small"
                        sx={{
                          color: selected ? 'primary.main' : 'text.secondary',
                          flexShrink: 0,
                        }}
                      />
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: selected ? 600 : 500, lineHeight: 1.3 }}
                      >
                        {t(topic.label)}
                      </Typography>
                    </ButtonBase>
                  );
                })}
              </Box>
            </Stack>

            <TextField
              label={t('Message to Manager')}
              placeholder={t(
                'Describe your request (preferred flight window, reassignment reason, or permit issue)…',
              )}
              multiline
              minRows={3}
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
