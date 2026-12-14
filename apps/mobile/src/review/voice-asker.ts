// How a word with no sound yet gets one: the server makes it (`POST /v1/voices/word`; Hamid 2026-12-14: never the
// phone's voice). Set once by `@/auth/boot`; read by `speak.ts`. Its own file, so boot does not load the player code.
// null = no server to ask (tests, before sign-in): the word has no sound.
export type VoiceAsker = (word: string, cardId?: string) => Promise<string>;
let asker: VoiceAsker | null = null;
export function setVoiceAsker(ask: VoiceAsker | null) {
  asker = ask;
}
export const voiceAsker = () => asker;
