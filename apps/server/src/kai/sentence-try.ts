// After Kai asks for a sentence with a word, is the learner's text a try at that sentence? Only a try is judged.
// A greeting, a thanks, a "later", an emoji or a line in another script gets a normal Kai answer, and the ask stays
// (the Kai chat test of 2026-12-07 found "hi again" judged as the sentence the next day).
// A try: the text has the word (or a form of it: the start of each long part of the word), or it has 3 words or more
// (4 letters or more for a script with no spaces) in the script of the word.

const SMALL = new Set(['a', 'an', 'the', 'to', 'el', 'la', 'los', 'las', 'un', 'una', 'le', 'les', 'der', 'die', 'das', 'ein', 'eine', 'sich']);
const SCRIPTS = [/\p{Script=Latin}/u, /\p{Script=Arabic}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Hebrew}/u, /\p{Script=Devanagari}/u, /\p{Script=Hangul}/u, /\p{Script=Thai}/u, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u];
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

const clean = (s: string) => s.normalize('NFC').toLowerCase().replaceAll('*', '');

export function isSentenceTry(text: string, word: string): boolean {
  const t = clean(text).trim();
  if (!t) return false;
  const parts = clean(word).split(/[\s\-’']+/).filter((p) => p.length >= 3 && !SMALL.has(p));
  for (const p of parts.length ? parts : [clean(word).trim()]) {
    const stem = p.length <= 4 ? p : p.slice(0, Math.max(4, p.length - 2));
    if (stem && t.includes(stem)) return true;
  }
  const script = SCRIPTS.find((s) => s.test(word));
  if (script && !script.test(t)) return false; // written in another script: the learner's own language, or none
  if (NO_SPACES.test(word)) return [...t.replace(/[\s\p{P}\p{S}]/gu, '')].length >= 4;
  return t.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length >= 3;
}
