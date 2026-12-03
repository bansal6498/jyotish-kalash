import { Stack } from 'expo-router';
import { createContext, useContext } from 'react';
import { colors } from '@/theme';

const InTabsContext = createContext(false);

/** True inside a tab's stack, where the tab bar already covers the bottom safe area. */
export function useInTabs(): boolean {
  return useContext(InTabsContext);
}

/** Stack for one bottom tab, so screens opened from it keep the tab bar visible. */
export function TabStack() {
  return (
    <InTabsContext.Provider value>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </InTabsContext.Provider>
  );
}
