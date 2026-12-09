import { describe, expect, it } from 'vitest';

import { buildChecks, sameLook } from '../../src/llm/quick-checks.js';

// Walkthrough 2026-12-08 (live, B2 English): on "pick the meaning" the right option was the card's own meaning
// ("A sharp hurt like tiny needle points against your skin.") and the wrong ones were the model's short phrases
// ("making you want to scratch"). The one with a capital letter and a period was always right.
describe('quick check options all look alike', () => {
  it('gives the wrong options the right one\'s capital letter and final period', () => {
    expect(sameLook(['beating painfully in a steady rhythm', 'A sharp hurt like tiny needle points.', 'making you want to scratch'], 1)).toEqual([
      'Beating painfully in a steady rhythm.',
      'A sharp hurt like tiny needle points.',
      'Making you want to scratch.',
    ]);
  });

  it('takes a lone final period off the wrong options when the right one has none', () => {
    expect(sameLook(['a dull ache.', 'a sudden sting', 'an itch.'], 1)).toEqual(['a dull ache', 'a sudden sting', 'an itch']);
  });

  it('never lowercases (German nouns start with a capital) and keeps other end marks', () => {
    expect(sameLook(['Hund', 'eine Katze', 'Was ist das?'], 1)).toEqual(['Hund', 'eine Katze', 'Was ist das?']);
  });

  it('leaves scripts with no capitals alone', () => {
    expect(sameLook(['درد تیز', 'سوزش', 'خارش'], 0)).toEqual(['درد تیز', 'سوزش', 'خارش']);
  });

  it('buildChecks makes "meaning" options look alike', () => {
    const [, meaning] = buildChecks(
      { word: 'stinging', translation: 'سوزش', meaning: 'A sharp hurt like tiny needle points.' },
      { gap_sentence: 'The cut was ______.', gap_answer: 'stinging', gap_wrong: 'smooth', meaning_wrong: ['beating in a rhythm', 'making you scratch'] },
      'target',
      [],
      () => 0,
    );
    expect(meaning!.options).toEqual(['A sharp hurt like tiny needle points.', 'Beating in a rhythm.', 'Making you scratch.']);
  });
});
