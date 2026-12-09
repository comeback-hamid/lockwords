import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { ButtonPrimary, TextLink } from '@/components/button';
import { LockPhone } from '@/components/lock-phone';
import { PlantStage } from '@/components/plant-stage';
import { useT, type TextKey } from '@/i18n';
import { Kai } from '@/kai/kai';
import { useWaves } from '@/kai/use-waves';
import { boldLead } from '@/onboarding/intro-copy';
import { INTRO_DECKS, INTRO_LOCK_WORD, sampleWord } from '@/onboarding/sample-word';
import { useAnswers } from '@/onboarding/store';
import { SwipeDemo } from '@/onboarding/swipe-demo';
import { colors, decksLook, green, layout, levelColors, lift, ochre, radius, sky, space, type } from '@/theme/theme';

const CARDS = 4;
type Copy = { head: TextKey; line?: TextKey };
// A function, so the platform is read when the screen draws.
// V3 batch 2 (Figma O0b to O0e): the welcome screen comes before them; card 4 is new, "Words grow like plants".
const copies = (): Copy[] => [
  // Android has no lock screen widgets: this card says home screen there (round 3, part E).
  { head: Platform.OS === 'android' ? 'onboarding.intro.lockTitleHome' : 'onboarding.intro.lockTitle', line: 'onboarding.intro.lockLine' },
  { head: 'onboarding.intro.decksTitle', line: 'onboarding.intro.decksLine' },
  { head: 'onboarding.intro.swipeTitle', line: 'onboarding.intro.swipeLine' },
  { head: 'onboarding.intro.plantsTitle', line: 'onboarding.intro.plantsLine' },
];

