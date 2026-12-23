-- By hand: drizzle-kit does not know the name of the key it takes away. "post_id" stays unique, so the
-- version before this one still finds its lines.
ALTER TABLE "issue" DROP CONSTRAINT "issue_pkey";--> statement-breakpoint
ALTER TABLE "issue" ALTER COLUMN "post_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "id" integer PRIMARY KEY NOT NULL GENERATED ALWAYS AS IDENTITY (sequence name "issue_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1);--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "task_id" integer;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "epic_id" integer;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "parent" integer;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "undone" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "task_step" ADD COLUMN "by_github" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "work" ADD COLUMN "by_github" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_epic_id_epic_id_fk" FOREIGN KEY ("epic_id") REFERENCES "public"."epic"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_post_id_unique" UNIQUE("post_id");--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_task_id_unique" UNIQUE("task_id");--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_epic_id_unique" UNIQUE("epic_id");--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_of_one_thing" CHECK (num_nonnulls("issue"."post_id", "issue"."task_id", "issue"."epic_id") = 1);