import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/app-text';
import { PlantRow, PlantStage } from '@/components/plant-stage';
import { topRoom } from '@/theme/script-font';
import { colors, type } from '@/theme/theme';

// Build 12 feedback (Hamid, 2026-12-09), items 85 and 87.
describe('item 85: no text is cut at the top', () => {
  test('a text gets room above its first line and gives it back, so nothing moves', () => {
    const room = topRoom('Hello', type.title)!;
    expect(room.paddingTop).toBeGreaterThanOrEqual(2);
    expect(room.marginTop).toBe(-room.paddingTop!);
  });
  test('Persian gets more room than English (the dot of ف, the top of آ)', () => {
    expect(topRoom('آفتاب', type.title)!.paddingTop!).toBeGreaterThan(topRoom('sun', type.title)!.paddingTop as number);
  });
  test("a text's own padding and margin are kept", () => {
    expect(topRoom('Hello', [type.body, { paddingTop: 8, marginTop: 4 }])).toEqual({ paddingTop: 8 + 2, marginTop: 4 - 2 });
  });
  test('a text with its own background, or a margin that is not a number, keeps its box', () => {
    expect(topRoom('Hello', [type.body, { backgroundColor: 'red' }])).toBeNull();
    expect(topRoom('Hello', [type.body, { marginTop: 'auto' }])).toBeNull();
  });
  test('every app Text has it', async () => {
    await render(<Text style={type.title}>سلام</Text>);
    const style = StyleSheet.flatten(screen.getByText('سلام').props.style);
    expect(style.paddingTop).toBeGreaterThan(0);
    expect(style.marginTop).toBe(-style.paddingTop);
  });
});

describe('item 87: a plant stage stands on a soft cream circle', () => {
  test('the circle is as big as asked, round and cream; the plant is inside it', async () => {
    await render(<PlantStage stage={2} size={40} />);
    const circle = StyleSheet.flatten(screen.getByTestId('plant-stage-circle').props.style);
    expect(circle).toMatchObject({ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.plantCircle, alignItems: 'center', justifyContent: 'center' });
    expect(StyleSheet.flatten(screen.getByTestId('plant-stage').props.style).width).toBeLessThan(40);
  });
  test('a row of many small plants has no circles', async () => {
    await render(<PlantRow stages={[0, 1, 2]} />);
    expect(screen.queryAllByTestId('level-square-circle')).toHaveLength(0);
  });
});
