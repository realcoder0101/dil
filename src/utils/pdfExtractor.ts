import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfExtractionResult {
  numPages: number;
  extractedText: string;
  charsPerPage: number;
  isScannedLikely: boolean;
  pageImages: Array<{ mimeType: string; data: string }>;
}

export async function getPdfPageCount(file: File): Promise<number> {
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  const count = doc.numPages;
  await doc.cleanup();
  return count;
}

export async function extractPdfPages(
  file: File,
  startPage: number,
  endPage: number,
  renderImagesIfSparse = true
): Promise<PdfExtractionResult> {
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;

  const safeStart = Math.max(1, Math.min(startPage, doc.numPages));
  const safeEnd = Math.max(safeStart, Math.min(endPage, doc.numPages));

  const pageTexts: string[] = [];
  for (let p = safeStart; p <= safeEnd; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    for (const item of content.items) {
      if ('str' in item) {
        currentLine += item.str;
        if ('hasEOL' in item && item.hasEOL) {
          lines.push(currentLine.trim());
          currentLine = '';
        } else {
          currentLine += ' ';
        }
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pageTexts.push(lines.filter(Boolean).join('\n'));
  }

  const extractedText = pageTexts.join('\n\n').trim();
  const pageCountSelected = safeEnd - safeStart + 1;
  const charsPerPage = Math.round(extractedText.length / Math.max(1, pageCountSelected));
  const isScannedLikely = charsPerPage < 45;

  const pageImages: Array<{ mimeType: string; data: string }> = [];
  if (renderImagesIfSparse && isScannedLikely) {
    // Render up to 3 pages to JPEG so Gemini Vision OCR can read scanned PDF books cleanly
    const imageLimit = Math.min(safeEnd, safeStart + 2);
    for (let p = safeStart; p <= imageLimit; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const base64 = dataUrl.split(',')[1] ?? '';
        if (base64) {
          pageImages.push({ mimeType: 'image/jpeg', data: base64 });
        }
      }
    }
  }

  const numPages = doc.numPages;
  await doc.cleanup();

  return {
    numPages,
    extractedText,
    charsPerPage,
    isScannedLikely,
    pageImages,
  };
}
