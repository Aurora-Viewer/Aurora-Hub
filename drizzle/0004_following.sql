CREATE TABLE "last_read" (
	"post_id" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "last_read_post_id_person_id_pk" PRIMARY KEY("post_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "post_step" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "post_step_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"post_id" integer NOT NULL,
	"status" "post_status",
	"released_in" text,
	"text" text,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_step_says_something" CHECK (num_nonnulls("post_step"."status", "post_step"."text") > 0),
	CONSTRAINT "post_step_not_planned_says_why" CHECK ("post_step"."status" is distinct from 'declined' or "post_step"."text" is not null),
	CONSTRAINT "post_step_released_in_only_when_released" CHECK ("post_step"."released_in" is null or "post_step"."status" = 'released')
);
--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "question" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "answer_to" integer;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "helped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "all_read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "last_read" ADD CONSTRAINT "last_read_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "last_read" ADD CONSTRAINT "last_read_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_step" ADD CONSTRAINT "post_step_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_step" ADD CONSTRAINT "post_step_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "last_read_person_idx" ON "last_read" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "post_step_post_idx" ON "post_step" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "post_step_person_idx" ON "post_step" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_answer_to_comment_id_fk" FOREIGN KEY ("answer_to") REFERENCES "public"."comment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comment_answer_idx" ON "comment" USING btree ("answer_to");