// O0a: the welcome screen of a fresh install (V3). Then O0b to O0e: the four intro cards. Swipe, or tap Next. The last
// button opens O1. "I already have an account" opens the log in page.
export default function IntroScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const [welcome, setWelcome] = useState(true);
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

  const logo = (
    <View style={styles.logo}>
      <Kai state="idle" size={LOGO_KAI} />
      <Text style={[type.heading, styles.logoName]}>{t('common.appName')}</Text>
    </View>
  );

  if (welcome)
    return (
      <View testID="intro-root" style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) }]}>
        <View style={styles.welcomeTop}>{logo}</View>
        <View style={styles.welcomeMiddle}>
          <View testID="welcome-kai">
            <Kai state="greeting" playKey={waves} size={HELLO_KAI} onPress={wave} />
          </View>
          <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
            {t('onboarding.welcome.title')}
          </Text>
        </View>
        <Hills />
        <View style={styles.footer}>
          <ButtonPrimary label={t('onboarding.welcome.start')} onPress={() => setWelcome(false)} />
          <TextLink label={t('onboarding.welcome.haveAccount')} onPress={() => router.push('/login')} />
        </View>
      </View>
    );

  const pictures: ReactNode[] = [
    <View key="lock">
      {logo}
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
              {/* Figma O0c, product 7.0: a progress bar only for a deck that is started; a new deck has none. */}
              {deck.progress > 0 ? (
                <View testID="intro-deck-bar" style={styles.deckBar}>
                  <View style={[styles.deckBarFill, { width: `${deck.progress * 100}%` }]} />
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </View>
      <View style={styles.cornerKai}>
        <Kai state="idle" size={SMALL_KAI} />
      </View>
    </View>,
    <SwipeDemo key="swipe" />,
    <View key="plants">
      <View testID="intro-plants" style={styles.garden} accessible accessibilityLabel={t('onboarding.intro.plantsSpoken')}>
        <View style={styles.gardenRow}>
          {[0, 1, 2, 3, 4, 5].map((stage) => (
            <View key={stage} style={styles.gardenPlant}>
              {/* A review waters the word: a drop over every plant after the seed. */}
              <View style={[styles.drop, stage === 0 && styles.noDrop]} />
              <PlantStage testID="intro-plant" stage={stage} size={PLANT} hidden />
            </View>
          ))}
        </View>
      </View>
      <View style={styles.plantsKai}>
        <Kai state="celebrate" size={SMALL_KAI} />
      </View>
    </View>,
  ];

  return (
    <View testID="intro-root" style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) + space[32] }]}>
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
              {copy.line ? <Line text={t(copy.line)} /> : null}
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
const LOGO_KAI = 28; // Figma O0a: the small sprout-head mark next to the name
const PLANT = 44; // Figma O0e: six plants in a row on the card
const DROP = 10;
const HILLS_HEIGHT = 200;
const SUN = 56;
const DOT = 8;
const DOT_ON = 20;
const DECK_BAR = 120; // Figma O0c: the started deck's bar under its name

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  pages: { flex: 1 },
  page: { paddingHorizontal: layout.sideMargin, justifyContent: 'center', gap: space[32] },
  picture: { minHeight: 340, justifyContent: 'center' },
  copy: { gap: space[8], minHeight: 120 },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  center: { textAlign: 'center' },
  logo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], marginBottom: space[16] },
  logoName: { color: colors.greenText },
  welcomeTop: { paddingTop: space[24] },
  welcomeMiddle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[24], paddingBottom: space[48] },
  plantsKai: { position: 'absolute', right: space[8], bottom: -SMALL_KAI * 0.75 },
  garden: { marginHorizontal: space[4], paddingTop: space[48], paddingBottom: space[48] + space[24], paddingHorizontal: space[12], borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.06 },
  gardenRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  gardenPlant: { alignItems: 'center', gap: space[12] },
  drop: { width: DROP, height: DROP, borderTopLeftRadius: 0, borderTopRightRadius: DROP, borderBottomLeftRadius: DROP, borderBottomRightRadius: DROP, transform: [{ rotate: '45deg' }], backgroundColor: sky.drop, marginBottom: space[16] },
  noDrop: { opacity: 0 },
  cornerKai: { position: 'absolute', right: -space[8], bottom: -space[16] },
  plan: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sheet, backgroundColor: colors.surface, overflow: 'hidden', marginHorizontal: space[16] },
  band: { backgroundColor: colors.greenBg, padding: space[16], gap: space[8] },
  bar: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surface },
  barFill: { width: '14%', height: 6, borderRadius: radius.pill, backgroundColor: colors.button },
  deckRow: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingRight: space[16], height: DECK_ROW },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  deckPicture: { width: DECK_ROW, height: DECK_ROW, backgroundColor: colors.canvas },
  deckText: { flex: 1, gap: space[8] },
  deckTitle: { textAlign: 'left' }, // next to its picture, over its bar, in every app language
  deckBar: { width: DECK_BAR, height: decksLook.rowBar, borderRadius: radius.pill, backgroundColor: colors.line, overflow: 'hidden' },
  deckBarFill: { height: decksLook.rowBar, borderRadius: radius.pill, backgroundColor: colors.button },
  bold: { fontFamily: type.bodyStrong.fontFamily, color: colors.text },
  // Figma "Dots · 1 of 4": 8 pt dots, the lit one 20 wide, 20 pt above the button.
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[8], height: space[24], alignItems: 'center', marginBottom: space[12] },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill, backgroundColor: colors.line },
  dotOn: { width: DOT_ON, backgroundColor: colors.button },
  footer: { paddingHorizontal: layout.sideMargin, alignItems: 'center', gap: space[8] },
  hills: { marginBottom: space[16] },
  sun: { position: 'absolute', right: '14%', top: -SUN / 2, width: SUN, height: SUN, borderRadius: SUN / 2, backgroundColor: ochre.ochre },
});

// Figma O0a: soft green hills over the buttons, and the sun. The hills are drawn on a 393 × 220 box and stretch to
// the width; the sun is a circle of its own, so it stays round.
function Hills() {
  return (
    <View style={[styles.hills, { height: HILLS_HEIGHT }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.sun} />
      <Svg width="100%" height="100%" viewBox="0 40 393 220" preserveAspectRatio="none">
        <Path d="M0 120 C 80 80, 170 90, 260 110 S 360 120, 393 100 L 393 260 L 0 260 Z" fill={green.mint} />
        <Path d="M0 150 C 90 120, 200 140, 280 150 S 360 150, 393 140 L 393 260 L 0 260 Z" fill={green.pale} />
        <Path d="M0 185 C 100 165, 210 180, 300 185 S 370 180, 393 175 L 393 260 L 0 260 Z" fill={levelColors[2]} />
        <Path d="M0 215 C 110 205, 220 215, 393 205 L 393 260 L 0 260 Z" fill={green.leaf} />
      </Svg>
    </View>
  );
}

// An intro card's line. Each line's lead up to its colon is bold, as in Figma O0d ("Swipe right: Got it, less review.").
function Line({ text }: { text: string }) {
  return (
    <Text style={[type.body, styles.muted, styles.center]}>
      {text.split('\n').map((line, i) => {
        const [lead, rest] = boldLead(line);
        return (
          <Text key={i}>
            {i > 0 ? '\n' : ''}
            {lead ? <Text style={styles.bold}>{lead}</Text> : null}
            {rest}
          </Text>
        );
      })}
    </Text>
  );
}
