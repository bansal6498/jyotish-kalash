import type { PhoneVerificationEvent } from '@/features/auth/phoneAuthShared';

const mockSignInWithPhoneNumber = jest.fn();
const mockSignInWithCredential = jest.fn();
const mockClear = jest.fn();

jest.mock('firebase/app', () => ({
  getApps: () => [],
  initializeApp: () => ({ name: 'app' }),
}));
jest.mock('firebase/auth', () => ({
  inMemoryPersistence: {},
  initializeAuth: () => ({ useDeviceLanguage: jest.fn(), currentUser: null }),
  PhoneAuthProvider: { credential: (id: string, code: string) => ({ id, code }) },
  RecaptchaVerifier: jest.fn().mockImplementation(() => ({ clear: mockClear })),
  signInWithCredential: (...args: unknown[]) => mockSignInWithCredential(...args) as unknown,
  signInWithPhoneNumber: (...args: unknown[]) => mockSignInWithPhoneNumber(...args) as unknown,
  signOut: jest.fn(),
}));

const mockConfig = jest.fn();
jest.mock('@/lib/firebaseWebConfig', () => ({ firebaseWebConfig: () => mockConfig() as unknown }));

const fakeDocument = {
  getElementById: () => null,
  createElement: () => ({ id: '' }),
  body: { appendChild: jest.fn() },
};

beforeAll(() => {
  Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true });
});
afterAll(() => {
  Reflect.deleteProperty(globalThis, 'document');
});

function loadModule() {
  let mod!: typeof import('@/features/auth/phoneAuth.web');
  jest.isolateModules(() => {
    mod = jest.requireActual<typeof import('@/features/auth/phoneAuth.web')>(
      '@/features/auth/phoneAuth.web',
    );
  });
  return mod;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('phone auth (web)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConfig.mockReturnValue({ apiKey: 'k', authDomain: 'd', projectId: 'p', appId: 'a' });
  });

  it('has the same exports as the native module', () => {
    const web = Object.keys(loadModule()).sort();
    expect(web).toEqual([
      'PhoneAuthUnavailableError',
      'firebaseErrorCode',
      'firebaseSignOut',
      'signInWithSmsCode',
      'startPhoneVerification',
    ]);
  });

  it('is unavailable without the web Firebase config', async () => {
    mockConfig.mockReturnValue(null);
    const { startPhoneVerification, PhoneAuthUnavailableError } = loadModule();
    await expect(startPhoneVerification('+919876543210', jest.fn())).rejects.toBeInstanceOf(
      PhoneAuthUnavailableError,
    );
  });

  it('emits codeSent, then timeout because the user always types the code', async () => {
    mockSignInWithPhoneNumber.mockResolvedValue({ verificationId: 'vid' });
    const events: PhoneVerificationEvent[] = [];
    await loadModule().startPhoneVerification('+919876543210', (e) => events.push(e));
    await flush();
    expect(events).toEqual([
      { type: 'codeSent', verificationId: 'vid' },
      { type: 'timeout', verificationId: 'vid' },
    ]);
  });

  it('reports errors and clears the reCAPTCHA', async () => {
    const error = { code: 'auth/too-many-requests' };
    mockSignInWithPhoneNumber.mockRejectedValue(error);
    const events: PhoneVerificationEvent[] = [];
    await loadModule().startPhoneVerification('+919876543210', (e) => events.push(e));
    await flush();
    expect(events).toEqual([{ type: 'error', error }]);
    expect(mockClear).toHaveBeenCalled();
  });

  it('stops forwarding events after unsubscribe', async () => {
    let sent!: (value: { verificationId: string }) => void;
    mockSignInWithPhoneNumber.mockReturnValue(new Promise((resolve) => (sent = resolve)));
    const onEvent = jest.fn();
    const stop = await loadModule().startPhoneVerification('+919876543210', onEvent);
    stop();
    sent({ verificationId: 'vid' });
    await flush();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('exchanges the code for a Firebase ID token', async () => {
    mockSignInWithCredential.mockResolvedValue({
      user: { getIdToken: () => Promise.resolve('id') },
    });
    await expect(loadModule().signInWithSmsCode('vid', '123456')).resolves.toBe('id');
    expect(mockSignInWithCredential).toHaveBeenCalledWith(expect.anything(), {
      id: 'vid',
      code: '123456',
    });
  });
});
