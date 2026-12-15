## Decisions
- **One flag in `KaiHeader`, press and hold in `ChatBubble`.** Every Kai chat is built from these two parts. The flag is for a Google reviewer and for a learner who looks for it; the messages stay clean.
- **The flag reports Kai's last 5 messages**, oldest first, cut to the newest 4,000 letters. The learner does not have to pick one. An older message: the learner's id and the time find the talk in `kai_messages`.
- **`REPORT_FLAG` hides the flag only.** `GET /v1/kai/report-flag` answers `{ show }`. Only `off` hides it. The Android app asks once per start; with no answer it shows the flag. Press and hold does not ask: there is no setting that leaves the app without a way to report, because Google asks for one in the live app too, not only in the review.
- **We save the text the app showed, not a message id.** The onboarding and Make a sentence messages have no id, and unread Kai lines can be removed later. The text is enough to judge a message; the learner's id and the time find the talk around it in `kai_messages`.
- **Pick a reason, then Send.** Two steps, so a wrong tap sends nothing. Reasons: offensive or harmful, sexual, wrong, something else.
- **A failed send says so** and keeps the sheet open, so Send can be tapped again. We never say thank you for a report we did not get.
- **At most 50 reports per learner in 24 hours** (429 after that), so nobody can fill the table.
- **iOS and web get the same view tree as before:** `ChatBubble` returns the plain bubble there.

## Risks
- An app with the button and a server without the route: the send fails and says so. So the server goes live first.
