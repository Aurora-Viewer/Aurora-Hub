ALTER TABLE "comment" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "source_number" bigint;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "by_team" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "source_account" bigint;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "source_number" bigint;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "by_team" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "source_account" bigint;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "old_votes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "comment_source_idx" ON "comment" USING btree ("source","source_number");--> statement-breakpoint
CREATE UNIQUE INDEX "post_source_idx" ON "post" USING btree ("source","source_number");