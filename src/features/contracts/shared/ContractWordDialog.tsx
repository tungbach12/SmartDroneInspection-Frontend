import { lazy, Suspense, useRef, useState } from 'react';
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { DocxEmbeddedEditorHandle } from '@/shared/ui/DocxEmbeddedEditor';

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
  const editor = useRef<DocxEmbeddedEditorHandle>(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (!editor.current) return;
    setSaving(true);
    setError('');
    try {
      const document = await editor.current.exportDocx();
      await onSave(document);
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, vi ? 'Không thể lưu tài liệu Word.' : 'Could not save the Word document.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open fullWidth maxWidth="lg" disableEnforceFocus onClose={() => { if (!saving) onClose(); }}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{error}</Alert>}
        <Suspense fallback={<CircularProgress size={24} />}>
          <Editor ref={editor} document={file} mode="editing" onReady={() => setReady(true)}
            onError={() => {
              setReady(false);
              setError(vi ? 'Không thể mở tài liệu Word.' : 'Could not open the Word document.');
            }} />
        </Suspense>
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>{vi ? 'Đóng' : 'Close'}</Button>
        <Button disabled={!ready || saving} variant="contained" onClick={() => void save()}>{saveLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}
