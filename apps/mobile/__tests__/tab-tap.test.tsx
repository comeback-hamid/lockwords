import { renderHook } from '@testing-library/react-native';

import { tap } from '@/feel/haptics';
import { useTabTap } from '@/feel/tab-tap';

jest.mock('@/feel/haptics', () => ({ tap: jest.fn() }));

// V3 batch 4: a gentle tap when the learner changes tab; none when the app opens, none for a page over a tab.
test('a tap on each tab change, not on the first tab or a page', async () => {
  const view = await renderHook(({ path }: { path: string }) => useTabTap(path), { initialProps: { path: '/review' } });
  expect(tap).not.toHaveBeenCalled();
  await view.rerender({ path: '/decks' });
  expect(tap).toHaveBeenCalledTimes(1);
  expect(tap).toHaveBeenCalledWith('light');
  await view.rerender({ path: '/deck/d1' });
  await view.rerender({ path: '/decks' });
  expect(tap).toHaveBeenCalledTimes(1);
  await view.rerender({ path: '/kai' });
  expect(tap).toHaveBeenCalledTimes(2);
});
