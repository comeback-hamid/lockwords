import { useEffect, useState } from 'react';

import { api } from '@/auth/boot';
import { getRound } from '@/review/round-store';

import type { PhoneWord } from './phone';

// The two words on step 1's lock screen: the learner's two hardest; with fewer than two hard ones, the first words of
// the round they just did. null while the server is asked (never longer than `wait`).
const WAIT_MS = 2500;
export function pickWords(hard: PhoneWord[], round: PhoneWord[]): PhoneWord[] {
  const out: PhoneWord[] = [];
  for (const w of hard.length >= 2 ? hard : round.length >= 2 ? round : [...hard, ...round]) {
    if (out.length < 2 && !out.some((o) => o.word === w.word)) out.push({ word: w.word, translation: w.translation });
  }
  return out;
}

export function usePaywallWords(wait = WAIT_MS): PhoneWord[] | null {
  const [words, setWords] = useState<PhoneWord[] | null>(null);
  useEffect(() => {
    let on = true;
    const show = (hard: PhoneWord[]) => {
      if (!on) return;
      on = false;
      setWords(pickWords(hard, getRound().cards));
    };
    const late = setTimeout(() => show([]), wait);
    void Promise.resolve().then(() => api.fetchHardWords()).then(show, () => show([]));
    return () => {
      on = false;
      clearTimeout(late);
    };
  }, [wait]);
  return words;
}
