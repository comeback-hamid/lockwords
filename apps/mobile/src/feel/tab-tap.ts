import { useEffect, useRef } from 'react';

import { tap } from '@/feel/haptics';

const TABS = ['/decks', '/review', '/kai'];

// V3 (docs/product.md 7.0, gentle vibrations): a soft tap when the learner moves to another tab. Not when the app opens
// on a tab, and not for a page opened over a tab (a deck, Profile).
export function useTabTap(path: string) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!TABS.includes(path)) return;
    if (last.current !== null && last.current !== path) tap('light');
    last.current = path;
  }, [path]);
}
