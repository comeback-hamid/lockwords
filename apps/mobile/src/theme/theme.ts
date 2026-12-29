// Design tokens. Source: Figma V3 file r8NCAP58oDg6gIE0vaaFjl, page Foundations, variable collection "Paper notebook",
// modes Light (6004:0) and Dark (6058:0), read 2026-12-08. The V3 look is plain paper: no notebook lines.
// Rule: screens use these values only. No raw colors or sizes in components.
import { Appearance, Platform } from 'react-native';

// Dark mode (V3 batch 7) follows the phone. The colors are picked once, when the app starts; when the phone setting
// changes while the app is open, the app starts again in the new colors (src/theme/follow-phone.ts). So every screen's
// StyleSheet stays as it is. The browser stays light for now: its pages are drawn ahead of time, in light.
export type Scheme = 'light' | 'dark';
export const scheme: Scheme = Platform.OS !== 'web' && Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
const dark = scheme === 'dark';

// The V3 palette, by its Figma names. The older token names below point into it, so every screen gets the new look.
export const paper = {
  page: dark ? '#1b1d17' : '#f4eddc', // the screen behind everything
  sheet: dark ? '#25281f' : '#fffdf7', // cards, bars, buttons on paper
  sunk: dark ? '#15170f' : '#ebe3d0', // a pressed-in area: the progress track, the round speaker on a card
  line: dark ? '#383a2e' : '#e2d9c4',
  edge: dark ? '#4a4c3e' : '#d4c8ae', // a stronger line (not in Figma: one step past paper/line)
};
export const ink = {
  primary: dark ? '#f2ede0' : '#2a2a22',
  secondary: dark ? '#cbc5b4' : '#4e4c42',
  tertiary: dark ? '#a39e8f' : '#66625a',
  quiet: dark ? '#827d70' : '#8a8676', // not in Figma: between tertiary and line
  onGreen: dark ? '#13200f' : '#fffdf7',
};
export const green = {
  forest: dark ? '#7dbb6f' : '#356d31',
  deep: dark ? '#a9d69c' : '#24512a',
  leaf: dark ? '#8cc873' : '#7bb661',
  pale: dark ? '#2f4229' : '#d7e8c4',
  mint: dark ? '#232f1e' : '#eaf2df',
};
export const terra = { terracotta: dark ? '#e07a55' : '#c2532d', deep: dark ? '#f09b79' : '#a8431f', soft: dark ? '#4a2e24' : '#f6dccd' };
export const ochre = { ochre: '#e9b83a', butter: dark ? '#4a3d1c' : '#f6e3ad', deep: dark ? '#f2cf73' : '#7a5a0c' };
export const sky = { drop: dark ? '#7fb4cc' : '#9cc8dc' };
// The streak flame (Figma Review top bar): outer and inner flame. The same in both modes.
export const flame = { outer: '#e07a3e', inner: '#f2c14e' } as const;
// The drawn lock screen (Figma V3 O0b "Phone peek"): a dark green phone screen, white text, a see-through widget.
// The same in both modes: it is a picture of a phone.
export const lockScreen = { screen: '#24512a', frame: '#1d1d1b', text: '#ffffff', muted: 'rgba(255,255,255,0.72)', widget: 'rgba(255,255,255,0.14)' } as const;
// A shadow: ink on paper, black on dark (a light shadow would glow).
const shadowInk = dark ? '#000000' : ink.primary;

