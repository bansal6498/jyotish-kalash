import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { PDF_PAGE } from '@/features/astrology/kundliPdf';
import { certificateFileName, fetchCertificateHtml } from '@/features/pooja/api';
import { errorMessage } from '@/lib/errors';

const PDF_MIME = 'application/pdf';

/** Fetches the pooja certificate from the API, turns it into a PDF and opens the share sheet. */
export function useCertificate(bookingId: string, bookingNumber: string) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const open = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const html = await fetchCertificateHtml(bookingId);
      const printed = await printToFileAsync({ html, ...PDF_PAGE });
      const pdf = new File(Paths.cache, certificateFileName(bookingNumber));
      await new File(printed.uri).move(pdf, { overwrite: true });
      if (!(await isAvailableAsync())) {
        showToast(t('pooja.booking.certificateFailed'), 'error');
        return;
      }
      await shareAsync(pdf.uri, {
        mimeType: PDF_MIME,
        UTI: 'com.adobe.pdf',
        dialogTitle: t('pooja.booking.certificate'),
      });
    } catch (error) {
      showToast(errorMessage(error, t), 'error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [bookingId, bookingNumber, t]);

  return { open, busy };
}
