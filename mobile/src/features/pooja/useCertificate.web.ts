import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { printHtml } from '@/features/astrology/useKundliPdf.web';
import { certificateFileName, fetchCertificateHtml } from '@/features/pooja/api';
import { errorMessage } from '@/lib/errors';

/** Web: prints the pooja certificate from the API; the browser offers "Save as PDF". */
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
      printHtml(html, certificateFileName(bookingNumber).replace(/\.pdf$/, ''));
    } catch (error) {
      showToast(errorMessage(error, t), 'error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [bookingId, bookingNumber, t]);

  return { open, busy };
}
