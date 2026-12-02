## ADDED Requirements

### Requirement: The app's language follows the learner
The app SHALL show its own texts in the learner's own language when their level is A0 or A1 (Brand new, Beginner, or a word test result of A1) and the profile's `appLanguage` is not set. For every other level it SHALL use the learned language. A set `appLanguage` (`native` or `target`) wins over the level. A language with no file is shown in English. Before the learner's own language and level are both known, the app is in English. The choice is kept on the phone, so the app opens in it.

#### Scenario: A beginner who speaks Spanish
- **WHEN** a learner picks Spanish as their own language and "Brand new" as their level in onboarding
- **THEN** the next page is in Spanish, and so are the words-a-day page and the first-round tutorial

#### Scenario: An intermediate learner
- **WHEN** a learner of English who speaks Spanish picks "Intermediate"
- **THEN** the app stays in English

#### Scenario: A language with no file
- **WHEN** a beginner's own language is one the app has no file for
- **THEN** the app is in English

#### Scenario: The Profile switch
- **WHEN** a learner picks the other language in Profile → App language
- **THEN** the page changes language at once, and the choice is saved to the profile

### Requirement: Twenty languages, made ahead of time and checked
The app SHALL carry a file with every key of `en.json` for each of the 20 languages of `src/i18n/languages.json`. A count uses the language's own plural forms. A check SHALL fail when a file breaks a rule.

#### Scenario: The languages
- **WHEN** the list of languages is read
- **THEN** it is Persian, Arabic, Turkish, Spanish, Portuguese (Brazil), French, German, Italian, Russian, Ukrainian, Polish, Hindi, Urdu, Bengali, Indonesian, Vietnamese, Thai, Chinese (Simplified), Japanese, Korean

#### Scenario: What the check catches
- **WHEN** a file has a `{slot}` that differs from the English text, a missing plural form, a lost "Lockwords" or "Kai", a short label much longer than the English one, or a text made from an older English text
- **THEN** the check fails and names the key

#### Scenario: A new key with no translation
- **WHEN** a developer adds a key to `en.json` and does not run the translation script
- **THEN** `npm test` fails and names the key and the languages

#### Scenario: A Russian count
- **WHEN** the app is in Russian and a round has 1, 3 and 5 words left
- **THEN** the three texts use the Russian forms for one, a few and many

### Requirement: Right-aligned text for right-to-left languages
When the app's language is Persian, Arabic, Urdu or Hebrew, app text with no alignment of its own SHALL be right-aligned and written right to left. Centered text stays centered. Text is drawn in the font of its script (`src/theme/script-font.ts`). Layouts are not mirrored.

#### Scenario: Persian
- **WHEN** the app is in Persian
- **THEN** a title is right-aligned, in Vazirmatn, and a centered button label stays centered
