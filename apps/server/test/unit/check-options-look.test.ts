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

  // Walkthrough 2026-12-08 (live, A1 Spanish, options in English): the right option was the bare translation
  // ("pasta", "chicken", "rice") and the model's wrong ones had "the" ("the rice", "the bread"): always the odd one out.
  it('takes the article off the wrong options when the right one has none', () => {
    expect(sameLook(['the rice', 'the bread', 'pasta'], 2)).toEqual(['rice', 'bread', 'pasta']);
    expect(sameLook(['an apple', 'chicken', 'a pear'], 1)).toEqual(['apple', 'chicken', 'pear']);
    expect(sameLook(['el arroz', 'pan', 'la carne'], 1)).toEqual(['arroz', 'pan', 'carne']);
    expect(sameLook(["l'eau", 'pain', 'les pommes'], 1)).toEqual(['eau', 'pain', 'pommes']);
  });

  it('gives the wrong options "the" when the right English option has it', () => {
    expect(sameLook(['the bill', 'tip', 'a menu'], 0)).toEqual(['the bill', 'the tip', 'the menu']);
  });

  // Hamid's phone, 2026-12-15 ("default"): "the suggested as best" and "the chosen at random" beside "the automatic
  // choice". A wrong option of several words with no article may not be a noun: "the" must not be put in front of it.
  it('never puts "the" before a phrase that may not be a noun: then no option has an article', () => {
    expect(sameLook(['suggested as best', 'chosen at random', 'the automatic choice'], 2)).toEqual(['suggested as best', 'chosen at random', 'automatic choice']);
    expect(sameLook(['Suggested as best.', 'a random pick', 'The automatic choice.'], 2)).toEqual(['Suggested as best.', 'Random pick.', 'Automatic choice.']);
    expect(sameLook(['a random pick', 'bill', 'the automatic choice'], 2)).toEqual(['the random pick', 'the bill', 'the automatic choice']);
  });

  it('keeps articles when the right one has one too, and never strips a word that is the whole option', () => {
    expect(sameLook(['la cuenta', 'el menú', 'una mesa'], 0)).toEqual(['la cuenta', 'el menú', 'una mesa']);
    expect(sameLook(['the', 'a', 'water'], 2)).toEqual(['the', 'a', 'water']);
  });

  it('then fixes the capital letter: "The rice" against "Pasta" becomes "Rice"', () => {
    expect(sameLook(['The rice', 'Pasta'], 1)).toEqual(['Rice', 'Pasta']);
  });

  it('buildChecks makes "meaning" options look alike', () => {
    const [, meaning] = buildChecks(
      { word: 'stinging', translation: 'سوزش', meaning: 'A sharp hurt like needles.' }, // build 18 (item 112): an option is 5 words at most, so the pinned meaning is shorter
      { gap_sentence: 'The cut was ______.', gap_answer: 'stinging', gap_wrongs: ['smooth', 'soft'], meaning_wrong: ['beating in a rhythm', 'making you scratch'] },
      'target',
      [],
      () => 0,
    );
    expect(meaning!.options).toEqual(['A sharp hurt like needles.', 'Beating in a rhythm.', 'Making you scratch.']);
  });
});
