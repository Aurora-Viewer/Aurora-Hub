ALTER TYPE "public"."decision_what" ADD VALUE 'hide';--> statement-breakpoint
ALTER TYPE "public"."decision_what" ADD VALUE 'hide-comment';--> statement-breakpoint
ALTER TYPE "public"."decision_what" ADD VALUE 'show-comment';--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "hidden_at" timestamp with time zone;