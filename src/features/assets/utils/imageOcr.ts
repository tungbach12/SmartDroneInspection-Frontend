import { extractImageTextWithTesseract } from '@/shared/utils/documentScanUtils';

const OCR_TIMEOUT_MS = 10_000;

/**
 * Extracts readable text from an uploaded airframe photo or certificate image in the browser using
 * Tesseract.js so scanning works even when server Vision AI is disabled.
 */
export function extractImageText(file: File, signal?: AbortSignal): Promise<string> {
  return extractImageTextWithTesseract(file, 'eng', OCR_TIMEOUT_MS, signal);
}
