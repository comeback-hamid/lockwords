import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { track } from '@/analytics';
import { Text } from '@/components/app-text';
import { ButtonPrimary, TextLink } from '@/components/button';
import { LockPhone } from '@/components/lock-phone';
import { PlantStage } from '@/components/plant-stage';
import { useT, type TextKey } from '@/i18n';
import { Kai, kaiSidePad, kaiSizeFor, type KaiState } from '@/kai/kai';
import { useWaves } from '@/kai/use-waves';
import { boldAfterColon } from '@/onboarding/intro-copy';
import { INTRO_DECKS, INTRO_LOCK_WORD, sampleWord } from '@/onboarding/sample-word';
import { useAnswers } from '@/onboarding/store';
import { SwipeDemo } from '@/onboarding/swipe-demo';
import { colors, green, layout, levelColors, lift, ochre, radius, sky, space, type } from '@/theme/theme';
import { byPlace, widgetPlace } from '@/widgets/how-to';

// Intro card 4: the time under each plant stage, seed to full bloom.
const PLANT_TIMES: TextKey[] = ['onboarding.intro.time.new', 'onboarding.intro.time.day', 'onboarding.intro.time.threeDays', 'onboarding.intro.time.week', 'onboarding.intro.time.month', 'onboarding.intro.time.mastered'];
type Copy = { head: TextKey; line?: TextKey; bold?: boolean };
// A function, so the platform is read when the screen draws.
// V3 batch 2 (Figma O0b to O0e): the welcome screen comes before them; card 4 is new, "Words grow like plants".
const copies = (): Copy[] => [
  // Card 1 says where the words show: lock screen (iPhone), home screen (Android, no lock screen widgets).
  { head: byPlace({ lock: 'onboarding.intro.lockTitle', home: 'onboarding.intro.lockTitleHome', none: 'onboarding.intro.lockTitle' }), line: 'onboarding.intro.lockLine' },
  { head: 'onboarding.intro.decksTitle', line: 'onboarding.intro.decksLine' },
  { head: 'onboarding.intro.swipeTitle', line: 'onboarding.intro.swipeLine', bold: true },
  { head: 'onboarding.intro.plantsTitle', line: 'onboarding.intro.plantsLine' },
];

// O0a: the welcome screen of a fresh install (V3). "Let's start" opens O1 ("What do you want to learn?"), and
// "I already have an account" the log in page. The four intro cards (O0b to O0e) come after the two language pages
// (b20-language-guess, Hamid 2026-12-12), at `/onboarding/cards` (./cards.tsx): swipe, or tap Next; the last button
// opens the level page. The cards are then in the learner's language, with a word of the language they learn.
export default function IntroScreen() {
  return <Intro welcome />;
}

