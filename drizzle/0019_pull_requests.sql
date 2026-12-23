CREATE TABLE "pull" (
	"project" text NOT NULL,
	"number" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"title" text NOT NULL,
	"state" text NOT NULL,
	"draft" boolean NOT NULL,
	"queued" boolean NOT NULL,
	"conflict" boolean NOT NULL,
	"checks" text NOT NULL,
	"labels" text[] DEFAULT '{}'::text[] NOT NULL,
	"head" text NOT NULL,
	"additions" integer NOT NULL,
	"deletions" integer NOT NULL,
	"files" integer NOT NULL,
	"first" boolean NOT NULL,
	"locked" boolean NOT NULL,
	"locked_for" text NOT NULL,
	"review" text,
	"reviewer_id" bigint,
	"reviewer" text,
	"review_text" text,
	"review_head" text,
	"reviewed_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	CONSTRAINT "pull_project_number_pk" PRIMARY KEY("project","number")
);
--> statement-breakpoint
CREATE TABLE "review_request" (
	"project" text NOT NULL,
	"number" integer NOT NULL,
	"message" text,
	"answer" text,
	"answer_text" text,
	"answer_head" text,
	"answered_by" uuid,
	"answered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_request_project_number_pk" PRIMARY KEY("project","number")
);
--> statement-breakpoint
ALTER TABLE "github_account" ADD COLUMN "keys" text;--> statement-breakpoint
ALTER TABLE "github_account" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pull" ADD CONSTRAINT "pull_person_id_github_account_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."github_account"("person_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_request" ADD CONSTRAINT "review_request_answered_by_person_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_request" ADD CONSTRAINT "review_request_project_number_pull_project_number_fk" FOREIGN KEY ("project","number") REFERENCES "public"."pull"("project","number") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pull_person_idx" ON "pull" USING btree ("person_id");