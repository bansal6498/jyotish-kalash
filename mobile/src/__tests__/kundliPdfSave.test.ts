import { folderName } from '@/features/astrology/useKundliPdf';

jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('@/features/astrology/api', () => ({ panchangQuery: jest.fn() }));
jest.mock('@/components/Toast', () => ({ showToast: jest.fn() }));
jest.mock('@/lib/publicDownloads', () => ({
  __esModule: true,
  default: null,
}));
jest.mock('@/stores/preferences', () => ({ usePreferences: { getState: jest.fn() } }));

describe('folderName', () => {
  it('reads the folder from a storage tree URI', () => {
    expect(
      folderName('content://com.android.externalstorage.documents/tree/primary%3ADownload'),
    ).toBe('Download');
    expect(
      folderName(
        'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FKundli',
      ),
    ).toBe('Kundli');
  });
});
