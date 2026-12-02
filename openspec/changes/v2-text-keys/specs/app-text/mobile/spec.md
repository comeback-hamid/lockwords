## ADDED Requirements

### Requirement: App text comes from one file
Every text the app itself shows or reads aloud (buttons, labels, questions, hints, error lines, screen reader names) SHALL come from `src/i18n/en.json` by a key, read with `t()` or `useT()`. Texts from the server (Kai's lines, words, meanings, deck names) are not app text. A text may have `{name}` slots and a plural form chosen by a count.

#### Scenario: English is unchanged
- **WHEN** the app's language is English
- **THEN** every screen shows the same texts as before this change

#### Scenario: A slot
- **WHEN** the level screen asks for its title with the language "Spanish"
- **THEN** the title is "Your Spanish level"

#### Scenario: A plural
- **WHEN** Review has 1 card due, and then 4 cards due
- **THEN** it says "1 card due today", and then "4 cards due today"

#### Scenario: A typed text is caught
- **WHEN** a developer types a text straight into a kept screen
- **THEN** `npm run lint` fails and names the line

### Requirement: One app language, changed in one place
The app SHALL keep its language as one value in `src/i18n`. It is English until the translation stream turns other languages on. Another language's file may be added while the app runs; a key that file does not have falls back to English. When the language changes, screens on display show the new language without a restart. Right-to-left languages are only marked as such (for right-aligned text); layouts are not mirrored.

#### Scenario: Fallback, key by key
- **WHEN** the language is Spanish and the Spanish file has "Continue" but not "Back"
- **THEN** the button says "Continuar" and the back button's name is "Back"

#### Scenario: Switch while the app runs
- **WHEN** the language changes while a screen is open
- **THEN** the screen's texts change at once
