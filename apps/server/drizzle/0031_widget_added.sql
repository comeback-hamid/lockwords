ALTER TABLE "users" ADD COLUMN "widget_card_closes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "widget_added_at" timestamp with time zone;