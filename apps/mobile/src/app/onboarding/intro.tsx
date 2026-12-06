import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { LevelChain } from '@/components/level-chain';
import { LockPhone } from '@/components/lock-phone';
import { useT, type TextKey } from '@/i18n';
import { Kai } from '@/kai/kai';
import { useWaves } from '@/kai/use-waves';
import { INTRO_DECKS, INTRO_LOCK_WORD, sampleWord } from '@/onboarding/sample-word';
import { useAnswers } from '@/onboarding/store';
import { SwipeDemo } from '@/onboarding/swipe-demo';
import { colors, layout, levelColors, radius, space, type } from '@/theme/theme';

const CARDS = 4;
type Copy = { head: TextKey; line?: TextKey };
// A function, so the platform is read when the screen draws.
const copies = (): Copy[] => [
  { head: 'onboarding.intro.helloTitle' },
  // Android has no lock screen widgets: this card says home screen there (round 3, part E).
  { head: Platform.OS === 'android' ? 'onboarding.intro.lockTitleHome' : 'onboarding.intro.lockTitle', line: 'onboarding.intro.lockLine' },
  { head: 'onboarding.intro.decksTitle', line: 'onboarding.intro.decksLine' },
  { head: 'onboarding.intro.swipeTitle', line: 'onboarding.intro.swipeLine' },
];

// O0a to O0d: the four intro cards of a fresh install. Swipe, or tap Next. The last button opens O1.
export default function IntroScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [waves, wave] = useWaves();
  const { learning, speaks } = useAnswers();
  // Before a language is picked the lock screen shows the Figma sample; a learner who comes back sees their own.
  const lock = learning ? sampleWord(learning, speaks) : INTRO_LOCK_WORD;

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setPage(Math.max(0, Math.min(CARDS - 1, Math.round(e.nativeEvent.contentOffset.x / width))));
  };
  const next = () => {
    if (page >= CARDS - 1) return router.push('/onboarding/learning');
    setPage(page + 1);
    scroll.current?.scrollTo({ x: (page + 1) * width, animated: true });
  };

  const pictures: ReactNode[] = [
    <View key="hello" style={styles.hello}>
      <Kai state="greeting" playKey={waves} size={HELLO_KAI} onPress={wave} />
    </View>,
    <View key="lock">
      <View style={styles.logo}>
        <View style={styles.logoMark}>
          <View style={styles.logoBack} />
          <View style={styles.logoFront} />
        </View>
        <Text style={[type.bodyStrong, styles.ink]}>{t('common.appName')}</Text>
      </View>
      <View>
        <LockPhone word={lock.word} translation={lock.translation} height={300} />
        <View style={styles.cornerKai}>
          <Kai state="greeting" playKey={waves} size={SMALL_KAI} onPress={wave} />
        </View>
      </View>
    </View>,
    <View key="decks">
      <View testID="intro-plan" style={styles.plan}>
        <View style={styles.band}>
          <Text style={[type.bodyStrong, styles.ink]}>{t('onboarding.intro.planBand')}</Text>
          <View style={styles.bar}>
            <View style={styles.barFill} />
          </View>
        </View>
        {INTRO_DECKS.map((deck, i) => (
          <View key={deck.title} style={[styles.deckRow, i > 0 && styles.rowLine]}>
            <Image testID="intro-deck-picture" source={DECK_PICTURES[i]} style={styles.deckPicture} contentFit="cover" accessibilityElementsHidden importantForAccessibility="no" />
            <View style={styles.deckText}>
              <Text style={[type.calloutMedium, styles.ink, styles.deckTitle]}>{deck.title}</Text>
              <LevelChain stages={[...deck.stages]} start />
            </View>
          </View>
        ))}
      </View>
      <View style={styles.cornerKai}>
        <Kai state="idle" size={SMALL_KAI} />
      </View>
    </View>,
    <SwipeDemo key="swipe" />,
  ];

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) }]}>
      <ScrollView
        ref={scroll}
        testID="intro-cards"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onMomentumScrollEnd={onScrollEnd}
        style={styles.pages}>
        {copies().map((copy, i) => (
          <View key={copy.head} testID={`intro-card-${i + 1}`} style={[styles.page, { width: width || layout.frameWidth }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
            <View style={styles.picture}>{pictures[i]}</View>
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
                {t(copy.head)}
              </Text>
              {copy.line ? <Text style={[type.body, styles.muted, styles.center]}>{t(copy.line)}</Text> : null}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessible accessibilityLabel={t('onboarding.intro.page', { page: page + 1, total: CARDS })}>
        {copies().map((copy, i) => (
          <View key={copy.head} testID={i === page ? 'intro-dot-on' : 'intro-dot'} style={[styles.dot, i === page && styles.dotOn]} />
        ))}
      </View>
      <View style={styles.footer}>
        <ButtonPrimary label={page >= CARDS - 1 ? t('onboarding.intro.start') : t('onboarding.intro.next')} onPress={next} />
      </View>
    </View>
  );
}

// The drawings of intro card 3's three decks, exported from Figma O0c (the row's square deck picture).
const DECK_PICTURES = [require('../../../assets/intro/deck-work.png'), require('../../../assets/intro/deck-eating-out.png'), require('../../../assets/intro/deck-trip.png')];
const DECK_ROW = 72;

// Whole points per Kai unit (the spec's view box is 28 wide) keep the pixels crisp.
const HELLO_KAI = 308; // Figma O0a: Kai is about 200 wide
const SMALL_KAI = 112;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  pages: { flex: 1 },
  page: { paddingHorizontal: layout.sideMargin, justifyContent: 'center', gap: space[32] },
  picture: { minHeight: 340, justifyContent: 'center' },
  copy: { gap: space[8], minHeight: 120 },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  center: { textAlign: 'center' },
  hello: { alignItems: 'center' },
  logo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], marginBottom: space[16] },
  logoMark: { width: 24, height: 24 },
  logoBack: { position: 'absolute', left: 0, top: 0, width: 16, height: 16, borderRadius: 4, backgroundColor: colors.text },
  logoFront: { position: 'absolute', right: 0, bottom: 0, width: 16, height: 16, borderRadius: 4, backgroundColor: levelColors[3] },
  cornerKai: { position: 'absolute', right: -space[8], bottom: -space[16] },
  plan: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sheet, backgroundColor: colors.surface, overflow: 'hidden', marginHorizontal: space[16] },
  band: { backgroundColor: colors.greenBg, padding: space[16], gap: space[8] },
  bar: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surface },
  barFill: { width: '14%', height: 6, borderRadius: radius.pill, backgroundColor: colors.button },
  deckRow: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingRight: space[16], height: DECK_ROW },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  deckPicture: { width: DECK_ROW, height: DECK_ROW, backgroundColor: colors.canvas },
  deckText: { flex: 1, gap: space[8] },
  deckTitle: { textAlign: 'left' }, // next to its picture, over its squares, in every app language
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[8], height: space[24], alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: radius.pill, backgroundColor: colors.line },
  dotOn: { width: 16, backgroundColor: colors.button },
  footer: { paddingHorizontal: layout.sideMargin },
});
