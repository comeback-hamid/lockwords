CREATE TABLE "kai_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"step" integer NOT NULL,
	"state" text NOT NULL,
	"count_from" timestamp with time zone NOT NULL,
	"quiet_until" timestamp with time zone,
	"plan_change_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "last_check_id" uuid;--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "next" jsonb;--> statement-breakpoint
ALTER TABLE "review_days" ADD COLUMN "practiced" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "kai_notices" ADD CONSTRAINT "kai_notices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kai_notices_user_time" ON "kai_notices" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "kai_notices_one_live" ON "kai_notices" USING btree ("user_id") WHERE "kai_notices"."state" <> 'closed';