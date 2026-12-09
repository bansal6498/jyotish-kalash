import { showAlert } from '@/lib/alert.web';
import { secureStorage } from '@/lib/secureStorage.web';

class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

const browser = {
  localStorage: new MemoryStorage(),
  confirm: jest.fn<boolean, [string]>(),
  alert: jest.fn<void, [string]>(),
};

beforeAll(() => {
  Object.defineProperty(globalThis, 'window', { value: browser, configurable: true });
});
afterAll(() => {
  Reflect.deleteProperty(globalThis, 'window');
});
beforeEach(() => jest.clearAllMocks());

describe('secureStorage (web)', () => {
  it('stores, reads and removes in localStorage', async () => {
    await secureStorage.setItem('auth.session', '{"a":1}');
    expect(browser.localStorage.getItem('auth.session')).toBe('{"a":1}');
    expect(await secureStorage.getItem('auth.session')).toBe('{"a":1}');
    await secureStorage.removeItem('auth.session');
    expect(await secureStorage.getItem('auth.session')).toBeNull();
  });
});

describe('showAlert (web)', () => {
  const buttons = (onDelete: () => void, onCancel?: () => void) => [
    { text: 'Cancel', style: 'cancel' as const, ...(onCancel ? { onPress: onCancel } : {}) },
    { text: 'Delete', style: 'destructive' as const, onPress: onDelete },
  ];

  it('runs the action when the user confirms', () => {
    browser.confirm.mockReturnValue(true);
    const onDelete = jest.fn();
    showAlert('Delete?', 'This cannot be undone', buttons(onDelete));
    expect(browser.confirm).toHaveBeenCalledWith('Delete?\n\nThis cannot be undone');
    expect(onDelete).toHaveBeenCalled();
  });

  it('runs cancel when the user declines', () => {
    browser.confirm.mockReturnValue(false);
    const onDelete = jest.fn();
    const onCancel = jest.fn();
    showAlert('Delete?', undefined, buttons(onDelete, onCancel));
    expect(onDelete).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });

  it('shows a plain alert without an action', () => {
    showAlert('Saved');
    expect(browser.alert).toHaveBeenCalledWith('Saved');
    expect(browser.confirm).not.toHaveBeenCalled();
  });
});
