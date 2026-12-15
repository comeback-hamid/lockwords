// Was the text that is being sent spoken (the mic wrote some of it) or typed? The composer says it right before it calls
// `onSend`; the screen takes it once for its event (docs/events.md: `how` = `voice`). Kept here and not in `onSend`, so
// the screens that do not count it stay as they are. Never the text itself.
let spoken = false;

export function markSpokenSend(value: boolean) {
  spoken = value;
}

export function takeSpokenSend(): boolean {
  const was = spoken;
  spoken = false;
  return was;
}
