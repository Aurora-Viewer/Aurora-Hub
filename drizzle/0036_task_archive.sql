CREATE TABLE "archived_task" (
	"number" integer PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"in_column" text NOT NULL,
	"priority" text,
	"labels" text[] DEFAULT '{}'::text[] NOT NULL,
	"epic" text,
	"links" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"comments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"written_at" timestamp with time zone NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"via" text
);
--> statement-breakpoint
ALTER TABLE "change" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "archived_task" ADD CONSTRAINT "archived_task_removed_by_person_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "archived_task_removed_by_idx" ON "archived_task" USING btree ("removed_by");