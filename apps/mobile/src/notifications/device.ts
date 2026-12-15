import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { t } from '@/i18n';

import { planTrialReminder, TRIAL_KIND } from './trial';

// The phone's side of the daily word reminder: the permission, the waiting notifications and a tap on one.
// Local notifications only, scheduled on the phone. No push token is ever asked for: Expo push and Firebase are
// blocked for many learners (AGENTS.md, "Network note"). The browser has `device.web.ts`, which does nothing.
export const supported = true;

// granted = we may show them; ask = the system has not asked the learner yet; denied = they said no (only the
// phone's Settings can change it).
export type Permission = 'granted' | 'ask' | 'denied';
export type Reminder = { title: string; body: string; at: Date; cardId: string };

const CHANNEL = 'daily-word';
const KIND = 'remember-word'; // marks our notifications, so a tap on any other one is not read as a word

function read(p: Notifications.NotificationPermissionsStatus): Permission {
  const ios = p.ios?.status;
  if (p.granted || ios === IosAuthorizationStatus.AUTHORIZED || ios === IosAuthorizationStatus.PROVISIONAL || ios === IosAuthorizationStatus.EPHEMERAL) return 'granted';
  return p.canAskAgain && ios !== IosAuthorizationStatus.DENIED ? 'ask' : 'denied';
}

// Android shows a notification only through a channel, and Android 13 shows its permission question only once a
// channel exists. The name is what the learner sees in the phone's Settings.
async function channel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: t('notifications.channel'), importance: AndroidImportance.DEFAULT });
}

export async function permission(): Promise<Permission> {
  return read(await Notifications.getPermissionsAsync());
}

// The system's own question. It shows once: after a no, only the phone's Settings can turn notifications on.
export async function askPermission(): Promise<Permission> {
  await channel();
  return read(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }));
}

export async function cancelAll(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await planTrialReminder(); // that one is not a word reminder: it stays
}

// Everything that waited is replaced, so the words are always the newest ones.
export async function replaceAll(list: Reminder[]): Promise<void> {
  await channel();
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const r of list) {
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body, data: { kind: KIND, cardId: r.cardId, url: `lockwords://review?first=${encodeURIComponent(r.cardId)}` } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
    });
  }
  await planTrialReminder();
}

// A reminder that comes while the app is open is not shown: the learner is practicing right now. The trial reminder is a
// promise, so it always shows.
export function quietInApp() {
  Notifications.setNotificationHandler({ 
    handleNotification: async (n) => {
      const show = n?.request?.content?.data?.kind === TRIAL_KIND;
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: false };
    },
  });
}

// A tap on a reminder, also the one that opened the app. `open` gets the word's card id.
export function onOpened(open: (cardId: string) => void): () => void {
  const take = (response: Notifications.NotificationResponse | null | undefined) => {
    const data = response?.notification.request.content.data as { kind?: unknown; cardId?: unknown } | undefined;
    if (data?.kind === KIND && typeof data.cardId === 'string') open(data.cardId);
  };
  try {
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      take(last);
      Notifications.clearLastNotificationResponse(); // read once: not again at the next start
    }
  } catch {
    // No tap to read.
  }
  const sub = Notifications.addNotificationResponseReceivedListener(take);
  return () => sub.remove();
}
