// Batch 0 (2026-12-08): a deck the server is still making is read again by itself, so nothing on Decks or a deck
// page stays on "making" after the server is done. Not for ever: a job that died would keep the phone asking.
export const REFRESH_MS = 3000; // how often
export const REFRESH_FOR_MS = 5 * 60_000; // for how long after the screen showed
