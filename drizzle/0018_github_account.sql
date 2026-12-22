CREATE TABLE "github_account" (
	"person_id" uuid PRIMARY KEY NOT NULL,
	"github_id" bigint NOT NULL,
	"login" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "github_account_github_id_unique" UNIQUE("github_id")
);
--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "assignee" bigint;--> statement-breakpoint
ALTER TABLE "github_account" ADD CONSTRAINT "github_account_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;