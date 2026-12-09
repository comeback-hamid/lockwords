import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { t } from '@/i18n';
import { tell } from '@/platform/dialog';

import { supported } from './device';
import { reminderOn, turnOff, turnOn } from './sync';

// The Profile row "Daily word reminder". `on`: null = not known yet, or no reminders here (the browser): no row.
// On = the learner wants it and the phone allows it, read each time the page shows (the phone's Settings can change it).
export function useReminderSwitch(): { on: boolean | null; toggle(): void } {
  const [on, setOn] = useState<boolean | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (supported) void reminderOn().then(setOn, () => {});
    }, []),
  );
  const toggle = () => {
    if (on === null) return;
    if (on) {
      setOn(false);
      void turnOff();
      return;
    }
    void turnOn().then((result) => {
      setOn(result === 'on');
      // The phone does not allow notifications and cannot be asked again: say where to turn them on.
      if (result === 'blocked') tell(t('notifications.refused.title'), t('notifications.refused.message'));
    });
  };
  return { on, toggle };
}
