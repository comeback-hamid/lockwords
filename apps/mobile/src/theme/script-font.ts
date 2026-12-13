import { Platform, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

// One font rule for every language (Hamid, 2026-11-25). The app's font, Mona Sans, has Latin letters only. Before
// this rule every other script fell back by accident: the wrong weight, and Persian in a font nobody picked.
//
// - Latin (English, Spanish, French, German, Italian, Portuguese, Turkish…): Mona Sans, as in Figma.
// - Arabic script (Persian, Arabic, Urdu…): Vazirmatn, the same three weights. It is made for Persian first and
//   also has Latin letters, so a mixed line stays in one font.
// - Every other script (Russian, Greek, Chinese, Japanese, Korean, Hebrew, Hindi, Thai…): the phone's own font for
//   that script, at the same weight. Those fonts are made by the phone's maker for exactly these scripts, and
//   bundling our own would add many megabytes per language.
export type Script = 'latin' | 'arabic' | 'other';

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]/;
// Letters of any script that Mona Sans does not have: Greek and Cyrillic up to the end of the old scripts, then
// Chinese, Japanese, Korean and their full-width forms, and Hebrew letters joined with their points. Signs, arrows
// and emoji are not letters.
const NOT_LATIN = /[Ͱ-᷿Ⰰ-ⷿ⺀-퟿豈-﫿\uFB1D-\uFB4F＀-￯]/;

export const scriptOf = (text: string): Script => (ARABIC.test(text) ? 'arabic' : NOT_LATIN.test(text) ? 'other' : 'latin');

// Mona Sans weight → the same weight in the other fonts.
const WEIGHTS: Record<string, { arabic: string; weight: '400' | '500' | '600' }> = {
  MonaSans_400Regular: { arabic: 'Vazirmatn_400Regular', weight: '400' },
  MonaSans_500Medium: { arabic: 'Vazirmatn_500Medium', weight: '500' },
  MonaSans_600SemiBold: { arabic: 'Vazirmatn_600SemiBold', weight: '600' },
};
const SYSTEM_FONT = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' });

// What to add to a text style so this text is drawn in the right font for its script. Nothing for Latin text and
// for styles that are not Mona Sans (the mono labels are always English).
export function fontFor(text: string, style: StyleProp<TextStyle>): TextStyle | null {
  const script = scriptOf(text);
  if (script === 'latin') return null;
  const family = StyleSheet.flatten(style)?.fontFamily;
  const match = family ? WEIGHTS[family] : undefined;
  if (!match) return null;
  // Letter spacing pulls joined letters apart, so it is off for these scripts.
  return script === 'arabic' ? { fontFamily: match.arabic, letterSpacing: 0 } : { fontFamily: SYSTEM_FONT, fontWeight: match.weight, letterSpacing: 0 };
}

// The small labels (`type.label`, `labelTag`, `badge`) are JetBrains Mono, which has no Arabic, Persian or Hebrew
// letters, and their letter spacing pulls joined letters apart («سـخـتـه», build 23). A label in the Arabic script is
// drawn in Vazirmatn, one in any other non-Latin script in the phone's font, both with no letter spacing. Nothing for a
// Latin label or a style that is not mono. Use it for every label text that does not go through the app's `Text`
// (an `Animated.Text`).
const LABEL_WEIGHTS: Record<string, { arabic: string; weight: '500' | '600' }> = {
  JetBrainsMono_500Medium: { arabic: 'Vazirmatn_500Medium', weight: '500' },
  JetBrainsMono_700Bold: { arabic: 'Vazirmatn_600SemiBold', weight: '600' },
};
export function labelFontFor(text: string, style: StyleProp<TextStyle>): TextStyle | null {
  const script = scriptOf(text);
  if (script === 'latin') return null;
  const match = LABEL_WEIGHTS[StyleSheet.flatten(style)?.fontFamily ?? ''];
  if (!match) return null;
  return script === 'arabic' ? { fontFamily: match.arabic, letterSpacing: 0 } : { fontFamily: SYSTEM_FONT, fontWeight: match.weight, letterSpacing: 0 };
}

// Build 12 feedback, item 85: the top of some words was cut by about two rows of pixels, mostly Persian (the dot of
// ف, the top of ک and آ) and also English (tall letters and accents in a tight line). iOS clips a text at its own box,
// and a line that is not much taller than its font puts the tops of the letters outside that box. So every text gets a
// little room above its first line, and gives the same room back as a negative margin: the letters are drawn whole and
// nothing on the screen moves. A text with its own background or border keeps its box (the room would show).
const TOP_ROOM = { latin: 0.12, arabic: 0.3, other: 0.25 } as const;
export function topRoom(text: string, style: StyleProp<TextStyle>): TextStyle | null {
  if (Platform.OS === 'web') return null; // a browser never clips a line box
  const flat = StyleSheet.flatten(style);
  const size = flat?.fontSize;
  if (!size || !text) return null;
  if (flat.backgroundColor !== undefined || flat.borderWidth !== undefined || flat.borderTopWidth !== undefined) return null;
  const room = Math.ceil(size * TOP_ROOM[scriptOf(text)]);
  const padOwn = flat.paddingTop ?? flat.paddingVertical ?? flat.padding ?? 0;
  const marginOwn = flat.marginTop ?? flat.marginVertical ?? flat.margin ?? 0;
  if (typeof padOwn !== 'number' || typeof marginOwn !== 'number') return null; // 'auto' or a percent keeps its meaning
  const pad = padOwn;
  const margin = marginOwn;
  return { paddingTop: pad + room, marginTop: margin - room };
}
