import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { pdfFileName } from '@/features/astrology/kundliPdf';
import { buildKundliPdfHtml } from '@/features/astrology/kundliPdfDocument';
import type { BirthInput, KundliResponse } from '@/features/astrology/types';

// How long to keep the print frame after print() returns. Desktop browsers block in print(); iOS
// Safari returns at once and still needs the frame while its print sheet is open.
const FRAME_CLEANUP_MS = 60_000;

/**
 * Prints the same HTML document the native app turns into a PDF, from a hidden iframe. The
 * browser's print dialog offers "Save as PDF" (desktop) or Share → Save to Files (iOS). The page
 * title becomes the suggested file name. If printing is not possible, the HTML is downloaded.
 */
export function printHtml(html: string, fileName: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.title = fileName;
  Object.assign(frame.style, {
    position: 'fixed',
    width: '0',
    height: '0',
    border: '0',
    right: '0',
    bottom: '0',
  });
  const cleanup = () => frame.remove();
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) {
      cleanup();
      downloadHtml(html, fileName);
      return;
    }
    view.document.title = fileName;
    view.addEventListener('afterprint', () => setTimeout(cleanup, 1000));
    try {
      view.focus();
      view.print();
    } catch {
      cleanup();
      downloadHtml(html, fileName);
      return;
    }
    setTimeout(cleanup, FRAME_CLEANUP_MS);
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

/** Fallback: saves the printable HTML, which opens and prints in any browser. */
export function downloadHtml(html: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), FRAME_CLEANUP_MS);
}

/** Web version of useKundliPdf: same inputs and result, prints instead of sharing a file. */
export function useKundliPdf(kundli: KundliResponse | undefined, birth: BirthInput | undefined) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const download = useCallback(async () => {
    if (running.current) return;
    if (!kundli) {
      showToast(t('kundliPdf.notReady'), 'info');
      return;
    }
    if (!birth) {
      showToast(t('kundliPdf.noBirth'), 'info');
      return;
    }
    running.current = true;
    setBusy(true);
    try {
      const html = await buildKundliPdfHtml(queryClient, kundli, birth, t, i18n.language);
      printHtml(html, pdfFileName(kundli.name).replace(/\.pdf$/, ''));
      showToast(t('kundliPdf.webPrintHint'), 'info');
    } catch {
      showToast(t('kundliPdf.failed'), 'error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [birth, i18n.language, kundli, queryClient, t]);

  return { download, busy };
}
