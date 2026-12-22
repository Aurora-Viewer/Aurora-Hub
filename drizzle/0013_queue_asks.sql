ALTER TYPE "public"."decision_what" ADD VALUE 'not-yet' BEFORE 'hide';--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "unexplained" boolean DEFAULT false NOT NULL;