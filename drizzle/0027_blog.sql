CREATE TABLE "blog_post" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "blog_post_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kind" text DEFAULT 'blog' NOT NULL,
	"slug" text,
	"own_slug" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"was_out" boolean DEFAULT false NOT NULL,
	"author_id" uuid,
	"made_by" uuid,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"free" boolean DEFAULT false NOT NULL,
	"cover_id" uuid,
	"cover_says" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	CONSTRAINT "blog_post_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "blog_text" (
	"blog_post_id" integer NOT NULL,
	"language" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"edited_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	CONSTRAINT "blog_text_blog_post_id_language_pk" PRIMARY KEY("blog_post_id","language")
);
--> statement-breakpoint
ALTER TABLE "picture" DROP CONSTRAINT "picture_of_one_text";--> statement-breakpoint
ALTER TABLE "picture" ADD COLUMN "blog_post_id" integer;--> statement-breakpoint
ALTER TABLE "blog_post" ADD CONSTRAINT "blog_post_author_id_person_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_post" ADD CONSTRAINT "blog_post_made_by_person_id_fk" FOREIGN KEY ("made_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_post" ADD CONSTRAINT "blog_post_cover_id_picture_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."picture"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_post" ADD CONSTRAINT "blog_post_removed_by_person_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_text" ADD CONSTRAINT "blog_text_blog_post_id_blog_post_id_fk" FOREIGN KEY ("blog_post_id") REFERENCES "public"."blog_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blog_post_published_idx" ON "blog_post" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "blog_post_author_idx" ON "blog_post" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "blog_post_made_by_idx" ON "blog_post" USING btree ("made_by");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_blog_post_id_blog_post_id_fk" FOREIGN KEY ("blog_post_id") REFERENCES "public"."blog_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "picture_blog_post_idx" ON "picture" USING btree ("blog_post_id");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_of_one_text" CHECK (num_nonnulls("picture"."post_id", "picture"."comment_id", "picture"."message_id", "picture"."task_id", "picture"."task_comment_id", "picture"."feed_post_id", "picture"."test_answer_id", "picture"."blog_post_id") = 1);