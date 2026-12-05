import { useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { panchangQuery } from '@/features/astrology/api';
import { kundliPdfHtml, PDF_PAGE, pdfFileName } from '@/features/astrology/kundliPdf';
import { panchangDate } from '@/features/astrology/panchangAtBirth';
import type { BirthInput, KundliResponse } from '@/features/astrology/types';

/**
 * Builds the Kundli PDF (birth details with Panchang, Avakahada, D1/D9, planets, dasha, houses)
 * and opens the share sheet, where it can be saved to Files/Drive or sent on.
 */
export function useKundliPdf(kundli: KundliResponse | undefined, birth: BirthInput | undefined) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  // A second tap while printing is ignored (state updates land a frame late).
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
      const place = {
        placeName: birth.placeName,
        latitude: birth.latitude,
        longitude: birth.longitude,
        timeZoneId: birth.timeZoneId,
      };
      // A birth before sunrise belongs to the previous Vedic day.
      const sameDay = await queryClient.fetchQuery(panchangQuery(birth.birthDate, place));
      const day = panchangDate(birth, sameDay);
      const panchang =
        day === birth.birthDate ? sameDay : await queryClient.fetchQuery(panchangQuery(day, place));

      const html = kundliPdfHtml({ kundli, birth, panchang, t, language: i18n.language });
      const printed = await printToFileAsync({ html, ...PDF_PAGE });
      // Give the file a readable name; print output gets a random one.
      const target = new File(Paths.cache, pdfFileName(kundli.name));
      await new File(printed.uri).move(target, { overwrite: true });

      if (await isAvailableAsync()) {
        await shareAsync(target.uri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: t('kundliPdf.shareTitle'),
        });
      }
    } catch {
      showToast(t('kundliPdf.failed'), 'error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [birth, i18n.language, kundli, queryClient, t]);

  return { download, busy };
}
