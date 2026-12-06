CREATE TABLE "kai_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kai_openers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"day" text NOT NULL,
	"kind" text NOT NULL,
	"card_id" uuid,
	"word" text,
	"answer" text,
	"message_ids" uuid[] DEFAULT '{}' NOT NULL,
	"answered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kai_messages" ADD COLUMN "opener_id" uuid;--> statement-breakpoint
ALTER TABLE "kai_messages" ADD COLUMN "sentence_card_id" uuid;--> statement-breakpoint
ALTER TABLE "kai_events" ADD CONSTRAINT "kai_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD CONSTRAINT "kai_openers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kai_events_name_time" ON "kai_events" USING btree ("name","created_at");--> statement-breakpoint
CREATE INDEX "kai_events_user" ON "kai_events" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "kai_openers_user_day" ON "kai_openers" USING btree ("user_id","day");