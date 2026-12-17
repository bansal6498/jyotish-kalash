import { router, usePathname, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler } from 'react-native';

type Entry = { path: string; tab: string };

/** Footer tab roots (Profile is not one, so Back from it returns to where you opened it): arriving on one starts a fresh trail, like tapping a tab in any app. */
const TAB_ROOTS = new Set(['/', '/kundli', '/consult', '/shop']);
const MAX_TRAIL = 30;

let trail: Entry[] = [];

/** Where Back should go when the previous screen lives in a different tab (else null). */
function crossTabTarget(): string | null {
  const cur = trail[trail.length - 1];
  const prev = trail[trail.length - 2];
  return cur && prev && cur.tab !== prev.tab ? prev.path : null;
}

/**
 * Back for every header. Within a tab it pops that tab's stack; when the screen was opened from
 * another tab (Profile -> My Poojas, Home -> Matching) it returns to the screen it came from
 * instead of landing on the owning tab's first screen.
 */
export function goBack() {
  const target = crossTabTarget();
  if (target) {
    trail.pop();
    router.navigate(target as never);
  } else if (router.canGoBack()) {
    router.back();
  } else {
    router.navigate('/');
  }
}

/** Mount once inside the tabs layout: records the trail and wires Android hardware Back. */
export function useNavTrail() {
  const path = usePathname();
  const segments: string[] = useSegments();
  const tab = segments[2] ?? '';

  useEffect(() => {
    const top = trail[trail.length - 1];
    if (top?.path === path) return;
    if (TAB_ROOTS.has(path)) {
      trail = [{ path, tab }];
      return;
    }
    const seen = trail.map((e) => e.path).lastIndexOf(path);
    trail = seen >= 0 ? trail.slice(0, seen + 1) : [...trail, { path, tab }].slice(-MAX_TRAIL);
  }, [path, tab]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const target = crossTabTarget();
      if (!target) return false; // let the default handle it
      goBack();
      return true;
    });
    return () => sub.remove();
  }, []);
}
