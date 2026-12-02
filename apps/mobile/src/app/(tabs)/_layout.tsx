import { Redirect, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { NativeTabs } from 'expo-router/native-tabs';

import { useT } from '@/i18n';
import { useOnboardingFinished } from '@/onboarding/finished';
import { startRoute } from '@/onboarding/flow';
import { clearReviewDot, useReviewDot } from '@/review/dot';
import { colors } from '@/theme/theme';

// V2 (Figma Tab bar): Decks on the left, Review in the middle, Profile on the right. The app opens on Review:
// the start address (src/app/index.tsx) sends the learner there. The app opens on Review:
// the start address (src/app/index.tsx) sends the learner there.
export default function TabsLayout() {
  const t = useT();
  // The tabs are the start route. Until onboarding is finished they send the user to O1.
  const finished = useOnboardingFinished();
  // The red dot on Review: new words wait there (a deck or a word was just made in the Kai chat). It goes away when
  // the learner opens the Review tab.
  const dot = useReviewDot();
  const onReview = usePathname() === '/review';
  useEffect(() => {
    if (onReview && dot) void clearReviewDot();
  }, [onReview, dot]);
  if (finished === null) return null; // read at start by the root layout; the splash screen still covers this
  if (!finished) return <Redirect href={startRoute(false)} />;
  // accessibilityLabel: on iOS the native tab keeps the name it was first given for screen readers, also after the
  // app language changes (the visible label does change). Giving it each time keeps the two the same (2026-12-02).
  return (
    // Icon/24 glyphs as pictures (assets/tabs), muted when idle and green when selected.
    // Android (Material tab bar): the pill behind the chosen icon is our light green, not the system's purple.
    <NativeTabs backgroundColor={colors.surface} labelStyle={{ selected: { color: colors.text } }} iconColor={{ default: colors.muted, selected: colors.button }} indicatorColor={colors.greenBg} rippleColor={colors.greenBg}>
      <NativeTabs.Trigger name="decks" accessibilityLabel={t('tabs.decks')}>
        <NativeTabs.Trigger.Label>{t('tabs.decks')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={require('../../../assets/tabs/decks.png')} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="review" accessibilityLabel={t('tabs.review')}>
        <NativeTabs.Trigger.Label>{t('tabs.review')}</NativeTabs.Trigger.Label>
        {/* The red dot is part of the icon picture (assets/tabs/review-dot*.png, a small dot on the muted icon):
            the system badge is bigger and its size cannot be changed (Hamid, 2026-11-24). It shows only while the
            tab is not selected, so the picture keeps its own colors. */}
        {dot && !onReview ? (
          <NativeTabs.Trigger.Icon src={require('../../../assets/tabs/review-dot.png')} renderingMode="original" />
        ) : (
          <NativeTabs.Trigger.Icon src={require('../../../assets/tabs/review.png')} renderingMode="template" />
        )}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile" accessibilityLabel={t('tabs.profile')}>
        <NativeTabs.Trigger.Label>{t('tabs.profile')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={require('../../../assets/tabs/profile.png')} renderingMode="template" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
