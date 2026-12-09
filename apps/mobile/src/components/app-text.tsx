import { Children, type ComponentProps } from 'react';
import { Text as NativeText, StyleSheet, type TextStyle } from 'react-native';

import { isRtl } from '@/components/chat/direction';
import { isRightToLeft, useLanguage } from '@/i18n';
import { fontFor, scriptOf } from '@/theme/script-font';
import { handLean } from '@/theme/theme';

// The Text every screen uses (import { Text } from '@/components/app-text', never from 'react-native').
// It does two things for the app's own texts, which can be in 20 languages (src/i18n):
// - the font of the text's script (src/theme/script-font.ts): Mona Sans has Latin letters only;
// - when the app is in Persian, Arabic, Urdu or Hebrew: text with no alignment of its own is right-aligned.
//   Centered text stays centered. Layouts are not mirrored in this version (docs/tech-debt.md).
// The small labels are in a mono font that has no Arabic letters, and their letter spacing pulls joined letters
// apart. A label in the Arabic script is drawn in Vazirmatn with no extra spacing.
const LABEL_FONTS: Record<string, string> = { JetBrainsMono_500Medium: 'Vazirmatn_500Medium', JetBrainsMono_700Bold: 'Vazirmatn_600SemiBold' };
function labelFont(text: string, style: ComponentProps<typeof NativeText>['style']): TextStyle | null {
  if (scriptOf(text) !== 'arabic') return null;
  const family = LABEL_FONTS[StyleSheet.flatten(style)?.fontFamily ?? ''];
  return family ? { fontFamily: family, letterSpacing: 0 } : null;
}

// Caveat (the hand font) leans right: iOS cut the last letter ("Day 1 done!" lost its "!"). Room on both sides keeps
// centered text centered. A text with its own side padding keeps it.
function handRoom(style: ComponentProps<typeof NativeText>['style']): TextStyle | null {
  const flat = StyleSheet.flatten(style);
  if (!flat?.fontFamily?.startsWith('Caveat')) return null;
  if (flat.padding !== undefined || flat.paddingHorizontal !== undefined || flat.paddingLeft !== undefined || flat.paddingRight !== undefined) return null;
  return { paddingHorizontal: Math.ceil((flat.fontSize ?? 14) * handLean) };
}

const RIGHT: TextStyle = { textAlign: 'right' };
const RIGHT_TO_LEFT: TextStyle = { textAlign: 'right', writingDirection: 'rtl' };

export function Text({ style, children, ...rest }: ComponentProps<typeof NativeText>) {
  const rightToLeft = isRightToLeft(useLanguage());
  const text = Children.toArray(children)
    .filter((c) => typeof c === 'string' || typeof c === 'number')
    .join('');
  const own = rightToLeft ? StyleSheet.flatten(style)?.textAlign : 'left';
  // An English text in a Persian app (a name, a text with no translation) moves to the right but is still read left to right.
  const side = own === undefined || own === 'auto' ? (isRtl(text) ? RIGHT_TO_LEFT : RIGHT) : null;
  return (
    <NativeText {...rest} style={[style, handRoom(style), fontFor(text, style) ?? labelFont(text, style), side]}>
      {children}
    </NativeText>
  );
}
