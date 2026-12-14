ALTER TABLE "kai_openers" ADD COLUMN "note_kind" text;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD COLUMN "asks" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD COLUMN "check" jsonb;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD COLUMN "second_word" text;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD COLUMN "learned" integer;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD COLUMN "replaced" uuid[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "kai_openers" ADD COLUMN "note" jsonb;