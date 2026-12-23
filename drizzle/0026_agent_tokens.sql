CREATE TABLE "agent_token" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"name" text NOT NULL,
	"writes" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone,
	"stopped_at" timestamp with time zone,
	CONSTRAINT "agent_token_id_unique" UNIQUE("id")
);
--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "crash_decision" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "post_step" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "task_comment" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "task_step" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "agent_token" ADD CONSTRAINT "agent_token_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_token_person_idx" ON "agent_token" USING btree ("person_id");