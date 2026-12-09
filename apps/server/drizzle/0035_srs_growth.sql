-- SRS and plant growth (item 107, docs/product.md 7.5). planted_at: the first sight of a word; null = unseen.
-- The one-time update for learners from before (the last statement): every word that has a stage above 0 was met, so
-- it is planted on the day of its last review (or the day its card was made). Its stage stays. A word at stage 0
-- stays unseen, also a "Too easy" one. misses starts at 0 for every word (the column default).
ALTER TABLE "cards" ADD COLUMN "planted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "misses" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "last_miss_at" timestamp with time zone;--> statement-breakpoint
UPDATE "cards" SET "planted_at" = coalesce("last_reviewed_at", "created_at") WHERE "stage" > 0 AND "planted_at" IS NULL;
