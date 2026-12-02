ALTER TABLE "decks" ADD COLUMN "pictures_tries" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "pictures_tried_at" timestamp with time zone;