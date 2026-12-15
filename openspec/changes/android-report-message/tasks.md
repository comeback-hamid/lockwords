## 1. Server
- [ ] 1.1 Tests first: the report route (saved, bad body, 401, daily limit) and Delete account. See them fail.
- [ ] 1.2 Table `message_reports` + migration, store, route, Delete account, `scripts/reports.ts`, `openapi.json`.

## 2. App
- [ ] 2.1 Tests first: the button on Android in every Kai chat; nothing on iOS and web; the sheet, the thank-you, a failed send. See them fail.
- [ ] 2.2 `ReportButton` and its sheet, `ChatBubble`, `api.reportMessage`, the icon.
- [x] 2.3 Texts with `t()`, notes, `npm run i18n:translate` once.

## 3. Docs
- [ ] 3.1 `docs/product.md`, `docs/architecture.md`, `docs/roadmap.md`.

## 4. Check
- [ ] 4.1 Unit and component tests, typecheck and lint of both apps.
- [ ] 4.2 The Android emulator: the button and the sheet, with pictures.
- [ ] 4.3 Hamid's yes on the look. Then the server part live, then the app.
