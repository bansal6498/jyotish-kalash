import { Alert } from 'react-native';

/** Alert.alert on native. On the web (alert.web.ts) it falls back to the browser's dialogs. */
export const showAlert: typeof Alert.alert = (...args) => Alert.alert(...args);
