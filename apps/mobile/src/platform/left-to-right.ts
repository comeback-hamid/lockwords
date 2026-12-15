import { I18nManager, Platform } from 'react-native';

// An Android phone in Persian, Arabic, Urdu or Hebrew mirrors every page by itself: `left` becomes the right side, a
// `row` runs from the right, and `textAlign: 'right'` is drawn on the left. That is how menus should be there (Hamid,
// 2026-12-15). Anything we turn or place by hand takes this style, else it is turned twice: a row or a text with its
// own side, and everything that follows a finger (a swipe to the left is a swipe to the left in every language).
// It also holds for what is inside, so the side of a page never reaches it.
// A browser page is never mirrored, and react-native-web does not know the style.
export const leftToRight = (): { direction?: 'ltr' } => (Platform.OS === 'web' ? {} : { direction: 'ltr' });
export const LTR = leftToRight();

// The place of page `i` of a sideways list, counted from the left as its scroll offset is. On a mirrored phone the first
// page is the one most to the right. It also works the other way round: from a place to its page.
export const placeFromLeft = (i: number, pages: number) => (I18nManager.isRTL ? pages - 1 - i : i);
