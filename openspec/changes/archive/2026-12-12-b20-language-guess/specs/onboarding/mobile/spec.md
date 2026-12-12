## ADDED Requirements

### Requirement: Onboarding order with the languages first
A fresh install SHALL show, in order: welcome → "What do you want to learn?" → "What is your mother tongue?" → the four intro cards → level → the language choice (when it shows) → the rest as before. Back on "What do you want to learn?" SHALL open the welcome screen. The progress bar numbers stay: learn 1, mother tongue 2, level 3; the intro cards and the language choice have no number of their own.

#### Scenario: Fresh install
- **WHEN** a learner taps "Let's start" on the welcome screen
- **THEN** "What do you want to learn?" opens, not the first intro card

#### Scenario: After the mother tongue
- **WHEN** the learner picks their mother tongue and taps Continue
- **THEN** the first intro card opens

#### Scenario: After the intro cards
- **WHEN** the learner taps the last intro card's button
- **THEN** the level page opens

#### Scenario: Unfinished learner opens the app again
- **WHEN** onboarding was left on the intro cards and the app starts again
- **THEN** onboarding starts again at the welcome screen

### Requirement: Intro cards in the learner's language
The intro cards SHALL be in the learner's own language when the app has its texts. Card 1's lock-screen word SHALL be in the language being learned, with its meaning in the learner's own language.

#### Scenario: Persian speaker learning Spanish
- **WHEN** the learner picked Spanish and Persian
- **THEN** card 1 shows «la cuenta» with «صورت‌حساب», and the card texts are in Persian

### Requirement: Mother tongue starts with the guess
"What is your mother tongue?" SHALL start with the first-start guess picked, when the guess came from a phone, region or time-zone signal and is not the language being learned. An English fallback (no clear guess) SHALL pick nothing. Picking another language SHALL switch the app to it at once.

#### Scenario: Persian guess
- **WHEN** the guess is Persian and the learner learns English
- **THEN** Persian is picked on the page

#### Scenario: Guess is the learned language
- **WHEN** the guess is Spanish and the learner learns Spanish
- **THEN** nothing is picked

#### Scenario: No clear guess
- **WHEN** the guess is English because no signal was clear
- **THEN** nothing is picked

### Requirement: A guessed language that is not on the list
A guessed language with app texts that is not on the language list (for example Urdu) SHALL be picked as Other with its English name typed in, and SHALL be checked like any typed language.

#### Scenario: Urdu guess
- **WHEN** the guess is Urdu
- **THEN** Other is picked with "Urdu" typed in

### Requirement: Keep going in your language, or switch
Right after the level page, a page SHALL ask whether the app keeps going in the learner's own language or switches to the language they learn. The question and both options SHALL name the languages, never "target language" or "native language". In English: "Keep going in {own}?", "Keep going in {own}", "Switch to {learned}". The option picked when the page opens SHALL be the own language for Brand new and Beginner, and the learned language for every other level.

#### Scenario: Persian beginner
- **WHEN** a Persian speaker learning English picks Beginner and taps Continue
- **THEN** the page asks «میخوای به فارسی ادامه بدیم؟» with «به فارسی ادامه بدیم» picked

#### Scenario: Intermediate learner
- **WHEN** a Persian speaker learning English picks Intermediate
- **THEN** «سوییچ کنیم به انگلیسی» is picked when the page opens

#### Scenario: Back from the next page
- **WHEN** the learner goes back from the next page to the language choice
- **THEN** their last choice is still picked

### Requirement: The language choice decides the app language
On Continue of the language choice, the app SHALL switch to the chosen language at once, and onboarding SHALL save the choice as the profile's App language (`native` or `target`). Until that Continue, the app SHALL stay in the learner's own language, also after a level is picked. The note line under the levels ("From the next page on, the app is in …") SHALL be removed. The choice SHALL win over the level rule; Profile → App language SHALL still change it later.

#### Scenario: Switch
- **WHEN** the learner picks "Switch to English" and taps Continue
- **THEN** the next page is in English and the saved profile has App language `target`

#### Scenario: Keep own language as an advanced learner
- **WHEN** an Advanced learner keeps going in Persian
- **THEN** the rest of the app is in Persian and the saved profile has App language `native`

#### Scenario: Level picked, choice not made yet
- **WHEN** an Advanced Persian speaker picks the level and the choice page opens
- **THEN** the choice page is in Persian

### Requirement: The Kai chat's translation switch follows the choice
The onboarding chat's translation switch SHALL start on when the learner chose their own language, and off when they chose to switch. With no choice (the page was skipped), it SHALL follow the level as before.

#### Scenario: Beginner who switched
- **WHEN** a Beginner chose "Switch to English"
- **THEN** the Kai chat starts with its translation switch off

### Requirement: No choice when a language has no texts
The language choice SHALL NOT show when the learner's own language or the learned language has no app texts. Then the app SHALL follow the level rule as before and the profile's App language SHALL stay empty.

#### Scenario: Own language has no texts
- **WHEN** the learner typed Swahili as their mother tongue
- **THEN** the level page goes straight to the next page and App language is saved empty
