ALTER TABLE "review_days" ADD COLUMN "last_check_card_id" uuid;--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "last_check_at" timestamp with time zone;