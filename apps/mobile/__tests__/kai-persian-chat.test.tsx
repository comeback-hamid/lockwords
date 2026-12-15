import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import { ChatBubble } from '@/components/chat/chat-bubble';
import { Composer } from '@/components/chat/composer';

// Hamid, 2026-12-15 (his iPhone, app in Persian): the hint of the text box had its words in the wrong order, and an
// example showed only its Persian translation (the server sends the sentence itself now).
const flat = (style: unknown): TextStyle => StyleSheet.flatten(style as StyleProp<TextStyle>) ?? {};
const box = () => flat(screen.getByLabelText('Message').props.style);

test.each([
  ['Persian', 'از Kai بپرس یا یه کلمه اضافه کن…'],
  ['Arabic', 'اسأل Kai أو أضف كلمة…'],
  ['Hebrew', 'לשאול את Kai או להוסיף מילה…'],
  ['Urdu, which starts with "Kai"', 'Kai سے پوچھیں یا لفظ شامل کریں…'],
])('the empty text box reads its hint from right to left: %s', async (_name, hint) => {
  await render(<Composer placeholder={hint} onSend={() => {}} />);
  expect(box()).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
  // Typed text goes by its own script, as before.
  await fireEvent.changeText(screen.getByLabelText('Message'), 'hello there');
  expect(box()).toMatchObject({ textAlign: 'left', writingDirection: 'ltr' });
});

test('a left-to-right hint stays on the left', async () => {
  await render(<Composer placeholder="Pregúntale a Kai o añade una palabra…" onSend={() => {}} />);
  expect(box()).toMatchObject({ textAlign: 'left', writingDirection: 'ltr' });
});

test('an example with the switch on is the whole sentence in the learned language, left to right', async () => {
  await render(<ChatBubble from="kai" text="I found **a bug** in the code." translation="I found **a bug** in the code." showTranslation />);
  expect(screen.getByText('a bug')).toBeOnTheScreen(); // still bold
  expect(flat(screen.getByText(/I found/).props.style).writingDirection).toBe('ltr');
});
