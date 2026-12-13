import { useState, type MouseEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import MoreVertOutlinedIcon from '@mui/icons-material/MoreVertOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { contractDocumentApi, downloadContractFile, type ContractDraftVersion } from '../../api/contractDocumentApi';
import { ContractWordDialog } from '../../shared/ContractWordDialog';

export function ManagerContractDraft({
  requestId,
  locked,
  embedded = false,
}: {
  requestId: string;
  locked: boolean;
  embedded?: boolean;
}) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const client = useQueryClient();
  const queryKey = ['contract-documents', requestId];
  const config = useQuery({ queryKey, queryFn: () => contractDocumentApi.request(requestId), retry: false });
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<{ blob: Blob; draft: ContractDraftVersion } | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const template = config.data?.activeTemplate;
  const draft = config.data?.draft;
  const editable = !locked && config.data?.editable === true;

  const perform = async (action: () => Promise<void>) => {
    setOpening(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(getErrorMessage(cause, vi ? 'Không thể mở hợp đồng.' : 'Could not open the contract.'));
    } finally {
      setOpening(false);
    }
  };

  const update = (saved: ContractDraftVersion) => {
    client.setQueryData(queryKey, { ...config.data!, draft: saved });
    void client.invalidateQueries({ queryKey });
  };

  const generate = async () => {
    if (
      draft &&
      !window.confirm(
        vi
          ? 'Tạo lại bản nháp mới từ mẫu gốc? Nội dung đã sửa ở bản nháp hiện tại sẽ được thay thế.'
          : 'Reset the Word draft from the active template? Edits on the current draft will be replaced.',
      )
    ) {
      return;
    }
    const generated = await contractDocumentApi.generate(requestId, draft?.id);
    update(generated);
    setOpen({ blob: await contractDocumentApi.draftFile(requestId), draft: generated });
  };

  const handleMenuOpen = (event: MouseEvent<HTMLButtonElement>) => {
    setMenuAnchor(event.currentTarget);
  };

  const helperText = draft
    ? draft.fileName
    : config.isPending
      ? (vi ? 'Đang kiểm tra mẫu…' : 'Loading template…')
      : editable && template
        ? (vi
            ? 'Mẫu đang dùng sẽ tự điền thông tin đơn & báo giá để tải in.'
            : 'Active template prefills customer and quote details for printing.')
        : editable && !template
          ? (vi
              ? 'Chưa có mẫu đang dùng — hãy chuẩn bị hợp đồng bên ngoài rồi tải bản scan lên.'
              : 'No active template yet — prepare your contract externally and upload the signed scan.')
          : null;

  const draftBody = (
    <Stack spacing={1.25} sx={{ height: '100%', justifyContent: 'space-between' }}>
      <Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography component="h3" variant="body2" sx={{ fontWeight: 700 }}>
            {vi ? 'Soạn từ mẫu Word' : 'Edit from template'}
          </Typography>
          {draft && (
            <Chip
              size="small"
              color="info"
              variant="outlined"
              label={vi ? 'Bản nháp' : 'Draft'}
              sx={{ height: 22, fontSize: '0.75rem', fontWeight: 700, borderRadius: '6px' }}
            />
          )}
        </Stack>
        {helperText && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.5, overflowWrap: 'anywhere' }}
          >
            {helperText}
          </Typography>
        )}
      </Box>

      {config.isError && (
        <Alert severity="error" sx={{ borderRadius: '8px' }}>
          {getErrorMessage(config.error, vi ? 'Không thể tải mẫu.' : 'Could not load the template.')}
        </Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      {(draft || template) && (
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ flexWrap: 'wrap', alignItems: 'center', pt: 0.25 }}
        >
          {editable && draft && (
            <Button
              size="small"
              variant="outlined"
              color="primary"
              disabled={opening}
              startIcon={<EditOutlinedIcon fontSize="small" />}
              onClick={() =>
                void perform(async () =>
                  setOpen({ blob: await contractDocumentApi.draftFile(requestId), draft }),
                )
              }
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
            >
              {vi ? 'Chỉnh sửa' : 'Edit'}
            </Button>
          )}
          {draft && (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={opening}
              startIcon={<FileDownloadOutlinedIcon fontSize="small" />}
              onClick={() =>
                void perform(async () =>
                  downloadContractFile(await contractDocumentApi.draftFile(requestId), draft.fileName),
                )
              }
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 600,
                borderColor: 'divider',
                color: 'text.primary',
              }}
            >
              {vi ? 'Tải bản nháp' : 'Download draft'}
            </Button>
          )}
          {!draft && editable && template && (
            <Button
              size="small"
              variant="outlined"
              color="primary"
              disabled={opening}
              startIcon={<DescriptionOutlinedIcon fontSize="small" />}
              onClick={() => void perform(generate)}
              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
            >
              {vi ? 'Tạo từ mẫu' : 'Create from template'}
            </Button>
          )}
          {!draft && template && (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={opening}
              startIcon={<FileDownloadOutlinedIcon fontSize="small" />}
              onClick={() =>
                void perform(async () =>
                  downloadContractFile(
                    await contractDocumentApi.templateFile(template.id),
                    template.fileName,
                  ),
                )
              }
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 600,
                borderColor: 'divider',
                color: 'text.primary',
              }}
            >
              {vi ? 'Tải mẫu gốc' : 'Download template'}
            </Button>
          )}
          {draft && template && (
            <>
              <Tooltip title={vi ? 'Tác vụ mẫu Word' : 'More template actions'}>
                <IconButton
                  size="small"
                  disabled={opening}
                  aria-label={vi ? 'Tác vụ mẫu Word' : 'More template actions'}
                  onClick={handleMenuOpen}
                  sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px' }}
                >
                  <MoreVertOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Menu
                anchorEl={menuAnchor}
                open={Boolean(menuAnchor)}
                onClose={() => setMenuAnchor(null)}
              >
                <MenuItem
                  onClick={() => {
                    setMenuAnchor(null);
                    void perform(async () =>
                      downloadContractFile(
                        await contractDocumentApi.templateFile(template.id),
                        template.fileName,
                      ),
                    );
                  }}
                >
                  <ListItemIcon>
                    <FileDownloadOutlinedIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText>
                    {vi ? 'Tải mẫu gốc' : 'Download template'}
                  </ListItemText>
                </MenuItem>
                {editable && (
                  <MenuItem
                    onClick={() => {
                      setMenuAnchor(null);
                      void perform(generate);
                    }}
                  >
                    <ListItemIcon>
                      <RestartAltOutlinedIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText>
                      {vi ? 'Tạo lại từ mẫu' : 'Reset from template'}
                    </ListItemText>
                  </MenuItem>
                )}
              </Menu>
            </>
          )}
        </Stack>
      )}
    </Stack>
  );

  return (
    <Box
      sx={
        embedded
          ? undefined
          : { p: 2, border: 1, borderColor: 'divider', borderRadius: '10px', bgcolor: 'background.paper' }
      }
    >
      {draftBody}

      {editable && open && (
        <ContractWordDialog
          title={vi ? 'Bản nháp hợp đồng' : 'Word contract draft'}
          file={open.blob}
          saveLabel={vi ? 'Lưu bản nháp' : 'Save draft'}
          onClose={() => setOpen(null)}
          onSave={async (file) =>
            update(await contractDocumentApi.uploadDraft(requestId, open.draft.id, file, open.draft.fileName))
          }
        />
      )}
    </Box>
  );
}
