## ADDED Requirements

### Requirement: The app knows the learner's access
The app SHALL read `GET /v1/access` at start, when it comes back to the front and after the paywall answers `purchased` or `restored`. It SHALL keep the last answer on the phone for offline use. With no answer ever kept it SHALL act as not limited. Right after a purchase it SHALL act as Pro before the server answers.

#### Scenario: Offline
- **WHEN** the app starts with no network and a kept answer says `limited: true`
- **THEN** the free limits apply

#### Scenario: Just bought
- **WHEN** the paywall answers `purchased`
- **THEN** the limits are gone at once and the widget plan is loaded again

### Requirement: The practice more page offers only what fits
For a limited learner the practice more page SHALL offer only the minute choices that fit in the free minutes left. With 2 left it shows one button "Practice for 2 more minutes", no chips, and the quiet link "Want more time? Try Pro free for 7 days". Trial and Pro see the page as today (2 · 3 · 4).

#### Scenario: After a first session of 2
- **WHEN** a limited learner reaches the practice more page after a 2-minute session
- **THEN** the button says "Practice for 2 more minutes" and no 2 · 3 · 4 chips show

#### Scenario: Pro
- **WHEN** a Pro learner reaches the practice more page
- **THEN** the chips 2 · 3 · 4 show as today

### Requirement: Out of free minutes
When a limited learner has fewer than 2 free minutes left, the practice more page SHALL show Kai celebrating, "You've used today's 4 free minutes. With Pro you can practice as long as you like.", the button "Try Pro free for 7 days" (it opens the paywall) and "See you tomorrow" (it opens the done page). The Practice button on My plan and on a deck page, and "Practice more" on the done page, SHALL open this page in place of a session.

#### Scenario: After a first session of 3
- **WHEN** a limited learner finishes a 3-minute first session and the end cards
- **THEN** the out-of-minutes page shows and no session can start

#### Scenario: The Practice button
- **WHEN** a limited learner with no minutes left taps Practice on My plan
- **THEN** the out-of-minutes page shows

#### Scenario: Buying opens more time
- **WHEN** the learner taps "Try Pro free for 7 days" and the paywall answers `purchased`
- **THEN** the practice more page shows the 2 · 3 · 4 chips

#### Scenario: Closing the paywall
- **WHEN** the paywall answers `closed`
- **THEN** the out-of-minutes page stays

### Requirement: The done page for a limited learner
On the "See you tomorrow" page, a limited learner with no minutes left SHALL see the quiet link "Want more time? Try Pro free" in place of "Practice more". With 2 minutes left "Practice more" starts a 2-minute session.

#### Scenario: No minutes left
- **WHEN** a limited learner with 0 minutes left opens the done page
- **THEN** the link says "Want more time? Try Pro free" and opens the paywall

### Requirement: Sessions are counted on the phone and the server
The app SHALL send `POST /v1/review/practice-session` when a session starts. When the call fails, the phone's own count decides and the call is sent again later. The larger of the phone's and the server's count of the day wins.

#### Scenario: Offline session
- **WHEN** a limited learner starts a 2-minute session with no network
- **THEN** the session starts, and the count reaches the server when the network is back

### Requirement: A session is never cut by the limit
A session SHALL end at its own goal, after the card on screen is finished, as today. The free limit only decides whether a new session may start.

#### Scenario: The last card
- **WHEN** a limited learner's last free session reaches its goal in the middle of a card
- **THEN** the card is finished first, then the end cards show

### Requirement: The widget card for a limited learner
For a limited learner the widget card after the end cards SHALL be locked: a lock on the picture, "Your hard words, on your lock screen", "The widget is part of Lockwords Pro. Try it free for 7 days.", "Try Pro free for 7 days" (it opens the paywall) and "Close it to keep practicing.". It follows today's comes-back rule and never shows on a day the out-of-minutes page showed.

#### Scenario: Locked card
- **WHEN** a limited learner's widget card is due
- **THEN** the locked card shows and its button opens the paywall

#### Scenario: One ask a day
- **WHEN** the out-of-minutes page showed earlier today
- **THEN** the widget card does not show today

### Requirement: The widget guide for a limited learner
For a limited learner the widget guide SHALL show "Part of Lockwords Pro. Try it free for 7 days." under the title, keep its videos, and both buttons SHALL say "Unlock with Pro · 7 days free" and open the paywall.

#### Scenario: Guide
- **WHEN** a limited learner opens the widget guide from Profile
- **THEN** both buttons say "Unlock with Pro · 7 days free"

### Requirement: A locked widget on the phone
When the widget plan says `locked`, the app SHALL give the widget one entry: "Your words wait", "Unlock with Pro", no picture, id `locked`. A tap on it SHALL open the paywall. After a purchase the app SHALL load the plan again.

#### Scenario: Tap a locked widget
- **WHEN** a limited learner taps the locked widget
- **THEN** the app opens on the paywall with `from: locked_widget`

### Requirement: Every Try Pro button opens the one paywall
Every "Try Pro" button and link SHALL call the paywall change's `openPaywall({ from })`. Until that change lands, a stand-in sheet "Lockwords Pro is coming soon" with Close answers `closed`.

#### Scenario: Stand-in
- **WHEN** the paywall change is not merged and a flagged free learner taps "Try Pro free for 7 days"
- **THEN** the stand-in sheet shows and Close goes back

### Requirement: Free limits events
The app SHALL send `free_limit_reached` (`minutes_used`, `from`), `upgrade_tapped` (`from`), `widget_locked_seen` (`where`), `left` on `practice_more_shown`, and the person property `plan`.

#### Scenario: Out of minutes
- **WHEN** the out-of-minutes page shows after the end cards
- **THEN** `free_limit_reached` is sent with `from: more_page`
