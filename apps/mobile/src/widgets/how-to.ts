import { Platform } from 'react-native';

import type { TextKey } from '@/i18n';

// How to add the widget, said on the one-time screen after the first round. iOS: the lock screen widget.
// Android phones have no lock screen widgets, so there it is the home screen widget.
export const widgetHowTo = (os: string = Platform.OS) =>
  os === 'android' ? 'Hold your home screen, tap Widgets, then add Lockwords.' : 'Hold your lock screen, tap Customize, then add Lockwords.';

// V2: the texts that say where the widget goes (the card on Review home, the Profile row, the how-to page and its
// three steps). The same rule: the lock screen on an iPhone, the home screen on Android.
type WidgetTexts = { title: TextKey; row: TextKey; steps: [TextKey, TextKey, TextKey] };
const LOCK_SCREEN: WidgetTexts = { title: 'review.widgetCard.title', row: 'profile.settings.widget', steps: ['profile.widget.stepOne', 'profile.widget.stepTwo', 'profile.widget.stepThree'] };
const HOME_SCREEN: WidgetTexts = { title: 'review.widgetCard.titleHome', row: 'profile.settings.widgetHome', steps: ['profile.widget.homeStepOne', 'profile.widget.homeStepTwo', 'profile.widget.homeStepThree'] };
export const widgetTexts = (os: string = Platform.OS): WidgetTexts => (os === 'android' ? HOME_SCREEN : LOCK_SCREEN);

// V3 (Figma page 5): a browser has no widgets, so web shows no widget setup: no card on Review home, no Profile row,
// no guide page.
export const widgetSetupShown = (os: string = Platform.OS) => os !== 'web';
