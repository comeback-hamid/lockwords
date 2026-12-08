import { widgetSetupShown } from '@/widgets/how-to';

// V3 batch 6 (Figma page 5 note: "On web there is no widget guide and no 'Lock screen widget' row in Profile"):
// a browser has no widgets, so the app shows no widget setup there. Phones keep it.
test('widget setup shows on an iPhone and on Android, never on web', () => {
  expect(widgetSetupShown('ios')).toBe(true);
  expect(widgetSetupShown('android')).toBe(true);
  expect(widgetSetupShown('web')).toBe(false);
});
