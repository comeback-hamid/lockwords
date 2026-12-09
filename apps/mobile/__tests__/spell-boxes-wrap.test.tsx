import { fireEvent, render, screen } from '@testing-library/react-native';

import { SpellBody } from '@/review/practice-cards';

jest.mock('@/review/speak', () => ({ sayWord: jest.fn() }));

// Walkthrough 2026-12-08: the answer boxes wrapped as 2 + 4 + 1, one box alone on the last line.
test('Spell it: no line of answer boxes or tiles holds one box alone', async () => {
  await render(<SpellBody word="la tarjeta" top={false} done={false} onDone={() => {}} />);
  const slots = screen.getByTestId('spell-slots');
  fireEvent(slots, 'layout', { nativeEvent: { layout: { width: 260, height: 100, x: 0, y: 0 } } });
  const lines = slots.children.filter((c) => typeof c !== 'string');
  for (const line of lines) {
    const boxes = screen.queryAllByTestId(/^spell-slot-/).filter((b) => b.parent === line || b.parent?.parent === line);
    expect(boxes.length).toBeGreaterThan(1);
  }
  const tiles = screen.getAllByTestId(/^spell-tile-/);
  const perLine = new Map<unknown, number>();
  for (const tile of tiles) perLine.set(tile.parent, (perLine.get(tile.parent) ?? 0) + 1);
  expect([...perLine.values()].every((n) => n > 1)).toBe(true);
});
