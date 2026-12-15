ALTER TABLE "word_voices" ADD COLUMN "voice" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- German sounds were made by the German voice (Theo), so they are right already. The others are said again when needed.
UPDATE "word_voices" SET "voice" = 'TIKjTeWOFujJEvXK1qIU' WHERE "language" IN ('de', 'german');
