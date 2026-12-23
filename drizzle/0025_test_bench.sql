CREATE TABLE "test" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "test_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" text NOT NULL,
	"build" text,
	"link" text,
	"due" date,
	"task_id" integer,
	"post_id" integer,
	"pull" integer,
	"author_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"steps_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"removed_at" timestamp with time zone,
	"removed_by" uuid
);
--> statement-breakpoint
CREATE TABLE "test_answer" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "test_answer_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"test_id" integer NOT NULL,
	"person_id" uuid,
	"role" text NOT NULL,
	"verdict" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_ask" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "test_ask_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"test_id" integer NOT NULL,
	"person_id" uuid,
	"role" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_ask_is_one_thing" CHECK (num_nonnulls("test_ask"."person_id", "test_ask"."role") = 1)
);
--> statement-breakpoint
CREATE TABLE "test_read" (
	"test_id" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "test_read_test_id_person_id_pk" PRIMARY KEY("test_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "test_step" (
	"test_id" integer NOT NULL,
	"place" integer NOT NULL,
	"text" text NOT NULL,
	"expect" text DEFAULT '' NOT NULL,
	CONSTRAINT "test_step_test_id_place_pk" PRIMARY KEY("test_id","place")
);
--> statement-breakpoint
ALTER TABLE "picture" DROP CONSTRAINT "picture_of_one_text";--> statement-breakpoint
ALTER TABLE "picture" ADD COLUMN "test_answer_id" integer;--> statement-breakpoint
ALTER TABLE "test" ADD CONSTRAINT "test_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test" ADD CONSTRAINT "test_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test" ADD CONSTRAINT "test_author_id_person_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test" ADD CONSTRAINT "test_closed_by_person_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test" ADD CONSTRAINT "test_removed_by_person_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_answer" ADD CONSTRAINT "test_answer_test_id_test_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."test"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_answer" ADD CONSTRAINT "test_answer_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_ask" ADD CONSTRAINT "test_ask_test_id_test_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."test"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_ask" ADD CONSTRAINT "test_ask_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_read" ADD CONSTRAINT "test_read_test_id_test_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."test"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_read" ADD CONSTRAINT "test_read_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_step" ADD CONSTRAINT "test_step_test_id_test_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."test"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "test_task_idx" ON "test" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "test_post_idx" ON "test" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "test_author_idx" ON "test" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "test_closed_by_idx" ON "test" USING btree ("closed_by");--> statement-breakpoint
CREATE INDEX "test_removed_by_idx" ON "test" USING btree ("removed_by");--> statement-breakpoint
CREATE UNIQUE INDEX "test_answer_person_idx" ON "test_answer" USING btree ("test_id","person_id");--> statement-breakpoint
CREATE INDEX "test_answer_theirs_idx" ON "test_answer" USING btree ("person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "test_ask_person_idx" ON "test_ask" USING btree ("test_id","person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "test_ask_role_idx" ON "test_ask" USING btree ("test_id","role");--> statement-breakpoint
CREATE INDEX "test_ask_theirs_idx" ON "test_ask" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "test_read_person_idx" ON "test_read" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_test_answer_id_test_answer_id_fk" FOREIGN KEY ("test_answer_id") REFERENCES "public"."test_answer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "picture_test_answer_idx" ON "picture" USING btree ("test_answer_id");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_of_one_text" CHECK (num_nonnulls("picture"."post_id", "picture"."comment_id", "picture"."message_id", "picture"."task_id", "picture"."task_comment_id", "picture"."feed_post_id", "picture"."test_answer_id") = 1);