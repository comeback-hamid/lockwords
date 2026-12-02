CREATE TABLE "review_days" (
	"user_id" uuid NOT NULL,
	"review_day" date NOT NULL,
	"extra_new" integer DEFAULT 0 NOT NULL,
	"checked" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "review_days_user_id_review_day_pk" PRIMARY KEY("user_id","review_day")
);
--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "replaces_card_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "widget_card_closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "review_days" ADD CONSTRAINT "review_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;