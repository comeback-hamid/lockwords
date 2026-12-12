ALTER TABLE "plans" ADD COLUMN "draft" jsonb;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "draft_state" text;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "draft_key" text;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "draft_started_at" timestamp with time zone;