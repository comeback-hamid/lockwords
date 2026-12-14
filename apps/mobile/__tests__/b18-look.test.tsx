import { act, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { PlantRow, PlantStage } from '@/components/plant-stage';
import { Picture, PICTURE_WAIT_MS } from '@/review/flashcard';
import { setRound } from '@/review/round-store';
import { RoundTop, UndoButton } from '@/review/round-top';
import { resetReviewRules } from '@/review/rules';
import { resetSaves } from '@/review/saver';
import { wordLayout, wordLineHeight } from '@/review/word-size';
import { card as cardTokens, colors } from '@/theme/theme';

// Build 17 feedback (Hamid, 2026-12-09), the look items:
// 108: "Remove the circle around the top-corner speaker, and remove the circle around Undo too, so the two corner
//       buttons match."
// 109: "The unseen / soil stage icon is a circle and a dash, off-palette. Make a real icon: a soft curved mound of
//       ground, in the app's palette, same style as seed / sprout / flower / bloom."
// 124: "A card with NO picture: the top half is empty. … until then show the plant. The word is also not centered
//       next to its icon."
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), fetchSummary: jest.fn(async () => ({ streakDays: 1 })), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const hidden = { includeHiddenElements: true };
type Card = ReviewCard & { imageUrl?: string | null };
const card = (word: string, over: Partial<Card> = {}): Card => ({ id: 'c1', deckId: 'd1', deckTopic: 'Marketing', word, translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true, ...over });
const flat = (node: { props: { style?: unknown } }) => (StyleSheet.flatten(node.props.style as never) ?? {}) as ViewStyle & { textAlign?: string; fontSize?: number };
// A drawing (react-native-svg) in the rendered tree: its paints are numbers (0xAARRGGBB).
type Drawn = { type: string; props: Record<string, unknown>; children: (Drawn | string)[] | null };
const paint = (hex: string) => (0xff000000 + parseInt(hex.slice(1), 16)) >>> 0;
const walk = (node: Drawn | Drawn[] | string | null, found: Drawn[] = []): Drawn[] => {
  if (!node || typeof node === 'string') return found;
  if (Array.isArray(node)) node.forEach((n) => walk(n, found));
  else {
    found.push(node);
    (node.children ?? []).forEach((c) => walk(c, found));
  }
  return found;
};
const drawings = (viewBox: number) => walk(screen.toJSON() as never).filter((n) => n.type === 'RNSVGSvgView' && n.props.vbWidth === viewBox);
const paints = (drawing: Drawn) => walk(drawing).filter((n) => /^RNSVG(Path|Circle)$/.test(n.type)).map((n) => (n.props.fill as { payload: number }).payload);

beforeEach(() => {
  resetReviewRules();
  resetSaves();
});

