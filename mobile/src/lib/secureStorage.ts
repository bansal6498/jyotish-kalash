import * as SecureStore from 'expo-secure-store';

// Native: expo-secure-store (Android Keystore / iOS Keychain). See secureStorage.web.ts for the web.
export const secureStorage = {
  getItem: (key: string): Promise<string | null> => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string): Promise<void> => SecureStore.setItemAsync(key, value),
  removeItem: (key: string): Promise<void> => SecureStore.deleteItemAsync(key),
};
