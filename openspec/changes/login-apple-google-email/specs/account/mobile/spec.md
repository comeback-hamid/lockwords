## ADDED Requirements

### Requirement: Sign in keeps the guest's data
The log in page SHALL offer Apple, Google and an email code on iPhone, Android and the web. Signing in SHALL link the login to the guest the app already is, so the user id stays the same and every plan, word, review and garden plant stays the learner's.

#### Scenario: Guest signs in with Apple
- **WHEN** a guest with a plan signs in with an Apple login that no account uses yet
- **THEN** `GET /v1/me` returns the same `id` as before with `isGuest: false`, and the plan is unchanged

#### Scenario: Guest signs in with an email code
- **WHEN** a guest types an email, gets a 6-digit code and types it
- **THEN** the login is linked to the same user id and the app shows "Saved" on Profile

#### Scenario: Wrong or old code
- **WHEN** the learner types a wrong code, or a code older than 10 minutes
- **THEN** the app says the code is wrong or too old, offers "Send a new code", and the learner stays a guest

#### Scenario: Learner cancels
- **WHEN** the learner closes Apple's or Google's sheet
- **THEN** nothing changes and no error shows

### Requirement: Signing in on a second phone brings the account back
When the login already belongs to another account, the app SHALL switch to that account and the server SHALL delete the phone's guest. If the phone's guest has a plan, the app SHALL ask once before the switch.

#### Scenario: Fresh phone, no plan
- **WHEN** a guest with no plan signs in with a login of account A
- **THEN** the app is account A, opens My plan with A's plan, skips onboarding, and the old guest's rows are gone from the server

#### Scenario: This phone has its own plan
- **WHEN** a guest with a plan signs in with a login of account A
- **THEN** the app asks "This login already has its own progress. Use it? The plan on this phone will be removed." and switches only on "Use my saved progress"

#### Scenario: Phone settings stay
- **WHEN** the app switches to account A
- **THEN** the app language, reminder time and practice minutes on this phone stay as they were

### Requirement: Logging in never removes the learner's own account
After a sign in the app SHALL remove the account this phone had only when that account was a guest and the phone is now surely another account. When it is the same account, the app SHALL keep everything on the phone and treat it as a normal log in.

#### Scenario: The same login twice
- **WHEN** a learner who is already account A logs in again with a login of account A
- **THEN** nothing is removed from the server or the phone, and the app goes back to where the learner was

#### Scenario: A saved account switches
- **WHEN** a phone that is the saved account A signs in as account B
- **THEN** the phone is account B and account A stays on the server

### Requirement: Google when Google cannot be reached
A Google tap that cannot reach Google within 10 seconds, or fails with a network error, SHALL show "Google can't be reached right now. Try Apple or email." and change nothing.

#### Scenario: Iran without a VPN
- **WHEN** Google's servers do not answer
- **THEN** the message shows within 10 seconds and the learner is still a guest

### Requirement: Log out
A signed-in learner SHALL see a Log out row on Profile. Log out SHALL clear the phone like Delete account does, make a new guest and open the welcome screen. The account SHALL stay on the server.

#### Scenario: Log out and back in
- **WHEN** a learner logs out and then signs in again with the same login
- **THEN** their plan, words and garden are back

### Requirement: Ask to sign in after a purchase
`askToSaveAfterPurchase()` SHALL make the app show the log in page at every app open while the learner is a guest, with "Not now". Signing in SHALL stop it.

#### Scenario: Back from Google's sheet
- **WHEN** the log in page is open and the app comes back from Google's or Apple's sheet
- **THEN** no second log in page opens

#### Scenario: Skipped after purchase
- **WHEN** the hook was called and the learner taps "Not now", then opens the app again
- **THEN** the log in page shows again

#### Scenario: Signed in
- **WHEN** the learner signs in
- **THEN** the log in page no longer shows at app open

### Requirement: A kind daily pop-up asks a guest to log in
From the learner's 2nd day of practice on, a guest SHALL see a kind pop-up once a day, in Kai's friendly voice: log in to save your progress. It SHALL have **Log in** (opens the log in page) and **Not now** (closes it until the next day). It SHALL stop once the learner is logged in.

#### Scenario: Not in the way
- **WHEN** the learner is in onboarding, in a round, or sees the after-purchase log in page on this open
- **THEN** the pop-up waits for a later open that day

#### Scenario: Forgotten on delete
- **WHEN** the learner uses Delete account, or installs the app fresh
- **THEN** the pop-up's record is gone and the day count starts again

#### Scenario: First day
- **WHEN** a guest practices on their first day
- **THEN** no pop-up shows

#### Scenario: Second practice day
- **WHEN** a guest who practiced yesterday opens the app today
- **THEN** the pop-up shows once

#### Scenario: Not now
- **WHEN** the learner taps "Not now" and opens the app again the same day
- **THEN** the pop-up does not show again until the next day

#### Scenario: Logged in
- **WHEN** the learner is logged in
- **THEN** the pop-up never shows

### Requirement: Log in page states
The log in page SHALL show these states: ready (three buttons), busy (the tapped button shows a spinner, the others are off), error (one line under the buttons), not ready on this platform (Apple or Google on Android and web until their accounts are set: the button says "Not ready yet").

#### Scenario: Busy
- **WHEN** a sign-in is running
- **THEN** no second button can be tapped

## MODIFIED Requirements

### Requirement: App screens during sign-in
Guest sign-in has no screen of its own. The tabs SHALL behave the same in every sign-in state. Signing in with Apple, Google or email happens only on the log in page.

#### Scenario: Loading
- **WHEN** sign-in is still running
- **THEN** the tabs show as normal (no spinner, no blocking)

#### Scenario: Empty, error, locked
- **WHEN** there is no session, sign-in failed, or the server answers `401`
- **THEN** the tabs show as normal; nothing is locked by sign-in
