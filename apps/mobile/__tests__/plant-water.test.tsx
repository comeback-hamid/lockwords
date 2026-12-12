import { render, screen } from '@testing-library/react-native';

import { LOOPS, PlantingSeed, WateringCan } from '@/review/plant-water';

// Hamid, 2026-12-12: planting (the mound opens for a seed) and watering (the can over a sprout) are moving pictures.
const hidden = { includeHiddenElements: true };

describe('the planting and watering pictures', () => {
  test('planting draws in the size it is given and is not read by a screen reader', async () => {
    await render(<PlantingSeed size={86} still testID="p" />);
    const view = screen.getByTestId('p', hidden);
    expect(view.props.style).toMatchObject({ width: 86, height: 86 });
    expect(view.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByTestId('p')).toBeNull();
  });

  test('watering draws in the size it is given and is not read by a screen reader', async () => {
    await render(<WateringCan size={86} still testID="w" />);
    const view = screen.getByTestId('w', hidden);
    expect(view.props.style).toMatchObject({ width: 86, height: 86 });
    expect(screen.queryByTestId('w')).toBeNull();
  });

  test('both also draw while they move', async () => {
    await render(<PlantingSeed size={44} />);
    await render(<WateringCan size={44} />);
    expect(screen.getByTestId('watering-can', hidden)).toBeTruthy();
  });

  test('a picture plays a few times, then rests', () => {
    expect(LOOPS).toBeGreaterThanOrEqual(2);
    expect(LOOPS).toBeLessThanOrEqual(5);
  });
});
