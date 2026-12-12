## ADDED Requirements

### Requirement: The minutes question replaces words a day
After the goal (and the exam page), onboarding SHALL ask for a daily minimum in place of "Words a day" (O9), with up to three pages that look the same: the same picture on top, a title, one short line, a big main button for yes, and on the first two pages a small quiet text link for no. All pages keep the step number of the old page. Every text stresses "at least" or "just".

#### Scenario: Words a day is gone
- **WHEN** a new learner goes through onboarding
- **THEN** no page asks for a number of words a day

#### Scenario: The save fails
- **WHEN** the profile cannot be saved after a yes
- **THEN** the page stays, says it could not save, and yes can be tapped again

### Requirement: Page 1, at least 4 minutes
The first page SHALL say "Can you practice at least 4 minutes a day?", the line "Just 4 minutes a day is how new words stay with you.", the main button "Yes, I can do 4 minutes" and the quiet link "Not every day". Yes saves `dailyMinutes: 4` and the profile, then the Kai chat starts.

#### Scenario: Yes
- **WHEN** the learner taps "Yes, I can do 4 minutes"
- **THEN** the profile is saved with `dailyMinutes: 4` and the Kai chat opens

#### Scenario: The main answer stands out
- **WHEN** the page shows
- **THEN** yes is the full-width main button and "Not every day" is a small text link under it

### Requirement: Page 2, at least 3 minutes
"Not every day" SHALL open the same page for 3 minutes: "How about at least 3 minutes a day?", the line "Just 3 minutes still makes a big difference.", the main button "Yes, 3 minutes works" and the quiet link "Still too much". Yes saves `dailyMinutes: 3`. Back goes to page 1.

#### Scenario: Three minutes
- **WHEN** the learner taps "Not every day", then "Yes, 3 minutes works"
- **THEN** the profile is saved with `dailyMinutes: 3` and the Kai chat opens

### Requirement: Page 3, just 2 minutes, yes only
"Still too much" SHALL open the same page for 2 minutes: "Just 2 minutes a day?", the line "Everybody can do 2 minutes.", and only the main button "Yes, I can do 2 minutes". There is no no. Back goes to page 2. There is no 1-minute goal.

#### Scenario: Two minutes
- **WHEN** the learner reaches page 3 and taps yes
- **THEN** the profile is saved with `dailyMinutes: 2` and the Kai chat opens

#### Scenario: No way to say no
- **WHEN** page 3 shows
- **THEN** it has no text link and no other answer than yes

### Requirement: The plan box shows minutes
The plan box in the onboarding chat ("Your plan is ready") SHALL show the daily minimum ("At least 4 min a day") where it showed the words a day.

#### Scenario: A learner who picked 2 minutes
- **WHEN** the plan box shows for a learner with 2 minutes a day
- **THEN** it shows "At least 2 min a day" and no words a day
