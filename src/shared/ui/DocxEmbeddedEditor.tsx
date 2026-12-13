import { useImperativeHandle, useRef, type Ref } from 'react';
import { Box } from '@mui/material';
import { SuperDocEditor, type SuperDocRef } from '@superdoc-dev/react';
import '@superdoc-dev/react/style.css';

export interface DocxEmbeddedEditorHandle {
  exportDocx: () => Promise<Blob>;
}

interface Props {
  ref?: Ref<DocxEmbeddedEditorHandle>;
  document: Blob;
  mode: 'editing' | 'viewing';
  height?: string;
  fitToWidth?: boolean;
  onReady?: () => void;
  onError?: () => void;
}

export default function DocxEmbeddedEditor({
  ref,
  document,
  mode,
  height = '65vh',
  fitToWidth = true,
  onReady,
  onError,
}: Props) {
  const editor = useRef<SuperDocRef>(null);
  const exportState = useRef({ inProgress: false, failed: false });
  useImperativeHandle(ref, () => ({
    async exportDocx() {
      const instance = editor.current?.getInstance();
      if (!instance) throw new Error('Word editor is still loading.');
      exportState.current = { inProgress: true, failed: false };
      try {
        const docx = await instance.export({ triggerDownload: false });
        if (exportState.current.failed || !(docx instanceof Blob)) {
          throw new Error('Could not export the Word document.');
        }
        return docx;
      } finally {
        exportState.current.inProgress = false;
      }
    },
  }), []);

  return (
    <Box
      sx={{
        width: '100%',
        minWidth: 0,
        overflow: 'hidden',
        '& .superdoc-toolbar': { flexWrap: { xs: 'wrap', sm: 'nowrap' } },
        '& .superdoc-toolbar > .button-group': { minWidth: 0, flexWrap: 'wrap' },
        '& .superdoc--contained': {
          justifyContent: 'safe center',
          bgcolor: 'action.hover',
          overflowX: 'auto',
          overflowY: 'hidden',
        },
        '& .presentation-editor__viewport': { marginInline: 'auto' },
      }}
    >
      <SuperDocEditor
        ref={editor}
        document={document}
        documentMode={mode}
        hideToolbar={mode === 'viewing'}
        contained
        {...(fitToWidth && { zoom: { mode: 'fit-width', fitWidth: { padding: 24 } } })}
        style={{ width: '100%', minWidth: 0, height, minHeight: 360 }}
        onReady={() => onReady?.()}
        onContentError={() => onError?.()}
        onException={() => {
          if (exportState.current.inProgress) {
            exportState.current.failed = true;
          } else {
            onError?.();
          }
        }}
      />
    </Box>
  );
}
