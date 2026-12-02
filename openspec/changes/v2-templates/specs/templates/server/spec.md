## ADDED Requirements

### Requirement: The template file
A template SHALL be one JSON file per journey in `apps/server/templates/`, named `<id>.json`, with the shape of `docs/v2/contract.md` section 2: `id`, `learning`, `from`, `to`, `focus`, `decks` and `judged`. A deck has `title`, `situation`, `items` (`text`, `kind`, `band`) and `spares` (`text`, `kind`). A template holds names and word lists only.

#### Scenario: The nine English templates
- **WHEN** the tests read `apps/server/templates/`
- **THEN** they find the nine files named in the contract, and every file passes the code checks

### Requirement: Code checks
The server SHALL check a template in code, with no AI, and name every problem with its deck: the counts, the duplicates, the titles, the kinds allowed for the level, the length of an item and the mix of easy, at level and stretch. The limits are in the scenarios.

#### Scenario: A good template
- **WHEN** a template has 36 to 44 decks, 20 to 30 items per deck (10 to 15 from A0), exactly 5 spares per deck and nothing else is wrong
- **THEN** the check finds no problem

#### Scenario: What counts as the same item
- **WHEN** two items differ only by case, punctuation, spaces or a leading "to", "a", "an" or "the"
- **THEN** they are the same item

#### Scenario: Title and length
- **WHEN** two decks have the same title, or an item has more than 8 words, or a `word` has more than 2 words, or a `collocation`, `phrasal_verb` or `idiom` is one word
- **THEN** the check names it

#### Scenario: Phrases at A0
- **WHEN** more than 30 % of the items of an A0 deck are phrases
- **THEN** the check names the deck

#### Scenario: The same item in two decks
- **WHEN** "follow up" is in deck 3 and "Follow up." is in deck 17
- **THEN** the check names a duplicate with both decks

#### Scenario: A spare that is also an item
- **WHEN** a spare of deck 2 is an item of deck 9
- **THEN** the check names a duplicate

#### Scenario: An idiom at A0
- **WHEN** a template from A0 has an item or a spare of kind `idiom`, `phrasal_verb` or `collocation`
- **THEN** the check names it as a kind that is not allowed at this level

#### Scenario: An idiom at A1
- **WHEN** a template from A1 has an item of kind `idiom`
- **THEN** the check names it

#### Scenario: Wrong counts
- **WHEN** a deck from B1 has 19 items, or 4 spares, or an A0 deck has 16 items
- **THEN** the check names the deck and the count

#### Scenario: The mix
- **WHEN** a deck from A1 or higher has less than 15 % easy items, or less than 35 % at level items, or less than 15 % stretch items
- **THEN** the check names the deck and the band

#### Scenario: Too many single words at a high level
- **WHEN** more than half of the items of a template from B1 or higher are of kind `word`
- **THEN** the check names it

### Requirement: The agent loop
The agent SHALL make a template in rounds of judging and fixing, 3 at most. The writer writes an outline and then the decks. In each round the code checks run, two judges score every deck, and a chief judge step turns the checks and both reports into a list of fixes, each `must` or `should`. If the template does not pass, the writer rewrites only the decks that have fixes.

#### Scenario: What the judges look at
- **WHEN** a judge gets a template
- **THEN** it is asked to score every deck for level fit, real-life usefulness and mistakes, and to list duplicates across decks and offensive content

#### Scenario: What a pass is
- **WHEN** the code checks find nothing, no fix is `must`, and the mean of the two judges' scores is 85 or more
- **THEN** the template passes

#### Scenario: What the file keeps
- **WHEN** a template is saved
- **THEN** `judged` holds the two judges' model names, the mean score, the number of rounds, whether it passed, and short notes

#### Scenario: Code problems are left at the end
- **WHEN** the template still fails the code checks after the rounds and 3 more tries on those problems alone
- **THEN** it is not saved under its final name

