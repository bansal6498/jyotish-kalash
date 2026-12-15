import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { printHtml } from '@/features/astrology/useKundliPdf.web';
import { fetchInvoiceHtml, invoiceFileName } from '@/features/shop/api';
import { errorMessage } from '@/lib/errors';

/** Web: prints the order's tax invoice from the API; the browser offers "Save as PDF". */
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
      printHtml(html, invoiceFileName(invoiceNumber).replace(/\.pdf$/, ''));
    } catch (error) {
      showToast(errorMessage(error, t), 'error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [invoiceNumber, orderId, t]);

  return { open, busy };
}
