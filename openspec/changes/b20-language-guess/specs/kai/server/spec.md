## ADDED Requirements

### Requirement: Kai's fixed lines are made ahead of time
For each approved app language, Kai's fixed lines (the onboarding chat, Use it, Kai's notices) SHALL be translated and reviewed before the build and kept in the repo, one file per language. `GET /v1/kai/script` SHALL answer from that file, with no model call and no database read, in the same answer shape as before.

#### Scenario: Persian from the file
- **WHEN** the app asks for the script with `native` Persian and `learning` English
- **THEN** `native` comes from the Persian file and no AI call is made, also on an empty database

#### Scenario: Persian named in its own letters
- **WHEN** `native` is «فارسی» or `fa`
- **THEN** the same Persian file is used

### Requirement: Languages without a file work as before
A language with no file SHALL be translated once and kept in the database, as before.

#### Scenario: Turkish with no file yet
- **WHEN** `native` is Turkish and Turkish has no file
- **THEN** the script is translated once and kept in the database

### Requirement: Kai's files are checked
A server test SHALL fail when a language file misses a key of the English script, or a line breaks a place holder or the count of `**bold**` marks.

#### Scenario: Broken file
- **WHEN** the Persian file lacks `{name}` in `planReady`
- **THEN** the test fails and names the key
