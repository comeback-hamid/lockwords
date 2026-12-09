import { render, screen } from '@testing-library/react-native';

import LevelScreen from '@/app/onboarding/level';
import { resetAnswers, setAnswers } from '@/onboarding/store';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// Figma V3 O3 (6062:11610) and docs/product.md 7.0: no green squares anywhere. Each level shows a plant stage:
// Brand new = seed, Beginner = sprout, Some basics = young plant, Intermediate = bud, Advanced = flower.
beforeEach(() => {
  resetAnswers();
  setAnswers({ learning: { code: 'es', name: 'Spanish' } });
});

test('O3 Level: each level has its plant stage, in order, and no level squares', async () => {
  await render(<LevelScreen />);
  for (const n of [0, 1, 2, 3, 4]) expect(screen.getByTestId(`level-plant-${n}`)).toBeOnTheScreen();
  expect(screen.queryByTestId('level-plant-5')).toBeNull();
  expect(screen.queryAllByTestId('level-mark')).toHaveLength(0);
});
