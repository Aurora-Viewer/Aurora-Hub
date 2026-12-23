CREATE TABLE "epic" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "epic_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" text NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"owner_id" uuid,
	"release" text,
	"highlighted" boolean DEFAULT false NOT NULL,
	"why" text,
	"author_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	CONSTRAINT "epic_why_only_when_highlighted" CHECK ("epic"."why" is null or "epic"."highlighted")
);
--> statement-breakpoint
CREATE TABLE "epic_item" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "epic_item_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"epic_id" integer NOT NULL,
	"task_id" integer,
	"post_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "epic_item_is_one_thing" CHECK (num_nonnulls("epic_item"."task_id", "epic_item"."post_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "epic_label" (
	"epic_id" integer NOT NULL,
	"label_id" integer NOT NULL,
	CONSTRAINT "epic_label_epic_id_label_id_pk" PRIMARY KEY("epic_id","label_id")
);
--> statement-breakpoint
CREATE TABLE "task" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "task_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"in_column" text DEFAULT 'backlog' NOT NULL,
	"priority" text,
	"post_id" integer,
	"author_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"removed_by" uuid
);
--> statement-breakpoint
CREATE TABLE "task_comment" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "task_comment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"task_id" integer NOT NULL,
	"author_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "task_label" (
	"task_id" integer NOT NULL,
	"label_id" integer NOT NULL,
	CONSTRAINT "task_label_task_id_label_id_pk" PRIMARY KEY("task_id","label_id")
);
--> statement-breakpoint
CREATE TABLE "task_read" (
	"task_id" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "task_read_task_id_person_id_pk" PRIMARY KEY("task_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "task_step" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "task_step_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"task_id" integer NOT NULL,
	"in_column" text NOT NULL,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "picture" DROP CONSTRAINT "picture_of_one_text";--> statement-breakpoint
ALTER TABLE "work" ALTER COLUMN "post_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "picture" ADD COLUMN "task_id" integer;--> statement-breakpoint
ALTER TABLE "picture" ADD COLUMN "task_comment_id" integer;--> statement-breakpoint
ALTER TABLE "work" ADD COLUMN "task_id" integer;--> statement-breakpoint
ALTER TABLE "work" ADD COLUMN "task_step_id" integer;--> statement-breakpoint
ALTER TABLE "epic" ADD CONSTRAINT "epic_owner_id_person_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epic" ADD CONSTRAINT "epic_author_id_person_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epic" ADD CONSTRAINT "epic_closed_by_person_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epic_item" ADD CONSTRAINT "epic_item_epic_id_epic_id_fk" FOREIGN KEY ("epic_id") REFERENCES "public"."epic"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epic_item" ADD CONSTRAINT "epic_item_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epic_item" ADD CONSTRAINT "epic_item_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epic_label" ADD CONSTRAINT "epic_label_epic_id_epic_id_fk" FOREIGN KEY ("epic_id") REFERENCES "public"."epic"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epic_label" ADD CONSTRAINT "epic_label_label_id_label_id_fk" FOREIGN KEY ("label_id") REFERENCES "public"."label"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_author_id_person_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_removed_by_person_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_comment" ADD CONSTRAINT "task_comment_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_comment" ADD CONSTRAINT "task_comment_author_id_person_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_label" ADD CONSTRAINT "task_label_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_label" ADD CONSTRAINT "task_label_label_id_label_id_fk" FOREIGN KEY ("label_id") REFERENCES "public"."label"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_read" ADD CONSTRAINT "task_read_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_read" ADD CONSTRAINT "task_read_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_step" ADD CONSTRAINT "task_step_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_step" ADD CONSTRAINT "task_step_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "epic_owner_idx" ON "epic" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "epic_author_idx" ON "epic" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "epic_closed_by_idx" ON "epic" USING btree ("closed_by");--> statement-breakpoint
CREATE INDEX "epic_item_epic_idx" ON "epic_item" USING btree ("epic_id");--> statement-breakpoint
CREATE UNIQUE INDEX "epic_item_task_idx" ON "epic_item" USING btree ("task_id") WHERE "epic_item"."left_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "epic_item_post_idx" ON "epic_item" USING btree ("post_id") WHERE "epic_item"."left_at" is null;--> statement-breakpoint
CREATE INDEX "epic_label_label_idx" ON "epic_label" USING btree ("label_id");--> statement-breakpoint
CREATE INDEX "task_column_idx" ON "task" USING btree ("in_column");--> statement-breakpoint
CREATE INDEX "task_post_idx" ON "task" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "task_author_idx" ON "task" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "task_removed_by_idx" ON "task" USING btree ("removed_by");--> statement-breakpoint
CREATE INDEX "task_comment_task_idx" ON "task_comment" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE INDEX "task_comment_author_idx" ON "task_comment" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "task_label_label_idx" ON "task_label" USING btree ("label_id");--> statement-breakpoint
CREATE INDEX "task_read_person_idx" ON "task_read" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "task_step_task_idx" ON "task_step" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "task_step_person_idx" ON "task_step" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_task_comment_id_task_comment_id_fk" FOREIGN KEY ("task_comment_id") REFERENCES "public"."task_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_task_step_id_task_step_id_fk" FOREIGN KEY ("task_step_id") REFERENCES "public"."task_step"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "picture_task_idx" ON "picture" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "picture_task_comment_idx" ON "picture" USING btree ("task_comment_id");--> statement-breakpoint
CREATE INDEX "work_task_idx" ON "work" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "work_task_step_idx" ON "work" USING btree ("task_step_id");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_of_one_text" CHECK (num_nonnulls("picture"."post_id", "picture"."comment_id", "picture"."message_id", "picture"."task_id", "picture"."task_comment_id", "picture"."feed_post_id") = 1);--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_on_one_thing" CHECK (num_nonnulls("work"."post_id", "work"."task_id") = 1);