export const colors = {
  canvas: paper.page,
  pictureBackground: '#fbf7ee', // the warm off-white of every word picture (PICTURE_BACKGROUND on the server)
  surface: paper.sheet,
  chip: paper.sunk,
  line: paper.line,
  lineStrong: paper.edge,
  divider: paper.line,
  text: ink.primary,
  text2: ink.secondary,
  muted: ink.tertiary,
  subtle: ink.quiet,
  button: green.forest,
  buttonPressed: green.deep,
  greenText: green.deep,
  greenBg: green.mint,
  hard: terra.terracotta,
  hardTint: terra.soft,
  know: green.forest,
  knowTint: green.pale,
  easy: green.forest, // Got it
  tooEasy: ochre.deep, // Too easy (V3: ochre, Figma swipe stamp)
  tooEasyTint: ochre.butter,
  streak: terra.deep, // the streak number
  buttonEdge: dark ? 'rgba(242,237,224,0.15)' : 'rgba(42,42,34,0.15)',
  buttonLift: '#24512a', // Figma Paper/Button: the hard 3 pt edge under a primary button, the same in both modes
  white: dark ? ink.onGreen : '#ffffff', // text and icons on a green or terracotta fill (Figma ink/on-green on dark)
  black: '#000000',
  knobOff: dark ? ink.tertiary : '#ffffff', // a switch's knob while it is off (on dark a light knob, so it shows on the gray track)
};
// Colors that never change with the mode (the Sign in with Apple button, the drawn phone's island).
export const pure = { white: '#ffffff', black: '#000000' } as const;
// The "Continue with Apple" and "Continue with Google" buttons: the makers' own colors, never ours (checked 2026-12-15).
// Apple: only black or white, black on a light page and white on a dark one. Google: its light and its dark button.
export const signIn = {
  apple: dark ? { fill: pure.white, line: pure.white, text: pure.black } : { fill: pure.black, line: pure.black, text: pure.white },
  google: dark ? { fill: '#131314', line: '#8e918f', text: '#e3e3e3' } : { fill: pure.white, line: '#747775', text: '#1f1f1f' },
};

// Word level square: New + Stage 1..5.
// Round 5, part C: the bright confetti colors (Figma variables confetti/*), for the quick check's and the round card's
// confetti only. Everything else keeps the greens.
export const confettiColors = ['#2da44e', '#f2c12e', '#fb8f44', '#e85aad', '#54aeff', '#a475f9'] as const;

// V3: the plant stages (src/components/plant-stage.tsx) replace the level squares. These greens stay for the few
// accents that used them (badges, marks), in V3 greens.
export const levelColors = [paper.sunk, green.pale, dark ? '#4f7a43' : '#a9cf8f', green.leaf, green.forest, green.deep] as const;
// A new word (level 0) on the Progress page: the lightest green, one step under level 1, so the legend, the words map
// and the meadow tell new from learning (Hamid, 2026-11-25). The level square on a word card stays grey for a new word.
export const levelNew = green.mint;
// The one color of a word, everywhere (Hamid, 2026-11-25): the lightest green for a new word, the level's green
// for levels 1 to 5, and the darkest green for an "I know it" word (it is mastered).
export const levelColor = (stage: number, known = false): string => (known ? levelColors[5] : stage < 1 ? levelNew : (levelColors[stage] ?? levelColors[5]));

export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 24: 24, 32: 32, 48: 48 } as const;

// A control that cannot be used right now (Figma O9b: tiles once 5 are picked).
export const opacity = { disabled: 0.4 } as const;

// Figma radius/*: button 16, sheet 20, card 24, chip 999.
export const radius = { badge: 6, control: 16, sheet: 20, card: 24, pill: 999 } as const;

export const tabBarClearanceFor = (os: string) => (os === 'ios' ? 92 : 0);

export const layout = {
  frameWidth: 393,
  sideMargin: 20,
  buttonHeight: 56,
  minTapTarget: 44,
  kaiHeaderHeight: 176,
  // The iOS tab bar floats over the screen. A tab screen with a control at the bottom keeps this much room under it.
  // On Android and in a browser the tab bar is a normal bar under the screen, so nothing has to be kept free.
  tabBarClearance: tabBarClearanceFor(Platform.OS),
} as const;

