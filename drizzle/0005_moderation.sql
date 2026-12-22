CREATE TYPE "public"."decision_what" AS ENUM('publish', 'reject', 'merge', 'separate');--> statement-breakpoint
CREATE TYPE "public"."post_hidden" AS ENUM('held', 'rejected', 'merged');--> statement-breakpoint
CREATE TABLE "decision" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "decision_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"post_id" integer NOT NULL,
	"what" "decision_what" NOT NULL,
	"other_id" integer,
	"comment_id" integer,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	CONSTRAINT "decision_about_two_posts" CHECK (("decision"."what" in ('merge', 'separate')) = ("decision"."other_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "look_alike" (
	"post_id" integer NOT NULL,
	"other_id" integer NOT NULL,
	"place" integer NOT NULL,
	"shared" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "look_alike_post_id_other_id_pk" PRIMARY KEY("post_id","other_id")
);
--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "came_from" integer;--> statement-breakpoint
ALTER TABLE "follow" ADD COLUMN "came_from" integer;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "born" date;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "payment_info" boolean;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "hidden" "post_hidden";--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "merged_into" integer;--> statement-breakpoint
ALTER TABLE "sign_in_code" ADD COLUMN "born" date;--> statement-breakpoint
ALTER TABLE "sign_in_code" ADD COLUMN "payment_info" boolean;--> statement-breakpoint
ALTER TABLE "vote" ADD COLUMN "came_from" integer;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_other_id_post_id_fk" FOREIGN KEY ("other_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_comment_id_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "look_alike" ADD CONSTRAINT "look_alike_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "look_alike" ADD CONSTRAINT "look_alike_other_id_post_id_fk" FOREIGN KEY ("other_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decision_post_idx" ON "decision" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "decision_other_idx" ON "decision" USING btree ("other_id");--> statement-breakpoint
CREATE INDEX "decision_comment_idx" ON "decision" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "decision_person_idx" ON "decision" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "look_alike_other_idx" ON "look_alike" USING btree ("other_id");--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_came_from_post_id_fk" FOREIGN KEY ("came_from") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follow" ADD CONSTRAINT "follow_came_from_post_id_fk" FOREIGN KEY ("came_from") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post" ADD CONSTRAINT "post_merged_into_post_id_fk" FOREIGN KEY ("merged_into") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vote" ADD CONSTRAINT "vote_came_from_post_id_fk" FOREIGN KEY ("came_from") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_hidden_idx" ON "post" USING btree ("hidden","created_at") WHERE "post"."hidden" is not null;--> statement-breakpoint
CREATE INDEX "post_merged_into_idx" ON "post" USING btree ("merged_into");--> statement-breakpoint
ALTER TABLE "post" ADD CONSTRAINT "post_merged_is_hidden" CHECK ("post"."merged_into" is null or "post"."hidden" is not distinct from 'merged');