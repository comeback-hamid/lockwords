import { act, render, screen } from '@testing-library/react-native';

import { api } from '@/auth/boot';
import { ReplyOptions } from '@/components/chat/reply-options';
import { AddRow } from '@/kai-tab/add-row';
import { ProfileButton } from '@/kai-tab/profile-button';
import { colors, ochre, terra } from '@/theme/theme';

// V3 batch 4, Kai tab (Figma K1 6012:4, chips 6062:14374 / 6062:14381, Profile button 6007:212).
jest.mock('@/auth/boot', () => ({ api: { fetchProfile: jest.fn() } }));
const mockApi = jest.mocked(api);
const flat = (style: unknown) => [style].flat(5).reduce<Record<string, unknown>>((all, s) => ({ ...all, ...(s as object) }), {});
const pressableStyle = (node: { props: { style: unknown } }) => flat(typeof node.props.style === 'function' ? (node.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false }) : node.props.style);

beforeEach(() => jest.clearAllMocks());

test('Kai’s answers are butter chips with a deep ochre line, right-aligned (Chip Style=Reply)', async () => {
  await render(<ReplyOptions options={['Yes, I know it', 'Not sure', 'Tell me']} onPick={() => {}} />);
  const chips = screen.getAllByTestId('reply-option');
  expect(chips).toHaveLength(3);
  for (const chip of chips) expect(flat(chip.props.style)).toMatchObject({ backgroundColor: ochre.butter, borderColor: ochre.deep, borderWidth: 1 });
  expect(flat(screen.getByTestId('reply-options').props.style).alignItems).toBe('flex-end');
});

test('the Kai tab answers have no "Tap an option" line (Figma K1); other chats keep it', async () => {
  const { rerender } = await render(<ReplyOptions options={['Tell me']} onPick={() => {}} hint={false} />);
  expect(screen.queryByText('Tap an option, or type your own')).toBeNull();
  await rerender(<ReplyOptions options={['Tell me']} onPick={() => {}} />);
  expect(screen.getByText('Tap an option, or type your own')).toBeOnTheScreen();
});

test('the two shortcuts are white outline chips (Chip Style=Outline)', async () => {
  await render(<AddRow onAddWord={() => {}} onMakeDeck={() => {}} />);
  for (const name of ['Add a word', 'Make your own deck']) {
    const chip = screen.getByRole('button', { name: new RegExp(name) });
    expect(flat(chip.props.style)).toMatchObject({ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 });
  }
});

test('the Profile button is a terracotta circle with the first letter of the learner’s name', async () => {
  mockApi.fetchProfile.mockResolvedValue({ name: 'maya' } as never);
  await render(<ProfileButton onPress={() => {}} />);
  await act(async () => {});
  expect(screen.getByText('M')).toBeOnTheScreen();
  const button = screen.getByRole('button', { name: 'Profile' });
  expect(flat(button.props.style)).toMatchObject({ backgroundColor: terra.terracotta, borderColor: colors.surface });
});

test('no name yet, or the profile fails to load: the people icon, never an empty circle', async () => {
  mockApi.fetchProfile.mockRejectedValue(new Error('down'));
  await render(<ProfileButton onPress={() => {}} />);
  await act(async () => {});
  expect(screen.getByTestId('profile-button-icon')).toBeOnTheScreen();
  mockApi.fetchProfile.mockResolvedValue({ name: null } as never);
  await render(<ProfileButton onPress={() => {}} />);
  await act(async () => {});
  expect(screen.getByTestId('profile-button-icon')).toBeOnTheScreen();
});

describe('day labels between messages (Figma K1: YESTERDAY · TODAY)', () => {
  const { dayLabels } = jest.requireActual<typeof import('@/kai-tab/day-label')>('@/kai-tab/day-label');
  const now = new Date(2026, 11, 8, 12, 0);
  const at = (d: number, h = 10) => new Date(2026, 11, d, h).toISOString();
  test('the first message of each day gets its label; a message with no date (just sent) is today', () => {
    const lines = [
      { id: 'a', createdAt: at(1) },
      { id: 'b', createdAt: at(7, 9) },
      { id: 'c', createdAt: at(7, 22) },
      { id: 'd', createdAt: at(8) },
      { id: 'e' },
    ];
    expect(dayLabels(lines, now, 'en')).toEqual({ a: 'December 1', b: 'Yesterday', d: 'Today' });
  });
  test('only today: one label on top', () => {
    expect(dayLabels([{ id: 'x' }, { id: 'y' }], now, 'en')).toEqual({ x: 'Today' });
  });
});
