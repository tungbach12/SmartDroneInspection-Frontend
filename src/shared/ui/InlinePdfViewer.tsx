import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useLocale } from '@/shared/i18n/LocaleProvider';

if (typeof window !== 'undefined' && GlobalWorkerOptions && !GlobalWorkerOptions.workerSrc) {
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface InlinePdfViewerProps {
  /** Blob URL or HTTP URL of the PDF document. */
  readonly src?: string | null | undefined;
  /** Optional raw Blob to avoid re-fetching when already available in memory. */
  readonly blob?: Blob | null | undefined;
  /** Accessible title for the document viewer region. */
  readonly title: string;
  /** Container height (CSS length or pixel number). Defaults to `520`. */
  readonly height?: number | string | undefined;
  /** Optional minimum height. */
  readonly minHeight?: number | string | undefined;
  /** Tighter padding & spacing for small card previews. */
  readonly compact?: boolean | undefined;
}

const blobInstanceIds = new WeakMap<Blob, number>();
let nextBlobInstanceId = 1;

function getPdfSourceKey(blob?: Blob | null, src?: string | null): string {
  if (blob) {
    let id = blobInstanceIds.get(blob);
    if (id === undefined) {
      id = nextBlobInstanceId++;
      blobInstanceIds.set(blob, id);
    }
    return `blob:${id}`;
  }
  return `src:${src ?? ''}`;
}

/**
 * Renders PDF pages directly onto inline white-paper canvases using PDF.js,
 * eliminating browser-native PDF iframe toolbars and dark thumbnail sidebars.
 */
export function InlinePdfViewer(props: InlinePdfViewerProps) {
  const sourceKey = getPdfSourceKey(props.blob, props.src);
  return <InlinePdfViewerContent key={sourceKey} {...props} />;
}

function InlinePdfViewerContent({
  src,
  blob,
  title,
  height = 520,
  minHeight,
  compact = false,
}: InlinePdfViewerProps) {
  const { locale, t } = useLocale();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const [containerWidth, setContainerWidth] = useState<number>(compact ? 320 : 680);
  const [pageCount, setPageCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const measure = () => {
      const next = Math.max(220, Math.floor(node.clientWidth) - (compact ? 16 : 32));
      setContainerWidth((prev) => (Math.abs(prev - next) >= 8 ? next : prev));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [compact]);

  useEffect(() => {
    let cancelled = false;
    let activeLoadingTask: PDFDocumentLoadingTask | null = null;

    async function loadDocument() {
      try {
        let buffer: ArrayBuffer;
        if (blob) {
          buffer = await blob.arrayBuffer();
        } else if (src) {
          const response = await fetch(src);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          buffer = await response.arrayBuffer();
        } else {
          throw new Error('No PDF source');
        }

        if (cancelled) return;
        const loadingTask = getDocument({ data: new Uint8Array(buffer) });
        activeLoadingTask = loadingTask;
        const doc = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy().catch(() => {});
          return;
        }
        pdfDocRef.current = doc;
        setPageCount(doc.numPages);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    }

    void loadDocument();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      if (activeLoadingTask) {
        void activeLoadingTask.destroy().catch(() => {});
      }
    };
  }, [blob, src]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    if (!doc || pageCount <= 0) return;
    const activeDoc = doc;

    let cancelled = false;
    const activeTasks: RenderTask[] = [];

    async function renderAllPages() {
      const maxTargetWidth = compact ? containerWidth : Math.min(containerWidth, 740);
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

      for (let pageIndex = 1; pageIndex <= activeDoc.numPages; pageIndex += 1) {
        if (cancelled) return;
        const page = await activeDoc.getPage(pageIndex);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const cssScale = Math.max(0.4, maxTargetWidth / Math.max(1, baseViewport.width));
        const cssViewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = canvasRefs.current.get(pageIndex);
        if (!canvas) continue;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const renderTask = page.render({
          canvasContext: ctx,
          viewport: renderViewport,
          canvas,
        });
        activeTasks.push(renderTask);
        try {
          await renderTask.promise;
        } catch (renderErr) {
          const name = (renderErr as { name?: string } | null)?.name;
          if (name !== 'RenderingCancelledException') {
            throw renderErr;
          }
          return;
        }
      }
    }

    void renderAllPages().catch(() => {
      if (!cancelled) {
        setError(true);
      }
    });

    return () => {
      cancelled = true;
      for (const task of activeTasks) {
        task.cancel();
      }
    };
  }, [pageCount, containerWidth, compact]);

  return (
    <Box
      ref={containerRef}
      role="region"
      aria-label={title}
      data-testid="inline-pdf-viewer"
      sx={{
        width: '100%',
        height,
        ...(minHeight !== undefined ? { minHeight } : {}),
        overflowY: 'auto',
        overflowX: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '8px',
        bgcolor: 'background.default',
        p: compact ? 1 : 2,
      }}
    >
      {loading && (
        <Stack
          spacing={1.25}
          sx={{
            height: '100%',
            minHeight: compact ? 160 : 280,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CircularProgress size={compact ? 22 : 28} />
          <Typography variant="caption" color="text.secondary">
            {locale === 'vi' ? 'Đang hiển thị tài liệu…' : t('Loading document…')}
          </Typography>
        </Stack>
      )}

      {!loading && error && (
        <Stack
          sx={{
            height: '100%',
            minHeight: compact ? 160 : 280,
            alignItems: 'center',
            justifyContent: 'center',
            px: 2,
          }}
        >
          <Alert severity="info" sx={{ maxWidth: 420 }}>
            {locale === 'vi'
              ? 'Không thể dựng xem trước trực tiếp tệp PDF này. Vui lòng dùng nút Tải về để mở tệp.'
              : t('Unable to render inline preview for this PDF. Use Download to open the file.')}
          </Alert>
        </Stack>
      )}

      {!loading && !error && pageCount > 0 && (
        <Stack spacing={compact ? 1 : 1.75} sx={{ alignItems: 'center' }}>
          {!compact && pageCount > 1 && (
            <Chip
              size="small"
              label={locale === 'vi' ? `${pageCount} trang` : `${pageCount} pages`}
              sx={{ alignSelf: 'flex-end', fontSize: '0.72rem', fontWeight: 600 }}
            />
          )}
          {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
            <Box
              key={pageNumber}
              sx={{
                bgcolor: '#fff',
                borderRadius: '4px',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
                overflow: 'hidden',
                lineHeight: 0,
              }}
            >
              <canvas
                ref={(el) => {
                  if (el) {
                    canvasRefs.current.set(pageNumber, el);
                  } else {
                    canvasRefs.current.delete(pageNumber);
                  }
                }}
              />
            </Box>
          ))}
        </Stack>
      )}
    </Box>
  );
}

