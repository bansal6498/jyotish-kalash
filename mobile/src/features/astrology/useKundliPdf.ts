import { useQueryClient } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';
import { showToast } from '@/components/Toast';
import { panchangQuery } from '@/features/astrology/api';
import { kundliPdfHtml, PDF_PAGE, pdfFileName } from '@/features/astrology/kundliPdf';
import { panchangDate } from '@/features/astrology/panchangAtBirth';
import type { BirthInput, KundliResponse } from '@/features/astrology/types';
import { usePreferences } from '@/stores/preferences';
import PublicDownloads from '@/lib/publicDownloads';

const PDF_MIME = 'application/pdf';

/** "Download" from a folder's tree URI (…/tree/primary%3ADownload). */
export function folderName(treeUri: string): string {
  const last = decodeURIComponent(treeUri).split(/[:/]/).filter(Boolean).pop();
  return last ?? treeUri;
}

/** Copies the PDF into a folder; throws if the folder is gone or no longer writable. */
async function writeInto(folderUri: string, pdf: File): Promise<void> {
  const copy = new Directory(folderUri).createFile(pdf.name, PDF_MIME);
  await copy.write(await pdf.bytes());
}

/**
 * Builds the Kundli PDF (birth details with Panchang, Avakahada, D1/D9, planets, dasha, houses).
 * Android asks whether to save it to the phone or share it, since its share sheet has no "save to
 * device". Saving puts it in Downloads (Android 10+) or a folder picked once (older Android, where
 * MediaStore Downloads does not exist). iOS opens the share sheet, which has "Save to Files".
 */
export function useKundliPdf(kundli: KundliResponse | undefined, birth: BirthInput | undefined) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  // A second tap while printing is ignored (state updates land a frame late).
  const running = useRef(false);

  const share = useCallback(
    async (pdf: File) => {
      try {
        if (!(await isAvailableAsync())) return;
        await shareAsync(pdf.uri, {
          mimeType: PDF_MIME,
          UTI: 'com.adobe.pdf',
          dialogTitle: t('kundliPdf.shareTitle'),
        });
      } catch {
        showToast(t('kundliPdf.failed'), 'error');
      }
    },
    [t],
  );

  const save = useCallback(
    async (pdf: File) => {
      // Android 10+: straight into Downloads.
      if (PublicDownloads?.isSupported) {
        try {
          const name = await PublicDownloads.saveAsync(pdf.uri, pdf.name, PDF_MIME);
          showToast(t('kundliPdf.savedToDownloads', { name }));
        } catch {
          showToast(t('kundliPdf.saveFailed'), 'error');
        }
        return;
      }
      // Android 7–9: into a folder the user picks once (Download can be picked there).
      const { pdfFolderUri, setPdfFolderUri } = usePreferences.getState();
      if (pdfFolderUri) {
        try {
          await writeInto(pdfFolderUri, pdf);
          showToast(t('kundliPdf.savedTo', { folder: folderName(pdfFolderUri) }));
          return;
        } catch {
          // The folder was removed or its access revoked: ask for one again.
          setPdfFolderUri(null);
        }
      }
      let folder: Directory;
      try {
        folder = await Directory.pickDirectoryAsync();
      } catch {
        return; // picker cancelled
      }
      try {
        await writeInto(folder.uri, pdf);
        setPdfFolderUri(folder.uri);
        showToast(t('kundliPdf.savedTo', { folder: folderName(folder.uri) }));
      } catch {
        showToast(t('kundliPdf.saveFailed'), 'error');
      }
    },
    [t],
  );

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
      pdf = new File(Paths.cache, pdfFileName(kundli.name));
      await new File(printed.uri).move(pdf, { overwrite: true });
    } catch {
      showToast(t('kundliPdf.failed'), 'error');
      return;
    } finally {
      running.current = false;
      setBusy(false);
    }

    if (Platform.OS !== 'android') {
      await share(pdf);
      return;
    }
    Alert.alert(t('kundliPdf.readyTitle'), t('kundliPdf.readyBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('kundliPdf.share'), onPress: () => void share(pdf) },
      { text: t('kundliPdf.savePhone'), onPress: () => void save(pdf) },
    ]);
  }, [birth, i18n.language, kundli, queryClient, save, share, t]);

  return { download, busy };
}
