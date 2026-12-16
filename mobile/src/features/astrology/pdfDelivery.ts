import { Directory, File } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';
import { showToast } from '@/components/Toast';
import PublicDownloads from '@/lib/publicDownloads';
import { usePreferences } from '@/stores/preferences';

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
 * Hands a finished PDF to the user. Android asks whether to save it to the phone or share it,
 * since its share sheet has no "save to device". Saving puts it in Downloads (Android 10+) or a
 * folder picked once (older Android, where MediaStore Downloads does not exist). iOS opens the
 * share sheet, which has "Save to Files".
 */
export function usePdfDelivery({
  shareTitle,
  readyTitle,
}: {
  shareTitle: string;
  readyTitle: string;
}) {
  const { t } = useTranslation();

  const share = useCallback(
    async (pdf: File) => {
      try {
        if (!(await isAvailableAsync())) return;
        await shareAsync(pdf.uri, {
          mimeType: PDF_MIME,
          UTI: 'com.adobe.pdf',
          dialogTitle: shareTitle,
        });
      } catch {
        showToast(t('kundliPdf.failed'), 'error');
      }
    },
    [shareTitle, t],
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

  return useCallback(
    async (pdf: File) => {
      if (Platform.OS !== 'android') {
        await share(pdf);
        return;
      }
      Alert.alert(readyTitle, t('kundliPdf.readyBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('kundliPdf.share'), onPress: () => void share(pdf) },
        { text: t('kundliPdf.savePhone'), onPress: () => void save(pdf) },
      ]);
    },
    [readyTitle, save, share, t],
  );
}
