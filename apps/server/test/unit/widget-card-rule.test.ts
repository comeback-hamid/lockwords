import { expect, test } from 'vitest';

import { widgetCardOpenRule } from '../../src/review/store.js';

const DAY = 86_400_000;
const now = new Date('2026-12-05T10:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * DAY);

test('the widget card rule', () => {
  expect(widgetCardOpenRule({ closedAt: null, closes: 0, addedAt: null }, now)).toBe(true); // never closed
  expect(widgetCardOpenRule({ closedAt: null, closes: 0, addedAt: ago(1) }, now)).toBe(false); // a widget is on the phone
  expect(widgetCardOpenRule({ closedAt: ago(1), closes: 1, addedAt: null }, now)).toBe(false); // closed once, within 2 days
  expect(widgetCardOpenRule({ closedAt: ago(2), closes: 1, addedAt: null }, now)).toBe(false); // exactly 2 days: still closed
  expect(widgetCardOpenRule({ closedAt: ago(3), closes: 1, addedAt: null }, now)).toBe(true); // closed once, more than 2 days ago
  expect(widgetCardOpenRule({ closedAt: ago(3), closes: 0, addedAt: null }, now)).toBe(true); // an old row: one close
  expect(widgetCardOpenRule({ closedAt: ago(30), closes: 2, addedAt: null }, now)).toBe(false); // closed twice
  expect(widgetCardOpenRule({ closedAt: ago(3), closes: 1, addedAt: ago(1) }, now)).toBe(false); // closed once, then added
});
