import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/app-text';
import { PlantRow, PlantStage } from '@/components/plant-stage';
import { topRoom } from '@/theme/script-font';
import GARDEN from '@/garden/garden-spec.json';
import { type } from '@/theme/theme';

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

// b20 (Lockwords 2.2, the word garden; Hamid's yes on the spec, 2026-12-12): the cream circle is now part of the
// plant's own art (the guide's "Porcelain sky"), the same in dark mode, and every plant has it, also in a row.
// Replaces item 87's tests of a cream circle View around a smaller plant, and of rows with no circles.
describe('item 87 (b20): a plant stage stands on its cream circle', () => {
  test('the plant is as big as asked, and its art starts with the cream circle', async () => {
    await render(<PlantStage stage={2} size={40} />);
    expect(StyleSheet.flatten(screen.getByTestId('plant-stage').props.style)).toMatchObject({ width: 40, aspectRatio: 1 });
    expect(screen.getByTestId('plant-stage-still-young')).toBeTruthy();
    expect(GARDEN.stages[2].layers[0].part).toBe('porcelainsky');
    expect(GARDEN.parts.porcelainsky[0].fill).toBe('#f1e6c9');
  });
  test('a row of many plants: each has its circle (the circle is part of the art)', async () => {
    await render(<PlantRow stages={[0, 1, 2]} />);
    for (const id of ['seed', 'sprout', 'young']) expect(screen.getByTestId(`level-square-still-${id}`)).toBeTruthy();
  });
});