export function Intro({ welcome }: { welcome: boolean }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  useEffect(() => track('onboarding_intro_card', { card: welcome ? 0 : page + 1 }), [welcome, page]); // analytics: 0 = the welcome screen
  // Hamid, 2026-12-12: a browser has no widget, so card 1 (the phone with a word on it) is left out there.
  const shown = widgetPlace() === 'none' ? [1, 2, 3] : [0, 1, 2, 3];
  const CARDS = shown.length;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [waves, wave] = useWaves();
  const { learning, speaks } = useAnswers();
  // The languages are picked before the cards; with none (a test, a deep link) the lock screen shows the Figma sample.
  const lock = learning ? sampleWord(learning, speaks) : INTRO_LOCK_WORD;

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setPage(Math.max(0, Math.min(CARDS - 1, Math.round(e.nativeEvent.contentOffset.x / width))));
  };
  const next = () => {
    if (page >= CARDS - 1) return router.push('/onboarding/level');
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
          <ButtonPrimary label={t('onboarding.welcome.start')} onPress={() => router.push('/onboarding/learning')} />
          <TextLink label={t('onboarding.welcome.haveAccount')} onPress={() => router.push('/welcome-back')} />
        </View>
      </View>
    );

  const pictures: ReactNode[] = [
    <View key="lock">
      {logo}
      <View style={[styles.phoneWrap, overhang(KAI_1)]}>
        <LockPhone word={lock.word} translation={lock.translation} height={PHONE_H} width={PHONE_W} stage={0} whole />
        <CornerKai testID="intro-kai-1" state="reading" at={KAI_1} />
      </View>
    </View>,
    <View key="decks" style={[styles.planWrap, overhang(KAI_2)]}>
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
              {/* Figma O0c (V3): only the deck already started has a bar; no level squares. */}
              {deck.started ? (
                <View testID="intro-deck-bar" style={styles.deckBar}>
                  <View style={[styles.deckBarFill, { width: `${deck.started * 100}%` }]} />
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </View>
      <CornerKai testID="intro-kai-2" state="idle" at={KAI_2} />
    </View>,
    <SwipeDemo key="swipe" />,
    <View key="plants" style={overhang(KAI_4)}>
      <View testID="intro-plants" style={styles.garden} accessible accessibilityLabel={t('onboarding.intro.plantsSpoken')}>
        <View style={styles.gardenRow}>
          {[0, 1, 2, 3, 4, 5].map((stage) => (
            <View key={stage} style={styles.gardenPlant}>
              {/* A review waters the word: a drop over every plant after the seed. */}
              <View style={[styles.drop, stage === 0 && styles.noDrop]} />
              <PlantStage testID="intro-plant" stage={stage} size={PLANT} hidden />
              {/* Build 12, item 82: when each stage comes, so the time between reviews is clear. */}
              <Text testID="intro-plant-time" style={[type.tab, styles.plantTime]}>
                {t(PLANT_TIMES[stage]!)}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {/* "Kai / Mastered": the proud mood has the heart. */}
      <CornerKai testID="intro-kai-4" state="proud" at={KAI_4} />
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
        {shown.map((n, i) => ({ copy: copies()[n]!, picture: pictures[n] })).map(({ copy, picture }, i) => (
          <View key={copy.head} testID={`intro-card-${i + 1}`} style={[styles.page, { width: width || layout.frameWidth }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
            <View style={styles.picture}>{picture}</View>
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
                {t(copy.head)}
              </Text>
              {copy.line ? <Line text={t(copy.line)} bold={copy.bold} /> : null}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessible accessibilityLabel={t('onboarding.intro.page', { page: page + 1, total: CARDS })}>
        {shown.map((n, i) => (
          <View key={n} testID={i === page ? 'intro-dot-on' : 'intro-dot'} style={[styles.dot, i === page && styles.dotOn]} />
        ))}
      </View>
      <View style={styles.footer}>
        <ButtonPrimary label={page >= CARDS - 1 ? t('onboarding.intro.start') : t('onboarding.intro.next')} onPress={next} />
      </View>
    </View>
  );
}

// The paper pictures of intro card 2's three decks, exported from Figma V3 O0c at 3x (56 pt squares).
const DECK_PICTURES = [require('../../../assets/intro/v3-deck-work.png'), require('../../../assets/intro/v3-deck-eating-out.png'), require('../../../assets/intro/v3-deck-trip.png')];
const DECK_ROW = 73;
const DECK_PICTURE = 56;

// Whole points per Kai unit (the spec's view box is 28 wide) keep the pixels crisp.
const HELLO_KAI = 308; // Figma O0a: Kai is about 200 wide
// Kai on the intro cards, from Figma: its height, and the gap from the picture's right and bottom edges to Kai's
// figure (negative = Kai sticks out over the edge). O0b phone 20..373 × 152..491, Kai 240..360 × 372..502;
// O0c plan 46..346 × 150..437, Kai 250..370 × 372..502; O0e card 20..373 × 170..430, Kai 250..361 × 380..500.
type KaiSpot = { tall: number; right: number; bottom: number };
// Build 12, item 80: the whole phone shows (it looked sunk into a slot); Kai stands at its bottom right corner.
const KAI_1: KaiSpot = { tall: 130, right: -6, bottom: -11 };
const KAI_2: KaiSpot = { tall: 130, right: -24, bottom: -65 };
const KAI_4: KaiSpot = { tall: 120, right: 12, bottom: -70 };
const DOT = 8;
const DOT_ON = 20;
const PHONE_H = 352; // a whole phone, about 1 : 2
const PHONE_W = 180;
const PHONE_ROOM = 76; // Kai's room to the right of the phone
const PLAN_W = 300; // Figma O0c
const GARDEN_H = 260; // Figma O0e
const LOGO_KAI = 28; // Figma O0a: the small sprout-head mark next to the name
const PLANT = 44; // Figma O0e: six plants in a row on the card
const DROP = 10;
const HILLS_HEIGHT = 200;
const SUN = 56;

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
  garden: { height: GARDEN_H, justifyContent: 'center', paddingBottom: space[24], paddingHorizontal: space[8], borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.06 },
  gardenRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  gardenPlant: { width: PLANT + space[8], alignItems: 'center', gap: space[12] },
  plantTime: { color: colors.text2, textAlign: 'center', minHeight: 2 * type.tab.lineHeight },
  drop: { width: DROP, height: DROP, borderTopLeftRadius: 0, borderTopRightRadius: DROP, borderBottomLeftRadius: DROP, borderBottomRightRadius: DROP, transform: [{ rotate: '45deg' }], backgroundColor: sky.drop, marginBottom: space[16] },
  noDrop: { opacity: 0 },
  phoneWrap: { width: PHONE_W + PHONE_ROOM, alignSelf: 'center' },
  planWrap: { width: PLAN_W, alignSelf: 'center' },
  plan: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sheet, backgroundColor: colors.surface, overflow: 'hidden', ...lift, shadowOpacity: 0.06 },
  band: { backgroundColor: colors.greenBg, padding: space[16], gap: space[8] },
  bar: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surface },
  barFill: { width: '14%', height: 6, borderRadius: radius.pill, backgroundColor: colors.button },
  deckRow: { flexDirection: 'row', alignItems: 'center', gap: space[16] - 2, paddingLeft: space[12], paddingRight: space[16], height: DECK_ROW },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  deckPicture: { width: DECK_PICTURE, height: DECK_PICTURE, borderRadius: radius.badge, backgroundColor: colors.canvas },
  deckBar: { width: 120, height: 6, borderRadius: radius.pill, backgroundColor: colors.chip },
  deckBarFill: { height: 6, borderRadius: radius.pill, backgroundColor: colors.button },
  deckText: { flex: 1, gap: space[8] },
  deckTitle: { textAlign: 'left' }, // next to its picture, over its squares, in every app language
  // Figma "Dots · 1 of 4": 8 pt dots, the lit one 20 wide, 20 pt above the button.
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[8], height: space[24], alignItems: 'center', marginBottom: space[12] },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill, backgroundColor: colors.line },
  dotOn: { width: DOT_ON, backgroundColor: colors.button },
  bold: { fontFamily: type.bodyStrong.fontFamily, color: colors.text },
  footer: { paddingHorizontal: layout.sideMargin, alignItems: 'center', gap: space[8] },
  hills: { marginBottom: space[16] },
  sun: { position: 'absolute', right: '14%', top: -SUN / 2, width: SUN, height: SUN, borderRadius: SUN / 2, backgroundColor: ochre.ochre },
});

// Kai over a picture's bottom right corner, placed as in Figma (see KAI_1).
function CornerKai({ testID, state, at }: { testID: string; state: KaiState; at: KaiSpot }) {
  return (
    <View testID={testID} pointerEvents="none" style={{ position: 'absolute', right: at.right - kaiSidePad(at.tall), bottom: at.bottom }}>
      <Kai state={state} size={kaiSizeFor(at.tall)} />
    </View>
  );
}
// Room under a picture for the part of Kai that sticks out, so Kai does not sit on the title.
const overhang = (at: KaiSpot) => ({ marginBottom: Math.max(0, -at.bottom - space[24]) });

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

// An intro card's line. What comes after a line's colon is bold ("Swipe right: **less review**", build 12, item 81).
// `bold` (card 3 only): the part after each line's colon is bold.
function Line({ text, bold: withBold }: { text: string; bold?: boolean }) {
  return (
    <Text style={[type.body, styles.muted, styles.center]}>
      {text.split('\n').map((line, i) => {
        const [lead, bold] = withBold ? boldAfterColon(line) : [line, ''];
        return (
          <Text key={i}>
            {i > 0 ? '\n' : ''}
            {lead}
            {bold ? <Text style={styles.bold}>{bold}</Text> : null}
          </Text>
        );
      })}
    </Text>
  );
}
