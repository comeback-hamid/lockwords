import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { track } from '@/analytics';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { Icon } from '@/components/icon';
import { useRowSide } from '@/components/row-side';
import { openPage, PRIVACY_URL, TERMS_URL } from '@/config/legal';
import { TESTIMONIALS_APPROVED } from '@/config/purchases';
import { isRightToLeft, useLanguage, useT } from '@/i18n';
import { askPermission, permission } from '@/notifications/device';
import { keepTrialReminder } from '@/notifications/trial';
import { answerPaywall, type PaywallAnswer, type PaywallFrom } from '@/paywall/open';
import { PaywallPhone } from '@/paywall/phone';
import { byPlace } from '@/widgets/how-to';
import { getStore } from '@/paywall/store';
import type { FailReason, Offer } from '@/paywall/store-types';
import { Testimonials } from '@/paywall/testimonials';
import { inText, shortDate, trialDates } from '@/paywall/trial-dates';
import { usePaywallWords } from '@/paywall/use-words';
import { tell } from '@/platform/dialog';
import { colors, green, ink, layout, ochre, paper, paywallLook, paywallType, radius, space, type } from '@/theme/theme';

// The paywall (openspec paywall-v3; Figma V3 6165:4405 and 6163:4438, small 6166:4417 and 6188:4429). Two steps on one
// page: what you get, then how the free week works. The X keeps the free plan. Every price and the free days come from
// the store; a learner whose free week is used up sees no "free" at all and buys on step 1.
// Line 1 names where the words show: the lock screen on an iPhone, the home screen on Android (paywall-android).
const lines = () => [byPlace({ lock: 'paywall.line.lockScreen', home: 'paywall.line.homeScreen', none: 'paywall.line.lockScreen' } as const), 'paywall.line.plan', 'paywall.line.words', 'paywall.line.time'] as const;
const DOT = '·';
const FROMS: readonly PaywallFrom[] = ['minutes_used', 'minutes_link', 'done_link', 'first_round'];

