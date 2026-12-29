import { Children, type ComponentProps } from 'react';
import { Text as NativeText, Platform, StyleSheet, type TextStyle } from 'react-native';

import { isRtl, startsLeftToRight } from '@/components/chat/direction';
import { isRightToLeft, useLanguage } from '@/i18n';
import { LTR } from '@/platform/left-to-right';
import { fontFor, labelFontFor, topRoom } from '@/theme/script-font';
import { handLean } from '@/theme/theme';

// The Text every screen uses (import { Text } from '@/components/app-text', never from 'react-native').
// It does two things for the app's own texts, which can be in 24 languages (src/i18n):
// - the font of the text's script (src/theme/script-font.ts): Mona Sans has Latin letters only;
// - when the app is in Persian, Arabic, Urdu or Hebrew: text with no alignment of its own is right-aligned. A text
//   that is itself mostly Persian, Arabic, Urdu or Hebrew is right-aligned in any app language.
//   Centered text stays centered, and a text with a side of its own keeps it, but both are read right to left too:
//   "Kai با AI کار می‌کنه" begins with a Latin letter, and the phone put its words in the wrong order (Hamid, 2026-12-15).
//   Layouts are not mirrored in this version (docs/tech-debt.md).
// Caveat (the hand font) leans right: iOS cut the last letter ("Day 1 done!" lost its "!"). Room on both sides keeps
// centered text centered. A text with its own side padding keeps it.
// Android cuts at the text, not at its padding ("Day 1 done!" had half a "!"), so there the room is a hard space on both
// sides, inside the text (0.24 of the size in Caveat), also when the text has a padding of its own. Screen readers and
// test tools get the text without it.
const HARD_SPACE = '\u00A0';
function handRoom(style: ComponentProps<typeof NativeText>['style']): TextStyle | null {
  const flat = StyleSheet.flatten(style);
  if (!flat?.fontFamily?.startsWith('Caveat')) return null;
  if (flat.padding !== undefined || flat.paddingHorizontal !== undefined || flat.paddingLeft !== undefined || flat.paddingRight !== undefined) return null;
  return { paddingHorizontal: Math.ceil((flat.fontSize ?? 14) * handLean) };
}

// `LTR`: on a mirrored Android phone "right" would be drawn on the left (src/platform/left-to-right.ts).
const RIGHT: TextStyle = { textAlign: 'right', ...LTR };
const RIGHT_TO_LEFT: TextStyle = { textAlign: 'right', writingDirection: 'rtl', ...LTR };
const READ_RIGHT_TO_LEFT: TextStyle = { writingDirection: 'rtl' };
// Android does not know `writingDirection`: it goes by the first letter. This invisible letter is a right-to-left one.
const RIGHT_TO_LEFT_MARK = '\u200F';

export function Text({ style, children, ...rest }: ComponentProps<typeof NativeText>) {
  const rightToLeft = isRightToLeft(useLanguage());
  const text = Children.toArray(children)
    .filter((c) => typeof c === 'string' || typeof c === 'number')
    .join('');
  const flat = StyleSheet.flatten(style);
  const own = flat?.textAlign;
  const free = own === undefined || own === 'auto';
  // An English text in a Persian app (a name, a text with no translation) moves to the right but is still read left to right.
  // A Persian text in an English app (a translation from the server) is right-aligned too (walkthrough 2026-12-08).
  const rtlText = isRtl(text);
  const ownDirection = flat?.writingDirection !== undefined;
  const side = !free ? (rtlText && !ownDirection ? READ_RIGHT_TO_LEFT : null) : rtlText ? RIGHT_TO_LEFT : rightToLeft ? RIGHT : null;
  const hand = handRoom(style);
  const spaced = Platform.OS === 'android' && text !== '' && flat?.fontFamily?.startsWith('Caveat') === true;
  const marked = Platform.OS === 'android' && rtlText && flat?.writingDirection !== 'ltr' && startsLeftToRight(text);
  return (
    <NativeText {...(spaced ? { accessibilityLabel: text } : null)} {...rest} style={[style, spaced ? null : hand, fontFor(text, style) ?? labelFontFor(text, style), side, topRoom(text, style)]}>
      {marked || spaced ? [marked ? RIGHT_TO_LEFT_MARK : '', spaced ? HARD_SPACE : '', ...Children.toArray(children), spaced ? HARD_SPACE : ''] : children}
    </NativeText>
  );
}
