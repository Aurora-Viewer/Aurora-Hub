ALTER TABLE "issue" ADD COLUMN "stage" text;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "commit" text;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "compared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "post_step" ADD COLUMN "mark" text;--> statement-breakpoint
ALTER TABLE "post_step" ADD COLUMN "by_github" boolean DEFAULT false NOT NULL;