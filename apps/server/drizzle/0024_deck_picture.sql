ALTER TABLE "decks" ADD COLUMN "picture_id" uuid;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "picture_tries" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "picture_tried_at" timestamp with time zone;