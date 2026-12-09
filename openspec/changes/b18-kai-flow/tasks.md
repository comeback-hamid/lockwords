## 1. The commitment page goes (item 118)
- [x] 1.1 Tests first: the Day 1 card opens no page; the old key is still cleared on a fresh install.
- [x] 1.2 Remove the route, its code, its 7 texts and the tests of the page itself.

## 2. Kai's message in the Kai tab (item 114)
- [x] 2.1 Tests first: the talk in the tab's chat (tell, ask, typed text, a failed answer, 409, a plan change, the line on top), and Review's send (once per message, back on Review, a restart).
- [x] 2.2 `useNoticeTalk` in the Kai tab; `startKaiNotice`; Review navigates to the Kai tab; `/review/kai-notice` and the KM1 screen removed.

## 3. Kai types first (item 116)
- [x] 3.1 Tests first, one per way in: Add your own deck, the card's Kai button, Kai's message.
- [x] 3.2 The deck question and the line about a word go through the typing queue.

## 4. The Kai button's coach (item 117)
- [x] 4.1 Tests first: shows once, never takes a touch, not in the first round's lesson, cleared by Delete account.
- [x] 4.2 `KaiButtonCoach`, the ring on the button, the flag `lockwords.kaiButtonHintShown`.

## 5. Texts and docs
- [x] 5.1 Two new texts in 24 languages. Not done: `npm run i18n:translate`, the Anthropic account has no credit left; the two short texts were translated by hand and `npm run i18n:check` passes.
- [x] 5.2 `docs/product.md`, `docs/roadmap.md`, `apps/mobile/CLAUDE.md`, the Maestro flows and the browser tests that named the removed pages.
- [ ] 5.3 Not done: the simulator look and the Maestro and browser runs. The lead does them (the overnight rules: no simulator for helpers).
- [ ] 5.4 Not done: Figma. The lead updates it (KM1 to KM3 and O14b go; the Kai button's coach and "Back to Review" are new).
