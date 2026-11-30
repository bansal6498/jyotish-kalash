// Placeholder strings for the 1.1 scaffold page (en + hi). Replaced by proper i18n in 1.4.
const en = {
  appName: 'Jyotish Kalash Admin',
  healthTitle: 'API health',
  healthDescription: 'Result of GET /api/v1/health',
  loading: 'Checking API…',
  error: 'Could not reach the API',
  retry: 'Retry',
  status: 'Status',
  version: 'Version',
  serverTime: 'Server time (IST)',
  environment: 'Environment',
};

const hi: typeof en = {
  appName: 'ज्योतिष कलश एडमिन',
  healthTitle: 'API स्थिति',
  healthDescription: 'GET /api/v1/health का परिणाम',
  loading: 'API जाँची जा रही है…',
  error: 'API से संपर्क नहीं हो सका',
  retry: 'फिर से कोशिश करें',
  status: 'स्थिति',
  version: 'संस्करण',
  serverTime: 'सर्वर समय (IST)',
  environment: 'परिवेश',
};

export const translations = { en, hi } as const;
export const strings = translations.en;
