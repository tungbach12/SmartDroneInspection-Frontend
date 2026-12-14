import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && GlobalWorkerOptions && !GlobalWorkerOptions.workerSrc) {
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

const IMAGE_OCR_TIMEOUT_MS = 10_000;
const MAX_UPLOAD_IMAGE_EDGE = 1400;
const SKIP_RESIZE_BYTES = 350 * 1024;

export interface ParsedFlightPermitFields {
  permitNumber: string | null;
  issuingAuthority: string | null;
  validFrom: string | null;
  validTo: string | null;
}

const PERMIT_HEADER_LINE =
  /(?:^|\n)\s*(?:số(?:\s*(?:giấy\s*phép|hiệu|gp))?|permit\s*(?:no\.?|number|#)?)\s*[:.]?\s*([^\r\n]{2,60})/gi;
const PERMIT_CODE_TOKEN =
  /(?<![\d/])\b(\d{1,5}\s*\/\s*(?:GP\s*-\s*)?(?:TC\s*-\s*QC|TC|GP|CAAV)(?:\s*-\s*\d{2,4})?)\b/gi;
const LEGAL_CITATION_NOISE = /(?:NĐ-CP|ND-CP|TT-|QH\d+|NQ-)/i;
const AUTHORITY_LABEL =
  /(?:^|\n)\s*(?:cơ\s*quan\s*cấp(?:\s*phép)?|issuing\s*authority)\s*[:-]\s*([^\r\n]{3,120})/i;

const VN_DATETIME_RANGE =
  /từ\s+(\d{1,2})\s*[:h.]\s*(\d{2})\s*(?:giờ\s*)?(?:ngày\s*)?(\d{1,2}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{4})\s*(?:đến|tới|[-–—])\s*(\d{1,2})\s*[:h.]\s*(\d{2})\s*(?:giờ\s*)?(?:ngày\s*)?(\d{1,2}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{4})/i;
const VN_DATE_RANGE =
  /(?:thời\s*gian\s*bay|hiệu\s*lực|valid(?:ity)?(?:\s*window)?)[^\r\n]{0,60}?(?:từ|from)?\s*(?:ngày\s*)?(\d{1,2}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{4})\s*(?:đến|tới|[-–—]|to)\s*(?:ngày\s*)?(\d{1,2}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{4})/i;
const ISO_DATETIME_RANGE =
  /(\d{4}-\d{2}-\d{2})[T\s]+(\d{2}:\d{2})(?::\d{2})?\s*(?:đến|tới|[-–—]|to)\s*(\d{4}-\d{2}-\d{2})[T\s]+(\d{2}:\d{2})/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatLocalDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  const probe = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
}

function parseDmyDate(raw: string): { year: number; month: number; day: number } | null {
  const compact = raw.replace(/\s+/g, '');
  const parts = compact.split(/[/-]/).map(Number);
  if (parts.length !== 3) return null;
  const [day, month, year] = parts;
  if (!day || !month || !year) return null;
  return { year, month, day };
}

function parseIsoDate(raw: string): { year: number; month: number; day: number } | null {
  const parts = raw.trim().split('-').map(Number);
  if (parts.length !== 3) return null;
  const [year, month, day] = parts;
  if (!year || !month || !day) return null;
  return { year, month, day };
}

function normalizePermitCode(raw: string | undefined): string | null {
  if (!raw) return null;
  let cleaned = raw.trim().replace(/[\s\u00A0]+/g, ' ');
  cleaned = cleaned.replace(/\s*([/-])\s*/g, '$1');
  cleaned = cleaned.replace(/[,.;:]+$/, '').trim();
  if (cleaned.length < 3 || cleaned.length > 40) return null;
  if (!/\d/.test(cleaned)) return null;
  if (LEGAL_CITATION_NOISE.test(cleaned)) return null;
  if (cleaned.includes('...')) return null;
  return cleaned;
}

function normalizeAuthority(raw: string | undefined): string | null {
  if (!raw) return null;
  const compact = raw
    .trim()
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+/g, ' ');
  if (compact.length < 3 || compact.includes('...')) return null;
  return compact;
}

function extractPermitNumber(text: string): string | null {
  PERMIT_HEADER_LINE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PERMIT_HEADER_LINE.exec(text)) !== null) {
    const candidate = normalizePermitCode(match[1]);
    if (candidate) return candidate;
  }
  PERMIT_CODE_TOKEN.lastIndex = 0;
  while ((match = PERMIT_CODE_TOKEN.exec(text)) !== null) {
    const candidate = normalizePermitCode(match[1]);
    if (candidate) return candidate;
  }
  return null;
}

