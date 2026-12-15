## Decisions
- **The button lives in `ChatBubble`.** Every Kai chat draws Kai's messages with this one part, so no chat can miss it, and a new chat gets it by itself. The `chat` prop only says which chat the report came from.
- **An icon that is always visible, not a long press.** A Google reviewer (and a learner) must find it without being told. It is small and in the quiet ink color, at the right of the bubble, with a 44 pt touch area.
- **We save the text the app showed, not a message id.** The onboarding and Make a sentence messages have no id, and unread Kai lines can be removed later. The text is enough to judge a message; the learner's id and the time find the talk around it in `kai_messages`.
- **Pick a reason, then Send.** Two steps, so a wrong tap sends nothing. Reasons: offensive or harmful, sexual, wrong, something else.
- **A failed send says so** and keeps the sheet open, so Send can be tapped again. We never say thank you for a report we did not get.
- **At most 50 reports per learner in 24 hours** (429 after that), so nobody can fill the table.
- **iOS and web get the same view tree as before:** `ChatBubble` returns the plain bubble there.

## Risks
- An app with the button and a server without the route: the send fails and says so. So the server goes live first.
