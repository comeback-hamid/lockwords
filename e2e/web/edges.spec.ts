import { expect, test } from '@playwright/test';

import { box, card, check, finishOnboarding, nextRound, onTop, playRound, press, say, see, shown, skipTo, tap, text, throughTutorial, throughWelcome, WELCOME } from './helpers';

// What a browser can do that a phone app cannot (found by probing the built web app, 2026-11-25; V2/V3 since
// 2026-12-08): reload any page, open any address, lose the connection, press keys while another tab is open. None of
// it may end on a blank or a developer page.
test('reloads, odd addresses and a lost connection', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));

  await test.step('a reload in the middle of onboarding starts onboarding again', async () => {
    await page.goto('/');
    await throughWelcome(page);
    await tap(page, 'Spanish', true);
    await press(page, 'Continue');
    await see(page, 'What is your mother tongue?');
    await page.reload();
    await see(page, WELCOME);
  });

  await test.step('an address that does not exist, and the router’s page list, open the app', async () => {
    for (const address of ['/this-page-does-not-exist', '/_sitemap']) {
      await page.goto(address);
      await see(page, WELCOME);
      await expect(page.getByText(/Unmatched Route|Sitemap/)).toHaveCount(0);
    }
  });

  await finishOnboarding(page);

  await test.step('fast keys answer one card each; a check takes no arrow key; Backspace undoes', async () => {
    await onTop(page, 'my word 1');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    // Three words, then the quick check: the fourth key does not answer or skip it.
    await see(page, 'PICK THE MEANING');
    await page.waitForTimeout(800);
    await expect(check(page)).toBeVisible();
    await page.keyboard.press('Backspace');
    await onTop(page, 'my word 3');
  });

  await test.step('a reload in the first round opens Review: the first round starts again, not an empty page', async () => {
    await page.reload();
    // The words answered before the reload were saved: the round goes on with the third word.
    await throughTutorial(page, 'my word 3');
  });

  await test.step('the first round is finished; no commitment page (build 18), the next round starts', async () => {
    await playRound(page, 'Got it');
    await see(page, /Day 1 done!/);
    await nextRound(page);
  });

  await test.step('the chat box grows with its text up to six lines and gets short again', async () => {
    await shown(page.getByRole('tab', { name: 'Kai' })).click();
    await expect(box(page)).toBeVisible({ timeout: 40_000 });
    const one = (await box(page).boundingBox())!.height;
    await box(page).click();
    for (let i = 0; i < 9; i++) {
      await page.keyboard.type(`line ${i}`);
      await page.keyboard.press('Shift+Enter');
    }
    const many = (await box(page).boundingBox())!.height;
    expect(many).toBeGreaterThanOrEqual(6 * 22);
    expect(many).toBeLessThanOrEqual(6 * 22 + 30);
    await box(page).fill('one line');
    await expect(async () => expect((await box(page).boundingBox())!.height).toBeLessThanOrEqual(one + 1)).toPass();
    await box(page).fill('');
  });

  await test.step('the card keys do nothing while another tab is open over the round', async () => {
    await shown(page.getByRole('tab', { name: 'Practice' })).click();
    await skipTo(page, 'word 16');
    await shown(page.getByRole('tab', { name: 'My plan' })).click();
    await see(page, 'YOUR PLAN');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await page.waitForTimeout(1500);
    await shown(page.getByRole('tab', { name: 'Practice' })).click();
    await onTop(page, 'word 16');
    await see(page, 'TAP TO FLIP');
  });

  await test.step('a reload keeps the open round', async () => {
    await page.keyboard.press('ArrowRight');
    await skipTo(page, 'word 17');
    await page.reload();
    await expect(shown(page.getByRole('tab', { name: 'Practice' }))).toBeVisible({ timeout: 40_000 });
    await onTop(page, 'word 17', 40_000);
  });

  await test.step('no connection: My plan and Practice show what was kept (#422), Profile says so, and Try again works', async () => {
    await page.route('**/v1/**', (route) => route.abort());
    // Opened fresh on each tab, so only that tab's screen is in the page.
    await page.goto('/decks');
    await see(page, 'YOUR PLAN', 40_000);
    await see(page, 'For you: A job interview');
    await page.goto('/review');
    await onTop(page, 'word 17', 40_000);
    await page.goto('/profile');
    await see(page, 'Could not load your profile.', 40_000);
    await page.unroute('**/v1/**');
    await text(page, 'Try again', true).click();
    await see(page, 'YOUR GARDEN', 40_000);
  });

  await test.step('a deck that does not exist says so', async () => {
    await page.goto('/deck/not-a-real-id');
    await see(page, 'Could not load the deck.');
  });

  await test.step('Kai\'s chat still works after all that', async () => {
    await page.goto('/kai');
    await expect(box(page)).toBeVisible({ timeout: 40_000 });
    await page.waitForTimeout(3000);
    await say(page, 'Hello again');
    await see(page, 'Hello again', 40_000);
  });

  await test.step('typing while Kai answers keeps every letter (found 2026-12-28)', async () => {
    const text = 'I use this word every day at work.';
    await say(page, 'Tell me more please');
    await box(page).click();
    await page.keyboard.type(text, { delay: 80 }); // Kai's answer comes meanwhile and the messages scroll
    await expect(box(page)).toHaveValue(text);
    await box(page).fill('');
  });

  // The server's 404 for the made-up deck is expected; a script error is not.
  expect(problems, 'no script error on the page').toEqual([]);
});
