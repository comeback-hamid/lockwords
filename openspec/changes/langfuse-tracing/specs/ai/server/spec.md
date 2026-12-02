# Spec Delta

## ADDED Requirements

### Requirement: Prompts for the main tasks come from Langfuse when it is on
For `make_deck`, `use_it_feedback` and `kai_reply`, the server SHALL use the prompt labelled `production` in Langfuse when the keys are set and the fetch works. Otherwise it SHALL use the prompt in code.

#### Scenario: Langfuse is down
- **WHEN** the prompt fetch fails or times out
- **THEN** the call uses the prompt in code and the learner sees no difference

#### Scenario: No keys
- **WHEN** the server starts with no Langfuse keys
- **THEN** every task uses the prompt in code and sends nothing

### Requirement: Every AI call is traced
With the keys set, each AI call SHALL send a trace with the task, the model, the prompt version, the time, the token counts and ok or failed. A trace SHALL NOT hold an email, a token or a user id (only an anonymous id).

#### Scenario: A failed call
- **WHEN** a model call fails
- **THEN** the trace says failed with the reason and the call still falls back as before

### Requirement: One client for every model call
A model answer SHALL be checked against its shape and, if the shape is wrong, the call SHALL be tried once more before it counts as failed.

#### Scenario: Bad shape once
- **WHEN** the first answer has the wrong shape and the second is right
- **THEN** the second answer is used and the trace shows two tries
