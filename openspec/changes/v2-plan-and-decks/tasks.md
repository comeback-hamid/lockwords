## 1. Data
- [x] 1.1 Tests first (unit: template pick, checks, tailoring, order rules, quick checks; integration: the routes on a real database).
- [x] 1.2 Migration: profile fields, plan columns on decks and cards, `plans`, `quick_checks`.

## 2. Plan
- [x] 2.1 `POST /v1/plan`, `GET /v1/plan/status`: pick, tailor, check, first deck, pictures.
- [x] 2.2 `GET /v1/plan`, `PUT /v1/plan/order`, `DELETE /v1/plan/decks/{id}`.

## 3. Preparation and deck page
- [x] 3.1 The prepare job (content, quick checks, pictures) and "keep the next two ready".
- [x] 3.2 `GET /v1/decks/{id}` with `state` and `cardReady`; `GET /v1/cards/{id}`.

## 4. Check and docs
- [x] 4.1 Server tests, typecheck, lint, `openapi.json`, one real run against the models with its cost.
- [x] 4.2 `docs/v2/contract.md`, `apps/server/CLAUDE.md`, `docs/roadmap.md`.

## Notes
- Not done: the stored title of single-word decks stays "Random Words N" (Kai's chat and its tests use it). The plan and the deck page show "Random words · <month>". Stream H renames it with the chat.
- Not done: full tests, Maestro, Android, web (Hamid, 2026-12-02: after the whole V2 is on his iPhone).
