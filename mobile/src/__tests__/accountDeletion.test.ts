import { openItemsFrom } from '@/features/account/openItems';
import { ApiError, NetworkError } from '@/lib/api';

jest.mock('@/lib/env', () => ({
  env: { apiUrl: 'http://api.test', appEnv: 'development', firebaseConfigured: false },
  appVersion: '0.1.0',
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));

const openItemsError = (items: unknown) =>
  new ApiError(409, 'Open items', 'account.open_items', {}, { code: 'account.open_items', items });

describe('openItemsFrom', () => {
  it('reads the open bookings and orders from a 409 account.open_items problem', () => {
    const items = [
      { type: 'consultation', id: 'c1', number: 'JK-C-1001' },
      { type: 'shopOrder', id: 'o1', number: 'JK-O-2001' },
      { type: 'pooja', id: 'p1', number: 'JK-P-3001' },
    ];
    expect(openItemsFrom(openItemsError(items))).toEqual(items);
  });

  it('still reports the refusal when the item list is missing or malformed', () => {
    expect(openItemsFrom(openItemsError(undefined))).toEqual([]);
    expect(openItemsFrom(openItemsError([{ type: 'unknown', id: 1 }]))).toEqual([]);
  });

  it('ignores every other error', () => {
    expect(openItemsFrom(new ApiError(409, 'Conflict', 'shop.changed'))).toBeNull();
    expect(openItemsFrom(new NetworkError())).toBeNull();
    expect(openItemsFrom(new Error('boom'))).toBeNull();
  });
});