function extractIssuingAuthority(text: string): string | null {
  if (
    /cục\s+tác\s+chiến\s*[-–—]\s*bộ\s+tổng\s+tham\s+mưu/i.test(text) ||
    /bộ\s+tổng\s+tham\s+mưu[\s\r\n]+cục\s+tác\s+chiến/i.test(text)
  ) {
    return 'Cục Tác chiến - Bộ Tổng Tham mưu';
  }
  const labeled = text.match(AUTHORITY_LABEL);
  if (labeled?.[1]) {
    const cleaned = normalizeAuthority(labeled[1]);
    if (cleaned) return cleaned;
  }
  if (/cục\s+hàng\s+không\s+việt\s+nam/i.test(text)) {
    return 'Cục Hàng không Việt Nam';
  }
  if (/cục\s+tác\s+chiến/i.test(text)) {
    return 'Cục Tác chiến - Bộ Tổng Tham mưu';
  }
  if (/bộ\s+quốc\s+phòng/i.test(text)) {
    return 'Bộ Quốc phòng';
  }
  return null;
}

function extractValidityWindow(text: string): { validFrom: string | null; validTo: string | null } {
  const dt = text.match(VN_DATETIME_RANGE);
  if (dt) {
    const startDate = parseDmyDate(dt[3] ?? '');
    const endDate = parseDmyDate(dt[6] ?? '');
    if (startDate && endDate) {
      const from = formatLocalDateTime(
        startDate.year,
        startDate.month,
        startDate.day,
        Number(dt[1]),
        Number(dt[2]),
      );
      const to = formatLocalDateTime(
        endDate.year,
        endDate.month,
        endDate.day,
        Number(dt[4]),
        Number(dt[5]),
      );
      if (from && to && to > from) {
        return { validFrom: from, validTo: to };
      }
    }
  }

  const d = text.match(VN_DATE_RANGE);
  if (d) {
    const startDate = parseDmyDate(d[1] ?? '');
    const endDate = parseDmyDate(d[2] ?? '');
    if (startDate && endDate) {
      const from = formatLocalDateTime(startDate.year, startDate.month, startDate.day, 0, 0);
      const to = formatLocalDateTime(endDate.year, endDate.month, endDate.day, 23, 59);
      if (from && to && to > from) {
        return { validFrom: from, validTo: to };
      }
    }
  }

  const iso = text.match(ISO_DATETIME_RANGE);
  if (iso) {
    const startDate = parseIsoDate(iso[1] ?? '');
    const endDate = parseIsoDate(iso[3] ?? '');
    const [sh, sm] = (iso[2] ?? '').split(':').map(Number);
    const [eh, em] = (iso[4] ?? '').split(':').map(Number);
    if (startDate && endDate && sh != null && sm != null && eh != null && em != null) {
      const from = formatLocalDateTime(startDate.year, startDate.month, startDate.day, sh, sm);
      const to = formatLocalDateTime(endDate.year, endDate.month, endDate.day, eh, em);
      if (from && to && to > from) {
        return { validFrom: from, validTo: to };
      }
    }
  }

  return { validFrom: null, validTo: null };
}

/**
 * Extracts Permit Number, Issuing Authority, and Validity Window from Vietnamese/English
 * regulatory flight permit text (Decree 288/2025 Mau 11, CAAV, or OCR output).
 */
export function parseFlightPermitText(rawText: string): ParsedFlightPermitFields {
  if (!rawText || !rawText.trim()) {
    return { permitNumber: null, issuingAuthority: null, validFrom: null, validTo: null };
  }
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\u00A0/g, ' ');
  const { validFrom, validTo } = extractValidityWindow(normalized);
  return {
    permitNumber: extractPermitNumber(normalized),
    issuingAuthority: extractIssuingAuthority(normalized),
    validFrom,
    validTo,
  };
}

export function isFlightPermitParsedComplete(fields: ParsedFlightPermitFields): boolean {
  return Boolean(fields.permitNumber && fields.issuingAuthority && fields.validFrom && fields.validTo);
}

/**
 * Reads embedded text from up to the first 2 pages of a digital PDF inside the browser.
 * Avoids any backend roundtrip or Vision call when all fields are already readable.
 */
export async function extractPdfPermitText(file: File): Promise<string> {
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const task = getDocument({ data, verbosity: 0 });
    const doc = await task.promise;
    try {
      const pageCount = Math.min(2, doc.numPages);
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
 * Shrinks oversized camera photos client-side into a crisp JPEG (< 1400px long edge) so OCR and
 * Vision API upload complete much faster.
 */
export async function downscalePermitImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= SKIP_RESIZE_BYTES || typeof document === 'undefined') {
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
    if (maxEdge <= MAX_UPLOAD_IMAGE_EDGE || maxEdge <= 0) {
      return file;
    }
    const scale = MAX_UPLOAD_IMAGE_EDGE / maxEdge;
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
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'flight-permit';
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
 * Browser-side Tesseract fallback for permit images when Vision LLM is disabled or offline.
 */
export async function extractPermitImageText(
  file: File,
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
    worker = await createWorker('vie+eng');
    if (signal?.aborted) return '';
    const timeoutPromise = new Promise<string>((resolve) => {
      timeoutId = window.setTimeout(() => resolve(''), IMAGE_OCR_TIMEOUT_MS);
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
