CREATE TABLE "plans" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"steps" text[] DEFAULT '{}' NOT NULL,
	"template_id" text,
	"sentence" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quick_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"card_id" uuid NOT NULL,
	"type" text NOT NULL,
	"prompt" text NOT NULL,
	"options" text[] NOT NULL,
	"answer" integer NOT NULL,
	"options_in" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "band" text;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "plan_state" text;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "position" integer;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "situation" text;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "spares" jsonb;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "exam" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "words_per_day" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "app_language" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "occupation" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "target_date" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "target_note" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "first_words" text;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_checks" ADD CONSTRAINT "quick_checks_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quick_checks_card" ON "quick_checks" USING btree ("card_id");