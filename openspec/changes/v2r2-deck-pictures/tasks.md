## 1. The library
- [x] 1.1 Tests first: titles, closest picture, the files of the nine templates, the route.
- [x] 1.2 `scripts/deck-pictures-make.ts`: draw what is missing (save point: one sheet), write `index.json`, make a contact sheet.
- [x] 1.3 Draw the 325 pictures and look at every one.

## 2. Every deck has a picture
- [x] 2.1 Tests first, on the real database: template plan, personal first deck, a plan with no template, own deck, plan change, single words, a failed drawing, delete account.
- [x] 2.2 `GET /v1/plan` picks the picture; `GET /pictures/deck/{key}.webp` serves it.
- [x] 2.3 The deck's own picture in the background (`keepPrepared`, and its own job while a plan is made).
- [x] 2.4 Delete account removes the drawn deck pictures.

## 3. Docs
- [x] 3.1 `docs/product.md`, `docs/v2/contract.md`, `apps/server/CLAUDE.md`.
