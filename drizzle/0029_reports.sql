ALTER TYPE "public"."decision_what" ADD VALUE 'keep' BEFORE 'hide-comment';--> statement-breakpoint
ALTER TYPE "public"."decision_what" ADD VALUE 'keep-comment' BEFORE 'hide-comment';--> statement-breakpoint
CREATE TABLE "report" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "report_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"post_id" integer,
	"comment_id" integer,
	"person_id" uuid NOT NULL,
	"fault" text NOT NULL,
	"words" text,
	"decision_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_about_one_thing" CHECK (num_nonnulls("report"."post_id", "report"."comment_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_comment_id_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_decision_id_decision_id_fk" FOREIGN KEY ("decision_id") REFERENCES "public"."decision"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "report_post_idx" ON "report" USING btree ("post_id","person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "report_comment_idx" ON "report" USING btree ("comment_id","person_id");--> statement-breakpoint
CREATE INDEX "report_person_idx" ON "report" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "report_decision_idx" ON "report" USING btree ("decision_id");