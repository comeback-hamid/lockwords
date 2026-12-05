import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { checkWidgets, setFakeInstalled } from '@/widgets/installed';

// Dev builds only: Maestro cannot add a real widget, so this address fakes iOS's answer, then opens the how-to page.
// lockwords://dev-widgets?set=lock | home | both | none ("real" asks iOS again). Release builds go to the start.
export default function DevWidgets() {
  const { set } = useLocalSearchParams<{ set?: string }>();
  const [ready, setReady] = useState(!__DEV__);
  useEffect(() => {
    if (!__DEV__) return;
    setFakeInstalled(set === 'real' || !set ? undefined : { lock: set === 'lock' || set === 'both', home: set === 'home' || set === 'both' });
    void checkWidgets().finally(() => setReady(true));
  }, [set]);
  if (!ready) return null;
  return <Redirect href={__DEV__ ? '/widget-how-to' : '/'} />;
}
