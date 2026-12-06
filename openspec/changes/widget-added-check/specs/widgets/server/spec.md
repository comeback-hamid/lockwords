## ADDED Requirements

### Requirement: The app says the widget was added
`POST /v1/widget/added` with `{ "kinds": ["lock" | "home", ...] }` SHALL save the time of the first call as `widget_added_at` for the signed-in learner and return 204. A later call does not change the time. After it, `GET /v1/review/home` returns `widgetCardOpen: false`. An empty or unknown `kinds` list returns 400.

#### Scenario: First call
- **WHEN** a learner with no widget saved calls `POST /v1/widget/added` with `["lock"]`
- **THEN** the server saves the time, returns 204, and `widgetCardOpen` is false

#### Scenario: Second call
- **WHEN** the learner calls it again a day later
- **THEN** the saved time does not change and it returns 204

#### Scenario: Bad body
- **WHEN** the body is `{ "kinds": [] }`
- **THEN** the server returns 400

#### Scenario: Not signed in
- **WHEN** the call has no valid token
- **THEN** the server returns 401

### Requirement: The widget card rule
`widgetCardOpen` on `GET /v1/review/home` SHALL be true when no widget was saved and the card was never closed, or was closed once more than 2 days ago. `POST /v1/widget-card/close` counts one close. It is false after a widget was saved, after two closes, or within 2 days of the first close. Old builds call the same route for "I set it up" and X; both count as a close.

#### Scenario: Never closed
- **WHEN** a learner with no widget never closed the card
- **THEN** `widgetCardOpen` is true

#### Scenario: Closed once, 1 day ago
- **WHEN** the card was closed once 1 day ago
- **THEN** `widgetCardOpen` is false

#### Scenario: Closed once, 3 days ago
- **WHEN** the card was closed once 3 days ago and no widget was saved
- **THEN** `widgetCardOpen` is true

#### Scenario: Closed twice
- **WHEN** the card was closed twice
- **THEN** `widgetCardOpen` is false

#### Scenario: Widget saved
- **WHEN** `widget_added_at` is set
- **THEN** `widgetCardOpen` is false
