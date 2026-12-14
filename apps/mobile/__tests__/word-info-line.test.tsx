import { render, screen } from '@testing-library/react-native';

import { translatorFor } from '@/i18n';
import { CardBackAlone, type BackOfCard } from '@/review/flashcard';
import { infoParts } from '@/review/word-info';

// The word info line (Hamid, 2026-12-14; docs/product.md 7.2; Figma 6154:3822 and 6154:3949): one quiet line at the
// bottom of the card back, "noun · everyday · B1". The server sends codes; the words are the app's own texts.
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));

const t = translatorFor('en');
const card = (info?: BackOfCard['info']): BackOfCard => ({ word: 'tip', translation: 'la propina', example: 'Leave a 10% tip for good service.', exampleTranslation: 'Deja un 10 % de propina por el buen servicio.', stage: 2, planted: true, info });

describe('the parts of the line', () => {
  test('the usual three: part of speech, register, the word’s level', () => {
    expect(infoParts({ pos: 'noun', register: 'everyday', level: 'B1' }, t)).toEqual(['noun', 'everyday', 'B1']);
  });

  test('a special fact takes the place of the register, never a fourth part', () => {
    expect(infoParts({ pos: 'verb', register: 'everyday', note: 'irregular', level: 'A2' }, t)).toEqual(['verb', 'irregular', 'A2']);
    expect(infoParts({ pos: 'noun', note: 'uncountable', level: 'B1' }, t)).toEqual(['noun', 'uncountable', 'B1']);
    expect(infoParts({ pos: 'noun', note: 'irregular_plural', level: 'A2' }, t)).toEqual(['noun', 'irregular plural', 'A2']);
    expect(infoParts({ pos: 'noun', note: 'uk', level: 'B2' }, t)).toEqual(['noun', 'UK', 'B2']);
  });

  test('"rude" stays, also beside a special fact', () => {
    expect(infoParts({ pos: 'noun', register: 'rude', note: 'us', level: 'C1' }, t)).toEqual(['noun', 'rude', 'C1']);
  });

  test('an item of several words is a phrase', () => {
    expect(infoParts({ pos: 'phrase', register: 'casual', level: 'B2' }, t)).toEqual(['phrase', 'casual', 'B2']);
  });

  test('a code this build does not know is left out; the level is shown as it is', () => {
    expect(infoParts({ pos: 'noun', register: 'poetic', level: 'B1' }, t)).toEqual(['noun', 'B1']);
    expect(infoParts({ pos: 'gerund', level: 'B1' }, t)).toEqual(['B1']);
    expect(infoParts({ pos: 'noun' }, t)).toEqual(['noun']);
  });

  test('never more than three parts', () => {
    expect(infoParts({ pos: 'adjective', register: 'formal', note: 'uk', level: 'C2' }, t)).toHaveLength(3);
  });

  test('no info, no parts', () => {
    expect(infoParts(undefined, t)).toEqual([]);
    expect(infoParts(null, t)).toEqual([]);
  });

  test('the words are in the app’s language; the level code is never translated', () => {
    const es = infoParts({ pos: 'noun', register: 'everyday', level: 'B1' }, translatorFor('es'));
    expect(es).toHaveLength(3);
    expect(es[2]).toBe('B1');
    expect(es[0]).not.toBe('wordInfo.pos.noun'); // a real text, not the key
  });
});

describe('on the card back', () => {
  test('one line, parts split by a middle dot', async () => {
    await render(<CardBackAlone card={card({ pos: 'noun', register: 'everyday', level: 'B1' })} />);
    const line = screen.getByTestId('word-info');
    expect(line).toHaveTextContent('noun · everyday · B1');
    expect(line.props.numberOfLines).toBe(1);
  });

  test('plain text: not a button', async () => {
    await render(<CardBackAlone card={card({ pos: 'noun', register: 'everyday', level: 'B1' })} />);
    expect(screen.getByTestId('word-info').props.onPress).toBeUndefined();
    expect(screen.getByTestId('word-info').props.accessibilityRole).not.toBe('button');
  });

  test('a word with no info (an older word, an older server) has no line', async () => {
    await render(<CardBackAlone card={card()} />);
    expect(screen.queryByTestId('word-info')).toBeNull();
    expect(screen.getByText('la propina')).toBeOnTheScreen(); // the rest of the back is as before
  });

  test('info with nothing this build can show has no line', async () => {
    await render(<CardBackAlone card={card({ pos: 'gerund' })} />);
    expect(screen.queryByTestId('word-info')).toBeNull();
  });
});
