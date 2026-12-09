ALTER TABLE "kai_messages" ADD COLUMN "words" jsonb;--> statement-breakpoint
ALTER TABLE "kai_messages" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "kai_messages" ADD COLUMN "card_id" uuid;