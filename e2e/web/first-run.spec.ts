import { expect, test } from '@playwright/test';

import { box, card, check, drag, finishOnboarding, onTop, press, say, see, shown, skipTo, tap } from './helpers';

// The whole web app, as a new learner, in one go (the phone's `first-run`, `review-round` and `kai-tab-chat` flows in
// a browser; V2/V3): onboarding, the first round with the keyboard and the mouse, its two quick checks, the Day 1 card,
// no commitment page (build 18) and no widget card in a browser, the next round, the card's Kai button, the Kai tab, Profile and a deck page.
// It talks to the local stack with the stand-in AI, so every answer is known (the deck's words are "my word 1" to 20).

test('a new learner goes through the whole web app', async ({ page, browserName }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('dialog', (d) => void d.accept());

  await finishOnboarding(page);

  await test.step('the first round: the keys, Undo, the mouse', async () => {
    await onTop(page, 'my word 1');
    await see(page, 'TAP TO FLIP');
    await page.keyboard.press('Space');
    await expect(shown(page.getByTestId('card-back'))).toBeVisible();
    await page.keyboard.press('ArrowRight'); // Got it
    await onTop(page, 'my word 2');
    await page.keyboard.press('Backspace'); // Undo
    await onTop(page, 'my word 1');
    await page.keyboard.press('ArrowRight');
    await onTop(page, 'my word 2');
    await drag(page, 150, 0); // Got it
    await onTop(page, 'my word 3');
    await drag(page, -150, 0); // Hard
    await expect(shown(page.getByRole('button', { name: 'Undo' }))).toBeVisible();
    await press(page, 'Undo');
    await onTop(page, 'my word 3');
    await press(page, 'Got it');
  });

  await test.step('the quick checks: a right answer, then a wrong one; each waits for Go on', async () => {
    await expect(check(page)).toBeVisible();
    await see(page, 'PICK THE MEANING');
    await press(page, '≈ my word 2');
    await see(page, 'TAP TO GO ON');
    await press(page, 'Go on');
    await onTop(page, 'my word 4');
    for (const next of ['my word 5', 'my word 6', 'my word 7']) {
      await page.keyboard.press('ArrowRight');
      await onTop(page, next);
    }
    await page.keyboard.press('ArrowRight');
    await see(page, 'FILL THE GAP');
    await press(page, 'not my word 6');
    await expect(shown(page.getByTestId(/^check-wrong-/))).toBeVisible();
    await see(page, 'I often say my word 6 at work.');
    await press(page, 'Go on');
    await onTop(page, 'my word 8');
    await press(page, 'Got it');
    await onTop(page, 'my word 9');
    await press(page, 'Hard');
    await onTop(page, 'my word 10');
    await press(page, 'Got it');
  });

  await test.step('the Day 1 card; no commitment page (build 18) and no widget card in a browser', async () => {
    await see(page, 'Day 1 done!');
    await expect(page.getByText(/words? left/).locator('visible=true')).toHaveCount(0);
    for (const tab of ['My plan', 'Practice', 'Kai']) await expect(shown(page.getByRole('tab', { name: tab }))).toBeVisible();
    await shown(page.getByTestId('round-card')).click();
    await expect(page.getByText('Keep it going?').locator('visible=true')).toHaveCount(0);
    // No widget setup card in a browser (V3 batch 6, #232): the next round starts.
    await expect(page.getByText('Put your hard words on your lock screen').locator('visible=true')).toHaveCount(0);
    await expect(card(page).or(check(page))).toBeVisible({ timeout: 40_000 });
  });

  await test.step('the next round: practice checks, Too easy with the mouse, the card\'s Kai button', async () => {
    await skipTo(page, 'my word 11');
    await drag(page, 0, -200); // Too easy
    await skipTo(page, 'my word 12');
    await card(page).click();
    await press(page, 'Make a sentence with Kai');
    await see(page, /Let.s look at my word 12/, 30_000);
    await tap(page, 'Make a sentence with “my word 12”');
    // Shift+Enter is a new line in the box; Enter sends.
    await box(page).click();
    await page.keyboard.type('I use my word 12,');
    await page.keyboard.press('Shift+Enter');
    await expect(box(page)).toHaveValue('I use my word 12,\n');
    // The arrows move in the text here; they must not answer the card in the Review tab under this screen.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('every day.');
    // While Kai is still answering the box keeps the text, so Enter is tried again.
    await expect(async () => {
      await box(page).press('Enter');
      await expect(box(page)).toHaveValue('', { timeout: 1000 });
    }).toPass({ timeout: 40_000 });
    await see(page, 'every day.');
    await shown(page.getByRole('tab', { name: 'Practice' })).click();
    await onTop(page, 'my word 12');
  });

  await test.step('the Kai tab: a message to Kai', async () => {
    await shown(page.getByRole('tab', { name: 'Kai' })).click();
    await expect(box(page)).toBeVisible({ timeout: 40_000 });
    await see(page, 'I use my word 12, every day.'); // the chat is kept
    await page.waitForTimeout(3000); // Kai's opening for this visit comes first
    await say(page, 'How do I say umbrella?');
    await see(page, 'How do I say umbrella?', 40_000);
  });

  // Chromium and Firefox have a stand-in microphone (playwright.config.ts). WebKit under Playwright has none that can
  // be relied on, so Safari's voice is checked by hand in a real Safari window.
  if (browserName !== 'webkit') {
    await test.step('voice: record, stop, the words land in the box', async () => {
      await shown(page.getByRole('button', { name: 'Voice message' })).click();
      await expect(shown(page.getByRole('button', { name: 'Stop recording' }))).toBeVisible();
      await page.waitForTimeout(1500);
      await shown(page.getByRole('button', { name: 'Stop recording' })).click();
      await expect(box(page)).not.toHaveValue('', { timeout: 20_000 });
      await box(page).fill('');
    });
  }

  await test.step('Profile from the Kai tab', async () => {
    await press(page, 'Profile');
    await see(page, 'YOUR GARDEN');
    await expect(shown(page.getByRole('button', { name: /^Words a day/ }))).toBeVisible();
    await shown(page.getByRole('button', { name: 'Back' })).click();
  });

  await test.step('the Decks tab and a deck page', async () => {
    await shown(page.getByRole('tab', { name: 'My plan' })).click();
    await see(page, 'YOUR PLAN');
    await press(page, 'Open deck, For you: A job interview');
    await see(page, /^20 WORDS/);
    await expect(shown(page.getByRole('button', { name: 'my word 1, ≈ my word 1' }))).toBeVisible();
  });

  await test.step('a reload keeps the learner', async () => {
    await page.goto('/');
    await expect(shown(page.getByRole('tab', { name: 'Practice' }))).toBeVisible({ timeout: 40_000 });
    await expect(card(page).or(check(page))).toBeVisible({ timeout: 40_000 });
  });

  expect(problems, 'no script error on the page').toEqual([]);
});
