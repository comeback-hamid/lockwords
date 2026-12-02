// How long a right quick-check answer shows before the next item comes by itself.
// Short in Jest, and a test can set it: a test that reads the marks must not race this timer on a slow machine.
let rightMs = process.env.NODE_ENV === 'test' ? 50 : 900;

export const rightAnswerMs = () => rightMs;

// Tests only. Returns the value before, to put it back.
export function setRightAnswerMs(ms: number): number {
  const before = rightMs;
  rightMs = ms;
  return before;
}
