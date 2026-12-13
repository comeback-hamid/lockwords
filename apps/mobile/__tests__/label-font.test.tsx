import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/app-text';
import { labelFontFor } from '@/theme/script-font';
import { type } from '@/theme/theme';

// Persian swipe hints on the Practice card showed unjoined letters («سـخـتـه»): the label font (JetBrains Mono) has no
// Persian letters, and its letter spacing pulls joined letters apart.
describe('label text in the Arabic script', () => {
  test('a Persian label gets Vazirmatn and no letter spacing; an English label keeps its mono font', () => {
    expect(labelFontFor('سخته', type.label)).toEqual({ fontFamily: 'Vazirmatn_500Medium', letterSpacing: 0 });
    expect(labelFontFor('← خیلی آسونه', type.labelTag)).toEqual({ fontFamily: 'Vazirmatn_500Medium', letterSpacing: 0 });
    expect(labelFontFor('← HARD', type.label)).toBeNull();
    // Hebrew (right to left, no letters in the mono font): the phone's font, no spacing.
    expect(labelFontFor('קשה', type.label)).toMatchObject({ letterSpacing: 0 });
    expect(labelFontFor('קשה', type.label)!.fontFamily).not.toMatch(/JetBrains|Vazirmatn/);
  });

  test('the app’s Text uses it (the Practice card’s animated hint adds it itself)', async () => {
    await render(<Text style={type.label}>بلدم</Text>);
    expect(StyleSheet.flatten(screen.getByText('بلدم').props.style)).toMatchObject({ fontFamily: 'Vazirmatn_500Medium', letterSpacing: 0 });
  });
});
