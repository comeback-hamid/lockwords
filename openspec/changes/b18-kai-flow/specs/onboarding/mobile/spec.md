## ADDED Requirements

### Requirement: No commitment page after the first round
After the Day 1 card of the first round, the app SHALL NOT ask the learner to commit to a number of days. The page "Keep it going?" (5, 10 or 15 days) is removed for now, and the app SHALL NOT read a commitment kept by an older build.

#### Scenario: The Day 1 card is swiped
- **WHEN** the learner swipes or taps the Day 1 card
- **THEN** Review goes on (Kai's message, the widget card or the next round), and no commitment page opens
