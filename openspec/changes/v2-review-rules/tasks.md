## 1. Rules
- [x] 1.1 Tests first (unit: the round, quick-check places, swipe names, summary; integration: the routes on a real database).
- [x] 1.2 Migration: `review_days`, `cards.replaces_card_id`, `users.widget_card_closed_at`.
- [x] 1.3 Swipe names, the daily number of new words in plan order, `POST /v1/review/more`.

## 2. Too easy and quick checks
- [x] 2.1 Too easy: the spare word takes the place, prepared in a background job; undo gives the spare back.
- [x] 2.2 The round as items; quick checks at most 1 in 5; the first round has exactly 2.
- [x] 2.3 `POST /v1/checks/{id}/answer`; undo takes back an answer.

## 3. Home, summary, docs
- [x] 3.1 `GET /v1/review/home`, `POST /v1/widget-card/close`; summary counts.
- [x] 3.2 Server tests, typecheck, lint, `openapi.json`, requests and answers from the local server.
- [x] 3.3 `docs/v2/contract.md`, `apps/server/CLAUDE.md`, `docs/roadmap.md`.

## Notes
- Not done: `docs/product.md` is unchanged. The rules there are the ones built; the small choices are in `docs/v2/contract.md` 5, marked (B2).
- Not done: full tests, Maestro, Android, web (Hamid, 2026-12-02: after the whole V2 is on his iPhone).
