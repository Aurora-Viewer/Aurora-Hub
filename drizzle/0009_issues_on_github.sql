CREATE TABLE "issue" (
	"post_id" integer PRIMARY KEY NOT NULL,
	"project" text NOT NULL,
	"number" integer,
	"made" boolean NOT NULL,
	"open" boolean DEFAULT true NOT NULL,
	"wanted" text,
	"tried_at" timestamp with time zone,
	"refused" boolean DEFAULT false NOT NULL,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "issue_number_idx" ON "issue" USING btree ("project","number");--> statement-breakpoint
CREATE INDEX "issue_wanted_idx" ON "issue" USING btree ("created_at") WHERE "issue"."wanted" is not null;--> statement-breakpoint
CREATE INDEX "issue_person_idx" ON "issue" USING btree ("person_id");