import { useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { PDF_PAGE, pdfFileName } from '@/features/astrology/kundliPdf';
import { buildKundliPdfHtml } from '@/features/astrology/kundliPdfDocument';
import { usePdfDelivery } from '@/features/astrology/pdfDelivery';
import type { BirthInput, KundliResponse } from '@/features/astrology/types';

export { folderName } from '@/features/astrology/pdfDelivery';

/**
 * Builds the Kundli PDF (birth details with Panchang, Avakahada, D1/D9, planets, dasha, houses)
 * and hands it to the user to save or share (see usePdfDelivery).
 */
export function useKundliPdf(kundli: KundliResponse | undefined, birth: BirthInput | undefined) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  // A second tap while printing is ignored (state updates land a frame late).
  const running = useRef(false);
  const deliver = usePdfDelivery({
    shareTitle: t('kundliPdf.shareTitle'),
    readyTitle: t('kundliPdf.readyTitle'),
  });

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
    let pdf: File;
    try {
      const html = await buildKundliPdfHtml(queryClient, kundli, birth, t, i18n.language);
      const printed = await printToFileAsync({ html, ...PDF_PAGE });
      // Give the file a readable name; print output gets a random one.
      pdf = new File(Paths.cache, pdfFileName(kundli.name));
      await new File(printed.uri).move(pdf, { overwrite: true });
    } catch {
      showToast(t('kundliPdf.failed'), 'error');
      return;
    } finally {
      running.current = false;
      setBusy(false);
    }
    await deliver(pdf);
  }, [birth, deliver, i18n.language, kundli, queryClient, t]);

  return { download, busy };
}
