## Purpose

How the app picks its language at first start, how its texts are translated and reviewed ahead of time, which languages are approved, and the one table of every text.

## ADDED Requirements

### Requirement: Language guess at first start
On a fresh install, before the first screen is drawn, the app SHALL guess the learner's language from the phone's preferred languages (all, in order), its region and its time zone. The guess SHALL be the first preferred language that is not English and has app texts; else the language of the country that the region and the time zone both point to, when it has app texts; else English. A signal that cannot be read counts as missing. The guess SHALL never use the network.

#### Scenario: Persian phone
- **WHEN** the preferred languages are Persian, then English
- **THEN** the guess is Persian, from the phone

#### Scenario: English phone in Iran
- **WHEN** the only preferred language is English, the region is Iran and the time zone is Asia/Tehran
- **THEN** the guess is Persian, from the region and time

#### Scenario: Signals do not agree
- **WHEN** the only preferred language is English, the region is the United States and the time zone is Asia/Tehran
- **THEN** the guess is English (no clear guess)

#### Scenario: Second language on the list
- **WHEN** the preferred languages are English, then Arabic
- **THEN** the guess is Arabic, from the phone

#### Scenario: A language with no texts
- **WHEN** the only preferred language is Swahili and the region and time zone point to Kenya
- **THEN** the guess is English

#### Scenario: Nothing can be read
- **WHEN** the phone gives no language, no region and no time zone
- **THEN** the guess is English and the app starts normally

### Requirement: The first screens use the guess
The app SHALL show every screen of a fresh install in the guessed language, starting with the welcome screen, until the learner picks their mother tongue.

#### Scenario: Welcome in Persian
- **WHEN** a fresh install guesses Persian
- **THEN** the welcome screen and "What do you want to learn?" are in Persian

### Requirement: Right to left from the first frame
When the app language is Persian, Arabic, Urdu or Hebrew, the welcome screen, the intro cards and every onboarding page SHALL show right-aligned text and mirrored option rows from their first frame. Swipe meanings SHALL NOT flip: Got it stays a swipe to the right.

#### Scenario: Persian guess on the welcome screen
- **WHEN** a fresh install guesses Persian
- **THEN** the welcome screen's texts are right-aligned in its first frame

#### Scenario: Swipe card in Arabic
- **WHEN** the app is in Arabic and intro card 3 shows
- **THEN** its line says, in Arabic, that a swipe right means less review and a swipe left means more review

### Requirement: No translation on demand
The app SHALL show only app texts that were translated before the build and kept in the repo. No model call SHALL be made to show an app text.

#### Scenario: Any screen in Persian
- **WHEN** the app is in Persian and shows any screen
- **THEN** every app text comes from the Persian file in the app

### Requirement: Every text has its place noted
Every text key SHALL have a "where it shows" note (its screen and its part), and every screen SHALL have a short description. The texts check SHALL fail on a key with no note.

#### Scenario: Key with no note
- **WHEN** a key in the English file has no note
- **THEN** the texts check fails and names the key

### Requirement: Translation with the whole app as context
For an approved language, the translate script SHALL send one screen's texts together, with the screen's description, the whole English app, and the texts already made for that language. The tone SHALL be natural, casual and friendly, as a native speaker writes to a friend; for Persian, the spoken form with تو.

#### Scenario: Persian request
- **WHEN** the script translates the level page into Persian
- **THEN** the request holds all texts of that page, its description, the English app and the Persian texts made so far

#### Scenario: Hamid's own Persian lines
- **WHEN** the app is in Persian, the learner speaks Persian and learns English, and the language choice page shows
- **THEN** the question is «میخوای به فارسی ادامه بدیم؟» and the options are «به فارسی ادامه بدیم» and «سوییچ کنیم به انگلیسی»

### Requirement: A second model reviews each translation
For an approved language, a second model SHALL read each translated screen against the English, the notes and the description. A flagged text SHALL be made again once. A text still flagged SHALL be listed in a review report and SHALL NOT replace the old text.

#### Scenario: Review flags a text twice
- **WHEN** the reviewer flags a Persian text, and flags the new one again
- **THEN** the old text stays and the key is in the Persian review report

#### Scenario: Review passes
- **WHEN** the reviewer finds no problem on a screen
- **THEN** its texts are written to the Persian file

### Requirement: Approved languages
Each app language SHALL be marked approved or not. Only approved languages use the new pipeline. A language that is not approved SHALL keep its texts, and a new or changed key in it SHALL be filled by the previous pipeline, so it never shows English holes. At the start only Persian is approved.

#### Scenario: New text while only Persian is approved
- **WHEN** a change adds a key and the translate script runs
- **THEN** Persian gets it with a review, and the other 23 languages get it from the previous pipeline

#### Scenario: Approving a language
- **WHEN** a language is marked approved and the script runs for it with every key made again
- **THEN** every text of that language comes from the new pipeline

### Requirement: One table of every text
The repo SHALL hold `docs/app-texts.csv`: one row per text key (app texts and Kai's fixed lines), with the columns key, where it shows, English, then one column per app language. A script SHALL make it from the text files, in UTF-8 with a byte order mark so Numbers and Excel show Persian and Arabic right.

#### Scenario: Kai's lines in the table
- **WHEN** the table is made
- **THEN** it has a row for each of Kai's fixed lines, with the Persian text from the server's Persian file

#### Scenario: Empty cell
- **WHEN** a language has no text for a key (Kai's lines in a language not made ahead of time yet)
- **THEN** that cell is empty and the row is still there

### Requirement: The table is never out of date
A test SHALL fail when `docs/app-texts.csv` differs from what the script makes. The translate script SHALL make the table again at its end.

#### Scenario: Out of date table
- **WHEN** a key is added to the English file and the table is not made again
- **THEN** the test fails and says to run the table script