export interface InlinePdfModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly fileName?: string | undefined;
  readonly src?: string | null | undefined;
  readonly blob?: Blob | null | undefined;
  readonly isImage?: boolean | undefined;
}

/** Clean modal wrapper around `InlinePdfViewer` (or image scan) for inline document reading. */
export function InlinePdfModal({
  open,
  onClose,
  title,
  fileName,
  src,
  blob,
  isImage = false,
}: InlinePdfModalProps) {
  const { locale, t } = useLocale();
  const resolvedDownloadName =
    fileName?.trim() || `${title.toLowerCase().replace(/\s+/g, '-')}.${isImage ? 'png' : 'pdf'}`;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box sx={{ minWidth: 0, pr: 2 }}>
          <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          {fileName && (
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', fontFamily: 'monospace' }}>
              {fileName}
            </Typography>
          )}
        </Box>
        <IconButton size="small" aria-label={t('Close')} onClick={onClose}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 2, bgcolor: 'background.default' }}>
        {isImage && src ? (
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>
            <Box
              component="img"
              src={src}
              alt={title}
              sx={{
                maxWidth: '100%',
                maxHeight: '70vh',
                objectFit: 'contain',
                borderRadius: '8px',
                border: '1px solid',
                borderColor: 'divider',
              }}
            />
          </Box>
        ) : (
          <InlinePdfViewer
            src={src}
            blob={blob}
            title={title}
            height="70vh"
            minHeight={420}
          />
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        {src && (
          <Button
            size="small"
            variant="outlined"
            component="a"
            href={src}
            download={resolvedDownloadName}
            startIcon={<DownloadRoundedIcon fontSize="small" />}
            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
          >
            {locale === 'vi' ? 'Tải về' : t('Download')}
          </Button>
        )}
        <Button
          variant="contained"
          onClick={onClose}
          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, boxShadow: 'none' }}
        >
          {t('Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
