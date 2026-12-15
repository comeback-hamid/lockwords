import { Redirect, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';

import { api } from '@/auth/boot';
import { useTabTap } from '@/feel/tab-tap';
import { useT } from '@/i18n';
import { preloadPlan } from '@/decks/plan-cache';
import { dotShown, loadKaiDot, useKaiNoteReady } from '@/kai-tab/dot';
import { preloadKai } from '@/kai-tab/preload';
import { useAiPermission } from '@/onboarding/ai-permission';
import { useOnboardingFinished } from '@/onboarding/finished';
import { startRoute } from '@/onboarding/flow';
import { clearReviewDot, useReviewDot } from '@/review/dot';
import { loadKaiNotice, loadKaiNoticeRead, useKaiNoticeUnread } from '@/review/kai-notice';
import { useRound } from '@/review/round-store';
import { colors } from '@/theme/theme';

// V2 round 5 (Figma TB): Decks on the left, Review in the middle, Kai on the right. Profile is a round button on the
// Kai tab (src/app/profile.tsx). The app opens on Review: the start address (src/app/index.tsx) sends the learner there.
export default function TabsLayout() {
  const t = useT();
  // The tabs are the start route. Until onboarding is finished they send the user to O1.
  const finished = useOnboardingFinished();
  const aiAgreed = useAiPermission();
  // The red dot on Review: new words wait there (a deck or a word was just made in the Kai chat). It goes away when
  // the learner opens the Review tab.
  const dot = useReviewDot();
  const path = usePathname();
  useTabTap(path); // V3: a gentle tap on every tab change
  const onReview = path === '/review';
  useEffect(() => {
    if (onReview && dot) void clearReviewDot();
  }, [onReview, dot]);
  // The dot on the Kai tab (Kai chat step 1, Hamid 2026-12-14; it replaces the rule of 2026-12-08): today's note is
  // ready and not read (the server says so, `src/kai-tab/dot.ts`), or Kai's message after a round was not opened yet.
  // Never while the Kai tab is on screen. Both are asked for again when the tab changes and when the app comes to
  // the front.
  const unread = useKaiNoticeUnread();
  const noteReady = useKaiNoteReady();
  useEffect(() => void loadKaiNoticeRead(), []);
  useEffect(() => {
    // Until onboarding is finished this layout only sends the learner on, and no guest is signed in yet: every read
    // here came back as a 401 (four on each fresh install, real data 2026-12-15).
    if (finished !== true || aiAgreed === false) return;
    // Batch 0 (G27): Kai's chat and today's opener are read ahead, so the Kai tab opens with no wait.
    // Build 12 (item 105): the plan and its first decks too, so the Decks tab and a deck open with no loading line.
    const ahead = () => {
      if (path !== '/kai') void preloadKai();
      if (path !== '/decks') void preloadPlan(api);
    };
    void loadKaiNotice();
    if (path !== '/kai') void loadKaiDot();
    ahead();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void loadKaiNotice();
      if (path !== '/kai') void loadKaiDot();
      ahead();
    });
    return () => sub.remove();
  }, [path, finished, aiAgreed]);
  const kaiDot = (unread || noteReady) && path !== '/kai';
  const why = noteReady ? 'note' : 'notice';
  useEffect(() => {
    if (kaiDot) dotShown(why);
  }, [kaiDot, why]);
  // Figma V3 O14: the Day 1 card (the end of the very first round) fills the screen with no tab bar under it.
  const round = useRound();
  const dayOne = onReview && round.phase === 'end' && !!round.end?.dayOne;
  if (finished === null) return null; // read at start by the root layout; the splash screen still covers this
  if (!finished) return <Redirect href={startRoute(false)} />;
  if (aiAgreed === false) return <Redirect href="/ai-permission" />; // an older install or a login on a new phone: asked once
  // accessibilityLabel: on iOS the native tab keeps the name it was first given for screen readers, also after the
  // app language changes (the visible label does change). Giving it each time keeps the two the same (2026-12-02).
  return (
    // V3 tab icons (Figma Icons, Tab/*): full color when selected, gray lines when idle. They are pictures in their own
    // colors (assets/tabs, made by `npm run icons:v3`). The bar sets no icon color, so iOS draws them in their own
    // colors ("original" by default).
    // Android (Material tab bar): the pill behind the chosen icon is our light green, not the system's purple.
    <NativeTabs hidden={dayOne} backgroundColor={colors.surface} labelStyle={{ default: { color: colors.muted }, selected: { color: colors.button } }} indicatorColor={colors.greenBg} rippleColor={colors.greenBg}>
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
