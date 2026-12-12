## ADDED Requirements

### Requirement: The minutes page asks for the plan's draft
After the minutes page saves the profile, the app SHALL call `POST /v1/plan/draft` without waiting for it. A failed call SHALL show nothing and stop nothing.

#### Scenario: Yes on a minutes page
- **WHEN** the learner taps yes and the profile is saved
- **THEN** the draft is asked for and the Kai chat opens at once

#### Scenario: The draft call fails
- **WHEN** the draft call fails
- **THEN** no error shows and the Kai chat opens

#### Scenario: The profile is not saved
- **WHEN** saving the profile fails
- **THEN** no draft is asked for
