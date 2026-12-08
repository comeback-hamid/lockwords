import { Redirect, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';

import { api } from '@/auth/boot';
import { useTabTap } from '@/feel/tab-tap';
import { useT } from '@/i18n';
import { preloadKai } from '@/kai-tab/preload';
import { loadOpenerSeen, markOpenerSeen, openerSeenToday, useOpenerSeenDay } from '@/kai-tab/opener-seen';
import { useOnboardingFinished } from '@/onboarding/finished';
import { startRoute } from '@/onboarding/flow';
import { clearReviewDot, useReviewDot } from '@/review/dot';
import { loadKaiNotice, useKaiNotice } from '@/review/kai-notice';
import { colors } from '@/theme/theme';

// V2 round 5 (Figma TB): Decks on the left, Review in the middle, Kai on the right. Profile is a round button on the
// Kai tab (src/app/profile.tsx). The app opens on Review: the start address (src/app/index.tsx) sends the learner there.
export default function TabsLayout() {
  const t = useT();
  // The tabs are the start route. Until onboarding is finished they send the user to O1.
  const finished = useOnboardingFinished();
  // The red dot on Review: new words wait there (a deck or a word was just made in the Kai chat). It goes away when
  // the learner opens the Review tab.
  const dot = useReviewDot();
  const path = usePathname();
  useTabTap(path); // V3: a gentle tap on every tab change
  const onReview = path === '/review';
  useEffect(() => {
    if (onReview && dot) void clearReviewDot();
  }, [onReview, dot]);
  // The dot on the Kai tab: Kai's message after a round waits (round 4). Read once when the tabs show; the Review tab
  // and the Kai tab read it again when it can change.
  const notice = useKaiNotice();
  useEffect(() => void loadKaiNotice(), []);
  // Round 5 (contract 13d): the server also says when Kai has something new (today's opener). Asked when the tab changes
  // and when the app comes to the front. A server without the route answers nothing: then only the message counts.
  const [kaiNew, setKaiNew] = useState(false);
  useEffect(() => {
    const ask = () =>
      Promise.resolve()
        .then(() => api.fetchKaiDot())
        .then(
        (d) => setKaiNew(d.dot),
        () => setKaiNew(false),
      );
    // Batch 0 (G27): Kai's chat and today's opener are read ahead, so the Kai tab opens with no wait.
    const ahead = () => path !== '/kai' && void preloadKai();
    void ask();
    ahead();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void ask();
      ahead();
    });
    return () => sub.remove();
  }, [path]);
  // Opening the Kai tab is enough for today's opener: its dot stays away for the rest of the review day (UX review
  // 2026-12-07, #5). Kai's message after a round keeps its dot until it is read.
  useOpenerSeenDay(); // draws again when the kept day changes
  useEffect(() => void loadOpenerSeen(), []);
  useEffect(() => {
    if (path === '/kai') markOpenerSeen();
  }, [path]);
  const kaiDot = (notice !== null || (kaiNew && !openerSeenToday())) && path !== '/kai';
  if (finished === null) return null; // read at start by the root layout; the splash screen still covers this
  if (!finished) return <Redirect href={startRoute(false)} />;
  // accessibilityLabel: on iOS the native tab keeps the name it was first given for screen readers, also after the
  // app language changes (the visible label does change). Giving it each time keeps the two the same (2026-12-02).
  return (
    // V3 tab icons (Figma Icons, Tab/*): full color when selected, gray lines when idle. They are pictures in their own
    // colors (assets/tabs, made by `npm run icons:v3`). The bar sets no icon color, so iOS draws them in their own
    // colors ("original" by default).
    // Android (Material tab bar): the pill behind the chosen icon is our light green, not the system's purple.
    <NativeTabs backgroundColor={colors.surface} labelStyle={{ default: { color: colors.muted }, selected: { color: colors.button } }} indicatorColor={colors.greenBg} rippleColor={colors.greenBg}>
      <NativeTabs.Trigger name="decks" accessibilityLabel={t('tabs.decks')}>
        <NativeTabs.Trigger.Label>{t('tabs.decks')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={{ default: require('../../../assets/tabs/decks-off.png'), selected: require('../../../assets/tabs/decks-on.png') }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="review" accessibilityLabel={t('tabs.review')}>
        <NativeTabs.Trigger.Label>{t('tabs.review')}</NativeTabs.Trigger.Label>
        {/* The red dot is part of the idle icon picture (review-dot.png): the system badge is bigger and its size
            cannot be changed (Hamid, 2026-11-24). It shows only while the tab is not selected. */}
        {dot && !onReview ? (
          <NativeTabs.Trigger.Icon src={require('../../../assets/tabs/review-dot.png')} renderingMode="original" />
        ) : (
          <NativeTabs.Trigger.Icon src={{ default: require('../../../assets/tabs/review-off.png'), selected: require('../../../assets/tabs/review-on.png') }} />
        )}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="kai" accessibilityLabel={kaiDot ? `${t('tabs.kai')}, ${t('review.done.kai')}` : t('tabs.kai')}>
        <NativeTabs.Trigger.Label>{t('tabs.kai')}</NativeTabs.Trigger.Label>
        {/* The same small dot as on Review (kai-dot.png). */}
        {kaiDot ? (
          <NativeTabs.Trigger.Icon src={require('../../../assets/tabs/kai-dot.png')} renderingMode="original" />
        ) : (
          <NativeTabs.Trigger.Icon src={{ default: require('../../../assets/tabs/kai-off.png'), selected: require('../../../assets/tabs/kai-on.png') }} />
        )}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
