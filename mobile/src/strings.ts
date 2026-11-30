// Placeholder strings for the 1.1 scaffold screen (en + hi). Replaced by i18next in 1.3.
const en = {
  appName: 'Jyotish Kalash',
  healthTitle: 'API health',
  loading: 'Checking API…',
  error: 'Could not reach the API',
  retry: 'Retry',
  status: 'Status',
  version: 'Version',
  serverTime: 'Server time (IST)',
  environment: 'Environment',
  apiUrl: 'API URL',
};

const hi: typeof en = {
  appName: 'ज्योतिष कलश',
  healthTitle: 'API स्थिति',
  loading: 'API जाँची जा रही है…',
  error: 'API से संपर्क नहीं हो सका',
  retry: 'फिर से कोशिश करें',
  status: 'स्थिति',
  version: 'संस्करण',
  serverTime: 'सर्वर समय (IST)',
  environment: 'परिवेश',
  apiUrl: 'API URL',
};

export const translations = { en, hi } as const;
export const strings = translations.en;
