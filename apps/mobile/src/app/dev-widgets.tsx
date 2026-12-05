import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { checkWidgets, setFakeInstalled } from '@/widgets/installed';

// Dev builds only: Maestro cannot add a real widget, so this address fakes iOS's answer, then goes back to the page
// it was opened over (the how-to page changes in place). lockwords://dev-widgets?set=lock | home | both | none;
// "real" asks iOS again. Release builds only go to the start.
export default function DevWidgets() {
  const { set } = useLocalSearchParams<{ set?: string }>();
  const router = useRouter();
  useEffect(() => {
    const leave = () => (router.canGoBack() ? router.back() : router.replace('/widget-how-to'));
    if (!__DEV__) return void router.replace('/');
    setFakeInstalled(set === 'real' || !set ? undefined : { lock: set === 'lock' || set === 'both', home: set === 'home' || set === 'both' });
    void checkWidgets().finally(leave);
  }, [router, set]);
  return null;
}
