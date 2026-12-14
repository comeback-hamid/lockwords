## ADDED Requirements

### Requirement: Delete account removes the login too
`DELETE /v1/me` SHALL remove the learner's rows as before, then delete the learner's Supabase login. The body MAY carry `{ "appleCode": string }`; then the server SHALL swap the code for an Apple token and revoke it. A failed Supabase or Apple step SHALL be logged and SHALL NOT undo the delete. A call with no body SHALL work as before (old apps).

#### Scenario: Signed-in learner deletes
- **WHEN** a learner with an email login calls `DELETE /v1/me`
- **THEN** the answer is `204`, the rows are gone, and the Supabase user is deleted

#### Scenario: Apple learner deletes
- **WHEN** the body has `appleCode`
- **THEN** the server calls Apple's token and revoke endpoints once each, and answers `204`

#### Scenario: Apple is down
- **WHEN** Apple's revoke fails
- **THEN** the answer is still `204` and the failure is logged without the code

#### Scenario: Old app
- **WHEN** an old app calls `DELETE /v1/me` with no body
- **THEN** the answer is `204`, as before