#### Scenario: It passes in the first round
- **WHEN** the code checks find nothing and both judges score 90 with no `must` fix
- **THEN** the writer is not asked to fix anything, and `judged` says 1 round and passed

#### Scenario: A fix, then a pass
- **WHEN** round 1 has a `must` fix for deck 4, and round 2 has none
- **THEN** the writer rewrote only deck 4, and `judged` says 2 rounds and passed

#### Scenario: Three rounds are not enough
- **WHEN** every round has a `must` fix
- **THEN** the loop stops after 3 rounds, the template is judged once more, the `must` fixes of that last judging are made without a new judging, and `judged` says 3 rounds, not passed, and that these fixes were made

#### Scenario: A code problem is a fix
- **WHEN** the code checks find a duplicate and the judges find nothing
- **THEN** the template does not pass this round, and the writer gets the duplicate as a fix

### Requirement: Word rules in the prompts
The writer and the judges SHALL get the level rules of `docs/vocab-engine.md` 2.2 for the learner's level (the frequency ranks for easy, at level and stretch items), the rule "practical language first: phrases, phrasal verbs, collocations and useful expressions, not rare words", and the rule that nothing is above the target level except the spares.

#### Scenario: The prompt for B1 to B2
- **WHEN** the writer's prompt is made for a journey from B1
- **THEN** it holds the engine's text for band 3, the target level B2 and the practical-language rule

### Requirement: A template as a table
The server SHALL write a template as CSV with the columns deck, item, kind and band, one row per item, the spares last in each deck with the band `spare`.

#### Scenario: A deck with one item and one spare
- **WHEN** the deck "Meetings" has the item "follow up" and the spare "circle back"
- **THEN** the CSV has the header and two rows, and the spare's band is `spare`

### Requirement: Templates as a page to read
The server SHALL write the templates as one page for people: per template its name, the number of decks and words and the judges' score; per deck its number, title, situation and its words grouped as easy, at level and stretch, with the spares last.

#### Scenario: A deck on the page
- **WHEN** the page is made for a template whose first deck is "Deck 1" with 12 words
- **THEN** the page has the heading "1. Deck 1", the deck's line with "(12 words)", and the lines "Easy", "At level", "Stretch" and "Spares (harder)" with the words

### Requirement: Save points
The make script SHALL keep its work after the outline, after every batch of decks and after every fix, so a run that stops goes on from there the next time. A stopped run never loses decks that were written.

#### Scenario: A run stops after 20 decks
- **WHEN** the next run of the same template starts and the save point has the outline and 20 decks
- **THEN** the outline is not written again and the writer goes on with deck 21

### Requirement: A second pass over a finished template
The make script SHALL be able to work on a template file that is there already, without writing it from zero: judge and fix it again with 1 to 3 rounds, judge it once without changing a word, or only make the `must` fixes its last judging left.

#### Scenario: Judge only
- **WHEN** a finished template is judged once with "judge only"
- **THEN** no word changes, and `judged` gets the new score

#### Scenario: One more round
- **WHEN** a finished template gets 1 round and still has a `must` fix after it
- **THEN** it is fixed once, judged once more, the `must` fixes of that judging are made, and `judged` says 1 round and not passed

### Requirement: A fixed deck is still that deck
The agent SHALL use a deck the writer hands back only for a deck it was asked to fix, and only when it is still that deck: it has the same title, or it keeps at least 30 % of the deck's items.

#### Scenario: A deck comes back under the wrong number
- **WHEN** the writer hands back a copy of deck 3 as the fix for deck 4
- **THEN** deck 4 stays as it was

### Requirement: The level text for a C1 learner
The writer's and judges' rules for a learner who is at C1 SHALL use a level text of its own, one step above the engine's top band (which is written for B2 to C1): nothing a B2 learner already knows.

#### Scenario: The prompt for C1 to C2
- **WHEN** the writer's prompt is made for a journey from C1
- **THEN** it holds the C1 text and not the engine's text for band 4
