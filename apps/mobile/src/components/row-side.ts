import type { TextStyle, ViewStyle } from 'react-native';

import { isRightToLeft, useLanguage } from '@/i18n';

// A row of an icon and its text (an option, a plan step). In a right-to-left app (Persian, Arabic, Urdu, Hebrew) the
// row is mirrored, so the text stays next to its icon and is right-aligned. The rest of the layout is not mirrored in
// this version (docs/tech-debt.md, "Full right-to-left layout").
const ROW: ViewStyle = { flexDirection: 'row' };
const MIRRORED: ViewStyle = { flexDirection: 'row-reverse' };
const LEFT: TextStyle = { textAlign: 'left' };
const RIGHT: TextStyle = { textAlign: 'right' };

export function useRowSide(): { row: ViewStyle; text: TextStyle } {
  const rightToLeft = isRightToLeft(useLanguage());
  return rightToLeft ? { row: MIRRORED, text: RIGHT } : { row: ROW, text: LEFT };
}
