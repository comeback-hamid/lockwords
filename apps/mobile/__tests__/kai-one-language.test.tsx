import { act, render, screen } from '@testing-library/react-native';
import { AppState, StyleSheet } from 'react-native';

import { bubbleLine, ChatBubble } from '@/components/chat/chat-bubble';
import { setTypingForTests, useKaiTyping } from '@/components/chat/use-kai-typing';
import { play, tap } from '@/feel';
import { inFront } from '@/feel/in-front';
import { translationStartsOn } from '@/onboarding/flow';
import { type } from '@/theme/theme';

jest.mock('@/feel', () => ({ tap: jest.fn(), play: jest.fn(), prepareSounds: jest.fn(), useFeelSetting: () => [true, jest.fn()] }));

// Hamid, 2026-12-13 (TestFlight build 23): "people don't read it when there is the translation and the original text
// together. I prefer to have one of them." Switch on: only the translation. Off: only the original.
describe('a Kai bubble shows one language at a time', () => {
  const line = 'Se dice **manzana** 🍎';
  const persian = 'می‌گن manzana';

  test('switch on: only the translation, in the size of the line', async () => {
    await render(<ChatBubble from="kai" text={line} translation={persian} showTranslation />);
    expect(screen.getByText(/می‌گن/)).toBeOnTheScreen();
    expect(screen.queryByText(/Se dice/)).toBeNull();
    expect(screen.queryByTestId('translation-divider')).toBeNull();
    expect(StyleSheet.flatten(screen.getByText(/می‌گن/).props.style).fontSize).toBe(type.bodyLarge.fontSize);
  });

  test('switch off: only the original', async () => {
    await render(<ChatBubble from="kai" text={line} translation={persian} showTranslation={false} />);
    expect(screen.getByText(/Se dice/)).toBeOnTheScreen();
    expect(screen.queryByText(/می‌گن/)).toBeNull();
  });

  test('no translation, or the same line: the original, also with the switch on', async () => {
    await render(<ChatBubble from="kai" text="Hola" translation={null} showTranslation />);
    expect(screen.getByText('Hola')).toBeOnTheScreen();
    await render(<ChatBubble from="kai" text="Hi 👋" translation="Hi" showTranslation />);
    expect(screen.getByText('Hi 👋')).toBeOnTheScreen();
  });

  test('the learner’s own bubble never changes', async () => {
    await render(<ChatBubble from="user" text="hola" translation="hello" showTranslation />);
    expect(screen.getByText('hola')).toBeOnTheScreen();
    expect(screen.queryByText('hello')).toBeNull();
  });

  test('the taught word stays bold inside the translation', () => {
    expect(bubbleLine('kai', line, persian, true)).toBe('می‌گن **manzana**');
    expect(bubbleLine('kai', line, persian, false)).toBe(line);
    // A translation that already marks its words keeps them.
    expect(bubbleLine('kai', line, 'می‌گن **manzana**', true)).toBe('می‌گن **manzana**');
  });

  test('chat text is one size bigger than body text', async () => {
    expect(type.bodyLarge.fontSize).toBeGreaterThan(type.body.fontSize);
    await render(<ChatBubble from="kai" text="Hola" showTranslation={false} />);
    expect(StyleSheet.flatten(screen.getByText('Hola').props.style).fontSize).toBe(type.bodyLarge.fontSize);
  });

  test('the switch starts on for A0, A1 and A2 and off from B1, by the one existing rule', () => {
    expect(translationStartsOn({ level: 'brand_new', appLanguage: null })).toBe(true);
    expect(translationStartsOn({ level: 'beginner', appLanguage: null })).toBe(true);
    expect(translationStartsOn({ level: 'some_basics', appLanguage: null })).toBe(true);
    expect(translationStartsOn({ level: 'intermediate', appLanguage: null })).toBe(false);
  });
});

// "Add vibration whenever Kai sends a new text, to take attention."
describe('a light tap for each new Kai message', () => {
  type M = { from: 'kai' | 'user'; text: string };
  const typed = (m: M) => (m.from === 'kai' ? m.text : null);
  let chat: ReturnType<typeof useKaiTyping<M>>;
  function Chat({ initial = [] }: { initial?: M[] }) {
    chat = useKaiTyping<M>(typed, () => initial);
    return null;
  }
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(tap).mockClear();
    jest.mocked(play).mockClear();
    setTypingForTests(true);
  });
  afterEach(() => {
    setTypingForTests(false);
    jest.useRealTimers();
  });

  test('a new Kai line: one light tap; the learner’s own line: none', async () => {
    await render(<Chat />);
    await act(async () => chat.say({ from: 'user', text: 'hola' }));
    await act(async () => jest.advanceTimersByTime(50));
    expect(tap).not.toHaveBeenCalled();
    await act(async () => chat.say({ from: 'kai', text: '¡Hola!' }));
    await act(async () => jest.advanceTimersByTime(1300));
    expect(jest.mocked(tap).mock.calls).toEqual([['light']]);
    expect(play).toHaveBeenCalledWith('pop');
  });

  test('no tap while the app is in the background', async () => {
    const before = Object.getOwnPropertyDescriptor(AppState, 'currentState')!;
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    expect(inFront()).toBe(false);
    await render(<Chat />);
    await act(async () => chat.say({ from: 'kai', text: '¡Hola!' }));
    await act(async () => jest.advanceTimersByTime(1300));
    expect(tap).not.toHaveBeenCalled();
    Object.defineProperty(AppState, 'currentState', before);
    expect(inFront()).toBe(true);
  });
});
