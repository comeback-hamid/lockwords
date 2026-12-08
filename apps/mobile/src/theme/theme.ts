// Design tokens. Source: Figma V3 file r8NCAP58oDg6gIE0vaaFjl, page Foundations, variable collection "Paper notebook",
// Light mode (read 2026-12-08). The V3 look is plain paper: no notebook lines.
// Rule: screens use these values only. No raw colors or sizes in components.
import { Platform } from 'react-native';

// The V3 palette, by its Figma names. The older token names below point into it, so every screen gets the new look.
export const paper = {
  page: '#f4eddc', // the screen behind everything
  sheet: '#fffdf7', // cards, bars, buttons on paper
  sunk: '#ebe3d0', // a pressed-in area: the progress track, the round speaker on a card
  line: '#e2d9c4',
  edge: '#d4c8ae', // a stronger line (not in Figma: one step darker than paper/line)
} as const;
export const ink = { primary: '#2a2a22', secondary: '#4e4c42', tertiary: '#66625a', quiet: '#8a8676', onGreen: '#fffdf7' } as const;
export const green = { forest: '#356d31', deep: '#24512a', leaf: '#7bb661', pale: '#d7e8c4', mint: '#eaf2df' } as const;
export const terra = { terracotta: '#c2532d', deep: '#a8431f', soft: '#f6dccd' } as const;
export const ochre = { ochre: '#e9b83a', butter: '#f6e3ad', deep: '#7a5a0c' } as const;
export const sky = { drop: '#9cc8dc' } as const;
// The streak flame (Figma Review top bar): outer and inner flame.
export const flame = { outer: '#e07a3e', inner: '#f2c14e' } as const;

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
  buttonEdge: 'rgba(42,42,34,0.15)',
  white: '#ffffff',
  black: '#000000',
} as const;

// Word level square: New + Stage 1..5.
// Round 5, part C: the bright confetti colors (Figma variables confetti/*), for the quick check's and the round card's
// confetti only. Everything else keeps the greens.
export const confettiColors = ['#2da44e', '#f2c12e', '#fb8f44', '#e85aad', '#54aeff', '#a475f9'] as const;

// V3: the plant stages (src/components/plant-stage.tsx) replace the level squares. These greens stay for the few
// accents that used them (badges, marks), in V3 greens.
export const levelColors = [paper.sunk, green.pale, '#a9cf8f', green.leaf, green.forest, green.deep] as const;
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
  stampTop: 153, // the swipe label, from the top of the card (V3: y 300 on the screen, Figma R3 to R5)
  kaiButton: 48, // the round Kai button on the back (V3, Figma "Kai button")
  kaiFace: 36,
  wordMaxWidth: 219, // the word's text; the level square sits left of it, on the first line
  wordLines: 2, // never more
  wordSizes: [44, 36, 30, 24], // the first that fits; line height = size + wordLineGap
  wordLineGap: 8,
  levelSquare: 18,
  plant: 40, // the plant stage next to the word (V3, Figma word + stage)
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

// Figma V3 card shadow (card · front: 0 14 blur 30, 15 %, and a 0 2 edge, 10 %): only on cards and sheets.
// Everything else uses a 1px line. React Native has one shadow; its radius is half of Figma's blur.
export const lift = {
  shadowColor: ink.primary,
  shadowOpacity: 0.15,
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
  headlineSmall: { fontFamily: 'MonaSans_600SemiBold', fontSize: 17, lineHeight: 22 }, // Paper/Headline
  small: { fontFamily: 'MonaSans_400Regular', fontSize: 14, lineHeight: 20 }, // Paper/Small
  smallStrong: { fontFamily: 'MonaSans_500Medium', fontSize: 14, lineHeight: 20 }, // Paper/Small strong
  callout: { fontFamily: 'MonaSans_400Regular', fontSize: 15, lineHeight: 22 },
  calloutMedium: { fontFamily: 'MonaSans_500Medium', fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: 'MonaSans_400Regular', fontSize: 13, lineHeight: 18 },
  captionStrong: { fontFamily: 'MonaSans_600SemiBold', fontSize: 13, lineHeight: 18 },
  button: { fontFamily: 'MonaSans_600SemiBold', fontSize: 17, lineHeight: 22 },
  tab: { fontFamily: 'MonaSans_500Medium', fontSize: 11, lineHeight: 13 },
  tabActive: { fontFamily: 'MonaSans_600SemiBold', fontSize: 11, lineHeight: 13 },
  label: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 12, lineHeight: 16, letterSpacing: 0.48 }, // Paper/Label (4%)
  labelTag: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 11, lineHeight: 16, letterSpacing: 0.66 },
  badge: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 12, lineHeight: 16 },
  score: { fontFamily: 'JetBrainsMono_500Medium', fontSize: 36, lineHeight: 44 },
  bigNumber: { fontFamily: 'MonaSans_600SemiBold', fontSize: 40, lineHeight: 44, letterSpacing: -1 }, // Paper/Big number
  // Paper/Hand: Kai's handwritten notes.
  hand: { fontFamily: 'Caveat_700Bold', fontSize: 24, lineHeight: 28 },
  handSmall: { fontFamily: 'Caveat_400Regular', fontSize: 19, lineHeight: 22 },
  handTitle: { fontFamily: 'Caveat_700Bold', fontSize: 40, lineHeight: 44 }, // V3 big hand titles (O14 "Day 1 done!", O14b)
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
  legendTick: 4,
  legendLine: 1.5,
  shrinkAt: 120, // how far the list scrolls before the small bar starts to show
  shrinkOver: 80, // and over how many points it fades in
} as const;
// Figma Paper/Sheet: a deck row's soft shadow (0 1.5 blur 1.5, 14 %, and 0 3 blur 5, 8 %; RN has one shadow).
export const sheetShadow = { shadowColor: ink.primary, shadowOpacity: 0.12, shadowRadius: 2.5, shadowOffset: { width: 0, height: 2 }, elevation: 2 } as const;
// Figma: the goal line in the hand font (Caveat Bold 28 / 32).
export const goalType = { fontFamily: 'Caveat_700Bold', fontSize: 28, lineHeight: 32 } as const;
