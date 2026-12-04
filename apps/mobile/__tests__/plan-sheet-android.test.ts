import { sheetTop } from '@/onboarding/plan-sheet';

// The plan pop-up (Figma O11) is a page sheet. iOS draws it as a card below the status bar. Android has no page
// sheets: the Modal fills the whole screen, edge to edge, so the X and the title sat under the clock (emulator,
// 2026-12-03). There the sheet keeps the status bar's height free.
test('Android keeps the status bar free above the sheet', () => {
  expect(sheetTop(48, 'android')).toBe(48);
});

test('iPhone gets no extra space: the card sheet is already below the status bar', () => {
  expect(sheetTop(59, 'ios')).toBe(0);
});
