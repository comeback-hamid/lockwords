import { Platform, type ViewStyle } from 'react-native';

import { isRtl } from '@/components/chat/direction';

// A row of boxes that together make a word runs the way the word is written: English left to right, Arabic right to
// left. Not the way of the app or the phone: a Persian phone mirrors every row, and "name" was drawn "me · na"
// (Hamid's phone, 2026-12-15). Every row of pieces of a word or a sentence takes this style.
// A browser page is never mirrored and react-native-web does not know `direction`: there the row itself is turned.
export function piecesRow(word: string): ViewStyle {
  const rtl = isRtl(word);
  if (Platform.OS === 'web') return { flexDirection: rtl ? 'row-reverse' : 'row' };
  return { direction: rtl ? 'rtl' : 'ltr' };
}
