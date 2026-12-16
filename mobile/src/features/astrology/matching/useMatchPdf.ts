import { useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { PDF_PAGE } from '@/features/astrology/kundliPdf';
import { matchPdfFileName } from '@/features/astrology/matching/matchPdf';
import { buildMatchPdfHtml } from '@/features/astrology/matching/matchPdfDocument';
import { usePdfDelivery } from '@/features/astrology/pdfDelivery';
import type { MatchReport } from '@/features/astrology/types';

/** Builds the match report PDF and hands it to the user to save or share. */
export function useMatchPdf(report: MatchReport | undefined) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const deliver = usePdfDelivery({
    shareTitle: t('matchPdf.shareTitle'),
    readyTitle: t('matchPdf.readyTitle'),
  });

  const download = useCallback(async () => {
    if (running.current) return;
    if (!report) {
      showToast(t('matchPdf.notReady'), 'info');
      return;
    }
    running.current = true;
    setBusy(true);
    let pdf: File;
    try {
      const html = await buildMatchPdfHtml(queryClient, report, t, i18n.language);
      const printed = await printToFileAsync({ html, ...PDF_PAGE });
      pdf = new File(
        Paths.cache,
        matchPdfFileName(report.result.boy.name, report.result.girl.name),
      );
      await new File(printed.uri).move(pdf, { overwrite: true });
    } catch {
      showToast(t('kundliPdf.failed'), 'error');
      return;
    } finally {
      running.current = false;
      setBusy(false);
    }
    await deliver(pdf);
  }, [deliver, i18n.language, queryClient, report, t]);

  return { download, busy };
}
