// A touch for the practice clock from parts that should not load the clock itself (text fields, the chat box): typing
// counts as activity (Hamid, 2026-12-13). `session.ts` listens.
let listener: () => void = () => {};
export const noteActivity = () => listener();
export function onActivity(next: () => void) {
  listener = next;
}
