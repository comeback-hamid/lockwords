CREATE TABLE "plan_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"request" text NOT NULL,
	"state" text DEFAULT 'working' NOT NULL,
	"summary" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kai_messages" ADD COLUMN "choices" jsonb;--> statement-breakpoint
ALTER TABLE "kai_messages" ADD COLUMN "plan_change_id" uuid;--> statement-breakpoint
ALTER TABLE "kai_messages" ADD COLUMN "plan_changed_id" uuid;--> statement-breakpoint
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_changes_user_time" ON "plan_changes" USING btree ("user_id","created_at");