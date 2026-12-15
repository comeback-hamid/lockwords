## ADDED Requirements

### Requirement: The server reads Pro from RevenueCat
The server SHALL learn who has Pro only from RevenueCat. It SHALL NOT believe the phone or the words inside a webhook.

#### Scenario: A webhook
- **WHEN** RevenueCat calls `POST /webhooks/revenuecat` with the right secret
- **THEN** the server reads each learner in the event from RevenueCat and keeps that answer

#### Scenario: A wrong secret
- **WHEN** the secret is wrong, missing, or not set on the server
- **THEN** the answer is 401 and nothing is read

#### Scenario: After a purchase
- **WHEN** the app calls `POST /v1/access/refresh`
- **THEN** the server reads the learner from RevenueCat and answers with the new plan

#### Scenario: A lost webhook
- **WHEN** the paid time is over in the table and the learner asks for their plan
- **THEN** the server reads RevenueCat again, at most every 10 minutes

#### Scenario: RevenueCat does not answer
- **WHEN** RevenueCat is down or refuses the key
- **THEN** every learner keeps the plan they have, and a webhook is answered with 500 so it is sent again
