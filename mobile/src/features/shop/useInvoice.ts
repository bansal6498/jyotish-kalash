import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { PDF_PAGE } from '@/features/astrology/kundliPdf';
import { fetchInvoiceHtml, invoiceFileName } from '@/features/shop/api';
import { errorMessage } from '@/lib/errors';

const PDF_MIME = 'application/pdf';

/** Fetches the order's tax invoice from the API, turns it into a PDF and opens the share sheet. */
export function useInvoice(orderId: string, invoiceNumber: string | null) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const open = useCallback(async () => {
    if (running.current || !invoiceNumber) return;
    running.current = true;
    setBusy(true);
    try {
      const html = await fetchInvoiceHtml(orderId);
      const printed = await printToFileAsync({ html, ...PDF_PAGE });
      const pdf = new File(Paths.cache, invoiceFileName(invoiceNumber));
      await new File(printed.uri).move(pdf, { overwrite: true });
      if (!(await isAvailableAsync())) {
        showToast(t('shop.order.invoiceFailed'), 'error');
        return;
      }
      await shareAsync(pdf.uri, {
        mimeType: PDF_MIME,
        UTI: 'com.adobe.pdf',
        dialogTitle: t('shop.order.invoice'),
      });
    } catch (error) {
      showToast(errorMessage(error, t), 'error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [invoiceNumber, orderId, t]);

  return { open, busy };
}
