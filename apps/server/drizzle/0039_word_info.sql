ALTER TABLE "cards" ADD COLUMN "info" jsonb;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "info_tried_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quick_checks" ADD COLUMN "translation" text;--> statement-breakpoint
ALTER TABLE "quick_checks" ADD COLUMN "translation_answer" text;