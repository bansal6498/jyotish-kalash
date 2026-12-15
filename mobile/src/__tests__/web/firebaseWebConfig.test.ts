import { firebaseWebConfig } from '@/lib/firebaseWebConfig';

const full = {
  apiKey: 'key',
  authDomain: 'jyotish-kalash.firebaseapp.com',
  projectId: 'jyotish-kalash',
  appId: '1:123:web:abc',
  messagingSenderId: undefined,
};

describe('firebaseWebConfig', () => {
  it('returns the config when the required values are set', () => {
    expect(firebaseWebConfig(full)).toEqual({
      apiKey: 'key',
      authDomain: 'jyotish-kalash.firebaseapp.com',
      projectId: 'jyotish-kalash',
      appId: '1:123:web:abc',
    });
    expect(firebaseWebConfig({ ...full, messagingSenderId: '123' })?.messagingSenderId).toBe('123');
  });

  it.each(['apiKey', 'authDomain', 'projectId', 'appId'])('is null without %s', (key) => {
    expect(firebaseWebConfig({ ...full, [key]: '' })).toBeNull();
  });
});