// The word card (Figma: Flashcard, Flashcard · back, Flashcard · rules).
export const card = {
  // The picture's share of the card (Hamid, 2026-11-24): half on the front, a bit less on the back to leave room for the text.
  // V3 (Figma R1, R2): 290 of 539 on the front, 190 on the back.
  pictureFront: '54%',
  pictureBack: '35%',
  pictureBackLeast: '20%', // the back picture gives way to a long text, but never gets shorter than this
  stampTop: 153, // the swipe label, from the top of the card (V3: y 300 on the screen, Figma R3 to R5)
  kaiButton: 48, // the round Kai button on the back (V3, Figma "Kai button")
  kaiFace: 36,
  wordMaxWidth: 219, // the word's text; the level square sits left of it, on the first line
  wordLines: 2, // never more
  wordSizes: [44, 36, 30, 24], // the first that fits; line height = size + wordLineGap
  wordLineGap: 8,
  levelSquare: 18,
  plant: 44, // the plant stage's circle next to the word: as tall as the word (build 12, item 87)
  plantGap: 10,
  speakerFront: 44,
  speakerBack: 44,
  speakerInset: 24, // back: from the right edge
  peek: 12, // how far each card behind is in from the sides
  peekDrop: [4, 16], // how far each card behind shows under the card (Figma R1)
  swipeDistance: 90, // the label is full here, and a release past it sends the card off
  flipMs: 350,
  flyMs: 220,
} as const;

// The first-round tutorial (Figma V3 T1 to T5, Hamid 2026-12-14): one green tip, a big arrow, the card's nudge.
export const tutorial = {
  arrow: 88, // the big arrow's circle
  shortPhone: 700, // a window lower than this (iPhone SE) starts step 4's arrow above the card
  arrowBob: 8, // how far the arrow bobs toward the swipe
  bobMs: 1000,
  tipSize: 28, // Mona Sans SemiBold 28/33
  tipLine: 33,
  tipSmaller: [{ fontSize: 22, lineHeight: 26 }, { fontSize: 17, lineHeight: 22 }], // step 5, when one line has no room at 28
  tipRadius: 18,
  pointer: 12, // the tip's small triangle: half its width, and its height
  nudge: 38, // the card moves this far toward the swipe, then springs back
  nudgeUp: 36,
  tilt: 4, // degrees, left and right
  tease: 28, // degrees the card starts to turn on the tap step
  nudgeEveryMs: 2000,
  tapRing: 56,
  wave: 44, // the rings around Undo
  waveMost: 1.4, // how big a ring gets: it stays on the screen and under the practice clock (2026-12-15)
  waveMs: 1500,
  dot: 6,
  dotLong: 20,
} as const;

// Figma V3 card shadow (card · front: 0 14 blur 30, 15 %, and a 0 2 edge, 10 %): only on cards and sheets.
// Everything else uses a 1px line. React Native has one shadow; its radius is half of Figma's blur.
export const lift = {
  shadowColor: shadowInk,
  shadowOpacity: dark ? 0.35 : 0.15,
  shadowRadius: 15,
  shadowOffset: { width: 0, height: 14 },
} as const;


