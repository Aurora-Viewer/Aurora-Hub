CREATE TABLE "picture" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" integer,
	"comment_id" integer,
	"place" integer NOT NULL,
	"adult" boolean DEFAULT false NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"large" "bytea" NOT NULL,
	"small" "bytea" NOT NULL,
	"blurred" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "picture_of_one_text" CHECK (num_nonnulls("picture"."post_id", "picture"."comment_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "steps" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "viewer" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "why" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "title_words" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "body_words" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_comment_id_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "picture_post_idx" ON "picture" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "picture_comment_idx" ON "picture" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "post_title_words_idx" ON "post" USING gin ("title_words");--> statement-breakpoint
CREATE INDEX "post_body_words_idx" ON "post" USING gin ("body_words");