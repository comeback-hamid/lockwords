CREATE TABLE "learner_access" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"test_plan" text,
	"pro_until" timestamp with time zone,
	"trial" boolean DEFAULT false NOT NULL,
	"had_trial" boolean DEFAULT false NOT NULL,
	"source" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "session_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_access" ADD CONSTRAINT "learner_access_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;