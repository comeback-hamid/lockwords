// Kai chat step 1, part B (docs/events.md): how the learner's next message in the Kai tab is sent. The tab says it
// right before it sends (a tap on an option, with the option's kind when the server gave one, typed or spoken); the api
// client takes it once for `kai_message_sent`. Kept here and not in the call, so the calls stay as they are.
export type KaiSend = { tapped: boolean; voice?: boolean; kind?: string | null };

let next: KaiSend | null = null;

export function nextKaiSend(send: KaiSend) {
  next = send;
}

// What the tab said about the message being sent now. null = nothing was said (another screen, an older caller).
export function takeKaiSend(): KaiSend | null {
  const send = next;
  next = null;
  return send;
}

export const forgetKaiSend = () => void (next = null);
