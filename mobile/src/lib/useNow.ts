import { useEffect, useState } from 'react';

/** Current time in ms, updated every minute (for "now" markers such as the running Choghadiya). */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
