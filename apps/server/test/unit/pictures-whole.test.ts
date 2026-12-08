import { expect, test } from 'vitest';

import { gridFor, sheetPrompt, singlePrompt, WHOLE_RULE } from '../../src/llm/deck-pictures.js';

// Hamid's bug of 2026-12-07: the sunrise of «صباح الخير» looked cut: its hills ended in a flat, straight edge, and
// other pictures had sleeves and bodies cut off by a straight line. The image model is told to draw every picture whole.
const item = { word: 'صباح الخير', translation: 'Good morning', pictureHint: 'the sun rising over green hills' };

test('the rule asks for whole pictures with no straight cut edge', () => {
  expect(WHOLE_RULE).toMatch(/nothing (is )?cut off/i);
  expect(WHOLE_RULE).toMatch(/straight/i);
  expect(WHOLE_RULE).toMatch(/hills|ground/i);
});

test('every card picture prompt carries it: the sheet and a single word', () => {
  expect(sheetPrompt([item, item, item, item], gridFor(4))).toContain(WHOLE_RULE);
  expect(singlePrompt(item)).toContain(WHOLE_RULE);
});
