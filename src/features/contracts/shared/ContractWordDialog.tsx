import { lazy, Suspense } from 'react';
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { useContractWordEditor } from './useContractWordEditor';

const Editor = lazy(() => import('@/shared/ui/DocxEmbeddedEditor'));

interface Props {
  title: string;
  file: Blob;
  saveLabel: string;
  onSave: (file: Blob) => Promise<void>;
  onClose: () => void;
}

export function ContractWordDialog({ title, file, saveLabel, onSave, onClose }: Props) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const { editor, ready, saving, error, save, onReady, onEditorError } = useContractWordEditor(onSave, onClose);
  return (
    <Dialog open fullWidth maxWidth="lg" disableEnforceFocus onClose={() => { if (!saving) onClose(); }}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{error}</Alert>}
        <Suspense fallback={<CircularProgress size={24} />}>
          <Editor ref={editor} document={file} mode="editing" onReady={onReady} onError={onEditorError} />
        </Suspense>
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>{vi ? 'Đóng' : 'Close'}</Button>
        <Button disabled={!ready || saving} variant="contained" onClick={() => void save()}>{saveLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}
