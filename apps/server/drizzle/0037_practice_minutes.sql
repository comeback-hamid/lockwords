ALTER TABLE "profiles" ADD COLUMN "daily_minutes" integer;--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "active_seconds" integer;--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "practice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "goal_met_at" timestamp with time zone;