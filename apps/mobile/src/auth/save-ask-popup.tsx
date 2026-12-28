import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { track } from '@/analytics';
import { useMe } from '@/auth/me-store';
import { dueAsk, useSaveAskVersion } from '@/auth/save-ask';
import { LoginPopup } from '@/components/login-popup';
import { useT } from '@/i18n';

const onLogin = (path: string) => path.startsWith('/login') || path === '/welcome-back';

// The app's own asks to log in (docs/product.md 8), checked when the app opens and when it comes back:
// after a purchase the log in page itself; else, from the 2nd practice day, Kai's kind pop-up once a day (Figma V3 LA).
// The root layout mounts this only after onboarding. Rules: src/auth/save-ask-rule.ts.
// Never over an open log in page: Google's sheet sends the app to the back, and coming back is not a new open.
export function SaveAskPopup() {
  const t = useT();
  const router = useRouter();
  const me = useMe();
  const purchase = useSaveAskVersion(); // the paywall's hook was called
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!me) return;
    const check = () => {
      if (onLogin(path.current)) return;
      void dueAsk(me.isGuest).then((ask) => {
        if (onLogin(path.current)) return; // opened while we were reading
        if (ask === 'after_purchase') {
          path.current = '/login'; // at once: the router tells the new path a moment later
          track('login_ask_shown', { from: ask });
          router.push({ pathname: '/login', params: { from: ask } });
        } else if (ask === 'daily_ask') {
          track('login_ask_shown', { from: ask });
          setOpen(true);
        }
      });
    };
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [me, purchase, router]);

  if (!open || !me?.isGuest) return null;
  const answer = (yes: boolean) => {
    setOpen(false);
    track('login_ask_answered', { from: 'daily_ask', answer: yes ? 'log_in' : 'not_now' });
    if (yes) router.push({ pathname: '/login', params: { from: 'daily_ask' } });
  };
  return <LoginPopup testID="login-ask" kai title={t('login.ask.title')} body={t('login.ask.body')} yes={t('login.ask.yes')} no={t('login.ask.no')} onYes={() => answer(true)} onNo={() => answer(false)} />;
}
