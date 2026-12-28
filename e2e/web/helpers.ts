import { expect, test, type Locator, type Page } from '@playwright/test';

// Shared steps of the web flows.

// A screen under another screen stays in the page, hidden. Everything is looked up among what is shown.
export const shown = (l: Locator) => l.locator('visible=true').last();
export const text = (page: Page, t: string | RegExp, exact = false) => shown(page.getByText(t, { exact }));
export const tap = (page: Page, t: string | RegExp, exact = false) => text(page, t, exact).click();
export const see = (page: Page, t: string | RegExp, timeout = 20_000) => expect(text(page, t)).toBeVisible({ timeout });
export const box = (page: Page) => shown(page.locator('textarea'));
// A button by its name, pressed once it can be (Continue is off until an answer is picked).
export async function press(page: Page, name: string | RegExp) {
  const button = shown(page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }));
  await expect(button).toBeEnabled();
  await button.click();
}
// Types a message and sends it with Enter. While Kai is still answering the box keeps the text, so Enter is tried again.
export async function say(page: Page, message: string) {
  await box(page).fill(message);
  await expect(async () => {
    await page.keyboard.press('Enter');
    await expect(box(page)).toHaveValue('', { timeout: 1000 });
  }).toPass({ timeout: 40_000 });
}
export const card = (page: Page) => shown(page.getByTestId('review-card'));

// A mouse drag of the top card, in small steps like a hand. It stays inside the window.
export async function drag(page: Page, dx: number, dy: number) {
  await page.waitForTimeout(500); // the card that just came to the top settles first
  const b = (await card(page).boundingBox())!;
  const x = b.x + b.width / 2, y = b.y + b.height * 0.3; // on the picture: Firefox must not start its own picture drag
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(x + (dx * i) / 12, y + (dy * i) / 12);
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
}

const byId = (page: Page, id: string) => shown(page.getByTestId(id));
// V3 (batch 2): the first screen is the welcome ("Hello, I'm Kai"); "Let's start" opens the first question.
export const WELCOME = 'Hello, I’m Kai';
export async function throughWelcome(page: Page) {
  await see(page, WELCOME, 60_000);
  await press(page, 'Let’s start');
  await see(page, 'What do you want to learn?');
}
// The intro cards: three in a browser (no lock screen card, src/app/onboarding/intro.tsx). Since b20 (#362) they come
// after the two language pages, in the learner's own language, so they are read by test IDs. Next on the last card opens the level page.
async function throughIntro(page: Page) {
  await expect(byId(page, 'intro-card-1')).toBeVisible();
  for (const n of [2, 3]) {
    await byId(page, 'intro-next').click();
    await expect(byId(page, `intro-card-${n}`)).toBeVisible();
    await page.waitForTimeout(700); // the card comes to rest
  }
  await byId(page, 'intro-next').click();
  await expect(byId(page, 'option-intermediate')).toBeVisible();
}
const goOn = (page: Page) => byId(page, 'question-continue').click();

// A new learner from the welcome into the first round, as the phone's `to-plan` and `first-round` flows (V2 onboarding,
// V3 start): English for a Spanish speaker, Intermediate, "Keep going in Spanish?", the word test at A2, Work, the two
// questions, the AI permission, the 2-minute promise, Kai's chat with the
// stand-in AI, the plan, then the first round's 5 tutorial steps. Ends on the first word card of the round.
export async function finishOnboarding(page: Page) {
  await test.step('onboarding: welcome, languages, intro cards, level, app language', async () => {
    await page.goto('/');
    await throughWelcome(page);
    await tap(page, 'English', true);
    await press(page, 'Continue');
    await see(page, 'What is your mother tongue?');
    await tap(page, 'Spanish', true);
    // The app speaks the learner's own language (Spanish) until the level is known (docs/product.md 7.6).
    await press(page, /^(Continue|Continuar)$/);
    await throughIntro(page);
    await byId(page, 'option-intermediate').click();
    await goOn(page);
    // "Keep going in Spanish?" (b20): the suggested pick for Intermediate is English
    await expect(byId(page, 'option-target')).toBeVisible();
    await goOn(page);
  });

  await test.step('the word test (A2)', async () => {
    await see(page, 'BASIC WORDS');
    for (const w of ['friend', 'beautiful', 'hungry', 'night', 'money', 'wait', 'city', 'rich', 'house', 'door', 'busy', 'buy', 'water', 'book', 'love', 'song', 'car', 'open', 'room', 'time']) await tap(page, w, true);
    await see(page, '20 SELECTED');
    if (await text(page, 'See all words').isVisible()) await tap(page, 'See all words');
    await press(page, 'Continue');
    await see(page, 'INTERMEDIATE WORDS');
    for (const w of ['tender', 'exam', 'vacation', 'tooth', 'bath', 'farm', 'bright', 'arrive', 'sugar', 'river']) await tap(page, w, true);
    await see(page, '10 SELECTED');
    if (await text(page, 'See all words').isVisible()) await tap(page, 'See all words');
    await press(page, 'Continue');
    await see(page, 'ADVANCED WORDS');
    await tap(page, /I don.t know any of these/);
    await see(page, 'About level A2');
  });

  await test.step('goal, two questions, the promise, Kai\'s chat and the plan', async () => {
    await press(page, 'Continue');
    await see(page, 'Why are you learning?');
    await tap(page, 'Work', true);
    await press(page, 'Continue');
    // How many language apps, would you pay (2026-12-14), then the AI permission (2026-12-15)
    await byId(page, 'option-two_or_three').click();
    await goOn(page);
    await byId(page, 'option-maybe').click();
    await goOn(page);
    await expect(byId(page, 'ai-permission')).toBeVisible();
    await goOn(page);
    // The 2-minute promise (2026-12-14), signed with the name: Kai does not ask for it any more
    await see(page, 'Show up 2 minutes a day');
    await byId(page, 'promise-name').fill('Maya');
    await press(page, 'I promise');
    // Kai's lines come one by one behind typing dots: answer only once the question is on screen and the dots are gone.
    await see(page, 'Nice to meet you, Maya', 30_000);
    await see(page, 'What do you do?', 30_000);
    await page.waitForTimeout(2500);
    await say(page, 'I am a product designer');
    await see(page, 'A job interview', 30_000);
    await tap(page, 'A job interview', true);
    await see(page, 'Words for my interview', 30_000);
    await tap(page, 'Words for my interview', true);
    await see(page, /Let.s practice your first deck/, 90_000);
    await tap(page, /Let.s practice your first deck/);
  });

  await test.step('the first round\'s tutorial (5 steps, Figma T1 to T5)', () => throughTutorial(page));
}

