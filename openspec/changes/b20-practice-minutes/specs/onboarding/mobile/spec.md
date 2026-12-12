## ADDED Requirements

### Requirement: The minutes question replaces words a day
After the goal (and the exam page), onboarding SHALL show one question page in place of "Words a day" (O9): the title "Can you commit just 4 minutes a day to practice your vocabulary?" and two answers, "Yes, 4 minutes" and "No". It keeps the step number of the old page. "Yes" saves 4 minutes and the profile, then the Kai chat starts.

#### Scenario: Yes
- **WHEN** the learner taps "Yes, 4 minutes"
- **THEN** the profile is saved with `dailyMinutes: 4` and the Kai chat opens

#### Scenario: The save fails
- **WHEN** the profile cannot be saved
- **THEN** the page stays, says it could not save, and the answer can be tapped again

#### Scenario: Words a day is gone
- **WHEN** a new learner goes through onboarding
- **THEN** no page asks for a number of words a day

### Requirement: Fewer minutes page
"No" SHALL open a second page with the title "How many minutes can you give?" and three options: 1 minute, 2 minutes, 3 minutes, with 3 picked at the start, and Continue. Continue saves the profile with that number, then the Kai chat starts. Back goes to the first page.

#### Scenario: Two minutes
- **WHEN** the learner taps "No", picks 2 minutes and taps Continue
- **THEN** the profile is saved with `dailyMinutes: 2` and the Kai chat opens

#### Scenario: Changed their mind
- **WHEN** the learner taps "No", then Back
- **THEN** the 4 minutes question shows again

### Requirement: The plan box shows minutes
The plan box in the onboarding chat ("Your plan is ready") SHALL show the daily minutes ("4 min a day") where it showed the words a day.

#### Scenario: A learner who picked 1 minute
- **WHEN** the plan box shows for a learner with 1 minute a day
- **THEN** it shows "1 min a day" and no words a day
