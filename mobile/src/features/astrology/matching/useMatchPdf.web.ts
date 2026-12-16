import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { matchPdfFileName } from '@/features/astrology/matching/matchPdf';
import { buildMatchPdfHtml } from '@/features/astrology/matching/matchPdfDocument';
import { printHtml } from '@/features/astrology/useKundliPdf.web';
import type { MatchReport } from '@/features/astrology/types';

/** Web version of useMatchPdf: prints the same document; the print dialog saves it as PDF. */
export function useMatchPdf(report: MatchReport | undefined) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const download = useCallback(async () => {
    if (running.current) return;
    if (!report) {
      showToast(t('matchPdf.notReady'), 'info');
      return;
    }
    running.current = true;
    setBusy(true);
    try {
      const html = await buildMatchPdfHtml(queryClient, report, t, i18n.language);
      printHtml(
        html,
        matchPdfFileName(report.result.boy.name, report.result.girl.name).replace(/\.pdf$/, ''),
      );
      showToast(t('kundliPdf.webPrintHint'), 'info');
    } catch {
      showToast(t('kundliPdf.failed'), 'error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [i18n.language, queryClient, report, t]);

  return { download, busy };
}