// Font names are the keys of `fonts` (src/theme/fonts.ts); the weight is in the name.
// letterSpacing in Figma is a percent of font size; here it is in points.
export const type = {
  display: { fontFamily: 'MonaSans_600SemiBold', fontSize: 96, lineHeight: 100, letterSpacing: -3.84 },
  wordXL: { fontFamily: 'MonaSans_600SemiBold', fontSize: 44, lineHeight: 52, letterSpacing: -1 }, // Paper/Word
  title: { fontFamily: 'MonaSans_600SemiBold', fontSize: 28, lineHeight: 34, letterSpacing: -0.5 }, // Paper/Title
  heading: { fontFamily: 'MonaSans_600SemiBold', fontSize: 20, lineHeight: 26, letterSpacing: -0.2 }, // Paper/Heading
  headline: { fontFamily: 'MonaSans_600SemiBold', fontSize: 22, lineHeight: 28 },
  body: { fontFamily: 'MonaSans_400Regular', fontSize: 16, lineHeight: 24 }, // Paper/Body
  bodyStrong: { fontFamily: 'MonaSans_600SemiBold', fontSize: 16, lineHeight: 24 }, // Paper/Body strong
  // Kai's chat bubbles, one step above body (Hamid, 2026-12-13: "make the font a bit bigger, just one size").
  bodyLarge: { fontFamily: 'MonaSans_400Regular', fontSize: 17, lineHeight: 25 },
  bodyLargeStrong: { fontFamily: 'MonaSans_600SemiBold', fontSize: 17, lineHeight: 25 },
  headlineSmall: { fontFamily: 'MonaSans_600SemiBold', fontSize: 17, lineHeight: 22 }, // Paper/Headline
  small: { fontFamily: 'MonaSans_400Regular', fontSize: 14, lineHeight: 20 }, // Paper/Small
  smallStrong: { fontFamily: 'MonaSans_500Medium', fontSize: 14, lineHeight: 20 }, // Paper/Small strong
  callout: { fontFamily: 'MonaSans_400Regular', fontSize: 15, lineHeight: 22 },
  calloutMedium: { fontFamily: 'MonaSans_500Medium', fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: 'MonaSans_400Regular', fontSize: 13, lineHeight: 18 },
  captionStrong: { fontFamily: 'MonaSans_600SemiBold', fontSize: 13, lineHeight: 18 },
  // No line height (Figma says 22): each font takes the line it needs, so the words stand in the middle of the button.
  // Vazirmatn (Persian, Arabic, Urdu) needs 27; in 22 the phone took the rest off the top and the words sat 4 pt too high.
  button: { fontFamily: 'MonaSans_600SemiBold', fontSize: 17 },
  tab: { fontFamily: 'MonaSans_500Medium', fontSize: 11, lineHeight: 13 },
  tabActive: { fontFamily: 'MonaSans_600SemiBold', fontSize: 11, lineHeight: 13 },
  label: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 12, lineHeight: 16, letterSpacing: 0.48 }, // Paper/Label (4%)
  labelTag: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 11, lineHeight: 16, letterSpacing: 0.66 },
  badge: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 12, lineHeight: 16 },
  score: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 36, lineHeight: 44 },
  bigNumber: { fontFamily: 'MonaSans_600SemiBold', fontSize: 40, lineHeight: 44, letterSpacing: -1 }, // Paper/Big number
  number: { fontFamily: 'MonaSans_600SemiBold', fontSize: 32, lineHeight: 38, letterSpacing: -0.8 }, // the day's two numbers on "See you tomorrow" (Figma E4)
  // Paper/Hand: Kai's handwritten notes.
  hand: { fontFamily: 'Caveat_700Bold', fontSize: 24, lineHeight: 28 },
  handSmall: { fontFamily: 'Caveat_400Regular', fontSize: 19, lineHeight: 22 },
  handTitle: { fontFamily: 'Caveat_700Bold', fontSize: 40, lineHeight: 44 }, // V3 big hand titles (O14 "Day 1 done!", O14b; round card RC, S1)
  stamp: { fontFamily: 'MonaSans_600SemiBold', fontSize: 32, lineHeight: 38, letterSpacing: 1 }, // V3 swipe stamp
  // The big time on a drawn lock screen (O2 Welcome phone, widgets page).
  lockClock: { fontFamily: 'MonaSans_500Medium', fontSize: 64, lineHeight: 72, letterSpacing: -1.28 },
  clock: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 64, lineHeight: 72, letterSpacing: -1.28 },
} as const;

// V3 batch 4: the Decks tab (Figma D1, D1c, D2) and the garden of plant stages (D1, Profile P1).
export const decksLook = {
  bandRadius: 28, // the plan band's bottom corners
  bandSide: 24,
  goalWidth: 236, // the goal line, left of Kai
  kai: 124,
  kaiSmall: 64, // the small bar (D1c); the live Kai draws inside a margin, so this shows him about 44 high
  smallRadius: 24,
  bar: 8,
  rowBar: 6, // a started deck's progress bar
  rowBarWidth: 208,
  rowRadius: 18,
  rowPicture: 60,
  rowPictureRadius: 12,
  rowGap: 10,
  listSide: 16,
  addRadius: 22, // "Add your own deck"
  addIcon: 18,
  plant: 40, // one stage of the garden
  gardenRadius: 16,
  shrinkAt: 120, // how far the list scrolls before the small bar starts to show
  shrinkOver: 80, // and over how many points it fades in
} as const;
// Figma Paper/Sheet: a deck row's soft shadow (0 1.5 blur 1.5, 14 %, and 0 3 blur 5, 8 %; RN has one shadow).
export const sheetShadow = { shadowColor: shadowInk, shadowOpacity: dark ? 0.3 : 0.12, shadowRadius: 2.5, shadowOffset: { width: 0, height: 2 }, elevation: 2 } as const;
// Figma: the goal line in the hand font (Caveat Bold 28 / 32).
// Caveat leans right past its own box, and iOS cuts what is outside: a hand-font text gets this much of its size as room
// on both sides (src/components/app-text.tsx).
export const handLean = 0.15;
export const goalType = { fontFamily: 'Caveat_700Bold', fontSize: 28, lineHeight: 32 } as const;