export default function PaywallScreen() {
  const t = useT();
  const language = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const small = height < paywallLook.smallUnder;
  const params = useLocalSearchParams<{ from?: string }>();
  const from = FROMS.find((f) => f === params.from) ?? 'minutes_used';
  const side = useRowSide();
  const rtl = isRightToLeft(language);
  const [step, setStep] = useState<1 | 2>(1);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remind, setRemind] = useState(true); // kept while the page is open: "off" stays off when step 2 shows again
  const [now] = useState(() => new Date());
  const words = usePaywallWords();
  const over = useRef(false);

  const load = useCallback(() => void getStore()?.offer().then(setOffer, () => setFailed(true)), []);
  // A link to this address where nothing can be sold (Android, the web): the app's start instead.
  const noStore = getStore() === null;
  useEffect(() => {
    if (noStore) router.replace('/');
    else {
      track('paywall_shown', { from });
      load();
    }
    return () => answerPaywall('closed'); // gone in any other way than our own buttons
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page
  }, []);
  useEffect(() => {
    if (!noStore) track('paywall_step_shown', { step, from });
  }, [step, from, noStore]);

  const leave = useCallback(
    (answer: PaywallAnswer) => {
      if (over.current) return;
      over.current = true;
      if (router.canGoBack()) router.back();
      else router.replace('/');
      answerPaywall(answer);
    },
    [router],
  );
  const close = useCallback(() => {
    if (over.current) return;
    track('paywall_closed', { from, step });
    leave('closed');
  }, [from, step, leave]);
  useEffect(() => {
    if (Platform.OS !== 'android') return; // only Android has a back button
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 2) setStep(1);
      else close();
      return true;
    });
    return () => sub.remove();
  }, [step, close]);

  const problem = (reason: FailReason) => {
    if (reason === 'offline') return tell(t('paywall.offline.title'), t('common.loadHint'));
    if (reason === 'not_allowed') return tell(t('paywall.notAllowed.title'), t('paywall.notAllowed.line'));
    tell(t('paywall.failed.title'), t('paywall.failed.line'));
  };

  const days = offer?.trialDays ?? null;
  const dates = trialDates(now, days ?? 0);

  async function buy() {
    const store = getStore();
    if (!store || !offer || busy) return;
    setBusy(true);
    track('paywall_trial_tapped', { product: offer.productId, trial: days !== null });
    const result = await store.buy().catch(() => ({ kind: 'failed', reason: 'other' }) as const);
    if (result.kind === 'bought') {
      track(result.trial ? 'trial_started' : 'purchase_done', { product: offer.productId, price: offer.amount, currency: offer.currency, from });
      if (result.trial && days !== null && remind) await planReminder(days, offer.price);
      return leave('purchased');
    }
    setBusy(false);
    if (result.kind === 'cancelled') return track('purchase_cancelled', { product: offer.productId });
    if (result.kind === 'waiting') {
      track('purchase_failed', { product: offer.productId, reason: 'waiting' });
      return tell(t('paywall.waiting.title'), t('paywall.waiting.line'));
    }
    track('purchase_failed', { product: offer.productId, reason: result.reason });
    problem(result.reason);
  }

  // The promised reminder, 2 days before the end. The phone's permission is asked now, when it was not asked before.
  async function planReminder(trialDays: number, price: string) {
    const { remindOn, endOn } = trialDates(new Date(), trialDays);
    let allowed = await permission().catch(() => 'denied' as const);
    if (allowed === 'ask') {
      track('notification_permission_asked');
      allowed = await askPermission().catch(() => 'denied' as const);
      track('notification_permission_answered', { granted: allowed === 'granted' });
    }
    // Kept also without the permission: turned on later in Settings, it is still planned.
    await keepTrialReminder({ title: t('notifications.trial.title'), body: t('notifications.trial.body', { date: shortDate(endOn, language), price: inText(price) }), at: remindOn });
    if (allowed !== 'granted') tell(t('notifications.refused.title'), t('paywall.reminderOff'));
    else track('notification_scheduled', { kind: 'trial' });
  }

  async function restore() {
    const store = getStore();
    if (!store || busy) return;
    setBusy(true);
    const result = await store.restore().catch(() => ({ kind: 'failed', reason: 'other' }) as const);
    if (result.kind === 'restored') {
      track('purchase_restored', { found: true });
      return leave('restored');
    }
    setBusy(false);
    if (result.kind === 'cancelled') return;
    if (result.kind === 'failed') {
      track('purchase_failed', { product: null, reason: result.reason });
      return problem(result.reason);
    }
    track('purchase_restored', { found: false });
    tell(t('paywall.nothing.title'), t('paywall.nothing.line'));
  }

  if (noStore) return <View style={styles.root} />;
  const free = days !== null;
  const price = inText(offer?.price ?? '');
  const startLabel = days === 7 ? t('paywall.startWeek') : t('paywall.startTrial');
  const quotes = TESTIMONIALS_APPROVED || __DEV__ || Updates.channel === 'preview';

  return (
    <View testID="paywall" style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView testID="paywall-scroll" style={styles.fill} contentContainerStyle={[styles.content, small && styles.contentSmall]} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        {step === 1 ? (
          <>
            <PaywallPhone words={words ?? []} small={small} now={now} />
            <Text accessibilityRole="header" style={[small ? paywallType.headlineOneLine : paywallType.headline, styles.ink, styles.center, small ? styles.headSmall : styles.head, rtl || small ? null : styles.narrow]}>
              {t('paywall.headline')}
            </Text>
            <View style={styles.lines}>
              {lines().map((line) => (
                <View key={line} style={[styles.line, side.row]}>
                  <View style={styles.check}>
                    <Icon name="check" color={ink.onGreen} />
                  </View>
                  <Text style={[type.calloutMedium, styles.ink, styles.fill, side.text]}>{t(line)}</Text>
                </View>
              ))}
            </View>
            {quotes ? <Testimonials /> : null}
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[small ? paywallType.headlineSmall : paywallType.headline, styles.ink, styles.wide, styles.headTwo, small && styles.headTwoSmall, rtl ? null : small ? styles.narrowTwoSmall : styles.narrowTwo]}>
              {t('paywall.remind.headline')}
            </Text>
            <View testID="paywall-days" style={styles.wide}>
              <Day small={small} mark="🔓" color={green.forest} title={t('paywall.today.title')} text={t('paywall.today.line')} />
              <Day small={small} mark="🔔" color={ochre.deep} title={t('paywall.day', { date: shortDate(dates.remindOn, language), day: dates.remindDay })} text={t('paywall.remindDay.line')} />
              <Day small={small} mark="⭐" color={ink.secondary} title={t('paywall.day', { date: shortDate(dates.endOn, language), day: days ?? 0 })} text={t('paywall.endDay.line', { price })} last />
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={t('paywall.switch')}
              accessibilityState={{ checked: remind }}
              onPress={() => {
                track('paywall_reminder_set', { on: !remind });
                setRemind(!remind);
              }}
              style={[styles.switch, side.row]}>
              <Text style={[type.bodyStrong, styles.ink, styles.fill, side.text]}>{t('paywall.switch')}</Text>
              <View style={[styles.track, remind ? styles.trackOn : styles.trackOff]}>
                <View style={[styles.knob, remind ? styles.knobOn : styles.knobOff]} />
              </View>
            </Pressable>
          </>
        )}
      </ScrollView>
      <View testID="paywall-bottom" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space[8]) }]}>
        <Svg style={styles.fade} width="100%" height={paywallLook.fade} pointerEvents="none">
          <Defs>
            <LinearGradient id="paywall-bottom-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={paper.page} stopOpacity={0} />
              <Stop offset="1" stopColor={paper.page} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#paywall-bottom-fade)" />
        </Svg>
        {failed ? (
          <>
            <Text accessibilityRole="alert" style={[type.callout, styles.soft, styles.center]}>
              {t('paywall.loadFailed')} {t('common.loadHint')}
            </Text>
            <ButtonPrimary
              label={t('common.tryAgain')}
              onPress={() => {
                setFailed(false);
                load();
              }}
            />
          </>
        ) : step === 1 ? (
          <>
            <Text testID="paywall-price" style={[type.callout, styles.soft, styles.center]}>
              {offer ? (free ? t('paywall.price', { days: days ?? 0, price }) : t('paywall.priceNoTrial', { price })) : ' '}
            </Text>
            <ButtonPrimary
              label={offer && !free ? t('paywall.getPro') : t('common.continue')}
              disabled={!offer || busy}
              onPress={() => {
                if (!free) return void buy();
                track('paywall_continue_tapped');
                setStep(2);
              }}
            />
          </>
        ) : (
          <>
            <Text style={[paywallType.quote, styles.strong, styles.center]}>{t('paywall.noPayment')}</Text>
            <Text testID="paywall-price" style={[type.caption, styles.soft, styles.center]} numberOfLines={1} adjustsFontSizeToFit>
              {offer?.weekPrice ? t('paywall.priceWeek', { days: days ?? 0, price, week: inText(offer.weekPrice) }) : t('paywall.price', { days: days ?? 0, price })}
            </Text>
            <ButtonPrimary label={startLabel} disabled={busy} onPress={() => void buy()} />
          </>
        )}
        <View style={[styles.links, side.row]}>
          <SmallLink label={t('paywall.restore')} onPress={() => void restore()} disabled={busy} />
          <Text style={[paywallType.link, styles.soft]}>{DOT}</Text>
          <SmallLink label={t('paywall.terms')} link onPress={() => openPage(TERMS_URL)} />
          <Text style={[paywallType.link, styles.soft]}>{DOT}</Text>
          <SmallLink label={t('paywall.privacy')} link onPress={() => openPage(PRIVACY_URL)} />
        </View>
      </View>
      {step === 2 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => setStep(1)} disabled={busy} style={[styles.corner, styles.left, { top: insets.top }]}>
          <Icon name="back" size={24} color={ink.primary} />
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={close} disabled={busy} style={[styles.corner, styles.right, { top: insets.top }]}>
        <Icon name="close" size={24} color={ink.secondary} />
      </Pressable>
    </View>
  );
}