describe('108: the two corner buttons of the round are bare icons', () => {
  const top = (sound: boolean) => (
    <RoundTop undo={<UndoButton label="Undo" onPress={() => {}} />} deck={{ id: 'd1', name: 'Marketing' }} onDeck={() => {}} sound={sound} onSound={() => {}} />
  );

  test('no circle around Undo or the speaker: no border, no fill, no round shape', async () => {
    await render(top(true));
    for (const button of [screen.getByRole('button', { name: 'Undo' }), screen.getByRole('switch', { name: 'Word sound' })]) {
      const style = flat(button);
      expect(style.borderWidth).toBeUndefined();
      expect(style.borderColor).toBeUndefined();
      expect(style.backgroundColor).toBeUndefined();
      expect(style.borderRadius).toBeUndefined();
    }
  });

  test('both are still 44 pt to touch', async () => {
    await render(top(true));
    for (const button of [screen.getByRole('button', { name: 'Undo' }), screen.getByRole('switch', { name: 'Word sound' })]) {
      expect(flat(button)).toMatchObject({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' });
    }
  });

  test('the two icons match: the same size and the same color', async () => {
    await render(top(true));
    const icons = drawings(24); // Undo and the speaker (the flame is drawn in 22)
    expect(icons).toHaveLength(2);
    for (const icon of icons) {
      expect(icon.props.bbWidth).toBe(24);
      expect(new Set(paints(icon))).toEqual(new Set([paint(colors.text)]));
    }
  });

  test('the icon itself, not its place to touch, lines up with the ends of the row above', async () => {
    await render(top(true));
    const room = (44 - 24) / 2;
    const sides = walk(screen.toJSON() as never).filter((n) => n.type === 'View' && [-room].includes((StyleSheet.flatten(n.props.style as never) as ViewStyle | undefined)?.marginLeft as number));
    expect(sides).toHaveLength(1); // the Undo side goes out by the room around its icon…
    expect(walk(screen.toJSON() as never).filter((n) => (StyleSheet.flatten(n.props.style as never) as ViewStyle | undefined)?.marginRight === -room)).toHaveLength(1); // …and so does the speaker side
  });

  test('the speaker still says if it is on or off', async () => {
    await render(top(false));
    expect(screen.getByRole('switch', { name: 'Word sound' }).props.accessibilityState).toMatchObject({ checked: false });
  });
});

// b20 (Lockwords 2.2, Hamid's yes on the spec, 2026-12-12): a word not planted yet is the guide's empty pot (the
// terracotta pot with soil, on its cream circle), drawn from the same data as the plants. It replaces item 109's mound
// of ground and its four tests (the soil drawing, the mound in a circle View, the bare mound in rows, the soil colors).
describe('109 (b20): a word not planted yet is the empty pot, drawn like the plants', () => {
  test('the unseen icon is the empty pot, named "Not planted yet"', async () => {
    await render(<PlantStage stage={0} unseen size={44} testID="p" />);
    expect(screen.getByTestId('p').props.accessibilityLabel).toBe('Not planted yet');
    expect(screen.getByTestId('p-still-empty', hidden)).toBeTruthy();
    expect(screen.queryByTestId('p-still-seed', hidden)).toBeNull(); // and no seed
  });

  test('the empty pot takes the same room as a plant', async () => {
    await render(
      <>
        <PlantStage stage={0} unseen size={40} testID="soil" />
        <PlantStage stage={0} size={40} testID="seed" />
      </>,
    );
    expect(flat(screen.getByTestId('soil')).width).toBe(flat(screen.getByTestId('seed')).width);
  });

  test('a row of plants draws the same empty pot, 20 points', async () => {
    await render(<PlantRow stages={[-1, 0, -1]} testID="sq" />);
    expect(screen.getAllByTestId('sq-still-empty', hidden)).toHaveLength(2);
    expect(flat(screen.getAllByTestId('sq', hidden)[0]!).width).toBe(20);
  });

  test('the soil colors are gone from the theme (the pot has its own colors)', () => {
    for (const name of ['soil', 'soilGround', 'soilLight', 'plantCircle']) expect(colors).not.toHaveProperty(name);
  });
});

describe('124: a card with no picture shows the plant of its word', () => {
  afterEach(() => jest.useRealTimers());

  // b20: the empty pot in place of the ground mound (replaces "the ground mound, big"; the plant's own box is its size).
  // Hamid, 2026-12-14 (Tests changed: "… the empty pot, big …"): in a session a word the learner meets is planted, so
  // the round's card shows the seed, never the empty pot. The empty pot stays outside a session (the deck page).
  test('no picture, a word not planted yet: the seed, big, on both sides of the card', async () => {
    setRound([card('take the guesswork out of', { planted: false })]);
    await render(<RoundScreen />);
    for (const side of [screen.getByTestId('card-front'), screen.getByTestId('card-back', hidden)]) {
      const place = within(side).getByTestId('card-picture-placeholder', hidden);
      expect(flat(place)).toMatchObject({ alignItems: 'center', justifyContent: 'center' });
      expect(within(place).getByTestId('card-picture-plant-still-seed', hidden)).toBeTruthy();
      expect(flat(within(place).getByTestId('card-picture-plant', hidden)).width).toBeGreaterThanOrEqual(100);
    }
  });

  test('no picture, a planted word: the plant of its stage', async () => {
    setRound([card('la propina', { planted: true, stage: 3 })]);
    await render(<RoundScreen />);
    const place = within(screen.getByTestId('card-front')).getByTestId('card-picture-placeholder');
    expect(within(place).getByTestId('card-picture-plant', hidden).props.accessibilityLabel).toBeUndefined(); // the word row names the stage
    expect(within(place).queryByTestId('card-picture-plant-soil', hidden)).toBeNull();
    expect(within(place).getByTestId('card-picture-plant-still-bud', hidden)).toBeTruthy();
  });

  test('a picture that fails to load gives way to the plant, on both sides', async () => {
    setRound([card('la propina', { planted: false, imageUrl: 'https://x.test/gone.webp' })]);
    await render(<RoundScreen />);
    for (const side of [screen.getByTestId('card-front'), screen.getByTestId('card-back', hidden)]) {
      await act(async () => within(side).getByTestId('card-image', hidden).props.onError({ nativeEvent: { error: 'gone' } }));
      expect(within(side).queryByTestId('card-image', hidden)).toBeNull();
      expect(within(side).getByTestId('card-picture-plant-still-seed', hidden)).toBeTruthy(); // 2026-12-14: the seed in a session
    }
  });

  // Photo 7: the card had a picture address, the picture never came and never failed, so the box stayed empty.
  test('a picture that neither loads nor fails: after a short wait the plant shows, and the picture still takes over when it comes', async () => {
    jest.useFakeTimers();
    await render(<Picture url="https://x.test/slow.webp" share="50%" stage={2} />);
    expect(screen.queryByTestId('card-picture-plant', hidden)).toBeNull(); // plain paper first: most pictures come fast
    await act(async () => jest.advanceTimersByTime(PICTURE_WAIT_MS + 10));
    expect(screen.getByTestId('card-picture-plant', hidden)).toBeTruthy();
    expect(screen.getByTestId('card-image', hidden)).toBeTruthy(); // still asked for
    await act(async () => screen.getByTestId('card-image', hidden).props.onLoad({ nativeEvent: {} }));
    expect(screen.queryByTestId('card-picture-plant', hidden)).toBeNull();
    expect(screen.queryByTestId('card-picture-loading', hidden)).toBeNull();
  });

  test('a picture that came in time never shows the plant', async () => {
    jest.useFakeTimers();
    await render(<Picture url="https://x.test/fast.webp" share="50%" />);
    await act(async () => screen.getByTestId('card-image', hidden).props.onLoad({ nativeEvent: {} }));
    await act(async () => jest.advanceTimersByTime(PICTURE_WAIT_MS * 2));
    expect(screen.queryByTestId('card-picture-plant', hidden)).toBeNull();
  });

  test('an empty picture address is no picture', async () => {
    await render(<Picture url="" share="50%" unseen />);
    expect(screen.getByTestId('card-picture-plant-still-empty', hidden)).toBeTruthy(); // b20: the empty pot, not the mound
    expect(screen.queryByTestId('card-image', hidden)).toBeNull();
  });
});

describe('124: the plant and the word are one centered group', () => {
  const front = () => screen.getByTestId('card-front');
  const word = 'take the guesswork out of';
  const lines = wordLayout(word).lines.join('\n');

  test('a two-line word starts beside its plant: both lines begin at the plant, the pair is centered as one', async () => {
    setRound([card(word, { planted: false })]);
    await render(<RoundScreen />);
    const text = within(front()).getByText(lines);
    expect(text.props.numberOfLines).toBe(2);
    expect(flat(text).textAlign).toBe('left'); // was centered: the short first line stood far from the plant
    const row = flat(within(front()).getByTestId('card-word-row'));
    expect(row).toMatchObject({ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start' });
  });

  test('the plant is centered on the first line, also when the line is shorter than the plant', async () => {
    setRound([card(word, { planted: false })]);
    await render(<RoundScreen />);
    const { size } = wordLayout(word);
    const line = wordLineHeight(word, size);
    expect(line).toBeLessThan(cardTokens.plant); // the case of photo 7
    const text = flat(within(front()).getByText(lines)) as { marginTop?: number; paddingTop?: number };
    const plant = flat(within(front()).getByTestId('card-word-plant'));
    // The middle of the plant and the middle of the first line are at the same height in the row.
    const plantMiddle = (plant.marginTop as number) + cardTokens.plant / 2;
    const lineMiddle = (text.marginTop ?? 0) + (text.paddingTop ?? 0) + line / 2;
    expect(lineMiddle).toBe(plantMiddle);
  });

  test('a big one-line word: the plant is centered on it as before', async () => {
    setRound([card('pagar')]);
    await render(<RoundScreen />);
    const line = wordLineHeight('pagar', wordLayout('pagar').size);
    const text = flat(within(front()).getByText('pagar')) as { marginTop?: number; paddingTop?: number };
    const plant = flat(within(front()).getByTestId('card-word-plant'));
    expect((plant.marginTop as number) + cardTokens.plant / 2).toBe((text.marginTop ?? 0) + (text.paddingTop ?? 0) + line / 2);
    expect(flat(within(front()).getByText('pagar')).textAlign).toBe('center');
  });

  test('the word box is tall enough for the plant and for both lines', async () => {
    setRound([card(word, { planted: false })]);
    await render(<RoundScreen />);
    const { size, lines: cut } = wordLayout(word);
    const line = wordLineHeight(word, size);
    const box = flat(within(front()).getByTestId('card-word-box')) as { minHeight?: number; paddingTop?: number };
    expect(box.minHeight).toBeGreaterThanOrEqual((box.paddingTop ?? 0) + (cardTokens.plant - line) / 2 + cut.length * line);
  });

  // Layouts are not mirrored in this version (docs/tech-debt.md): the plant stays on the left in a right-to-left app.
  // A right-to-left word on two lines keeps its centered lines: lines that begin at the left would read wrong.
  test('a right-to-left word on two lines keeps centered lines, and the group stays centered', async () => {
    const arabic = 'في الصباح الباكر من كل يوم جديد';
    setRound([card(arabic, { planted: false })]);
    await render(<RoundScreen />);
    const cut = wordLayout(arabic).lines;
    expect(cut).toHaveLength(2);
    expect(flat(within(front()).getByTestId('card-word-row'))).toMatchObject({ flexDirection: 'row', justifyContent: 'center' });
    expect(flat(within(front()).getByText(cut.join('\n'))).textAlign).toBe('center');
  });
});