// paywall-v3 (Figma 6165:4405, 6166:4417, 6163:4438, 6188:4429). The drawn phone is the same in both modes: it is a
// picture of a phone; only its fade goes into the page's own color.
export const paywallLook = {
  side: 24,
  smallUnder: 740, // a screen lower than this (iPhone SE, mini with big bars) gets the small sizes
  phone: {
    width: 236, // the sizes below are for this width; the small phone is the same drawing, scaled
    smallWidth: 170,
    height: 290,
    smallScaleHeight: 284,
    frame: 8,
    radius: 44,
    screenRadius: 37,
    frameColor: '#141414',
    screen: ['rgba(41,92,77,1)', 'rgba(33,69,61,1)', 'rgba(107,77,51,1)'], // at 14, 54 and 86 %
    island: { width: 72, height: 20, top: 9 },
    widget: 'rgba(255,255,255,0.16)',
    widgetWidth: 96,
    widgetHeight: 62,
    widgetRadius: 16,
    fadeFrom: 206, // the phone melts into the page from here to its bottom
    // Android (paywall-android): a home screen. A punch-hole camera, the status bar, the widget, a row of app icons.
    home: { camera: 12, cameraTop: 10, statusSide: 16, widgetTop: 22, icon: 40, iconRadius: 12, iconGap: 12, iconsTop: 18, icon1: 'rgba(255,255,255,0.22)', icon2: 'rgba(255,255,255,0.14)' },
  },
  headWidth: 290,
  headTwoWidth: 320,
  headTwoSmallWidth: 275,
  check: 24,
  rowGap: 10,
  quoteWidth: 280,
  quoteRadius: 18,
  face: 32,
  mark: 44, // the round marks of the three days
  markSmall: 38,
  line: 4,
  dayHeight: 120, // from one mark to the next
  dayHeightSmall: 103,
  switchHeight: 56,
  track: { width: 46, height: 28, knob: 22, pad: 3 },
  fade: 24, // over the fixed bottom, small screens scroll under it
} as const;
export const paywallType = {
  headline: { fontFamily: 'MonaSans_600SemiBold', fontSize: 30, lineHeight: 34, letterSpacing: -0.5 },
  headlineSmall: { fontFamily: 'MonaSans_600SemiBold', fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
  headlineOneLine: { fontFamily: 'MonaSans_600SemiBold', fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  day: { fontFamily: 'MonaSans_600SemiBold', fontSize: 18, lineHeight: 24 },
  daySmall: { fontFamily: 'MonaSans_600SemiBold', fontSize: 16, lineHeight: 21 },
  quote: { fontFamily: 'MonaSans_500Medium', fontSize: 15, lineHeight: 20 },
  link: { fontFamily: 'MonaSans_400Regular', fontSize: 12, lineHeight: 16 },
  mark: { fontSize: 20, lineHeight: 26 },
  phoneClock: { fontFamily: 'MonaSans_600SemiBold', fontSize: 66, lineHeight: 72, letterSpacing: -2 },
  phoneLock: { fontSize: 11, lineHeight: 14 },
  phoneWord: { fontFamily: 'MonaSans_600SemiBold', fontSize: 15, lineHeight: 20 },
  phoneMeaning: { fontFamily: 'MonaSans_500Medium', fontSize: 13, lineHeight: 18 },
} as const;
