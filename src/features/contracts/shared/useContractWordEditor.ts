import { useRef, useState } from 'react';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { DocxEmbeddedEditorHandle } from '@/shared/ui/DocxEmbeddedEditor';

export function useContractWordEditor(onSave: (file: Blob) => Promise<void>, onSaved: () => void) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const editor = useRef<DocxEmbeddedEditorHandle>(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!ready || saving || !editor.current) return;
    setSaving(true);
    setError('');
    try {
      const document = await editor.current.exportDocx();
      await onSave(document);
      onSaved();
    } catch (cause) {
      setError(getErrorMessage(cause, vi ? 'Không thể lưu tài liệu Word.' : 'Could not save the Word document.'));
    } finally {
      setSaving(false);
    }
  };

  return {
    editor, ready, saving, error, save,
    onReady: () => setReady(true),
    onEditorError: () => {
      setReady(false);
      setError(vi ? 'Không thể mở tài liệu Word.' : 'Could not open the Word document.');
    },
  };
}
