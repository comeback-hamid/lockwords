## ADDED Requirements

### Requirement: Paywall step 1 (what you get)
Step 1 SHALL show the learner's two hardest words on an iPhone lock screen, the headline, four lines with check marks, three testimonials, the price line, Continue, a close button and Restore · Terms · Privacy. The price comes from the store. It is soft: closing it keeps the free plan.

#### Scenario: The words on step 1
- **WHEN** step 1 shows
- **THEN** it shows "Let's make these words stick", "Review words from your lock screen, without opening the app", "A plan designed just for you", "Learn words you'll really use", "Review with flashcards, without the flashcard hassle", "7 days free, then <yearly price> a year" and "Continue"

#### Scenario: The learner's own words
- **WHEN** step 1 shows after a first round with at least two hard words
- **THEN** the lock screen shows the two hardest words with their meanings

#### Scenario: Fewer than two hard words
- **WHEN** the first round had fewer than two hard words
- **THEN** the lock screen shows the first two words of that round

#### Scenario: Testimonials
- **WHEN** step 1 shows
- **THEN** a row that scrolls sideways shows Mina, Lucas and Sofia, each with photo, country and language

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