// One day of the free week: its round mark, the line down to the next one, its title and text.
function Day({ mark, color, title, text, small, last = false }: { mark: string; color: string; title: string; text: string; small: boolean; last?: boolean }) {
  const side = useRowSide();
  const size = small ? paywallLook.markSmall : paywallLook.mark;
  return (
    <View style={[styles.day, side.row, last ? null : { minHeight: small ? paywallLook.dayHeightSmall : paywallLook.dayHeight }]}>
      <View style={[styles.marks, { width: size }]}>
        <View style={[styles.mark, { width: size, height: size, backgroundColor: color }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[paywallType.mark, styles.center]}>{mark}</Text>
        </View>
        {last ? null : <View style={styles.path} />}
      </View>
      <View style={[styles.fill, styles.dayText]}>
        <Text style={[small ? paywallType.daySmall : paywallType.day, styles.ink, side.text]}>{title}</Text>
        <Text style={[small ? type.caption : type.callout, styles.soft, side.text]}>{text}</Text>
      </View>
    </View>
  );
}

function SmallLink({ label, onPress, disabled = false, link = false }: { label: string; onPress(): void; disabled?: boolean; link?: boolean }) {
  return (
    <Pressable accessibilityRole={link ? 'link' : 'button'} accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={Platform.OS === 'web' ? 0 : space[12]} style={styles.smallLink}>
      <Text style={[paywallType.link, styles.soft]}>{label}</Text>
    </Pressable>
  );
}

const track0 = paywallLook.track;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: paper.page },
  fill: { flex: 1 },
  content: { alignItems: 'center', paddingHorizontal: paywallLook.side, paddingBottom: paywallLook.fade },
  contentSmall: { paddingBottom: paywallLook.fade + space[8] },
  ink: { color: ink.primary },
  soft: { color: ink.secondary },
  strong: { color: green.forest, fontFamily: type.bodyStrong.fontFamily },
  center: { textAlign: 'center' },
  wide: { alignSelf: 'stretch' },
  // Two even lines, as in Figma ("Let’s make these / words stick").
  narrow: { maxWidth: paywallLook.headWidth },
  narrowTwo: { maxWidth: paywallLook.headTwoWidth },
  narrowTwoSmall: { maxWidth: paywallLook.headTwoSmallWidth },
  head: { marginTop: -28, marginBottom: space[16] }, // the headline stands on the phone's faded foot
  headSmall: { marginTop: space[4], marginBottom: space[12] },
  headTwo: { marginTop: layout.minTapTarget + space[8], marginBottom: space[32] },
  headTwoSmall: { marginTop: layout.minTapTarget, marginBottom: space[16] },
  lines: { alignSelf: 'stretch', gap: paywallLook.rowGap, marginBottom: space[16] },
  line: { alignItems: 'center', gap: space[12] },
  check: { width: paywallLook.check, height: paywallLook.check, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: green.forest },
  day: { gap: space[16] },
  marks: { alignItems: 'center' },
  mark: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  path: { flex: 1, width: paywallLook.line, backgroundColor: green.forest, opacity: 0.25 },
  dayText: { paddingBottom: space[12] },
  switch: { alignSelf: 'stretch', minHeight: paywallLook.switchHeight, alignItems: 'center', gap: space[12], marginTop: space[12], paddingHorizontal: space[16], borderRadius: radius.control, backgroundColor: paper.sheet },
  track: { width: track0.width, height: track0.height, borderRadius: radius.pill, justifyContent: 'center', paddingHorizontal: track0.pad },
  trackOn: { backgroundColor: colors.button },
  trackOff: { backgroundColor: colors.lineStrong },
  knob: { width: track0.knob, height: track0.knob, borderRadius: radius.pill, backgroundColor: colors.white },
  knobOn: { alignSelf: 'flex-end' },
  knobOff: { alignSelf: 'flex-start', backgroundColor: colors.knobOff },
  bottom: { paddingHorizontal: paywallLook.side, paddingTop: space[4], gap: space[4], backgroundColor: paper.page },
  fade: { position: 'absolute', left: 0, right: 0, top: -paywallLook.fade },
  links: { alignItems: 'center', justifyContent: 'center', gap: space[8], marginTop: space[4] },
  smallLink: { minHeight: 28, justifyContent: 'center' },
  corner: { position: 'absolute', width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  left: { left: space[8] },
  right: { right: space[12] },
});
