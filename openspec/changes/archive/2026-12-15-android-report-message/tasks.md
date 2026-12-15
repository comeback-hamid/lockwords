## 1. Server
- [x] 1.1 Tests first: the report route (saved, bad body, 401, daily limit) and Delete account. See them fail.
- [x] 1.2 Table `message_reports` + migration, store, route, Delete account, `scripts/reports.ts`, `openapi.json`.

## 2. App
- [x] 2.1 Tests first: the button on Android in every Kai chat; nothing on iOS and web; the sheet, the thank-you, a failed send. See them fail.
- [x] 2.2 `ReportButton` and its sheet, `ChatBubble`, `api.reportMessage`, the icon.
- [x] 2.3 Texts with `t()`, notes, `npm run i18n:translate` once.

## 3. Docs
- [x] 3.1 `docs/product.md`, `docs/architecture.md`, `docs/roadmap.md`.

## 4. Check
- [x] 4.1 Unit and component tests, typecheck and lint of both apps.
- [x] 4.2 The Android emulator: the button and the sheet, with pictures.
- [x] 4.3 Hamid's yes on the look: 2026-12-15, the one-flag look (the first look had too many flags; see 5).
- Not done: the server deploy (migration 0045) and then the app build, they wait for Hamid's yes to deploy.

## 5. Second look: one flag on top (Hamid, 2026-12-15)
- [x] 5.1 Tests first: the switch route; one flag per chat, press and hold, hidden by the server, nothing on iOS and web. See them fail.
- [x] 5.2 Server: `REPORT_FLAG`, `GET /v1/kai/report-flag`, `openapi.json`, `.do/app.yaml`.
- [x] 5.3 App: the flag in `KaiHeader`, press and hold in `ChatBubble`; the flag beside each bubble is gone.
- [x] 5.4 Texts (`npm run i18n:translate` once), docs, checks, Android pictures.
