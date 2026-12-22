ALTER TYPE "public"."decision_what" ADD VALUE 'not-spam' BEFORE 'hide-comment';--> statement-breakpoint
ALTER TYPE "public"."decision_what" ADD VALUE 'adult' BEFORE 'hide-comment';--> statement-breakpoint
ALTER TYPE "public"."decision_what" ADD VALUE 'not-adult' BEFORE 'hide-comment';--> statement-breakpoint
CREATE TABLE "ai_look" (
	"post_id" integer PRIMARY KEY NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"tried_at" timestamp with time zone,
	"looked_at" timestamp with time zone,
	"compared_at" timestamp with time zone,
	"spam" text,
	"title" text,
	"body" text,
	"steps" text,
	"why" text
);
--> statement-breakpoint
ALTER TABLE "decision" ADD COLUMN "picture_id" uuid;--> statement-breakpoint
ALTER TABLE "look_alike" ADD COLUMN "why" text;--> statement-breakpoint
ALTER TABLE "picture" ADD COLUMN "looks_adult" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_look" ADD CONSTRAINT "ai_look_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_picture_id_picture_id_fk" FOREIGN KEY ("picture_id") REFERENCES "public"."picture"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decision_picture_idx" ON "decision" USING btree ("picture_id");