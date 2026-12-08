import { expect, test, type Page } from '@playwright/test';

import { box, card, finishOnboarding, onTop, playRound, press, see, shown, skipTo } from './helpers';

// A phone's browser (Chrome on a Pixel, touch screen): the card follows a finger, a text box does not make the
// browser zoom, and the page can be added to the home screen. V2/V3: Got it · Hard · Too easy, quick checks, the Kai tab.
// A finger drag of the top card, sent as real touch events.
async function swipe(page: Page, dx: number, dy: number) {
  await page.waitForTimeout(500); // the card that just came to the top settles first
  const client = await page.context().newCDPSession(page);
  const b = (await card(page).boundingBox())!;
  const x = b.x + b.width / 2, y = b.y + b.height * 0.3;
  const touch = (type: string, px: number, py: number) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(px), y: Math.round(py) }] });
  await touch('touchStart', x, y);
  for (let i = 1; i <= 12; i++) {
    await touch('touchMove', x + (dx * i) / 12, y + (dy * i) / 12);
    await page.waitForTimeout(25);
  }
  await touch('touchEnd', 0, 0);
}

test('a phone browser with a touch screen', async ({ page }) => {
  await test.step('the page can be added to the home screen', async () => {
    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.json');
    const manifest = await (await page.request.get('/manifest.json')).json();
    expect(manifest.name).toBe('Lockwords');
    expect((await page.request.get('/icons/icon-192.png')).ok()).toBe(true);
  });

  await finishOnboarding(page);

  await test.step('a finger swipes the card: right is Got it, left is Hard', async () => {
    await onTop(page, 'my word 1');
    await swipe(page, 150, 0);
    await onTop(page, 'my word 2');
    await swipe(page, -150, 0);
    await onTop(page, 'my word 3');
  });

  await test.step('a small move is not a swipe: the card comes back', async () => {
    await swipe(page, 30, 0);
    await page.waitForTimeout(600);
    await onTop(page, 'my word 3');
  });

  await test.step('a finger on the quick check: a tap answers it', async () => {
    await swipe(page, 150, 0);
    await see(page, 'PICK THE MEANING');
    await shown(page.getByRole('button', { name: '≈ my word 2', exact: true })).tap();
    await shown(page.getByRole('button', { name: 'Go on', exact: true })).tap();
    await onTop(page, 'my word 4');
  });

  await test.step('the next round: up is Too easy; a tap flips', async () => {
    await playRound(page, 'Got it');
    await shown(page.getByTestId('round-card')).tap();
    await press(page, 'Not now');
    await shown(page.getByRole('button', { name: 'Close' })).tap();
    await skipTo(page, 'my word 11');
    await swipe(page, 0, -200); // Too easy
    await skipTo(page, 'my word 12');
    await card(page).tap();
    await expect(shown(page.getByTestId('card-back'))).toBeVisible();
  });

  await test.step('the Kai tab: the text box is 16 px, so the browser does not zoom', async () => {
    await shown(page.getByRole('tab', { name: 'Kai' })).tap();
    await expect(box(page)).toBeVisible({ timeout: 40_000 });
    expect(await box(page).evaluate((e) => getComputedStyle(e).fontSize)).toBe('16px');
  });
});
