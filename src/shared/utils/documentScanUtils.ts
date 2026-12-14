import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && GlobalWorkerOptions && !GlobalWorkerOptions.workerSrc) {
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

const DEFAULT_MAX_UPLOAD_EDGE = 1400;
const DEFAULT_SKIP_RESIZE_BYTES = 350 * 1024;

/**
 * Extracts text from up to the first `maxPages` pages of an embedded-text PDF using pdfjs-dist.
 * Destroys the PDF loading task immediately after reading to keep memory usage bounded.
 */
export async function extractPdfTextPages(file: File, maxPages = 2): Promise<string> {
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const task = getDocument({ data, verbosity: 0 });
    const doc = await task.promise;
    try {
      const pageCount = Math.min(Math.max(1, maxPages), doc.numPages);
      const chunks: string[] = [];
      for (let pageNo = 1; pageNo <= pageCount; pageNo += 1) {
        const page = await doc.getPage(pageNo);
        const content = await page.getTextContent();
        for (const item of content.items) {
          if ('str' in item) {
            chunks.push(item.str);
            chunks.push(item.hasEOL ? '\n' : ' ');
          }
        }
        chunks.push('\n');
      }
      return chunks.join('').trim();
    } finally {
      await task.destroy().catch(() => undefined);
    }
  } catch {
    return '';
  }
}

/**
 * Shrinks oversized camera photos client-side into a lightweight JPEG (< 1400px long edge)
 * so both browser OCR and backend Vision uploads run much faster. Files at or below 350 KB
 * pass through unchanged.
 */
export async function downscaleImageForUpload(
  file: File,
  fallbackBaseName = 'document',
): Promise<File> {
  if (
    !file.type.startsWith('image/') ||
    file.size <= DEFAULT_SKIP_RESIZE_BYTES ||
    typeof document === 'undefined'
  ) {
    return file;
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl!;
    });
    const maxEdge = Math.max(img.naturalWidth || 0, img.naturalHeight || 0);
    if (maxEdge <= DEFAULT_MAX_UPLOAD_EDGE || maxEdge <= 0) {
      return file;
    }
    const scale = DEFAULT_MAX_UPLOAD_EDGE / maxEdge;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || fallbackBaseName;
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Runs Tesseract.js OCR on an image with an explicit timeout and abort support.
 */
export async function extractImageTextWithTesseract(
  file: File,
  language: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<string> {
  if (!file.type.startsWith('image/') || typeof Worker === 'undefined' || signal?.aborted) {
    return '';
  }

  let worker: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | null = null;
  let timeoutId: number | undefined;
  const terminateWorker = () => {
    if (worker) {
      const active = worker;
      worker = null;
      void active.terminate().catch(() => undefined);
    }
  };
  signal?.addEventListener('abort', terminateWorker, { once: true });

  try {
    const { createWorker } = await import('tesseract.js');
    if (signal?.aborted) return '';
    worker = await createWorker(language);
    if (signal?.aborted) return '';
    const timeoutPromise = new Promise<string>((resolve) => {
      timeoutId = window.setTimeout(() => resolve(''), timeoutMs);
    });
    const ocrPromise = worker
      .recognize(file)
      .then((result) => result.data.text?.trim() ?? '');
    return await Promise.race([ocrPromise, timeoutPromise]);
  } catch {
    return '';
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
    signal?.removeEventListener('abort', terminateWorker);
    terminateWorker();
  }
}
