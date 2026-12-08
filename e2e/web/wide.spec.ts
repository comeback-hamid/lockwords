import { expect, test, type Page } from '@playwright/test';

import { box, card, check, finishOnboarding, onTop, playRound, press, see, shown, WELCOME } from './helpers';

// The web app in a wide window (web-desktop-layout, Figma page "Web"), then made narrower: the side bar and the
// columns, the keys named under the card, and Kai moving (web-live-kai). V2/V3: the tabs are Decks · Review · Kai.
const width = async (page: Page, l: ReturnType<typeof shown>) => (await l.boundingBox())!.width;
// Two pictures of one part of the page, a moment apart: the same or not.
async function moves(page: Page, l: ReturnType<typeof shown>) {
  const a = await l.screenshot();
  await page.waitForTimeout(900);
  const b = await l.screenshot();
  return !a.equals(b);
}

test('a wide window: one column for onboarding, a side bar and columns for the tabs', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));

  await test.step('Hello: Kai moves, and the screen is one centered 480 column with no side bar', async () => {
    await page.goto('/');
    await see(page, WELCOME, 60_000);
    expect(await moves(page, shown(page.getByTestId('kai-live')))).toBe(true);
    const start = shown(page.getByRole('button', { name: 'Let’s start', exact: true }));
    const b = (await start.boundingBox())!;
    expect(b.width).toBeLessThanOrEqual(480);
    expect(Math.abs(b.x + b.width / 2 - 720)).toBeLessThan(2); // in the middle of 1440
    await expect(page.getByRole('tab')).toHaveCount(0);
  });

  await finishOnboarding(page);

  await test.step('the round: a card-shaped card, the keys named under it', async () => {
    await onTop(page, 'my word 1');
    expect(await width(page, card(page))).toBeLessThanOrEqual(480);
    await expect(shown(page.getByLabel(/^Keys: Space flips the card/))).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await onTop(page, 'my word 2');
  });

  await test.step('the first round ends; the Day 1 card and the commitment (no widget card in a browser)', async () => {
    await playRound(page, 'Got it');
    await see(page, 'Day 1 done!');
    await shown(page.getByTestId('round-card')).click();
    await press(page, 'Not now');
    // No widget setup card in a browser (V3 batch 6, #232): the next round starts.
    await expect(page.getByText('Put your hard words on your lock screen').locator('visible=true')).toHaveCount(0);
    await expect(card(page).or(check(page))).toBeVisible({ timeout: 40_000 });
  });

  await test.step('the side bar: three rows on the left, the open one marked, no bar at the bottom', async () => {
    const tabs = page.getByRole('tab').locator('visible=true');
    await expect(tabs).toHaveCount(3, { timeout: 40_000 });
    for (const name of ['Decks', 'Review', 'Kai']) {
      const b = (await shown(page.getByRole('tab', { name })).boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(248);
      expect(b.y).toBeLessThan(300);
    }
    await expect(shown(page.getByRole('tab', { name: 'Review' }))).toHaveAttribute('aria-selected', 'true');
  });

  await test.step('the Kai tab from the side bar: Kai moves, the chat is a 600 column in the middle of the room', async () => {
    await shown(page.getByRole('tab', { name: 'Kai' })).click();
    await expect(shown(page.getByRole('tab', { name: 'Kai' }))).toHaveAttribute('aria-selected', 'true');
    await expect(box(page)).toBeVisible({ timeout: 40_000 });
    const b = (await box(page).boundingBox())!;
    expect(b.width).toBeLessThanOrEqual(600);
    expect(Math.abs(b.x + b.width / 2 - (248 + (1440 - 248) / 2))).toBeLessThan(24);
    await page.waitForTimeout(1500);
    expect(await moves(page, shown(page.getByTestId('kai-live')))).toBe(true);
  });

  await test.step('a deck page: a word is pulled left with the mouse and deleted', async () => {
    await shown(page.getByRole('tab', { name: 'Decks' })).click();
    await see(page, 'YOUR PLAN');
    await press(page, 'Open deck, For you: Words for my interview');
    await see(page, /^20 WORDS/);
    const row = shown(page.getByText('my word 11', { exact: true }));
    await row.evaluate((e) => e.scrollIntoView({ block: 'center' })); // not at the window's edge
    await page.waitForTimeout(300);
    const b = (await row.boundingBox())!;
    await page.mouse.move(b.x + 150, b.y + b.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(b.x + 150 - i * 15, b.y + b.height / 2);
      await page.waitForTimeout(20);
    }
    await page.mouse.up();
    await page.waitForTimeout(500); // the row ends its slide before Delete is clicked (once in Firefox the click was lost)
    await shown(page.getByRole('button', { name: 'Delete my word 11' })).click({ timeout: 10_000 });
    await expect(page.getByText('my word 11', { exact: true }).locator('visible=true')).toHaveCount(0);
    await page.goBack();
    await see(page, 'YOUR PLAN');
  });

  await test.step('a narrower window: the side bar goes, the tab bar is at the bottom; phone size fills the window', async () => {
    await page.setViewportSize({ width: 800, height: 900 });
    const tab = shown(page.getByRole('tab', { name: 'Review' }));
    await expect(async () => expect((await tab.boundingBox())!.y).toBeGreaterThan(800)).toPass();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(async () => expect((await tab.boundingBox())!.y).toBeGreaterThan(760)).toPass();
    await see(page, 'YOUR PLAN');
  });

  await test.step('reduced motion: Kai stands still', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await shown(page.getByRole('tab', { name: 'Kai' })).click();
    await expect(box(page)).toBeVisible({ timeout: 40_000 });
    // V3 Kai (#230) is always drawn in `kai-live`; with Reduce Motion it is the still picture.
    await page.waitForTimeout(1500);
    expect(await moves(page, shown(page.getByTestId('kai-live')))).toBe(false);
  });

  expect(problems, 'no script error on the page').toEqual([]);
});
