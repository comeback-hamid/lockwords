## ADDED Requirements

### Requirement: Paywall step 1 (what you get)
Step 1 SHALL show the learner's two hardest words on an iPhone lock screen, the headline, four lines with check marks, three testimonials, the price line, Continue, a close button and Restore · Terms · Privacy. The price comes from the store. It is soft: closing it keeps the free plan.

#### Scenario: The words on step 1
- **WHEN** step 1 shows
- **THEN** it shows "Let's make these words stick", "Review words on your lock screen", "A plan designed just for you", "Learn words you'll really use", "Review right before you forget", "7 days free, then <yearly price> a year" and "Continue"

#### Scenario: The learner's own words
- **WHEN** step 1 shows after a first round with at least two hard words
- **THEN** the lock screen shows the two hardest words with their meanings

#### Scenario: Fewer than two hard words
- **WHEN** the first round had fewer than two hard words
- **THEN** the lock screen shows the first two words of that round

#### Scenario: Testimonials
- **WHEN** step 1 shows
- **THEN** a row that scrolls sideways shows Yi-Ting, Lucas and Sofia, each with a round photo, name, country and flag on a line that is never cut, in every language; without a photo in the build the first letter shows; a build for real users leaves the row out until each person gave a written OK for the quote, the photo and the name shown

#### Scenario: Continue
- **WHEN** the learner taps Continue
- **THEN** step 2 shows

#### Scenario: Close
- **WHEN** the learner taps the close button on step 1
- **THEN** the paywall closes, the learner stays on the free plan, and the one-time screens never show again

### Requirement: Paywall step 2 (free week)
Step 2 SHALL explain the free week with a three-row timeline, a reminder switch, "No payment now", the price line, "Start my free week", a back arrow, a close button and Restore · Terms · Privacy. Prices and dates are real.

#### Scenario: The words on step 2
- **WHEN** step 2 shows
- **THEN** it shows "We'll remind you before your trial ends", "Everything opens. Practice as much as you like.", "We'll remind you. No surprises.", "Your year starts: <yearly price>. Cancel any time before, in one tap.", "Remind me before it ends", "No payment now", "7 days free, then <yearly price> a year (<weekly price> a week)" and "Start my free week"

#### Scenario: Dates
- **WHEN** step 2 shows on a given day
- **THEN** the second row shows the date 5 days later and the third row the date 7 days later

#### Scenario: Start the free week
- **WHEN** the learner taps "Start my free week"
- **THEN** the store's purchase sheet for the yearly plan with the 7-day free trial opens

#### Scenario: Reminder switch
- **WHEN** the learner turns "Remind me before it ends" off
- **THEN** no trial reminder is planned, and the switch stays off when step 2 shows again

#### Scenario: Back
- **WHEN** the learner taps the back arrow
- **THEN** step 1 shows again

#### Scenario: Close
- **WHEN** the learner taps the close button on step 2
- **THEN** the paywall closes and the learner stays on the free plan

### Requirement: The free week was used before
When the store does not clearly say that this learner can have the free week, the paywall SHALL promise nothing free.

#### Scenario: Used before
- **WHEN** the paywall opens for a learner whose Apple account had the free week before
- **THEN** step 1 shows "<yearly price> a year" and "Get Lockwords Pro", which opens the store's sheet, and step 2 never shows

### Requirement: Buying and restoring
The iPhone app SHALL buy and restore through the store, and SHALL open Pro only when the store said yes. The learner's id at the store's service is our own user id.

#### Scenario: Bought
- **WHEN** the store says yes
- **THEN** the app asks the server to read the learner again, Pro opens, the paywall closes, and the reminder is planned for day 5 when the switch is on

#### Scenario: The store's sheet is closed
- **WHEN** the learner closes the store's sheet
- **THEN** the same page stays, with no message

#### Scenario: It failed
- **WHEN** there is no connection, or the store gives an error
- **THEN** a short message says so and the learner can try again

#### Scenario: Restore
- **WHEN** the learner taps Restore
- **THEN** Pro opens when the Apple account has it, else a message says that nothing was found

#### Scenario: A guest logs in
- **WHEN** a guest who bought Pro logs in to an account they had
- **THEN** Pro moves to that account

#### Scenario: Android and the web
- **WHEN** "Try Pro" is tapped where nothing can be sold
- **THEN** "Lockwords Pro is coming soon" shows, with no buy button

### Requirement: The paywall after the first round
After the first round and the rating ask, the paywall SHALL open once per phone, only for a learner the server calls limited.

#### Scenario: Limits off
- **WHEN** the first round ends and the server does not limit the learner
- **THEN** no paywall opens

### Requirement: Paywall on small screens
On a small screen (iPhone SE, mini) each paywall step SHALL scroll, while its price line, button and links stay fixed at the bottom.

#### Scenario: Small screen
- **WHEN** a paywall step shows on a 375 × 667 screen
- **THEN** the price line and the button are visible without scrolling, and the rest scrolls above them

## REMOVED Requirements

### Requirement: Trial reminder
**Reason**: Replaced by "Paywall step 2 (free week)" (Hamid, 2026-12-14: one yearly plan, final words).
**Migration**: The old trial reminder screen goes; step 2 comes after step 1, not before it.

### Requirement: Paywall
**Reason**: Replaced by "Paywall step 1 (what you get)". There is only one plan now, so "Pick a plan" goes.
**Migration**: The two-plan paywall is removed.
