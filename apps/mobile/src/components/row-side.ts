import type { TextStyle, ViewStyle } from 'react-native';

import { isRightToLeft, useLanguage } from '@/i18n';
import { leftToRight } from '@/platform/left-to-right';

// A row of an icon and its text (an option, a plan step). In a right-to-left app (Persian, Arabic, Urdu, Hebrew) the
// row is mirrored, so the text stays next to its icon and is right-aligned. The rest of the layout is not mirrored by us
// in this version (docs/tech-debt.md, "Full right-to-left layout"); a right-to-left Android phone does it by itself, so
// the row and the text say `direction`: turned once, on every phone.
const ROW: ViewStyle = { flexDirection: 'row' };
const MIRRORED: ViewStyle = { flexDirection: 'row-reverse' };
const LEFT: TextStyle = { textAlign: 'left' };
const RIGHT: TextStyle = { textAlign: 'right' };

export function useRowSide(): { row: ViewStyle; text: TextStyle } {
  const rightToLeft = isRightToLeft(useLanguage());
  const once = leftToRight();
  return rightToLeft ? { row: { ...MIRRORED, ...once }, text: { ...RIGHT, ...once } } : { row: { ...ROW, ...once }, text: { ...LEFT, ...once } };
}
