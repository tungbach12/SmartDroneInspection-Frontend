import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { contractDocumentApi, downloadContractFile, type ContractDraftVersion } from '../../api/contractDocumentApi';
import { ContractWordDialog } from '../../shared/ContractWordDialog';

export function ManagerContractDraft({ requestId, locked }: { requestId: string; locked: boolean }) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const client = useQueryClient();
  const queryKey = ['contract-documents', requestId];
  const config = useQuery({ queryKey, queryFn: () => contractDocumentApi.request(requestId), retry: false });
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<{ blob: Blob; draft: ContractDraftVersion } | null>(null);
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
    if (draft && !window.confirm(vi ? 'Tạo bản nháp mới từ mẫu đang dùng?' : 'Generate a new draft from the active template?')) return;
    const generated = await contractDocumentApi.generate(requestId, draft?.id);
    update(generated);
    setOpen({ blob: await contractDocumentApi.draftFile(requestId), draft: generated });
  };

  return (
    <Box sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 2 }}>
      <Stack spacing={1.5}>
        <Typography component="h3" variant="subtitle1">{vi ? 'Soạn hợp đồng Word' : 'Prepare the Word contract'}</Typography>
        {config.isPending && <Typography>{vi ? 'Đang tải mẫu…' : 'Loading template…'}</Typography>}
        {config.isError && <Alert severity="error">{getErrorMessage(config.error, vi ? 'Không thể tải mẫu.' : 'Could not load the template.')}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}
        {editable && !template && <Alert severity="info">{vi ? 'Chưa có mẫu đang dùng cho loại hợp đồng này.' : 'This contract type has no active template.'}</Alert>}
        {draft && <Typography variant="body2">{vi ? 'Bản nháp' : 'Draft'} v{draft.draftVersionNo} · {draft.fileName}</Typography>}
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
          {editable && template && <Button disabled={opening} variant="outlined" onClick={() => void perform(generate)}>
            {vi ? 'Soạn từ mẫu' : 'Draft from template'} v{template.versionNo}
          </Button>}
          {editable && draft && <Button disabled={opening} onClick={() => void perform(async () =>
            setOpen({ blob: await contractDocumentApi.draftFile(requestId), draft }))}>
            {vi ? 'Sửa bản nháp' : 'Edit draft'}
          </Button>}
          {draft && <Button disabled={opening} onClick={() => void perform(async () =>
            downloadContractFile(await contractDocumentApi.draftFile(requestId), draft.fileName))}>
            {vi ? 'Tải .docx' : 'Download .docx'}
          </Button>}
        </Stack>
      </Stack>
      {editable && open && <ContractWordDialog title={`${vi ? 'Bản nháp' : 'Draft'} v${open.draft.draftVersionNo}`}
        file={open.blob} saveLabel={vi ? 'Lưu bản nháp' : 'Save draft'} onClose={() => setOpen(null)}
        onSave={async (file) => update(await contractDocumentApi.uploadDraft(requestId, open.draft.id, file, open.draft.fileName))} />}
    </Box>
  );
}
