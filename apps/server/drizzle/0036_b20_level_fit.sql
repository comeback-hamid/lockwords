-- b20-level-fit (design.md D7). about: 'swipes' (the 20-swipe notice) or 'first_round' (Kai's message after the first
-- round). source: who asked for a plan change ('kai', or the deck-fit check: 'first_round', 'notice').
-- The one-time insert (the last statement): a learner who already swiped 10 or more new words gets a closed first-round
-- row, so Kai never reads their first round now. Its time is the time of their 10th such swipe (the 20-swipe notice
-- counts only later swipes), and it never becomes the newest row of a learner who had a notice since.
ALTER TABLE "kai_notices" ADD COLUMN "about" text DEFAULT 'swipes' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_changes" ADD COLUMN "source" text DEFAULT 'kai' NOT NULL;--> statement-breakpoint
INSERT INTO "kai_notices" ("user_id", "kind", "step", "state", "about", "count_from", "flow", "created_at", "updated_at")
SELECT "user_id", 'fit', 1, 'closed', 'first_round', "tenth", 2, "tenth", "tenth"
FROM (
  SELECT "user_id", "created_at" AS "tenth", row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at", "id") AS "n"
  FROM "review_events"
  WHERE "undone_at" IS NULL
    AND "kind" IN ('got_it', 'hard', 'too_easy', 'easy', 'known')
    AND ("before" ->> 'stage')::int = 0 AND "before" ->> 'plantedAt' IS NULL
) AS "swipes"
WHERE "n" = 10;
