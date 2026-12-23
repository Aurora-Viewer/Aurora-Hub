CREATE TABLE "feed_comment" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "feed_comment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"feed_post_id" integer NOT NULL,
	"author_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"removed_by" uuid
);
--> statement-breakpoint
CREATE TABLE "feed_like" (
	"feed_post_id" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feed_like_feed_post_id_person_id_pk" PRIMARY KEY("feed_post_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "feed_post" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "feed_post_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"author_id" uuid,
	"body" text NOT NULL,
	"post_id" integer,
	"pinned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"removed_by" uuid
);
--> statement-breakpoint
CREATE TABLE "feed_read" (
	"feed_post_id" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "feed_read_feed_post_id_person_id_pk" PRIMARY KEY("feed_post_id","person_id")
);
--> statement-breakpoint
ALTER TABLE "picture" DROP CONSTRAINT "picture_of_one_text";--> statement-breakpoint
ALTER TABLE "picture" ADD COLUMN "feed_post_id" integer;--> statement-breakpoint
ALTER TABLE "feed_comment" ADD CONSTRAINT "feed_comment_feed_post_id_feed_post_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."feed_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_comment" ADD CONSTRAINT "feed_comment_author_id_person_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_comment" ADD CONSTRAINT "feed_comment_removed_by_person_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_like" ADD CONSTRAINT "feed_like_feed_post_id_feed_post_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."feed_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_like" ADD CONSTRAINT "feed_like_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_post" ADD CONSTRAINT "feed_post_author_id_person_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_post" ADD CONSTRAINT "feed_post_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_post" ADD CONSTRAINT "feed_post_removed_by_person_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_read" ADD CONSTRAINT "feed_read_feed_post_id_feed_post_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."feed_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_read" ADD CONSTRAINT "feed_read_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feed_comment_post_idx" ON "feed_comment" USING btree ("feed_post_id","created_at");--> statement-breakpoint
CREATE INDEX "feed_comment_author_idx" ON "feed_comment" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "feed_like_person_idx" ON "feed_like" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "feed_post_created_idx" ON "feed_post" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "feed_post_author_idx" ON "feed_post" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "feed_post_post_idx" ON "feed_post" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "feed_read_person_idx" ON "feed_read" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_feed_post_id_feed_post_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."feed_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "picture_feed_post_idx" ON "picture" USING btree ("feed_post_id");--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_of_one_text" CHECK (num_nonnulls("picture"."post_id", "picture"."comment_id", "picture"."message_id", "picture"."feed_post_id") = 1);