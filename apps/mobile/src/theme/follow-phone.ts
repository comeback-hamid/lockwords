import { reloadAppAsync } from 'expo';
import { useEffect } from 'react';
import { AppState, Appearance } from 'react-native';

import type { Scheme } from './theme';

const now = (): Scheme => (Appearance.getColorScheme() === 'dark' ? 'dark' : 'light');

/**
 * The app's colors are picked when it starts (theme.ts). When the phone switches between light and dark while the
 * app is open, the app starts again in the new colors. iOS flips the mode for a moment while the app goes to the
 * background (it draws both pictures for the app switcher), so a change counts only while the app is in front, or
 * when it comes back to the front with a mode that really changed.
 */
export function useFollowPhoneScheme(started: Scheme, reload: () => Promise<void> = reloadAppAsync) {
  useEffect(() => {
    let done = false;
    const check = () => {
      if (done || AppState.currentState !== 'active' || now() === started) return;
      done = true;
      void reload().catch(() => {
        done = false;
      });
    };
    const a = Appearance.addChangeListener(check);
    const s = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      a.remove();
      s.remove();
    };
  }, [started, reload]);
}
