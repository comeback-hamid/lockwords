import { useRef, useState } from 'react';

import { LoginPopup } from '@/components/login-popup';
import { useT } from '@/i18n';

// "Use your saved progress?" (Figma P3g): asked when the login already has an account and this phone's guest has its
// own plan. `confirm()` waits for the answer; `popup` is drawn by the screen.
export function useSwitchQuestion() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const answer = useRef<(yes: boolean) => void>(() => {});
  const confirm = () =>
    new Promise<boolean>((resolve) => {
      answer.current = (yes) => (setOpen(false), resolve(yes));
      setOpen(true);
    });
  const popup = open ? <LoginPopup testID="login-switch" title={t('login.switch.title')} body={t('login.switch.body')} yes={t('login.switch.yes')} no={t('dialog.cancel')} onYes={() => answer.current(true)} onNo={() => answer.current(false)} /> : null;
  return { confirm, popup };
}
