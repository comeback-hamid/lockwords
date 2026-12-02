ALTER TABLE "cards" ADD COLUMN "prepare_tried_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "prepare_started_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "cards_deck_position" ON "cards" USING btree ("deck_id","position");--> statement-breakpoint
CREATE INDEX "cards_replaces" ON "cards" USING btree ("replaces_card_id") WHERE replaces_card_id is not null;--> statement-breakpoint
CREATE INDEX "decks_user" ON "decks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "review_events_card_time" ON "review_events" USING btree ("card_id","created_at");