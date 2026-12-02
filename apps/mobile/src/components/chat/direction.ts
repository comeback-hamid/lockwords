import type { TextStyle } from 'react-native';

// Each text of a chat is aligned by its own script, not by the app's language:
// a Persian line is right-aligned and its English translation under it left-aligned, and the other way round.

// Letters of right-to-left scripts (Hebrew, Arabic with Persian and Urdu, and their presentation forms)…
const RTL_LETTERS = /[֐-ࣿיִ-﷿ﹰ-ﻼ]/g;
// …and of the left-to-right scripts that get mixed into them (Latin, Greek, Cyrillic).
const LTR_LETTERS = /[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/g;

// Right-to-left when most of the words are. One English word in a Persian line does not turn it around, and a
// Persian name in an English line ("Hi سارا!") does not either: with as many words on each side, the first one decides.
export function isRtl(text: string): boolean {
  const words = (letters: RegExp) => text.match(new RegExp(`(?:${letters.source})+`, 'g'))?.length ?? 0;
  const rtl = words(RTL_LETTERS);
  const ltr = words(LTR_LETTERS);
  if (rtl !== ltr) return rtl > ltr;
  if (rtl === 0) return false;
  return text.search(RTL_LETTERS) < text.search(LTR_LETTERS);
}

const RTL: TextStyle = { textAlign: 'right', writingDirection: 'rtl' };
const LTR: TextStyle = { textAlign: 'left', writingDirection: 'ltr' };
export const directionStyle = (text: string): TextStyle => (isRtl(text) ? RTL : LTR);
