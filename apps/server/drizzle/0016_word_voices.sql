CREATE TABLE "word_voices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"language" text NOT NULL,
	"text" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "word_voices_language_text" UNIQUE("language","text")
);
--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "voice_id" uuid;