import { chatScrollProps, dismissMode } from '@/components/chat/keyboard';

// A scroll of the messages closes the keyboard on a phone (Hamid, 2026-11-23). In a browser the list's own scroll to its
// end counts as a scroll too: the text box lost the letters typed while Kai answered (e2e/web, 2026-12-28).
test('a scroll closes the keyboard on a phone', () => {
  expect(dismissMode('ios')).toBe('on-drag');
  expect(dismissMode('android')).toBe('on-drag');
  expect(chatScrollProps.keyboardDismissMode).toBe('on-drag');
});

test('a scroll does not take the text box from the learner in a browser', () => {
  expect(dismissMode('web')).toBe('none');
});