// The tip's arrow keeps nudging, so it never stands still as `click` wants: clicked while it moves, as a learner does.
const hint = (page: Page, name: string) => shown(page.getByRole('button', { name, exact: true })).click({ force: true });
// The first round's tutorial (Figma T1 to T5, 2026-12-14): tap, left, right, up, Undo. Each tip is two short lines.
// Ends on the first word card of the round.
export async function throughTutorial(page: Page, first = 'my word 1') {
  await see(page, /Tap the card\s+to flip/, 30_000);
  await card(page).click();
  await see(page, /Swipe left\s+if it’s hard/);
  await hint(page, 'Swipe left');
  await see(page, /Swipe right\s+if it’s easy/);
  await hint(page, 'Swipe right');
  await see(page, /Swipe up\s+if it’s too easy/);
  await hint(page, 'Swipe up');
  await see(page, 'Tap to go back');
  await press(page, 'Undo');
  await onTop(page, first);
}

// The round's top item: a word card (`review-card`) or a quick check (`quick-check`). Only the top one has its testID.
export const check = (page: Page) => shown(page.getByTestId('quick-check'));
// The word card on top shows this word (exact: "my word 1" is not "my word 10").
export const onTop = (page: Page, word: string, timeout = 20_000) => expect(card(page).getByText(word, { exact: true }).locator('visible=true').first()).toBeVisible({ timeout });
const button = (page: Page, name: string) => shown(page.getByRole('button', { name, exact: true }));
// As the phone's `next-card` subflow: skip every quick check and pass every other word card with Got it, until the
// word card of `word` is on top.
export async function skipTo(page: Page, word: string) {
  for (let i = 0; i < 30; i++) {
    await expect(card(page).or(check(page))).toBeVisible({ timeout: 20_000 });
    if (await check(page).isVisible()) await button(page, 'Skip').click();
    else if (await card(page).getByText(word, { exact: true }).locator('visible=true').count()) return;
    else await button(page, 'Got it').click();
    await page.waitForTimeout(600);
  }
  await onTop(page, word, 1);
}
// As the phone's `play-round` subflow: practice until the goal (b20: there are no rounds any more), then the end card.
// The built web app counts real minutes (a short one works only in a dev build), so the first session takes 2 minutes.
// The clock counts a pause of up to 30 seconds, so a slow learner, about 20 seconds a card, reaches the goal without
// using up the day's new words, and the next words are known.
export const endCard = (page: Page) => shown(page.getByTestId('end-card'));
export async function playRound(page: Page, answer: 'Got it' | 'Hard' | 'Too easy') {
  for (let i = 0; i < 12; i++) {
    if (await endCard(page).waitFor({ timeout: 20_000 }).then(() => true, () => false)) return;
    if (await check(page).isVisible()) await button(page, 'Skip').click();
    else if (await card(page).isVisible()) await button(page, answer).click();
  }
  await expect(endCard(page)).toBeVisible();
}
// As the phone's `next-round` subflow: the end cards go by a click each, then the practice more page starts the next
// session. There is no commitment page (build 18) and no widget setup card in a browser (V3 batch 6, #232).
export async function nextRound(page: Page) {
  const more = shown(page.getByRole('button', { name: /^Practice for \d+ more minutes$/ }));
  // After the first session Kai opens the Kai tab and congratulates; this answer goes back to Practice.
  const keep = shown(page.getByRole('button', { name: /^Cool, I.ll keep swiping/ }));
  await expect(async () => {
    if (await endCard(page).isVisible()) await endCard(page).click();
    if (await keep.isVisible()) await keep.click();
    await expect(more).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 40_000 });
  await expect(page.getByText('Keep it going?').locator('visible=true')).toHaveCount(0);
  await expect(page.getByText('Put your hard words on your lock screen').locator('visible=true')).toHaveCount(0);
  await more.click();
  await expect(card(page).or(check(page))).toBeVisible({ timeout: 40_000 });
}

// The page's own script errors. Left out: Safari cancels the last practice seconds sent while the page is closed or loaded
// again, and logs that as an error although the app catches it (it keeps the seconds and sends them later).
export function pageErrors(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => {
    if (!/\/v1\/review\/practice-time due to access control checks/.test(String(e))) problems.push(String(e));
  });
  return problems;
}
